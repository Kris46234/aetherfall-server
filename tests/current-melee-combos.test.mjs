import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {createAiHost} from '../packages/server-core/src/ai-host.js';
import {classExpansion} from '../packages/content/src/combat-tuning.js';

const classes=[
 ['wind','wind.zephyr_palm','Rising Sun Kick','expOpenHand','Open Hand'],
 ['shadow','shadow.night_slash','Umbral Pounce','expAftercut','Aftercut'],
 ['warrior','warrior.mortal_swing','Rend','expIronEcho','Iron Echo']
];
function arena(classId,talents={},seed=1){
 const sim=createSimulation({seed,arena:{x:34,z:26,pillars:[]},roster:[
  {id:'a',team:'a',classId,talents,maxResource:1000,resource:1000,resourceRegen:0,x:0,z:0},
  {id:'b',team:'b',classId:'warrior',maxHp:50000,hp:50000,x:3,z:0}]});
 const {combat,state}=sim,p=state.units.get('a'),t=state.units.get('b');
 let sequence=0;
 return {sim,p,t,combat,state,press:abilityId=>{const r=sim.applyAction('a',{abilityId,targetId:t.id,sequence:++sequence});assert.ok(r.ok,abilityId+' '+r.reason);},
  run(n){for(let i=0;i<n;i++)sim.step(1/30);},
  grant:(key,time=4)=>combat.addEffect(p,key,time),
  get:key=>combat.getEffect(p,key),
  beats:()=>state.events.filter(e=>e.cue==='meleeFollowup'),
  hits:()=>state.events.filter(e=>e.type==='damage'&&e.followup)};
}
for(const [id,button,starter,key,name] of classes){
 test(id+' sets up a guaranteed follow-up from a real cast without a new action',()=>{
  const f=arena(id);
  if(id==='wind')f.grant('risingSunReady');
  f.press(id==='wind'?button:id==='shadow'?'shadow.umbral_pounce':'warrior.rend');
  assert.equal(f.get(key)?.remaining,4,starter);
  f.run(32);f.press(button);assert.ok(!f.get(key));
  const resource=f.p.resource,gcd=f.p.gcd,counter=f.p.lastActionSequence;
  f.run(26);
  const events=f.hits();assert.ok(events.length>=1&&events.length<=3);
  assert.equal(events.reduce((s,e)=>s+e.amount,0),28);
  assert.ok(events.every(e=>e.ability===name&&!e.critical));
  assert.equal(f.beats().length,events.length);
  assert.equal(f.p.lastActionSequence,counter);assert.ok(f.p.gcd<gcd);
  assert.equal(f.p.resource,resource);assert.equal(f.p.stats.damageByAbility[name],28);
  if(id==='wind')assert.equal(f.get('flow')?.stacks,1);
  if(id==='shadow')assert.equal(f.get('shadowMarks')?.stacks,1);
 });
 test(id+' has three non-repeating patterns and no dry streak longer than three normal hits',()=>{
  const f=arena(id);
  let dry=0,prev=-1;const seen=new Set();
  const attack=classExpansion.followups[id].attack;
  for(let k=0;k<42;k++){
   const start=f.beats().length,hitStart=f.hits().length,at=f.state.time;
   f.combat.damage(f.p,f.t,35,attack,{exact:true,melee:true});f.run(26);
   const beats=f.beats().slice(start);
   if(!beats.length){assert.ok(++dry<=3);continue;}
   dry=0;
   const variant=beats[0].variant;
   assert.notEqual(variant,prev);prev=variant;seen.add(variant);
   const count={wind:[1,2,3],shadow:[1,2,1],warrior:[1,1,2]}[id][variant];
   const amounts=count===3?[8,8,12]:count===2?[14,14]:[28];
   const delay=id==='warrior' ? .36 : .28;
   const interval=count===1 ? 0 : count===3 ? .235 : id==='warrior' ? .34 : .29;
   assert.deepEqual(classExpansion.followupTiming(id,variant),{delay,interval});
   assert.deepEqual(beats.map(e=>e.beat),amounts.map((_,i)=>i));
   assert.deepEqual(f.hits().slice(hitStart).map(e=>e.amount),amounts);
   for(const e of beats){
    const late=e.time-at-delay-e.beat*interval;
    assert.ok(late>=-.0001&&late<1/30+.0001,'impact should land on the first available simulation tick');
   }
  }
  assert.equal(seen.size,3);
 });
 test(id+' never repeats a primary miss or breaks fresh control with an extra hit',()=>{
  for(const why of ['blind','stun','range','death','evade','sight','iceBlock','stealth','casterHidden']){
   const f=arena(id);f.grant(key);
   if(why==='evade')f.combat.addEffect(f.t,'evasion',2,{pct:1});
   f.press(button);
   if(why==='blind')f.combat.addEffect(f.t,'blind',5);
   if(why==='stun')f.combat.addEffect(f.p,'stun',3);
   if(why==='range')f.t.x=13;
   if(why==='iceBlock'||why==='stealth')f.combat.addEffect(f.t,why,3);
   if(why==='casterHidden')f.combat.addEffect(f.p,'stealth',3);
   if(why==='death')f.t.alive=false;
   if(why==='sight')f.state.arena.pillars.push({x:1.5,z:0,radius:.4});
   f.run(20);assert.equal(f.hits().length,0,why);assert.equal(f.beats().length,0,why);
   if(why==='evade')assert.ok(f.get(key));
   if(why==='blind')assert.ok(f.combat.getEffect(f.t,'blind'));
  }
 });
 test(id+' bots can spend the guaranteed hit in all arena brackets',()=>{
  for(const mode of ['1v1','2v2','3v3']){
   const f=arena(id),host=createAiHost(f.sim,{mode,difficulty:'hard'});
   f.grant(key);if(id==='wind')f.grant('expTailwind');
   host.syncAll();
   const ctrl=host.controllerFor(f.p);
   // Suppress open-control decisions only. Leave every damage choice available.
   if(id==='wind')for(const k of ['wind.incapacitate','wind.valley_sweep'])f.p.cooldowns.set(k,15);
   if(id==='warrior'){
    f.p.cooldowns.set('warrior.intimidating_shout',10);
    f.combat.addEffect(f.t,'bleed',6,{sourceId:'a',label:'Rend',value:30,interval:1});
   }
   host.syncAll();ctrl.dps([f.p],[f.t],{tier:2,interrupt:.5});
   f.run(26);assert.equal(f.p.stats.damageByAbility[name],28,mode);
  }
 });
}
test('Quickened Chi shortens the channel once per combo and Jade Reservoir shortens Willow Guard once',()=>{
 const f=arena('wind',{wind_quickened_chi:2,wind_jade_reservoir:1});
 f.grant('expOpenHand');f.p.cooldowns.set('wind.fists_of_fury',10);
 f.press('wind.zephyr_palm');f.run(30);
 assert.ok(Math.abs(f.p.cooldowns.get('wind.fists_of_fury')-8)<1e-6);
 f.p.cooldowns.set('wind.willow_guard',12);
 for(let i=0;i<4;i++)f.combat.damage(f.p,f.t,25,'Fists of Fury',{melee:true});
 assert.equal(f.p.cooldowns.get('wind.willow_guard'),10);
});
test('Venomous Wounds counts ticks only and does not shorten a longer Relentless window',()=>{
 const f=arena('shadow',{shadow_venomous_wounds:1,shadow_relentless_strikes:2});
 f.combat.damage(f.p,f.t,8,'Garrote');
 for(let i=0;i<3;i++)f.combat.damage(f.p,f.t,8,'Poison',{periodic:true});
 assert.ok(!f.get('expAftercut'));
 f.combat.damage(f.p,f.t,8,'Poison',{periodic:true});
 assert.equal(f.get('expAftercut').remaining,4);
 f.combat.damage(f.p,f.t,28,'Eviscerate',{melee:true});
 assert.equal(f.get('expAftercut').remaining,6);
 for(let i=0;i<4;i++)f.combat.damage(f.p,f.t,8,'Poison',{periodic:true});
 assert.equal(f.get('expAftercut').remaining,6);
});
test('Execution Rhythm shortens Charge only below the threshold and only once',()=>{
 for(const low of [true,false]){
  const f=arena('warrior',{war_execution_rhythm:1});
  f.t.hp=low?8000:45000;f.grant('expIronEcho');f.p.cooldowns.set('warrior.charge',10);
  f.press('warrior.mortal_swing');f.run(30);
  assert.ok(Math.abs(f.p.cooldowns.get('warrior.charge')-(low?7:9))<1e-6);
 }
});


test('Open Hand waits for a simultaneous Flurry Strikes burst without losing its finisher',()=>{
 const f=arena('wind',{wind_threefold_path:1,wind_flurry_strikes:1});
 f.grant('expOpenHand');f.grant('expThreefold',8);
 f.press('wind.zephyr_palm');f.run(17);
 assert.equal(f.beats().length,0);
 assert.equal(f.state.events.filter(e=>e.type==='damage'&&e.ability==='Flurry Strikes').length,3);
 f.run(17);
 assert.deepEqual(f.beats().map(e=>e.tick),[18,25,32]);
 assert.deepEqual(f.hits().map(e=>e.amount),[8,8,12]);
});
test('Breaking contact after the opening jab cancels the remaining two hits',()=>{
 for(const interrupt of ['leave','stun','blind','immune','dead']){
  const f=arena('wind');f.grant('expOpenHand');f.press('wind.zephyr_palm');f.run(11);
  assert.deepEqual(f.hits().map(e=>e.amount),[8]);
  if(interrupt==='leave')f.t.x=15;
  if(interrupt==='stun')f.combat.addEffect(f.p,'stun',2);
  if(interrupt==='blind')f.combat.addEffect(f.t,'blind',2);
  if(interrupt==='immune')f.combat.addEffect(f.t,'iceBlock',2);
  if(interrupt==='dead')f.p.alive=false;
  f.run(7);f.t.x=3;f.run(20);
  assert.deepEqual(f.hits().map(e=>e.amount),[8],interrupt);
  assert.equal(f.beats().length,1);
 }
});

test('A slow frame still checks new immunity between each delayed hit',()=>{
 const q=new classExpansion.Followups(),c={alive:true,cls:'wind',team:'ally'},t={alive:true,team:'enemy'};
 const hits=[];
 const api={
  get:(unit,key)=>unit[key],time:e=>e.remaining,rank:()=>0
 };
 let draw=0;
 api.comboRandom=()=>draw++===0?0:.9;
 q.onHit(api,c,t,'Zephyr Palm',false,0);
 assert.equal(q.pending[0]?.variant,2);
 q.step(1,api,()=>true,(_c,_t,_label,amount)=>{
  hits.push(amount);t.iceBlock={remaining:2};return true;
 });
 assert.deepEqual(hits,[8]);assert.equal(q.pending.length,0);
});
