'use strict';
// 利用网页自身的解码函数把 6 条运动按顺序交回 Python。仅运行自己生成的素材。
const vm=require('node:vm'),path=require('node:path'),fs=require('node:fs');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const j=Number(process.argv[2]);
if(!Number.isInteger(j)||j<0||j>4)throw Error('作品号');
let packet=null;
const box={atob,Response,Blob,DecompressionStream,window:{}};
vm.createContext(box);vm.runInContext(read('studio.js'),box);
box.window.rimEntry=d=>{packet=d};
vm.runInContext(read('plate'+j+'.js'),box);
(async()=>{
 const m=await box.sourceInit(packet);
 if(m.count!==3571||m.id!==j)throw Error('材料片号');
 for(let k=0;k<6;k++){
    const frames=await box.track(m,k);
    const bytes=Buffer.from(frames[0].buffer);
    process.stdout.write(bytes)
 }
})().catch(e=>{console.error(e.message);process.exitCode=1})
