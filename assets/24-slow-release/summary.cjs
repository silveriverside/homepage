'use strict';
// 重算只需单一素材中的文件。若有批量缓存，先核对条件与帧序。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {content,sheet,conditions,calc,first,peak,steps,startLoad,nextLoad,loadAt,decode}=require('./solve.cjs');
const {read}=require('./batch.cjs');
const {abs,min,max,sqrt,round}=Math,argv=process.argv.slice(2);
const opt=(k,d)=>argv.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)??d;
const cache=opt('cache'),id=Number(opt('case',0)),write=argv.includes('--write'),partial=argv.includes('--present');
if(write&&(partial||id))throw Error('全部完成才改写汇总表');
const {c}=content(),b=sheet(c),g=c.initial.slice(),{mass,total}=b.mesh;
const csv=(...a)=>a.map(x=>typeof x==='number'?+x.toPrecision(11):x).join(',');
function summary(o){
 const {records:t,cond:q,initialE,initialSheet,initialTool,dt,ccd}=o;
 const {T,shape,c:drag}=q,zero=first(t),at=peak(t),end=t.at(-1),stop=t[round(T/dt)];
 const line=x=>x.tau>=T+36;
 const tail=t.filter(line);
 const high=(a,key)=>max(...a.map(v=>v[key])),low=(a,key)=>min(...a.map(v=>v[key]));
 const amag=key=>max(...t.map(v=>abs(v[key])));
 let sum=0,record=0,wrong=0,count=0,negatives=0,closest=Infinity;
 assert.equal(ccd.unresolved,0);assert.equal(ccd.intervals,t.length-1);
 for(let i=0;i<t.length;i++){
   const r=t[i],l=t[max(0,i-1)];
   const s=i?l.hold:startLoad,ds=r.hold-s;
   const B1=r.Ut/r.hold,B0=l.Ut/l.hold;
   // 只利用势能读数和规定的刚度，独立求参数功。
   sum+=ds*(B1+B0)/2;
   record=max(record,abs(sum-r.work));
   const E=r.Uf+r.Ub+r.Ut+r.K+r.damping;
   const w=r.Ut-initialTool/initialE+r.workSheet;
   wrong=max(wrong,abs(1+sum-E-r.gap),abs(w-r.workCross),abs(r.gap-r.defect+r.residual),
     abs(r.sheetGap+r.toolDelta-r.gap),abs(r.Ut+r.Ub+r.Uf-r.U));
   if((l.edge<0)!==(r.edge<0))count++;
   if(r.edge<0)negatives++;
   closest=min(closest,abs(r.edge));
   assert.equal(i,r.i);assert.equal(r.tau,dt*i);
   assert.ok(Number.isFinite(r.U+r.edge+r.K+r.residual)&&abs(r.hold-loadAt(r.tau,T,shape))<1e-12);
   assert.ok(ds<=1e-12&&r.damping+1e-13>=l.damping&&r.K>=0&&r.U>=0);
   assert.ok(r.resid<=1.4e-8);
 }
 assert.ok(record<1e-10&&wrong<2e-10&&abs(initialTool+initialSheet-initialE)<1e-13);
 assert.ok(abs(stop.hold-nextLoad)<1e-10);
 assert.equal(end.tau,T+40);
 let d2=0;
 const last=decode(c.initial,o.cache).at(-1);
 for(let i=0;i<last.length;i++)d2+=mass[i/3|0]*(last[i]-c.relaxed[i])**2;
 b.die(1,nextLoad);
 b.evaluate(c.relaxed,g,true);
 const target=b.phi[5808]*180/Math.PI;
 const span=high(tail,'edge')-low(tail,'edge');
 const lateK=high(tail,'K');
 const s={id:q.id,drag,T,shape:q.label,dt,n:t.length-1,initialE,zero,
   half:zero==null?null:zero-.5*T,after:zero==null?null:zero-T,
   edgePeak:high(t,'edge'),edgeMin:low(t,'edge'),edgeStop:stop.edge,count,peak:at.K,peakTime:at.tau,
   stopK:stop.K,holdPeak:high(t.slice(stop.i),'K'),endK:end.K,endAngle:end.edge,endRelief:end.relief,
   endPot:end.U,endMould:end.Ut,endSheet:end.Uf+end.Ub,loss:end.damping,work:end.work,workSheet:end.workSheet,
   maxPowerDiff:record,maxIdentity:wrong,gap:amag('gap'),sheetGap:amag('sheetGap'),closure:amag('residual'),
   toolDelta:amag('toolDelta'),stepError:amag('stepError'),gap1:end.gap,maxSpeed:amag('speed'),large:high(t,'large'),
   maxStretch:high(t,'peak'),tailSpan:span,tailK:lateK,angleDelta:end.edge-target,delta:sqrt(d2)/total,
   unresolved:ccd.unresolved,signSteps:negatives,nearest:closest,extended:span>.1||lateK>1e-5};
 return s;
}
const fields='路径,速度阻尼,历时T,节奏,步长,步数,撤前系统能量,首次反向τ,相对中点τ,相对撤完τ,折角最大值(度),折角最小值(度),撤完折角(度),折角过零次数,动能峰值,动能峰值τ,撤完动能,撤完及以后的动能峰值,末动能,末折角(度),末原纹投影,末总势能,末模具能,末片材能,末耗散,参数功,模具对薄片功,参数功复算误差,能量分解误差,系统能量差最大绝对值,片材能量差最大绝对值,残差做功最大绝对值,参数功离散项最大绝对值,最大步速度方程残差,末系统能量差,全片最大速度,最大超限面积,最大主伸长偏差,末四单位折角范围(度),末四单位动能最大值,末角与准静态之差(度),末位置与静力均方根差除以边长,未分离,折角为负步数,最接近零的角绝对值(度),需延长观察';
const profiles=['路径,无量纲时间τ,模具刚度,折角(度),原纹投影,额外起伏,薄片动能,面内能,弯曲能,模具势能,累计阻尼耗散,参数功,模具对薄片功,系统能量差,片材能量差,残差做功'];
const times=[fields],comparisons=['阻尼,历时,步长,匀速反向τ,缓启缓停反向τ,匀速相对突卸加半程时差,缓启缓停相对突卸加半程时差,缓启缓停减匀速反向时差,匀速动能峰值,缓启缓停动能峰值,峰值比,撤完时动能差,模具对薄片功之差,参数功之差,累计耗散差,末折角差'];
const results=[];
function lineOf(o,s){
 assert.equal(Object.keys(s).length,fields.split(',').length);
 times.push(csv(...Object.values(s).map(v=>v==null?'':typeof v==='boolean'?+v:v)));
 if(s.dt===.0125)for(const r of o.records){
   if(r.i%o.stride)continue;
   profiles.push(csv(s.id,r.tau,r.hold,r.edge,r.relief,r.extra,r.K,r.Uf,r.Ub,r.Ut,r.damping,r.work,r.workSheet,r.gap,r.sheetGap,r.residual));
 }
 console.log(s.id,s.T,s.shape,s.dt,'首次',s.zero?.toFixed(5),'半程后',s.half?.toFixed(5),'动能峰',s.peak.toPrecision(6),
     '终点',s.endAngle.toFixed(4),'末段范围',s.tailSpan.toPrecision(3),'能差',s.gap.toPrecision(4),s.extended?'复核末端':'');
}
function compare(){
 for(const a of results.filter(r=>r.shape==='匀速')){
   const group=results.filter(r=>r.drag===a.drag&&r.dt===a.dt);
   const current=group.find(r=>r.T===a.T&&r.shape==='缓启缓停'),sudden=group.find(r=>r.T===0);
   if(!current||!sudden)continue;
   const b=current,sub=(x,y)=>x==null||y==null?'':x-y;
   comparisons.push(csv(a.drag,a.T,a.dt,a.zero,b.zero,sub(a.half,sudden.zero),sub(b.half,sudden.zero),sub(b.zero,a.zero),
    a.peak,b.peak,b.peak/a.peak,b.stopK-a.stopK,b.workSheet-a.workSheet,b.work-a.work,b.loss-a.loss,b.endAngle-a.endAngle));
 }
}
function checkRows(filename,data){
 const f=path.join(__dirname,filename);
 if(write)fs.writeFileSync(f,data.join('\n')+'\n');
 else{
   const old=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
   assert.equal(old.length,data.length);
   for(let i=0;i<old.length;i++){
     if(old[i]===data[i])continue;
     const a=old[i].split(','),d=data[i].split(',');
     assert.equal(a.length,d.length);
     for(let k=0;k<a.length;k++)if(a[k]!==d[k]){
       const delta=abs(Number(a[k])-Number(d[k]));
       assert.ok(a[k]&&d[k]&&delta<5e-7*(1+abs(Number(a[k]))),filename+' 第 '+(i+1)+' 行第 '+(k+1)+' 项差异 '+delta);
     }
   }
 }
}
module.exports={summary,fields};
if(require.main===module){
 if(id&&!conditions[id-1])throw Error('路径编号从 1 到 21');
 if(partial&&!cache)throw Error('请指定 --cache=目录');
 for(const q of conditions){
   if(id&&q.id!==id)continue;
   for(const level of [0,1,2]){
     if(partial&&!fs.existsSync(path.join(cache,'p'+q.id+'-'+level+'.json')))continue;
     const o=cache?read(cache,q.id,level):calc(q.id,level),s=summary(o);results.push(s);lineOf(o,s);
   }
 }
 compare();
 console.log('已算',results.length,'条，共',results.reduce((sum,r)=>sum+r.n,0),'个区间');
 if(!id&&!partial){
   assert.equal(results.length,63);assert.equal(comparisons.length,28);assert.equal(times.length,64);
   checkRows('步长复核.csv',times);checkRows('两种松手节奏.csv',comparisons);checkRows('卸载记录.csv',profiles);
 }
}
