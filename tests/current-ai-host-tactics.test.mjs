import test from 'node:test';
import assert from 'node:assert/strict';
import { createSimulation } from '../packages/simulation/src/index.js';
import { abilityListFor, createAiHost } from '../packages/server-core/src/ai-host.js';
import { BotDirector } from '../packages/server-core/src/bot-director.js';

function fixture(classId = 'wind', pillars = []) {
  const sim = createSimulation({ arena: {x: 25, z: 25, pillars}, roster: [
    {id:'bot1', classId, team:'a', x:0, z:0, speed:6},
    {id:'bot2', classId:'disc', team:'a', x:10, z:0},
    {id:'player1', classId:'shadow', team:'b', x:3, z:0},
    {id:'player2', classId:'flame', team:'b', x:12, z:0}
  ]});
  const [bot, healer, shadow, mage] = sim.state.units.values();
  const host = createAiHost(sim);
  return { sim, host, bot, healer, shadow, mage };
}

test('live smoke plans and supporting spells observe the same overlapping boundaries mid-tick', () => {
  const { sim, host, bot, healer, shadow } = fixture();
  host.syncAll();
  assert.equal(host.smokeBombs.length, 0);
  sim.combat.placeSmokeBomb(shadow, bot, .5);
  const fields = host.smokeBombs;
  assert.equal(fields.length, 1);
  assert.equal(host.smokeBlocks(healer, bot), true);
  assert.equal(host.smokeBlocks(shadow, bot), false);
  assert.equal(host.smokeBombs, fields);
  assert.equal(bot.has('smokeBomb').source, shadow);
  assert.equal(bot.has('smokeBomb').zoneId, host.smokeZoneFor(bot).id);
  sim.combat.placeSmokeBomb(shadow, {x:3,z:0}, 1);
  assert.equal(host.smokeBombs.length, 2);
  assert.equal(bot.has('smokeBomb').x, 3);
  healer.x = 5;
  assert.equal(host.smokeBlocks(healer, bot), true);
  healer.x = 1;
  assert.equal(host.smokeBlocks(healer, bot), false);
  bot.x = 8;
  assert.equal(bot.has('smokeBomb'), null);
  assert.equal(host.smokeBlocks(healer, bot), true);
  bot.x = 6;
  for(let i = 0; i < 18; i++) sim.step(1/30);
  assert.equal(host.smokeBombs.length, 1);
  assert.equal(host.smokeBlocks(healer, bot), false);
  for(let i = 0; i < 15; i++) sim.step(1/30);
  assert.equal(host.smokeBombs.length, 0);
  assert.equal(bot.has('smokeBomb'), null);
});

test('attaching AI preserves actual player and bot combat clocks, mounts and serializable snapshots', () => {
  const { sim, host, bot, healer, shadow } = fixture();
  assert.equal(sim.setMounted(shadow.id, true).ok, true);
  bot.combatUntil = 3;
  sim.combat.addEffect(bot, 'hot', 4, {sourceId:healer.id});
  const before = sim.snapshot();
  host.syncAll();
  const ai = host.controllerFor(bot);
  ai.focus = shadow;
  host.controllerFor(healer).healFocus = bot;
  assert.equal(bot.ai.focus, shadow);
  assert.equal(healer.ai.healFocus, bot);
  assert.equal(shadow.ai, undefined);
  assert.equal(Object.keys(bot).includes('ai'), false);
  assert.equal(host.isInCombat(bot), true);
  assert.equal(host.isInCombat(shadow), false);
  assert.equal(shadow.mounted, true);
  assert.equal(bot.effects.find(e => e.type === 'hot').source, healer);
  assert.equal(bot.has('hot').time, 4);
  assert.deepEqual(JSON.parse(JSON.stringify(sim.snapshot())), before);
  for (let i = 0; i < 92; i++) sim.step(1/30);
  assert.equal(host.isInCombat(bot), false);
});

test('coordinated focus drops a stealthed enemy even if critically wounded', () => {
  const { sim, host, bot, shadow, mage } = fixture();
  host.syncAll();
  const ai = host.controllerFor(bot);
  shadow.hp = 1;
  ai.focus = shadow;
  sim.combat.addEffect(shadow, 'stealth', 5);
  assert.equal(ai.coordinatedTarget([shadow, mage]), mage);
  assert.equal(ai.coordinatedTarget([shadow]), null);
});

test('server-only bot tuning is available on the ported controller and never taken from player state', () => {
  const { sim, bot } = fixture();
  bot.rating = 5000;
  const director = new BotDirector(sim, [bot.id], {reactionMin:.21, reactionMax:.4, interruptChance:.62});
  const profile = director.aiHost.botProfile;
  assert.equal(profile.min, .21);
  assert.equal(profile.max, .4);
  assert.equal(profile.interrupt, .62);
  assert.equal(profile.rating, undefined);
  assert.equal(Object.isFrozen(profile), true);
});

test('online movement and rescue points use arena bounds and both pillar shapes', () => {
  const { host, sim } = fixture('wind', [
    {x:2,z:0,radius:2},
    {shape:'box',x:-7,z:0,halfX:1,halfZ:3,radius:3}
  ]);
  const before = sim.snapshot().arena;
  const circle = {x:2,z:0}, box = {x:-7,z:0}, wall = {x:35,z:0};
  for (const point of [circle,box,wall]) host.arena.constrain(point);
  assert.ok(Math.hypot(circle.x-2,circle.z) >= 2.62 - 1e-9);
  assert.ok(Math.abs(box.x+7) >= 1.62 - 1e-9);
  assert.ok(wall.x <= 25 - .62);
  assert.deepEqual(sim.snapshot().arena, before);
});

test('movement speed obeys control, charge, slows and speed buffs without stacking controller steps', () => {
  const { host, sim, bot } = fixture();
  const ai = host.controllerFor(bot);
  host.syncAll();
  assert.equal(host.botStepSpeed(bot), 6);
  sim.combat.addEffect(bot,'slow',3,{pct:.5});
  assert.equal(host.botStepSpeed(bot), 3);
  sim.combat.addEffect(bot,'comboSpeed',3,{speed:1.5});
  assert.equal(host.botStepSpeed(bot), 4.5);
  ai.moveToPoint(0,10);
  ai.tickMovement(.1);
  assert.ok(Math.abs(bot.z - .45) < 1e-6);
  for (const type of ['stun','gouge','root','iceBlock']) {
    sim.combat.addEffect(bot,type,3);
    assert.equal(host.botStepSpeed(bot), 0, type);
    sim.combat.removeEffect(bot,type);
  }
  bot.charge = { remaining:1 };
  assert.equal(host.botStepSpeed(bot), 0);
  ai.tickMovement(.1);
  assert.ok(Math.abs(bot.z - .45) < 1e-6);
});

test('mobile channels expose their real speed while Essence Siphon stays stationary', () => {
  for (const [cls, id, mult] of [
    ['disc','disc.penance',1],
    ['wind','wind.fists_of_fury',.30],
    ['soul','soul.essence_siphon',0]
  ]) {
    const { host, bot, shadow } = fixture(cls);
    const ai = host.controllerFor(bot);
    host.syncAll();
    const slot = abilityListFor(cls, {}).findIndex(ability => ability.id === id);
    assert.ok(host.tryAbility(bot, slot, shadow), id);
    assert.equal(bot.cast.moveCast, mult > 0, id);
    assert.equal(host.botStepSpeed(bot), 6 * mult, id);
    assert.equal(ai.u.cast.target, cls === 'wind' ? bot : shadow);
    ai.moveToPoint(0,10);
    ai.tickMovement(.1);
    assert.ok(Math.abs(bot.z - .6 * mult) < 1e-6, id);
  }
});

test('Windwalker exposes one Reverse Harm and replacing a preparation build refreshes the bar', () => {
  const { host, bot } = fixture();
  host.syncAll();
  const oldSlots = bot.cds.length;
  bot.talents = {wind_reverse_harm:1};
  host.syncAll();
  assert.equal(bot.cds.length, oldSlots+1);
  bot.talents = {};
  host.syncAll();
  assert.equal(bot.cds.length, oldSlots);
});

function smokeRescue(classId) {
  const sim = createSimulation({ seed:700, roster:[
    {id:'bot1',team:'a',classId:'warrior',x:0,z:0,maxHp:3200,hp:660},
    {id:'bot2',team:'a',classId,x:12,z:0,maxHp:3400},
    {id:'player1',team:'b',classId:'shadow',x:2,z:0,maxHp:3200},
    {id:'player2',team:'b',classId:'storm',x:9,z:2,maxHp:3200}
  ]});
  const [victim, helper, attacker] = sim.state.units.values();
  victim.trinketCooldown = 50;
  attacker.targetId = victim.id;
  sim.combat.applyCrowdControl(victim,'stun',3.5,'stun');
  sim.combat.placeSmokeBomb(attacker,victim,5);
  const director = new BotDirector(sim,[victim.id,helper.id]);
  return {sim,victim,helper,attacker,director};
}

for (const classId of ['disc','pala','sage','warrior','shadow','wind','storm','flame','soul']) {
  test(`live 2v2 director: ${classId} enters smoke and helps a stunned ally before the stun ends`, () => {
    const {sim,victim,helper,attacker,director}=smokeRescue(classId);
    const healer = ['pala','disc','sage'].includes(classId);
    let entered = false, helped = false;
    // Stop before the cloud expires. Merely waiting for it to clear cannot pass.
    for (let frame = 0; frame < 147; frame++) {
      director.update(1/30);
      sim.step(1/30);
      assert.equal(director.aiFailure, null);
      if (sim.state.time >= 3.5) continue;
      assert.ok(Math.hypot(victim.x,victim.z) < .1, 'no movement while stunned');
      entered ||= !!sim.combat.smokeZoneFor(helper);
      const shielded = ['painSuppression','shield','sacrifice','defensive'].some(
        type => sim.combat.getEffect(victim,type)?.sourceId === helper.id);
      helped ||= healer ? victim.hp > 660 || shielded :
        sim.combat.isControlled(attacker) || !!sim.combat.getEffect(attacker,'root') ||
        Math.hypot(attacker.x,attacker.z) > 6;
    }
    assert.ok(entered, 'helper physically entered the field');
    assert.ok(helped, healer ? 'ally healed or protected' : 'attacker controlled or displaced');
    assert.equal(sim.combat.smokeZoneFor(victim), null, 'walked out after control ended');
    assert.equal(sim.snapshot().smokeBombs.length, 1);
  });
}

test('Flame Duelist starts Prism Hex on smoke entry even after an opening kite',()=>{
  // The ordinary decision clock can fire before or after the emergency check.
  // Pin that clock, not the movement, target, cast or result of the simulation.
  for (const hz of [20,30,60]) for (const wait of [0,.08,.32]) {
    const {sim,victim,helper,attacker,director}=smokeRescue('flame');
    director.aiHost.controllerFor(helper).wait=wait;
    const label=hz+'Hz, initial delay '+wait;
    let entered=false, castAt=null, landedAt=null, kited=false;
    for (let i=0;i<3.5*hz;i++) {
      director.update(1/hz);
      assert.equal(director.aiFailure,null);
      kited ||= helper.x>12.05;
      const inside=!!sim.combat.smokeZoneFor(helper);
      if (!entered&&inside) {
        entered=true;
        assert.equal(helper.cast?.ability.id,'flame.prism_hex','cast on first legal step, '+label);
      }
      if (castAt===null&&helper.cast?.ability.id==='flame.prism_hex') {
        assert.ok(inside,'never cast across the smoke boundary, '+label);
        assert.equal(helper.cast.targetId,attacker.id);
        castAt=sim.state.time;
      }
      sim.step(1/hz);
      if (sim.combat.getEffect(attacker,'poly')) {
        assert.ok(sim.combat.getEffect(victim,'stun'),'victim still stunned as Hex lands, '+label);
        landedAt=sim.state.time;
        break;
      }
    }
    if (wait===0) assert.ok(kited,'covered the opening retreat, '+label);
    assert.ok(entered&&castAt!==null&&landedAt!==null,'landed the rescue, '+label);
    assert.ok(landedAt-castAt>=1.45-1e-6,'full cast time, '+label);
    assert.ok(landedAt<3.5,'before the stun ends, '+label);
  }
});
