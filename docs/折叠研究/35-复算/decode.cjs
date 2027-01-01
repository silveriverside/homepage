'use strict';
const fs=require('node:fs'),vm=require('node:vm');
global.window=global;
for(const k of ['shape','patchA','patchB','vesselA','vesselB','lightA','lightB','archive'])vm.runInThisContext(fs.readFileSync(k+'.js','utf8'));
(async()=>{
 let n=0;
 for(const r of 'AB'){
    const list=await lipArchive.info(r);
    for(const k of Object.keys(list)){
       const p=await lipArchive.patch(r,k);
       fs.writeFileSync('view-'+k+'.i4',p.positions);
       n+=p.positions.length/3;
    }
    for(const k of [lipArchive.baseline(r),'sheet-26-'+r+'-2','fixed-26-'+r+'-2']){
       const q=await lipArchive.vessel(r,k);
       const fd=fs.openSync('model-'+k+'.f4','w');
       for(let i=0;i<=144;i++){const x=lipArchive.sample(q,i/2);fs.writeSync(fd,x);n+=x.length/3}
       fs.closeSync(fd);
    }
 }
 console.log(n);
})().catch(e=>{console.error(e);process.exitCode=1})
