import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';

function arena(classId='flame'){
 const sim=createSimulation({seed:33,random:()=>.99,arena:{x:40,z:40,pillars:[]},roster:[
  {id:'a',team:'red',classId,x:-10,z:0,maxHp:20000,hp:19000,talents:classId==='soul'?{soul_void_mend:1,souldrain:2}:{},maxResource:250,resource:240},
  {id:'b',team:'blue',classId:'warrior',x:4,z:0,maxHp:20000,hp:18000},
  {id:'c',team:'blue',classId:'disc',x:1,z:0,maxHp:20000,hp:18000}
 ]});
 const {state,combat}=sim,p=state.units.get('a'),edge=state.units.get('b'),t=state.units.get('c');
 const tick=n=>{for(let i=0;i<n;i++)sim.step(1/30);};
 const cast=()=>{
  const action=classId==='flame'?{abilityId:'flame.meteor',x:0,z:0}:{abilityId:'soul_void_mend',targetId:'c'};
  const r=sim.applyAction('a',{sequence:1,...action});
  assert.ok(r.ok,r.reason);
 };
 return {state,combat,p,edge,t,tick,cast,cues:cue=>state.events.filter(e=>e.cue===cue),
  damage:()=>p.stats.damageByAbility.Sunspitter||0,wound:()=>combat.getEffect(t,'chaosRupture')};
}
test('Meteor marks the closest enemy on impact, dives once and scales with gear',()=>{
 for(const power of [0,500]){
  const {p,edge,t,cast,tick,cues,damage,combat}=arena();
  p.gearStats={Power:power};
  t.x=7;cast();tick(22);t.x=1;tick(10);
  assert.equal(combat.getEffect(p,'meteorLance').stacks,1);
  assert.deepEqual(cues('phoenix').map(e=>e.targetId),['c']);
  edge.x=.25;t.x=5;p.targetId='b';tick(36);
  assert.equal(damage(),0);
  tick(8);assert.equal(damage(),Math.round(300*(1+power*.00038)));
  assert.deepEqual(cues('phoenixImpact').map(e=>e.targetId),['c']);
  tick(75);assert.equal(cues('phoenixImpact').length,1);
 }
});
test('Missing Meteor and hitting only immunities or summons never creates a phoenix',()=>{
 for(const mode of ['miss','immune','summon']){
  const {edge,t,cast,tick,cues,damage,combat}=arena();edge.x=7;
  if(mode==='miss')t.x=7;
  if(mode==='immune')combat.addEffect(t,'iceBlock',8);
  if(mode==='summon')t.summonKind='infernal';
  cast();tick(85);assert.equal(cues('phoenix').length,0,mode);assert.equal(damage(),0,mode);
 }
});
test('A phoenix never retargets around cover or breaks fresh control',()=>{
 for(const mode of ['line','immune','control','stealth','dead','caster dead']){
  const {p,t,state,cast,tick,cues,damage,combat}=arena();
  cast();tick(63);assert.equal(cues('phoenix').length,1);
  if(mode==='line')state.arena.pillars.push({x:-4,z:0,radius:1.5,r:1.5});
  if(mode==='immune')combat.addEffect(t,'iceBlock',6);
  if(mode==='control')combat.addEffect(t,'blind',6);
  if(mode==='stealth')combat.addEffect(t,'stealth',6);
  if(mode==='dead')t.alive=false;
  if(mode==='caster dead')p.alive=false;
  tick(16);assert.equal(damage(),0,mode);assert.equal(cues('phoenixImpact').length,0,mode);
 }
});
test('Chaos Bolt ruptures only on contact. Receipt of healing is reduced by 40% and recovers on expiry',()=>{
 const {p,t,edge,cast,tick,cues,wound,combat}=arena('soul');
 const heal=()=>combat.heal(edge,t,100,'Test heal',{exact:true});
 cast();tick(50);assert.ok(!wound());assert.equal(heal(),100);
 tick(17);assert.ok(p.stats.damageByAbility['Chaos Bolt']>0);assert.equal(cues('chaosCrater').length,1);
 assert.ok(wound().remaining>5.7);assert.equal(wound().sourceId,p.id);
 assert.equal(heal(),60);assert.equal(combat.heal(edge,t,100,'Dreambloom',{echo:true}),60);
 combat.addEffect(t,'mortalWound',3,{pct:.4});assert.equal(heal(),60);
 assert.equal(combat.heal(edge,edge,100,'Test heal',{exact:true}),100);
 tick(98);assert.equal(heal(),60);
 tick(90);assert.ok(!wound());assert.equal(heal(),100);
});
test('A second Bolt refreshes one wound. Immunity, interrupted flights and reflect protect the original victim',()=>{
 for(const mode of ['repeat','shield','immune','pillar','reflect']){
  const {p,t,state,cast,tick,cues,wound,combat}=arena('soul');
  cast();tick(50);assert.ok(!wound());
  if(mode==='shield')t.shield=5000;
  if(mode==='immune')combat.addEffect(t,'iceBlock',6);
  if(mode==='reflect')combat.addEffect(t,'reflect',3);
  if(mode==='pillar')state.arena.pillars.push({x:-4,z:0,radius:1.5,r:1.5});
  tick(20);
  if(mode==='repeat'){
   tick(75);combat.damage(p,t,200,'Chaos Bolt',{school:'shadow'});
   assert.equal(wound().remaining,6);assert.equal([...t.effects.values()].filter(e=>e.type==='chaosRupture').length,1);
  }else if(mode==='shield'){
   assert.ok(wound());assert.ok(t.shield<5000);
  }else{
   assert.ok(!wound(),mode);
   if(mode==='reflect')assert.ok(combat.getEffect(p,'chaosRupture'));
   else assert.equal(cues('chaosCrater').length,0,mode);
  }
 }
});
