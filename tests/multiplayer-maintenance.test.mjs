import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {WebSocket} from 'ws';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const [index,flag] of [undefined,'false','true'].entries())test('multiplayer maintenance flag '+String(flag),async()=>{
 const port=18974+index,env={...process.env,PORT:String(port),ACCOUNT_VERIFY_URL:'http://127.0.0.1:1/unavailable'};
 delete env.AETHERFALL_MULTIPLAYER_ENABLED;
 if(flag!==undefined)env.AETHERFALL_MULTIPLAYER_ENABLED=flag;
 const child=spawn(process.execPath,['apps/server/render-shim.mjs'],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let log='';child.stdout.on('data',v=>log+=v);child.stderr.on('data',v=>log+=v);
 try{
  let health;
  for(let i=0;i<40;i++){try{health=await(await fetch('http://127.0.0.1:'+port,{signal:AbortSignal.timeout(500)})).json();break;}catch{await new Promise(r=>setTimeout(r,80));}}
  assert.equal(health?.release,'2.68.17',log);
  assert.equal(health.multiplayerAvailable,flag==='true');
  assert.equal(health.status,flag==='true'?'ready':'maintenance');
  assert.equal(health.activeRooms,0);
  if(flag!=='true')assert.match(health.maintenanceMessage,/temporarily closed/);
  const result=await new Promise((resolve,reject)=>{
   const ws=new WebSocket('ws://127.0.0.1:'+port);
   const timer=setTimeout(()=>{ws.terminate();reject(Error('Upgrade timed out'));},3000);
   ws.once('open',()=>{clearTimeout(timer);ws.close();resolve({status:101});});
   ws.once('unexpected-response',(_,res)=>{
    let body='';res.on('data',v=>body+=v);res.on('end',()=>{clearTimeout(timer);resolve({status:res.statusCode,body,headers:res.headers});});
   });
   ws.once('error',error=>{clearTimeout(timer);reject(error);});
  });
  if(flag==='true')assert.equal(result.status,101);
  else{
   assert.equal(result.status,503);assert.equal(result.headers['cache-control'],'no-store');
   assert.equal(JSON.parse(result.body).error,'MULTIPLAYER_MAINTENANCE');
   assert.equal(JSON.parse(result.body).multiplayerAvailable,false);
  }
  const after=await(await fetch('http://127.0.0.1:'+port)).json();assert.equal(after.activeRooms,0);
 }finally{child.kill();await new Promise(resolve=>child.once('exit',resolve));}
});

test('Deno maintenance rejects before any WebSocket or account verification',async context=>{
 let handler,upgrades=0;
 const previous=globalThis.Deno;
 context.mock.method(globalThis,'setInterval',()=>0);
 globalThis.Deno={env:{get:()=>undefined},serve(fn){handler=fn;},upgradeWebSocket(){upgrades++;throw Error('Unexpected upgrade');}};
 try{
  await import('../dist-server/main.js?maintenance-default-test');
  const health=await handler(new Request('https://arena.test/'));
  assert.equal(health.status,200);assert.equal((await health.json()).multiplayerAvailable,false);
  const closed=await handler(new Request('https://arena.test/',{headers:{upgrade:'websocket'}}));
  assert.equal(closed.status,503);assert.equal((await closed.json()).error,'MULTIPLAYER_MAINTENANCE');
  assert.equal(upgrades,0);
 }finally{if(previous===undefined)delete globalThis.Deno;else globalThis.Deno=previous;}
});
