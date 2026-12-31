'use strict';
// 锁定素材 09 的终点作为比较对象。只用于重建；页面内嵌独立副本，不请求其他素材。
const {readFileSync,writeFileSync,mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {makeSheet,FRAMES,names}=require('./measure09.cjs');
const assert=require('node:assert/strict');
const cases=[16,5,10,8,9,12];
function take(i){
 const s=makeSheet(i),{sim}=s;
 sim.seek(FRAMES);
 const base=Float64Array.from(sim.base),y=Float64Array.from(sim.x),n=base.length/3;
 const tri=Uint16Array.from(s.index,j=>sim.uid[j]/3),pairs=[];
 assert.ok(n<65535);
 // 花器在初态为沿圆周切开的矩形，末态同高的两列已被原模型扣合。
 if(i===5){
   const left=[],right=[];
   for(let j=0;j<n;j++){
     if(Math.abs(base[j*3]+.72*Math.PI)<1e-5)left.push(j);
     if(Math.abs(base[j*3]-.72*Math.PI)<1e-5)right.push(j);
   }
   const sort=(a,b)=>base[3*a+1]-base[3*b+1];
   left.sort(sort);right.sort(sort);
   assert.ok(left.length&&left.length===right.length);
   left.forEach((j,k)=>{
     const b=right[k],dist=Math.hypot(y[3*j]-y[3*b],y[3*j+1]-y[3*b+1],y[3*j+2]-y[3*b+2]);
     assert.ok(dist<1e-7);pairs.push([j,b]);
   });
 }
 // 只用于画面。保留同一材料点在折痕两边的不同平滑组，压线距及纹理坐标按千分之一存储。
 const group=Uint16Array.from(s.index),uvm=new Int16Array(s.data.length/11*5);
 assert.ok(s.data.length/11<65535);
 for(let i=0;i<uvm.length;i++)uvm[i]=Math.round(Math.min(32,Math.max(-32,s.data[11*Math.floor(i/5)+6+i%5]))*1000);
 return {id:i+1,title:names[i],base,y,tri,pairs,group,uvm};
}
function pack(c){
 const encode=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('base64');
 return {...c,base:encode(c.base),y:encode(c.y),tri:encode(c.tri),group:encode(c.group),uvm:encode(c.uvm)};
}
if(require.main===module){
 const folder=join(__dirname,'../../shots/folding');
 mkdirSync(folder,{recursive:true});
 const rows=[];
 for(const i of cases){
   const c=take(i);console.log(c.title,c.base.length/3,c.tri.length/3,c.pairs.length);rows.push(pack(c));
 }
 const payload=JSON.stringify(rows);
 writeFileSync(join(folder,'frozen.json'),payload);
 if(process.argv.includes('--match')){
  const file=join(__dirname,'../../assets/13-sheet-relaxation/index.html');
  const stored=readFileSync(file,'utf8').split('const snapshot=')[1].split(';')[0];
  assert.ok(stored===payload,'快照数据已经变化，请检查差异后再更新。');
 }
}
module.exports={take,pack};
