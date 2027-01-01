'use strict';
// 在指定临时目录保留逐步记录和较密的回放节点。默认单进程，所有路径互相独立。
const fs=require('node:fs'),path=require('node:path');
const {fork}=require('node:child_process');
const {conditions,calc,first,peak}=require('./solve.cjs');
const argv=process.argv.slice(2),opt=(k,d)=>argv.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const dir=opt('cache'),stamp='ramp1';
const file=(dir,id,level)=>path.join(dir,'p'+id+'-'+level+'.json');
function read(dir,id,level){
 const o=JSON.parse(fs.readFileSync(file(dir,id,level),'utf8')),q=conditions[id-1];
 if(o.stamp!==stamp||o.cond.id!==id||o.cond.T!==q.T||o.cond.c!==q.c||o.cond.shape!==q.shape||
   o.dt!==.025/2**level||o.records.length!==1+(q.T+40)/o.dt||o.ccd.unresolved||o.ccd.intervals!==o.records.length-1)
   throw Error('请移除不匹配的缓存 '+file(dir,id,level));
 return o;
}
function one(id,level){
 const start=performance.now(),o=calc(id,level),dest=file(dir,id,level),R=o.records;
 if(o.ccd.unresolved)throw Error('碰撞检查尚有未分离区间 '+JSON.stringify(o.ccd));
 o.stamp=stamp;
 fs.writeFileSync(dest+'.tmp',JSON.stringify(o));fs.renameSync(dest+'.tmp',dest);
 console.log('路径',id,level,'反向',first(R)?.toFixed(6),'动能峰值',peak(R).K.toPrecision(6),'末角',R.at(-1).edge.toFixed(4),'耗时',Math.round((performance.now()-start)/1000),'秒');
}
async function batch(){
 if(!dir)throw Error('请用 --cache=临时目录 指定保存路径');
 fs.mkdirSync(dir,{recursive:true});
 if(opt('task'))return one(...opt('task').split(',').map(Number));
 const workers=+opt('workers',1);
 if(!Number.isInteger(workers)||workers<1||workers>12)throw Error('并行数应为 1 至 12');
 const jobs=[];
 for(const level of opt('levels','1,2,0').split(',').map(Number)){
   for(const id of opt('ids',conditions.map(o=>o.id).join(',')).split(',').map(Number)){
     if(!conditions[id-1]||![0,1,2].includes(level))throw Error('计算编号或步长档错误');
     if(!fs.existsSync(file(dir,id,level)))jobs.push([id,level]);
     else read(dir,id,level);
   }
 }
 console.log('本次任务',jobs.length,'并行上限',workers);
 const worker=async()=>{
   while(jobs.length){
     const [id,level]=jobs.shift();
     await new Promise((resolve,reject)=>{
       const p=fork(__filename,['--cache='+dir,'--task='+id+','+level],{windowsHide:true});
       p.on('error',reject);p.on('exit',c=>c===0?resolve():reject(Error('计算出错 '+id+' '+level)));
     });
   }
 };
 await Promise.all(Array.from({length:workers},worker));
}
module.exports={read};
if(require.main===module)batch().catch(e=>{console.error(e);process.exitCode=1});
