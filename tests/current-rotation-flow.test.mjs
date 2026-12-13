import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {createAiHost} from '../packages/server-core/src/ai-host.js';
import {getClass} from '../packages/content/src/catalogue.js';

function setup(classId,talents={}){
 const sim=createSimulation({random:()=>.99,arena:{x:32,z:24,pillars:[]},roster:[
  {id:'a',team:'a',classId,talents,x:0,z:0,maxHp:100000,hp:100000,maxResource:1000,resource:1000,resourceRegen:0},
  {id:'b',team:'b',classId:'warrior',x:3,z:0,maxHp:100000,hp:95000},
  {id:'c',team:'b',classId:'warrior',x:classId==='warrior'?20:5,z:2,maxHp:100000,hp:100000}
 ]});
 const {state,combat}=sim,p=state.units.get('a'),t=state.units.get('b');
 const prep=name=>{
  const spell=getClass(classId).abilities.map(a=>combat.prepareAbility(p,a)).find(a=>a.name===name);
  assert.ok(spell,name+' available');
  return spell;
 };
 const get=key=>combat.getEffect(p,key);
 const ai=()=>{p.cooldowns.set('warrior.intimidating_shout',10);const host=createAiHost(sim,{mode:'1v1',difficulty:'hard'});host.syncAll();host.controllerFor(p).dps([p],[t],{tier:2,interrupt:.58});};
 return {sim,p,t,combat,prep,get,ai};
}
for(const [talents,spell,key,dot,n] of [
 [{soul_nightfall:1},'Unstable Affliction','expNightfall','Soul Scar',6],
 [{soul_void_mend:1,soul_cinderwake:1},'Chaos Bolt','expCinderwake','Immolate',3]
]){
 test(spell+' keeps the proc earned during its cast for the next one',()=>{
  const {combat,p,t,prep,get}=setup('soul',talents),paid=prep(spell);
  for(let i=0;i<n;i++){
   for(const e of p.effects.values())e.remaining-=1.01;
   combat.damage(p,t,10,dot,{periodic:true});
  }
  assert.ok(get(key));
  combat.resolveAbility(p,paid,t);
  assert.ok(get(key),'old cast cannot spend the new preparation');
  const next=prep(spell);
  assert.ok(next.castTime<paid.castTime);
  if(key==='expNightfall')assert.equal(next.cost,0);
  combat.resolveAbility(p,next,t);assert.equal(get(key),null);
 });
}
test('Rebound holds two separate payoffs, spends once per cast, retains its expiry',()=>{
 const {sim,p,t,combat,prep,get}=setup('storm',{storm_mana_well:1});
 const casting=prep('Arc Spark');
 combat.resolveAbility(p,prep('Totem Mastery'),p);
 combat.resolveAbility(p,casting,t);
 assert.equal(get('expStormRebound').stacks,1,'a normal Spark already casting cannot use the instant');
 combat.damage(p,t,10,'Tempest Bolt');
 for(let i=0;i<10;i++)sim.step(1/30);
 combat.damage(p,t,10,'Tempest Bolt');
 assert.equal(get('expStormRebound').stacks,2);
 combat.resolveAbility(p,prep('Totem Mastery'),p);
 assert.equal(get('expStormRebound').stacks,2);
 for(let i=0;i<15;i++)sim.step(1/30);
 const left=get('expStormRebound').remaining;
 combat.resolveAbility(p,prep('Forked Current'),t);
 assert.equal(get('expStormRebound').stacks,1,'cleave uses only one');
 assert.equal(get('expStormRebound').remaining,left);
 const spark=prep('Arc Spark');assert.equal(spark.castTime,0);assert.equal(spark.cost,0);
 combat.resolveAbility(p,spark,t);assert.equal(get('expStormRebound'),null);
 assert.equal(get('tempestBolts').stacks,2,'the two full builders and a Fork start a new Surge');
});
test('Warrior bot converts Rend to Gushing Wound while the bleed is active',()=>{
 const {combat,p,t,ai,get}=setup('warrior');
 combat.addEffect(t,'bleed',8,{sourceId:p.id,label:'Rend',interval:1,value:12});
 combat.addEffect(p,'gushingWoundReady',7);
 ai();assert.equal(get('gushingWoundReady'),null);assert.ok(p.stats.damageByAbility['Gushing Wound']>0);
});
test('Warrior bot keeps the Rend bonus for a prepared Swing',()=>{
 const {combat,p,t,ai,get}=setup('warrior');
 combat.addEffect(t,'bleed',8,{sourceId:p.id,label:'Rend',interval:1,value:12});
 combat.addEffect(p,'gushingWoundReady',7);combat.addEffect(p,'empoweredSwing',6,{pct:.3});
 ai();assert.ok(get('gushingWoundReady'));assert.ok(p.stats.damageByAbility['Mortal Swing']>0);
});

// Exercise the real action path, including target checks and channel timing.
function match(cls,talents){
 const f=setup(cls,talents);
 let sequence=0;
 function press(name,targetId='b'){
  const a=f.prep(name);
  return f.sim.applyAction('a',{sequence:++sequence,abilityId:a.id,targetId});
 }
 function run(n){for(let i=0;i<n;i++)f.sim.step(1/30);}
 function cast(name,targetId){const r=press(name,targetId);assert.equal(r.ok,true,name+' '+r.reason);}
 return {...f,press,cast,run};
}
test('Flashpoint can be deliberately woven at the end of Cinder Bolt, never queues or overwrites it',()=>{
 const {press,cast,run,p,prep}=match('flame');
 cast('Cinder Bolt');const castInProgress=p.cast;
 assert.equal(press('Ember Lance').reason,'already_casting');
 run(32);assert.equal(p.cooldowns.get(prep('Ember Lance').id)||0,0);
 assert.equal(prep('Ember Lance').flashpoint,true);
 cast('Ember Lance');assert.equal(p.cast,castInProgress);assert.equal(p.gcd,0);
 assert.equal(press('Ember Lance').reason,'cooldown');
 run(15);assert.equal(p.cast,null);assert.equal(prep('Ember Lance').flashpoint,undefined);
});
test('Slipstream survives an instant Spark, then moves with a normal cast and spends once',()=>{
 const {sim,p,cast,run,combat,get,prep}=match('storm');
 cast('Forked Current');assert.ok(get('expSlipstream'));
 combat.addEffect(p,'expStormRebound',5,{stacks:1});cast('Arc Spark');assert.ok(get('expSlipstream'));
 run(32);cast('Arc Spark');assert.ok(p.cast?.moveCast);
 sim.applyInput('a',{x:0,z:1,sequence:1});run(4);assert.ok(p.z>0&&p.cast);
 run(60);assert.ok(!get('expSlipstream'));assert.ok(!prep('Arc Spark').moveCast);
});
test('Soul Thread requires your own Scar plus full Affliction or Immolate and checks range every tick',()=>{
 for(const [type,n,owner,walk] of [['unstableAffliction',2,'a',false],['unstableAffliction',3,'c',false],['unstableAffliction',3,'a',true],['burn',1,'a',true]]){
  const {sim,p,t,combat,cast,run}=match('soul');
  combat.addEffect(t,'soulScar',12,{sourceId:'a'});
  combat.addEffect(t,type,12,{sourceId:owner,stacks:n,label:type==='burn'?'Immolate':'Unstable Affliction'});
  cast('Essence Siphon');assert.equal(p.cast.moveCast,walk);
  assert.equal(p.cast.duration,type==='burn'?1.5:2.5);
  sim.applyInput('a',{sequence:1,x:0,z:1});run(3);
  assert.equal(p.z>0,walk);assert.equal(p.cast.moveSpeedMultiplier,walk?.6:0);
  t.x=30;const hp=t.hp;combat.channelTick(p,p.cast);assert.equal(t.hp,hp);
 }
});
test('Renewal empowerment grants mobile Verdant Mend, then normal movement rules resume',()=>{
 const {sim,p,combat,cast,run,prep}=match('sage');p.hp-=2000;
 combat.addEffect(p,'renewalVerdant',9);cast('Verdant Mend','a');
 sim.applyInput('a',{sequence:1,x:0,z:1});run(3);assert.ok(p.z>0&&p.cast?.moveCast);
 run(64);assert.ok(p.hp>98000);assert.ok(!prep('Verdant Mend').moveCast);
});
test('only a completed infused Holy Light feeds Holy Shock',()=>{
 for(const cancel of [true,false]){
  const {p,sim,cast,combat,prep,run}=match('pala');
  combat.addEffect(p,'infusion',10);const shock=prep('Holy Shock').id;p.cooldowns.set(shock,5);
  cast('Holy Light','a');assert.equal(p.gcd,.75);assert.equal(p.cast.duration,.75);
  if(cancel)sim.applyInput('a',{sequence:1,x:0,z:1});
  run(24);assert.equal(p.gcd,0);assert.ok(Math.abs(p.cooldowns.get(shock)-(cancel?4.2:2.2))<.01);
 }
});
for(const [targetId,next,key,talents] of [['b','Shadow Mend','expTurnToMercy',{}],['a','Smite','expTurnToJudgement',{}],['a','Mind Spike','expTurnToJudgement',{disc_dark_archangel:1}]]){
 test('third Penance bolt prepares '+next+' once',()=>{
  const {cast,prep,run,get}=match('disc',talents),base=prep(next).castTime;
  cast('Penance',targetId);run(24);assert.ok(!get(key));run(24);
  assert.ok(get(key));assert.equal(prep(next).castTime,base*.75);
  cast(next,targetId==='a'?'b':'a');run(46);assert.ok(!get(key));assert.equal(prep(next).castTime,base);
 });
}
test('cancelled Penance and expired Slipstream grant no stored follow-up',()=>{
 const d=match('disc');d.cast('Penance');d.run(20);d.cast('Penance');d.run(50);assert.ok(!d.get('expTurnToMercy'));
 const s=match('storm');s.cast('Forked Current');s.run(183);assert.ok(!s.prep('Arc Spark').moveCast);
});

test('a bot weaves Lance without dropping Bolt, but respects Spell Reflect and breakable control',()=>{
 for(const block of [null,'reflect','poly']){
  const {sim,p,t,cast,combat,run,prep}=match('flame');
  t.x=14;
  const host=createAiHost(sim,{mode:'2v2',difficulty:'hard'});
  cast('Cinder Bolt');run(38);
  if(block)combat.addEffect(t,block,2);
  const current=p.cast;
  host.controllerFor(p).wait=0;
  host.step(p,1/30);
  assert.equal(!!p.cooldowns.get(prep('Ember Lance').id),!block,block||'clear shot');
  assert.equal(p.cast,current);
 }
});
test('caster bots exploit mobile spells to step away from melee, keeping their cast',()=>{
 for(const cls of ['soul','storm']){
  const {sim,p,t,cast,combat}=match(cls);
  if(cls==='soul'){
   combat.addEffect(t,'soulScar',12,{sourceId:'a'});
   combat.addEffect(t,'unstableAffliction',12,{sourceId:'a',stacks:3});
   cast('Essence Siphon');
  }else{
   cast('Forked Current');cast('Arc Spark');
  }
  const current=p.cast,host=createAiHost(sim,{mode:'2v2',difficulty:'hard'});
  host.controllerFor(p).wait=0;
  host.step(p,1/30);
  assert.equal(p.cast,current);
  assert.equal(p.ai.moveIntent?.away,true,cls);
  host.step(p,1/30);
  assert.ok(p.x<0,'move away from pressure on '+cls);
 }
});
