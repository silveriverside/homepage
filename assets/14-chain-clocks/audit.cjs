'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{join}=require('node:path');
const page=fs.readFileSync(join(__dirname,'index.html'),'utf8');
const src=page.split('<script>')[1].split('// 离线统计表')[0];
const {N,DIR,turnsToPoints,encode,landscape,spectrum,DIAMETER,MOVES,rotate,sweep2,randomSource,proposal,
 rules,temperatures,starts,presets,equilibrium,metropolis,chooseMove,sample,STEPS}=Function(src+';return {N,DIR,turnsToPoints,encode,landscape,spectrum,DIAMETER,MOVES,rotate,sweep2,randomSource,proposal,rules,temperatures,starts,presets,equilibrium,metropolis,chooseMove,sample,STEPS}')();
const {min,max,sqrt,abs}=Math;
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
// 限制支点的负对照可能断开图。此时根据实际可达子图单独求平衡和跳步分布。
function component(L,G,start,r){
 const seen=new Uint8Array(L.count),ids=[start];seen[start]=1;
 for(let i=0;i<ids.length;i++){
   for(let j=0;j<MOVES;j++){
     if(!r.w[Math.floor(j/6)])continue;
     const v=G.adj[ids[i]*MOVES+j];if(v<0||seen[v])continue;
     ids.push(v);seen[v]=1;
   }
 }
 return ids;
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
function stationary(S,Q,T,P,C){
 const e=equilibrium(S,T);
 let z=0,top=0,zJump=0,topJump=0,has=0;
 for(const j of C){
   const score=S.scores[j],w=e.weights[score],a=P.rate[Q.orbit[j]];
   z+=w;zJump+=w*a;
   if(score===S.top){top+=w;topJump+=w*a;has++}
 }
 return {full:e.prob[S.top],reachable:C.length,count:has,equilibrium:top/z,jump:zJump?topJump/zJump:null,move:zJump/z};
}
function propagate(S,Q,P,start){
 const {n,ptr,to,prob}=P,initial=Q.orbit[start];
 let w=new Float64Array(n),v=w.slice(),a=w.slice(),b=w.slice();w[initial]=1;
 if(Q.score[initial]!==S.top)a[initial]=1;
 const goal=[];for(let i=0;i<n;i++)if(Q.score[i]===S.top)goal.push(i);
 const hit=[1-a[initial]],now=hit.slice();
 for(let t=1;t<=STEPS;t++){
   b.fill(0);v.fill(0);
   for(let i=0;i<n;i++){
     const x=w[i],y=a[i];if(!(x||y))continue;
     for(let j=ptr[i];j<ptr[i+1];j++){
       const k=to[j],p=prob[j];v[k]+=x*p;b[k]+=y*p;
     }
   }
   let h=0,current=0;
   for(const i of goal){h+=b[i];b[i]=0;current+=v[i]}
   hit.push(hit[t-1]+h);now.push(current);
   assert.ok(hit[t]>=current-1e-11&&hit[t]<1+1e-10);
   if(t%60===0){
     const sum=x=>x.reduce((a,b)=>a+b,0);
     assert.ok(abs(sum(v)-1)<1e-10&&abs(sum(b)+hit[t]-1)<1e-10);
   }
   [w,v]=[v,w];[a,b]=[b,a];
 }
 return {hit,now};
}
function empirical(S,G,T,init,r,n){
 let hits=0,current=0;
 for(let seed=1;seed<=n;seed++){
   const random=randomSource(seed);let id=init,arrived=S.scores[id]===S.top;
   for(let t=1;t<=STEPS;t++){
     const m=chooseMove(r,random()),u=random(),q=G.adj[id*MOVES+m];
     if(q>=0&&u<metropolis(S.scores[q]-S.scores[id],T))id=q;
     if(S.scores[id]===S.top)arrived=true;
   }
   if(arrived)hits++;if(S.scores[id]===S.top)current++;
 }
 return [hits/n,current/n];
}
// 不借用对称聚合的转移矩阵。在原图检验平衡流、跳转采样和前八步首达。
function rawCheck(S,G,T,r,C,start,info,out){
 const p=new Float64Array(S.scores.length),flow=p.slice(),direct=equilibrium(S,T);
 const A=new Float64Array(G.adj.length),stay=p.slice();
 const edgeProb=r.w.map(x=>x/r.sum/6);
 let z=0,zm=0,g=0,gm=0,err=0;
 for(const i of C){
   const weight=direct.weights[S.scores[i]];
   p[i]=weight;z+=weight;let move=0;
   for(let j=0;j<MOVES;j++){
     const b=i*MOVES+j,q=G.adj[b];if(q<0)continue;
     const a=edgeProb[Math.floor(j/6)]*metropolis(S.scores[q]-S.scores[i],T);
     A[b]=a;move+=a;flow[q]+=weight*a;flow[i]-=weight*a;
   }
   stay[i]=1-move;zm+=weight*move;
   if(S.scores[i]===S.top){g+=weight;gm+=weight*move}
 }
 for(const v of flow)err=max(err,abs(v)/z);
 assert.ok(err<1e-12&&abs(g/z-info.equilibrium)<1e-11&&abs(gm/zm-info.jump)<1e-11&&abs(zm/z-info.move)<1e-11);
 let a=p.fill(0),b=flow.fill(0);a[start]=1;let hits=0;
 for(let t=1;t<=8;t++){
   b.fill(0);
   for(const i of C){
     const w=a[i];if(!w)continue;
     b[i]+=w*stay[i];
     for(let j=i*MOVES;j<(i+1)*MOVES;j++)if(A[j])b[G.adj[j]]+=w*A[j];
   }
   for(const j of S.best){hits+=b[j];b[j]=0}
   assert.ok(abs(hits-out.hit[t])<1e-11);
   [a,b]=[b,a];
 }
 return err;
}
function compute(){
 const tab=['类型,温度,起点,规则,可达状态,可达最低能状态,全图平衡%,可达域平衡%,只看跳转%,平衡接受率%,60次首达%,240次首达%,240次在场%,平均后段珠数,期望总珠数约320时尝试数,对应首达%,首达模拟8192次%,在场模拟8192次%'];
 const L=landscape(),G=graph(L),data=[],result=[],rnd=randomSource(519);
 assert.equal(L.count,64661);assert.deepEqual(G.size,[64661]);
 for(let i=0;i<6000;i++){
   const state=Math.floor(rnd()*L.count),u=rnd(),m=chooseMove(rules[i%4],u);
   assert.equal(chooseMove(rules[0],u),Math.floor(MOVES*u));
   assert.equal(proposal(L,state,m),G.adj[MOVES*state+m]);
 }
 const all=Array.from({length:L.count},(_,i)=>i),small=starts.map(v=>component(L,G,v,rules[3]));
 const round=x=>x===null?'':(100*x).toFixed(6);
 const sampleN=8192;
 let maxError=0,flowError=0;
 for(let s=0;s<presets.length;s++){
   const S=spectrum(L,presets[s].seq),Q=quotient(L,S,G);
   assert.equal(Q.score.length,8453);
   assert.equal(sample(L,S,rules[0],.42,3384,16).path.length,241);
   if(s===0)assert.equal(sample(L,S,rules[0],.42,3384,16).first,61);
   for(const T of temperatures)for(let j=0;j<rules.length;j++){
     const r=rules[j],P=build(S,Q,T,r);
     for(let k=0;k<starts.length;k++){
       const init=starts[k],C=j===3?small[k]:all,out=propagate(S,Q,P,init),info=stationary(S,Q,T,P,C);
       if(s===0&&T===.42)flowError=max(flowError,rawCheck(S,G,T,r,C,init,info,out));
       if(j!==3)assert.ok(abs(info.full-info.equilibrium)<1e-11);
       if(!info.count)assert.ok(out.hit.every(x=>x===0));
       if(j===0&&T===.2&&s===0&&init===3384)assert.ok(abs(out.hit[240]-.0256479)<1e-7);
       const budget=Math.round(320/r.mean);
       assert.ok(budget<=STEPS);
       const sim=T===.42||s===0&&T===.2?empirical(S,G,T,init,r,sampleN):[];
       if(sim.length){
         const err=max(abs(sim[0]-out.hit[240]),abs(sim[1]-out.now[240]));
         maxError=max(err,maxError);assert.ok(err<.024);
       }
       const first=out.hit[240],now=out.now[240];
       const row=[presets[s].title,T,init?'方阵':'直链',r.name,info.reachable,info.count,
         ...[info.full,info.equilibrium,info.jump,info.move,out.hit[60],first,now].map(round),
         r.mean.toFixed(6),budget,round(out.hit[budget]),...sim.map(round)];
       if(!sim.length)row.push('','');
       tab.push(row.join(','));
       const pack=a=>a.map(x=>Math.round(x*1e8));
       data.push({s,T,j,k,...info,hit:pack(out.hit),now:pack(out.now)});
       if((T===.42||T===.2)&&s===0&&k===0)console.log(row.join(','));
     }
   }
 }
 console.log('共',data.length,'组，最大模拟差',round(maxError),'个百分点。原图平衡流最大残差',flowError);
 return {csv:tab.join('\n')+'\n',json:JSON.stringify(data)};
}
if(require.main===module){
 const r=compute(),dst=join(__dirname,'动作对照.csv');
 if(process.argv.includes('--write')){
   fs.writeFileSync(dst,r.csv);
   const out=join(__dirname,'../../shots/folding');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(join(out,'chain-clocks.json'),r.json);
 }else{
   assert.equal(fs.readFileSync(dst,'utf8').replaceAll('\r',''),r.csv);
   assert.ok(page.split('const series=')[1].split(';')[0]===r.json,'页面表格与复算不同');
 }
}
