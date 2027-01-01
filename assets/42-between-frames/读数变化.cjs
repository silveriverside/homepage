'use strict';
const {counts,duties,trial}=require('./快门.cjs');
const {designs}=require('./fold.cjs');
const {grid}=require('./出轨迹.cjs'),fs=require('node:fs');
let n=0,depth=0,tall=0;
const lines=['试件,读数,偏转度,单读数误差,首个正段峰值,时间0.1读数变化,最少全覆盖张数,最早可在末张前认出所需的总张数'];
const data=grid();
for(let i=0;i<4;i++)for(let u of [0,1,2]){
 if(i===2&&u===2)continue;
 for(let a of (u===1?[-30,-10,-2,0,2,10,30]:[0]))for(let err of [.25,.5,1,2,4]){
   let best=0,end=0,max=0,v=0;
   for(let f of duties)for(let m of counts){
     try{
       let z=trial(data,i,m,f,u,err,a);
       depth=Math.max(depth,z.diff.maxBox);
       tall=Math.max(tall,z.diff.nodes);
       if(f===2){
         if(z.caught.all&&!best)best=m;
         if(z.diff.prefix&&z.diff.prefix<m&&!end)end=m;
         const {raw,drop}=z.curves[0];
         max=raw[1]<=0?0:Math.max(...raw.slice(0,drop>1?drop:raw.length))/(u?1e8:1e11);
         v=z.curves[0].raw[1536]/(u?1e8:1e11)
       }
       n++
     }catch(e){console.log(i,u,a,err,m,f,e.message);throw e}
   }
   lines.push([designs[i].name,['幅度','投影','弦长'][u],a,(u?.25:.0005)*err,max,v,best,end].join(','))
 }
}
const table=lines.join('\n')+'\n';
if(process.argv.includes('--write'))fs.writeFileSync('读数变化.csv',table);
if(table!==fs.readFileSync('读数变化.csv','utf8').replace(/\r/g,''))throw Error('与前次计算不同');
console.log(n,depth,tall);
