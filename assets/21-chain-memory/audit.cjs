'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),{join}=require('node:path');
const read=f=>fs.readFileSync(join(__dirname,f),'utf8').replaceAll('\r','');
const page=read('index.html');
const script=page.split('<script>')[1].split('const vs=')[0];
const {N,DIR,seq,landscape,spectrum,sampleTable,eligible,dist2,turnsToPoints,rotate,sweep2,DIAMETER,encode,MOVES,metropolis,equilibrium,system,frameOf,assign,validate,parts,weigh,seed,windows,methods,dataset,splits,shuffle,T}=Function(script+'\nreturn {N,DIR,seq,landscape,spectrum,sampleTable,eligible,dist2,turnsToPoints,rotate,sweep2,DIAMETER,encode,MOVES,metropolis,equilibrium,system,frameOf,assign,validate,parts,weigh,seed,windows,methods,dataset,splits,shuffle,T};')();
const {min,max,sqrt,abs,exp}=Math;
const close=(a,b,e=3e-11)=>assert.ok(abs(a-b)<e,a+' ≠ '+b);
const write=process.argv.includes('--write');
function csv(name,rows){
 const content=rows.map(row=>row.map(s=>typeof s==='number'&&!Number.isInteger(s)?s.toFixed(11):s).join(',')).join('\n')+'\n';
 if(write)fs.writeFileSync(join(__dirname,name+'.csv'),content);
 else assert.ok(read(name+'.csv')===content,'复算不符 '+name);
 console.log(name,rows.length-1);
}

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

 // 必须按支点分开检查每类状态的提案目标（包括落到同一对称类的非平凡转动）。
 const links=new Int32Array(reps.length*MOVES),temp=new Int32Array(6);
 for(let i=0;i<L.count;i++){
   const k=orbit[i];
   for(let j=0;j<N-2;j++){
     const offset=i*MOVES+6*j,dest=k*MOVES+6*j;
     for(let q=0;q<6;q++)temp[q]=G.adj[offset+q]<0?-1:orbit[G.adj[offset+q]];
     temp.sort();
     for(let q=0;q<6;q++){
       if(i===reps[k])links[dest+q]=temp[q];
       else if(links[dest+q]!==temp[q])throw Error('同类的转移数不同');
     }
   }
 }
 return {orbit,size,score:Uint8Array.from(scores),reps,links};
}
function build(S,Q,T,r){
 const {links,reps,score,size}=Q,n=score.length,raw=new Float64Array(n),to=[],prob=[],ptr=[0];
 const eq=equilibrium(S,T),balance=new Float64Array(n),rate=new Float64Array(n);
 for(let i=0;i<n;i++){
   const m=size[i]*eq.weights[score[i]]/eq.Z;
   let stay=1;
   for(let j=0;j<MOVES;j++){
     const k=links[i*MOVES+j];if(k<0)continue;
     const w=r.w[Math.floor(j/6)];if(!w)continue;
     const a=w/(r.sum*6)*metropolis(score[k]-score[i],T);
     rate[i]+=a; // 与原构象不同，即使两个状态落在同一个对称类，也算一次实际跳转。
     if(k===i)continue;
     stay-=a;raw[k]+=a;
     balance[i]-=a*m;balance[k]+=a*m;
   }
   assert.ok(stay> -1e-12);
   to.push(i);prob.push(max(0,stay));
   for(let j=0;j<MOVES;j++){
     const k=links[i*MOVES+j];if(k<0||!raw[k])continue;
     to.push(k);prob.push(raw[k]);raw[k]=0;
   }
   ptr.push(to.length);
 }
 assert.ok(balance.every(v=>abs(v)<1e-11));
 return {n,to:Int32Array.from(to),prob:Float64Array.from(prob),ptr:Int32Array.from(ptr),rate};
}

const rate={sum:7,w:[1,1,1,1,1,1,1]};
const L=landscape(),S=spectrum(L,seq),G=graph(L),Q=quotient(L,S,G),P=build(S,Q,T,rate);
assert.equal(L.count,64661);assert.equal(Q.reps.length,8453);
const {n,to,prob,ptr}=P,limit=S.top+1;
const probRows=Array.from(Q.reps,(rep,i)=>{
 const row=new Float64Array(limit);
 for(let v=ptr[i];v<ptr[i+1];v++)row[Q.score[to[v]]]+=prob[v];
 assert(abs(row.reduce((a,b)=>a+b,0)-1)<1e-12);
 return row;
});

function exact(){
 const targets=Uint8Array.from(Q.score,v=>v===S.top?1:0),columns=[];
 let vals=Float64Array.from(targets);
 for(let t=1;t<=240;t++){
   const next=vals.slice();
   for(let i=0;i<n;i++){
     if(targets[i])continue;
     let value=0;
     for(let j=ptr[i];j<ptr[i+1];j++)value+=prob[j]*vals[to[j]];
     if(value+1e-13<vals[i]||value>1+1e-12)throw Error('首达非单调 '+i);
     next[i]=value;
   }
   if(t<=12||t===48||t===120||t===240)columns.push(next);
   vals=next;
 }
 return Array.from(Q.reps,(rep,id)=>{
   const code=L.codes[rep],score=Q.score[id],mask=L.masks[rep],p=turnsToPoints(code);
   const counts=Array(S.top+1).fill(0);
   for(let k=0;k<MOVES;k++){
     const other=Q.links[id*MOVES+k];
     const sc=other<0?score:Q.score[other];counts[sc]++;
   }
   const y=columns.map(a=>a[id]);
   assert.equal(counts.reduce((a,b)=>a+b),42);
   return [code,Q.size[id],score,mask,...counts,...y];
 });
}
const table=exact();


assert.deepEqual(table,dataset);
const observations=sampleTable(table),sys=system(observations),{all,pool,assignments}=observations;
assert.equal(pool.length,8449);assert.equal(pool.reduce((sum,q)=>sum+q.size,0),64629);
assert.deepEqual(assignments.map(a=>a.map.size),[92,92]);
assert.equal(sys.ids.filter(q=>q>=0).length,L.count);
const incoming=all.map(()=>new Float64Array(5));
for(const r of all){
 const idx=r.id,w=weigh(r,false);
 for(let j=ptr[idx];j<ptr[idx+1];j++)incoming[to[j]][r.c]+=prob[j]*w;
}
let turns=0,historyTests=0,minD=9;
for(const r of all){
 const w=weigh(r,false);
 for(let k=0;k<=4;k++)close(incoming[r.id][k]/w,r.prev[k],1e-10);
 assert.equal(sys.row(r.code),r);
 const adj=sys.edges(r.code),p=turnsToPoints(r.code);
 close(adj.reduce((s,x)=>s+x.prob,0),1);
 for(const a of adj)if(a.active){
   const k=G.adj[Q.reps[r.id]*MOVES+a.m];
   assert(k>=0);assert.equal(L.codes[k],a.next);
   close(a.prob,metropolis(S.scores[k]-r.c,T)/MOVES);
 }
 if(r.c===4)continue;
 for(let c=0;c<5;c++)if(r.prev[c]>0){
   const back=sys.before(r.code,c,47);
   assert.equal(sys.row(back.code).c,c);assert.equal(back.next,r.code);
   if(back.active)assert.equal(encode(rotate(turnsToPoints(back.code),back.m,1)),r.code);
   historyTests++;
 }
 // 逐类算两类结果，检查实转路径、条件概率与轨迹收支。
 const A=sys.trajectory(r.code,r.c,7,1),B=sys.trajectory(r.code,r.c,7,2);
 assert.deepEqual(A.states.slice(0,2),B.states.slice(0,2));
 close(A.prob/A.weight,r.y[2]);close(B.prob/B.weight,1-r.y[2]);
 assert(A.first>0&&A.first<=12&&B.first===null);
 for(const path of [A,B]){
   const hits=path.states.slice(2).findIndex(z=>sys.row(z).c===4);
   assert.equal(path.first,hits<0?null:hits+1);
   for(const [i,m]of path.moves.entries())if(m.active){
     const pos=path.all[i],d=sweep2(pos,m.m);assert(d>DIAMETER**2-1e-10);minD=min(minD,d);
     assert.equal(encode(rotate(pos,m.m,1)),m.next);turns++;
     const half=frameOf(path,i-.5).points;
     for(let j=1;j<N;j++)close(dist2(half[j-1],half[j]),1);
   }
 }
}
console.log('全图',L.count,Q.reps.length,'历史条件',historyTests,'两路转动',turns,'最小珠距',sqrt(minD));
// 整张图的精确递推还要与按当前朝向逐种动作算的结果相同。
for(let i=0;i<pool.length;i+=13){
 const r=pool[i],e=sys.edges(r.code);
 for(let j=1;j<=12;j++){
   const f=e.reduce((s,a)=>s+a.prob*sys.future(sys.row(a.next),j-1),0);
   close(f,r.f[j-1]);
 }
}

// 额外检验每一份如何分配。先按六珠签名聚合权重与一、二阶统计，再算留出误差。
function grouped(pool,side,uniform){
 const sigs=[...new Set(pool.map(r=>r.sigs[side]))].sort();
 const positions=new Map(sigs.map((x,j)=>[x,j]));
 const hist=sigs.map(()=>new Map()),cells=[],ids=new Map(),h=windows.length;
 const row=()=>new Float64Array(h*2+2);
 let total=0;
 function combine(u,v){for(let l=0;l<u.length;l++)u[l]+=v[l]}
 for(const r of pool){
   const wi=weigh(r,uniform),bin=hist[positions.get(r.sigs[side])];
   total+=wi;
   for(let j=0;j<methods.length;j++)parts(r,j,(k,a)=>{
     const key=65536*j+k;
     if(!ids.has(key)){ids.set(key,cells.length);cells.push({j,k,c:r.c,all:row()})}
     const id=ids.get(key),w=a*wi;
     if(!bin.has(id))bin.set(id,row());
     const v=bin.get(id);v[0]++;v[1]+=w;
     for(let l=0;l<h;l++){
       v[2+l]+=w*r.y[l];v[2+l+h]+=w*r.y[l]**2;
     }
   });
 }
 for(const bin of hist)for(const [id,v]of bin)combine(cells[id].all,v);
 return function evaluate(seed){
   const g=Array.from({length:5},()=>cells.map(()=>row())),order=hist.slice(),rand=shuffle(seed);
   for(let i=order.length-1;i>0;i--){
     const j=Math.floor(rand()*(i+1));[order[i],order[j]]=[order[j],order[i]];
   }
   for(let j=0;j<order.length;j++)for(const [id,v]of order[j])combine(g[j%5][id],v);
   const out=methods.map(()=>new Float64Array(h));
   const fall=methods.map(()=>0);
   for(const test of g)for(let k=0;k<cells.length;k++){
     const {all,c,j}=cells[k],v=test[k];if(!v[0])continue;
     const fallback=all[0]===v[0],id=fallback?ids.get(5*c):k;
     if(fallback)fall[j]+=v[1]/total;
     const x=cells[id].all,b=test[id];
     if(!(x[1]>b[1]))throw Error('训练集中缺少这一接触数');
     for(let l=0;l<h;l++){
       const y=(x[2+l]-b[2+l])/(x[1]-b[1]);
       out[j][l]+=v[2+h+l]-2*y*v[2+l]+y*y*v[1];
     }
   }
   return {fall,errs:out.map(v=>v.map(x=>Math.sqrt(Math.max(0,x/total))))};
 };
}
function statsY(values){
 const n=values.length,sorted=[...values].sort((a,b)=>a-b);
 const quantile=q=>{
   const z=(n-1)*q,a=Math.floor(z);
   return sorted[a]+(sorted[Math.min(n-1,a+1)]-sorted[a])*(z-a);
 };
 return {min:sorted[0],max:sorted[n-1],med:quantile(.5),q05:quantile(.05),q95:quantile(.95),mean:sorted.reduce((a,b)=>a+b,0)/n};
}
function stress(pool,side,uniform,n=256){
 const run=grouped(pool,side,uniform),check=validate(pool,side,uniform),a=run(seed);
 for(let j=0;j<methods.length;j++){
   if(abs(check.report[j].fallback-a.fall[j])>1e-10)throw Error('加权回退比例不一致');
   for(let l=0;l<windows.length;l++)if(abs(a.errs[j][l]-check.report[j].err[l])>1e-9)throw Error('留出算法差异');
 }
 const rounds=Array.from({length:n},(_,k)=>run(k+1));
 const win=(r,j,l)=>r.errs[j][l]<r.errs[0][l]&&r.errs[j][l]<r.errs[1][l];
 const stats=windows.map((_,l)=>methods.map((_,m)=>{
   const errors=rounds.map(r=>r.errs[m][l]),values=statsY(errors);
   const diff=statsY(rounds.map(r=>r.errs[m][l]-r.errs[1][l]));
   const wins=rounds.filter(r=>win(r,m,l)).length;
   const better=rounds.filter(r=>r.errs[m][l]<r.errs[1][l]).length;
   const beat=rounds.filter(r=>r.errs[m][l]<r.errs[0][l]).length;
   return {values,diff,wins,better,beat};
 }));
 return {rounds,stats};
}


function packed(result){
 const {stats,rounds}=result;
 const misses=windows.map((_,k)=>rounds.map((r,j)=>r.errs[2][k]<min(r.errs[0][k],r.errs[1][k])?0:j+1).filter(Boolean));
 return {stats,misses};
}


const h=['留出','加权','尝试次数','记录项'];
const summary=[[...h,'实际表项','回退权重','留出均方根百分点','平均绝对百分点','最大绝对百分点','全部校准均方根百分点','不可约概率方差','期望二次损失']];
const detail=[[...h,'份','留出权重','均方根百分点']];
const sensitivity=[[...h,'优于基线次数','优于上一步次数','同时优于两者次数','最小','5分位','中位','95分位','最大','平均','相对上一步差的中位']];
const runs=[['留出','加权','换组种子',...methods.map(m=>m+'的12步误差百分点'),'额外近邻同时胜出']];
const examples=[['起点编号','编码','类大小','前六珠留出份','后六珠留出份','计分','额外近邻','首尾平方距离','弯处','可增分提议','12步完整概率','只记当前','多记额外近邻','计分配对','全部近邻','上一步接触保持时','上一步保持权重']];
for(let side=0;side<2;side++)for(let u=0;u<2;u++){
 const labels=[side?'后六珠':'前六珠',u?'定向均匀':'平衡'];
 const z=validate(pool,side,u),change=stress(pool,side,u),{stats,rounds}=change;
 assert.deepEqual(packed(change),splits[side*2+u]);
 for(const num of [1,19,61,130,256]){
   const alt=validate(pool,side,u,assign(pool,side,num).ids),fast=rounds[num-1];
   for(const [m,v]of alt.report.entries()){
     close(v.fallback,fast.fall[m],1e-9);
     for(const [j,x]of v.err.entries())close(x,fast.errs[m][j],1e-9);
   }
 }
 for(const [id,run]of rounds.entries()){
   const e=run.errs.map(r=>r[2]*100);
   runs.push([...labels,id+1,...e,Number(e[2]<min(e[0],e[1]))]);
 }
 for(const [j,step] of windows.entries())for(const [m,name]of methods.entries()){
   const r=z.report[m],a=[...labels,step,name];
   assert(r.oracle[j]<=r.err[j]+1e-12);
   assert(m>5||r.cells<=20);
   summary.push([...a,r.cells,r.fallback,r.err[j]*100,r.mae[j]*100,r.peak[j]*100,r.oracle[j]*100,z.uncertainty[j],z.uncertainty[j]+r.err[j]**2]);
   const ss=stats[j][m],v=ss.values;
   sensitivity.push([...a,ss.beat,ss.better,ss.wins,...[v.min,v.q05,v.med,v.q95,v.max,v.mean,ss.diff.med].map(x=>100*x)]);
   for(let k=0;k<5;k++)detail.push([...a,k+1,z.weights[k]/z.total,r.dirs[k][j]*100]);
 }
 if(!side&&!u){
   for(const r of pool){
     const arr=[0,2,6,7,1].map(m=>z.predict(r,m,r.c).item.val[2]);
     examples.push([r.i+1,r.code,r.size,...r.fold.map(k=>k+1),r.c,r.near,r.end,r.bend,r.rise,r.y[2],...arr,r.prev[r.c]]);
   }
   assert.equal(stats[2][2].wins,241);
   close(z.report[2].err[2],.07303800962,1e-9);
   assert(z.report[2].err[2]<z.report[1].err[2]&&z.report[2].err[0]>z.report[1].err[0]);
   assert(z.report[6].err[2]<z.report[7].err[2]&&z.report[6].oracle[2]>z.report[7].oracle[2]);
 }
 console.log(labels,stats.map(a=>a[2].wins));
}
csv('预测复查',summary);csv('逐份留出',detail);csv('换组复核',sensitivity);csv('换组逐项',runs);csv('起点对照',examples);
