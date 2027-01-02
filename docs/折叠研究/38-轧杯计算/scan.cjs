'use strict';
const M=require('../../../assets/48-rolled-cup/motion.js'),{arc,path,errors}=require('./checks.cjs');
const fs=require('fs');
const rows=['轧比,屈服倍数,动作时长倍数,顺序,末甲度,末乙度,总功,塑性耗散,对脊接触,壁沿接触,末动能,累计逐步绝对功差'];
let bad=0,done=0;
for(let k of [1.85,2.2,2.45,2.65,2.865,3.1,3.3,3.45])for(let yield_ratio of [.7,1.,1.35])for(let rate of [.5,1.,1.5])for(let task of ['first','together','second','pull']){
 const d=M.setup({task,k,yield_ratio,rate});
 try{
   const z=M.path(d);
   path(z);
   const r=z.steps.at(-1);
   const contact=z.steps.reduce((n,a)=>n+(a.impulse>0),0)*d.step;
   const wall=z.steps.reduce((n,a)=>n+(a.wall>0),0)*d.step;
   rows.push([k,yield_ratio,rate,task,r.e[0]/M.rad,r.e[1]/M.rad,z.work,z.loss,contact,wall,r.T,z.error].join(','));
   done++;
 }catch(e){if(bad<20)console.log('超出',k,yield_ratio,rate,task,e.message);bad++}
}
if(bad)throw Error('存在不合格的组合');
fs.writeFileSync('手法扫描.csv','\uFEFF'+rows.join('\n')+'\n');
console.log('成功',done,'失效',bad,errors);
