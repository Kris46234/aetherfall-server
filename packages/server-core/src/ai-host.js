/* Runs the offline AIController against the authoritative simulation.

   The client AI addresses abilities by index into AB[cls], reads effects through
   unit.has(type), and casts through game.tryAbility(unit, index, target). The
   simulation addresses abilities by catalogue id, keeps effects in a Map, and casts
   through applyAction. Rather than rewrite the AI - which would immediately drift from
   the offline opponent - this host presents the simulation in the shape the AI expects.

   Units are decorated in place rather than proxied, because the AI compares units with
   === and stores them in Sets and Maps. */
import {
  createAIControllerClass, createGameHelpers, CLIENT_BASE_ORDER, CLIENT_TALENT_ORDER
} from '../generated/ai-controller.generated.js';
import { catalogue } from '../../content/src/catalogue.js';
import {classDesign} from '../../content/src/combat-tuning.js';
import { resolveArenaBounds, resolvePillarCollisions } from '../../simulation/src/geometry.js';
import { arenaLayouts } from '../../content/src/arena-layouts.js';

const BALANCE = Object.freeze({ arenaX: 32, arenaZ: 22, gcd: 1, unitRadius: .62 });

function dist(a, b) {
  return Math.hypot((a ? a.x : 0) - (b ? b.x : 0), (a ? a.z : 0) - (b ? b.z : 0));
}
function clamp(value, low, high) {
  return Math.max(low, Math.min(high, value));
}
function isUntargetableStealth(unit, viewer) {
  return !!(unit?.alive && viewer && viewer.team !== unit.team && unit.has?.('stealth'));
}
function windTigereyeStacks(unit) {
  return Math.max(0, Math.min(6, Number((unit && unit.tigereyeStacks) || 0)));
}
function bracketKey() { return '2v2'; }
/* Difficulty tiers copied from the client so the ported AI reads the same table. */
const DIFFICULTY = Object.freeze({
  easy: { min: .55, max: .9, interrupt: .18, kite: .20 },
  normal: { min: .3, max: .6, interrupt: .48, kite: .42 },
  hard: { min: .17, max: .38, interrupt: .74, kite: .68 }
});
const CLASS_INFO = Object.fromEntries(catalogue.classes.map(c => [c.id, { name: c.name, role: c.role, resource: c.resource }]));
/* Talent ranks live on the unit server-side rather than in a global progression. */
function unitTalentRank(unit, id) { return Number((unit && unit.talents && unit.talents[id]) || 0); }
function talentRank() { return 0; }
function classRating() { return 1600; }

/* Rebuild AB[cls] exactly as the client does, because the AI casts by index. Base
   abilities in client order, then the learned talent abilities in the client's
   TALENT_UNLOCKED_ABILITIES key order - which is neither alphabetical nor the
   catalogue's order, so it is captured by the generator rather than guessed. */
const BY_ID = new Map();
const BY_CLASS_NAME = new Map();
for (const cls of catalogue.classes) {
  for (const ability of cls.abilities) {
    BY_ID.set(ability.id, ability);
    BY_CLASS_NAME.set(cls.id + '|' + ability.name, ability);
  }
}

function toClientAbility(ability) {
  return {
    id: ability.id,
    name: ability.name,
    type: ability.type,
    school: ability.school,
    range: ability.range,
    cast: ability.castTime || 0,
    cd: ability.cooldown || 0,
    cost: ability.cost || 0,
    value: ability.baseValue || 0,
    talentAbility: ability.source === 'talent'
  };
}

export function abilityListFor(classId, talents) {
  const learned = talents || {};
  const list = [];
  for (const name of CLIENT_BASE_ORDER[classId] || []) {
    const ability = BY_CLASS_NAME.get(classId + '|' + name);
    if (ability) list.push(toClientAbility(ability));
  }
  if(classId==='disc'&&Number(learned.disc_dark_archangel)>0){const smite=list.find(a=>a.name==='Smite');if(smite)Object.assign(smite,{from:'Smite',name:'Mind Spike',school:'shadow',cast:1.30,value:102,atonementHeal:96});}
  for (const talentId of CLIENT_TALENT_ORDER[classId] || []) {
    if (!(Number(learned[talentId]) > 0)) continue;
    const ability = BY_ID.get(talentId);
    if (!ability || classId==='storm'&&talentId==='storm_grounding_aegis') continue;
    const tuned = toClientAbility(ability);
    if (classId === 'soul' && talentId === 'soul_void_mend') {
      /* The client swaps Chaos Bolt in over Unstable Affliction rather than appending
         it, so indices after that point must not shift. */
      const replaced = list.findIndex(a => a.name === 'Unstable Affliction');
      if (replaced >= 0) list.splice(replaced, 1, tuned);
      else list.push(tuned);
      continue;
    }
    if (classId === 'shadow' && talentId === 'eviscerate') {
      const replaced = list.findIndex(a => a.name === 'Viper Cut');
      if (replaced >= 0) list.splice(replaced, 1, tuned);
      else list.push(tuned);
      continue;
    }
    list.push(tuned);
  }
  return list.map(ability=>classDesign.replace(classId,learned,ability));
}

const EFFECT_ALIASES = new Map([['cloakShadows', 'cloak'], ['touchKarma', 'karma']]);

export function createAiHost(simulation, options) {
  const opts = options || {};
  const deps = {
    dist, clamp, isUntargetableStealth, windTigereyeStacks, bracketKey, classRating,
    AB: {}, BALANCE, DIFFICULTY, CLASS_INFO, talentRank, unitTalentRank, unitAbilities: abilitiesFor
  };
  const AIController = createAIControllerClass(deps);
  const Helpers = createGameHelpers(deps);
  const state = simulation.state;
  const combat = simulation.combat;
  const abilityCache = new WeakMap();

  function abilitiesFor(unit) {
    // Preparation replaces the talent object when a player changes build.
    // Keep the resulting spell list per actor instead of sorting every rank on every lookup.
    let entry = abilityCache.get(unit);
    if (!entry || entry.talents !== unit.talents || entry.classId !== unit.classId) {
      entry = { classId: unit.classId, talents: unit.talents, list: abilityListFor(unit.classId, unit.talents) };
      abilityCache.set(unit, entry);
    }
    deps.AB[unit.classId] = entry.list;
    return entry.list;
  }

  function decorate(unit) {
    if (unit.__aiReady) return unit;
    Object.defineProperty(unit, 'cls', { get() { return this.classId; }, configurable: true });
    Object.defineProperty(unit, 'trinketCd', {
      get() { return this.trinketCooldown; },
      set(v) { this.trinketCooldown = v; },
      configurable: true
    });
    /* The AI treats effects as an array (filter/some/find) while the simulation keeps
       a Map. Add value-iterating helpers rather than replacing the Map. */
    const effects = unit.effects;
    const adaptEffect = effect => {
      // Dynamic aliases let multiple bots inspect one effect without adding
      // timers or a circular graph of casters to the public snapshot.
      if (!Object.hasOwn(effect, 'source')) Object.defineProperties(effect, {
        source: { get() { return state.units.get(this.sourceId); } },
        time: { get() { return this.remaining; } }
      });
      return effect;
    };
    effects.find = fn => {
      for (const effect of effects.values()) if (fn(adaptEffect(effect))) return effect;
    };
    effects.some = fn => !!effects.find(fn);
    effects.filter = fn => {
      const out = [];
      for (const effect of effects.values()) if (fn(adaptEffect(effect))) out.push(effect);
      return out;
    };
    unit.has = function (type) {
      let effect = combat.getEffect(this, type);
      if (!effect) {
        const alias = EFFECT_ALIASES.get(type);
        effect = alias ? combat.getEffect(this, alias) : null;
      }
      return effect ? adaptEffect(effect) : null;
    };
    unit.name = unit.displayName || unit.id;
    // The simulation owns mount state and combatUntil, including on player units.
    unit.aiMountDelay = 0;
    unit.aiPoint = null;
    unit.fistsFx = null;
    unit.mesh = { rotation: { x: 0, y: 0, z: 0 } };
    unit.__aiReady = true;
    return unit;
  }

  /* The AI reads unit.cds[index], iterates unit.effects as an array, and expects the
     client cast shape. Rebuild those views once per decision tick. */
  function refresh(unit) {
    const list = abilitiesFor(unit);
    const cds = unit.cds?.length === list.length ? unit.cds : new Array(list.length);
    for (let i = 0; i < list.length; i++) cds[i] = Number(unit.cooldowns.get(list[i].id) || 0);
    unit.cds = cds;
    unit.moveSpeed = unit.speed;
    const cast = unit.cast;
    if (unit.ai && cast?.channel) cast.moveCast = cast.moveSpeedMultiplier > 0;
    if (cast && !cast.__aiReady) {
      Object.defineProperty(cast, 'a', { get() { return this.ability; }, configurable: true });
      Object.defineProperty(cast, 'left', { get() { return this.remaining; }, configurable: true });
      Object.defineProperty(cast, 'total', { get() { return this.duration; }, configurable: true });
      Object.defineProperty(cast, 'target', {
        get() { return state.units.get(this.targetId) || null; }, configurable: true
      });
      cast.bladestorm = cast.kind === 'bladestorm';
      cast.discPenance = cast.kind === 'discPenance';
      cast.__aiReady = true;
    }
  }

  function buildArena() {
    const pillars = state.arena.pillars.map(p => ({ ...p, r: p.radius }));
    const blockingPillar = (a, b) => {
      if (!a || !b) return null;
      if(!arenaLayouts.segmentInside(a,b,state.arena))return {boundary:true,x:(a.x+b.x)/2,z:(a.z+b.z)/2,r:1};
      const vx = b.x - a.x, vz = b.z - a.z, len2 = vx * vx + vz * vz || .0001;
      for (const p of pillars) {
        if(p.shape==='box'){if(arenaLayouts.boxBlocks(a,b,p,.18))return p;continue;}
        const t = clamp(((p.x - a.x) * vx + (p.z - a.z) * vz) / len2, 0, 1);
        const cx = a.x + vx * t, cz = a.z + vz * t;
        if (Math.hypot(cx - p.x, cz - p.z) < p.r + .18) return p;
      }
      return null;
    };
    return {
      get x() { return state.arena.x; },
      get z() { return state.arena.z; },
      pillars,
      colliders: [],
      blockingPillar,
      navigationWaypoint: (a,b) => arenaLayouts.navigationWaypoint(a,b,state.arena,BALANCE.unitRadius),
      los: (a, b) => !blockingPillar(a, b),
      // Escape and rescue destinations must be reachable before the next simulation tick.
      constrain(pos, from = null) {
        const r = pos.radius || BALANCE.unitRadius;
        resolveArenaBounds(pos, state.arena, r, from);
        resolvePillarCollisions(pos, pillars, r, from);
        resolveArenaBounds(pos, state.arena, r, from);
      }
    };
  }

  class AiHost extends Helpers {
    constructor() {
      super();
      this.difficulty = opts.difficulty || 'normal';
      this.botProfile = opts.profile ? Object.freeze({ ...opts.profile }) : null;
      this.mode = opts.mode || '2v2';
      this.queueType = 'skirmish';
      this.phase = 'fight';
      this.paused = false;
      this.player = null;
      this.target = null;
      this.aiRegroupPlans = new Map();
      this.teamPlans = new Map();
      this.controllers = new Map();
    }
    get time() { return state.time; }
    get activeLava() { return state.activeLava; }
    // The same stationary warning rings shown to players. Build once for all
    // observers when a cast is released, not per bot or from predicted casts.
    get pendingGroundImpacts() {
      if(this.warningTick===state.tick&&this.warningEvent===state.eventSequence)return this.warnings;
      this.warningTick=state.tick;this.warningEvent=state.eventSequence;
      const visible=this.warnings||(this.warnings=[]);visible.length=0;
      for(const owner of state.units.values()){
        if(!owner.alive)continue;
        const meteor=owner.effects.get('meteorPending'),infernal=owner.effects.get('infernalPending');
        if(meteor)visible.push({owner,kind:'meteor',x:meteor.x,z:meteor.z,at:state.time+meteor.remaining});
        if(infernal)visible.push({owner,kind:'infernal',x:infernal.x,z:infernal.z,at:state.time+infernal.remaining});
      }
      return visible;
    }
    get dampening() { return state.dampening; }
    get units() { return [...state.units.values()]; }
    get arena() { return this.__arena || (this.__arena = buildArena()); }
    get smokeBombs() {
      // Share one field list across decisions, including a new cloud placed mid-tick.
      // Occupancy and cross-boundary checks below always read live positions.
      if (this.smokeTick !== state.tick || this.smokeEvent !== state.eventSequence) {
        this.smokeTick = state.tick;
        this.smokeEvent = state.eventSequence;
        this.fields = combat.smokeBombSnapshot();
      }
      return this.fields;
    }
    smokeBlocks(source, target) { return combat.smokeBlocks(source, target); }
    smokeZoneFor(unit) { return combat.smokeZoneFor(unit); }
    botStepSpeed(unit) {
      // Charges already advance in the simulation. Never add a normal step on top.
      if (unit.charge || (unit.cast && !unit.cast.moveCast)) return 0;
      return unit.speed * combat.movementMultiplier(unit);
    }
    /* Casting is bridged to the authoritative simulation rather than the client
       pipeline, so the server stays the only thing deciding what happens. */
    tryAbility(caster, index, target) {
      if (!caster || !caster.alive) return false;
      const ability = abilitiesFor(caster)[index];
      if (!ability) return false;
      const sequence = Math.max(0, caster.lastActionSequence) + 1;
      const result = simulation.applyAction(caster.id, {
        sequence,
        abilityId: ability.id,
        targetId: target && target.id ? target.id : null,
        ...(target?.groundTarget?{x:target.x,z:target.z}:{})
      });
      if (result && result.ok) refresh(caster);
      return !!(result && result.ok);
    }
    useTrinket(unit) {
      const r = simulation.useTrinket(unit.id);
      return !!(r && r.ok);
    }
    ratingProfile() {
      return this.botProfile || { min: .42, max: .70, interrupt: .28, kite: .34, fakeDelay: .42 };
    }
    tryMount() { return false; }
    float() {}
    log() {}
    message() {}
    animateAction() {}
    vfxBurst() {}
    vfxRing() {}
    vfxGlyph() {}
    vfxNova() {}
    vfxTrail() {}
    controllerFor(unit) {
      decorate(unit);
      if (!this.controllers.has(unit.id)) {
        const controller = new AIController(this, unit);
        // Let partners see the real focus without serializing the controller graph.
        Object.defineProperty(unit, 'ai', { value: controller, configurable: true });
        this.controllers.set(unit.id, controller);
      }
      return this.controllers.get(unit.id);
    }
    /* The AI inspects allies and enemies as well as itself, so every unit in the
       simulation has to carry the client-shaped view before any controller runs. */
    syncAll() {
      if (this.nextMemoryCleanup == null || state.time >= this.nextMemoryCleanup) {
        this.nextMemoryCleanup = state.time + 1;
        for (const controller of this.controllers.values()) {
          for (const unit of controller.reactiveHealth?.keys() || []) {
            if (!state.units.has(unit.id)) controller.reactiveHealth.delete(unit);
          }
          if (controller.focus && !state.units.has(controller.focus.id)) controller.focus = null;
          if (controller.healFocus && !state.units.has(controller.healFocus.id)) controller.healFocus = null;
        }
      }
      for (const unit of state.units.values()) {
        decorate(unit);
        refresh(unit);
      }
    }
    step(unit, dt) {
      const controller = this.controllerFor(unit);
      this.syncAll();
      abilitiesFor(unit);
      controller.update(dt);
      // Match the passive support attack pass in the offline game. Never
      // seek a new opponent or walk into melee for this attack.
      if (unit.classId === 'pala' && unit.alive && !(unit.cooldowns.get('pala.righteous_strike')>0)) {
        const enemy = controller.supportStrikeTarget();
        if (enemy) combat.righteousStrike(unit,enemy);
      }
    }
  }
  return new AiHost();
}
