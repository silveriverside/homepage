'use strict';
// 对末四单位的折角范围大于 0.1° 或动能大于 10⁻⁵ 的路径延长观察。
// 从初始平衡重新积分，不把旧窗口最后的速度抹去。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{fork}=require('node:child_process');
const {conditions,calc,first,peak,steps,content,sheet,decode,nextLoad}=require('./solve.cjs');
const argv=process.argv.slice(2),opt=(k,d)=>argv.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const cache=opt('cache'),workers=+opt('workers',1),write=argv.includes('--write');
const csv=(...a)=>a.map(x=>typeof x==='number'?+x.toPrecision(11):x).join(',');
const dir=__dirname,{abs,min,max,sqrt}=Math;
const base=fs.readFileSync(path.join(dir,'步长复核.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
const jobs=base.filter(a=>a.at(-1)==='1').map(a=>[+a[0],steps.indexOf(+a[4])]);
const fname=(id,level)=>path.join(cache,'tail80-'+id+'-'+level+'.json');
const ref=(id,level)=>base.find(a=>+a[0]===id&&+a[4]===steps[level]);
function run(id,level){
 const q=conditions[id-1],cut=q.T+40,dt=steps[level];
 const o=calc(id,level,{duration:cut+40});
 const {c}=content(),b=sheet(c),g=c.relaxed.slice(),{mass,total}=b.mesh;
 b.die(1,nextLoad);b.evaluate(c.relaxed,g,true);
 const target=b.phi[5808]*180/Math.PI;
 const R=o.records,old=ref(id,level),at=R[Math.round(cut/dt)];
 assert.equal(o.ccd.intervals,R.length-1);assert.equal(o.ccd.unresolved,0);
 assert.equal(at.tau,cut);
 const prefix=R.slice(0,at.i+1);
 for(const [v,k]of [[first(prefix),7],[peak(prefix).K,14],[at.K,18],[at.edge,19],[at.damping,24],[at.work,25],[at.workSheet,26]]){
   const tol=2e-7*(1+abs(old[k]));assert.ok(abs(v-old[k])<tol,'原窗口未能重现 '+id+' '+k);
 }
 const poses=decode(c.initial,o.cache);
 let gap=0,drift=0,crossings=0;
 const windows=[];
 for(let t=cut;t<=cut+40;t+=4){
   const end=R[Math.round(t/dt)];
   const tail=R.slice(Math.round((t-4)/dt),end.i+1);
   const span=max(...tail.map(z=>z.edge))-min(...tail.map(z=>z.edge));
   const maxK=max(...tail.map(z=>z.K));
   const x=poses[Math.round(t/(dt*o.stride))];
   let d2=0;for(let j=0;j<x.length;j++)d2+=mass[j/3|0]*(x[j]-c.relaxed[j])**2;
   windows.push([t,span,maxK,end.edge,end.edge-target,sqrt(d2)/total,end.K,end.work,end.damping,end.gap]);
 }
 for(let i=at.i+1;i<R.length;i++){
   const v=R[i],l=R[i-1];
   if((v.edge<0)!==(l.edge<0))crossings++;
   gap=max(gap,abs(v.gap));
   drift=max(drift,abs(v.work-at.work));
   assert.ok(abs(v.hold-nextLoad)<1e-13&&l.damping<=v.damping+1e-12);
 }
 assert.equal(drift,0);
 const data={stamp:'tail80',id,dt,level,cut,gap,crossings,windows,unresolved:o.ccd.unresolved,intervals:o.ccd.intervals,drift};
 const f=fname(id,level);fs.writeFileSync(f+'.tmp',JSON.stringify(data));fs.renameSync(f+'.tmp',f);
 console.log(id,dt,'末角范围',windows.at(-1)[1],'动能',windows.at(-1)[2],'未分离',o.ccd.unresolved);
}
async function main(){
 if(!cache||!Number.isInteger(workers)||workers<1||workers>12)throw Error('指定 --cache=目录，--workers=并行数1至12');
 if(opt('task')){const [a,b]=opt('task').split(',').map(Number);return run(a,b)}
 fs.mkdirSync(cache,{recursive:true});
 const work=jobs.filter(([i,k])=>!fs.existsSync(fname(i,k))).sort((a,b)=>(a[1]+2)%3-(b[1]+2)%3);
 async function advance(){
   while(work.length){
     const task=work.shift();
     await new Promise((res,rej)=>{
       const p=fork(__filename,['--cache='+cache,'--task='+task.join(',')],{stdio:'inherit',windowsHide:true});
       p.on('exit',n=>n===0?res():rej(new Error('末段复核失败 '+task)));
     });
   }
 }
 await Promise.all(Array.from({length:workers},advance));
 const rows=['编号,步长,截止τ,此前四单位折角范围(度),此前四单位动能峰,折角(度),折角与静力差(度),位置均方根差除以边长,动能,参数功,阻尼耗散,能量差,延长段反向次数,延长段最大能量差,延长段参数功变化,全程检查区间数,全程未分离'];
 for(const [id,level]of jobs){
   const d=JSON.parse(fs.readFileSync(fname(id,level),'utf8'));
   assert.equal(d.stamp,'tail80');assert.equal(d.id,id);assert.equal(d.level,level);assert.equal(d.dt,steps[level]);
   assert.equal(d.windows.length,11);assert.equal(d.cut,conditions[id-1].T+40);
   assert.equal(d.intervals,(d.cut+40)/d.dt);assert.equal(d.unresolved,0);
   for(const w of d.windows)rows.push(csv(id,d.dt,...w,d.crossings,d.gap,d.drift,d.intervals,d.unresolved));
 }
 const file=path.join(dir,'延长观察.csv');
 if(write)fs.writeFileSync(file,rows.join('\n')+'\n');
 else{
   const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);assert.equal(old.length,rows.length);
   rows.forEach((r,i)=>{if(r!==old[i])r.split(',').forEach((v,j)=>{
     const b=old[i].split(',')[j];assert.ok(v===b||abs(v-b)<2e-7*(1+abs(v)));
   })});
 }
 console.log('重算',jobs.length,'组，窗口',rows.length-1);
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
