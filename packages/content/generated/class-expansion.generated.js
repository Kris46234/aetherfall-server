/* Branch expansion: shared, deterministic combat decisions for offline and online.
   Engines adapt state access; this module never deals secondary damage or healing. */
(function(root){
 'use strict';
 const node=(id,name,icon,lane,req,desc)=>({id,name,icon,talentLane:lane,req,desc,max:1,x:lane==='left'?20:80,y:90});
 const nodes={
  flame:[
   node('flame_ashen_reservoir','Ashen Reservoir','🔥','left',['meteorimpact'],'Your periodic Fire damage gathers Ash, once each second. At four Ash, your next Ember Lance within 8 sec deals 18% more damage and costs 3 less mana. Ash lasts 20 sec; the empowerment cannot stack.'),
   node('flame_falling_star','Falling Star','☄️','left',['flame_ashen_reservoir'],'Meteor striking an enemy already affected by your burn or Living Bomb prepares a free, instant Cinder Bolt for 8 sec. Can occur once every 12 sec, regardless of enemies hit.'),
   node('flame_pyric_cadence','Pyric Cadence','🌋','left',['meteorimpact'],'After Ember Lance hits, landing Cinder Bolt within 6 sec reduces Meteor cooldown by 2 sec. Can occur once every 6 sec.'),
   node('flame_flashfire','Flashfire','✨','right',['counterheat'],'Blazing Step makes your next Ember Lance within 6 sec cost no mana and deal 12% more damage. Can occur once every 8 sec.'),
   node('flame_temporal_weave','Temporal Weave','⏳','right',['flame_flashfire'],'Landing Cinder Bolt followed by Ember Lance within 6 sec reduces Blazing Step cooldown by 2 sec. Can occur once every 6 sec.'),
   node('flame_borrowed_flame','Borrowed Flame','🔶','right',['counterheat'],'Alter Time shortens your next two Cinder Bolt casts by 25% for 10 sec. Instant bolts preserve these charges. Can occur once every 20 sec on activation.')
  ],
  soul:[
   node('soul_lingering_misery','Lingering Misery','🕯️','left',['pandemic'],'Essence Siphon against an enemy with your Soul Scar, Creeping Torment and Unstable Affliction extends each by 1 sec, up to 15 sec. Can occur once every 3 sec across all targets.'),
   node('soul_nightfall','Nightfall','🌑','left',['soul_lingering_misery'],'Every six damaging ticks of Soul Scar, Creeping Torment or Unstable Affliction prepare a free, instant Unstable Affliction for 10 sec. Only one tick counts each second; progress lasts 20 sec.'),
   node('soul_malignant_bloom','Malignant Bloom','🧫','left',['soul_pandemic_bloom'],'Your periodic afflictions gather up to three Malice, once each second. Each stack increases your next Pandemic Bloom by 8%. Malice lasts 12 sec and is consumed when the spell hits.'),
   node('soul_roaring_embers','Roaring Embers','🔥','right',['soul_void_mend'],'Chaos Bolt extends your Immolate on its target by 3 sec, up to 12 sec. Can occur once every 6 sec. Does not apply Immolate to an unburned enemy.'),
   node('soul_cinderwake','Cinderwake','💚','right',['soul_roaring_embers'],'Every three damaging Immolate ticks prepare your next Chaos Bolt with a 20% shorter cast time for 10 sec. Only one tick counts each second. This empowerment cannot stack.'),
   node('soul_siphoned_flame','Siphoned Flame','🟢','right',['soul_void_mend'],'Essence Siphon against your Immolate empowers your next Immolate within 8 sec: its initial hit deals 25% more damage and costs no mana. Can occur once every 8 sec; periodic damage is unchanged.')
  ],
  disc:[
   node('disc_luminous_devotion','Luminous Devotion','✦','left',['disc_evangelism'],'Three effective Atonement heals prepare your next Power Shield at 50% reduced mana cost for 8 sec. Only one heal counts each second, regardless of allies healed. Progress lasts 20 sec.'),
   node('disc_penitent_shelter','Penitent Shelter','🪽','left',['disc_luminous_devotion'],'Power Shield empowers Penance damage and Penance Atonement healing by 12% for 6 sec. Can occur once every 10 sec; all bolts within the window benefit.'),
   node('disc_enduring_covenant','Enduring Covenant','🕊️','left',['disc_evangelism'],'When Shadow Mend restores health, the Atonement it applies lasts 3 sec longer, up to 17 sec. Can occur once every 6 sec across all allies.'),
   node('disc_painful_revelation','Painful Revelation','🕯️','right',['disc_shadow_word_pain'],'Every three damaging Shadow Word: Pain ticks prepare a free Smite or Mind Spike with a 30% shorter cast time for 8 sec. A cast already in progress will leave this bonus for the next one. Only one tick counts each second. Progress lasts 20 sec.'),
   node('disc_twilight_reparation','Twilight Reparation','🌓','right',['disc_evangelism'],'Shadow Mend opens a 6 sec opportunity: your next Smite or Mind Spike prepares a Shadow Mend with 20% increased healing for 8 sec. Can prepare this healing bonus once every 8 sec.'),
   node('disc_duality','Duality','⚖️','right',['disc_twilight_reparation'],'Alternate direct Holy damage from Smite, Solace or Penance with Shadow damage from Mind Spike or Shadow Word: Pain. Completing the pair within 6 sec restores 3 mana, at most once every 4 sec.')
  ],
  wind:[
   node('wind_threefold_path','Threefold Path','☯️','left',['tigerdash'],'Land three different primary attacks within 8 sec to empower your next Zephyr Palm or Rising Sun Kick: it costs no Energy and deals 20% more damage for 8 sec. Channel ticks and secondary hits do not count. Can occur once every 12 sec.'),
   node('wind_flurry_strikes','Flurry Strikes','👊','left',['wind_threefold_path'],'When your Threefold Path attack lands, unleash three rapid strikes for 77 Physical damage each. These extra hits do not build Flow, Chi or Tigereye Brew.'),
   node('wind_sunrise_return','Sunrise Return','🌅','left',['tigerdash'],'After Rising Sun Kick, Cloudstep Kick or Chi Explosion within 6 sec reduces Fists of Fury or Hurricane Strikes cooldown by 2 sec. Can occur once every 8 sec.'),
   node('wind_jade_reservoir','Jade Reservoir','🍃','right',['cyclonetech'],'The first damaging hit of Fists of Fury or Hurricane Strikes restores 6 Energy and takes 2 sec off Willow Guard. Can occur once every 12 sec across all targets.'),
   node('wind_willow_counter','Willow Counter','🥊','right',['wind_jade_reservoir'],'Willow Guard empowers Fists of Fury and Hurricane Strikes damage by 12% for 6 sec. All strikes within the window benefit.')
  ],
  storm:[
   node('storm_closed_circuit','Closed Circuit','⚡','left',['lavacore'],'Two Arc Sparks striking your Lightning Rod prepare your next Forked Current to deal 20% more damage for 8 sec. Only one Arc Spark counts each second. Progress lasts 12 sec.'),
   node('storm_rolling_thunder','Rolling Thunder','⛈️','left',['storm_closed_circuit'],'Forked Current hitting your Lightning Rod restores 3 mana and reduces Stormkeeper cooldown by 1 sec. Can occur once every 4 sec, regardless of enemies hit.'),
   node('storm_stone_to_sky','Stone to Sky','🪨','right',['grounded'],'Healing Surge prepares your next Arc Spark within 8 sec to cost no mana, cast 40% faster and deal 15% more damage. Can occur once every 8 sec.'),
   node('storm_earths_answer','Earth’s Answer','💧','right',['grounded'],'Four damaging Arc Sparks or Forked Currents prepare Healing Surge with 40% reduced mana cost and 20% increased healing for 8 sec. Only one hit counts each second. Progress lasts 20 sec; the empowerment cannot stack.')
  ],
  sage:[
   node('sage_summers_pact','Summer’s Pact','☀️','right',['barkskin'],'When Renewal Tide or Swiftmend restores health, the healed ally deals 6% more damage for 6 sec. Can occur once every 12 sec across all allies. Does not stack, and copied healing cannot trigger it.'),
   node('sage_grove_cadence','Grove Cadence','🌿','left',['wildgrowth'],'Three effective periodic heals from your HoTs or Spirit Blossom prepare your next Verdant Mend: 20% shorter cast time and 25% increased healing for 8 sec. Only one heal counts each second. Can occur once every 10 sec.'),
   node('sage_canopy_cycle','Canopy Cycle','🌳','left',['sage_grove_cadence'],'Effective Verdant Mend healing on an ally carrying two different healing-over-time effects from you reduces Spirit Blossom or Dream Breath cooldown by 2 sec. Can occur once every 4 sec.'),
   node('sage_lucid_reservoir','Lucid Reservoir','🦋','right',['barkskin'],'A direct heal that overheals by at least 1% of the target’s maximum health stores one Lucid charge, once each second. Up to three charges increase your next Renewal Tide or Swiftmend by 10% each. Charges last 12 sec.'),
   node('sage_fae_bloom','Fae Bloom','🌺','right',['barkskin'],'Fae Retreat prepares a free Blooming Echo or Dream Echo for 6 sec. Its initial healing is increased by 30%; periodic healing is unchanged. Can occur once every 8 sec.')
  ],
  pala:[
   node('pala_beacon_mercy','Beacon’s Mercy','🕯️','left',['guardianlight'],'Effective Holy Light healing on your Beacon prepares your next Holy Shock with 20% increased healing and 50% reduced mana cost for 8 sec. Can occur once every 10 sec.'),
   node('pala_lasting_light','Lasting Light','🪽','left',['pala_beacon_mercy'],'Effective Holy Shock healing on your Beacon extends its duration by 4 sec, up to 16 sec. Can occur once every 6 sec across all allies.'),
   node('pala_radiant_riposte','Radiant Riposte','⚔️','right',['radiance'],'Land Righteous Strike and Judgment within 6 sec, in either order, to make your next Holy Light instant for 8 sec. This takes priority over Infusion of Light, leaving it available for your following cast until it expires. Can occur once every 12 sec.'),
   node('pala_crusader_reprieve','Crusader’s Reprieve','🔔','right',['radiance'],'Effective Holy Shock healing reduces Judgment cooldown by 2 sec and empowers your next Righteous Strike to deal 30% more damage for 6 sec. Can occur once every 6 sec; Divine Toll does not trigger this effect.')
  ],
  warrior:[
   node('war_sudden_execution','Sudden Execution','💀','left',['executioner'],'Two Mortal Swings against enemies below 35% health prepare your next Mortal Swing to cost no Rage and deal 20% more damage for 8 sec. Only one hit counts each second; progress lasts 12 sec. Can occur once every 12 sec.'),
   node('war_weight_of_steel','Weight of Steel','⚔️','left',['executioner'],'Charge prepares your next Mortal Swing for 6 sec. Against an enemy carrying your Rend, that swing deals 12% more damage. The preparation is consumed by a successful Mortal Swing.'),
   node('war_blood_reservoir','Blood Reservoir','🩸','right',['battlehardened'],'Three damaging Rend or Gushing Wound ticks prepare your next Rend or Gushing Wound to cost no Rage and deal 20% more initial damage for 8 sec. Only one tick counts each second; bleed damage is unchanged.'),
   node('war_sanguine_recovery','Sanguine Recovery','🏆','right',['war_blood_reservoir'],'Rend or Gushing Wound striking an enemy already carrying your bleed reduces Victory Rush cooldown by 2 sec. Can occur once every 6 sec. Does not add another healing effect.')
  ]
 };
 const profiles={
  ash:{color:0xffa94c,accent:0xff4d24,shape:'embers',sound:'proc'},
  chrono:{color:0xffd672,accent:0x97d7ff,shape:'clock',sound:'proc'},
  affliction:{color:0x9c73df,accent:0xbdf166,shape:'sigil',sound:'shadow'},
  chaos:{color:0x72ff4d,accent:0xffb251,shape:'flame',sound:'proc'},
  penance:{color:0xffebae,accent:0xffffff,shape:'halo',sound:'holy'},
  twilight:{color:0xb99aff,accent:0xffe4ac,shape:'crescent',sound:'proc'},
  combo:{color:0xffd780,accent:0x88ffe4,shape:'slashes',sound:'wind'},
  jade:{color:0x70ffc1,accent:0xeaffb5,shape:'leaves',sound:'proc'},
  tempest:{color:0x9eeaff,accent:0x8394ff,shape:'arcs',sound:'proc'},
  earth:{color:0xcabb85,accent:0x8ce8d6,shape:'stones',sound:'proc'},
  grove:{color:0xa4ff99,accent:0xf7df97,shape:'leaves',sound:'natureHeal'},
  dream:{color:0xc3a7ff,accent:0x87f5dd,shape:'petals',sound:'proc'},
  beacon:{color:0xffec9c,accent:0xffffff,shape:'halo',sound:'holy'},
  avenger:{color:0xffd05f,accent:0xfff7c7,shape:'rays',sound:'proc'},
  steel:{color:0xffb56b,accent:0xd9e4ed,shape:'slashes',sound:'proc'},
  blood:{color:0xdb5971,accent:0xffbe8a,shape:'embers',sound:'proc'}
 };
 const buffDefs={
  expSoulFracture:['Soul Fracture','🟣','affliction',[]],
  expPhoenixSparks:['Phoenix Sparks','🔥','ash',['Cinder Bolt']],
  expDawnbell:['Dawnbell','🔔','avenger',['Righteous Strike']],
  expTwilightScript:['Twilight Script','📜','twilight',['Smite','Mind Spike']],
  expOpenHand:['Open Hand','👊','combo',['Zephyr Palm']],
  expAftercut:['Aftercut','🌙','twilight',['Night Slash']],
  expIronEcho:['Iron Echo','⚔️','steel',['Mortal Swing']],
  expSlipstream:['Slipstream','⚡','tempest',['Arc Spark']],
  expTurnToMercy:['Turn to Mercy','🕊️','penance',['Shadow Mend']],
  expTurnToJudgement:['Turn to Judgement','🌓','twilight',['Smite','Mind Spike']],
  expMagmaConductor:['Magma Conductor','🌋','tempest',['Arc Spark','Forked Current']],
  expSummersPact:['Summer’s Pact','☀️','grove',[]],
  expAshenLance:['Ashen Lance','🔥','ash',['Ember Lance']],expFallingStar:['Falling Star','☄️','ash',['Cinder Bolt']],expFlashfire:['Flashfire','✨','chrono',['Ember Lance']],expBorrowedFlame:['Borrowed Flame','⏳','chrono',['Cinder Bolt']],
  expNightfall:['Nightfall','🌑','affliction',['Unstable Affliction']],expMalice:['Malice','🧫','affliction',['Pandemic Bloom']],expCinderwake:['Cinderwake','💚','chaos',['Chaos Bolt']],expSiphonedFlame:['Siphoned Flame','🔥','chaos',['Immolate']],
  expDevotion:['Luminous Devotion','✦','penance',['Power Shield']],expPenitentShelter:['Penitent Shelter','🪽','penance',['Penance']],expRevelation:['Painful Revelation','🕯️','twilight',['Smite','Mind Spike']],expReparation:['Twilight Reparation','🌓','twilight',['Shadow Mend']],
  expRadiantPurpose:['Radiant Purpose','🌠','penance',['Smite','Mind Spike','Penance','Solace','Shadow Word: Pain']],expUmbralReprieve:['Umbral Reprieve','🌒','twilight',['Shadow Mend']],
  expTailwind:['Tailwind','💨','jade',['Zephyr Palm']],
  expCloudstepRise:['Cloudstep Ascendance','🌅','combo',['Zephyr Palm','Rising Sun Kick']],
  expThreefold:['Threefold Path','☯️','combo',['Zephyr Palm','Rising Sun Kick']],expWillowCounter:['Willow Counter','🥊','jade',['Fists of Fury','Hurricane Strikes']],
  expClosedCircuit:['Closed Circuit','⚡','tempest',['Forked Current']],expStoneToSky:['Stone to Sky','🪨','earth',['Arc Spark']],expEarthAnswer:['Earth’s Answer','💧','earth',['Healing Surge']],expStormRebound:['Storm Rebound','⛈️','tempest',['Arc Spark','Forked Current']],
  expGroveCadence:['Grove Cadence','🌿','grove',['Verdant Mend']],expLucid:['Lucid Reservoir','🦋','dream',['Renewal Tide','Swiftmend']],expFaeBloom:['Fae Bloom','🌺','dream',['Blooming Echo','Dream Echo']],
  expBeaconMercy:['Beacon’s Mercy','🕯️','beacon',['Holy Shock']],expRadiantRiposte:['Radiant Riposte','⚔️','avenger',['Holy Light']],expCrusaderReprieve:['Crusader’s Reprieve','🔔','avenger',['Righteous Strike']],
  expSuddenExecution:['Sudden Execution','💀','steel',['Mortal Swing']],expWeightSteel:['Weight of Steel','⚔️','steel',['Mortal Swing']],expBloodReservoir:['Blood Reservoir','🩸','blood',['Rend','Gushing Wound']]
 };
 const effectMeta=Object.fromEntries(Object.entries(buffDefs).map(([key,[label,icon]])=>[key,{label,icon,buff:true}]));
 effectMeta.expThreefold.description='Your next Zephyr Palm or Rising Sun Kick costs no Energy and deals 20% more damage. This is an additional multiplier, never a replacement for Rising Sun Kick.';
 effectMeta.expMagmaConductor.description='Your next normal Arc Spark or Forked Current deals 20% more damage. Tempest Bolts and Stormkeeper preserve this effect.';
 effectMeta.expSummersPact.description='Damage dealt increased by 6%. Granted by a Lifesage’s effective Renewal Tide or Swiftmend; does not stack.';
 effectMeta.expTailwind.description='Your next Zephyr Palm costs half Energy. A free Palm from Threefold Path preserves Tailwind.';
 effectMeta.expCloudstepRise.description='Your next Rising Sun Kick deals 12% more damage and costs half as much Energy. Cloudstep Kick prepared this follow-up by completing an alternating attack sequence.';
 effectMeta.expStormRebound.description='Your next normal Arc Spark is instant and costs no mana, or your next Forked Current deals 15% more damage. Store up to 2 charges for 8 sec. Each cast uses one. Tempest Bolts and Stormkeeper preserve both.';
 effectMeta.expSlipstream.description='You can cast your next Arc Spark while moving. Instant casts preserve Slipstream.';
 effectMeta.expTurnToMercy.description='Your next Shadow Mend takes 25% less time to cast, down to 0.75 sec.';
 effectMeta.expTurnToJudgement.description='Your next Smite or Mind Spike takes 25% less time to cast, down to 0.75 sec.';
 effectMeta.expSoulFracture.description='At 2 stacks the next Soul Scar or Immolate tick deals 28 extra damage and restores 22 health. Only one tick counts each second.';
 effectMeta.expPhoenixSparks.description='Your next Cinder Bolt triggers Phoenix Sparks, dealing 34 extra base damage and bringing Ember Lance back 1 sec sooner.';
 effectMeta.expDawnbell.description='Left-click an enemy in melee range. Your next Righteous Strike rings Dawnbell for 18 extra damage and takes 1 sec off Holy Shock.';
 effectMeta.expTwilightScript.description='Your next Smite or Mind Spike adds 14 base damage and heals your most injured ally with Atonement for 42.';
 const followupDamage=28;
 effectMeta.expOpenHand.description='Your next Zephyr Palm that deals damage triggers up to three quick strikes for '+followupDamage+' base damage in total.';
 effectMeta.expAftercut.description='Your next Night Slash that deals damage triggers a shadow combo for '+followupDamage+' base damage in total.';
 effectMeta.expIronEcho.description='Your next Mortal Swing that deals damage triggers a follow-through for '+followupDamage+' base damage in total.';
 const actionHighlights=Object.fromEntries(Object.entries(buffDefs).filter(([,def])=>def[3].length).map(([key,[,,profile,abilities]])=>[key,{abilities,profile}]));
 const cls=c=>c?.cls||c?.classId;
 const unitId=u=>u?.id??u?.netId;
 const canonicalLabel=value=>String(value||'').replace(/ Tick$/,'');
 const live=(api,u,key)=>{const e=api.get(u,key);return e&&api.time(e)>0?e:null;};
 const has=(api,c,id)=>api.rank(c,id)>0;
 const ready=(api,c,id,key)=>has(api,c,id)&&live(api,c,key);
 const owns=(api,c,t,predicate)=>!!t&&api.effects(t).some(e=>api.time(e)>0&&api.owned(e,c)&&predicate(e));
 const effectName=e=>e.label||e.name||e.type;
 const affliction=e=>['soulScar','agony','unstableAffliction'].includes(e.type);
 const periodicAffliction=label=>['Soul Scar','Creeping Torment','Unstable Affliction'].includes(label);
 const hotLabel=label=>['Blooming Echo','Rejuvenate','Spirit Blossom','Lifebloom','Dream Breath'].includes(label);
 const primaryWind=new Set(['Zephyr Palm','Rising Sun Kick','Cloudstep Kick','Chi Explosion','Strike of the Windlord','Whirling Dragon Punch','Cyclone Barrage']);
 const penance=label=>label==='Penance'||label==='Radiant Penance';
 const holyStrike=label=>label==='Righteous Strike'||label==='Judgment'||label==='Judgement';
 function set(api,c,key,time,data={}){api.remove(c,key);api.add(c,key,time,data);}
 function lock(api,c,key,time){if(live(api,c,key))return false;set(api,c,key,time);return true;}
 function grant(api,c,key,time,data={},target=c){set(api,c,key,time,data);const def=buffDefs[key];if(def)api.proc(c,def[2],def[0],target);}
 function counter(api,c,key,cap,time,gate=0){if(gate&&!lock(api,c,key+'Tick',gate))return 0;const previous=Number(live(api,c,key)?.stacks||0),count=Math.min(cap,previous+1);set(api,c,key,time,{stacks:count});if(count===cap&&previous<cap&&buffDefs[key]){const def=buffDefs[key];api.proc(c,def[2],def[0],c);}return count;}
 function spend(api,c,key){api.remove(c,key);}
 function castScale(a,factor){const cast=Number(a.cast??a.castTime??0);return {...a,cast:cast*factor,castTime:cast*factor};}
 function maybeProcCounter(api,c,id,countKey,cap,window,key,seconds,gate=1){if(!has(api,c,id)||live(api,c,key))return;if(counter(api,c,countKey,cap,window,gate)>=cap){spend(api,c,countKey);grant(api,c,key,seconds);}}
 // Keep each instant's own damage, strongest first. A refill can refresh the
 // shared window but never shorten it or promote a weaker charge to +20%.
 function cinderBonuses(hot){
  return hot?.bonuses??Array(hot?.stacks||0).fill(hot?.pct??.20);
 }
 function grantCinders(api,c,spell){
  const counter=spell==='Counterflare',rank=api.rank(c,'counterheat');
  if(!counter&&!rank)return;
  const hot=live(api,c,'instantBolt'),duration=Math.max(hot?api.time(hot):0,counter?8:10);
  const added=counter?[.20,.20]:[(rank*5+api.rank(c,'flame_temporal_velocity')*6)/100];
  const bonuses=added.concat(cinderBonuses(hot)).sort((a,b)=>b-a).slice(0,3);
  api.add(c,'instantBolt',duration,{bonuses,pct:bonuses[0],stacks:bonuses.length});
  return bonuses.length;
 }
 // Totem Mastery and a landed pair of Tempest Bolts can overlap.
 // Spend once per ability, regardless of how many enemies Current hits.
 function prepareRebound(api,c){
  const previous=live(api,c,'expStormRebound');
  grant(api,c,'expStormRebound',8,{stacks:previous?2:1});
 }
 function spendRebound(api,c){
  const buff=live(api,c,'expStormRebound');
  if(buff?.stacks>1)buff.stacks--;
  else if(buff)spend(api,c,'expStormRebound');
 }
 // These windows change only the spell being pressed. Nothing is scheduled.
 function flashpointWindow(rank=0){return (45+10*Math.min(2,Math.max(0,Number(rank)||0)))/100;}
 function flashpoint(c,rank=0){
  const cast=c?.cast,left=cast?.left??cast?.remaining;
  return (cast?.a||cast?.ability)?.name==='Cinder Bolt'&&left>0&&left<=flashpointWindow(rank);
 }
 function mobileSiphon(c,t){
  if(!c||!t?.alive||c.team===t.team)return false;
  let scar=false,anchor=false;
  for(const e of t.effects?.values?.()||[]){
   if((e.time??e.remaining??0)<=0||!(e.source===c||((c.netId??c.id)!=null&&e.sourceId===(c.netId??c.id))))continue;
   if(e.type==='soulScar')scar=true;
   if((e.type==='unstableAffliction'&&e.stacks>=3)||(e.type==='burn'&&e.label==='Immolate'))anchor=true;
   if(scar&&anchor)return true;
  }
  return false;
 }
 function penanceBolt(api,c,t,ticks){
  if(ticks!==3||!c.alive)return;
  const healing=c.team===t.team;
  const next=healing?'expTurnToJudgement':'expTurnToMercy';
  const old=healing?'expTurnToMercy':'expTurnToJudgement';
  if(live(api,c,old))spend(api,c,old);
  grant(api,c,next,6);
 }
 function modifyAbility(api,c,input){
  let a={...input},cost=Number(a.cost||0),name=a.name;
  const discount=(id,key,factor)=>{if(ready(api,c,id,key))cost*=factor;};
  const quicken=(id,key,factor)=>{if(ready(api,c,id,key))a=castScale(a,factor);};
  if(name==='Ember Lance'){if(ready(api,c,'flame_ashen_reservoir','expAshenLance'))cost=Math.max(0,cost-3);discount('flame_flashfire','expFlashfire',0);}
  if(name==='Cinder Bolt'){
   // Bind one preparation at cast start. A later Step or interrupt belongs to the next bolt.
   const hot=live(api,c,'instantBolt'),star=ready(api,c,'flame_falling_star','expFallingStar');
   if(hot&&(!star||c.resource>=cost)){
    a=castScale(a,0);a.instantProc=true;a.offGlobal=true;a.cinderBonus=hot.pct??.20;
   }else if(star){cost=0;a=castScale(a,0);a.fallingStar=true;}
   else if(ready(api,c,'flame_borrowed_flame','expBorrowedFlame')){a=castScale(a,.75);a.borrowedFlame=true;}
  }
  if(name==='Unstable Affliction'&&ready(api,c,'soul_nightfall','expNightfall')){cost=0;a=castScale(a,0);a.nightfallUsed=true;}
  if(name==='Chaos Bolt'&&ready(api,c,'soul_cinderwake','expCinderwake')){a=castScale(a,.8);a.cinderwakeUsed=true;}
  if(name==='Immolate')discount('soul_siphoned_flame','expSiphonedFlame',0);
  if(name==='Power Shield')discount('disc_luminous_devotion','expDevotion',.5);
  // Snapshot cast-time bonuses. A tick or melee hit during a cast belongs to the next spell.
  if(['Smite','Mind Spike'].includes(name)){
   a.revelationUsed=!!ready(api,c,'disc_painful_revelation','expRevelation');
   if(a.revelationUsed){cost=0;a=castScale(a,.7);}
  }
  if(name==='Shadow Mend')quicken('disc_umbral_reprieve','expUmbralReprieve',.6);
  if(name==='Rising Sun Kick'&&ready(api,c,'tigerdash','expCloudstepRise'))cost*=.5;
  if(['Zephyr Palm','Rising Sun Kick'].includes(name))discount('wind_threefold_path','expThreefold',0);
  if(name==='Zephyr Palm'&&cost>0&&live(api,c,'expTailwind')){cost*=.5;a.tailwindUsed=true;}
  if(['Arc Spark','Tempest Bolt'].includes(name)){discount('storm_stone_to_sky','expStoneToSky',0);quicken('storm_stone_to_sky','expStoneToSky',.6);}
  if(cls(c)==='storm'&&name==='Arc Spark'&&!live(api,c,'tempestBolts')&&!live(api,c,'stormkeeper')&&live(api,c,'expStormRebound')){a=castScale(a,0);cost=0;a.stormRebound=true;}
  if(name==='Healing Surge'){
   discount('storm_earths_answer','expEarthAnswer',.6);
   if(has(api,c,'storm_resurgence'))a.moveCast=true;
  }
  if(name==='Verdant Mend')quicken('sage_grove_cadence','expGroveCadence',.8);
  if(['Blooming Echo','Dream Echo'].includes(name))discount('sage_fae_bloom','expFaeBloom',0);
  if(name==='Holy Shock')discount('pala_beacon_mercy','expBeaconMercy',.5);
  if(name==='Holy Light'){
   a.riposteUsed=!!ready(api,c,'pala_radiant_riposte','expRadiantRiposte');
   if(a.riposteUsed)a=castScale(a,0);
  }
  if(name==='Mortal Swing'&&(live(api,c,'empoweredSwing')||ready(api,c,'war_sudden_execution','expSuddenExecution')))cost=0;
  if(['Rend','Gushing Wound'].includes(name))discount('war_blood_reservoir','expBloodReservoir',0);
  const id=cls(c);
  if(id==='flame'&&name==='Ember Lance'&&flashpoint(c,api.rank(c,'flame_rewind'))){
   a.canUseWhileCasting=true;a.offGlobal=true;a.flashpoint=true;
  }
  if(id==='storm'&&name==='Arc Spark'&&(a.cast??a.castTime)>0&&!a.stormkeeperSpark&&!live(api,c,'stormkeeper')&&!live(api,c,'tempestBolts')&&live(api,c,'expSlipstream')){
   a.moveCast=true;a.slipstream=true;
  }
  if(id==='sage'&&name==='Verdant Mend'&&live(api,c,'renewalVerdant'))a.moveCast=true;
  if(id==='pala'&&name==='Holy Light'&&a.infused)a.gcd=.75;
  if(id==='disc'){
   const key=name==='Shadow Mend'?'expTurnToMercy':(name==='Smite'||name==='Mind Spike')?'expTurnToJudgement':null;
   const duration=Number(a.cast??a.castTime);
   if(key&&duration>0&&live(api,c,key)){
    a.balanceProc=key;
    const time=Math.min(duration,Math.max(.75,duration*.75));
    a.cast=a.castTime=time;
    a.gcd=Math.min(a.gcd||1,Math.max(.75,time));
   }
  }
  a.cost=Math.max(0,cost);return a;
 }
 function damageMultiplier(api,c,t,label,options={}){
  label=canonicalLabel(label);
  let value=1;const bonus=(id,key,n)=>{if(ready(api,c,id,key))value*=n;};
  if(live(api,c,'expSummersPact'))value*=1.06;
  if(cls(c)==='soul'&&options.periodic&&periodicAffliction(label))value*=.85;
  if(cls(c)==='shadow'&&options.periodic&&/Poison|Garrote|Internal Bleeding|Rend|Bleed/i.test(label))value*=.92;
  if(cls(c)==='storm'&&live(api,c,'expMagmaConductor')&&!options.stormkeeperSpark&&['Arc Spark','Forked Current'].includes(label))value*=1.20;
  if(label==='Ember Lance'||label==='Meteor Lance'){bonus('flame_ashen_reservoir','expAshenLance',1.18);bonus('flame_flashfire','expFlashfire',1.12);}
  if(label==='Pandemic Bloom'&&has(api,c,'soul_malignant_bloom'))value*=1+.08*Math.min(3,Number(live(api,c,'expMalice')?.stacks||0));
  if(label==='Immolate'&&!options.periodic)bonus('soul_siphoned_flame','expSiphonedFlame',1.25);
  if(penance(label))bonus('disc_penitent_shelter','expPenitentShelter',1.12);
  if(['Zephyr Palm','Rising Sun Kick'].includes(label))bonus('wind_threefold_path','expThreefold',1.20);
  if(label==='Rising Sun Kick'&&ready(api,c,'tigerdash','expCloudstepRise'))value*=1.12;
  if(label==='Fists of Fury'||label==='Hurricane Strikes')bonus('wind_willow_counter','expWillowCounter',1.12);
  if(label==='Forked Current'){
   bonus('storm_closed_circuit','expClosedCircuit',1.20);
   if(cls(c)==='storm'&&live(api,c,'expStormRebound'))value*=1.15;
  }
  if(['Arc Spark','Tempest Bolt','Stormkeeper Arc Spark'].includes(label))bonus('storm_stone_to_sky','expStoneToSky',1.15);
  if(label==='Righteous Strike')bonus('pala_crusader_reprieve','expCrusaderReprieve',1.30);
  if(label==='Mortal Swing'){bonus('war_sudden_execution','expSuddenExecution',1.20);if(owns(api,c,t,e=>e.type==='bleed'&&effectName(e)==='Rend'))bonus('war_weight_of_steel','expWeightSteel',1.12);}
  if(['Rend','Gushing Wound'].includes(label)&&!options.periodic)bonus('war_blood_reservoir','expBloodReservoir',1.20);
  return value;
 }
 function healMultiplier(api,c,t,label,options={}){
  label=canonicalLabel(label);
  let value=1;const bonus=(id,key,n)=>{if(ready(api,c,id,key))value*=n;};
  if(/Penance Atonement/.test(label))bonus('disc_penitent_shelter','expPenitentShelter',1.12);
  if(/Atonement/.test(label))bonus('disc_radiant_purpose','expRadiantPurpose',1.15);
  if(label==='Penance Direct Heal'&&has(api,c,'disc_guiding_grace'))value*=1.15;
  if(label==='Shadow Mend')bonus('disc_twilight_reparation','expReparation',1.20);
  if(label==='Healing Surge')bonus('storm_earths_answer','expEarthAnswer',1.20);
  if(label==='Verdant Mend')bonus('sage_grove_cadence','expGroveCadence',1.25);
  if(['Renewal Tide','Swiftmend'].includes(label)&&has(api,c,'sage_lucid_reservoir'))value*=1+.10*Math.min(3,Number(live(api,c,'expLucid')?.stacks||0));
  if(['Blooming Echo','Dream Echo'].includes(label)&&!options.periodic)bonus('sage_fae_bloom','expFaeBloom',1.30);
  if(label==='Holy Shock')bonus('pala_beacon_mercy','expBeaconMercy',1.20);
  return value;
 }
 function onHit(api,c,t,event){
  if(!(Number(event.amount)>0))return;
  const label=canonicalLabel(event.label),periodic=!!event.periodic,id=cls(c);
  if(!periodic&&((id==='flame'&&label==='Ember Lance')||(id==='soul'&&label==='Pandemic Bloom')||(id==='disc'&&label==='Mind Spike')))api.burstHit?.(c,t,label);
  if(id==='wind'||id==='warrior'||id==='shadow')api.followup?.(c,t,label,periodic);
  else if((id==='flame'&&label==='Cinder Bolt')||(id==='soul'&&periodic&&(label==='Soul Scar'||label==='Immolate'))||
    (id==='disc'&&(label==='Smite'||label==='Mind Spike'))||(id==='pala'&&(label==='Holy Shock'||label==='Righteous Strike')))
   api.echo?.(c,t,label,periodic);
  if(id==='storm'&&!periodic&&label==='Volcanic Eruption')grant(api,c,'expMagmaConductor',8);
  if(id==='storm'&&!periodic&&!event.stormkeeperSpark&&['Arc Spark','Forked Current'].includes(label))spend(api,c,'expMagmaConductor');
  if(id==='flame'){
   if(periodic&&/Burn|Living Bomb|Flame Shock|Ember Trail/i.test(label))maybeProcCounter(api,c,'flame_ashen_reservoir','expAsh',4,20,'expAshenLance',8);
   if(['Meteor','Meteorfall'].includes(label)&&has(api,c,'flame_falling_star')&&owns(api,c,t,e=>e.type==='burn'||e.type==='livingBomb')&&lock(api,c,'expFallingStarLock',12))grant(api,c,'expFallingStar',8);
   if(['Ember Lance','Meteor Lance'].includes(label)){
    spend(api,c,'expAshenLance');spend(api,c,'expFlashfire');
    if(has(api,c,'flame_pyric_cadence'))set(api,c,'expEmberCadence',6);
    if(has(api,c,'flame_temporal_weave')&&live(api,c,'expCinderCadence')&&lock(api,c,'expTemporalLock',6)){spend(api,c,'expCinderCadence');api.reduce(c,'Blazing Step',2);api.proc(c,'chrono','Temporal Weave',c);}
   }
   if(label==='Cinder Bolt'){
    if(has(api,c,'flame_pyric_cadence')&&live(api,c,'expEmberCadence')&&lock(api,c,'expPyricLock',6)){spend(api,c,'expEmberCadence');api.reduce(c,'Meteor',2);api.proc(c,'ash','Pyric Cadence',c);}
    if(has(api,c,'flame_temporal_weave'))set(api,c,'expCinderCadence',6);
   }
  }
  if(id==='soul'){
   if(periodic&&periodicAffliction(label)){
    maybeProcCounter(api,c,'soul_nightfall','expNightfallCount',6,20,'expNightfall',10);
    if(has(api,c,'soul_malignant_bloom'))counter(api,c,'expMalice',3,12,1);
   }
   if(label==='Pandemic Bloom')spend(api,c,'expMalice');
   if(label==='Essence Siphon'){
    const afflictions=api.effects(t).filter(e=>api.time(e)>0&&api.owned(e,c)&&affliction(e));
    if(has(api,c,'soul_lingering_misery')&&new Set(afflictions.map(e=>e.type)).size===3&&lock(api,c,'expMiseryLock',3)){for(const e of afflictions)api.setTime(e,Math.min(15,api.time(e)+1));api.proc(c,'affliction','Lingering Misery',t);}
    if(has(api,c,'soul_siphoned_flame')&&owns(api,c,t,e=>e.type==='burn'&&effectName(e)==='Immolate')&&lock(api,c,'expSiphonedLock',8))grant(api,c,'expSiphonedFlame',8);
   }
   if(label==='Chaos Bolt'&&has(api,c,'soul_roaring_embers')&&lock(api,c,'expRoaringLock',6)){for(const e of api.effects(t))if(api.time(e)>0&&api.owned(e,c)&&e.type==='burn'&&effectName(e)==='Immolate')api.setTime(e,Math.min(12,api.time(e)+3));}
   if(label==='Immolate'&&periodic)maybeProcCounter(api,c,'soul_cinderwake','expCinderCount',3,20,'expCinderwake',10);
   if(label==='Immolate'&&!periodic)spend(api,c,'expSiphonedFlame');
  }
  if(id==='disc'){
   if(!periodic&&['Smite','Mind Spike'].includes(label)&&has(api,c,'disc_painkeeper')){
    const pain=api.effects(t).find(e=>e.type==='discPain'&&api.owned(e,c)&&api.time(e)>0);
    if(pain&&lock(api,c,'expPainkeeperLock',3)){api.setTime(pain,Math.min(12,api.time(pain)+2));api.proc(c,'twilight','Painkeeper',t);}
   }
   if(label==='Shadow Word: Pain'&&periodic)maybeProcCounter(api,c,'disc_painful_revelation','expRevelationCount',3,20,'expRevelation',8);
   if(['Smite','Mind Spike'].includes(label)&&has(api,c,'disc_twilight_reparation')&&live(api,c,'expMendOpportunity')&&lock(api,c,'expReparationLock',8)){spend(api,c,'expMendOpportunity');grant(api,c,'expReparation',8);}
   if(has(api,c,'disc_duality')){
    const school=(!periodic&&['Smite','Solace','Penance','Radiant Penance'].includes(label))?'holy':(['Mind Spike','Shadow Word: Pain'].includes(label)?'shadow':null),old=live(api,c,'expDuality');
    if(school){if(old&&old.school!==school&&lock(api,c,'expDualityLock',4)){api.resource(c,3);api.proc(c,'twilight','Duality',c);}set(api,c,'expDuality',6,{school});}
   }
  }
  if(id==='wind'){
   if(!periodic&&primaryWind.has(label)){
    const previous=live(api,c,'expCloudstepSequence')?.label;
    if(label==='Rising Sun Kick'){
     spend(api,c,'expCloudstepRise');
     grant(api,c,'expTailwind',4);
    }
    if(label==='Cloudstep Kick'&&previous&&previous!==label&&has(api,c,'tigerdash')&&lock(api,c,'expCloudstepLock',8)){
     set(api,c,'risingSunReady',8);grant(api,c,'expCloudstepRise',8);
    }
    set(api,c,'expCloudstepSequence',8,{label});
   }
   if(!periodic&&primaryWind.has(label)){
    if(['Zephyr Palm','Rising Sun Kick'].includes(label)&&live(api,c,'expThreefold')){
     spend(api,c,'expThreefold');
     if(has(api,c,'wind_flurry_strikes')&&c.alive&&t.alive)api.flurry(c,t);
    }
    else if(has(api,c,'wind_threefold_path')&&!live(api,c,'expThreefold')&&!live(api,c,'expThreefoldLock')){
     const old=live(api,c,'expThreefoldCount'),names=new Set(old?.names||[]);names.add(label);
     if(names.size>=3){spend(api,c,'expThreefoldCount');set(api,c,'expThreefoldLock',12);grant(api,c,'expThreefold',8);}else set(api,c,'expThreefoldCount',old?api.time(old):8,{names:[...names],stacks:names.size});
    }
    if(label==='Rising Sun Kick'&&has(api,c,'wind_sunrise_return'))set(api,c,'expSunrise',6);
    if(['Cloudstep Kick','Chi Explosion'].includes(label)&&has(api,c,'wind_sunrise_return')&&live(api,c,'expSunrise')&&lock(api,c,'expSunriseLock',8)){spend(api,c,'expSunrise');api.reduce(c,'Fists of Fury',2);api.reduce(c,'Hurricane Strikes',2);api.proc(c,'combo','Sunrise Return',c);}
   }
   if(['Fists of Fury','Hurricane Strikes'].includes(label)&&has(api,c,'wind_jade_reservoir')&&lock(api,c,'expJadeLock',12)){api.resource(c,6);api.reduce(c,'Willow Guard',2);api.proc(c,'jade','Jade Reservoir',c);}
  }
  if(id==='storm'){
   // Baseline Surge payoff, once per landed single-target bolt. No Shock,
   // cleave or periodic effect can generate this mobility preparation.
   if(label==='Tempest Bolt'&&!periodic&&lock(api,c,'expReboundBoltGate',.20)){
    api.reduce(c,'Forked Current',1);
    if(counter(api,c,'expReboundCount',2,10)>=2){spend(api,c,'expReboundCount');prepareRebound(api,c);}
   }
   const rod=owns(api,c,t,e=>e.type==='lightningRod');
   if(['Arc Spark','Tempest Bolt','Stormkeeper Arc Spark'].includes(label)){
    spend(api,c,'expStoneToSky');
    if(rod)maybeProcCounter(api,c,'storm_closed_circuit','expCircuitCount',2,12,'expClosedCircuit',8);
   }
   if(label==='Forked Current'){
    spend(api,c,'expClosedCircuit');
    if(rod&&has(api,c,'storm_rolling_thunder')&&lock(api,c,'expRollingLock',4)){api.resource(c,3);api.reduce(c,'Stormkeeper',1);api.proc(c,'tempest','Rolling Thunder',c);}
   }
   if(['Arc Spark','Tempest Bolt','Stormkeeper Arc Spark','Forked Current'].includes(label))maybeProcCounter(api,c,'storm_earths_answer','expEarthCount',4,20,'expEarthAnswer',8);
  }
  if(id==='pala'&&holyStrike(label)&&has(api,c,'pala_radiant_riposte')&&!live(api,c,'expRiposteLock')){
   const strike=label==='Righteous Strike'?'melee':'judgment',old=live(api,c,'expRiposteCount');
   if(old&&old.strike!==strike){spend(api,c,'expRiposteCount');set(api,c,'expRiposteLock',12);grant(api,c,'expRadiantRiposte',8);}else set(api,c,'expRiposteCount',6,{strike});
  }
  if(id==='pala'&&label==='Righteous Strike')spend(api,c,'expCrusaderReprieve');
  if(id==='warrior'){
   if(label==='Mortal Swing'){
    const used=!!live(api,c,'expSuddenExecution');spend(api,c,'expSuddenExecution');spend(api,c,'expWeightSteel');
    if(!used&&has(api,c,'war_sudden_execution')&&Number(t.hp)/Number(t.maxHp)<.35&&!live(api,c,'expExecuteLock')&&counter(api,c,'expExecuteCount',2,12,1)>=2){spend(api,c,'expExecuteCount');set(api,c,'expExecuteLock',12);grant(api,c,'expSuddenExecution',8);}
   }
   if(periodic&&['Rend','Gushing Wound'].includes(label))maybeProcCounter(api,c,'war_blood_reservoir','expBloodCount',3,20,'expBloodReservoir',8);
   if(['Rend','Gushing Wound'].includes(label)&&!periodic){spend(api,c,'expBloodReservoir');if(has(api,c,'war_sanguine_recovery')&&owns(api,c,t,e=>e.type==='bleed')&&lock(api,c,'expSanguineLock',6)){api.reduce(c,'Victory Rush',2);api.proc(c,'blood','Sanguine Recovery',c);}}
  }
 }
 function onHeal(api,c,t,event){
  const label=canonicalLabel(event.label),amount=Number(event.amount)||0,id=cls(c),periodic=!!event.periodic;
  if(!periodic&&((id==='pala'&&label==='Holy Shock')||(id==='sage'&&(label==='Dream Echo'||label==='Dream Echo (copy)'))))api.echo?.(c,t,label,false);
  if(id==='disc'){
   if(amount>0&&label==='Penance Direct Heal'&&has(api,c,'disc_guiding_grace')){
    const mark=api.effects(t).find(e=>e.type==='atonement'&&api.owned(e,c)&&api.time(e)>0);
    if(mark)api.setTime(mark,Math.min(17,api.time(mark)+1));
   }
   if(amount>0&&/Atonement/.test(label))maybeProcCounter(api,c,'disc_luminous_devotion','expDevotionCount',3,20,'expDevotion',8);
   if(label==='Shadow Mend'){
    spend(api,c,'expReparation');
    if(has(api,c,'disc_twilight_reparation'))set(api,c,'expMendOpportunity',6);
    if(amount>0&&has(api,c,'disc_enduring_covenant'))set(api,c,'expCovenantMend',1,{targetId:unitId(t)});
   }
  }
  if(id==='storm'&&label==='Healing Surge')spend(api,c,'expEarthAnswer');
  if(id==='sage'){
   if(amount>0&&!periodic&&['Renewal Tide','Swiftmend'].includes(label)&&has(api,c,'sage_summers_pact')&&lock(api,c,'expSummerLock',12)){set(api,t,'expSummersPact',6);api.proc(c,'grove','Summer’s Pact',t);}
   if(amount>0&&hotLabel(label)&&periodic&&has(api,c,'sage_grove_cadence')&&!live(api,c,'expGroveLock')&&!live(api,c,'expGroveCadence')&&counter(api,c,'expGroveCount',3,20,1)>=3){spend(api,c,'expGroveCount');set(api,c,'expGroveLock',10);grant(api,c,'expGroveCadence',8);}
   if(label==='Verdant Mend'){
    spend(api,c,'expGroveCadence');
    const hots=api.effects(t).filter(e=>e.type==='hot'&&api.time(e)>0&&api.owned(e,c));
    if(amount>0&&has(api,c,'sage_canopy_cycle')&&new Set(hots.map(effectName)).size>=2&&lock(api,c,'expCanopyLock',4)){api.reduce(c,has(api,c,'sage_dream_breath')?'Dream Breath':'Spirit Blossom',2);api.proc(c,'grove','Canopy Cycle',c);}
   }
   if(['Renewal Tide','Swiftmend'].includes(label))spend(api,c,'expLucid');
   // Only cast heals can store overhealing. Mirrors, HoTs and proc heals never loop.
   if(!periodic&&['Verdant Mend','Renewal Tide','Swiftmend','Blooming Echo','Dream Echo','Rejuvenate'].includes(label)&&has(api,c,'sage_lucid_reservoir')&&Number(event.overheal)>=Number(t.maxHp)*.01)counter(api,c,'expLucid',3,12,1);
   if(['Blooming Echo','Dream Echo'].includes(label)&&!periodic)spend(api,c,'expFaeBloom');
  }
  if(id==='pala'){
   const beacon=api.effects(t).find(e=>e.type==='beaconFaith'&&api.time(e)>0&&api.owned(e,c));
   if(amount>0&&label==='Holy Light'&&beacon&&has(api,c,'pala_beacon_mercy')&&lock(api,c,'expMercyLock',10))grant(api,c,'expBeaconMercy',8);
   if(label==='Holy Shock'){
    spend(api,c,'expBeaconMercy');
    if(amount>0&&beacon&&has(api,c,'pala_lasting_light')&&lock(api,c,'expLastingLock',6)){api.setTime(beacon,Math.min(16,api.time(beacon)+4));api.proc(c,'beacon','Lasting Light',t);}
    if(amount>0&&has(api,c,'pala_crusader_reprieve')&&lock(api,c,'expReprieveLock',6)){api.reduce(c,'Judgement',2);grant(api,c,'expCrusaderReprieve',6);}
   }
  }
 }
 function onResolve(api,c,t,a){
  const name=a.name,id=cls(c);
  if((id==='pala'&&(name==='Holy Light'||name==='Word of Glory'))||(id==='sage'&&name==='Verdant Mend'))api.burstCast?.(c,t,a);
  if(a.flashpoint){api.proc(c,'ash','Flashpoint',c);set(api,c,'expPhoenixSparks',3);}
  if(id==='pala'&&name==='Holy Light'&&a.infused)api.reduce(c,'Holy Shock',2);
  if(id==='storm'&&name==='Forked Current')grant(api,c,'expSlipstream',6);
  if(a.slipstream){
   spend(api,c,'expSlipstream');
   const rank=api.rank(c,'storm_flowing_mana');
   if(rank)api.reduce(c,has(api,c,'storm_grounding_aegis')?'Frost Shock':'Flame Shock',.5*rank);
  }
  if(a.balanceProc)spend(api,c,a.balanceProc);
  if(id==='flame'){
   if(name==='Blazing Step'&&has(api,c,'flame_flashfire')&&lock(api,c,'expFlashfireLock',8))grant(api,c,'expFlashfire',6);
   if(name==='Alter Time'&&has(api,c,'flame_borrowed_flame')&&lock(api,c,'expBorrowedLock',20))grant(api,c,'expBorrowedFlame',10,{stacks:2});
   if(name==='Cinder Bolt'){
    if(a.instantProc){
     const hot=live(api,c,'instantBolt');
     if(hot?.stacks>1){hot.bonuses=cinderBonuses(hot).slice(1);hot.stacks=hot.bonuses.length;hot.pct=hot.bonuses[0];}
     else spend(api,c,'instantBolt');
    }else if(a.fallingStar)spend(api,c,'expFallingStar');
    else if(a.borrowedFlame){
     const effect=live(api,c,'expBorrowedFlame');
     if(effect?.stacks>1)effect.stacks--;else spend(api,c,'expBorrowedFlame');
    }
   }
  }
  if(id==='soul'){if(a.nightfallUsed)spend(api,c,'expNightfall');if(a.cinderwakeUsed)spend(api,c,'expCinderwake');}
  if(id==='disc'){
   if(name==='Ultimate Radiance'&&has(api,c,'disc_radiant_purpose'))grant(api,c,'expRadiantPurpose',6);
   if(['Smite','Mind Spike'].includes(name)&&(a.revelationUsed??live(api,c,'expRevelation'))){
    spend(api,c,'expRevelation');
    if(has(api,c,'disc_umbral_reprieve')&&lock(api,c,'expUmbralLock',10))grant(api,c,'expUmbralReprieve',8);
   }
   if(name==='Shadow Mend')spend(api,c,'expUmbralReprieve');
   if(name==='Power Shield'){spend(api,c,'expDevotion');if(has(api,c,'disc_penitent_shelter')&&lock(api,c,'expShelterLock',10))grant(api,c,'expPenitentShelter',6);}
   if(name==='Shadow Mend'&&has(api,c,'disc_enduring_covenant')&&live(api,c,'expCovenantMend')?.targetId===unitId(t)){spend(api,c,'expCovenantMend');const atonement=api.effects(t).find(e=>e.type==='atonement'&&api.owned(e,c)&&api.time(e)>0);if(atonement&&lock(api,c,'expCovenantLock',6)){api.setTime(atonement,Math.min(17,api.time(atonement)+3));api.proc(c,'penance','Enduring Covenant',t);}}
  }
  if(id==='wind'&&a.tailwindUsed)spend(api,c,'expTailwind');
  if(id==='wind'&&name==='Willow Guard'&&has(api,c,'wind_willow_counter'))grant(api,c,'expWillowCounter',6);
  if(id==='storm'&&name==='Healing Surge'&&has(api,c,'storm_stone_to_sky')&&lock(api,c,'expStoneSkyLock',8))grant(api,c,'expStoneToSky',8);
  if(id==='storm'&&a.stormRebound)spendRebound(api,c);
  if(id==='storm'&&name==='Forked Current')spendRebound(api,c);
  if(id==='storm'&&name==='Totem Mastery')prepareRebound(api,c);
  if(id==='sage'&&name==='Fae Retreat'&&has(api,c,'sage_fae_bloom')&&lock(api,c,'expFaeBloomLock',8))grant(api,c,'expFaeBloom',6);
  if(id==='pala'&&name==='Holy Light'&&a.riposteUsed!==false)spend(api,c,'expRadiantRiposte');
  if(id==='warrior'&&name==='Charge'&&has(api,c,'war_weight_of_steel'))grant(api,c,'expWeightSteel',6);
 }
 // Follow-ups belong to the original melee hit. Only their impacts run on
 // the simulation clock. They never press a skill or advance a builder again.
 const single=[followupDamage],double=[followupDamage/2,followupDamage/2],triple=[8,8,followupDamage-16];
 const followups={
  wind:{name:'Open Hand',key:'expOpenHand',attack:'Zephyr Palm',reach:4.1,patterns:[single,double,triple]},
  shadow:{name:'Aftercut',key:'expAftercut',attack:'Night Slash',reach:3.9,patterns:[single,double,single]},
  warrior:{name:'Iron Echo',key:'expIronEcho',attack:'Mortal Swing',reach:4,patterns:[single,single,double]}
 };
 // Time from the triggering attack to contact and between further impacts.
 // Leave the Flurry Strikes burst room to finish before Open Hand begins.
 function followupTiming(id,variant,flurry=false){
  const count=followups[id].patterns[variant].length;
  return {
   delay:id==='warrior' ? .36 : id==='wind'&&flurry ? .59 : .28,
   interval:count===1 ? 0 : count===3 ? .235 : id==='warrior' ? .34 : .29
  };
 }
 const fragile=['poly','sleep','blind','fear','windIncap','gouge'];
 const disabled=fragile.concat(['stun','cheapStun','furyStun','disarm','iceBlock','stealth']);
 function canContinue(api,c,t){
  if(!c.alive||!t.alive||c.team===t.team||c.mounted||t.destroyed||c.destroyed)return false;
  for(const k of disabled)if(live(api,c,k))return false;
  for(const k of fragile)if(live(api,t,k))return false;
  return !live(api,t,'iceBlock')&&!live(api,t,'guardianImmunity')&&!live(api,t,'stealth');
 }
 function prime(api,c,key,seconds){
  const active=live(api,c,key);
  if(!active||api.time(active)<seconds)set(api,c,key,seconds);
 }
 // Ground-targeted Meteor locks one survivor when it lands. A later target
 // switch, or moving another enemy into the circle, cannot redirect the dive.
 const skyfall=Object.freeze({
  flight:1.35,damage:300,wound:6,penalty:.40,
  nearer(current,t,point){
   if(!t.alive||t.destroyed||t.summonKind||t.healingStreamTotem||t.infernal)return current;
   if(!current)return t;
   const d=(u)=>(u.x-point.x)**2+(u.z-point.z)**2;
   return d(t)<d(current)?t:current;
  },
  canDive(api,c,t){
   return !!(c?.alive&&t?.alive&&c.team!==t.team&&!c.destroyed&&!t.destroyed&&
    !live(api,c,'stealth')&&!live(api,t,'stealth')&&!live(api,t,'iceBlock')&&
    !live(api,t,'cloakShadows')&&!live(api,t,'guardianImmunity')&&!fragile.some(k=>live(api,t,k)));
  }
 });
 // Only successful primary spells can start these sequences. All prices,
 // resources, crit rolls and cast locks belong to the original ability.
 // One timeline for the client and the authoritative simulation. Animations
 // announce an effect, but only this clock may deliver damage or healing.
 const burstRules=Object.freeze({
  comets:{chance:.40,damage:31},widow:{chance:.50,damage:109},
  lava:{radius:3.6,damage:38,seconds:3},angel:{chance:.35,heal:121},
  prayer:{heal:152},butterfly:{chance:.35,heal:133},weave:{chance:.35,heal:32},
  breath:{damage:189}
 });
 const champion=u=>u?.alive&&!u.destroyed&&!u.summonKind&&!u.summonedUnit&&!u.healingStreamTotem&&!u.netSummon;
 class SpellBursts{
  constructor(api){this.api=api;this.pending=[];this.lava=[];}
  friend(c,t){
   return champion(t)&&c.team===t.team&&(c===t||this.api.reach(c,t,28));
  }
  enqueue(c,t,key,delay,beat=0,start=this.api.now()){
   const e={c,t,key,beat,at:start+delay};
   let i=this.pending.length;
   while(i&&this.pending[i-1].at>e.at)i--;
   this.pending.splice(i,0,e);
  }
  hit(c,t,name){
   if(!c.alive||!t.alive||c.team===t.team)return;
   const {roll,cue,units}=this.api;
   if(name==='Ember Lance'&&roll()<burstRules.comets.chance){
    cue(c,t,'comets');
    this.enqueue(c,t,'comet',.53,0);this.enqueue(c,t,'comet',.79,1);
   }else if(name==='Pandemic Bloom'&&roll()<burstRules.widow.chance){
    cue(c,t,'widow');this.enqueue(c,t,'widowBurst',1.27);
   }else if(name==='Mind Spike'&&roll()<burstRules.weave.chance){
    let ally;
    for(const u of units())if(u!==c&&this.friend(c,u)&&(!ally||u.hp/u.maxHp<ally.hp/ally.maxHp))ally=u;
    cue(c,ally||c,'weave');
    // Keep each half on its original recipient. A missing ally does not
    // turn six beams into a double-strength solo heal.
    for(let i=0;i<6;i++){
     const to=i%2?c:ally;if(!to)continue;
     this.enqueue(c,to,'weaveBolt',.14+.18*i,i);
    }
   }
  }
  cast(c,t,a){
   if(!c.alive||!this.friend(c,t))return;
   const {roll,cue,units}=this.api;
   if(a.name==='Holy Light'&&!a.riposteUsed&&!a.infused&&(a.castTime??a.cast)>0&&roll()<burstRules.angel.chance){
    cue(c,t,'angel');this.enqueue(c,t,'angelHeal',1.05);
   }else if(a.name==='Word of Glory'){
    cue(c,c,'prayerBook');
    for(const u of units())if(this.friend(c,u)){
     cue(c,u,'prayerPage');this.enqueue(c,u,'pageHeal',.9);
    }
   }else if(a.name==='Verdant Mend'&&roll()<burstRules.butterfly.chance){
    cue(c,c,'butterfly');this.enqueue(c,c,'mothHeal',1.15);
   }
  }
  pool(c,t){
   if(!c?.alive)return;
   const now=this.api.now(),{radius,seconds}=burstRules.lava;
   const pool={x:t.x,z:t.z,radius,team:c.team,until:now+seconds,next:now+1,source:c};
   this.lava.push(pool);
   this.api.cue(c,t,'lava',0,pool);
  }
  hostile(c,t){
   const {has}=this.api;
   return t?.alive&&!t.destroyed&&c.team!==t.team&&!has(t,'stealth')&&!has(t,'iceBlock')&&
    !has(t,'cloakShadows')&&!has(t,'guardianImmunity')&&!fragile.some(key=>has(t,key));
  }
  step(now){
   const {cue,damage,heal,units,reach,floor}=this.api;
   for(let i=this.lava.length-1;i>=0;i--){
    const pool=this.lava[i],c=pool.source;
    while(c.alive&&!c.destroyed&&pool.next<=now+1e-6&&pool.next<=pool.until+1e-6){
     pool.next++;
     for(const t of units()){
      if(t.team===pool.team||(t.x-pool.x)**2+(t.z-pool.z)**2>pool.radius**2||!this.hostile(c,t)||!floor(pool,t))continue;
      damage(c,t,burstRules.lava.damage,'Molten Ground','fire',true);
     }
    }
    if(now+1e-6>=pool.until||!c.alive||c.destroyed)this.lava.splice(i,1);
   }
   while(this.pending.length&&this.pending[0].at<=now+1e-6){
    const {c,t,key,beat,at}=this.pending.shift();
    if(!c.alive||c.destroyed||!t.alive||t.destroyed)continue;
    if(key==='comet'||key==='widowBurst'){
     if(!this.hostile(c,t)||!reach(c,t,30))continue;
     const comet=key==='comet';
     if(damage(c,t,comet?burstRules.comets.damage:burstRules.widow.damage,comet?'Twin Comets':'Widowflight',comet?'fire':'shadow',false))
      cue(c,t,key,beat);
     continue;
    }
    if(!this.friend(c,t))continue;
    if(key==='weaveBolt'){
     // A missed launch cannot heal a recipient who comes back into sight mid-flight.
     cue(c,t,key,beat);
     this.enqueue(c,t,'weaveHeal',.26,beat,at);
     continue;
    }
    if(key==='weaveHeal')heal(c,t,burstRules.weave.heal,'Lightweave');
    else if(key==='angelHeal')heal(c,t,burstRules.angel.heal,"Seraph's Grace");
    else if(key==='pageHeal')heal(c,t,burstRules.prayer.heal,'Book of Glory');
    else if(key==='mothHeal')heal(c,t,burstRules.butterfly.heal,'Meadowwing');
    cue(c,t,'grace',beat);
   }
  }
 }
 const echoes={
  flame:{name:'Phoenix Sparks',school:'fire',range:26,damage:34},
  soul:{name:'Soul Fracture',school:'shadow',range:25,damage:28,heal:22},
  pala:{name:'Dawnbell',school:'holy',range:28,damage:22,heal:42,melee:18},
  disc:{name:'Twilight Script',school:'holy',range:25,damage:14,heal:42},
  sage:{name:'Dreambloom',school:'nature',range:28,heal:26,copy:60}
 };
 class SpellEchoes {
  constructor(){this.state=new WeakMap();this.pending=[];}
  trigger(api,c,t,label,periodic,now){
   const id=cls(c),rule=echoes[id];
   if(!rule||!c.alive||!t.alive||c.destroyed||t.destroyed)return;
   const healing=c.team===t.team;
   let state=this.state.get(c);
   if(!state){state={last:-1,miss:0,nextTick:0};this.state.set(c,state);}
   const roll=api.echoRandom||api.random;
   let amount,range=rule.range;
   if(id==='flame'||(id==='pala'&&label==='Righteous Strike')){
    const flame=id==='flame',key=flame?'expPhoenixSparks':'expDawnbell';
    if(healing||periodic||(flame&&label!=='Cinder Bolt'))return;
    if(live(api,c,key))spend(api,c,key);
    else if(state.miss<3&&roll()>=.42+state.miss*.22){state.miss++;return;}
    state.miss=0;amount=flame?rule.damage:rule.melee;
    if(!flame)range=4.15;
   }else if(id==='soul'){
    if(healing||!periodic||!['Soul Scar','Immolate'].includes(label)||now+.00001<state.nextTick)return;
    // A second DoT or a second target cannot accelerate the drain.
    state.nextTick=now+.95;
    // The visible, expiring stacks are the counter in both simulations.
    const stacks=Number(live(api,c,'expSoulFracture')?.stacks||0);
    if(stacks<2){set(api,c,'expSoulFracture',4,{stacks:stacks+1});return;}
    spend(api,c,'expSoulFracture');amount=rule.damage;
   }else if(id==='pala'){
    if(label!=='Holy Shock'||periodic)return;
    set(api,c,'expDawnbell',8);
    amount=healing?rule.heal:rule.damage;
   }else if(id==='disc'){
    if(healing||periodic||!['Smite','Mind Spike'].includes(label))return;
    if(!live(api,c,'expTwilightScript')){set(api,c,'expTwilightScript',8);return;}
    spend(api,c,'expTwilightScript');amount=rule.damage;
   }else if(id==='sage'){
    if(!healing||periodic||!['Dream Echo','Dream Echo (copy)'].includes(label))return;
    amount=label==='Dream Echo'?rule.heal:rule.copy;
   }else return;
   const variant=state.last<0?Number(roll()<.5):1-state.last;
   state.last=variant;
   this.pending.push({c,t,id,label,rule,range,healing,variant,amount,beat:0,next:now+.22});
  }
  step(now,api,canReach,damage,heal,allies,show){
   for(let i=this.pending.length-1;i>=0;i--){
    const e=this.pending[i],{c,t,id,variant,label,healing,rule}=e;
    if(e.next>now+.00001)continue;
    while(e.next<=now+.00001){
     const first=e.beat===0,done=variant===1||!first;
     const amount=variant?e.amount:e.amount/2;
     let stop=!c.alive||!t.alive||t.destroyed||c.destroyed||c.mounted||
      (c.team===t.team)!==healing||!canReach(c,t,e.range);
     if(!stop&&!healing){
      stop=live(api,c,'stealth')||live(api,t,'stealth')||live(api,t,'iceBlock')||
       live(api,t,'guardianImmunity')||live(api,t,'cloakShadows')||
       fragile.some(k=>live(api,t,k))||label==='Righteous Strike'&&disabled.some(k=>live(api,c,k));
     }
     if(stop){this.pending.splice(i,1);break;}
     if(healing)heal(c,t,amount,rule.name);
     else if(!damage(c,t,amount,e)){this.pending.splice(i,1);break;}
     if(first){
      if(id==='flame')api.reduce(c,'Ember Lance',1);
      if(id==='pala'&&label==='Righteous Strike')api.reduce(c,'Holy Shock',1);
     }
     if(id==='soul'&&c.alive)heal(c,c,variant?rule.heal:rule.heal/2,rule.name);
     if(id==='disc'&&first){
      // Pick once per pair. Splitting the animation does not double the heal.
      let chosen;
      for(const ally of allies()){
       if(!ally.alive||ally.team!==c.team||ally.hp>=ally.maxHp||
        (chosen&&chosen.hp/chosen.maxHp<=ally.hp/ally.maxHp))continue;
       if(owns(api,c,ally,a=>a.type==='atonement')&&canReach(c,ally,28))chosen=ally;
      }
      if(chosen)heal(c,chosen,rule.heal,rule.name);
     }
     show(e);
     if(done){this.pending.splice(i,1);break;}
     e.beat++;e.next+=.28;
    }
   }
  }
 }
 class Followups {
  constructor(){this.patterns=new WeakMap();this.pending=[];}
  onHit(api,c,t,label,periodic,now){
   const id=cls(c),rule=followups[id];
   if(!rule||!c.alive||c===t||c.team===t.team)return;
   if(periodic){
    if(id==='shadow'&&has(api,c,'shadow_venomous_wounds')&&/Poison|Garrote|Internal Bleeding|Bleed|Rend/i.test(label)){
     if(counter(api,c,'venomousCounter',4,30)>=4){
      spend(api,c,'venomousCounter');api.resource(c,6);prime(api,c,rule.key,4);
     }
    }
    return;
   }
   if((id==='wind'&&label==='Rising Sun Kick')||(id==='shadow'&&label==='Umbral Pounce')||
      (id==='warrior'&&(label==='Rend'||label==='Gushing Wound'))){
    prime(api,c,rule.key,4);return;
   }
   if(id==='shadow'&&label==='Eviscerate'){
    const rank=api.rank(c,'shadow_relentless_strikes');
    if(rank>0)prime(api,c,rule.key,3*rank);
    return;
   }
   if(label!==rule.attack||!t.alive)return;
   let state=this.patterns.get(c);
   if(!state){state={dry:0,last:-1};this.patterns.set(c,state);}
   const primed=live(api,c,rule.key),roll=api.comboRandom||api.random;
   if(!primed&&state.dry<3&&roll()>=.42+state.dry*.22){state.dry++;return;}
   if(primed)spend(api,c,rule.key);
   state.dry=0;
   // Pick one of the other motions, even on a run of identical inputs.
   const variant=state.last<0?Math.min(2,Math.floor(roll()*3)):(state.last+1+Number(roll()>=.5))%3;
   state.last=variant;
   const flurry=id==='wind'&&live(api,c,'expThreefold')&&has(api,c,'wind_flurry_strikes');
   const {delay,interval}=followupTiming(id,variant,flurry);
   this.pending.push({c,t,id,rule,variant,next:now+delay,interval,beat:0});
  }
  step(now,api,inReach,impact){
   for(let i=this.pending.length-1;i>=0;i--){
    const seq=this.pending[i],{c,t,id,rule,variant}=seq;
    if(seq.next>now+1e-6)continue;
    const taps=rule.patterns[variant];
    let ended=false;
    while(!ended&&seq.beat<taps.length&&seq.next<=now+1e-6){
     if(!canContinue(api,c,t)||!inReach(c,t,rule.reach+.5)){ended=true;break;}
     const beat=seq.beat++;
     seq.next+=seq.interval;
     if(!impact(c,t,rule.name,taps[beat],id,variant,beat)){ended=true;break;}
     if(beat===0&&id==='wind'){
      const n=api.rank(c,'wind_quickened_chi')*.5;
      if(n>0){api.reduce(c,'Fists of Fury',n);api.reduce(c,'Hurricane Strikes',n);}
     }
     if(beat===0&&id==='warrior'&&t.hp/t.maxHp<.35&&has(api,c,'war_execution_rhythm'))api.reduce(c,'Charge',2);
     ended=!c.alive||!t.alive;
    }
    if(ended||seq.beat>=taps.length)this.pending.splice(i,1);
   }
  }
 }
 // Schedule impacts on simulation time so pauses, frame rate and rendering
 // never change the number of attacks. Secondary strikes cannot trigger a chain.
 class FlurryQueue {
  constructor(){this.pending=[];}
  start(c,t,now){this.pending.push({c,t,next:now+.12,hits:0});}
  step(now,impact){
   for(let i=this.pending.length-1;i>=0;i--){
    const seq=this.pending[i],{c,t}=seq;
    while(c.alive&&t.alive&&seq.hits<3&&now+1e-6>=seq.next){
     seq.next+=.12;
     impact(c,t,77,++seq.hits);
    }
    if(!c.alive||!t.alive||seq.hits>=3)this.pending.splice(i,1);
   }
  }
 }
 root.AETHER_CLASS_EXPANSION={SpellBursts,burstRules,skyfall,SpellEchoes,echoes,Followups,followups,followupDamage,followupTiming,FlurryQueue,nodes,effectMeta,profiles,actionHighlights,flashpoint,flashpointWindow,mobileSiphon,penanceBolt,grantCinders,modifyAbility,damageMultiplier,healMultiplier,onHit,onHeal,onResolve};
})(globalThis);
