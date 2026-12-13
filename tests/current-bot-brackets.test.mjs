import assert from 'node:assert/strict';
import test from 'node:test';
import {createSimulation} from '../packages/simulation/src/index.js';
import {createAiHost} from '../packages/server-core/src/ai-host.js';

// Use the production controller, ordinary spell validation and simulation ticks.
// Only the actors explicitly passed to tick() make decisions in a fixture.
function fixture(mode,roster,opts={}){
 const sim=createSimulation({seed:7,...opts,roster:roster.map(([id,classId,x,z,hp=3000,talents={}])=>({
  id,team:id[0],classId,x,z,hp,maxHp:3000,speed:5.5,talents
 }))});
 const host=createAiHost(sim,{mode,difficulty:'hard',profile:{rating:3000}}),units=[...sim.state.units.values()];
 host.syncAll();
 const used=[],tryAbility=host.tryAbility.bind(host);
 host.tryAbility=(u,i,t)=>{
  const ok=tryAbility(u,i,t);
  if(ok)used.push({time:sim.state.time,source:u.id,slot:i,target:t.id});
  return ok;
 };
 function tick(seconds,...actors){
  for(let i=0;i<Math.round(seconds*30);i++){
   for(const u of actors)host.step(u,1/30);
   sim.step(1/30);
  }
 }
 return {sim,host,units,tick,used};
}
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
for(const meteor of [true,false]){
 test('1v1 Prism Hex makes space and opens with '+(meteor?'Meteor':'Cinder Bolt when Meteor is unavailable'),()=>{
  const {sim,units:[bot,enemy],tick,used}=fixture('1v1',[
   ['a1','flame',0,0,2800,{flame_combustion:1}],['b1','warrior',3,0]
  ]);
  sim.combat.applyCrowdControl(enemy,'poly',7,'incap');
  if(!meteor)bot.cooldowns.set('flame.meteor',18);
  tick(6.65,bot);
  assert.ok(gap(bot,enemy)>17,'beyond Charge range');
  assert.ok(bot.has('combustion')&&enemy.has('poly'));
  assert.equal(enemy.hp,enemy.maxHp);
  const action=used.find(a=>a.target===enemy.id);
  assert.equal(action.slot,meteor?7:0);
  assert.ok(action.time<6.5);
  tick(1,bot);
  assert.ok(enemy.hp<enemy.maxHp);
 });
}

test('1v1 hold ends immediately if the victim uses a trinket in a corner',()=>{
 const {sim,units:[bot,enemy],tick,host}=fixture('1v1',[
  ['a1','flame',19,0],['b1','wind',16,0]
 ],{arena:{x:21,z:18,pillars:[{x:17,z:-4,radius:2}]}});
 sim.combat.applyCrowdControl(enemy,'poly',7,'incap');
 tick(1.4,bot);
 assert.ok(gap(bot,enemy)>5&&host.arena.los(bot,enemy));
 assert.ok(sim.useTrinket(enemy.id).ok);
 tick(.3,bot);
 assert.equal(host.controllerFor(bot).soloReset,null);
});

test('1v1 Windwalker spends stacks inside a full stun before Hurricane Strikes',()=>{
 const {units:[bot,enemy],tick,used}=fixture('1v1',[
  ['a1','wind',0,0,3000,{wind_tigereye_brew:1,wind_hurricane_strikes:1}],['b1','flame',3,0,1950]
 ]);
 bot.tigereyeStacks=6;
 tick(1.8,bot);
 assert.ok(enemy.has('stun')&&bot.has('tigereyeBrew'));
 assert.equal(bot.cast?.ability.name,'Hurricane Strikes');
 assert.deepEqual(used.slice(0,3).map(x=>x.slot),[4,8,2]);
});

test('2v2 melee waits for healing range, then commits without wasting Charge',()=>{
 const {units:[bot,medic],tick,host,used}=fixture('2v2',[
  ['a1','warrior',0,0,1950],['a2','pala',-19,0],['b1','flame',13,0],['b2','disc',17,0]
 ]);
 tick(.6,bot);
 assert.equal(host.aiRegroupPlans.a?.reason,'wait-for-healer');
 assert.equal(used.length,0);
 medic.x=-9;
 tick(.65,bot);
 assert.ok(used.some(a=>a.slot===1));
 assert.ok(gap(bot,medic)<26);
});

test('2v2 partner chains Fear onto Incapacitate without abandoning the pressure target',()=>{
 const {units:[bot,partner,target,medic],tick,sim,used}=fixture('2v2',[
  ['a1','soul',0,0],['a2','wind',3,0],['b1','warrior',6,0,1350],['b2','pala',8,-4]
 ]);
 partner.targetId=target.id;
 sim.combat.applyCrowdControl(medic,'windIncap',3,'incap');
 tick(3.7,bot);
 const fear=used.find(a=>a.slot===6&&a.target===medic.id);
 assert.ok(fear?.time>1.4&&fear.time<2.55);
 assert.ok(medic.has('fear'));
 assert.ok(target.hp<1350||target.has('soulScar'));
});

test('3v3 bots coordinate control on two separate supports for a partner',()=>{
 const {units:[soul,partner,target,medic,flame,peeler],tick,sim,used}=fixture('3v3',[
  ['a1','soul',0,0],['a2','wind',3,0],['b1','warrior',6,0,1350],['b2','pala',8,-4],
  ['a3','flame',0,-1],['b3','shadow',5,7]
 ]);
 partner.targetId=target.id;peeler.targetId=partner.id;
 sim.combat.applyCrowdControl(medic,'windIncap',3,'incap');
 tick(3.4,soul,flame);
 const control=used.filter(x=>x.source===soul.id&&x.slot===6||x.source===flame.id&&x.slot===4);
 assert.deepEqual(control.map(a=>a.target),[peeler.id,medic.id]);
 assert.ok((medic.has('poly')&&peeler.has('fear'))||(medic.has('fear')&&peeler.has('poly')));
});

test('3v3 ranged repositioning separates teammates while preserving heal and damage sight',()=>{
 const {units:[bot,partner,medic,target],host,tick}=fixture('3v3',[
  ['a1','storm',0,0],['a2','flame',0,1],['a3','disc',-6,0],
  ['b1','warrior',15,0],['b2','pala',18,1],['b3','shadow',13,5]
 ]);
 const ai=host.controllerFor(bot);bot.gcd=1.1;bot.combatUntil=8;ai.wait=0;
 tick(.6,bot);
 assert.ok(gap(bot,partner)>3&&host.arena.los(bot,medic)&&host.arena.los(bot,target));
});
