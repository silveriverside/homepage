'use strict';
const assert=require('node:assert/strict');
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const src=readFileSync(join(__dirname,'index.html'),'utf8').split('<script>')[1].split('// 显示层')[0];
const {N,MOVES,DIAMETER,presets,landscape,turnsToPoints,encode,DIR,dist2,sweep2,rotate,proposal,spectrum,metropolis,equilibrium,walkChain,randomSource}=Function(src+
 ';return {N,MOVES,DIAMETER,presets,landscape,turnsToPoints,encode,DIR,dist2,sweep2,rotate,proposal,spectrum,metropolis,equilibrium,walkChain,randomSource}')();
const {min,max,abs,sqrt}=Math;
// 离线审计用独立图表，所有有向移动都必须在反方向找到同一条弧。
function graph(L,diameter=DIAMETER){
 const adj=new Int32Array(L.count*MOVES).fill(-1);
 const rotated=DIR.map(d=>Array.from({length:6},(_,m)=>{
   const p=[[0,0,0],[0,0,0],d];
   const q=rotate(p,m,1)[2];
   return DIR.findIndex(a=>a.every((x,k)=>x===q[k]));
 }));
 let ok=0,swept=0,blocked=0,idle=0,minDistance=9;
 for(let i=0;i<L.count;i++){
   const code=L.codes[i],p=turnsToPoints(code);
   const dirs=[];
   for(let k=0,c=code;k<N-2;k++,c=Math.floor(c/6))dirs.push(c%6);
   for(let m=0;m<MOVES;m++){
     const j=m%6,k0=Math.floor(m/6);
     let other=0;
     for(let k=N-3;k>=0;k--)other=6*other+(k<k0?dirs[k]:rotated[dirs[k]][j]);
     if(other===code){idle++;continue}
     const next=L.ids[other];
     if(next<0){blocked++;continue}
     const d=sweep2(p,m);
     if(d<diameter**2-1e-10){swept++;continue}
     minDistance=min(minDistance,d);ok++;
     adj[i*MOVES+m]=next;
   }
 }
 const size=[],seen=new Uint8Array(L.count);
 for(let i=0;i<L.count;i++)if(!seen[i]){
   const q=[i];seen[i]=1;
   for(let z=0;z<q.length;z++){
     const a=q[z];
     for(let j=a*MOVES;j<(a+1)*MOVES;j++){
       const b=adj[j];if(b<0)continue;
       if(adj[b*MOVES+((j%MOVES)^1)]!==a)throw Error('反向弧缺失');
       if(!seen[b]){seen[b]=1;q.push(b)}
     }
   }
   size.push(q.length);
 }
 return {adj,ok,idle,swept,blocked,size,minDistance:sqrt(minDistance)};
}
function traps(L,S,G){
 const {adj}=G,vis=new Uint8Array(L.count),frozen=[];
 for(let i=0;i<L.count;i++)if(!vis[i]){
   const s=S.scores[i],q=[i];vis[i]=1;
   let exit=false;
   for(let u=0;u<q.length;u++){
     for(let k=q[u]*MOVES;k<(q[u]+1)*MOVES;k++){
       const j=adj[k];if(j<0)continue;
       if(S.scores[j]>s)exit=true;
       if(S.scores[j]===s&&!vis[j]){vis[j]=1;q.push(j)}
     }
   }
   if(!exit&&s<S.top)frozen.push({score:s,n:q.length,example:i,ids:q});
 }
 return frozen;
}

// 固定 x 方向后绕 x 的四次旋转和四次镜像。必须按各轨道的真实大小保留权重。
function quotient(L,S,G){
 const orbit=new Int32Array(L.count).fill(-1);
 const reps=[],size=[],scores=[];
 for(let id=0;id<L.count;id++)if(orbit[id]<0){
   const p=turnsToPoints(L.codes[id]),j=reps.length;
   reps.push(id);size.push(0);scores.push(S.scores[id]);
   for(const a of [-1,1])for(const b of [-1,1])for(const swap of [0,1]){
     const q=p.map(([x,y,z])=>[x,a*(swap?z:y),b*(swap?y:z)]);
     const other=L.ids[encode(q)];assert.ok(other>=0&&S.scores[other]===scores[j]);
     if(orbit[other]<0){size[j]++;orbit[other]=j}else assert.equal(orbit[other],j);
   }
 }
 function dest(i){
   const a=[];
   for(let j=0;j<MOVES;j++){
     const to=G.adj[i*MOVES+j];if(to>=0&&orbit[to]!==orbit[i])a.push(orbit[to]);
   }
   return a.sort((x,y)=>x-y);
 }
 const rows=reps.map(dest);
 // 检查每个成员到任一目标类的提案数一致，不只假定对称性。
 for(let i=0;i<L.count;i++){
   const a=dest(i),b=rows[orbit[i]];assert.equal(a.length,b.length);
   for(let k=0;k<a.length;k++)assert.equal(a[k],b[k]);
 }
 const offs=[0],to=[],multi=[];
 for(const a of rows){
   let prev=-1;
   for(const q of a){
     if(q!==prev){to.push(q);multi.push(0);prev=q}
     multi[multi.length-1]++;
   }
   offs.push(to.length);
 }
 return {orbit,size,score:Uint8Array.from(scores),offs:Int32Array.from(offs),to:Int32Array.from(to),multi:Uint8Array.from(multi)};
}
// 按转移矩阵逐步向前传播。第一次到达最低能量就吸收，不把平衡概率当作首达率。
function reach(Q,S,T,init,horizons){
 const {orbit,score,offs,to,multi,size}=Q,n=score.length;
 const stay=new Float64Array(n).fill(1),tr=new Float64Array(to.length);
 const eq=equilibrium(S,T),rev=new Float64Array(n);
 for(let i=0;i<n;i++){
   const p=size[i]*eq.weights[score[i]]/eq.Z;
   for(let j=offs[i];j<offs[i+1];j++){
     const k=to[j],v=multi[j]*metropolis(score[k]-score[i],T)/MOVES;
     rev[k]+=v*p;rev[i]-=v*p;
     if(score[i]===S.top)continue;
     tr[j]=v;stay[i]-=v;
   }
   assert.ok(stay[i]>-1e-10);
 }
 assert.ok(rev.every(a=>abs(a)<1e-11));
 let w=new Float64Array(n),next=new Float64Array(n),hits=[];
 w[orbit[init]]=1;
 for(let b=1;b<=horizons.at(-1);b++){
   next.fill(0);
   for(let i=0;i<n;i++){
     const p=w[i];if(!p)continue;
     next[i]+=p*stay[i];
     for(let j=offs[i];j<offs[i+1];j++)next[to[j]]+=p*tr[j];
   }
   [w,next]=[next,w];
   if(horizons.includes(b)){
     assert.ok(abs(w.reduce((s,v)=>s+v,0)-1)<1e-10);
     hits.push(w.reduce((s,v,i)=>s+(score[i]===S.top?v:0),0));
   }
 }
 return hits;
}
function empirical(S,G,T,init,steps,count){
 let hits=0;
 for(let seed=1;seed<=count;seed++){
   const random=randomSource(seed);let id=init;
   for(let j=1;j<=steps;j++){
     const dest=G.adj[id*MOVES+Math.floor(random()*MOVES)],u=random();
     if(dest>=0&&u<metropolis(S.scores[dest]-S.scores[id],T))id=dest;
     if(S.scores[id]===S.top){hits++;break}
   }
 }
 return hits/count;
}
function analyze(){
 const L=landscape(),S=spectrum(L,presets[0].seq);
 assert.deepEqual(Array.from(L.partial),[1,1,5,25,121,589,2821,13565,64661]);
 assert.deepEqual(S.g,[42941,17276,3984,428,32]);
 const G=graph(L),Q=quotient(L,S,G),H=traps(L,S,G);
 const info={有向转动:G.ok,原地:G.idle,端点冲突:G.blocked,途中冲突:G.swept,最小球心距:G.minDistance,连通分量:G.size,对称类:Q.score.length,非最低能陷阱:H.length,受限状态:H.reduce((n,r)=>n+r.n,0)};
 console.log(info);
 assert.deepEqual(G.size,[L.count]);assert.equal(Q.score.length,8453);
 assert.equal(G.idle+G.ok+G.blocked+G.swept,L.count*MOVES);
 assert.equal(H.find(r=>r.ids.includes(3384)).n,68);
 for(const p of presets){
   const s=spectrum(L,p.seq),t=traps(L,s,G);
   const classes=new Set(s.best.map(i=>Q.orbit[i]));
   console.log(p.title,s.g,classes.size,t.length);
 }
 const rng=randomSource(351);
 let count=0,maxError=0;
 for(let i=0;i<7000;i++){
   const id=Math.floor(rng()*L.count),m=Math.floor(rng()*MOVES),q=G.adj[id*MOVES+m];
   assert.equal(proposal(L,id,m),q);
   if(q<0)continue;
   const p=turnsToPoints(L.codes[id]);assert.deepEqual(rotate(p,m,1),turnsToPoints(L.codes[q]));
   for(let j=0;j<=16;j++){
     const r=rotate(p,m,j/16);count++;
     for(let a=0;a<N;a++){
       if(a)maxError=max(maxError,abs(sqrt(dist2(r[a],r[a-1]))-1));
       for(let b=0;b<a-1;b++)assert.ok(dist2(r[a],r[b])>DIAMETER*DIAMETER-1e-10);
     }
   }
 }
 console.log({插值状态:count,键长最大差:maxError});assert.ok(maxError<1e-12);
 if(process.argv.includes('--diameter')){
   for(const d of [0,DIAMETER,1]){
     const trial=d===DIAMETER?G:graph(L,d),basins=traps(L,S,trial);
     console.log({阈值:d,可转动:trial.ok,途中相交:trial.swept,封闭等能组数:basins.length,受限状态:basins.reduce((s,t)=>s+t.n,0),方阵所在组:basins.find(t=>t.ids.includes(3384)).n});
   }
 }
 const result=[];
 for(const T of [0,.1,.15,.2,.25,.3,.35,.4,.42,.45,.5,.55,.6,.65,.7,.8,1,1.25,1.5,2]){
   const a=reach(Q,S,T,3384,[60,240,600]),b=reach(Q,S,T,0,[60,240,600]);
   const emp=empirical(S,G,T,3384,240,8192),p=equilibrium(S,T).prob[S.top];
   assert.ok(abs(a[1]-emp)<.028);
   result.push([T,p,...a,...b,emp].map(v=>Number(v.toFixed(7))));
 }
 const csv=['温度,平衡最低能率,陷阱60步首达,陷阱240步首达,陷阱600步首达,直链60步首达,直链240步首达,直链600步首达,陷阱240步模拟8192次',...result.map(x=>x.join(','))].join('\n')+'\n';
 const path=join(__dirname,'首达率.csv');
 if(process.argv.includes('--save'))writeFileSync(path,csv);
 else assert.equal(readFileSync(path,'utf8').replace(/\r/g,''),csv);
 const ui=JSON.parse(readFileSync(join(__dirname,'index.html'),'utf8').split('const scanData=')[1].split(';')[0]);
 assert.deepEqual(ui,result,'页面中的对照数据与复算不同');
 console.log(csv);
}
analyze();
