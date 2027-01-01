'use strict';
// 与启动时的准静态参考分开。先修正平衡残差，再只改初值重算敏感的对照。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{fork}=require('node:child_process');
const {content,sheet,startLoad,nextLoad,run,first,peak,conditions}=require('./solve.cjs');
const {min,max,abs,sqrt,PI}=Math;
const argv=process.argv.slice(2),opt=(k,d)=>argv.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const cache=opt('cache'),write=argv.includes('--write'),workers=+opt('workers',1);
const row=(...a)=>a.map(x=>typeof x==='number'?+x.toPrecision(12):x).join(',');
const balance=['位置,模具刚度,要求对偶范数,迭代步,预条件残差,单位面积力均方根,单位面积力最大模,总势能,选边折角(度),与原参考形状的均方根差除以边长'];
function improve(c,key,s){
 const b=sheet(c),{mass,total}=b.mesh;
 b.die(1,s);b.precondition(s);b.x.set(c[key]);
 const g=b.x.slice();
 function measure(tol,steps){
   const en=b.evaluate(b.x,g,true)/total;
   let sum=0,peak=0,d=0;
   for(let j=0;j<g.length;j+=3){
     const m=mass[j/3];let f=0;
     for(let k=0;k<3;k++){
       d+=m*(b.x[j+k]-c[key][j+k])**2;
       f+=g[j+k]**2;
     }
     sum+=f/m;peak=max(peak,sqrt(f)/m);
   }
   const angle=b.phi[5808]*180/PI,res=b.dual(g);
   balance.push(row(key==='initial'?'撤前':'撤后',s,tol,steps,res,sqrt(sum/total),peak,en,angle,sqrt(d)/total));
   return {angle,res,en};
 }
 const start=measure(0,0);let end=start;
 for(const tol of [1e-7,1e-8,1e-9]){
   const result=b.relax({tol,maxIter:1600,memory:20});
   end=measure(tol,result.iter);
   assert.ok(end.en<=start.en+1e-14);
 }
 assert.ok(end.res<3e-9);
 return {x:b.x.slice(),start,end};
}
function task(id){
 const {c}=content(),eq=improve(c,'initial',startLoad),q=conditions[id-1];
 const test=run({...c,initial:eq.x},{...q,dt:.0125,duration:q.T+40,sub:.05});
 const t=first(test.records),k=peak(test.records),end=test.records.at(-1);
 assert.equal(test.ccd.unresolved,0);assert.equal(test.ccd.intervals,(q.T+40)/.0125);
 const obj={stamp:'start1',id,t,k:k.K,kt:k.tau,stop:test.records[Math.round(q.T/.0125)].K,end:end.edge,
   initial:trialAngle(test),err:max(...test.records.map(v=>abs(v.gap))),steps:test.ccd.intervals,unresolved:test.ccd.unresolved};
 assert.ok(abs(obj.initial-eq.end.angle)<1e-6);
 const f=fname(id);fs.writeFileSync(f+'.tmp',JSON.stringify(obj));fs.renameSync(f+'.tmp',f);
 console.log('初值复核',id,'反向',t,'动能峰',k.K,'未分离',obj.unresolved);
}
function trialAngle(r){return r.records[0].edge}
const fname=id=>path.join(cache,'balance-'+id+'.json');
function save(name,lines){
 const f=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(f,lines.join('\n')+'\n');
 else{
   const old=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
   assert.equal(old.length,lines.length);
   for(const [i,v]of lines.entries())if(v!==old[i]){
     const other=old[i].split(',');
     v.split(',').forEach((x,j)=>assert.ok(x===other[j]||abs(x-other[j])<2e-7*(1+abs(x)),name+' '+i+' '+j));
   }
 }
}
async function main(){
 if(opt('task'))return task(+opt('task'));
 const {c}=content();
 const initial=improve(c,'initial',startLoad),final=improve(c,'relaxed',nextLoad);
 console.log('静力折角',initial.start,initial.end,final.start,final.end);
 save('静力复核',balance);
 if(argv.includes('--static'))return;
 if(!cache||!Number.isInteger(workers)||workers<1||workers>12)throw Error('指定 --cache=目录 和 --workers=并行数');
 fs.mkdirSync(cache,{recursive:true});
 const ids=[1,2,3,8,9,10,11],todo=ids.filter(id=>!fs.existsSync(fname(id)));
 async function next(){
   while(todo.length){
     const id=todo.shift();
     await new Promise((resolve,reject)=>{
       const p=fork(__filename,['--cache='+cache,'--task='+id],{windowsHide:true});
       p.on('error',reject);p.on('exit',c=>c===0?resolve():reject(Error('初值复核失败 '+id)));
     });
   }
 }
 await Promise.all(Array.from({length:workers},next));
 const old=fs.readFileSync(path.join(__dirname,'步长复核.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
 const lines=['路径,步长,初角,反向时刻,与主计算时差,相对突卸加半程时差,动能峰值,与主计算峰值之差,峰值时刻,撤完动能,末角,末角与修正静力差,最大能量差,检查区间数,未分离'];
 let ref;
 for(const id of ids){
   const b=old.find(s=>+s[0]===id&&+s[4]===.0125),o=JSON.parse(fs.readFileSync(fname(id),'utf8'));
   assert.equal(o.stamp,'start1');assert.equal(o.id,id);assert.equal(o.unresolved,0);
   assert.equal(o.steps,+b[5]);assert.ok(abs(initial.end.angle-o.initial)<1e-5);
   if(id===1)ref=o.t;
   lines.push(row(id,.0125,o.initial,o.t,o.t-b[7],o.t-ref-b[2]/2,o.k,o.k-b[14],o.kt,o.stop,o.end,o.end-final.end.angle,o.err,o.steps,o.unresolved));
 }
 save('初值敏感性',lines);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={improve};
