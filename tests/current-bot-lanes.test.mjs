import {createRandom} from '../packages/simulation/src/random.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import {createSimulation} from '../packages/simulation/src/index.js';
import {createAiHost,abilityListFor} from '../packages/server-core/src/ai-host.js';

const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function match(rows,rating=3600,pillars=[]){
 const size=rows.length/2;
 const sim=createSimulation({seed:38,arena:{x:32,z:22,pillars},roster:rows.map(([id,classId,x,z,hp=3000,talents={}])=>({
  id,team:id[0],classId,x,z,hp,maxHp:3000,speed:5.5,talents
 }))});
 const host=createAiHost(sim,{mode:size+'v'+size,difficulty:'normal',profile:{rating}});
 const units=[...sim.state.units.values()],bot=units[0],ai=host.controllerFor(bot);
 host.syncAll();
 ai.wait=0;ai.reactiveWait=0;
 function tick(n){
  for(let i=0;i<n;i++){host.step(bot,1/30);sim.step(1/30);}
 }
 return {sim,host,units,ai,tick};
}
for(const kind of ['meteor','infernal'])test(kind+' ring creates a real, delayed dodge without access to a future cast',()=>{
 const {units:[bot,enemy],ai,tick,sim}=match([['a','storm',3,0],['b',kind==='meteor'?'flame':'soul',-12,0,3000,{soul_summon_infernal:1}]]);
 ai.wait=2;
 assert.ok(sim.applyAction(enemy.id,{sequence:1,abilityId:kind==='meteor'?'flame.meteor':'soul_summon_infernal',x:0,z:0}).ok);
 tick(2);assert.ok(!ai.evade);assert.equal(bot.x,3);
 tick(8);assert.ok(ai.evade,'decision made while impact pending');
 tick(21);assert.ok(dist(bot,{x:0,z:0})>5.2);assert.equal(bot.hp,3000);assert.ok(!bot.has('stun'));
});
test('a player landing Meteor exactly on a slowed champion can still connect',()=>{
 const {units:[bot,enemy],ai,tick,sim}=match([['a','storm',0,0],['b','flame',-12,0]]);
 ai.wait=2;
 sim.combat.addEffect(bot,'slow',4,{pct:.5});
 assert.ok(sim.applyAction(enemy.id,{sequence:1,abilityId:'flame.meteor',x:0,z:0}).ok);
 tick(31);assert.ok(bot.hp<3000);assert.ok(dist(bot,{x:0,z:0})<=2.85);
});
test('friendly fields do not cause jukes. A rooted champion escapes hostile lava when free',()=>{
 const {sim,ai,tick,units:[bot,enemy]}=match([['a','flame',0,0],['b','flame',-12,0]]);
 ai.wait=3;
 const friendly={team:bot.team,source:bot,radius:3.6,until:3,x:0,z:0,next:2.9};
 sim.state.activeLava.push(friendly);
 tick(8);assert.ok(!ai.evade);assert.equal(bot.x,0);
 sim.state.activeLava.push({...friendly,source:enemy,team:enemy.team});sim.combat.addEffect(bot,'root',.24);
 tick(6);assert.equal(bot.x,0);
 tick(30);assert.ok(dist(bot,{x:0,z:0})>3.6);
});
test('3v3 non-carriers get clear of their ally’s imminent Living Bomb pool',()=>{
 const {units:[bot,ally,healer,enemy],ai,tick,sim}=match([
  ['a','soul',2,0],['a2','warrior',0,0],['a3','pala',12,0],
  ['b','flame',-15,0],['b2','shadow',-16,5],['b3','disc',-17,-2]]);
 ai.wait=3;
 sim.combat.addEffect(ally,'livingBomb',1.18,{sourceId:enemy.id,explosion:190,tickRemaining:1});
 tick(30);assert.ok(dist(bot,ally)>3.6);assert.ok(dist(bot,healer)<27);
});
test('stationary opponents and a single movement sample do not invite leading. Expert melee cut across sustained movement',()=>{
 for(const rating of [1600,3600]){
  const {units:[bot,t],ai,tick}=match([['a','warrior',0,0],['b','soul',10,0]],rating);
  ai.wait=3;tick(8);assert.equal(ai.leadPoint(t),null);
  for(let i=0;i<14;i++){t.z+=.155;tick(1);if(i===3)assert.equal(ai.leadPoint(t),null);}
  const p=ai.leadPoint(t);assert.equal(!!p,rating===3600);
  ai.moveToward(t,false);tick(1);
  if(p){assert.ok(p.z>t.z);assert.ok(bot.z/bot.x>t.z/t.x);}
  t.z+=9;tick(6);assert.equal(ai.leadPoint(t),null,'teleport invalidates the track');
 }
});
test('high-rated Fire Duelist can place Meteor on the projected line of a runner',()=>{
 const {units:[bot,t],ai,tick,host,sim}=match([['a','flame',0,0],['b','warrior',16,0]]);
 ai.wait=3;
 for(let i=0;i<15;i++){t.z+=.17;tick(1);}
 const spells=abilityListFor('flame',{}),i=spells.findIndex(a=>a.name==='Meteor'),point=ai.aimedImpact(t,spells[i]);
 assert.ok(point.groundTarget&&point.z>t.z);
 assert.ok(host.tryAbility(bot,i,point));assert.equal(sim.combat.getEffect(bot,'meteorPending').z,point.z);
 sim.combat.addEffect(t,'root',2);assert.equal(ai.aimedImpact(t,spells[i]),t);
});
test('ranged combatants sidestep for a sight line they can share with their healer',ctx=>{
 ctx.mock.method(Math,'random',createRandom(38));
 const {units:[bot,h,t],ai,tick,host}=match([['a','storm',-9,0],['a2','disc',-8,9],['b','warrior',8,0],['b2','sage',16,0]],3600,[{x:0,z:0,radius:2.2}]);
 tick(1);assert.ok(ai.lane?.point);
 assert.ok(dist(ai.lane.point,bot)<9);assert.ok(host.arena.los(ai.lane.point,t));assert.ok(host.arena.los(ai.lane.point,h));
 tick(45);assert.ok(host.arena.los(bot,t));assert.ok(dist(bot,t)>10);
});
test('experts swap pressure from shielded enemies to a wounded opponent out of healing sight',()=>{
 const {host,ai,sim,units:[bot,h,other,covered,out,medic]}=match([
  ['a','flame',-6,0],['a2','sage',-10,0],['a3','warrior',-7,3],
  ['b','shadow',1,-4,1170],['b2','wind',1,4,1240],['b3','disc',14,-4]
 ],3600,[{x:7,z:0,radius:2}]);
 ai.ratingProfile({min:.18,max:.24,interrupt:.6,kite:.6});
 assert.ok(host.arena.los(medic,covered)&&!host.arena.los(medic,out));
 covered.shield=710;sim.combat.addEffect(out,'chaosRupture',4,{pct:.4});
 ai.focus=covered;
 assert.equal(ai.coordinatedTarget([covered,out,medic]),out);assert.equal(ai.killWindow([covered,out,medic]),out);
 sim.combat.addEffect(out,'blind',3);assert.notEqual(ai.coordinatedTarget([covered,out,medic]),out);
});

test('a high-rated Paladin uses the new prayer heal for a damaged pair, with exactly the live spell cost',()=>{
 const {sim,ai,units:[u,ally,enemy,healer]}=match([
  ['a','pala',0,0,2440,{pala_word_of_glory:1}],['a2','wind',4,0,2240],
  ['b','warrior',20,0],['b2','disc',20,5]
 ]);
 const cost=abilityListFor('pala',u.talents).find(a=>a.name==='Word of Glory').cost;
 u.resource=cost;u.combatUntil=5;ally.combatUntil=5;
 ai.paladinHealer([u,ally],[enemy,healer],ai.ratingProfile({min:.2,max:.4,interrupt:.5,kite:.7}));
 assert.ok(u.cooldowns.get('pala_word_of_glory')>0);
 assert.equal(u.resource,0);
 const hp=u.hp;for(let i=0;i<31;i++)sim.step(1/30);
 assert.ok(u.hp>hp,'a prayer page reached the caster as well');
});
test('the controller never follows a freshly vanished target using a stale movement order',()=>{
 const {ai,sim,units:[u,t]}=match([['a','wind',0,0],['b','shadow',10,0]]);
 ai.moveToward(t);sim.combat.addEffect(t,'stealth',5);
 ai.tickMovement(.08);assert.equal(u.x,0);assert.equal(ai.moveIntent,null);
});
