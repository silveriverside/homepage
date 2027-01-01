'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const readings=JSON.parse(html.split('const readings=')[1].split(';')[0]);
const {frames,applyRef,tally,extremes,fit,rms,dist,rotate,matrix,center,enter,heavyLayer}=Function(html.split('// 几何核对开始')[1].split('// 几何核对结束')[0]+';return {frames,applyRef,tally,extremes,fit,rms,dist,rotate,matrix,center,enter,heavyLayer}')();
const {refs,tracks}=frames(readings);
applyRef(tracks,refs[0]);
const assert=require('node:assert/strict'),layer=heavyLayer(readings);
const sample=layer.read(tracks[0][0]),links=layer.links(sample);
const table=new Set(links.map(([a,b])=>93*a+b));
const rows=['轨迹,帧数,原子数,首帧固定短连接数,固定连接最短(nm),固定连接最长(nm),其余配对最短(nm),跨越0.185的记录数,对齐点偏差(nm)'];
for(const path of tracks){
 let lo=10,hi=0,gap=10,change=0,error=0;
 for(const f of path){
   const x=layer.read(f);
   for(const [k,j] of layer.alpha.entries())for(let l=0;l<3;l++)error=Math.max(error,Math.abs(x[j*3+l]-f.x[k*3+l]));
   for(let i=0;i<93;i++)for(let j=i+1;j<93;j++){
     const d=dist(x,i,j),flag=table.has(93*i+j);
     if(flag){lo=Math.min(lo,d);hi=Math.max(hi,d)}
     else gap=Math.min(gap,d);
     if(flag!==(d<.185))change++;
   }
 }
 console.log(path[0].k+1,links.length,lo,hi,gap,change,error);
 rows.push([path[0].k+1,path.length,93,links.length,lo.toFixed(9),hi.toFixed(9),gap.toFixed(9),change,error].join(','));
 assert.ok(error<1e-10&&lo>.085&&hi<.2&&links.length===98);
}
const file=path.join(__dirname,'原子显示复核.csv'),s=rows.join('\n')+'\n';
if(process.argv.includes('--write'))fs.writeFileSync(file,s);
else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r','').trim(),s.trim());
