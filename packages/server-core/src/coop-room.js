import { createSimulation } from '../../simulation/src/index.js';
import { getClass } from '../../content/src/catalogue.js';
import { BOT_TALENT_LOADOUTS, BotDirector } from './bot-director.js';
import {normalizedVitals,botBuild,limitTalentPools} from '../../content/src/combat-tuning.js';
import {createRandom} from '../../simulation/src/random.js';
import {arenaLayouts} from '../../content/src/arena-layouts.js';
import {resolveUnitCollisions} from '../../simulation/src/geometry.js';

const HUMAN_SLOTS = Object.freeze(['player1', 'player2']);
const MATCH_COUNTDOWN_SECONDS = 3;
const ONLINE_ITEM_LEVEL = 990;
const nativeAppearances = new Set(['original', 'human', 'orc', 'gnome', 'moonelf', 'dwarf', 'revenant', 'hornkin', 'troll']);
const rosterAppearance = /^roster:(human|dwarf|gnome|nightelf|orc|undead|tauren|troll)-(male|female)$/;

function publicAppearance(value) {
  if (typeof value === 'string' && value.length <= 24 && (nativeAppearances.has(value) || rosterAppearance.test(value))) return value;
  return undefined;
}
function validAppearanceStyle(value) {
  return Number.isInteger(value) && ((value >= 0 && value < 80) || (value >= 1024 && value <= 130543) || (value >= 131072 && value < 493952) || (value >= 1048576 && value < 84934656));
}

function validArmourLook(value) {
  return typeof value === 'string' && /^[0-9abc]{10}(?:-[1-9a-i])?$/.test(value);
}

function validWeaponLook(value) {
  return typeof value === 'string' && /^[0-9a-x][0-7]$/.test(value);
}

function updateAppearance(player, appearance, style, armourLook, weaponLook, newClass = false) {
  const selected = publicAppearance(appearance);
  if (selected || newClass) player.appearance = selected;
  if (validAppearanceStyle(style)) player.appearanceStyle = style;
  else if (newClass) player.appearanceStyle = 0;
  if (validArmourLook(armourLook)) player.armourLook = armourLook;
  else if (newClass) player.armourLook = undefined;
  if (validWeaponLook(weaponLook)) player.weaponLook = weaponLook;
  else if (newClass) player.weaponLook = undefined;
}
/* Bot feel, kept in step with the offline game so online bots do not read as a
   different, harsher opponent. These are the tiers the offline client uses in
   botDifficultyProfile():
     1600-1800  reaction .42-.70      2400-2700  reaction .16-.32
     1800-2000  reaction .32-.56      2700+      reaction .09-.22
     2000-2400  reaction .23-.43
   Online has no rating context yet, so it uses the entry tier, which is what a new
   player meets offline. decisionInterval is how often a bot re-evaluates; reactionMin/Max
   is the randomised pause after any cast before it may press anything again. */
const BOT_TUNING = Object.freeze({ decisionInterval: .22, reactionMin: .42, reactionMax: .70, interruptChance: .28 });
const HEALER_BOT_CLASSES = Object.freeze(['pala', 'disc', 'sage']);
const DAMAGE_BOT_CLASSES = Object.freeze(['warrior', 'flame', 'shadow', 'storm', 'wind', 'soul']);

function cleanFormat(value) {
  return value === '1v1' ? '1v1' : '2v2';
}

function classSpeed(classId) {
  if (['flame', 'storm', 'soul'].includes(classId)) return 5.9225;
  if (['sage', 'pala', 'disc'].includes(classId)) return 5.4075;
  return 5.15;
}

export class CoopRoom {
  constructor({
    code,
    seed = 1,
    now = () => Date.now(),
    tokenFactory = () => crypto.randomUUID(),
    reconnectGraceMs = 30_000,
    arena = { x: 24, z: 16, pillars: [] },
    format = '2v2'
  }) {
    if (!code) throw new TypeError('Room code is required');
    this.code = code;
    this.seed = seed;
    this.now = now;
    this.tokenFactory = tokenFactory;
    this.reconnectGraceMs = reconnectGraceMs;
    this.arena = arena;
    this.format = cleanFormat(format);
    if(this.players)for(const p of this.players.values())p.lockedIn=false;
    this.round = 0;
    this.phase = 'lobby';
    this.countdownRemaining = 0;
    this.players = new Map();
    this.sessions = new Map();
    this.simulation = null;
    this.botDirector = null;
    this.preparationReadyPlayers = new Set();
  }

  get host() {
    return this.players.values().next().value || null;
  }

  get ready() {
    return HUMAN_SLOTS.every(slot => this.players.get(slot)?.connected && this.players.get(slot)?.lockedIn);
  }

  join({ clientId, classId, talents = {}, appearance, appearanceStyle, armourLook, weaponLook, displayName = '', format = this.format, sessionToken = null }) {
    if (!clientId || !getClass(classId)) return { ok: false, reason: 'invalid_player' };
    if (sessionToken && this.sessions.has(sessionToken)) {
      const slot = this.sessions.get(sessionToken);
      const player = this.players.get(slot);
      if (!player) return { ok: false, reason: 'expired_session' };
      player.clientId = clientId;
      if(this.phase==='lobby'&&!player.lockedIn)player.talents = limitTalentPools(player.classId,talents);
      if (this.phase === 'lobby' && !player.lockedIn && player.classId === classId) updateAppearance(player, appearance, appearanceStyle, armourLook, weaponLook);
      player.displayName = String(displayName || player.displayName || classId).slice(0, 24);
      player.connected = true;
      player.disconnectedAt = null;
      return this.#joinResult(player, true);
    }
    if (this.phase !== 'lobby') return { ok: false, reason: 'match_started' };
    if (!this.players.size) this.format = cleanFormat(format);
    const slot = HUMAN_SLOTS.find(candidate => !this.players.has(candidate));
    if (!slot) return { ok: false, reason: 'room_full' };
    if (sessionToken) return { ok: false, reason: 'expired_session' };
    const token = this.tokenFactory();
    const player = {
      slot,
      unitId: slot,
      clientId,
      classId,
      appearance: publicAppearance(appearance),
      appearanceStyle: validAppearanceStyle(appearanceStyle) ? appearanceStyle : 0,
      armourLook: validArmourLook(armourLook) ? armourLook : undefined,
      weaponLook: validWeaponLook(weaponLook) ? weaponLook : undefined,
      displayName: String(displayName || classId).slice(0, 24),
      itemLevel: ONLINE_ITEM_LEVEL,
      talents: limitTalentPools(classId,talents),
      sessionToken: token,
      connected: true,
      lockedIn:false,
      joinedAt: this.now(),
      disconnectedAt: null
    };
    this.players.set(slot, player);
    this.sessions.set(token, slot);
    return this.#joinResult(player, false);
  }

  #joinResult(player, reconnected) {
    return {
      ok: true,
      roomCode: this.code,
      slot: player.slot,
      unitId: player.unitId,
      host: player === this.host,
      sessionToken: player.sessionToken,
      ready: this.ready,
      phase: this.phase,
      format: this.format,
      reconnected
    };
  }

  disconnect(clientId) {
    const player = [...this.players.values()].find(entry => entry.clientId === clientId && entry.connected);
    if (!player) return false;
    player.connected = false;
    player.disconnectedAt = this.now();
    this.preparationReadyPlayers.delete(player.unitId);
    // A revoked/disconnected browser must not leave its last held movement
    // input running for the entire reconnect grace period.
    const unit=this.simulation?.state.units.get(player.unitId);
    if(unit?.input){unit.input.x=0;unit.input.z=0;}
    return true;
  }

  updateClass(clientId, classId, talents = {}, appearance, appearanceStyle, armourLook, weaponLook) {
    if (this.phase !== 'lobby' || !getClass(classId)) return false;
    const player = this.#connectedPlayer(clientId);
    if (!player) return false;
    if(player.lockedIn)return false;
    updateAppearance(player, appearance, appearanceStyle, armourLook, weaponLook, classId !== player.classId);
    player.classId = classId;
    player.talents = limitTalentPools(player.classId,talents);
    return true;
  }

  setReady(clientId,ready,appearance,classId,appearanceStyle,armourLook,weaponLook){
    const player=this.#connectedPlayer(clientId);if(!player||this.phase!=='lobby')return false;
    if (ready === true && !player.lockedIn && classId === player.classId) updateAppearance(player, appearance, appearanceStyle, armourLook, weaponLook);
    player.lockedIn=ready===true;return true;
  }

  leave(clientId) {
    const player=this.#connectedPlayer(clientId);if(!player)return false;
    this.players.delete(player.slot);this.sessions.delete(player.sessionToken);
    this.resetToLobby();return true;
  }

  updateFormat(clientId, format) {
    if (this.phase !== 'lobby' || !this.host || this.host.clientId !== clientId) return false;
    if(this.format===cleanFormat(format))return true;
    this.format = cleanFormat(format);
    if(this.players)for(const p of this.players.values())p.lockedIn=false;
    return true;
  }

  resetToLobby() {
    for(const p of this.players.values())p.lockedIn=false;
    this.phase = 'lobby';
    this.countdownRemaining = 0;
    this.simulation = null;
    this.botDirector = null;
    this.preparationReadyPlayers.clear();
  }

  returnToLobby(clientId) {
    const player = this.#connectedPlayer(clientId);
    if (!player || !['ended','lobby'].includes(this.phase)) return false;
    this.resetToLobby();
    return true;
  }

  expireDisconnected() {
    for (const [slot, player] of this.players) {
      if (player.connected || player.disconnectedAt === null) continue;
      if (this.now() - player.disconnectedAt < this.reconnectGraceMs) continue;
      if (this.phase === 'lobby') {
        this.players.delete(slot);
        this.sessions.delete(player.sessionToken);
      }
    }
  }

  start(clientId, format = null) {
    if (this.phase === 'ended') this.resetToLobby();
    if (this.phase !== 'lobby') return { ok: false, reason: 'already_started' };
    if (!this.host || this.host.clientId !== clientId) return { ok: false, reason: 'host_only' };
    // Format changes are a lobby operation because they deliberately unlock
    // both players. Never mutate the format as a side effect of Start: a stale
    // client request used to clear readiness immediately before this check.
    if (format && cleanFormat(format) !== this.format) return { ok: false, reason: 'format_mismatch' };
    if (!HUMAN_SLOTS.every(slot=>this.players.get(slot)?.connected))return {ok:false,reason:'waiting_for_player'};
    if (!this.ready) return { ok: false, reason: 'players_not_ready' };
    this.phase = 'countdown';
    this.round += 1;
    this.preparationReadyPlayers.clear();
    this.countdownRemaining = this.arena.preparation ? this.arena.preparation.seconds : MATCH_COUNTDOWN_SECONDS;
    const rosterEntry = (id, team, classId, x, z, talents = {}, displayName = classId) => {
      return {
        id, team, classId, displayName, itemLevel: ONLINE_ITEM_LEVEL,
        x, z, ...normalizedVitals(classId,talents), speed: classSpeed(classId), talents, enforceLoadout:true
      };
    };
    const first = this.players.get('player1');
    const second = this.players.get('player2');
    const pick = (list, salt) => {
      let h = (Math.imul(this.seed ^ salt, 2654435761) ^ Math.imul(this.round, 40503)) >>> 0;
      h ^= h >>> 15; h = Math.imul(h, 2246822507) >>> 0; h = (h ^ (h >>> 13)) >>> 0;
      return list[h % list.length];
    };
    const healerClass = pick(HEALER_BOT_CLASSES, 0x9e37);
    const damageClass = pick(DAMAGE_BOT_CLASSES, 0x85eb);
    const buildRandom=createRandom(this.seed+this.round*40503);
    const botTalents = classId => botBuild(classId,buildRandom);
    const roster = this.format === '1v1'
      ? [
        rosterEntry('player1', 'allies', first.classId, -20, 0, first.talents, first.displayName),
        rosterEntry('player2', 'enemies', second.classId, 20, 0, second.talents, second.displayName)
      ]
      : [
        rosterEntry('player1', 'allies', first.classId, -16, 4, first.talents, first.displayName),
        rosterEntry('player2', 'allies', second.classId, -17, -4, second.talents, second.displayName),
        rosterEntry('bot1', 'enemies', damageClass, 16, -4, botTalents(damageClass), `${getClass(damageClass)?.name || damageClass} Bot`),
        rosterEntry('bot2', 'enemies', healerClass, 17, 4, botTalents(healerClass), `${getClass(healerClass)?.name || healerClass} Bot`)
      ];
    if(this.arena.preparation){
      const teamIndices=new Map();
      for(const entry of roster){const index=teamIndices.get(entry.team)||0;Object.assign(entry,arenaLayouts.preparationSpawn(entry.team,index,this.arena),{facing:arenaLayouts.preparationYaw(entry.team,this.arena)});teamIndices.set(entry.team,index+1);}
    }
    this.simulation = createSimulation({
      seed: this.seed,
      mode: this.format,
      arena: this.arena,
      roster
    });
    // Match combat-appearances.js when an online player or bot uses the default roster.
    const races=['dwarf','gnome','human','nightelf','orc','tauren','troll','undead'];
    for(const unit of this.simulation.state.units.values()){
      const appearance=this.players.get(unit.id)?.appearance;
      if(appearance){unit.appearance=appearance;continue;}
      const key=this.code+':'+unit.id+'|'+unit.classId;
      let hash=2166136261;
      for(let i=0;i<key.length;i++)hash=Math.imul(hash^key.charCodeAt(i),16777619);
      unit.appearance='roster:'+races[(hash>>>0)%races.length]+((hash>>>8)%2?'-male':'-female');
    }
    this.botDirector = this.format === '2v2' ? new BotDirector(this.simulation, ['bot1', 'bot2'], BOT_TUNING) : null;
    return {
      ok: true,
      phase: this.phase,
      countdownRemaining: this.countdownRemaining,
      seed: this.seed,
      format: this.format,
      preparation: this.preparationState(),
      snapshot: this.worldSnapshot()
    };
  }

  input(clientId, message) {
    const player = this.#connectedPlayer(clientId);
    if (!player || !(this.phase === 'running' || this.phase==='countdown'&&this.arena.preparation)) return false;
    return this.simulation.applyInput(player.unitId, message);
  }

  action(clientId, message) {
    const player = this.#connectedPlayer(clientId);
    if (!player || this.phase !== 'running') return { ok: false, reason: 'not_running' };
    return this.simulation.applyAction(player.unitId, message);
  }

  trinket(clientId) {
    const player = this.#connectedPlayer(clientId);
    if (!player || this.phase !== 'running') return { ok: false, reason: 'not_running' };
    return this.simulation.useTrinket(player.unitId);
  }

  mount(clientId, message) {
    const player = this.#connectedPlayer(clientId);
    if (!player || !(this.phase==='running'||this.phase==='countdown'&&this.arena.preparation)) return { ok: false, reason: 'not_running' };
    return this.simulation.setMounted(player.unitId, !!message.mounted, message.mountId, message.mountSkinId);
  }

  preparationState(){
    return this.arena.preparation&&this.phase==='countdown'?{readyPlayerIds:[...this.preparationReadyPlayers]}:null;
  }

  worldSnapshot(withReport=false){
    const world=this.simulation.snapshot();
    if(withReport||this.phase==='ended'){
      world.reportSequence=this.simulation.state.eventSequence;
      for(const unit of world.units){
        const totals=this.simulation.state.units.get(unit.id)?.reportTargets;
        if(totals)unit.recipients=Array.from(totals,([id,[damage,healing]])=>[id,damage,healing]);
      }
    }
    // Talents are public match state, not client claims: opponents and build
    // changes must present the exact abilities the authoritative unit owns.
    for (const unit of world.units) {
      unit.talents = {...this.simulation.state.units.get(unit.id)?.talents};
      const player = this.players.get(unit.id);
      if (player?.appearance) unit.appearance = player.appearance;
      if (player?.appearanceStyle) unit.appearanceStyle = player.appearanceStyle;
      if (player?.weaponLook) unit.weaponLook = player.weaponLook;
      if (player?.armourLook) unit.armourLook = player.armourLook;
      else if (unit.id === 'bot1' || unit.id === 'bot2') unit.armourLook = '4444444444'; // Normalized 990 bot set
    }
    // Preserve canonical IDs: preparation posts must not become giant pillars
    // when the renderer matches the server's collision layout to its arena art.
    world.arena.pillars=world.arena.pillars.map((pillar,index)=>({...pillar,id:this.arena.pillars[index]?.id||pillar.id}));
    if(this.arena.preparation)world.arena.preparation={...this.arena.preparation};
    return world;
  }

  preparationReady(clientId){
    const player=this.#connectedPlayer(clientId);
    if(!player||this.phase!=='countdown'||!this.arena.preparation)return {ok:false,reason:'not_preparing'};
    const unit=this.simulation.state.units.get(player.unitId);
    if(!unit?.alive||!arenaLayouts.canPullLever(unit,unit.team,this.arena))return {ok:false,reason:'lever_out_of_range'};
    this.preparationReadyPlayers.add(player.unitId);
    // Each human controls only their own vote, even when both are teammates.
    if([...this.players.values()].every(p=>p.connected&&this.preparationReadyPlayers.has(p.unitId))){this.countdownRemaining=0;this.phase='running';}
    return {ok:true,phase:this.phase};
  }

  preparationBuild(clientId,classId,talents){
    const player=this.#connectedPlayer(clientId);
    if(!player||this.phase!=='countdown'||!this.arena.preparation)return {ok:false,reason:'not_preparing'};
    if(classId&&classId!==player.classId||!talents||typeof talents!=='object'||Array.isArray(talents))return {ok:false,reason:'invalid_preparation_build'};
    const unit=this.simulation.state.units.get(player.unitId);if(!unit?.alive)return {ok:false,reason:'unit_unavailable'};
    player.talents=limitTalentPools(player.classId,talents);
    Object.assign(unit,normalizedVitals(player.classId,player.talents),{talents:{...player.talents},resource:0,gcd:0,cast:null,shield:0,tigereyeStacks:0,tigereyePalmCounter:0});
    unit.resource=unit.maxResource;unit.cooldowns.clear();unit.effects.clear();
    this.preparationReadyPlayers.delete(player.unitId);
    return {ok:true,talents:{...player.talents}};
  }

  movePreparation(elapsed){
    // Preparation has its own movement-only clock. Stepping combat here would
    // let bots attack, grant resources, tick buffs or advance match dampening.
    for(let left=elapsed;left>1e-9;){
      const dt=Math.min(left,1/30);left-=dt;
      for(const player of this.players.values()){
        const unit=this.simulation.state.units.get(player.unitId);if(!unit?.alive||!player.connected)continue;
        const speed=unit.speed*(unit.mounted?1.704:1);
        unit.x+=unit.input.x*speed*dt;unit.z+=unit.input.z*speed*dt;
        Object.assign(unit,arenaLayouts.constrainPreparation(unit,unit.team,unit.radius,this.arena));
        if(unit.jumpY>0||unit.jumpVel){unit.jumpVel-=15.5*dt;unit.jumpY=Math.max(0,unit.jumpY+unit.jumpVel*dt);if(!unit.jumpY)unit.jumpVel=0;}
      }
      resolveUnitCollisions(this.simulation.state.units.values());
      for(const unit of this.simulation.state.units.values())Object.assign(unit,arenaLayouts.constrainPreparation(unit,unit.team,unit.radius,this.arena));
    }
  }

  tick(elapsed) {
    if(!Number.isFinite(elapsed)||elapsed<=0)return 0;
    if (this.phase === 'countdown') {
      if(this.arena.preparation)this.movePreparation(Math.min(elapsed,this.countdownRemaining));
      this.countdownRemaining = Math.max(0, this.countdownRemaining - elapsed);
      if (this.countdownRemaining > 1e-9) return 0;
      this.countdownRemaining = 0;
      this.phase = 'running';
      return 0;
    }
    if (this.phase !== 'running') return 0;
    this.botDirector?.update(elapsed);
    const ticks = this.simulation.step(elapsed);
    const aliveAllies = [...this.simulation.state.units.values()].some(unit => unit.alive && !unit.summonKind && unit.team === 'allies');
    const aliveEnemies = [...this.simulation.state.units.values()].some(unit => unit.alive && !unit.summonKind && unit.team === 'enemies');
    if (!aliveAllies || !aliveEnemies) this.phase = 'ended';
    return ticks;
  }

  snapshotFor(clientId,withReport=false) {
    const player = [...this.players.values()].find(entry => entry.clientId === clientId);
    if (!player || !this.simulation) return null;
    return {
      roomCode: this.code,
      phase: this.phase,
      format: this.format,
      countdownRemaining: this.countdownRemaining,
      preparation: this.preparationState(),
      controlledUnitId: player.unitId,
      world: this.worldSnapshot(withReport)
    };
  }

  get winnerTeam() {
    if (!this.simulation || this.phase !== 'ended') return null;
    const allies = [...this.simulation.state.units.values()].some(unit => unit.alive && !unit.summonKind && unit.team === 'allies');
    const enemies = [...this.simulation.state.units.values()].some(unit => unit.alive && !unit.summonKind && unit.team === 'enemies');
    return allies && !enemies ? 'allies' : enemies && !allies ? 'enemies' : null;
  }

  #connectedPlayer(clientId) {
    return [...this.players.values()].find(entry => entry.clientId === clientId && entry.connected) || null;
  }
}
