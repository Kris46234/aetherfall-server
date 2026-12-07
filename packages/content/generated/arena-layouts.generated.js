/* Canonical combat geometry. The content build copies this exact file into the
   authoritative server. Visual scenery never adds hidden combat obstacles. */
(function (root) {
 'use strict';
 const common = {x:32,z:22,groundY:-.55};
 const preparation=Object.freeze({seconds:20,nearX:40,farX:52,halfZ:7,connectorNearX:32,connectorHalfZ:4.8,leverX:48.4,leverZ:-4.8,leverRange:3.2});
 const side=team=>team==='enemy'||team==='enemies'?1:-1;
 const northSouth=arena=>arena?.preparation?.axis==='z';
 function floorPoint(arena,x,z){return northSouth(arena)?{x:-z||0,z:x}:{x,z};}
 function preparationYaw(team,arena){return northSouth(arena)?(side(team)>0?Math.PI:0):-side(team)*Math.PI/2;}
 function preparationSpawn(team,index=0,arena){return floorPoint(arena,side(team)*(46.8+(index>2?1.6:0)),[0,3,-3][Math.abs(Math.trunc(index))%3]);}
 function constrainPreparation(point,team,radius=.65,arena){
  const sign=side(team),r=Math.max(0,Math.min(1.5,Number(radius)||0));
  const along=northSouth(arena)?point.z:point.x,across=northSouth(arena)?-point.x:point.z;
  return Object.assign(point,floorPoint(arena,sign*Math.max(preparation.nearX+r,Math.min(preparation.farX-r,sign*(Number(along)||0))),
   Math.max(-preparation.halfZ+r,Math.min(preparation.halfZ-r,Number(across)||0))));
 }
 function leverPosition(team,arena){return floorPoint(arena,side(team)*preparation.leverX,preparation.leverZ);}
 function canPullLever(point,team,arena){const lever=leverPosition(team,arena);return !!point&&Math.hypot(point.x-lever.x,point.z-lever.z)<=preparation.leverRange;}
 // Preserve the original combat deck: the two antechambers are additional
 // playable space, joined through narrow entrances rather than a wider arena box.
 const regionCache=new WeakMap();
 function playableRegions(arena,radius=0){
  const x=Number(arena?.x)||32,z=Number(arena?.z)||22,r=Math.max(0,Number(radius)||0),p=arena?.preparation;
  const key=`${x}|${z}|${r}|${p?.nearX}|${p?.farX}|${p?.halfZ}|${p?.connectorHalfZ}`,cache=arena&&typeof arena==='object'?regionCache.get(arena):null;
  if(cache?.has(key))return cache.get(key);
  const regions=[{minX:-x+r,maxX:x-r,minZ:-z+r,maxZ:z-r}];
  if(p)for(const sign of [-1,1]){
   const rect=(near,far,half)=>({minX:sign<0?-far:near,maxX:sign<0?-near:far,minZ:-half+r,maxZ:half-r});
   const rot=northSouth(arena),length=rot?z:x;
   for(const box of [rect(length-r,p.nearX+r,p.connectorHalfZ),rect(p.nearX+r,p.farX-r,p.halfZ)])
    regions.push(rot?{minX:-box.maxZ,maxX:-box.minZ,minZ:box.minX,maxZ:box.maxX}:box);
  }
  regions.forEach(Object.freeze);Object.freeze(regions);
  if(arena&&typeof arena==='object'){const entries=cache||new Map();entries.set(key,regions);regionCache.set(arena,entries);}return regions;
 }
 function containsPoint(point,arena,radius=0){return !!point&&Number.isFinite(point.x)&&Number.isFinite(point.z)&&playableRegions(arena,radius).some(r=>point.x>=r.minX-1e-7&&point.x<=r.maxX+1e-7&&point.z>=r.minZ-1e-7&&point.z<=r.maxZ+1e-7);}
 function segmentIntervals(from,to,arena,radius){
  const dx=to.x-from.x,dz=to.z-from.z,out=[];
  for(const r of playableRegions(arena,radius)){
   let lo=0,hi=1;
   for(const [origin,delta,min,max] of [[from.x,dx,r.minX,r.maxX],[from.z,dz,r.minZ,r.maxZ]]){
    if(Math.abs(delta)<1e-9){if(origin<min-1e-7||origin>max+1e-7){hi=-1;break;}}
    else{const a=(min-origin)/delta,b=(max-origin)/delta;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
   }
   if(lo<=hi+1e-7)out.push([lo,hi]);
  }
  return out.sort((a,b)=>a[0]-b[0]);
 }
 function segmentInside(from,to,arena,radius=0){
  // Almost every combat query is wholly within the unchanged rectangular deck.
  // Keep that hot path allocation-free instead of building interval lists.
  if(playableRegions(arena,radius).some(r=>from.x>=r.minX-1e-7&&from.x<=r.maxX+1e-7&&from.z>=r.minZ-1e-7&&from.z<=r.maxZ+1e-7&&to.x>=r.minX-1e-7&&to.x<=r.maxX+1e-7&&to.z>=r.minZ-1e-7&&to.z<=r.maxZ+1e-7))return true;
  if(!containsPoint(from,arena,radius)||!containsPoint(to,arena,radius))return false;
  let end=0;for(const [lo,hi] of segmentIntervals(from,to,arena,radius)){if(lo>end+1e-7)return false;end=Math.max(end,hi);if(end>=1-1e-7)return true;}return false;
 }
 function constrainPoint(point,arena,radius=0,from=null){
  const desired={x:Number(point.x)||0,z:Number(point.z)||0};let best=null,score=Infinity;
  for(const r of playableRegions(arena,radius)){
   const next={x:Math.max(r.minX,Math.min(r.maxX,desired.x)),z:Math.max(r.minZ,Math.min(r.maxZ,desired.z))},d=(next.x-desired.x)**2+(next.z-desired.z)**2;
   if(d<score){score=d;best=next;}
  }
  if(from&&containsPoint(from,arena,radius)&&!segmentInside(from,best,arena,radius)){
   // Clip dashes at the first wall; never project through a solid shoulder into
   // a second valid region on the far side. Normal movement can slide along it.
   let end=0;for(const [lo,hi] of segmentIntervals(from,best,arena,radius)){if(lo>end+1e-7)break;end=Math.max(end,hi);}
   const t=Math.max(0,end-1e-6);best={x:from.x+(best.x-from.x)*t,z:from.z+(best.z-from.z)*t};
  }
  point.x=best.x;point.z=best.z;return point;
 }
 // Intersect a finite ray with the flat sides of an ice block. Direction
 // needn't be normalised: for movement, t is a fraction of the attempted step.
 function boxEntry(x,z,dx,dz,p,clearance,maxT){
  const hx=p.halfX+clearance,hz=p.halfZ+clearance,ox=x-p.x,oz=z-p.z;
  let lo=0,hi=maxT;
  if(Math.abs(dx)<1e-10){if(Math.abs(ox)>=hx)return Infinity;}
  else{const a=(-hx-ox)/dx,b=(hx-ox)/dx;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  if(Math.abs(dz)<1e-10){if(Math.abs(oz)>=hz)return Infinity;}
  else{const a=(-hz-oz)/dz,b=(hz-oz)/dz;lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));}
  return hi>lo+1e-8?lo:Infinity;
 }
 function boxBlocks(a,b,p,r=0){return boxEntry(a.x,a.z,b.x-a.x,b.z-a.z,p,r,1)!==Infinity;}
 function constrainBox(pos,p,r,from){
  const hx=p.halfX+r,hz=p.halfZ+r;
  if(from&&(Math.abs(from.x-p.x)>=hx||Math.abs(from.z-p.z)>=hz)){
   const dx=pos.x-from.x,dz=pos.z-from.z,t=boxEntry(from.x,from.z,dx,dz,p,r,1);
   if(t!==Infinity){
    // Keep the tangential displacement so ordinary walking slides along a face.
    const x=from.x+t*dx,z=from.z+t*dz;
    if(Math.abs(Math.abs(x-p.x)-hx)<1e-7)pos.x=x;
    if(Math.abs(Math.abs(z-p.z)-hz)<1e-7)pos.z=z;
    return;
   }
  }
  const dx=pos.x-p.x,dz=pos.z-p.z,px=hx-Math.abs(dx),pz=hz-Math.abs(dz);
  if(px>0&&pz>0){if(px<=pz)pos.x=p.x+(dx<0?-hx:hx);else pos.z=p.z+(dz<0?-hz:hz);}
 }
 const routes=new WeakMap();
 function boxWaypoint(from,to,arena,r){
  const obstacles=arena.pillars,clear=(a,b)=>segmentInside(a,b,arena,r)&&!obstacles.some(p=>boxBlocks(a,b,p,r));
  if(clear(from,to))return null;
  let byRadius=routes.get(arena);if(!byRadius)routes.set(arena,byRadius=new Map());
  let graph=byRadius.get(r);
  if(!graph){
   const nodes=[],links=[];
   for(const sign of [-1,1])for(const depth of [arena.z-1.6,(arena.z+arena.preparation.nearX)/2,arena.preparation.nearX+1.6])nodes.push(floorPoint(arena,sign*depth,0));
   for(const p of obstacles)for(const sx of [-1,1])for(const sz of [-1,1])nodes.push({x:p.x+sx*(p.halfX+r+.35),z:p.z+sz*(p.halfZ+r+.35)});
   for(let i=0;i<nodes.length;i++){
    links[i]=[];for(let j=0;j<i;j++)if(clear(nodes[i],nodes[j])){
     const d=Math.hypot(nodes[i].x-nodes[j].x,nodes[i].z-nodes[j].z);links[i].push([j,d]);links[j].push([i,d]);
    }
   }
   graph={nodes,links};byRadius.set(r,graph);
  }
  const {nodes,links}=graph,cost=nodes.map(p=>clear(from,p)?Math.hypot(from.x-p.x,from.z-p.z):Infinity);
  const first=nodes.map((_,i)=>i),visited=new Uint8Array(nodes.length);
  let best=Infinity,via=-1;
  for(let pass=0;pass<nodes.length;pass++){
   let i=-1;for(let j=0;j<nodes.length;j++)if(!visited[j]&&(i<0||cost[j]<cost[i]))i=j;
   if(i<0||cost[i]>=best)break;
   visited[i]=1;const p=nodes[i],total=cost[i]+Math.hypot(to.x-p.x,to.z-p.z);
   if(total<best&&clear(p,to)){best=total;via=first[i];}
   for(const [j,d] of links[i])if(!visited[j]&&cost[i]+d<cost[j]){cost[j]=cost[i]+d;first[j]=first[i];}
  }
  return via<0?null:nodes[via];
 }
 function navigationWaypoint(from,to,arena,radius=.8){
  if(northSouth(arena)&&arena.pillars?.length&&arena.pillars.every(p=>p.shape==='box'))return boxWaypoint(from,to,arena,radius);
  if(!arena?.preparation||segmentInside(from,to,arena,radius))return null;
  const p=arena.preparation,nodes=[from,to];
  const length=northSouth(arena)?arena.z:arena.x;
  for(const sign of [-1,1])for(const x of [length-1.6,(length+p.nearX)/2,p.nearX+1.6])nodes.push(floorPoint(arena,sign*x,0));
  const costs=nodes.map(()=>Infinity),previous=nodes.map(()=>-1),visited=new Set();costs[0]=0;
  for(let n=0;n<nodes.length;n++){
   let current=-1;for(let i=0;i<nodes.length;i++)if(!visited.has(i)&&(current<0||costs[i]<costs[current]))current=i;
   if(current<0||!Number.isFinite(costs[current])||current===1)break;visited.add(current);
   for(let i=1;i<nodes.length;i++)if(!visited.has(i)&&segmentInside(nodes[current],nodes[i],arena,radius)){
    const candidate=costs[current]+Math.hypot(nodes[i].x-nodes[current].x,nodes[i].z-nodes[current].z);
    if(candidate<costs[i]){costs[i]=candidate;previous[i]=current;}
   }
  }
  if(previous[1]<0)return null;let next=1;while(previous[next]>0)next=previous[next];return {...nodes[next]};
 }
 function boundaryWalls(arena){
  const rotated=northSouth(arena),x=rotated?arena.z:arena.x,z=rotated?arena.x:arena.z,p=arena.preparation;
  const wall=(ax,az,bx,bz,kind)=>rotated?{ax:-az,az:ax,bx:-bz,bz:bx,kind}:{ax,az,bx,bz,kind};
  if(!p)return [wall(-x,-z,x,-z,'deck'),wall(x,-z,x,z,'deck'),wall(x,z,-x,z,'deck'),wall(-x,z,-x,-z,'deck')];
  const out=[wall(-x,-z,x,-z,'deck'),wall(-x,z,x,z,'deck')];
  for(const sign of [-1,1]){
   for(const zs of [-1,1]){
    out.push(wall(sign*x,zs*p.connectorHalfZ,sign*x,zs*z,'deck'));
    out.push(wall(sign*x,zs*p.connectorHalfZ,sign*p.nearX,zs*p.connectorHalfZ,'connector'));
    out.push(wall(sign*p.nearX,zs*p.connectorHalfZ,sign*p.nearX,zs*p.halfZ,'room'));
    out.push(wall(sign*p.nearX,zs*p.halfZ,sign*p.farX,zs*p.halfZ,'room'));
   }
   out.push(wall(sign*p.farX,-p.halfZ,sign*p.farX,p.halfZ,'room'));
  }return out;
 }
 const spawns = {
  duel:[{x:-20,z:0},{x:20,z:0}],
  team:[{x:-16,z:4},{x:-17,z:-4},{x:-12,z:0},{x:16,z:-4},{x:17,z:4},{x:12,z:0}],
  healer:[{x:-17,z:-4},{x:-15,z:4},{x:17,z:4},{x:16,z:-4}]
 };
 const definitions = {
  runestone:{name:'Twilight Runestone Court',pillars:[[-17,-10.2,1.76],[17,-10.2,1.76],[-17,10.2,1.76],[17,10.2,1.76]]},
  serpent:{name:'Serpent Gate Ruins',pillars:[[-18,-10.7,1.72],[18,-10.7,1.72],[-18,10.7,1.72],[18,10.7,1.72]]},
  'jade-summit':{
   name:'Jade Summit Sanctuary',
   description:'A mountaintop temple with two broad central sanctuaries, an open crossing, and long outer flanks.',
   // Broad, isolated cover instead of four corner pillars. Both team spawn
   // sides have identical distances, entrances and cover opportunities.
   pillars:[[0,-8,3.05],[0,8,3.05]]
  },
  'rimeglass-sound':{
   name:'Rimeglass Sound',
   description:'Opposing winch houses face across a frozen sound. Two western ice blocks offer short crossings; a long eastern glacier shelters the flank.',
   pillars:[[-9,-15,3.3,3.3],[-9,15,3.3,3.3],[9,0,3.2,8]]
  },
  training:{name:'Sanctum Training Grounds',pillars:[]}
 };
 for (const definition of Object.values(definitions)) {
  definition.pillars.forEach(Object.freeze);Object.freeze(definition.pillars);Object.freeze(definition);
 }
 Object.freeze(definitions);
 const pool=Object.freeze(['runestone','serpent','jade-summit','rimeglass-sound']);
 function resolve(theme,random=Math.random) {
  if(theme==='random')return pool[Math.min(pool.length-1,Math.max(0,Math.floor(random()*pool.length)))];
  return definitions[theme]?theme:'runestone';
 }
 function create(theme) {
  theme=resolve(theme);const definition=definitions[theme];
  const arctic=theme==='rimeglass-sound';
  const arena={...common,...(arctic?{x:common.z,z:common.x}:{}),theme,name:definition.name,description:definition.description||'',
   preparation:theme==='training'?null:arctic?{...preparation,axis:'z'}:preparation,
   pillars:definition.pillars.map(([x,z,radius,halfZ],i)=>({id:`${theme}-cover-${i+1}`,x,z,radius,r:radius,...(halfZ?{shape:'box',halfX:radius,halfZ}:{})}))};
  arena.spawns=Object.fromEntries(Object.entries(spawns).map(([mode,positions])=>[mode,positions.map(p=>floorPoint(arena,p.x,p.z))]));
  arena.boundaryWalls=boundaryWalls(arena);return arena;
 }
 function forRoom(code) {
  // Stable per room: reconnecting never changes the battlefield beneath players.
  const hash=Array.from(String(code)).reduce((sum,char)=>sum+char.charCodeAt(0),0);
  return create(pool[hash%pool.length]);
 }
 root.AETHER_ARENAS=Object.freeze({version:4,pool,definitions,resolve,create,forRoom,preparation,preparationSpawn,preparationYaw,leverPosition,constrainPreparation,canPullLever,floorPoint,boxEntry,boxBlocks,constrainBox,playableRegions,containsPoint,segmentInside,constrainPoint,navigationWaypoint,boundaryWalls});
})(globalThis);
