'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,acos,asin,log,tan,sign,mixed,mix,wrap,clip01,smooth,softer,I,step,turn,band,normProfile,magnitude,half,ray,pair,openHalf,pattern,prepared,boundary,material,stableEnd,precursor,blendBand,prepare,motion,nodes,weights,radialGrid,integra,bending,outlineArea,designs}=require('./paper.cjs');
const write=process.argv.includes('--write');
function table(name,header,rows){
 const file=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,[header,...rows].map(r=>r.join(',')).join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length+1);assert.equal(old[0],header.join(','));
  for(const [i,v] of rows.entries()){
    const c=old[i+1].split(',');assert.equal(v.length,c.length);
    for(let j=0;j<v.length;j++)if(String(v[j])!==c[j])assert.ok(c[j]!==''&&typeof v[j]==='number'&&abs(v[j]-Number(c[j]))<1e-7,[name,i+1,j,v[j],c[j]].join(' '));
  }
 }
 console.log(name,rows.length);
}

const {reversePose,metricTable,releaseSurface,releaseMovie,laws,paired,clipAt}=require('./motion.cjs');
const roundTo=(x,n=8)=>+x.toFixed(n);
function spliceMap(maps,i,j,k){
    const m=maps[i],a=maps[j],b=maps[k];
    return {...m,energies:a.energies,lengths:b.lengths,items:m.items.map((p,t)=>[p[0],...a.items[t].slice(1,3),...b.items[t].slice(3)])}
}
function seekFirst(take){
 const s=take.shots;
 let first=null,minima=null;
 for(let i=1;i<s.length;i++){
   let z=s[i],p=s[i-1];
   if(!first&&p.q>=0&&z.q<0)first=mix(p.t,z.t,p.q/(p.q-z.q));
   if(p.v<0&&z.v>=0){
      let l=p.v/(p.v-z.v);
      minima={t:mix(p.t,z.t,l),x:mix(p.x,z.x,l)};
      minima.q=take.law.evalU(minima.x).q;
      break;
   }
 }
 return {first,minima};
}
function changeDrag(map,opt=paired,hz=480,output=240){
 let a=.02,b=3.2;
 const q=drag=>min(...releaseMovie(map,{...opt,drag},hz,2.25,output).shots.map(k=>k.q));
 invariant(q(a)<0&&q(b)>0,'没有夹住');
 for(let i=0;i<25;i++){
    let c=(a+b)*.5;
    if(q(c)<0)a=c;else b=c;
 }
 return .5*(a+b);
}

const values=[],checks=[],compare=[],replay=[],angles=[],limits=[];
const g=designs.map(prepare);
const maps=g.map(d=>metricTable(d,160));
function verify(id,opt,name,high){
 const d=g[id],c=maps[id],coarse=releaseMovie(c,opt),fine=releaseMovie(high,opt,960,6,160);
 let maxArg=0,drift=0,highest=0;
 for(let [i,p]of fine.shots.entries()){
    const z=clipAt(coarse,p.t);
    maxArg=max(maxArg,abs(z.q-p.q));
    drift=max(drift,abs(p.U-z.U),abs(p.Ek-z.Ek));
    highest=max(highest,abs(p.q));
    if(i%32===0){
       let mirror=reversePose(d,p.q),U=bending(d,mirror);
       assert.ok(abs(mirror.beta/rad-p.q*d.beta)<1e-8);
       if(!opt.sheet)assert.ok(abs(U.E*.01-z.Eb)<.00002);
    }
 }
 const balance=coarse.bound/coarse.E0;
 assert.ok(maxArg<.00002&&balance<.00001&&highest<1+1e-10&&coarse.over<1e-10,[id,name,maxArg,balance,highest,coarse.over]);
 let low=min(...coarse.shots.map(x=>x.q)),first=seekFirst(fine),q=first.minima;
 checks.push([d.name,name,roundTo(maxArg*d.beta,10),roundTo(drift,10),+balance.toExponential(5),+coarse.over.toExponential(5),roundTo(low,6)]);
 values.push([d.name,name,roundTo(coarse.E0),roundTo(coarse.law.maxX),roundTo(coarse.peak),first.first?roundTo(first.first,6):'',q?roundTo(q.t,6):'',q?roundTo(q.q*d.beta,5):'',roundTo(coarse.shots.at(-1).q*d.beta,5)]);
 if(opt.rest)for(let z of coarse.shots)replay.push([d.name,roundTo(z.t,5),roundTo(z.q*d.beta,9),roundTo(z.x,10),roundTo(z.v,9),roundTo(z.Eb,9),roundTo(z.U-z.Eb,9),roundTo(z.Ek,9),roundTo(z.loss,9)]);
}
for(let [i,s]of g.entries()){
 const high=metricTable(s,320,2);
 for(let m of laws)verify(i,m,m.name,high);
 if([14,16,17].includes(i))verify(i,paired,'同一静止角',high);
}
table('同角松手',['试样','时刻','有向转折量度','质量弧长','弧长速度','面能','折痕能','动能','耗散'],replay);
table('释放记录',['试样','条件','起始总能','总质量弧长','动能峰','首过零','首回转','首回转度','时刻6度'],values);
table('释放误差',['试样','条件','最大角差度','能量差指示','能量平衡相对差','弧长区间外最大量','80Hz采样最低比值'],checks);
console.log('最大角差度',max(...checks.map(z=>z[2])),'最大相对能量不平衡',max(...checks.map(z=>z[4])));

const exact=[maps[17],maps[16]];
function report(u,v,w,m,opt,law){
 const r=releaseMovie(m,opt,960,6,960),a=seekFirst(r),b=a.minima;
 assert.ok(r.over<1e-10&&r.bound/r.E0<1e-7);
 const edge=changeDrag(m,opt,960,960);
 compare.push([law,u,v,w,roundTo(opt.flex??.01),roundTo(r.E0),roundTo(r.law.maxX),roundTo(r.law.evalU(0).U),roundTo(b.t,6),roundTo(b.q*90,5),a.first?roundTo(a.first,6):'',roundTo(edge,6)]);
 return b.q;
}
for(let i=0;i<=1;i++)for(let j=0;j<=1;j++)for(let k=0;k<=1;k++){
 let M=spliceMap(exact,i,j,k);
 let x=report(i,j,k,M,paired,'交换整项');
 assert.ok((x<0)===(j===0));
}
for(let i=0;i<=1;i++){
 let sum=m=>m.energies.reduce((a,b)=>a+b,0);
 const r=sum(exact[1-i])/sum(exact[i]);
 for(let p of [1,.5]){
    const x=report(i,i,i,exact[i],{...paired,flex:.01*r**p},p===1?'互换初始面能':'相同初始面能');
    assert.ok((x<0)===(p===1?i===1:i===0));
 }
}
table('交换一项',['条件','惯量来源','弯曲能来源','折痕能来源','弯曲刚度','起始总能','弧长','平面势能','首回转','首回转度','首过零','夹到的阻尼'],compare);
for(let i of [14,16,17]){
 for(let delta of [0,.1,.5,1,2,5,10]){
    for(let sign of (delta?[1,-1]:[0])){
       let factor=1+delta*sign*.01;
       const first=opt=>roundTo(seekFirst(releaseMovie(maps[i],opt,480,3,480)).minima.q*90,6);
       angles.push([designs[i].name,delta*sign,first({...paired,drag:paired.drag*factor}),first({...paired,rest:[33.46*factor,33.46*factor]}),first({...paired,flex:.01*factor}),first({...paired,hinge:.12*factor})]);
    }
 }
}
table('松手扰动',['试样','单项改变百分比','只改阻尼回转度','只改静止折角回转度','只改弯曲刚度回转度','只改折痕刚度回转度'],angles);
console.log('回放、交换和扰动通过');
