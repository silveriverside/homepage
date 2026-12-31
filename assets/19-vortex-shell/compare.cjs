'use strict';
// 先粗筛，再在正式网格与步长上比较。重算不修改网页或既有 CSV。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {content,mould,caseName,run}=require('./solve.cjs');
const {c,tracks,corrected}=content();
const {max,min,abs}=Math;
const scan=process.argv.includes('--screen'),rewrite=process.argv.includes('--write');
const cache=process.argv.find(a=>a.startsWith('--cache='))?.slice(8);
const dirs=[0,1,2,6,5,3,8,7,4];
const cases=[];
if(scan){
 for(let i=0;i<=4;i++)for(const [k,[over,softXY]] of [[1,1],[1,.89],[1.1,.95],[1.12,1.12]].entries()){
   const p={...tracks[2].params,ratio:i/4,first:12,last:9,tol:1e-6,limit:222,over,softXY};
   cases.push(['粗筛 '+(4*i+k+1),p,'scv'+i+k]);
 }
}else{
 for(const [i,t] of tracks.entries())cases.push([caseName(i),t.params,'iron'+dirs[i]]);
 for(const i of [0,2]){
   const p={...tracks[i].params,...(i===0?{first:48,last:96,tol:5e-8,limit:930}:{first:72,last:56,order:10,limit:650,tol:8e-8})};
   cases.push([caseName(i)+' · 加密',p,'precision'+i]);
 }
}
const head='条件,校正模占比,高度倍率,面内行程倍率,压弯步数,卸载步数,半截面积分点,每步目标残差,最大迭代上限基数,最大残差,全程最大伸缩(%),全程最大超限面积(%),最大单步折角差(度),最大单步节点分量变化相对边长(%),最大折角差所在步,该步模具刚度,压到底的原纹起伏(%),松手后原纹起伏(%),松手后最大伸缩(%),松手后超限面积(%),松手后形状余弦,松手后额外起伏,松手后发生面内塑性的面积(%),塑性耗散,峰值外功绝对值,最大能量差占峰值外功(%),节点最大穿插对数';
const lines=[head];
for(const [label,p,id] of cases){
 const data=cache?JSON.parse(fs.readFileSync(path.join(cache,id+'.json'),'utf8')):run(c,mould(c,corrected,p.ratio),p);
 for(const [k,v] of Object.entries(p))assert.equal(data.params[k]??({over:1,softXY:1})[k],v,id+' '+k);
 const m=data.frames,v=m[p.first],z=m.at(-1),worst=k=>max(...m.map(a=>abs(a[k]))),jump=m.find(f=>f.change===worst('change'));
 const vals=[p.ratio,p.over??1,p.softXY??1,p.first,p.last,p.order,p.tol,p.limit,worst('resid'),worst('peak')*100,worst('large')*100,
   jump.change,worst('du')*100,jump.id,jump.st,v.relief*100,z.relief*100,z.peak*100,z.large*100,z.corr,z.extra,z.yieldArea*100,z.loss,worst('work'),100*worst('balance')/worst('work'),worst('hits')];
 assert.ok(vals.every(Number.isFinite));
 lines.push([label,...vals.map(x=>+x.toPrecision(10))].join(','));
 console.log(label,+z.relief.toFixed(6),'最大相对能量差',+vals.at(-2).toPrecision(5)+'%');
}
const csv=path.join(__dirname,(scan?'模具粗筛':'步长与能量')+'.csv'),out='\ufeff'+lines.join('\n')+'\n';
if(rewrite)fs.writeFileSync(csv,out);
else{
 const table=fs.readFileSync(csv,'utf8').trim().split(/\r?\n/);
 assert.equal(table.length,lines.length);
 for(let i=1;i<lines.length;i++){
   const old=table[i].split(','),row=lines[i].split(',');
   assert.equal(row[0],old[0]);
   for(let k=1;k<row.length;k++){
     assert.ok(abs(+row[k]-old[k])<1e-6*max(1,abs(+old[k])),'与归档有差异 '+old[0]+' '+head.split(',')[k]);
   }
 }
}
