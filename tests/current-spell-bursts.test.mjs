import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {getClass} from '../packages/content/src/catalogue.js';

function arena(classId,talents={},seed=1,solo=false){
 const roster=[
  {id:'a',classId,talents,x:0,z:0},{id:'b',classId:'warrior',x:4,z:0},
  ...solo?[]:[{id:'c',classId:'warrior',hp:1700,x:0,z:5},{id:'d',classId:'warrior',hp:6000,x:-6,z:0}]
 ].map(unit=>({maxHp:30000,hp:11000,maxResource:100,resource:75,resourceRegen:0,team:unit.id==='b'?'red':'blue',...unit}));
 const sim=createSimulation({seed,random:()=>.99,arena:{x:40,z:40,pillars:[]},roster});
 const {state,combat}=sim,[p,t,ally,other]=[...state.units.values()];
 let sequence=0;
 const cast=(abilityId,to=t)=>{
  const result=sim.applyAction('a',{abilityId,targetId:to.id,sequence:++sequence});
  assert.ok(result.ok,abilityId+' '+result.reason);
 };
 const tick=n=>{for(let i=0;i<n;i++)sim.step(1/30);};
 return {sim,state,combat,p,t,ally,other,cast,tick,events:(type,ability)=>state.events.filter(e=>e.type===type&&e.ability===ability),
  cues:burst=>state.events.filter(e=>e.cue==='spellBurst'&&e.burst===burst)};
}
test('Paladin pays 60% of each previous cost including learned spells, free spells stay free',()=>{
 const before=[5.7,7.6,9.5,0,0,7.6,0,4.8,0,11.4,11.4,7.6,9.5,0,9.5];
 const spells=getClass('pala').abilities;
 assert.equal(spells.length,before.length);
 for(const [i,a] of spells.entries())assert.equal(a.cost,Math.round(before[i]*60)/100,a.name);
 const {p,cast}=arena('pala',{pala_judgement:1});p.resource=10;
 cast('pala_judgement');assert.equal(p.cooldowns.get('pala_judgement'),9);assert.equal(p.resource,18);
});
test('Dragon Breath damages before applying disorient and respects reflection, immunity and DR',()=>{
 for(const mode of ['normal','reflect','immune','DR']){
  const {p,t,combat,cast}=arena('flame',{flame_dragon_breath:1});
  if(mode==='immune')combat.addEffect(t,'iceBlock',4);
  if(mode==='reflect')combat.addEffect(t,'reflect',4);
  if(mode==='DR'){combat.applyCrowdControl(t,'blind',3,'disorient');combat.removeEffect(t,'blind','ended');}
  cast('flame_dragon_breath');
  if(mode==='normal'||mode==='DR'){
   assert.equal(p.stats.damageByAbility['Dragon Breath'],189);assert.equal(combat.getEffect(t,'blind').remaining,mode==='DR'?1.5:3);
  }else{
   assert.equal(t.hp,11000);assert.ok(!combat.getEffect(t,'blind'));
   if(mode==='reflect')assert.ok(combat.getEffect(p,'blind'));
  }
 }
});
test('Living Bomb leaves stationary lava on expiry with three independent position checks',()=>{
 const {p,cast,state,t,tick,events,cues}=arena('flame',{flame_meteor_spear:1});
 cast('flame_meteor_spear');tick(179);assert.equal(state.activeLava.length,0);t.x=7;tick(3);
 assert.equal(cues('lava').length,1);assert.equal(state.activeLava[0].x,7);assert.equal(state.activeLava[0].team,p.team);
 tick(30);t.x=12;tick(30);t.x=5;tick(30);
 assert.equal(state.activeLava.length,0);
 assert.deepEqual(events('damage','Molten Ground').map(e=>e.amount),[38,38]);
 assert.equal(events('damage','Molten Ground').every(e=>e.targetId==='b'&&e.periodic),true);
});
test('Cleansing Living Bomb in time prevents both the eruption and the pool',()=>{
 const {cast,combat,t,tick,cues,events}=arena('flame',{flame_meteor_spear:1});
 cast('flame_meteor_spear');tick(40);combat.removeEffect(t,'livingBomb','dispelled');tick(260);
 assert.equal(cues('lava').length,0);assert.equal(events('damage','Living Bomb Explosion').length,0);
});
test('Word of Glory launches one page per player and checks cover again on arrival',()=>{
 const {cast,tick,ally,other,state,cues,events}=arena('pala',{pala_word_of_glory:1});
 cast('pala_word_of_glory',ally);assert.equal(cues('prayerPage').length,3);assert.equal(cues('prayerBook').length,1);
 assert.equal(events('healing','Word of Glory').length,1);
 state.arena.pillars.push({x:other.x/2,z:0,r:1,radius:1});tick(24);assert.equal(events('healing','Book of Glory').length,0);
 tick(8);assert.deepEqual(events('healing','Book of Glory').map(e=>e.targetId),['a','c']);
});
const rolls=[
 ['flame',{},'flame.ember_lance','comets','Twin Comets',2],
 ['soul',{soul_pandemic_bloom:1},'soul_pandemic_bloom','widow','Widowflight',1],
 ['disc',{disc_dark_archangel:1},'disc.smite','weave','Lightweave',6],
 ['pala',{},'pala.holy_light','angel',"Seraph's Grace",1],
 ['sage',{},'sage.verdant_mend','butterfly','Meadowwing',1]
];
for(const [cls,talents,id,key,name,count] of rolls)test(name+' triggers on real casts, travels and can also miss its roll',()=>{
 let success=false,miss=false;
 for(let seed=1;seed<40&&(!success||!miss);seed++){
  const {cast,p,t,ally,tick,cues,events}=arena(cls,talents,seed);
  cast(id,['sage','pala'].includes(cls)?ally:t);
  tick(110);
  const hits=events(['flame','soul'].includes(cls)?'damage':'healing',name);
  if(cues(key).length){
   assert.equal(cues(key).length,1);assert.equal(hits.length,count);assert.equal(p.lastActionSequence,1);
   if(cls==='disc'){
    assert.deepEqual(hits.map(e=>e.targetId),['c','a','c','a','c','a']);
    assert.deepEqual(cues('weaveBolt').map(e=>e.beat),[0,1,2,3,4,5]);
   }
   if(cls==='flame')assert.equal(p.stats.damageByAbility[name],62);
   if(cls==='soul')assert.ok(p.stats.damageByAbility[name]>0);
   if(cls==='pala')assert.equal(hits[0].targetId,ally.id);
   if(cls==='sage')assert.equal(hits[0].targetId,p.id);
   success=true;
  }else{assert.equal(hits.length,0);miss=true;}
 }
 assert.ok(success&&miss,'both outcomes');
});
test('No angel on an interrupted, infused or instant Holy Light',()=>{
 for(let seed=1;seed<=10;seed++)for(const type of ['instant','infused','interrupt']){
  const {combat,p,cast,tick,ally,cues}=arena('pala',{pala_radiant_riposte:1},seed);
  if(type!=='interrupt')combat.addEffect(p,type==='infused'?'infusion':'expRadiantRiposte',8);
  cast('pala.holy_light',ally);
  if(type==='interrupt')combat.applyCrowdControl(p,'stun',2,'stun');
  tick(95);assert.equal(cues('angel').length,0,type);
 }
});
test('Lightweave cannot land a bolt that was out of reach at launch',()=>{
 for(let seed=1;seed<40;seed++){
  const {cast,tick,cues,events,ally}=arena('disc',{disc_dark_archangel:1},seed);
  cast('disc.smite');
  for(let i=0;i<80&&!cues('weave').length;i++)tick(1);
  if(!cues('weave').length)continue;
  ally.x=35;tick(7);ally.x=0;tick(50);
  assert.deepEqual(cues('weaveBolt').map(e=>e.beat),[1,2,3,4,5]);
  assert.deepEqual(events('healing','Lightweave').map(e=>e.targetId),['a','c','a','c','a']);
  return;
 }
 assert.fail('no Lightweave in sample');
});
test('Lightweave in a duel cannot redirect the three ally bolts to its caster',()=>{
 for(let seed=1;seed<40;seed++){
  const {cast,tick,cues,events}=arena('disc',{disc_dark_archangel:1},seed,true);
  cast('disc.smite');tick(98);
  if(cues('weave').length){assert.deepEqual(events('healing','Lightweave').map(e=>e.targetId),['a','a','a']);return;}
 }
 assert.fail('no Lightweave in sample');
});

test('Match Details can rebuild per-target totals after the event queue drains without enlarging regular snapshots',async()=>{
 const {CoopRoom}=await import('../packages/server-core/src/coop-room.js');
 const {arenaLayouts}=await import('../packages/content/src/arena-layouts.js');
 let token=0;
 const room=new CoopRoom({code:'MTRS',seed:37,format:'1v1',arena:arenaLayouts.create('jade-summit'),tokenFactory:()=>String(++token)});
 for(const [clientId,classId] of [['one','flame'],['two','warrior']]){room.join({clientId,classId,format:'1v1'});room.setReady(clientId,true);}
 assert.ok(room.start('one').ok);
 const sim=room.simulation,[one,two]=[...sim.state.units.values()];
 const d=sim.combat.damage(one,two,125,'Example',{exact:true}).amount;
 const h=sim.combat.heal(two,two,45,'Example',{exact:true});
 sim.drainEvents();
 assert.equal(room.snapshotFor('one').world.reportSequence,undefined);
 const world=room.snapshotFor('one',true).world;
 assert.equal(world.reportSequence,sim.state.eventSequence);
 assert.deepEqual(world.units.find(u=>u.id===one.id).recipients,[[two.id,d,0]]);
 assert.deepEqual(world.units.find(u=>u.id===two.id).recipients,[[two.id,0,h]]);
 room.phase='ended';
 assert.deepEqual(room.snapshotFor('two').world.units[0].recipients,world.units[0].recipients);
});
