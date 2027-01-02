const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'viewer');
const mo=require(path.join(root,'motion.js'));
// 未指定具体编号时只复核从平纸开始的十三条。交换实验另行显式传入两字母标识。
(async()=>{
 for(const key of process.argv.length>3?process.argv.slice(3):mo.names.filter(k=>k.length>2)){
    require(path.join(root,key+'.js'));
    const doc=globalThis['pleat_'+key],m=await mo.decode(doc);
    delete globalThis['pleat_'+key];
    const x=new Float32Array(3*m.n*m.t.length);
    const rows=new Float64Array(25*m.t.length);
    for(let j=0;j<m.t.length;j++){
       const q=m.sample(m.t[j]);
       assert(q.X.every(Number.isFinite));
       assert(q.r.every(Number.isFinite));
       x.set(q.X,3*m.n*j);rows.set(q.r,25*j);
    }
    fs.writeFileSync(key+'-locations.bin',Buffer.from(x.buffer));
    fs.writeFileSync(key+'-metrics.bin',Buffer.from(rows.buffer));
    console.log(key,x.length/3,'空间点',rows.length/25,'组读数');
 }
})().catch(e=>{console.log(e);process.exitCode=1});
