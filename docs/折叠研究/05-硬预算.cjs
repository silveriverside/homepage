// node docs/折叠研究/05-硬预算.cjs [--write]
// 沿用第 05 轮已记录的状态编号、枚举和转动规则。此文件不被任何素材加载。
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.join(__dirname,'../../assets/14-chain-clocks');
const page=fs.readFileSync(path.join(dir,'index.html'),'utf8'),code=fs.readFileSync(path.join(dir,'audit.cjs'),'utf8');
const {landscape,spectrum,presets,starts,temperatures,rules,graph,quotient,randomSource,chooseMove,metropolis,proposal}=Function('assert',
 page.split('<script>')[1].split('// 离线统计表')[0]+'\n'+code.slice(code.indexOf('function graph('),code.indexOf('function build('))+
 '\nreturn {landscape,spectrum,presets,starts,temperatures,rules,graph,quotient,randomSource,chooseMove,metropolis,proposal}')(assert);
const old=JSON.parse(page.split('const series=')[1].split(';')[0]);
const {abs,max,min,floor}=Math,B=320;
const csv=[['类型','温度','起点','规则','平均尝试后段长度','期望法尝试数','期望法首达%','硬预算80首达%','硬预算160首达%','硬预算320首达%','只抽可支付动作首达%','抽到超支即停止的平均尝试数','平均实际支出','独立路径数','模拟硬预算首达%']];
const plots=[];
const pathRows=[['类型','温度','起点','规则','上限','超支即停首达%','只抽可支付动作首达%']];
const L=landscape(),G=graph(L);
// 目标为已经访问过最低能构象。一步不动也付费，超支即停止且不再次抽取。
function solve(S,Q,r,T){
 const n=Q.score.length,goal=S.top,ring=Array.from({length:8},()=>new Float64Array(n));
 const weights=r.w.map(a=>a/(r.sum*6));
 const cost=Float64Array.from({length:7},(_,j)=>7-j);
 const t=Int32Array.from(Q.links,(k,j)=>k<0?floor(j/42):k);
 const p=Float64Array.from(t,(k,j)=>weights[floor(j%42/6)]*metropolis(Q.score[k]-Q.score[floor(j/42)],T));
 const self=new Float64Array(7*n);
 for(let i=0;i<n;i++)for(let l=0;l<7;l++){
   let stay=6*weights[l];
   for(let m=0;m<6;m++)stay-=p[42*i+l*6+m];
   assert(stay>=-1e-14);self[7*i+l]=max(stay,0);
 }
 const trials=new Float64Array(B+1),paid=new Float64Array(B+1);
 for(let b=1;b<=B;b++)for(let j=0;j<7;j++)if(cost[j]<=b){
   trials[b]+=6*weights[j]*(1+trials[b-cost[j]]);
   paid[b]+=6*weights[j]*(cost[j]+paid[b-cost[j]]);
 }
 function run(redraw){
   const curves=starts.map(()=>[]);
   for(let b=0;b<=B;b++){
     const row=ring[b%8];row.fill(0);
     let sum=0;
     for(let j=6;j>=0&&cost[j]<=b;j--){
       if(!weights[j])continue;
       sum+=6*weights[j];
       const last=ring[(b-cost[j])%8];
       for(let i=0,k=6*j;i<n;i++,k+=42){
         row[i]+=last[i]*self[7*i+j]
          +last[t[k]]*p[k]+last[t[k+1]]*p[k+1]+last[t[k+2]]*p[k+2]
          +last[t[k+3]]*p[k+3]+last[t[k+4]]*p[k+4]+last[t[k+5]]*p[k+5];
       }
     }
     for(let i=0;i<n;i++){
       if(Q.score[i]===goal)row[i]=1;
       else if(redraw&&sum>0&&b<7)row[i]/=sum;
     }
     for(let i=0;i<starts.length;i++){
       const c=curves[i],v=row[Q.orbit[starts[i]]];
       assert(v>=0&&v<=1+1e-10);
       if(!redraw&&b>0)assert(v+1e-12>=c[b-1]);
       c.push(v);
     }
   }
   return curves;
 }
 return {stop:run(false),fit:run(true),trials:trials[B],paid:paid[B]};
}
// 独立检验。用 64,661 个定向状态，从初始点向前推进每种已支出费用的概率。
// 预算小于等于 10，直接重建转动几何，保留发生拒绝和动作失效时的质量。
const checked=new Int32Array(42*L.count).fill(-2);
function forward(S,r,T,start,K,redraw){
 let hit=0,out=0;
 const flow=Array.from({length:K+1},()=>new Map());
 flow[0].set(start,1);
 for(let c=0;c<=K;c++){
   let total=0;
   for(let j=0;j<7;j++)if(7-j+c<=K)total+=r.w[j];
   for(const [i,value] of flow[c]){
     if(S.scores[i]===S.top){hit+=value;continue}
     if(!total){out+=value;continue}
     for(let m=0;m<42;m++){
       const j=floor(m/6),next=c+7-j;
       if(!r.w[j])continue;
       const v=value*r.w[j]/(redraw?total:r.sum)/6;
       if(next>K){if(!redraw)out+=v;continue}
       const key=i*42+m;
       if(checked[key]===-2)checked[key]=proposal(L,i,m);
       const k=checked[key],a=k<0?0:metropolis(S.scores[k]-S.scores[i],T);
       if(a)flow[next].set(k,(flow[next].get(k)||0)+a*v);
       if(a<1)flow[next].set(i,(flow[next].get(i)||0)+(1-a)*v);
     }
   }
 }
 assert(abs(hit+out-1)<2e-10);
 return hit;
}
function sample(S,r,T,init,N){
 let hits=0,trials=0,spent=0;
 for(let seed=1;seed<=N;seed++){
   const u=randomSource(seed);let i=init,arrived=S.scores[i]===S.top;
   for(let paid=0;;){
     const m=chooseMove(r,u()),c=7-floor(m/6);
     if(paid+c>B){spent+=paid;break}
     paid+=c;trials++;
     const k=G.adj[42*i+m],v=u();
     if(k>=0&&v<metropolis(S.scores[k]-S.scores[i],T))i=k;
     if(S.scores[i]===S.top)arrived=true;
   }
   if(arrived)hits++;
 }
 return {hit:hits/N,trials:trials/N,spent:spent/N};
}
const f=x=>(100*x).toFixed(7);
let worstRaw=0,worstSim=0,total=0,comparisons=0;
for(const [s,preset] of presets.entries()){
 const S=spectrum(L,preset.seq),Q=quotient(L,S,G);
 assert.equal(Q.score.length,8453);
 for(const T of temperatures)for(const [j,r] of rules.entries()){
   const run=solve(S,Q,r,T);
   for(const [k,start] of starts.entries()){
     const id=[preset.title,T,k?'直链':'方阵',r.name],a=run.stop[k],b=run.fit[k],steps=Math.round(B/r.mean);
     const expected=old.find(x=>x.s===s&&x.T===T&&x.j===j&&x.k===k).hit[steps]/1e8;
     for(const c of [6,10])for(const redraw of [false,true]){
       const v=forward(S,r,T,start,c,redraw);
       worstRaw=max(worstRaw,abs(v-(redraw?b:a)[c]));comparisons++;
     }
     const mean=old.find(x=>x.s===s&&x.T===T&&x.j===j&&x.k===k).hit;
     const series=[a.map(v=>Math.round(v*1e10)),b.map(v=>Math.round(v*1e10)),a.map((_,c)=>mean[Math.round(c/r.mean)]*100)];
     plots.push([s,k,T,j,...series]);
     for(let c=0;c<=B;c++){
       assert(a[c]<=b[c]+1e-12);
       if(c%4===0)pathRows.push([...id,c,f(a[c]),f(b[c])]);
     }
     const runs=T===.42||T===.2?8192:0;
     const trial=runs?sample(S,r,T,start,runs):null;
     if(trial){
       total+=runs;worstSim=max(worstSim,abs(a[B]-trial.hit));
       assert(abs(run.trials-trial.trials)<.8&&abs(run.paid-trial.spent)<.2);
     }
     const row=[...id,r.mean.toFixed(6),steps,f(expected),f(a[80]),f(a[160]),f(a[B]),f(b[B]),run.trials.toFixed(6),run.paid.toFixed(6),runs,trial?f(trial.hit):''];
     csv.push(row);
     if(T===.42&&s===0&&!k)console.log(row.join(','));
   }
 }
}
console.log({comparisons,worstRaw,total,worstSim});
assert(worstRaw<1e-10&&worstSim<.022);
for(const [name,rows] of [['05-硬预算',csv],['05-首达曲线',pathRows]]){
 const out=rows.map(r=>r.join(',')).join('\n')+'\n',dst=path.join(__dirname,name+'.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(dst,out);
 else assert.equal(fs.readFileSync(dst,'utf8').replaceAll('\r',''),out);
}

const src=path.join(__dirname,'05-预算图.html'),chart=fs.readFileSync(src,'utf8').replaceAll('\r','');
const baked=chart.replace(/const measurements=.*?;\n/,'const measurements='+JSON.stringify(plots)+';\n');
assert(baked.includes('const measurements=[['));
if(process.argv.includes('--write'))fs.writeFileSync(src,baked);
else assert(chart===baked,'预算图需要刷新');
let flips=0,example=null;
function rank(a){return [0,1,2].sort((i,j)=>a[j]-a[i]).join('')}
for(const [s,k,T,j] of plots)if(!j){
 const group=plots.filter(row=>row[0]===s&&row[1]===k&&row[2]===T&&row[3]<3);
 const val=(mode,c)=>group.map(row=>row[4+mode][c]);
 const r=rank(val(0,B));assert(r===rank(val(1,B))&&r===rank(val(2,B)));
 for(let c=1;c<=B;c++){
   const h=val(0,c),m=val(2,c);
   if(h.some((x,i)=>m.some((y,j)=>x-h[j]>2000&&y-m[i]>2000))){
     flips++;
     const gap=max(...h.map((x,i)=>max(...m.map((y,j)=>min(x-h[j],y-m[i])))));
     if(!example||gap>example.gap)example={s,k,T,c,h,m,gap};
   }
 }
}
console.log({flips,example});
