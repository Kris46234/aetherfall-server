import test from 'node:test';
import assert from 'node:assert/strict';
import {createSimulation} from '../packages/simulation/src/index.js';
import {getAbility} from '../packages/content/src/catalogue.js';
import {abilityListFor} from '../packages/server-core/src/ai-host.js';
import {createAIControllerClass} from '../packages/server-core/generated/ai-controller.generated.js';

function arena(classId,talents){
 const s=createSimulation({seed:71,arena:{x:40,z:40,pillars:[]},roster:[
  {id:'caster',team:'blue',classId,talents,x:0,z:0,maxHp:20000,hp:7000,resource:500,maxResource:1000,resourceRegen:0},
  {id:'ally',team:'blue',classId:'warrior',x:3,z:0,maxHp:20000,hp:8000},
  {id:'foe',team:'red',classId:'warrior',x:0,z:5,maxHp:20000,hp:18000}
 ]});
 const c=s.combat,u=s.state.units.get('caster'),ally=s.state.units.get('ally'),foe=s.state.units.get('foe');
 let sequence=0;
 const cast=(abilityId,targetId)=>assert.equal(s.applyAction('caster',{sequence:++sequence,abilityId,targetId}).ok,true,abilityId);
 const tick=seconds=>{for(let i=0;i<Math.ceil(seconds*30);i++)s.step(1/30);};
 return {u,c,ally,foe,cast,tick,get:(key,target=u)=>c.getEffect(target,key),prepare:id=>c.prepareAbility(u,getAbility(id))};
}

test('Radiant Riposte wins the instant heal and saves Infusion and its refund for the next Holy Light',()=>{
 const {u,c,cast,tick,get,prepare}=arena('pala',{pala_radiant_riposte:1,fastlight:2});
 c.addEffect(u,'infusion',10);
 c.addEffect(u,'expRadiantRiposte',8);
 const first=prepare('pala.holy_light'),mana=u.resource;
 assert.equal(first.castTime,0);
 cast(first.id,'ally');
 assert.equal(u.cast,null);
 assert.equal(u.resource,mana-first.cost);
 assert.equal(get('expRadiantRiposte'),null);
 assert.ok(get('infusion'));
 tick(1.7);
 const next=prepare(first.id),before=u.resource;
 assert.equal(next.castTime,.75);
 cast(first.id,'ally');
 assert.equal(u.resource,before-next.cost+6);
 assert.equal(get('infusion'),null);
});

test('a Riposte earned mid-cast is still available after the hard cast completes',()=>{
 const {u,c,cast,tick,prepare}=arena('pala',{pala_radiant_riposte:1});
 cast('pala.holy_light','ally');
 assert.ok(u.cast);
 c.addEffect(u,'expRadiantRiposte',8);
 tick(1.8);
 assert.equal(prepare('pala.holy_light').castTime,0);
});

for(const spike of [false,true])test((spike?'Mind Spike':'Smite')+' keeps a mid-cast Revelation and triggers Reprieve only on the free cast',()=>{
 const {u,c,cast,tick,get,foe,prepare}=arena('disc',{disc_dark_archangel:Number(spike),disc_painful_revelation:1,disc_umbral_reprieve:1});
 const pain=()=>c.damage(u,foe,10,'Shadow Word: Pain',{periodic:true,school:'shadow'});
 pain();tick(1.1);pain();tick(1.1);
 const spell=prepare('disc.smite');
 assert.equal(spell.name,spike?'Mind Spike':'Smite');
 assert.ok(spell.cost>0);
 cast(spell.id,'foe');
 assert.ok(u.cast);
 pain();
 assert.ok(get('expRevelation'));
 tick(1.7);
 assert.equal(u.cast,null);
 assert.equal(get('expUmbralReprieve'),null);
 const free=prepare(spell.id);
 assert.equal(free.cost,0);
 assert.equal(free.castTime,spell.castTime*.7);
 cast(spell.id,'foe');
 tick(1.2);
 assert.ok(get('expUmbralReprieve'));
 assert.equal(get('expRevelation'),null);
 assert.equal(prepare(spell.id).cost,spell.cost);
});

test('Dream Echo waits for a different target, copies once and leaves Fae Bloom available for the next actual cast',()=>{
 const {u,c,cast,tick,get,ally}=arena('sage',{sage_dream_echo:1,sage_fae_bloom:1});
 cast('sage.blooming_echo','ally');
 tick(1.7);
 const remaining=get('dreamEcho',ally).remaining;
 c.heal(u,ally,100,'Verdant Mend');
 assert.equal(get('dreamEcho',ally).remaining,remaining);
 c.addEffect(u,'expFaeBloom',6);
 const before=ally.hp;
 c.heal(u,u,100,'Verdant Mend');
 assert.ok(ally.hp>before);
 assert.equal(get('dreamEcho',ally),null);
 assert.ok(get('expFaeBloom'));
 const once=ally.hp;
 c.heal(u,u,100,'Verdant Mend');
 assert.equal(ally.hp,once);
 cast('sage.blooming_echo','ally');
 assert.equal(get('expFaeBloom'),null);
 tick(8.2);
 assert.equal(get('dreamEcho',ally),null);
});

function healerBot(cls,talents,game={}){
 const spells=abilityListFor(cls,talents),active=new Set();
 const AI=createAIControllerClass({unitAbilities:()=>spells,unitTalentRank:(_,id)=>talents[id],dist:()=>5});
 const u={cls,resource:0,gcd:0,cds:spells.map(()=>0),has:key=>active.has(key)};
 return {bot:new AI(game,u),u,spells,active};
}

test('bots recognise half-cost Shock and Shield, and free Smite or Mind Spike',()=>{
 for(const [cls,talents,name,proc,factor] of [
  ['pala',{pala_beacon_mercy:1},'Holy Shock','expBeaconMercy',.5],
  ['disc',{disc_luminous_devotion:1},'Power Shield','expDevotion',.5],
  ['disc',{disc_painful_revelation:1},'Smite','expRevelation',0],
  ['disc',{disc_dark_archangel:1,disc_painful_revelation:1},'Mind Spike','expRevelation',0]
 ]){
  const {bot,u,spells,active}=healerBot(cls,talents),slot=spells.findIndex(a=>a.name===name);
  u.resource=spells[slot].cost*factor;
  assert.equal(bot.canAffordSpell(slot),false);
  active.add(proc);
  assert.equal(bot.canAffordSpell(slot),true);
  if(factor){u.resource-=.01;assert.equal(bot.canAffordSpell(slot),false);}
 }
});

test('Lifesage partners mark a second injured ally then cast Mend on the first, without delaying emergency triage',()=>{
 const actions=[];
 const {bot,u,spells,active}=healerBot('sage',{sage_dream_echo:1},{arena:{los:()=>true},tryAbility:(_,slot,target)=>{actions.push([spells[slot].name,target.id]);return true;}});
 u.resource=100;
 const main={alive:true,hp:72,maxHp:100,id:'main',effects:[]},other={...main,hp:80,id:'other',effects:[]};
 bot.healUrgency=ally=>100-ally.hp;
 const act=()=>bot.spreadPreventiveHealing([other,main],[],{tier:2});
 assert.equal(act(),true);
 other.effects.push({type:'dreamEcho',source:u,time:6});
 active.add('emeraldFlight');
 assert.equal(act(),true);
 main.hp=20;
 assert.equal(act(),false);
 assert.deepEqual(actions,[['Dream Echo','other'],['Verdant Mend','main']]);
});
