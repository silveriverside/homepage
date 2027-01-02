'use strict';
// 按真实网页的解压、拼接、最小二乘平面及二波相位，复读每一帧与帧间。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.resolve(process.argv[2]||'viewer'),src=path.resolve(process.argv[3]||root);
const room=vm.createContext({});
for(const k of ['room','rim','travelling'])vm.runInContext(fs.readFileSync(path.join(src,k+'.js'),'utf8'),room);
const {OuterEdge,Travelling}=vm.runInContext('({OuterEdge,Travelling})',room);
const mo=require(path.join(root,'motion.js'));
async function load(key){
   require(path.join(root,key+'.js'));
   const d=await mo.decode(globalThis['pleat_'+key]);
   return {...d,key};
}
(async()=>{
 const head=await load('xb');
 const use=process.argv.slice(4);
 for(const key of use.length?use:'xa xb xc xd xe xf xg xh xi xj'.split(' ')){
    const chain=['xe','xf','xh'].includes(key);
    const raw=await load(key);
    const stream=chain?mo.join(head,raw):raw;
    const records=new Float64Array(6*(4*stream.t.length-3));
    const t=stream.t;
    const a=[],m={n:stream.meta.n,m:stream.meta.nr+1};
    for(let k=0;k<records.length/6;k++){
       const j=k>>2,v=(k%4)*.25;
       const tick=v?(1-v)*t[j]+v*t[j+1]:t[j];
       const z=stream.sample(tick);
       const X=z.X;
       for(let i=0;i<m.n;i++){
          const at=((i+1)*m.m-1)*3;
          a[(i+1)*m.m-1]=[X[at],X[at+1],X[at+2]];
       }
       const d=Travelling.read(OuterEdge.read({s:{a},m,view:x=>x}).h,stream,z);
       const row=[tick,d.amount,d.amp,d.memory,d.deviation,d.history];
       assert(row.every(Number.isFinite));
       records.set(row,6*k);
    }
    fs.writeFileSync(key+'-wave.bin',Buffer.from(records.buffer));
    console.log(key,t.length,records.length/6);
 }
})().catch(e=>{console.log(e);process.exitCode=1});
