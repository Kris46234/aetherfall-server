import fs from 'node:fs';import assert from 'node:assert/strict';import {execFileSync} from 'node:child_process';
import {combatTuning as current} from '../packages/content/generated/combat-tuning.generated.js';
import {normalizedVitals} from '../packages/content/src/combat-tuning.js';
const oldText=execFileSync('git',['show','41db8b9:packages/content/generated/combat-tuning.generated.js'],{encoding:'utf8'});
const {combatTuning:previous}=await import('data:text/javascript;base64,'+Buffer.from(oldText).toString('base64'));
assert.deepEqual(Object.keys(previous.gear),Object.keys(current.gear));
const stats=[];for(const cls of Object.keys(current.gear)){
 const before=previous.gear[cls],after=current.gear[cls];
 assert.ok(Math.abs(after.Stamina-before.Stamina*.95)<=1,cls);
 for(const stat of Object.keys(before))if(stat!=='Stamina')assert.equal(after[stat],before[stat],cls+' '+stat);
 const body=normalizedVitals(cls);assert.equal(body.gearStats.Stamina,after.Stamina);
 stats.push({class:cls,stamina:after.Stamina,health:body.maxHp});
}
for(const key of ['dpsHP','healerHP'])assert.ok(Math.abs(current.balance[key]-previous.balance[key]*.95)<1e-8,key);
for(const key of Object.keys(previous.balance))if(!['dpsHP','healerHP'].includes(key))assert.equal(current.balance[key],previous.balance[key],key);
assert.deepEqual({...current,gear:null,balance:null},{...previous,gear:null,balance:null});
console.log(JSON.stringify(stats));
