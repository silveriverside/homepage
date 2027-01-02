'use strict';
const M=require('../../../assets/48-rolled-cup/motion.js'),fs=require('fs'),{at}=require('./bend.cjs'),{again,tools}=require('./yield.cjs');
function emit(key,z){
 const rows=z.steps.flatMap(r=>[r.t,...r.q,...r.mom,...r.e,...r.p,r.T,r.U,...r.W,...r.loss,r.drag,r.impulse,r.wall,r.impact,...r.tool]);
 fs.writeFileSync(key+'.raw',Buffer.from(Float64Array.from(rows).buffer));
}
for(let task of ['first','together','second','pull']){
 for(let m of [5000,10000,2500,1250])emit('d-'+task+'-'+m,M.path(M.setup({task,step:m/1e6})));
 if(task==='first'||task==='pull')for(let m of [5000,10000,2500,1250])emit('d-'+task+'-nowall-'+m,M.path(M.setup({task,step:m/1e6,wall:false})));
 if(task==='first'||task==='second')for(let n of [9,36])emit('d-'+task+'-n'+n,M.path(M.setup({task,n})));
 emit('d-'+task+'-nocontact',M.path(M.setup({task,contact:false})));
}
for(let [task,[a,b]] of Object.entries(tools)){
 for(let m of [5000,10000,2500,1250]){
   const key=task+'-'+m,step=m/1e6;
   const v=at(task,a,b,{step});
   emit('d-inverse-'+key,v.z);
   for(let [p,q] of [[0,0],[50,0],[140,0],[-140,0],[0,200]]){
     emit('again-'+key+'-'+p+'-'+q,again(v.s,step,p/1000,q/1000));
   }
 }
}
