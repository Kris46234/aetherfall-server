import { generatedCatalogue } from '../generated/catalogue.generated.js';
import { defineCatalogue } from './schema.js';
import {tuneAbility,stormSpirits} from './combat-tuning.js';

const updated=structuredClone(generatedCatalogue);
const stormClass=updated.classes.find(c=>c.id==='storm');
const spiritAbility=(a,id,source)=>({...a,id,classId:'storm',source,castTime:a.cast,cooldown:a.cd,baseValue:a.value});
for(const [id,a]of Object.entries(stormSpirits.talentAbilities))stormClass.talentAbilities.push(spiritAbility(a,id,'talent'));
const sageClass=updated.classes.find(c=>c.id==='sage');
sageClass.talentAbilities=sageClass.talentAbilities.filter(a=>a.id!=='sage_natures_grasp');
sageClass.baseAbilities.push(
 {id:'sage.brambleburst',classId:'sage',source:'base',name:'Brambleburst',icon:'🌵',type:'root',school:'nature',range:22,castTime:0,cooldown:20,cost:10,baseValue:3,damageValue:360,splashValue:150,splashRadius:4},
 {id:'sage.thorns',classId:'sage',source:'base',name:'Thorns',icon:'🌿',type:'thorns',school:'nature',range:28,castTime:0,cooldown:45,cost:8,baseValue:135}
);
updated.classes.find(c=>c.id==='wind').talentAbilities.push({id:'wind_reverse_harm',classId:'wind',source:'talent',name:'Reverse Harm',type:'reverseHarm',school:'nature',castTime:0,cooldown:10,cost:0,range:0,baseValue:.16});
const shadowTalents=updated.classes.find(c=>c.id==='shadow').talentAbilities;
if(!shadowTalents.some(ability=>ability.id==='eviscerate'))shadowTalents.push({id:'eviscerate',classId:'shadow',source:'talent',name:'Shadowstrike',type:'shadowStrike',school:'physical',castTime:0,cooldown:3.8,cost:18,range:4.8,baseValue:125,tip:'Replace Viper Cut with a physical ambush. Three Shadowstrikes prepare Eviscerate; Smoke Veil prepares two techniques.'});
for(const cls of updated.classes){cls.baseAbilities=cls.baseAbilities.map(tuneAbility);cls.talentAbilities=cls.talentAbilities.map(tuneAbility);}
export const catalogue = defineCatalogue(updated);

export const classById = new Map(catalogue.classes.map(entry => [entry.id, entry]));

export const abilityById = new Map(
  catalogue.classes.flatMap(entry => entry.abilities.map(ability => [ability.id, ability]))
);

export function getClass(classId) {
  return classById.get(classId) || null;
}

/* Ability ids that older published clients still send. A client and server can be
   deployed minutes apart, and without this a rename silently turns a button into
   "No valid target" until both halves are updated. Map the old id onto the current
   ability instead of rejecting the cast. */
const LEGACY_ABILITY_IDS = new Map([
  ['sage_natures_grasp', 'sage.brambleburst'],
  ['wind_whirling_dragon', 'wind.whirling_dragon_punch'],
  ['storm.healing_stream_totem', 'storm_static_field'],
  ['warrior.sharpen_blade', 'war_rallying_wall'],
  ['warrior.intercept', 'war_battle_banner'],
  ['sage.g_hanir_the_mother_tree', 'sage.ghanir_the_mother_tree'],
  ['soul.immolate', 'soul.creeping_torment']
]);

export function getAbility(abilityId) {
  const direct = abilityById.get(abilityId);
  if (direct) return direct;
  const legacy = LEGACY_ABILITY_IDS.get(abilityId);
  return (legacy && abilityById.get(legacy)) || null;
}
