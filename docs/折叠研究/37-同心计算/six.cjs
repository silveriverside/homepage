'use strict';
// 读取网页实际坐标，按第六道的四个顶点计算局部角，交给脚本逐时比较。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'viewer');
const src=path.resolve(process.argv[3]||root);
const shape=vm.createContext({});
for(const key of ['room','circumference']){
  if(key==='circumference')vm.runInContext(fs.readFileSync(path.join(root,'creases.js'),'utf8'),shape);
  vm.runInContext(fs.readFileSync(path.join(src,key+'.js'),'utf8'),shape);
}
const mo=require(path.join(root,'motion.js'));
const {angles,read}=vm.runInContext('({angles:CircleMemory.angles,read:Circumference.read})',shape);
(async()=>{
 for(const key of Object.keys(angles)){
   require(path.join(root,key+'.js'));
   const m=await mo.decode(globalThis['pleat_'+key]);
   const tracks=new Float64Array(72*m.t.length);
   for(let i=0;i<m.t.length;i++){
      const z=m.sample(m.t[i]);
      const v=read(z,key,32);
      assert(v.q.every(Number.isFinite)&&Math.abs(v.memory-z.r[12])<6e-7);
      assert(Math.abs(v.mean-z.r[6])<.02);
      tracks.set(v.q,72*i);
   }
   fs.writeFileSync(key+'-six.bin',Buffer.from(tracks.buffer));
   console.log(key,m.t.length);
 }
})().catch(e=>{console.error(e);process.exitCode=1});
