'use strict';
const {content,run,keys,conditions,decode,match,heights,amplitude,metric,sheet}=require('./solve.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {min,max,abs,sqrt}=Math;
const {c,tracks}=content(),{mesh,phi,evaluate,die}=sheet(c),reference=heights(mesh,c.y);
const cwd=__dirname;
const argv=process.argv.slice(2),write=argv.includes('--write'),cache=argv.find(v=>v.startsWith('--cache='))?.slice(8);
const one=Number(argv.find(v=>v.startsWith('--case='))?.slice(7)||0)-1;
if(one>=0&&write)throw Error('生成总表需要全部条件');
const m=Array.from({length:8},(_,j)=>j);
const summary=['条件,算法,速度阻尼,余下模具刚度,步长,观察到τ,时间步数,首次原纹投影过零τ,5809号首次折角过零τ,原纹起伏最小值(%),动能峰值占比(%),动能最高τ,过零时的额外起伏(%),末步动能(%),末步势能(%),末步阻尼耗散(%),末步能量差(%),最大绝对能量差(%),求解误差做功最大绝对值(%),最大速度方程残差,末步原纹投影(%),最小有向折角(度),末步有向折角(度),最大主伸长偏差(%),连续检查区间,未判定,相对基准步长的最大均方根位置差占边长(%),缓存过零误差τ,缓存角度过零误差τ'];
const data=['条件,τ,原纹起伏(%),额外起伏(%),形状余弦,动能(%),势能(%),面内储能(%),弯曲储能(%),模具势能(%),阻尼耗散(%),能量差(%),离散功偏差(%),解方程误差做功(%),5809号角度(度),最大速度,超限面积(%),最大主伸长偏差(%),迭代次数'];
const row=(a,prec=10)=>a.map(x=>typeof x==='number'?+x.toPrecision(prec):x).join(',');
function first(a,k){
 const j=a.findIndex(x=>x[k]<0);if(j<=0)return null;
 const l=a[j-1],r=a[j];
 return l.tau+(r.tau-l.tau)*l[k]/(l[k]-r[k]);
}
function frameValues(X,dt){
 const g=c.base.slice();
 die(1,0);
 return X.map((x,i)=>{
   evaluate(x,g,true);
   return {tau:i*dt,edge:phi[5808]*180/Math.PI,...amplitude(mesh,heights(mesh,x),reference)};
 });
}
function delta(x,y){
 let r=0;
 for(let j=0;j<x.length;j++)r+=mesh.mass[j/3|0]*(x[j]-y[j])**2;
 return sqrt(r)/mesh.total;
}
for(const i of m){
 if(one>=0&&i!==one)continue;
 const track=tracks[i],cfg=track.cond;
 const baseX=decode(c.initial,track.frames.map(data=>({data})));
 const replay=frameValues(baseX,track.dt*track.stride);
 for(const [idx,scale] of [2,1,.5].entries()){
   const p={...cfg,dt:cfg.dt*scale},tag=i<5?['rc','rel','rf'][idx]+i:['hc','hm','hf'][idx]+[30,80,160][i-5];
   const o=cache?JSON.parse(fs.readFileSync(path.join(cache,tag+'.json'),'utf8')):run(c,p);
   for(const k of ['c','hold','be','duration','dt','sub'])assert.equal(o.cond[k],p[k]);
   assert.equal(o.ccd.unresolved,0);
   if(idx===1)match(c,track,o);
   const X=decode(c.initial,o.cache),Z=o.records,lo=k=>min(...Z.map(x=>x[k])),big=k=>max(...Z.map(x=>abs(x[k]))),r=Z.at(-1);
   if(idx===1)for(const x of Z)data.push(row([cfg.label,x.tau,x.relief*100,x.extra*100,x.corr,x.K*100,x.U*100,x.Uf*100,x.Ub*100,x.Ut*100,x.damping*100,x.gap*100,x.defect*100,x.residual*100,x.edge,x.speed,x.large*100,x.peak*100,x.iter]));
   const zero=first(Z,'relief'),spot=zero!=null?Z.findIndex(x=>x.relief<0):-1;
   const atZero=spot<1?'':Z[spot-1].extra*100+100*(Z[spot].extra-Z[spot-1].extra)*(zero-Z[spot-1].tau)/p.dt;
   const cv=k=>first(Z,k)==null||first(replay,k)==null?'':first(replay,k)-first(Z,k);
   const err=max(...X.map((f,j)=>delta(f,baseX[j])));
   const line=[cfg.label,p.be?'向后欧拉':'平均加速度',p.c,p.hold,o.dt,r.tau,r.i,zero??'',first(Z,'edge')??'',lo('relief')*100,big('K')*100,Z.find(x=>x.K===big('K')).tau,atZero,r.K*100,r.U*100,r.damping*100,r.gap*100,big('gap')*100,big('residual')*100,big('stepError'),r.relief*100,lo('edge'),r.edge,big('peak')*100,o.ccd.intervals,o.ccd.unresolved,err*100,cv('relief'),cv('edge')];
   summary.push(row(line));
   console.log(cfg.label,o.dt,'过零',zero,'折角过零',line[8],'末步折角',r.edge,'间隔误差',line.at(-1));
 }
}
for(const [label,lines]of [['步长复核',summary],['撤力轨迹',data]]){
 const file=path.join(cwd,label+'.csv');
 if(write)fs.writeFileSync(file,'\ufeff'+lines.join('\n')+'\n');
 else{
   const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
   const all=old.slice(1).filter(x=>one<0||x.split(',')[0]===tracks[one].label);
   assert.equal(lines.length-1,all.length);
   for(let i=1;i<lines.length;i++){
     const a=lines[i].split(','),b=all[i-1].split(',');
     assert.equal(a.length,b.length);
     for(let j=0;j<a.length;j++)if(a[j]!==b[j]){
       assert(a[j]&&b[j]&&abs(+a[j]-b[j])<1e-5*max(1,abs(+b[j])),label+' '+i+' 行 '+j+' 列与归档不同');
     }
   }
 }
}
