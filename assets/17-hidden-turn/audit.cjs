'use strict';
// node assets/17-hidden-turn/audit.cjs [--write]
const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const file=join(__dirname,'index.html'),page=fs.readFileSync(file,'utf8').replaceAll('\r','');
const core=page.split('// 转动与排斥开始')[1].split('// 转动与排斥结束')[0];
const {N,DIR,MOVES,DIAMETER,seq,T,STEPS,turnsToPoints,encode,landscape,spectrum,bitcount,equilibrium,
  rotate,sweep2,proposal,metropolis,pose,examine,examples,dist2,barrier}=Function(core+'\nreturn {N,DIR,MOVES,DIAMETER,seq,T,STEPS,turnsToPoints,encode,landscape,spectrum,bitcount,equilibrium,rotate,sweep2,proposal,metropolis,pose,examine,examples,dist2,barrier}')();
const {min,max,abs,sqrt}=Math;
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
const pct=v=>(v*100).toFixed(8);
const counters=['当前接触数,前次接触数,当前一步增加概率%,有前次条件时增加概率%,当前一步抵达四对%,有前次条件时抵达四对%,条件下权重%'];
const blocks=['所知信息,分组数,组内下一步接触分布不同的组数,其中包含的定向状态数,组内到四对的概率最大差_百分点'];
// 对给定的观测分组，计算平衡时的组内平均转移。每组能量相同，但对称类大小不相等。
function coarse(name,identify){
 const map=new Map(),ids=[],count=[],score=[],members=[];
 for(let i=0;i<n;i++){
   const key=identify(i);
   if(!map.has(key)){map.set(key,map.size);count.push(0);score.push(Q.score[i]);members.push([])}
   const id=map.get(key);ids.push(id);count[id]+=Q.size[i];members[id].push(i);
   assert.equal(score[id],Q.score[i]);
 }
 const C=Array.from(count,()=>new Float64Array(count.length));
 let affected=0,ambiguous=0,widest=0;
 for(let k=0;k<members.length;k++){
   let diff=false,lo=1,hi=0;
   const row=probRows[members[k][0]];
   for(const i of members[k]){
     const wi=Q.size[i]/count[k];
     for(let l=ptr[i];l<ptr[i+1];l++)C[k][ids[to[l]]]+=wi*prob[l];
     if(row.some((x,j)=>abs(x-probRows[i][j])>1e-11))diff=true;
     lo=min(lo,probRows[i][S.top]);hi=max(hi,probRows[i][S.top]);
   }
   if(diff){ambiguous++;affected+=count[k]}
   widest=max(widest,hi-lo);
   assert(abs(C[k].reduce((a,b)=>a+b,0)-1)<1e-11);
 }
 for(let k=0;k<C.length;k++)for(let j=0;j<C.length;j++){
   const p=i=>count[i]*Math.exp((score[i]-S.top)/T)/L.count;
   assert(abs(C[k][j]*p(k)-C[j][k]*p(j))<1e-12);
 }
 blocks.push([name,count.length,ambiguous,affected,pct(widest)].join(','));
 const fit={n:C.length,ptr:[0],to:[],prob:[]};
 for(const row of C){
   row.forEach((p,j)=>{if(p){fit.to.push(j);fit.prob.push(p)}});
   fit.ptr.push(fit.to.length);
 }
 return {C,fit,members,ids,count,score};
}
const coarseScore=coarse('仅接触数',i=>Q.score[i]);
const coarseHH=coarse('所有计分接触',i=>L.masks[Q.reps[i]]&S.mask);
const coarseMap=coarse('所有非相邻近邻',i=>L.masks[Q.reps[i]]);
// 平衡下固定当前接触数，反向到上次接触数的概率由详细平衡得到。
const memory=Array.from({length:limit},(_,c)=>{
 const ids=coarseScore.members[coarseScore.score.indexOf(c)],weight=S.g[c];
 const now=new Float64Array(limit),tuples=Array.from({length:limit},()=>new Float64Array(limit));
 for(const i of ids){
   const w=Q.size[i]/weight,row=probRows[i];
   for(let j=0;j<limit;j++){
     now[j]+=w*row[j];
     for(let k=0;k<limit;k++)tuples[j][k]+=w*row[j]*row[k];
   }
 }
 const up=row=>row.slice(c+1).reduce((a,b)=>a+b,0);
 const cond=tuples.map((v,j)=>{
   if(!now[j])return null;
   const a=v.map(x=>x/now[j]);
   assert(abs(a.reduce((a,b)=>a+b,0)-1)<1e-10);
   counters.push([c,j,pct(up(now)),pct(up(a)),pct(now[S.top]),pct(a[S.top]),pct(now[j])].join(','));
   return a;
 });
 return {now,cond};
});
function first(P,scores,ids){
 const {ptr,to,prob,n}=P;
 let f=Float64Array.from(scores,v=>Number(v===S.top)),g=f.slice();
 const curves=ids.map(i=>[f[i]]);
 for(let t=1;t<=STEPS;t++){
   for(let i=0;i<n;i++){
     if(scores[i]===S.top){g[i]=1;continue}
     let v=0;
     for(let a=ptr[i];a<ptr[i+1];a++)v+=prob[a]*f[to[a]];
     assert(v>=f[i]-1e-10&&v<1+1e-10);g[i]=v;
   }
   ids.forEach((i,k)=>curves[k].push(g[i]));
   [f,g]=[g,f];
 }
 return curves;
}
const selected=examples.flatMap(e=>e.code.map(c=>Q.orbit[L.ids[c]]));
const exact=first(P,Q.score,selected);
const predictors=[coarseScore,coarseHH,coarseMap].map(C=>first(C.fit,C.score,selected.map(i=>C.ids[i])));
const pack=row=>Array.from(row,x=>Math.round(x*1e9));
const table=[['初始接触数','构象','方向编码','尝试数','精确首达%','只记接触数%','记计分接触%','记全部非相邻近邻%']];
const set=examples.map((e,j)=>{
 const [a,b]=[2*j,2*j+1];
 assert.equal(L.masks[L.ids[e.code[0]]],L.masks[L.ids[e.code[1]]]);
 assert.equal(Q.score[selected[a]],e.score);assert.equal(Q.score[selected[b]],e.score);
 for(const pred of predictors)assert.deepEqual(pred[a],pred[b]);
 const c=e.score;
 for(const i of [a,b])for(let t=0;t<=STEPS;t++){
   table.push([c,i===a?'A':'B',e.code[i%2],t,pct(exact[i][t]),...predictors.map(v=>pct(v[i][t]))]);
 }
 return {code:e.code,hit:[pack(exact[a]),pack(exact[b]),...predictors.map(v=>pack(v[a]))],
   base:pack(memory[c].now),cond:memory[c].cond.map(r=>r?pack(r):null)};
});
// 在全部定向状态上从每个例子独立正向迭代，核对 8 次以内的首达概率。
// 另按两次转移相乘，检查平衡状态下的三点联合分布。
let rawDiff=0,firstErr=0,lost=0,counter=0,total=0;
const raw=new Float64Array(L.count*MOVES),stay=new Float64Array(L.count);
const incoming=new Float64Array(L.count*limit),outgoing=incoming.slice();
const eq=equilibrium(S,T);
for(let i=0;i<L.count;i++){
 let r=1,sc=S.scores[i],mass=eq.weights[sc]/eq.Z;
 for(let j=0;j<MOVES;j++){
   const v=i*MOVES+j,k=G.adj[v];if(k<0)continue;
   const p=metropolis(S.scores[k]-sc,T)/MOVES;
   raw[v]=p;r-=p;
   incoming[k*limit+sc]+=mass*p;outgoing[i*limit+S.scores[k]]+=p;
 }
 stay[i]=r;incoming[i*limit+sc]+=mass*r;outgoing[i*limit+sc]+=r;
 for(let c=0;c<limit;c++)rawDiff=max(rawDiff,abs(outgoing[i*limit+c]-probRows[Q.orbit[i]][c]));
}
const triple=new Float64Array(limit**3);
for(let i=0;i<L.count;i++)for(let a=0;a<limit;a++)for(let b=0;b<limit;b++){
 triple[S.scores[i]*limit**2+a*limit+b]+=incoming[i*limit+a]*outgoing[i*limit+b];
}
for(let c=0;c<limit;c++)for(let a=0;a<limit;a++){
 const row=triple.slice((c*limit+a)*limit,(c*limit+a+1)*limit);
 const p=row.reduce((s,v)=>s+v,0);
 if(!p){assert(!memory[c].cond[a]);continue}
 row.forEach((v,b)=>{rawDiff=max(rawDiff,abs(v/p-memory[c].cond[a][b]))});
}
const moveRows=[['起始接触数','构象','动作编号','支点','轴与方向','几何结果','可展示最大角度','接触增减数','接受概率','最早相碰珠子']];
for(let J=0;J<8;J++){
 const e=examples[floorDiv(J,2)],code=e.code[J%2],init=L.ids[code];
 const arr=examine(L,S,code);
 for(const m of arr.moves){
   const {hit,stop,valid}=m;
   assert.equal(valid?m.dest:-1,proposal(L,init,m.m));
   if(hit){
     counter++;
     const p=pose(m,1);
     firstErr=max(firstErr,abs(sqrt(dist2(p[hit[0]],p[hit[1]]))-DIAMETER));
     const q=rotate(m.p,m.m,stop+.000001);
     assert(sqrt(dist2(q[hit[0]],q[hit[1]]))<DIAMETER);
   }
   for(let j=0;j<=40;j++){
     const p=pose(m,j/40);
     for(let a=0;a<N;a++)for(let b=a+1;b<N;b++){
       const d=dist2(p[a],p[b]);assert(d>DIAMETER**2-1e-9);
       if(b===a+1)lost=max(lost,abs(d-1));
     }
     total++;
   }
   moveRows.push([e.score,J%2?'B':'A',m.m+1,2+floorDiv(m.m,6),['X+','X-','Y+','Y-','Z+','Z-'][m.m%6],m.kind,(stop*90).toFixed(8),m.change,m.accept.toFixed(12),hit?hit.map(i=>i+1).join('与'):'']);
 }
 let f=new Float64Array(L.count),g=f.slice();f[init]=1;let goal=0;
 for(let t=1;t<=8;t++){
   g.fill(0);
   for(let i=0;i<L.count;i++)if(f[i]){
     g[i]+=f[i]*stay[i];
     for(let j=i*MOVES;j<(i+1)*MOVES;j++)if(raw[j])g[G.adj[j]]+=f[i]*raw[j];
   }
   for(const i of S.best){goal+=g[i];g[i]=0}
   assert(abs(goal-exact[J][t])<1e-12);rawDiff=max(rawDiff,abs(goal-exact[J][t]));
   [f,g]=[g,f];
 }
}
function floorDiv(a,b){return Math.floor(a/b)}
assert(rawDiff<1e-10&&firstErr<1e-12&&lost<1e-12);
assert.equal(examples[0].code[1],examine(L,S,examples[0].code[0]).moves[32].code);
assert.deepEqual(examine(L,S,examples[0].code[1]).up,[20,26,32]);
assert.equal(examine(L,S,examples[0].code[0]).up.length,0);
console.log({rawDiff,firstErr,lost,counter,total},blocks);
console.log(counters.filter(v=>v.startsWith('3,')));
for(let j=0;j<set.length;j++)console.log(set[j].code,set[j].hit.map(a=>[a[1],a[12],a[240]].map(x=>x/1e7)));
// 反复细分观测状态。对于任意有限正温度，同一对颜色之间的接受概率相等且为正。
// 因而只需比较去往各个其他颜色的整数提议次数，本颜色概率由总和得到。
function refine(start,zero=false,verify=true){
 let colors=Int32Array.from(start),last=new Set(colors).size;
 const rows=[];
 for(let iteration=0;iteration<50;iteration++){
   const bags=new Map(),split=new Int32Array(n),size=[];
   let maxsize=0;
   for(let i=0;i<n;i++){
     const list=[];
     for(let j=i*MOVES;j<(i+1)*MOVES;j++){
       const k=Q.links[j];
       if(k>=0&&colors[k]!==colors[i]&&(!zero||Q.score[k]>=Q.score[i]))list.push(colors[k]);
     }
     const signature=colors[i]+'|'+list.sort((a,b)=>a-b).join(',');
     if(!bags.has(signature)){bags.set(signature,bags.size);size.push(0)}
     const g=bags.get(signature);
     split[i]=g;size[g]++;maxsize=max(maxsize,size[g]);
   }
   const witnesses=examples.map(e=>{
     const [i,j]=e.code.map(c=>Q.orbit[L.ids[c]]);
     return Number(split[i]!==split[j]);
   });
   rows.push([iteration+1,last,bags.size,size.filter(v=>v===1).length,maxsize,...witnesses]);
   if(bags.size===last){
     if(verify){
       const raw=Array.from({length:last},()=>null);
       for(let i=0;i<L.count;i++){
         const counts=new Map(),a=split[Q.orbit[i]];
         for(let m=0;m<MOVES;m++){
           const k=G.adj[MOVES*i+m];
           if(k<0||zero&&S.scores[k]<S.scores[i])continue;
           const d=split[Q.orbit[k]];
           if(d!==a)counts.set(d,(counts.get(d)||0)+1);
         }
         const s=[...counts.entries()].sort((u,v)=>u[0]-v[0]).map(([v,k])=>v+':'+k).join(',');
         if(raw[a]===null)raw[a]=s;else assert.equal(s,raw[a]);
       }
     }
     return {rows,colors:split};
   }
   last=bags.size;colors=split;
 }
 throw Error('分组未稳定');
}
const splits=[['初始观测','温度','细分轮次','轮前组数','轮后组数','仅含一个对称类的组数','一组内最多对称类数','三对例子已分开','两对例子已分开','一对例子已分开','零对例子已分开']];
for(const [name,C] of [['仅接触数',coarseScore],['所有计分接触',coarseHH],['所有非相邻近邻',coarseMap]])for(const zero of [false,true]){
 const out=refine(C.ids,zero);
 for(const row of out.rows)splits.push([name,zero?'零温':'正温',...row]);
 console.log(name,zero?'零温':'正温',out.rows.map(r=>r[2]),'最大',out.rows.at(-1)[4]);
}

const rounds=Array.from(new Set(splits.slice(1).map(r=>r[0])),name=>['正温','零温'].map(t=>{
 const subset=splits.slice(1).filter(a=>a[0]===name&&a[1]===t);
 return [subset[0][3],...subset.map(r=>r[4])];
}));
assert.equal(JSON.stringify(rounds),JSON.stringify(JSON.parse(page.split('const stages=')[1].split(';')[0])));
for(const [name,records] of [['分组细化',splits],['相同接触',table],['分组检验',blocks],['此前一步',counters],['转动提议',moveRows]]){
 const txt=records.map(r=>typeof r==='string'?r:r.join(',')).join('\n')+'\n',dst=join(__dirname,name+'.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(dst,txt);
 else assert.equal(txt,fs.readFileSync(dst,'utf8').replaceAll('\r',''));
}
const json=JSON.stringify(set),baked=page.replace(/const evidence=.*?;\n/,'const evidence='+json+';\n');
assert(baked.includes('const evidence=[{'));
if(process.argv.includes('--write'))fs.writeFileSync(file,baked);
else assert(baked===page,'内置曲线需要刷新');
