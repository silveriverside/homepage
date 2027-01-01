'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
const {measure,mainCases}=require('./release.cjs');
// 紧缩的只是时间记录。显示顶点一律由原片上的材料点和当前 k 重建。
function interp(a,b,t){
 const h=b[0]-a[0],s=h===0?1:limit((t-a[0])/h,0,1),u=1-s;
 const k=a[1]+s*s*(3-2*s)*(b[1]-a[1])+s*u*h*(u*a[2]-s*b[2]);
 return [t,k,...a.slice(2).map((v,j)=>v+(b[j+2]-v)*s)];
}
function reflectAt(clip,theta){
 const a=clip.frames;
 let l=0,r=a.length-1;
 while(r-l>1){
    const j=(l+r)>>1;
    if(a[j][0]<theta)l=j;else r=j;
 }
 const [t,k,dk,v,U,D,loss,F]=interp(a[l],a[r],theta);
 return {theta,k,dk,v,U,D,loss,F,kin:.5*v*v};
}
function reduceTrack(M,Q){
 const times=Q.records.map(r=>[r.theta,r.k,r.v/(Q.omega*M.map.rate(r.k)),r.v,r.U,r.D,r.dragLoss,r.F]);
 const keep=new Set([0,times.length-1]);
 const tolerances=[1,2e-5,.012,.00045,.000085,.000085,.000085,.004];
 const stamps=[Q.through,Q.second,Q.first].filter(Boolean);
 for(let u of stamps)keep.add(round(u.theta*Q.clock));
 function cut(l,r){
    if(r<=l+1)return;
    const a=times[l],b=times[r];
    let j=-1,peak=1;
    for(let i=l+1;i<r;i++){
       const x=times[i],p=interp(a,b,x[0]);
       for(let n=1;n<x.length;n++){
          const v=abs(x[n]-p[n])/tolerances[n];
          if(v>peak){j=i;peak=v}
       }
    }
    if(j>=0){keep.add(j);cut(l,j);cut(j,r)}
 }
 const list=[...keep].sort((a,b)=>a-b);
 for(let j=1;j<list.length;j++)cut(list[j-1],list[j]);
 const frames=[...keep].sort((a,b)=>a-b).map(i=>times[i].map(x=>round(x*1e7)/1e7));
 let err=0;
 for(let [t,k]of times)err=max(err,abs(reflectAt({frames},t).k-k));
 invariant(err<.000022,'轨迹简化失真');
 return {frames,trackErr:err};
}
function packageRun(M,cfg,tab,g,record){
 const {A,row}=record,r=reduceTrack(M,A),pos=tab.z0-g?.v.x-.035;
 const j=g&&!cfg.freeze?A.records.findIndex(x=>x.z<=pos):-1;
 let leave=null;
 if(j>0){
    const a=A.records[j-1],b=A.records[j];
    leave=a.theta+(b.theta-a.theta)*(a.z-pos)/(a.z-b.z);
 }
 const T=cfg.freeze?null:g,arrival=T?surplus(T,cfg.drag):null;
 return {...r,...row,arrive0:arrival?.pre,x1:T?.u.x,x2:T?.v.x,leave,
    k1:T?.u.k,k2:T?.v.k,ruler:j>0?M.map.k(pos):null,
    z0:tab.z0,area0:tab.area0,mat:[cfg.K,cfg.Y,cfg.H],kMax:M.kMax};
}
function pack(){
 const M=makeGeometry(main.spot,main.massN),clips={},mats=new Map();
 for(let [name,opt]of mainCases){
    const cfg={...main,clock:480,...opt};
    const id=[cfg.K,cfg.Y,cfg.H].join(',');
    if(!mats.has(id))mats.set(id,profile(M,cfg));
    const p=mats.get(id),run=measure(M,cfg,p,name,true);
    const clip=packageRun(M,cfg,p.tab,p.g,run);
    console.log(name,clip.frames.length,clip.trackErr,clip.through,clip.leave,clip.left);
    clips[name]=clip;
 }
 const mainProfile=mats.get([main.K,main.Y,main.H].join(','));
 const samples=mainProfile.s.rows.filter((x,i)=>x.F===0||i%24===0).map(t=>[t.k,t.x,t.F,t.frozen,t.U,t.diss].map(z=>round(z*1e7)/1e7));
 const parse=name=>fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
 const scan=parse('改动一项').filter(a=>a[1]==='Y'&&+a[6]>=.4&&+a[6]<=1.5).map(a=>[+a[6],+a[21]]);
 invariant(scan.length===111&&scan[40][1]>.52&&scan[40][1]<.53,'参数表列数变化');
 const delay=parse('越过和离开').map(a=>[+a[0],+a[4],+a[6],+a[7]]);
 return {clips,samples,scan,delay};
}
if(require.main===module){
 const value=JSON.stringify(pack());
 const out=process.argv.find(x=>x.startsWith('--out='));
 if(out)fs.writeFileSync(path.resolve(out.slice(6)),value);
 else{
    const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),p=JSON.parse(html.split('<script id="takes" type="application/json">')[1].split('</script>')[0]);
    const data=JSON.parse(value);
    for(let [k,z]of Object.entries(p.clips)){
       const f=data.clips[k];
       invariant(abs(f.left-z.left)<2e-7&&f.direction===z.direction,'终点不符 '+k);
       for(let j=0;j<=4000;j++){
          let t=j*.01;
          invariant(abs(reflectAt(z,t).k-reflectAt(f,t).k)<.00005,'画面记录不同 '+k+' '+t);
       }
    }
    console.log('13 组回放与重算结果相符');
 }
}
module.exports={pack,reflectAt,reduceTrack};
