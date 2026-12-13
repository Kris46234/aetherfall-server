import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {getAbility} from '../packages/content/src/catalogue.js';
import {classExpansion,limitTalentPools} from '../packages/content/src/combat-tuning.js';
import {combatTuning} from '../packages/content/generated/combat-tuning.generated.js';

function fixture(classId,talents){
 const sim=createSimulation({random:()=>.99,arena:{x:32,z:22,pillars:[]},roster:[
  {id:'a',team:'a',classId,x:0,z:0,hp:7000,maxHp:10000,resource:1000,maxResource:1000,resourceRegen:0,talents},
  {id:'b',team:'b',classId:'warrior',x:7,z:0,maxHp:100000,hp:100000}
 ]});
 const {state,combat}=sim,p=state.units.get('a'),t=state.units.get('b');
 let sequence=0;
 function cast(id,targetId='b'){const r=sim.applyAction(p.id,{sequence:++sequence,abilityId:id,targetId});assert.ok(r.ok,id+' '+r.reason);}
 return {sim,p,t,combat,cast,steps(n){for(let i=0;i<n;i++)sim.step(1/30);},spell:id=>combat.prepareAbility(p,getAbility(id))};
}
test('Healing Surge is one shared talent, preserving every learned Tempest and Earthwarden path',()=>{
 const tree=combatTuning.trees.storm;
 const learned=tree.filter(n=>n.id==='storm_chain_spark');assert.equal(learned.length,1);
 assert.deepEqual(learned[0].req,['overloadpath']);
 assert.equal(learned[0].talentLane,'core');
 assert.deepEqual(tree.find(n=>n.id==='lavacore').req,['overloadpath']);
 for(const identity of ['lavacore','grounded']){
  const talents={stormamp:3,windfocus:1,overloadpath:1,[identity]:1,storm_chain_spark:1};
  assert.deepEqual(limitTalentPools('storm',talents),talents);
 }
});
test('Rewind opens Flashpoint earlier at each rank, without a free cast or cooldown reset',()=>{
 for(const [rank,width] of [[0,.45],[1,.55],[2,.65]]){
  const {p,cast,spell}=fixture('flame',{flame_rewind:rank});
  cast('flame.cinder_bolt');const original=p.cast;
  assert.equal(classExpansion.flashpointWindow(rank),width);
  p.cast.remaining=width+.001;assert.ok(!spell('flame.ember_lance').flashpoint);
  p.cast.remaining=width;cast('flame.ember_lance');
  assert.equal(p.cast,original);assert.equal(p.cooldowns.get('flame.ember_lance'),7);
 }
});
test('Rewind grants mana at save and at either kind of Alter Time return, exactly once',()=>{
 for(const early of [false,true]){
  const {p,cast,steps,combat}=fixture('flame',{flame_phoenix_guard:1,flame_rewind:2,counterheat:1});
  p.resource=100;cast('flame_phoenix_guard','a');assert.equal(p.resource,106);steps(31);
  if(early)cast('flame_phoenix_guard','a');steps(132);
  assert.ok(!combat.getEffect(p,'alterTime'));assert.equal(p.resource,112);
 }
});
test('Arc Battery shaves time off Wind Shear on Surge, even when mana is full',()=>{
 for(const rank of [0,1,2]){
  const {p,t,combat}=fixture('storm',{storm_arc_battery:rank});
  p.cooldowns.set('storm.wind_shear',6);
  combat.addEffect(p,'maelstrom',20,{stacks:75});
  combat.damage(p,t,50,'Arc Spark',{school:'storm'});
  assert.ok(combat.getEffect(p,'tempestBolts'));
  assert.equal(p.cooldowns.get('storm.wind_shear'),6-rank*.5);
 }
});
test('Flowing Mana supports both Shocks and spends only on a completed Slipstream Spark',()=>{
 for(const ice of [false,true]){
  const {p,t,combat,spell}=fixture('storm',{storm_grounding_aegis:+ice,storm_flowing_mana:2});
  const id='storm.flame_shock';assert.equal(spell(id).name,ice?'Frost Shock':'Flame Shock');
  p.cooldowns.set(id,5);
  combat.resolveAbility(p,spell('storm.arc_spark'),t);assert.equal(p.cooldowns.get(id),5);
  combat.addEffect(p,'expSlipstream',6);
  combat.addEffect(p,'expStormRebound',6,{stacks:1});
  combat.resolveAbility(p,spell('storm.arc_spark'),t);assert.equal(p.cooldowns.get(id),5);
  const spark=spell('storm.arc_spark');assert.equal(spark.slipstream,true);
  combat.resolveAbility(p,spark,t);assert.equal(p.cooldowns.get(id),4);
  assert.ok(!combat.getEffect(p,'expSlipstream'));
 }
});
test('Earthen Resurgence lets Healing Surge finish on the move, preserving regular interrupt rules',()=>{
 for(const mobile of [false,true]){
  const {p,sim,steps,cast}=fixture('storm',{storm_chain_spark:1,grounded:1,storm_resurgence:+mobile});
  cast('storm_chain_spark','a');assert.equal(p.cast.moveCast,mobile);
  sim.applyInput(p.id,{sequence:1,x:1,z:0});steps(24);
  assert.ok(p.x>0);
  assert.equal(p.hp>7000,mobile);
  assert.equal(p.shield>0,mobile);
  assert.equal(!!p.cooldowns.get('storm_chain_spark'),mobile);
 }
});
test('Reverse Entropy recovers Siphon once on a successful Backdraft hit and never on an ordinary Bolt',()=>{
 const {p,t,combat}=fixture('soul',{souldrain:1,soul_void_mend:1,soul_reverse_entropy:1});
 const id='soul.essence_siphon';assert.equal(getAbility(id).name,'Essence Siphon');
 p.cooldowns.set(id,5);combat.addEffect(p,'backdraft',4);
 combat.damage(p,t,80,'Chaos Bolt');assert.equal(p.cooldowns.get(id),3);
 combat.damage(p,t,80,'Chaos Bolt');assert.equal(p.cooldowns.get(id),3);
});
test('Solace of the Light recovers Power Shield at full mana, respecting the Pain gate',()=>{
 for(const pain of [false,true])for(const rank of [0,1,2]){
  const {p,t,combat,spell}=fixture('disc',{disc_shadow_word_pain:+pain,disc_solace:rank});
  const id='disc.power_shield';assert.equal(getAbility(id).name,'Power Shield');
  p.cooldowns.set(id,4);
  combat.resolveAbility(p,spell('disc.solace'),t);
  if(pain)combat.resolveAbility(p,spell('disc.solace'),t);
  assert.equal(p.cooldowns.get(id),4-rank*.5);
 }
});
