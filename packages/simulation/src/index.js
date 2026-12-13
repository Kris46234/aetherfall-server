import { abilityById as defaultAbilityById } from '../../content/src/catalogue.js';
import { replaceAbility, classExpansion } from '../../content/src/combat-tuning.js';
import { arenaLayouts } from '../../content/src/arena-layouts.js';
import { createCombatResolver } from './combat.js';
import { createRandom } from './random.js';
import {
  distance,
  hasLineOfSight,
  resolveArenaBounds,
  resolvePillarCollisions,
  resolveUnitCollisions
} from './geometry.js';

export const FIXED_DT = 1 / 30;
const round = value => Number(value.toFixed(4));
const RECAP_DEFENSIVES=new Set(['Ice Block','Alter Time','Fire Shield','Smoke Veil','Shadow Dance','Evasion','Cloak of Shadows','Crimson Vial','Shield Wall','Spell Reflection','Willow Guard','Touch of Karma','Reverse Harm','Soul Barrier','Dark Pact','Undying Resolve','Static Aegis','Healing Surge','Fae Retreat','Ironbark','Nature Swiftness','Divine Protection','Guardian Angel','Blessing of Sacrifice','Pain Suppression','Power Shield','Fade','Angelic Body']);

function resourceDefaults(entry) {
  const kind = entry.resourceType || (entry.classId === 'wind' || entry.classId === 'shadow' || entry.classId === 'warrior' ? 'energy' : 'mana');
  return {
    resourceType: kind,
    maxResource: Number(entry.maxResource) || 100,
    resourceRegen: Number.isFinite(entry.resourceRegen) ? entry.resourceRegen : kind === 'energy' ? 16 : 1
  };
}

/**
 * Deterministic authoritative simulation foundation. Combat effects are not
 * resolved here yet; validated actions produce completion events that the next
 * migration layer will consume.
 */
export function createSimulation({
  seed = 1,
  roster = [],
  mode = '2v2',
  arena = { x: 24, z: 16, pillars: [] },
  abilities = defaultAbilityById,
  fixedDt = FIXED_DT
} = {}) {
  if (!Number.isFinite(fixedDt) || fixedDt <= 0 || fixedDt > .1) throw new RangeError('Fixed dt is invalid');
  const random = createRandom(seed);
  const state = {
    seed,
    mode,
    time: 0,
    tick: 0,
    eventSequence: 0,
    dampening: 0,
    accumulator: 0,
    arena: {
      theme: String(arena.theme || 'runestone'),
      x: Number(arena.x) || 24,
      z: Number(arena.z) || 16,
      preparation: arena.preparation ? {...arena.preparation} : null,
      boundaryWalls: (arena.boundaryWalls||[]).map(wall=>({...wall})),
      pillars: (arena.pillars || []).map((pillar, index) => ({
        id: pillar.id || `pillar-${index + 1}`,
        x: Number(pillar.x) || 0,
        z: Number(pillar.z) || 0,
        radius: Math.max(.1, Number(pillar.radius) || 1),
        ...(pillar.shape==='box'&&pillar.halfX>0&&pillar.halfZ>0?{shape:'box',halfX:pillar.halfX,halfZ:pillar.halfZ}:{})
      }))
    },
    units: new Map(),
    events: []
  };

  for (const entry of roster) {
    if (state.units.has(entry.id)) throw new Error(`Duplicate unit ${entry.id}`);
    const resources = resourceDefaults(entry);
    const maxHp = Number(entry.maxHp) || Number(entry.hp) || 1000;
    state.units.set(entry.id, {
      id: entry.id,
      team: entry.team,
      classId: entry.classId,
      displayName: String(entry.displayName || entry.classId || entry.id),
      itemLevel: Math.max(1, Number(entry.itemLevel) || 990),
      x: Number(entry.x) || 0,
      z: Number(entry.z) || 0,
      facing: Number.isFinite(entry.facing) ? entry.facing : (entry.team === 'enemies' ? -Math.PI/2 : Math.PI/2),
      jumpY: 0, jumpVel: 0, jumpSequence: 0,
      radius: Math.max(.1, Number(entry.radius) || .62),
      speed: Number(entry.speed) || 5.15,
      hp: Number(entry.hp) || maxHp,
      maxHp,
      resourceType: resources.resourceType,
      resource: Number.isFinite(entry.resource) ? entry.resource : resources.maxResource,
      maxResource: resources.maxResource,
      resourceRegen: resources.resourceRegen,
      alive: entry.alive !== false,
      cauterizeConsumed: !!entry.cauterizeConsumed,
      shield: Math.max(0, Number(entry.shield) || 0),
      effects: new Map(),
      dr: {
        stun: { level: 0, until: 0 },
        fear: { level: 0, until: 0 },
        incap: { level: 0, until: 0 },
        disorient: { level: 0, until: 0 },
        root: { level: 0, until: 0 }
      },
      talents: { ...(entry.talents || {}) },
      // Roster equipment comes from server-owned normalization, never actions.
      gearStats: Object.fromEntries(Object.entries(entry.gearStats||{}).filter(([,value])=>Number.isFinite(value)&&value>=0)),
      enforceLoadout:!!entry.enforceLoadout,
      tigereyeStacks: Math.max(0, Math.min(6, Number(entry.tigereyeStacks) || 0)),
      tigereyePalmCounter: 0,
      stats: {
        damage: 0,
        healing: 0,
        absorb: 0,
        interrupts: 0,
        killingBlows: 0,
        damageByAbility: {},
        healingByAbility: {}
      },
      input: { sequence: 0, x: 0, z: 0 },
      mounted: false,
      mountId: 'skyhoof',
      mountSkinId: 'default',
      combatUntil: 0,
      lastActionSequence: -1,
      gcd: 0,
      cast: null,
      cooldowns: new Map(),
      trinketCooldown: 0,
      spawnRoll: random()
    });
  }

  function emit(event) {
    // Capture cooldown state at the actual event, not a later client snapshot.
    // This is observation only: it does not claim the spell was usable under CC.
    const recapUnit=state.units.get(event.unitId||event.targetId);
    if(recapUnit&&!recapUnit.summonKind&&(event.type==='death'||event.type==='effectApplied'&&(/^(stun|cheapStun|furyStun|fear|poly|sleep|blind|windIncap|gouge|root|silence)$/.test(event.effect)||String(event.effect).startsWith('lock_')))){
      event.recapReadiness=[{name:"Gladiator's Medallion",cooldown:round(recapUnit.trinketCooldown||0)}];
      for(const ability of abilities.values()){
        if(ability.classId!==recapUnit.classId||ability.source==='talent'&&!Number(recapUnit.talents[ability.id]))continue;
        if(RECAP_DEFENSIVES.has(ability.name))event.recapReadiness.push({name:replaceAbility(recapUnit.classId,recapUnit.talents,ability).name,cooldown:round(recapUnit.cooldowns.get(ability.id)||0)});
      }
      event.recapReadiness=event.recapReadiness.slice(0,12);
    }
    // Ordinary snapshots only need totals. Keep small per-opponent sums for
    // catch-up and post-match reports after the event queue is drained.
    if(recapUnit&&event.amount>0&&(event.type==='damage'||event.type==='healing')){
      const actor=state.units.get(event.sourceId);
      if(actor&&!actor.summonKind){
        const byTarget=actor.reportTargets??=new Map();
        // Expiring summons may be gone at reconnect. Group them by kind.
        const key=recapUnit.summonKind?'summon:'+recapUnit.summonKind:recapUnit.id;
        let pair=byTarget.get(key);
        if(!pair){pair=[0,0];byTarget.set(key,pair);}
        pair[event.type==='damage'?0:1]+=event.amount;
      }
    }
    state.eventSequence += 1;
    state.events.push({ id: state.eventSequence, tick: state.tick, time: round(state.time), ...event });
  }

  const combat = createCombatResolver({ state, emit, fixedDt, random });

  function applyInput(unitId, input) {
    const unit = state.units.get(unitId);
    if (!unit || !unit.alive || !Number.isInteger(input.sequence) || input.sequence <= unit.input.sequence) return false;
    const x = Number(input.x);
    const z = Number(input.z);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    if (Object.hasOwn(input, 'targetId')) {
      const selected = state.units.get(input.targetId);
      unit.targetId = selected?.alive ? selected.id : null;
    }
    const locked = combat.movementMultiplier(unit) <= 0;
    if (Number.isFinite(input.facing)) unit.facing = Math.atan2(Math.sin(input.facing),Math.cos(input.facing));
    if (Number.isSafeInteger(input.jumpSequence) && input.jumpSequence > (unit.jumpSequence||0)) {
      unit.jumpSequence=input.jumpSequence;
      if (!locked && !unit.jumpY && !unit.jumpVel) { unit.jumpY=.01;unit.jumpVel=unit.mounted?5.25:5.75;if(unit.cast&&!unit.cast.channel&&!unit.cast.moveCast)unit.cast=null; }
    }
    const length = Math.hypot(x, z);
    unit.input = {
      sequence: input.sequence,
      x: locked ? 0 : length > 1 ? x / length : x,
      z: locked ? 0 : length > 1 ? z / length : z
    };
    return true;
  }

  function setCooldown(unitId, abilityId, seconds) {
    const unit = state.units.get(unitId);
    if (!unit) return false;
    unit.cooldowns.set(abilityId, Math.max(0, Number(seconds) || 0));
    return true;
  }

  function useTrinket(unitId) {
    const unit = state.units.get(unitId);
    if (!unit?.alive || unit.trinketCooldown > 0) return { ok: false, reason: 'trinket_cooldown' };
    const removable = ['stun', 'cheapStun', 'furyStun', 'fear', 'poly', 'sleep', 'blind', 'gouge', 'windIncap', 'root', 'slow', 'silence'];
    let removed = 0;
    for (const type of [...unit.effects.keys()]) {
      if (removable.includes(type) || type.startsWith('lock_')) {
        combat.removeEffect(unit, type, 'trinket');
        removed += 1;
      }
    }
    unit.trinketCooldown = 60;
    if (removed) unit.cast = null;
    emit({ type: 'trinket', unitId, removed });
    return { ok: true, reason: null, removed };
  }

  function setMounted(unitId, mounted, mountId = 'skyhoof', mountSkinId = 'default') {
    const unit = state.units.get(unitId);
    if (!unit?.alive) return { ok: false, reason: 'unit_unavailable' };
    if (!mounted) {
      unit.mounted = false;
      emit({ type: 'mount', unitId, mounted: false });
      return { ok: true, reason: null, mounted: false };
    }
    if (unit.cast) return {ok:false,reason:'already_casting'};
    if (unit.combatUntil > state.time) return { ok: false, reason: 'in_combat' };
    if (combat.isControlled(unit) || combat.getEffect(unit, 'root') || combat.getEffect(unit, 'iceBlock')) return { ok: false, reason: 'crowd_controlled' };
    unit.mounted = true;
    unit.mountId = String(mountId || 'skyhoof').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'skyhoof';
    unit.mountSkinId = String(mountSkinId || 'default').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'default';
    emit({ type: 'mount', unitId, mounted: true, mountId: unit.mountId, mountSkinId: unit.mountSkinId });
    return { ok: true, reason: null, mounted: true };
  }

  function rejectAction(unit, action, reason) {
    emit({ type: 'actionRejected', unitId: unit?.id || null, sequence: action?.sequence ?? null, reason });
    return { ok: false, reason };
  }

  function applyAction(unitId, action) {
    const unit = state.units.get(unitId);
    if (!unit || !unit.alive) return rejectAction(unit, action, 'unit_unavailable');
    if (!Number.isInteger(action.sequence) || action.sequence <= unit.lastActionSequence) {
      return rejectAction(unit, action, 'stale_sequence');
    }
    unit.lastActionSequence = action.sequence;
    if(action.abilityId==='pala.righteous_strike'&&unit.classId==='pala'){
      return combat.righteousStrike(unit,state.units.get(action.targetId))?{ok:true,reason:null}:rejectAction(unit,action,'strike_unavailable');
    }
    const sourceAbility = abilities.get(action.abilityId);
    if (!sourceAbility || sourceAbility.classId !== unit.classId) return rejectAction(unit, action, 'unknown_ability');
    const ability = combat.prepareAbility(unit, sourceAbility);
    if (!combat.supports(ability)) return rejectAction(unit, action, 'ability_not_migrated');
    if(unit.enforceLoadout&&sourceAbility.source==='talent'&&!(Number(unit.talents?.[sourceAbility.id])>0))return rejectAction(unit,action,'talent_not_learned');
    if(ability.type==='chiExplosion'&&!(Number(combat.getEffect(unit,'chi')?.stacks)>0))return rejectAction(unit,action,'chi_required');
    const iceBlocked = combat.getEffect(unit, 'iceBlock');
    if (iceBlocked && ability.type === 'iceBlock') {
      combat.removeEffect(unit, 'iceBlock', 'manual');
      emit({ type: 'castCancelled', unitId, abilityId: ability.id, reason: 'manual' });
      return { ok: true, reason: null };
    }
    if (iceBlocked) return rejectAction(unit, action, 'ice_blocked');
    // Blink/root-cleansing escapes are not charges. Cloudstep's melee follow-up
    // remains usable while rooted when its dash is on cooldown.
    const chargeMovement = ['charge', 'intercept'].includes(ability.type)
      || (ability.type === 'leap' && (ability.id === 'shadow.umbral_pounce' || ability.dashReady));
    if (chargeMovement && combat.getEffect(unit, 'root')) return rejectAction(unit, action, 'rooted');
    if (combat.isControlled(unit) && !combat.getEffect(unit, 'bladestorm') && ability.type !== 'iceBlock') return rejectAction(unit, action, 'crowd_controlled');
    if (combat.getEffect(unit, 'silence') && ability.school !== 'physical') return rejectAction(unit, action, 'silenced');
    if (combat.getEffect(unit, `lock_${ability.school}`)) return rejectAction(unit, action, 'school_locked');
    if (unit.cast?.abilityId === ability.id && unit.cast.channel) {
      unit.cast = null;
      if (ability.type === 'bladestorm') combat.removeEffect(unit, 'bladestorm', 'manual');
      emit({ type: 'castCancelled', unitId, abilityId: ability.id, reason: 'manual' });
      return { ok: true, reason: null };
    }
    if (unit.cast && !combat.canUseWhileCasting(unit, ability)) return rejectAction(unit, action, 'already_casting');
    if (!ability.offGlobal && unit.gcd > 0) return rejectAction(unit, action, 'gcd');
    const alterTimeReturn = ability.type === 'alterTime' && !!combat.getEffect(unit, 'alterTime');
    if (!ability.ignoreCooldown && !alterTimeReturn && (unit.cooldowns.get(ability.id) || 0) > 0) return rejectAction(unit, action, 'cooldown');
    if (ability.type === 'whirlingDragonPunch' && (unit.cooldowns.get('wind.fists_of_fury') || 0) <= 0) {
      return rejectAction(unit, action, 'requires_fists_cooldown');
    }
    if (ability.type === 'volcanicEruption' && !combat.getEffect(unit, 'volcanicEruptionReady')) {
      return rejectAction(unit, action, 'requires_skybreaker_pulse');
    }
    if (unit.resource < ability.cost) return rejectAction(unit, action, 'resource');

    const groundTargeted = ['meteor', 'summonInfernal', 'groundStun'].includes(ability.type);
    let target = combat.isSelfTarget(ability) ? unit : null;
    if (!target && groundTargeted && Number.isFinite(Number(action.x)) && Number.isFinite(Number(action.z))) {
      const ground = {
        id: null, team: null, alive: true, radius: 0,
        x: Number(action.x), z: Number(action.z)
      };
      resolveArenaBounds(ground,state.arena);
      if (ability.range > 0 && distance(unit, ground) > ability.range + unit.radius) return rejectAction(unit, action, 'range');
      if (ability.range > 0 && !hasLineOfSight(unit, ground,state.arena.pillars,.05,state.arena)) return rejectAction(unit, action, 'line_of_sight');
      target = ground;
    }
    if (!target && action.targetId) {
      target = state.units.get(action.targetId);
      if (!target || !target.alive) return rejectAction(unit, action, 'target_unavailable');
      if(unit.classId==='disc'&&['discSmite','discSolace','discPain'].includes(ability.type)&&target.team===unit.team){target=state.units.get(target.targetId);if(!target?.alive||target.team===unit.team)return rejectAction(unit,action,'ally_enemy_target_required');}
      if (target.team !== unit.team && combat.getEffect(target, 'stealth')) return rejectAction(unit, action, 'target_stealthed');
      if (ability.range > 0 && distance(unit, target) > ability.range + unit.radius + target.radius) {
        return rejectAction(unit, action, 'range');
      }
      if (ability.range > 0 && !hasLineOfSight(unit, target,state.arena.pillars,.05,state.arena)) {
        return rejectAction(unit, action, 'line_of_sight');
      }
    }
    if (!target) return rejectAction(unit, action, 'target_unavailable');
    if (!groundTargeted && combat.requiresFriendlyTarget(ability) && target.team !== unit.team) {
      return rejectAction(unit, action, 'friendly_target_required');
    }
    if (['sacrifice','intercept'].includes(ability.type) && target === unit) return rejectAction(unit, action, 'ally_target_required');
    if (!groundTargeted && combat.requiresEnemyTarget(ability) && target.team === unit.team) {
      return rejectAction(unit, action, 'enemy_target_required');
    }
    if (!groundTargeted && combat.smokeBlocks(unit,target)) return rejectAction(unit,action,'smoke_blocked');
    if (ability.sapFollowup && (!combat.sapWindow(unit) || target.combatUntil > state.time)) return rejectAction(unit,action,'sap_requires_out_of_combat');
    // Match offline targeting: do not consume the single optional opener into
    // a target already inside Ice Block. Other stun immunities still consume it.
    if (ability.type === 'cheapShot' && combat.getEffect(target, 'iceBlock')) {
      return rejectAction(unit, action, 'target_immune');
    }
    unit.targetId = target?.id || null;
    if(unit.classId==='shadow'&&target&&target.team!==unit.team)combat.removeEffect(unit,'stealth','attacking');

    if(unit.mounted){unit.mounted=false;emit({type:'mount',unitId,mounted:false,reason:'casting'});}
    if(target && target!==unit && !combat.canUseWhileCasting(unit,ability))unit.facing=Math.atan2(target.x-unit.x,target.z-unit.z);
    unit.resource -= ability.cost;
    // As in offline play, a hostile action or helping a combatant starts
    // the combat timer immediately. Sap itself requires an unengaged target.
    if (!groundTargeted && !ability.sapFollowup && (target.team !== unit.team || target.combatUntil > state.time)) {
      unit.combatUntil = Math.max(unit.combatUntil||0,state.time+4);
      target.combatUntil = Math.max(target.combatUntil||0,state.time+4);
    }
    combat.commitAbility(unit, ability);
    if (ability.type === 'iceBlock' && unit.cast) {
      emit({ type: 'castCancelled', unitId, abilityId: unit.cast.abilityId, reason: 'ice_block' });
      unit.cast = null;
    }
    if (!alterTimeReturn && ability.cooldown > 0 && !ability.commitCooldownOnComplete) unit.cooldowns.set(ability.id, ability.cooldown);
    if (!ability.offGlobal) unit.gcd = ability.gcd || 1;
    const castTime = Math.max(0, ability.castTime || 0);
    if (['fistsChannel', 'hurricaneStrikes', 'bladestorm', 'soulDrain', 'discPenance'].includes(ability.type)) {
      const hurricane=ability.type==='hurricaneStrikes';
      const bladestorm = ability.type === 'bladestorm';
      const soulDrain = ability.type === 'soulDrain';
      const discPenance = ability.type === 'discPenance';
      if (soulDrain) {
        const affliction = combat.getEffect(target, 'unstableAffliction');
        if (affliction) {
          affliction.remaining = 10;
          emit({
            type: 'effectRefreshed', unitId: target.id,
            effect: 'unstableAffliction', duration: 10,
            sourceId: unit.id, abilityId: ability.id
          });
        }
      }
      const immolate = soulDrain ? combat.getEffect(target, 'burn') : null;
      const mobileSiphon = soulDrain && classExpansion.mobileSiphon(unit,target);
      const quickSiphon = !!(immolate && immolate.label === 'Immolate' && immolate.sourceId === unit.id);
      const duration = soulDrain ? (quickSiphon ? 1.5 : 2.5) : discPenance ? castTime || 1.5 : bladestorm ? 4 : castTime || 2.5;
      unit.cast = {
        kind: hurricane?'hurricane':bladestorm ? 'bladestorm' : soulDrain ? 'soulDrain' : discPenance ? 'discPenance' : 'fists',
        abilityId: ability.id,
        ability,
        targetId: hurricane || soulDrain || discPenance ? target.id : unit.id,
        sequence: action.sequence,
        remaining: duration,
        duration,
        school: ability.school,
        channel: true,
        uninterruptible: bladestorm || ability.type === 'fistsChannel',
        moveCast: !soulDrain || mobileSiphon,
        moveSpeedMultiplier: hurricane || discPenance ? 1 : bladestorm ? .78 : soulDrain ? (mobileSiphon ? .6 : 0) : (combat.hasTalent(unit,'cyclonetech')&&combat.getEffect(unit,'defensive')?1:.30),
        tickInterval: discPenance ? (ability.radiant ? .35 : .5) : soulDrain ? .5 : bladestorm ? .55 : .4,
        tickRemaining: .02,
        radius: ability.range || (bladestorm ? 5.2 : 5),
        baseValue: ability.baseValue,
        radiant: !!ability.radiant,
        ticks: 0
      };
      if (bladestorm) {
        combat.removeEffect(unit, 'root', 'bladestorm');
        combat.removeEffect(unit, 'slow', 'bladestorm');
        combat.addEffect(unit, 'bladestorm', 4, { immune: true });
      }
      emit({
        type: 'castStarted', unitId, abilityId: ability.id, targetId: unit.cast.targetId,
        abilityName: ability.name, abilityType: ability.type,
        sequence: action.sequence, channel: true, duration: round(duration),
        school: ability.school, uninterruptible: !!unit.cast.uninterruptible,
        moveCast: unit.cast.moveCast, moveSpeedMultiplier: unit.cast.moveSpeedMultiplier
      });
    } else if (castTime > 0) {
      if(unit.classId==='flame'&&Number(unit.talents?.flame_tempered_focus||0)>0&&[...state.units.values()].some(other=>other.alive&&other.team!==unit.team&&distance(unit,other)<8))combat.addEffect(unit,'temperedFocus',2,{reduction:Number(unit.talents.flame_tempered_focus)*.02});
      unit.cast = {
        abilityId: ability.id,
        ability,
        targetId: target?.id || null,
        sequence: action.sequence,
        remaining: castTime,
        duration: castTime,
        school: ability.school,
        channel: false,
        uninterruptible: false,
        moveCast: !!ability.moveCast,
        moveSpeedMultiplier: ability.moveCast ? 1 : 0
      };
      emit({
        type: 'castStarted', unitId, abilityId: ability.id, targetId: target?.id || null,
        abilityName: ability.name, abilityType: ability.type,
        sequence: action.sequence, channel: false, duration: round(castTime),
        school: ability.school, uninterruptible: false,
        moveCast: !!ability.moveCast, moveSpeedMultiplier: ability.moveCast ? 1 : 0
      });
    } else {
      emit({ type: 'actionComplete', unitId, abilityId: ability.id, abilityName: ability.name, abilityType: ability.type,
        ...(ability.stormkeeperSpark ? { projectileName: 'Stormkeeper Arc Spark' } : {}),
        targetId: target?.id || null, sequence: action.sequence });
      if (ability.type === 'dash') {
        const dx = Number(action.directionX), dz = Number(action.directionZ), length = Math.hypot(dx, dz);
        unit.actionDirection = Number.isFinite(length) && length > .001 ? { x: dx / length, z: dz / length } : null;
      }
      combat.resolveAbility(unit, ability, target);
      unit.actionDirection = null;
    }
    return { ok: true, reason: null };
  }

  function decrementTimer(value) {
    const next = value - fixedDt;
    return next <= 1e-9 ? 0 : next;
  }

  function fixedStep() {
    state.time += fixedDt;
    state.tick += 1;
    combat.tickSmokeBombs();
    state.dampening = state.time < 30
      ? 0
      : Math.min(.99, (Math.floor((state.time - 30) / 10) + 1) * .05);
    for (const unit of state.units.values()) {
      if (!unit.alive) continue;
      if (unit.summonKind === 'infernal') {
        const nearest = [...state.units.values()]
          .filter(candidate => candidate.alive && !candidate.summonKind && candidate.team !== unit.team)
          .sort((a, b) => distance(unit, a) - distance(unit, b))[0];
        if (nearest && combat.movementMultiplier(unit) > 0) {
          const waypoint=arenaLayouts.navigationWaypoint(unit,nearest,state.arena,unit.radius)||nearest;
          const dx = waypoint.x - unit.x;
          const dz = waypoint.z - unit.z;
          const length = Math.hypot(dx, dz);
          unit.input.x = waypoint!==nearest||length > 3.2 ? dx / (length||1) : 0;
          unit.input.z = waypoint!==nearest||length > 3.2 ? dz / (length||1) : 0;
          unit.targetId = nearest.id;
        } else {
          unit.input.x = 0;
          unit.input.z = 0;
        }
      }
      if (unit.summonKind === 'guardianAngel') {
        const protectedUnit = state.units.get(unit.protectedId);
        if (protectedUnit?.alive && combat.movementMultiplier(unit) > 0) {
          const waypoint=arenaLayouts.navigationWaypoint(unit,protectedUnit,state.arena,unit.radius)||protectedUnit;
          const dx = waypoint.x - unit.x;
          const dz = waypoint.z - unit.z;
          const length = Math.hypot(dx, dz);
          unit.input.x = waypoint!==protectedUnit||length > 1.8 ? dx / (length||1) : 0;
          unit.input.z = waypoint!==protectedUnit||length > 1.8 ? dz / (length||1) : 0;
        } else {
          unit.input.x = 0;
          unit.input.z = 0;
        }
      }
      if ((unit.jumpY||0)>0 || unit.jumpVel) {unit.jumpVel-=15.5*fixedDt;unit.jumpY=Math.max(0,unit.jumpY+unit.jumpVel*fixedDt);if(!unit.jumpY)unit.jumpVel=0;}
      const moveLength = Math.hypot(unit.input.x, unit.input.z);
      if(unit.id.startsWith('bot')||unit.summonKind){const focus=state.units.get(unit.targetId);if(focus?.alive)unit.facing=Math.atan2(focus.x-unit.x,focus.z-unit.z);else if(moveLength>0)unit.facing=Math.atan2(unit.input.x,unit.input.z);}
      const moveMultiplier = combat.movementMultiplier(unit);
      if (unit.cast && !unit.cast.channel && !unit.cast.moveCast && moveLength > 0 && moveMultiplier > 0) {
        emit({ type: 'castCancelled', unitId: unit.id, abilityId: unit.cast.abilityId, reason: 'movement' });
        unit.cast = null;
      }
      const beforeMove={x:unit.x,z:unit.z};
      if (!combat.advanceCharge(unit)) {
        unit.x += unit.input.x * unit.speed * moveMultiplier * fixedDt;
        unit.z += unit.input.z * unit.speed * moveMultiplier * fixedDt;
      }
      resolvePillarCollisions(unit, state.arena.pillars, unit.radius,beforeMove);
      resolveArenaBounds(unit, state.arena, unit.radius,beforeMove);
      unit.gcd = decrementTimer(unit.gcd);
      unit.trinketCooldown = decrementTimer(unit.trinketCooldown);
      unit.resource = Math.min(unit.maxResource, unit.resource + unit.resourceRegen * fixedDt);
      for (const [abilityId, remaining] of unit.cooldowns) {
        const next = decrementTimer(remaining);
        if (next === 0) unit.cooldowns.delete(abilityId);
        else unit.cooldowns.set(abilityId, next);
      }
      if (unit.cast) {
        if (unit.cast.channel) {
          unit.cast.tickRemaining -= fixedDt;
          const channel = unit.cast;
          while (unit.cast === channel && channel.tickRemaining <= 0 && channel.remaining > 0) {
            combat.channelTick(unit, channel);
            if (unit.cast === channel) channel.tickRemaining += channel.tickInterval;
          }
        }
        if (unit.cast) unit.cast.remaining = decrementTimer(unit.cast.remaining);
        if (unit.cast?.remaining === 0) {
          const completed = unit.cast;
          unit.cast = null;
          if (completed.kind === 'bladestorm') combat.removeEffect(unit, 'bladestorm', 'completed');
          if (!completed.channel) {
            const target = state.units.get(completed.targetId);
            const hostileStealth = target?.team !== unit.team && combat.getEffect(target, 'stealth');
            if (target?.alive && !hostileStealth && distance(unit, target) <= completed.ability.range + unit.radius + target.radius && hasLineOfSight(unit, target,state.arena.pillars,.05,state.arena)) {
              emit({
                type: 'actionComplete', unitId: unit.id, abilityId: completed.abilityId,
                abilityName: completed.ability.name, abilityType: completed.ability.type,
                targetId: completed.targetId, sequence: completed.sequence
              });
              combat.resolveAbility(unit, completed.ability, target);
              if (completed.ability.commitCooldownOnComplete && completed.ability.cooldown > 0) {
                unit.cooldowns.set(completed.ability.id, completed.ability.cooldown);
              }
            } else {
              emit({ type: 'actionFailed', unitId: unit.id, abilityId: completed.abilityId, sequence: completed.sequence, reason: 'completion_validation' });
            }
          } else emit({
            type: 'actionComplete', unitId: unit.id, abilityId: completed.abilityId,
            abilityName: completed.ability.name, abilityType: completed.ability.type,
            targetId: completed.targetId, sequence: completed.sequence
          });
        }
      }
      combat.tickEffects(unit);
    }
    combat.tickFlurryStrikes();
    combat.tickMeleeFollowups();
    combat.tickSpellEchoes();
    combat.tickProjectiles();
    // Fighters remain for results; spent summons must not accumulate in scans,
    // collision checks or snapshots throughout a long match.
    for (const [id, unit] of state.units) {
      if (unit.summonKind && !unit.alive) state.units.delete(id);
    }
    resolveUnitCollisions(state.units.values());
    for (const unit of state.units.values()) {
      resolvePillarCollisions(unit, state.arena.pillars, unit.radius);
      resolveArenaBounds(unit, state.arena, unit.radius);
    }
    combat.tickSmokeBombs();
  }

  function step(elapsed) {
    if (!Number.isFinite(elapsed) || elapsed <= 0 || elapsed > .25) throw new RangeError('Simulation elapsed time is invalid');
    state.accumulator += elapsed;
    let count = 0;
    while (state.accumulator + 1e-10 >= fixedDt) {
      fixedStep();
      state.accumulator -= fixedDt;
      count += 1;
    }
    return count;
  }

  function drainEvents() {
    return state.events.splice(0);
  }

  function snapshot() {
    return {
      seed: state.seed,
      time: round(state.time),
      tick: state.tick,
      dampening: round(state.dampening),
      smokeBombs: combat.smokeBombSnapshot(),
      arena: {
        theme: state.arena.theme,
        x: state.arena.x,
        z: state.arena.z,
        preparation: state.arena.preparation ? {...state.arena.preparation} : null,
        boundaryWalls: state.arena.boundaryWalls.map(wall=>({...wall})),
        pillars: state.arena.pillars.map(pillar => ({ ...pillar }))
      },
      units: [...state.units.values()].map(unit => ({
        id: unit.id,
        team: unit.team,
        classId: unit.classId,
        summonKind: unit.summonKind || null,
        ownerId: unit.ownerId || null,
        protectedId: unit.protectedId || null,
        displayName: unit.displayName,
        itemLevel: unit.itemLevel,
        x: round(unit.x),
        z: round(unit.z),
        radius: unit.radius,
        hp: unit.hp,
        maxHp: unit.maxHp,
        shield: round(unit.shield),
        resourceType: unit.resourceType,
        resource: round(unit.resource),
        maxResource: unit.maxResource,
        alive: unit.alive,
        facing:round(unit.facing||0),jumpY:round(unit.jumpY||0),jumpVel:round(unit.jumpVel||0),jumpSequence:unit.jumpSequence||0,
        combatUntil:round(unit.combatUntil||0),
        mounted: !!unit.mounted,
        charging: !!unit.charge,
        mountId: unit.mountId || 'skyhoof',
        mountSkinId: unit.mountSkinId || 'default',
        targetId: unit.targetId || null,
        inputSequence: unit.input.sequence,
        actionSequence: unit.lastActionSequence,
        gcd: round(unit.gcd),
        trinketCooldown: round(unit.trinketCooldown),
        cast: unit.cast ? {
          abilityId: unit.cast.abilityId,
          abilityName: unit.cast.ability.name,
          abilityType: unit.cast.ability.type,
          targetId: unit.cast.targetId,
          sequence: unit.cast.sequence,
          remaining: round(unit.cast.remaining),
          duration: unit.cast.duration,
          channel: !!unit.cast.channel,
          uninterruptible: !!unit.cast.uninterruptible,
          moveCast: !!unit.cast.moveCast,
          moveSpeedMultiplier: Number(unit.cast.moveSpeedMultiplier) || 0,
          ticks: unit.cast.ticks || 0
        } : null,
        effects: combat.effectSnapshot(unit),
        tigereyeStacks: unit.tigereyeStacks,
        stats: structuredClone(unit.stats),
        cooldowns: Object.fromEntries([...unit.cooldowns].map(([id, value]) => [id, round(value)]))
      }))
    };
  }

  return {
    state,
    applyInput,
    applyAction,
    setCooldown,
    useTrinket,
    setMounted,
    step,
    snapshot,
    drainEvents,
    combat,
    hasLineOfSight: (fromId, toId) => {
      const from = state.units.get(fromId);
      const to = state.units.get(toId);
      return !!from && !!to && hasLineOfSight(from, to,state.arena.pillars,.05,state.arena);
    }
  };
}
