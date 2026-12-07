/* Shared Stormwarden utility rules. No network/client flag grants protection. */
(function(root){
 'use strict';
 const talentAbilities={
  storm_grounding_totem:{name:'Grounding Totem',from:'Healing Stream Totem',icon:'⚡',type:'groundingTotem',school:'storm',range:0,cast:0,cd:35,cost:14,value:0,offGlobal:true,canUseWhileCasting:true,tip:'Plant a destroyable 220-health totem for 8 sec. Redirect direct hits from cast-time magic and channels aimed at allies within 18m and line of sight, including instant procs of those spells. Does not absorb DoTs, instant-only spells, melee or crowd control. Replaces Healing Stream Totem.'},
  storm_tremor_totem:{name:'Tremor Totem',from:'Healing Stream Totem',icon:'🪨',type:'tremorTotem',school:'storm',range:0,cast:0,cd:40,cost:14,value:0,offGlobal:true,canUseWhileCasting:true,tip:'Plant a destroyable 180-health totem for 8 sec. Allies within 18m and line of sight break free from Fear and Polymorph and are immune to both while protected. Does not remove stuns, sleep or disorients. Replaces Healing Stream Totem.'}
 };
 const specs={groundingTotem:{hp:220,duration:8,color:0x86d9ff,name:'Grounding Totem'},tremorTotem:{hp:180,duration:8,color:0xe3bd78,name:'Tremor Totem'},healingStreamTotem:{hp:280,duration:10,color:0x72e9ce,name:'Healing Stream Totem'}};
 // These are direct hits of spells with a cast/channel, not their periodic tails.
 const castHits=new Set(['Cinder Bolt','Arc Spark','Stormkeeper Arc Spark','Tempest Bolt','Chaos Bolt','Immolate','Unstable Affliction','Essence Siphon','Smite','Mind Spike','Penance','Radiant Penance']);
 function canGround(source,label,periodic=false){return !periodic&&castHits.has(label)&&['flame','storm','soul','disc','sage','pala'].includes(source?.classId||source?.cls);}
 function protects(totem,ally,kind,los){
  if(!totem?.alive||!ally?.alive||totem.hp<=0||totem===ally||ally.summonKind||ally.healingStreamTotem||totem.summonKind!==kind||!totem.team||totem.team!==ally.team)return false;
  const lifetime=totem.effects?.get?.('totemLifetime')||(Array.isArray(totem.effects)?totem.effects.find(e=>e.type==='totemLifetime'):null);
  if(lifetime&&(lifetime.remaining??lifetime.time)<=0)return false;
  if(Number.isFinite(totem.expiresAt)&&Number.isFinite(totem.game?.time)&&totem.expiresAt<=totem.game.time)return false;
  return Math.hypot(totem.x-ally.x,totem.z-ally.z)<=18&&(!los||los(totem,ally));
 }
 function findTotem(units,ally,kind,los){for(const totem of units)if(protects(totem,ally,kind,los))return totem;return null;}
 root.AETHER_STORM_SPIRITS={talentAbilities,specs,canGround,protects,findTotem};
})(globalThis);
