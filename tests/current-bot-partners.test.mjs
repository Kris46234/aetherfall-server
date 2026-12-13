import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {createAiHost} from '../packages/server-core/src/ai-host.js';

function fixture(medic,mode='2v2',rating=1600){
 const roster=[
  ['ally1','warrior',0,0],['ally2',medic,-9,0],['enemy1','wind',4,0],['enemy2','disc',9,0]
 ];
 if(mode==='3v3')roster.push(['ally3','soul',-4,7],['enemy3','flame',6,8]);
 const sim=createSimulation({seed:9,roster:roster.map(([id,classId,x,z])=>({
  id,team:id.startsWith('ally')?'a':'b',classId,x,z,maxHp:3000,hp:3000,speed:5.5
 }))});
 const host=createAiHost(sim,{mode,difficulty:'normal',profile:{rating}});
 host.syncAll();
 const [dps,healer,foe,medicFoe,second]=sim.state.units.values();
 const used=[],tryAbility=host.tryAbility.bind(host);
 host.tryAbility=(u,i,t)=>{
  const success=tryAbility(u,i,t);
  if(success)used.push({unit:u,slot:i,target:t,at:sim.state.time});
  return success;
 };
 function tick(seconds,...actors){
  for(let step=0;step<Math.round(30*seconds);step++){
   for(const actor of actors)host.step(actor,1/30);
   sim.step(1/30);
  }
 }
 return {sim,host,dps,healer,foe,medicFoe,second,tick,used};
}

for(const [cls,aura] of [['sage','hot'],['pala','bestowFaith'],['disc','shield']]){
 for(const mode of ['2v2','3v3'])test(mode+' '+cls+' opens on the pressured partner at entry rating',()=>{
  const {dps,healer,foe,second,tick,used}=fixture(cls,mode);
  const target=second||dps;
  if(second){foe.x=target.x+3;foe.z=target.z;}
  foe.targetId=target.id;
  tick(.65,healer);
  assert.equal(used[0]?.target?.id,target.id);
  assert.ok(target.has(aura));
 });
}

test('coverage does not delay urgent triage, break friendly stealth or absorb through smoke',()=>{
 const {sim,host,dps,healer,foe,second}=fixture('disc','3v3');
 foe.targetId=dps.id;
 const ai=host.controllerFor(healer),cover=()=>ai.coverEngagement([healer,dps,second],[foe],{skill:.6});
 second.hp=1110;
 assert.equal(cover(),false);
 second.hp=3000;second.z=18;
 sim.combat.addEffect(dps,'stealth',1);
 host.syncAll();
 assert.equal(cover(),false);
 for(let i=0;i<32;i++)sim.step(1/30);
 sim.combat.placeSmokeBomb(foe,dps,3);
 host.syncAll();
 cover();
 assert.equal(dps.shield,0);
});

test('a human is evaluated by the same factors as an otherwise identical bot',()=>{
 const {host,dps,healer,foe}=fixture('sage');
 const ai=host.controllerFor(foe);
 const ordinary=ai.targetWinConditionScore(dps,[dps,healer]);
 host.player=dps;
 assert.equal(ai.targetWinConditionScore(dps,[dps,healer]),ordinary);
});

test('a healer partner does not pull DPS away from a visible target by selecting them',()=>{
 const {host,dps,healer,foe,tick,used}=fixture('sage');
 host.player=healer;host.target=dps;
 tick(3,dps);
 assert.ok(foe.hp<foe.maxHp);
 assert.ok(used.some(a=>a.unit===dps&&a.target===foe));
});

test('the basic peel protects a healer even at 1600 and higher rating recognises the swap earlier',()=>{
 for(const [rating,hp,shouldPeel] of [[1600,1500,true],[1600,2100,false],[3600,2100,true]]){
  const {host,dps,healer,foe}=fixture('pala','2v2',rating);
  const ai=host.controllerFor(dps);
  const d=ai.ratingProfile({min:.30,max:.60,interrupt:.48,kite:.42});
  healer.hp=hp;foe.x=-7;foe.targetId=healer.id;
  let target;
  ai.peelAttacker=(attacker,ally)=>{target=ally;return attacker===foe;};
  assert.equal(ai.tryTeamPeel([dps,healer],[foe],d),shouldPeel);
  if(shouldPeel)assert.equal(target,healer);
 }
});

test('healer route reuses a safe goal between ticks but invalidates on smoke and movement',()=>{
 const {host,dps,healer,foe}=fixture('sage');
 const ai=host.controllerFor(healer);
 const point=ai.healLinePoint(dps,[foe]);
 assert.ok(point);
 assert.equal(ai.healLinePoint(dps,[foe]),point);
 dps.z+=2;
 const moved=ai.healLinePoint(dps,[foe]);
 assert.notEqual(moved,point);
 host.smokeBlocks=()=>true;
 assert.equal(ai.healLinePoint(dps,[foe]),null);
});
