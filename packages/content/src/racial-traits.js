// Both combat engines use this table. A trait reads the current hit, heal or
// control effect only. There are no proc counters, timers or per-unit histories.
(function(root){
 'use strict';
 const close=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2<=25;
 const far=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2>=225;
 const low=u=>u.hp<u.maxHp*.5;
 const healthy=u=>u.hp>u.maxHp*.75;
 const other=(a,b)=>a!==b&&a.team===b.team;
 const stun=type=>type==='stun'||type==='cheapStun'||type==='furyStun';
 function stunned(unit){
  if(typeof unit.has==='function')return !!(unit.has('stun')||unit.has('cheapStun')||unit.has('furyStun'));
  if(unit.effects)for(const effect of unit.effects.values()){
   if(stun(effect.type)&&(effect.remaining??effect.time)>0)return true;
  }
  return false;
 }

 // Every condition receives the trait owner first. Use the same percentage for
 // the combat multiplier and the description in the wardrobe.
 const definitions={
  human:[
   ['Resolve','guard',-1,'Take # less damage below half health.',low],
   ['Valour','hit',1,'Deal # more damage above 75% health.',healthy],
   ['Fellowship','give',1,'Heal other allies for # more.',other]
  ],
  dwarf:[
   ['Stonehide','guard',-1,'Take # less damage from foes within 5 m.',close],
   ['Hammerfall','hit',2,'Deal # more damage to shielded foes.',(u,foe)=>foe.shield>0],
   ['Ironheart','receive',2,'Receive # more healing while shielded.',u=>u.shield>0]
  ],
  gnome:[
   ['Quick Release','control',-4,'Roots on you are # shorter.',(u,type)=>type==='root'],
   ['Short Circuit','hit',2,'Deal # more damage to foes casting a spell.',(u,foe)=>!!foe.cast],
   ['Spare Charge','guard',-1,'Take # less damage above 50% mana or energy.',u=>u.resource>u.maxResource*.5]
  ],
  nightelf:[
   ['Moonsight','hit',1,'Deal # more damage from 15 m or farther.',far],
   ['Dusk Shroud','guard',-1,'Take # less damage above 75% health.',healthy],
   ['Light Sleeper','control',-3,'Sleep and polymorph on you are # shorter.',(u,type)=>type==='sleep'||type==='poly']
  ],
  orc:[
   ['Blood Rush','hit',1,'Deal # more damage below half health.',low],
   ['Iron Jaw','control',-2,'Stuns on you are # shorter.',(u,type)=>stun(type)],
   ['Thick Hide','guard',-2,'Take # less damage while stunned.',stunned]
  ],
  troll:[
   ['Blood Scent','hit',1,'Deal # more damage to foes below half health.',(u,foe)=>low(foe)],
   ['Regrowth','receive',1,'Your self-healing is # stronger.',(u,source)=>source===u],
   ['Elusive','guard',-1,'Take # less damage from 15 m or farther.',far]
  ],
  undead:[
   ['Hollow Will','control',-4,'Fears on you are # shorter.',(u,type)=>type==='fear'],
   ['Soul Hunger','hit',1,'Deal # more damage to foes above 75% health.',(u,foe)=>healthy(foe)],
   ['Last Breath','receive',2,'Receive # more healing below 30% health.',u=>u.hp<u.maxHp*.3]
  ],
  tauren:[
   ['Gore','hit',1,'Deal # more damage to foes within 5 m.',close],
   ['Endurance','guard',-2,'Hits for at least 10% of max health deal # less damage.',(u,foe,hit)=>hit>=u.maxHp*.1],
   ['Kinship','receive',1,'Receive # more healing from other allies.',other]
  ]
 };
 const traits={},rules={};
 for(const [id,list] of Object.entries(definitions)){
  rules[id]={};
  traits[id]=Object.freeze(list.map(([name,slot,percent,description,applies])=>{
   rules[id][slot]={scale:1+percent/100,applies};
   return Object.freeze([name,description.replace('#',Math.abs(percent)+'%')]);
  }));
 }
 Object.freeze(traits);
 const aliases={moonelf:'nightelf',hornkin:'tauren',revenant:'undead'};
 function race(id){
  if(id&&typeof id==='object')id=id.combatAncestry||id.fallbackAncestry;
  if(typeof id!=='string')return '';
  const key=id.startsWith('roster:')?id.slice(7,id.lastIndexOf('-')):id;
  return Object.hasOwn(aliases,key)?aliases[key]:Object.hasOwn(traits,key)?key:'';
 }
 const fighter=u=>u&&u.alive!==false&&!u.summon&&!u.isSummon&&!u.summonedUnit&&!u.summonKind&&!u.healingStreamTotem&&!u.netSummon;
 function scale(slot,unit,otherUnitOrType,hit){
  const rule=rules[race(unit.presentationAppearance||unit.appearance)]?.[slot];
  return rule&&rule.applies(unit,otherUnitOrType,hit)?rule.scale:1;
 }
 // As in both damage pipelines, evaluate the incoming hit after mitigation
 // and outgoing bonuses, before absorbing any of it with a shield.
 function damage(source,target,label,time,amount){
  if(!(amount>0)||!fighter(source)||!fighter(target)||source===target||source.team===target.team||/Thorns|Reverse Harm|Touch of Karma|Fire Shield|\(Reflected\)/i.test(label))return 1;
  const strike=scale('hit',source,target);
  return strike*scale('guard',target,source,amount*strike);
 }
 function healing(target,label,source,time,amount){
  if(!fighter(target)||!fighter(source)||target.hp>=target.maxHp||!(amount>=.5)||/Reverse Harm|Touch of Karma/i.test(label))return 1;
  return scale('give',source,target)*scale('receive',target,source);
 }
 function control(target,type){
  return fighter(target)?scale('control',target,type):1;
 }
 root.AETHER_RACIAL_TRAITS=Object.freeze({damage,healing,control,race,traits});
})(globalThis);
