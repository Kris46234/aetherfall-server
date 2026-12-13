/* Shared class design and pure talent decisions. The generator copies this file
   into the authoritative bundle; combat engines provide effect/resource adapters. */
(function(root){
 const node=(id,name,icon,lane,req,desc,max=1)=>({id,name,icon,talentLane:lane,req,desc,max,x:lane==='left'?20:lane==='right'?80:50,y:90});
 const nodes={
  disc:[
   node('disc_shadow_word_pain','Shadow Word: Pain','🕯️','core',['disc_evangelism'],'Replaces Solace. Apply a 12 sec Shadow damage effect. Every 2 sec it deals 36 damage and triggers 28 Atonement healing. Applying it restores 4 mana, at most once every 6 sec. Solace of the Light also increases this return. You can maintain it on several enemies.'),
   node('disc_guiding_grace','Guiding Grace','🕊️','left',['disc_penitent_shelter'],'Penance cast on an ally heals for 15% more. Each bolt that restores health extends your existing Atonement on that ally by 1 sec, up to 17 sec. Does not apply Atonement to an unmarked ally.'),
   node('disc_radiant_purpose','Radiant Purpose','🌠','left',['disc_enduring_covenant'],'Ultimate Radiance increases all healing through your Atonement by 15% for 6 sec. The window begins after Radiance resolves and cannot stack.'),
   node('disc_painkeeper','Painkeeper','🕯️','right',['disc_painful_revelation'],'Smite and Mind Spike extend your active Shadow Word: Pain on their target by 2 sec, up to 12 sec. Can occur once every 3 sec across all targets; never applies a missing effect.'),
   node('disc_umbral_reprieve','Umbral Reprieve','🌒','right',['disc_painkeeper'],'Consuming Painful Revelation with Smite or Mind Spike prepares a Shadow Mend with a 40% shorter cast time for 8 sec. Can occur once every 10 sec; the preparation is consumed when Shadow Mend finishes.')
  ],
  wind:[node('wind_chi_explosion','Chi Explosion','💠','left',['tigerdash'],'Replaces Cloudstep Kick with an 8m Chi Explosion. Palm and your major attacks build up to 4 Chi. Consume all Chi for 67.5 damage plus 42 per Chi. At 3+ Chi, nearby enemies take 50% damage. At 4 Chi, gain 2 Tigereye stacks. No new button.'),node('wind_hurricane_strikes','Hurricane Strikes','🌪️','right',['cyclonetech'],'Replaces Fists of Fury. Channel four rushing strikes over 1.6 sec while moving at full speed. Each deals 132.25 damage to your chosen enemy within 8m, and 40% to nearby enemies. Landing the final strike grants 2 Chi. Can be interrupted by crowd control.')],
  storm:[node('storm_elemental_cycle','Elemental Rhythm','⚡','core',['overloadpath'],'Alternating normal Arc Spark and Forked Current within 8 sec generates 10 additional Maelstrom. At 100 Maelstrom, Storm Surge prepares two instant Tempest Bolts and an empowered Forked Current. Spend both rewards before building again.'),node('storm_lava_surge','Molten Feedback','🌋','left',['storm_lava_burst'],'Land a normal Arc Spark and Forked Current within 8 sec to prepare one Volcanic Eruption, if its cooldown is ready. No Shock is required. Empowered bolts and repeated Shocks cannot trigger this effect.')],
sage:[node('sage_swiftmend','Flourishing Mend','🌺','left',['wildgrowth'],'Replaces Renewal Tide with Swiftmend: an 18 sec recovery spell. Heal for 380, plus four ticks of one of your HoTs on the target, shortening that HoT by 4 sec. Empowers your next Verdant Mend just like Renewal Tide. Nature Swiftness lets you use Swiftmend once while it is on cooldown.'),node('sage_dream_echo','Dream Echo','🦋','right',['barkskin'],'Replaces Blooming Echo. Mark an ally for 8 sec. Heal someone else with Verdant Mend, Renewal Tide or Swiftmend to copy 45% of its base healing to each marked ally in sight within 28 m. Only marks that copy healing are spent.'),node('sage_emerald_flight','Emerald Flight','🪽','core',['sagepath'],'Fae Retreat prepares an instant Verdant Mend for 6 sec. Heal while repositioning instead of planting your feet.'),node('sage_dream_breath','Dream Breath','🦋','right',['barkskin'],'Replaces Spirit Blossom. Cast for 1.2 sec while moving and jumping, healing you and allies in a 16m, 100° cone for 195, then 52 each second for 6 sec. The cone follows your selected ally and is shown while casting. 18 sec cooldown; interrupts and line of sight still apply.'),node('sage_lifebloom','Lifebloom','🌼','left',['sage_rejuvenate'],'Replaces Rejuvenate. Heal for 35, then 32 each second for 10 sec. When the effect expires, it blossoms for 180 healing. Only one ally can carry your Lifebloom. Refreshing or moving it does not trigger the blossom; Swiftmend consumes it to blossom immediately.'),node('sage_cleansing_growth','Cleansing Growth','🍃','core',['cleanhands'],'Successfully dispelling an ally with Purifying Light extends your active healing-over-time effects on them by 2 sec, up to each effect’s normal duration. Does not apply missing effects.')],
  shadow:[
   node('shadow_dance_mastery','Dance of Daggers','🌘','right',['eviscerate'],'Replaces Smoke Veil with a 6 sec Shadow Dance. Shadowstrike recovers in 0.5 sec, costs 14 Energy and generates 2 techniques. During Dance, press this button again for repeatable Cheap Shots; normal stun diminishing returns apply. Shadowstrike and Cheap Shot trigger a shortened 0.5 sec global cooldown. Eviscerate extends Dance by 0.75 sec, up to 3 sec. Dance itself is off the global cooldown. 30 sec cooldown.'),
   node('shadow_sanguine_blades','Sanguine Blades','🩸','left',['garrote'],'Viper Cut on a target with your Garrote extends Garrote and Internal Bleeding by 2 sec, up to their original durations. Poison/bleed ticks reduce Vendetta cooldown by 0.25 sec, at most once each second.'),
   node('shadow_venomous_vigor','Venomous Vigor','🦂','left',['garrote'],'Your poison damage against an enemy affected by your bleed restores 2 Energy. Can occur once every 1 sec across all targets.'),
   node('shadow_toxic_opportunity','Toxic Opportunity','☠️','left',['shadow_venomous_vigor'],'Your poison damage against an enemy affected by your bleed has a 20% chance to reset Viper Cut and empower it for 10 sec. The empowered strike costs no Energy and deals 25% more direct damage. Can occur once every 10 sec; does not stack.'),
   node('shadow_deathmark','Deathmark','🎯','left',['shadow_shadowstep'],'Vendetta refreshes your existing Viper Cut poison, Garrote and Internal Bleeding on its target to their full durations. Does not apply missing effects.'),
   node('shadow_twisting_knife','Twisting Knife','🗡️','left',['shadow_deathmark'],'Shiv extends your active Vendetta on its target by 2 sec. Each Vendetta can be extended once. Requires Shiv to trigger.'),
   node('shadow_followthrough','Predatory Rhythm','⚔️','right',['eviscerate'],'Eviscerate empowers your next Shadowstrike within 6 sec to deal 20% more damage and cost 6 less Energy. This effect does not stack.'),
   node('shadow_echoing_strikes','Echoing Strikes','👥','right',['eviscerate'],'Shadowstrike has a 20% chance to generate one additional Shadow Technique and reduce Umbral Pounce cooldown by 2 sec. Can occur once every 5 sec. Techniques cannot exceed three.'),
   node('shadow_deepening_shadows','Deepening Shadows','🌑','right',['shadow_dance_mastery'],'Eviscerate reduces Shadow Dance cooldown by 2 sec. Can occur once every 1 sec.'),
   node('shadow_shadowed_finish','Shadowed Finish','💀','right',['shadow_find_weakness'],'Eviscerate deals 12% more damage to stunned enemies. Cheap Shot and Ribbreaker can create this opportunity, subject to normal stun diminishing returns.')
  ],
  warrior:[node('war_execution_sentence','Execution Sentence','💀','left',['executioner'],'Mortal Swing deals 12% more damage below 25% enemy health and restores 4 Rage. Does not add another ability.')],
  flame:[node('flame_controlled_burn','Controlled Burn','🔥','left',['meteorimpact'],'Ember Lance on your Living Bomb reduces Combustion cooldown by 2 sec, at most once every 2 sec.')],
  soul:[node('soul_haunting_echo','Haunting Echo','👻','core',['cursepath'],'Fear prepares your next Essence Siphon tick to heal 25% more. Applies to Affliction and Chaos builds; the bonus is consumed by one tick.')],
  pala:[node('pala_hallowed_return','Hallowed Return','🕯️','core',['palpath'],'Successfully cleansing crowd control reduces Holy Shock cooldown by 2 sec and restores 2 mana.')]
 };
 nodes.storm.push(
  {...node('storm_grounding_totem','Grounding Totem','⚡','right',['grounded'],'Replace Healing Stream Totem with an 8 sec, 220-health ward. Redirect direct cast-time magic and channel hits aimed at allies within 18m and line of sight, including instant procs. Does not absorb DoTs, instant-only spells, melee or crowd control. 35 sec cooldown.'),unlockAbility:true,choice:'storm_support_totem',choiceLabel:'Spirit Totem',choiceIcon:'🪧'},
  {...node('storm_tremor_totem','Tremor Totem','🪨','right',['grounded'],'Replace Healing Stream Totem with an 8 sec, 180-health ward. Break Fear and Polymorph on allies within 18m and line of sight, and prevent both until the totem is destroyed or expires. 40 sec cooldown.'),unlockAbility:true,choice:'storm_support_totem',choiceLabel:'Spirit Totem',choiceIcon:'🪧'}
 );
 const replacements={
  sage_dream_breath:{from:'Spirit Blossom',name:'Dream Breath',icon:'🦋',type:'spiritBlossom',school:'nature',range:16,cast:1.2,cd:18,cost:5,value:195,tickValue:52,moveCast:true,tip:'Breathe restorative mist toward your selected ally. Heal yourself and allies in a 16m, 100° cone for 195, then 52 each second for 6 sec. Cast while moving and jumping; interrupts still stop the spell. The cone shows which area will be healed. Requires line of sight. Replaces Spirit Blossom.'},
  sage_lifebloom:{from:'Rejuvenate',name:'Lifebloom',icon:'🌼',type:'hot',school:'nature',range:28,cast:0,cd:0,cost:4,value:35,tickValue:32,bloomValue:180,tip:'Heal an ally for 35, then 32 each second for 10 sec. On expiry, bloom for 180 healing. Only one ally can carry your Lifebloom. Refreshing or moving it does not trigger the bloom. Swiftmend consumes it to bloom immediately. Replaces Rejuvenate.'},
  wind_chi_explosion:{from:'Cloudstep Kick',name:'Chi Explosion',icon:'💠',type:'chiExplosion',school:'wind',range:8,cast:0,cd:6,cost:20,value:67.5,tip:'Consume up to 4 Chi to deal 67.5 damage plus 42 per Chi. At 3+ Chi, enemies within 5m take 50% damage. At 4 Chi, gain 2 Tigereye Brew stacks. Zephyr Palm, Rising Sun Kick and Strike of the Windlord generate Chi. Replaces Cloudstep Kick.'},
  wind_hurricane_strikes:{from:'Fists of Fury',name:'Hurricane Strikes',icon:'🌪️',type:'hurricaneStrikes',school:'wind',range:8,cast:1.6,cd:18,cost:18,value:132.25,tip:'Channel four strikes over 1.6 sec while moving at full speed. Each strikes your selected enemy within 8m for 132.25 damage and nearby enemies for 40% damage. The final strike grants 2 Chi. Crowd control stops the channel. Press again to cancel.'},
  disc_shadow_word_pain:{from:'Solace',name:'Shadow Word: Pain',icon:'🕯️',type:'discPain',school:'shadow',range:25,cast:0,cd:0,cost:0,value:36,atonementHeal:28,tip:'Afflict an enemy for 12 sec, dealing 36 Shadow damage and triggering 28 Atonement healing every 2 sec. Applying it restores 4 mana, at most once every 6 sec. Solace of the Light also increases this return. Selecting an ally attacks that ally’s selected enemy.'},
  sage_swiftmend:{from:'Renewal Tide',name:'Swiftmend',icon:'🌺',type:'swiftmend',school:'nature',range:28,cast:0,cd:18,cost:3,value:380,tip:'Restore 380 health, plus four ticks of one of your healing-over-time effects on this ally, shortening that effect by 4 sec. Empowers your next Verdant Mend by 150%. Nature Swiftness lets you use this once while it is on cooldown.'},
  sage_dream_echo:{from:'Blooming Echo',name:'Dream Echo',icon:'🦋',type:'dreamEcho',school:'nature',range:28,cast:0,cd:0,cost:1.5,value:42,tip:'Heal for 42 and mark the ally for 8 sec. Heal someone else with Verdant Mend, Renewal Tide or Swiftmend to copy 45% of its base healing to each marked ally in sight within 28 m. Healing the marked ally directly keeps their Echo.'}
 };
 function replace(cls,talents,input){
  let a={...input};
  if(cls==='shadow'&&['Smoke Veil','Shadow Dance'].includes(a.name))a={...a,offGlobal:true,canUseWhileCasting:true};
  if(cls==='shadow'&&['shadowStrike','cheapShot'].includes(a.type))a={...a,offGlobal:false,gcd:.5,canUseWhileCasting:true};
  if(cls==='shadow'&&a.type==='shadowStrike'&&!String(a.tip||'').includes('global cooldown'))a.tip=(a.tip||'')+' Triggers a shortened 0.5 sec global cooldown.';
  if(cls==='shadow'&&a.name==='Night Slash'&&talents?.eviscerate)a.tip='Strike for 59 Physical damage. Three Shadow Techniques or a landed Ribbreaker turn this button into Eviscerate. Landing Eviscerate takes 2 sec off Umbral Pounce.';
  if(cls==='shadow'&&a.name==='Smoke Veil')a.tip='Vanish and gain 10% increased damage for 8 sec. This button becomes Cheap Shot for one optional 3 sec stun during Veiled Assault. Your attacks do not stun automatically. Your next Ribbreaker places a stationary 4m Smoke Bomb for 5 sec, preventing enemies from targeting or healing across its edge. Attacking breaks stealth, but does not end Veiled Assault. Smoke Veil is off the global cooldown; Cheap Shot triggers a shortened 0.5 sec global cooldown.';
  if(cls==='wind'&&a.name==='Zephyr Palm')a.tip='Strike for 50 damage. Your opening Palm and each Palm after a different attack grant one Flow. At three Flow, your next Palm becomes Rising Sun Kick, dealing 271 damage for 12 Energy. Landing the kick grants Tailwind for 4 sec. Your next Zephyr Palm costs half Energy. Repeating Palm grants no extra Flow. With Chi Explosion, each Palm also generates one Chi.';
  if(cls==='wind'&&a.name==='Cloudstep Kick')a={...a,value:205,cost:18,tip:'Kick an enemy for 205 damage. Every 20 sec, become Cloudstep Dash: rush up to 17m and deal 20% more damage. With Combo Master, following a different primary attack prepares a Rising Sun Kick with 12% more damage at half Energy cost for 8 sec, once every 8 sec. Repeating Cloudstep does not trigger this reward.'};
  if(cls==='warrior'&&a.name==='Mortal Swing')a.tip='Strike for 104 Physical damage. Interrupting with Pummel makes your next swing free and 30% stronger. Warbreaker adds 30% and triggers three Slicing Winds. With Battle Trance, swinging into your Rend has a 25% chance to reset Rend and prepare Gushing Wound for 8 sec. This can occur once every 10 sec.';
  if(cls==='storm'&&a.type==='volcanicEruption')a={...a,school:'fire',cast:0,cd:12,value:340,offGlobal:true,tip:'Consume one charge to launch 340 Fire damage, followed by two 40-damage embers. Landing the eruption prepares Magma Conductor: your next normal Arc Spark or Forked Current within 8 sec deals 20% more damage. Molten Feedback or Skybreaker Pulse prepares one charge. A successful Skybreaker stun also resets the 12 sec cooldown. Usable during a cast and off the global cooldown.'};
  if(cls==='storm'&&a.name==='Arc Spark')a.tip='Deal 124 Storm damage, restore 4 mana and generate 25 Maelstrom. At 100 Maelstrom, gain two instant Tempest Bolts and an empowered Forked Current. Each landed Tempest Bolt reduces Forked Current cooldown by 1 sec. Landing both grants Storm Rebound for 8 sec: choose a free, instant normal Arc Spark or 15% increased damage on your next Forked Current. You can store 2 Rebound charges. Stormkeeper bolts create Lightning Rod instead of Maelstrom.';
  if(cls==='storm'&&a.name==='Forked Current')a={...a,offGlobal:true,canUseWhileCasting:true,tip:'Deal 132 Storm damage and arc to up to two enemies within 8m. Generate 35 Maelstrom once per cast. Storm Surge empowers one cast by 35% and launches three Lava Bursts at visible enemies. Restore 6 mana, or 10 when empowered. Each landed Tempest Bolt reduces its cooldown by 1 sec. Storm Rebound can be spent here for 15% more damage, instead of a free, instant Arc Spark. Off the global cooldown and usable while casting; 4 sec cooldown.'};
  if(cls==='storm'&&a.name==='Healing Surge'&&talents?.storm_resurgence)a.tip='Cast while moving for 0.75 sec to heal yourself or an ally for 340. With Earthwarden, grant Earthen Aegis and regain 3 mana. Its 12 sec cooldown starts when the cast finishes.';
  if(cls==='storm'&&a.name==='Wind Shear')a={...a,offGlobal:true,canUseWhileCasting:true,tip:'Interrupt an enemy cast from up to 25m away and lock its spell school for 2.5 sec. Can be used during your own cast without interrupting it or triggering the global cooldown. A successful interrupt activates Aftershock if learned.'};
  if(cls==='storm'&&a.name==='Gale Reversal')a.tip='Knock back all enemies within 9m, interrupting vulnerable casts and slowing movement by 40% for 3 sec. Does not lock a spell school. Enemies behind cover or immune to knockbacks are unaffected. If no enemy is nearby, leap backwards instead.';
  if(cls==='storm'&&a.name==='Totem Mastery')a.tip='Plant four elemental totems at your location for 20 sec. While within 18m, gain 5% damage, healing and shields, 5 additional Maelstrom per normal Arc Spark or Forked Current, and 10% increased Flame Shock damage. Planting them prepares Storm Rebound: a free instant Arc Spark or 15% stronger Forked Current within 8 sec. You can store 2 charges. Totems remain where placed.';
  if(cls==='soul'&&['Soul Scar','Creeping Torment'].includes(a.name))a.gcd=1;
  if(cls==='shadow'&&a.name==='Vendetta')a.tip='Mark an enemy for 10 sec. Your poisons and bleeds tick 60% faster on that target. Does not increase direct strike damage.';
  if(cls==='shadow'&&a.name==='Garrote')a.tip=String(a.tip||'').replace('twice as fast','60% faster');
  if(cls==='disc'&&['discSmite','discSolace'].includes(a.type)&&!String(a.tip||'').includes('selected enemy'))a.tip=(a.tip||'')+' Selecting an ally attacks that ally’s selected enemy.';
  if(cls==='wind'&&a.name==='Tigereye Brew')a.tip='Alternate successful damaging abilities to build up to 6 stacks. Repeating the same attack does not grant another stack. Consume 2, 4 or 6 stacks for 10%, 20% or 30% more damage and healing for 6 sec.';
  if(cls==='wind'&&Number(talents?.wind_hurricane_strikes)>0&&a.type==='whirlingDragonPunch')a.tip=String(a.tip||'').replaceAll('Fists of Fury','Hurricane Strikes');
  for(const [id,spec] of Object.entries(replacements))if(Number(talents?.[id])>0&&(a.name===spec.from||a.name===spec.name))a={...a,...spec};
  if(cls==='sage'&&a.name==='Swiftmend'&&Number(talents?.sage_lifebloom)>0)a.tip='Restore 380 health and empower your next Verdant Mend by 150%. If your Lifebloom is present, consume it to trigger its 180 healing bloom. Otherwise, add four ticks of one of your HoTs and shorten it by 4 sec. Nature Swiftness permits one use during cooldown.';
  if(cls==='sage'&&a.type==='ghanir')a.tip='For 7 sec, Blooming Echo, Rejuvenate, Lifebloom and Dream Breath heal for 50% more and their periodic effects tick twice as often. Their remaining durations are unchanged.';
  if(cls==='storm'&&a.name==='Flame Shock')a={...a,cd:6,tip:'Burn an enemy for 34 Fire damage each second for 12 sec. You do not need this effect to trigger Storm Surge. Icefury replaces this button with Frost Shock instead of adding another Shock.'};
  if(cls==='storm'&&Number(talents?.storm_grounding_aegis)>0&&['Flame Shock','Frost Shock'].includes(a.name))a={...a,from:'Flame Shock',name:'Frost Shock',icon:'❄️',type:'frostShock',school:'storm',range:25,cast:0,cd:6,cost:1,value:90,tip:'Deal 90 Frost damage and slow by 25% for 3 sec, subject to snare diminishing returns. Your Arc Spark and Forked Current deal 10% more damage to this target for 8 sec. Replaces Flame Shock; both never occupy separate buttons.'};
  if(cls==='shadow'&&a.name==='Smoke Veil'&&Number(talents?.shadow_dance_mastery)>0)a={...a,from:'Smoke Veil',name:'Shadow Dance',cd:30,tip:'Enter Shadow Dance for 6 sec. Shadowstrike recovers in 0.5 sec, costs 14 Energy and builds 2 techniques. Eviscerate extends Dance by 0.75 sec, up to 3 sec. Press this button again for repeatable 3 sec Cheap Shots during Dance, subject to stun diminishing returns. Gain 10% increased damage for 8 sec and prepare a stationary 4m Smoke Bomb on your next Ribbreaker. Dance is off the global cooldown; Shadowstrike and Cheap Shot trigger a shortened 0.5 sec global cooldown. Normal attacks never stun automatically.'};
  if(cls==='shadow'&&talents?.eviscerate&&['Smoke Veil','Shadow Dance'].includes(a.name)&&!a.tip?.includes('Resets Shadowstrike')){
   a.tip+=' Resets Shadowstrike and restores 10 Energy. '+(talents.shadow_premeditation?'Premeditation readies one Eviscerate for 10 sec.':'Start with two Shadow Techniques or keep your ready Eviscerate for its remaining duration.');
  }
  return a;
 }
 // Shared combat decisions; adapters only translate offline/authoritative storage.
 const flowAttacks=new Set(['Zephyr Palm','Rising Sun Kick','Cloudstep Kick','Chi Explosion','Fists of Fury','Hurricane Strikes','Strike of the Windlord','Whirling Dragon Punch','Disrupting Palm','Valley Sweep']);
 function recordWindAttack(c,label){
  if(!flowAttacks.has(label))return;
  // Rising Sun uses the Palm slot, but counts as a different attack for the next Palm.
  c.palmFlowEligible=c.lastFlowAttack!==label;
  c.lastFlowAttack=label;
 }
 const shadowTalents={
  prepareOpener(api,c){
   api.energy(c,10);
   api.remove(c,'shadowTechnique');
   if(api.rank(c,'shadow_premeditation')){
    api.remove(c,'eviscerateReady');
    api.add(c,'eviscerateReady',10);
    return true;
   }
   if(api.get(c,'eviscerateReady'))return true;
   api.add(c,'shadowTechnique',8,{stacks:2});
   return false;
  },
  followupMode(api,c){
   if(api.get(c,'shadowDance'))return 'dance';
   return !api.rank(c,'shadow_dance_mastery')&&api.get(c,'cheapReady')&&api.get(c,'smokePower')?'veil':null;
  },
  modifyAbility(api,c,a){
   // A temporary follow-up shares its parent's identity/slot, not its cooldown.
   // Both engines derive this from authoritative effects, never a client flag.
   if(a.name==='Blind'&&api.sapWindow?.(c))return {...a,from:'Blind',name:'Sap',type:'gouge',icon:'💤',school:'physical',range:4.8,cast:0,castTime:0,cd:0,cooldown:0,cost:0,value:5,baseValue:5,sapFollowup:true,ignoreCooldown:true,tip:'Incapacitate an enemy out of combat for 5 sec. Damage breaks Sap. Shares diminishing returns with Gouge. Available once while your Blind holds. Blind continues to cool down.'};
   const followup=this.followupMode(api,c);
   // Both attacks use the real shared global cooldown: alternating buttons
   // cannot bypass recovery. Veil/Dance activation remains off-global.
   if(a.type==='shadowStrike'&&api.get(c,'shadowDance'))a={...a,cd:.5,cooldown:.5,cost:14};
   if(['Smoke Veil','Shadow Dance'].includes(a.name)&&followup)return {...a,from:a.from||a.name,name:'Cheap Shot',icon:'🔪',type:'cheapShot',school:'physical',range:4.8,cast:0,castTime:0,cd:0,cooldown:0,cost:0,value:0,baseValue:0,offGlobal:false,gcd:.5,canUseWhileCasting:true,cheapFollowup:true,ignoreCooldown:true,tip:'Stun an enemy for 3 sec. Triggers a shortened 0.5 sec global cooldown and shares stun diminishing returns with Ribbreaker. '+(followup==='dance'?'Can be used again after the global cooldown during Shadow Dance; its original cooldown continues in the background.':'Consumes your single Veiled Assault follow-up; Smoke Veil returns with its remaining cooldown.')+' Normal attacks never trigger this stun.'};
   if(a.type==='shadowStrike'&&api.get(c,'predatoryRhythm'))a={...a,cost:Math.max(0,a.cost-6)};
   if(a.name==='Viper Cut'&&api.get(c,'toxicOpportunity'))a={...a,cost:0};
   return a;
  },
  damageMultiplier(api,c,t,label){
   if(label==='Shadowstrike'&&api.get(c,'predatoryRhythm'))return 1.20;
   if(label==='Viper Cut'&&api.get(c,'toxicOpportunity'))return 1.25;
   if(label==='Eviscerate'&&api.rank(c,'shadow_shadowed_finish')&&['stun','cheapStun','furyStun'].some(k=>api.get(t,k)))return 1.12;
   return 1;
  },
  techniques(api,c){
   let gain=api.get(c,'shadowDance')?2:1;
   if(api.rank(c,'shadow_echoing_strikes')&&!api.get(c,'shadowEchoLock')&&api.random()<.20){gain++;api.add(c,'shadowEchoLock',5);api.reduce(c,'pounce',2);api.proc(c,'ECHOING STRIKES');}
   // A banked finisher is never overwritten by another generator.
   if(api.get(c,'eviscerateReady'))return;
   const stacks=Math.min(3,Number(api.get(c,'shadowTechnique')?.stacks||0)+gain);
   api.remove(c,'shadowTechnique');
   if(stacks>=3){api.add(c,'eviscerateReady',10);api.proc(c,'EVISCERATE READY');}
   else api.add(c,'shadowTechnique',8,{stacks});
  },
  onHit(api,c,t,label,periodic){
   const finisher=label==='Eviscerate'||(label==='Viper Cut'&&api.get(c,'venomEdge'));
   if(!periodic&&finisher&&api.reduce(c,'pounce',2))api.proc(c,'POUNCE READY');
   if(label==='Shadowstrike')api.remove(c,'predatoryRhythm');
   if(label==='Viper Cut')api.remove(c,'toxicOpportunity');
   if(label==='Eviscerate'){
    if(api.rank(c,'shadow_followthrough')){api.add(c,'predatoryRhythm',6);api.proc(c,'PREDATORY RHYTHM');}
    if(api.rank(c,'shadow_deepening_shadows')&&!api.get(c,'deepeningLock')){api.reduce(c,'veil',2);api.add(c,'deepeningLock',1);}
   }
   if(label==='Shiv'&&api.rank(c,'shadow_twisting_knife')){
    const mark=api.effects(t).find(e=>e.type==='vendetta'&&api.owned(e,c));
    if(mark&&!mark.twisted){api.setTime(mark,api.time(mark)+2);mark.twisted=true;}
   }
   if(!periodic||!/Poison/i.test(label)||!api.effects(t).some(e=>e.type==='bleed'&&api.owned(e,c)&&api.time(e)>0))return;
   if(api.rank(c,'shadow_venomous_vigor')&&!api.get(c,'venomVigorLock')){api.energy(c,2);api.add(c,'venomVigorLock',1);}
   if(api.rank(c,'shadow_toxic_opportunity')&&!api.get(c,'toxicOpportunity')&&!api.get(c,'toxicOpportunityLock')&&api.random()<.20){
    api.reduce(c,'viper',99);api.add(c,'toxicOpportunity',10);api.add(c,'toxicOpportunityLock',10);api.proc(c,'TOXIC OPPORTUNITY');
   }
  },
  onVendetta(api,c,t){
   if(!api.rank(c,'shadow_deathmark'))return;
   for(const e of api.effects(t))if(api.owned(e,c)){
    if(e.type==='poison'||(e.type==='bleed'&&e.label==='Garrote'))api.setTime(e,8);
    else if(e.type==='bleed'&&e.label==='Internal Bleeding')api.setTime(e,6);
   }
  }
 };
 // Geometry is shared so both engines heal the exact same cone at resolution.
 const lifesage={
  // Called only after cast validation. Passive healing never leaves Travel Form.
  endsFaeTravelForm(ability){return ['heal','hot','bigHeal','spiritBlossom','swiftmend','dreamEcho'].includes(ability?.type);},
  thornsMelee(label,options={}){
   if(options.periodic||options.cannotReflect||options.retaliation||/Reflected|Intercepted| Tick$/.test(label))return label==='Bladestorm Tick'&&!options.periodic&&!options.retaliation&&!options.cannotReflect;
   return ['Night Slash','Shadowstrike','Eviscerate','Umbral Pounce','Viper Cut','Ribbreaker','Shadow Kick','Cheap Shot','Garrote','Shiv','Zephyr Palm','Cloudstep Kick','Rising Sun Kick','Dawncrest Kick','Cyclone Barrage','Fists of Fury','Hurricane Strikes','Hurricane Cleave','Flurry Strikes','Chi Explosion','Disrupting Palm','Valley Sweep','Strike of the Windlord','Whirling Dragon Punch','Mortal Swing','Slicing Winds','Charge','Rend','Gushing Wound','Pummel','Warbreaker','Victory Rush','Righteous Strike'].includes(label);
  },
  breathYaw(source,target){
   const dx=(target?.x??source.x)-source.x,dz=(target?.z??source.z)-source.z;
   return Math.hypot(dx,dz)>.1?Math.atan2(dx,dz):Number(source.facing??source.mesh?.rotation?.y??0);
  },
  breathRayDistance(source,yaw,obstacles,range=16,clearance=.18){
   const dx=Math.sin(yaw),dz=Math.cos(yaw);let reach=range;
   for(const p of obstacles||[]){
    if(p.shape==='box'){reach=Math.min(reach,globalThis.AETHER_ARENAS.boxEntry(source.x,source.z,dx,dz,p,clearance,reach));continue;}
    const x=p.x-source.x,z=p.z-source.z,r=Number(p.r??p.radius??0)+clearance,along=x*dx+z*dz,side=x*x+z*z-along*along;
    if(side>=r*r||along+r<0)continue;
    const entry=along-Math.sqrt(Math.max(0,r*r-side));
    if(entry>=0)reach=Math.min(reach,entry);else if(x*x+z*z<r*r)reach=0;
   }
   return Math.max(0,reach);
  },
  inBreath(source,target,ally,range=16){
   if(!ally?.alive||ally.team!==source.team)return false;
   const dx=ally.x-source.x,dz=ally.z-source.z,d=Math.hypot(dx,dz);
   if(d>range)return false;if(d<.01)return true;
   const facing=this.breathYaw(source,target),fx=Math.sin(facing),fz=Math.cos(facing);
   return (dx*fx+dz*fz)/d>=Math.cos(50*Math.PI/180);
  },
  extension(time,label){return Math.max(time,Math.min(label==='Lifebloom'?10:label==='Dream Breath'?6:12,Math.max(0,time)+2));}
 };
 // One rotation state machine for both engines. Only successful primary hits
 // enter here; a short Fork gate prevents cleave from granting extra resources.
 const stormRotation={
  damageScale:.805*.90*.95,
  // An ordinary hit can prepare a free slot. Only a successful stun can
  // clear an active cooldown. Resolve once for the whole pulse, never per foe.
  pulseReward(stunned,cooldown,charged){
   if(cooldown>0)return stunned?'reset':null;
   return charged?null:'ready';
  },
  inTotemField(unit,effect){return !!effect&&Number.isFinite(effect.x)&&Number.isFinite(effect.z)&&Math.hypot(unit.x-effect.x,unit.z-effect.z)<=18;},
  displace(unit,dx,dz,distance,constrain){
   // Check the travelled path, not only the landing point: a knockback must
   // never tunnel through a pillar that happens to sit between its endpoints.
   const steps=Math.ceil(distance/.25),step=distance/Math.max(1,steps);
   for(let i=0;i<steps;i++){unit.x+=dx*step;unit.z+=dz*step;constrain(unit);}
  },
  onBuilder(api,c,label){
   if(!['Arc Spark','Forked Current'].includes(label))return;
   if(label==='Forked Current'){
    if(api.get(c,'stormForkGate'))return;
    api.add(c,'stormForkGate',.5);
   }
   if(api.rank(c,'storm_lava_surge')&&!api.get(c,'volcanicEruptionReady')&&api.eruptionReady(c)){
    const own=label==='Arc Spark'?'moltenSpark':'moltenFork',other=label==='Arc Spark'?'moltenFork':'moltenSpark';
    if(api.get(c,other)){
     api.remove(c,own);api.remove(c,other);api.remove(c,'moltenFeedbackReady');
     api.add(c,'volcanicEruptionReady',10);api.proc(c,'eruption');
    }else api.add(c,own,8);
   }
   if(api.get(c,'tempestBolts')||api.get(c,'overload'))return;
   const last=api.get(c,'stormRhythmLast'),alternating=last&&last.label!==label;
   const amount=(label==='Arc Spark'?25+2*api.rank(c,'surgeflow'):35)+(this.inTotemField(c,api.get(c,'totemMastery'))?5:0)+(alternating&&api.rank(c,'storm_elemental_cycle')?10:0);
   api.add(c,'stormRhythmLast',8,{label});
   const total=Number(api.get(c,'maelstrom')?.stacks||0)+amount;
   api.add(c,'maelstrom',30,{stacks:total%100});
   if(total>=100){
    api.remove(c,'stormChance');api.remove(c,'stormRhythmLast');
    api.add(c,'tempestBolts',10,{stacks:2});api.add(c,'overload',10);
    const battery=api.rank(c,'storm_arc_battery');
    api.resource(c,10+battery);
    if(battery)api.reduce(c,'Wind Shear',.5*battery);
    api.proc(c,'surge');
   }
  }
 };
 // A hostile cloud divides the field. Allies who step into the same cloud
 // as their teammate can assist again. Every overlapping boundary counts.
 function smokeBlocks(zones,now,source,target){
  if(!source||!target||source===target||target.team==null||!zones?.length)return false;
  for(const z of zones){
   if(z.expiresAt<=now||z.team===source.team)continue;
   const r2=z.radius*z.radius;
   if(((source.x-z.x)**2+(source.z-z.z)**2<=r2)!==((target.x-z.x)**2+(target.z-z.z)**2<=r2))return true;
  }
  return false;
 }
 // Fire Shield may overlap another ward. Only its own remaining absorption
 // can retaliate, and damage from a retaliation cannot trigger another one.
 function fireReprisal(ward,absorbed,label,secondary){
  const used=Math.min(ward.value,absorbed);
  ward.value-=used;
  if(!used||secondary||/Fire Shield|Thorns|Karma|Reflected/.test(label))return 0;
  return Math.round(used*.20);
 }
 // Outgoing pressure by bracket. Redirects use the original source.
 function bracketScale(mode,cls){
  return mode==='3v3'&&cls&&cls!=='disc'&&cls!=='pala'&&cls!=='sage' ? .90 : 1;
 }
 // Off-global timing and permission to act during a cast are separate rules.
 function actionTiming(caster,a,tempestProc,stormkeeperProc,meteorProc){
  const interruptAbility=['interrupt','interruptProc','windInterrupt','shadowInterrupt'].includes(a.type);
  const shadowOffGcd=caster.cls==='shadow'&&(a.type==='leap'||a.type==='singleStun'||a.name==='Garrote'||a.type==='vendetta'||a.type==='shiv');
  const novaOffGcd=caster.cls==='flame'&&a.type==='flameNova';
  const skybreakerOffGcd=caster.cls==='storm'&&a.name==='Skybreaker Pulse';
  const stormTalentOffGcd=caster.cls==='storm'&&a.type==='volcanicEruption';
  const cycloneOffGcd=caster.cls==='wind'&&['touchOfDeath','whirlingDragonPunch'].includes(a.type);
  const paladinOffGcd=caster.cls==='pala'&&['paladinSteed','avengingWings'].includes(a.type);
  const disciplineOffGcd=caster.cls==='disc'&&['painSuppression','archangel','darkArchangel','angelicBody'].includes(a.type);
  const sageOffGcd=caster.cls==='sage'&&a.type==='natureSwiftness';
  const soulOffGcd=caster.cls==='soul'&&a.name==='Grasping Gloom';
  const iceBlockOffGcd=a.type==='iceBlock';
  const flameTalentOffGcd=caster.cls==='flame'&&['Combustion','Living Bomb','Ice Nova','Frostfire Nova'].includes(a.name);
  const hexStep=caster.cls==='flame'&&a.name==='Blazing Step'&&['Prism Hex','Cinder Bolt'].includes(caster.cast?.a?.name);
  const castWhileCasting=!!a.canUseWhileCasting||(caster.cls==='flame'&&a.name==='Counterflare')||(caster.cls==='storm'&&a.name==='Wind Shear')||hexStep||flameTalentOffGcd||stormTalentOffGcd;
  const offGcd=!!a.offGlobal||interruptAbility||shadowOffGcd||tempestProc||stormkeeperProc||meteorProc||novaOffGcd||flameTalentOffGcd||skybreakerOffGcd||stormTalentOffGcd||cycloneOffGcd||paladinOffGcd||disciplineOffGcd||sageOffGcd||soulOffGcd||iceBlockOffGcd||hexStep||(caster.cls==='wind'&&a.type==='tigereyeBrew')||(caster.cls==='warrior'&&(a.type==='pummel'||a.type==='reflect'||a.type==='warriorGuard'||a.type==='avatar'));
  return {offGcd,castWhileCasting,interruptAbility};
 }
 root.AETHER_CLASS_DESIGN={fireReprisal,actionTiming,bracketScale,smokeBlocks,nodes,replacements,replace,recordWindAttack,shadowTalents,lifesage,stormRotation};
})(globalThis);
