'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const asset=path.resolve(process.argv[2]||path.join(__dirname,'../../../assets/46-folded-annulus'));
global.window=global;
const motion=require(path.join(asset,'motion.js'));
(async()=>{
 for(const key of motion.names){
    require(path.join(asset,key+'.js'));
    const d=await motion.get(key);
    const bytes=Buffer.from(d.a.buffer);
    fs.writeFileSync(key+'.i32',bytes);
    let max=0;
    for(let j=0;j<d.rows.length;j++){
       const p=d.sample(d.rows[j][0]/d.rate);
       const off=3*j*d.n;
       for(let u=0;u<p.X.length;u++)max=Math.max(max,Math.abs(p.X[u]-d.a[off+u]/d.scale));
       assert(Math.abs(p.r[0]-d.rows[j][0])<1e-8);
    }
    assert(max<1e-7);
    console.log(key,d.n,d.rows.length,max);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
