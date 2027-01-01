'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
const mainCases=[
 ['lo',{drag:1.12}],['hi',{drag:1.18}],['mobile',{drag:1.15}],['fixed',{drag:1.15,freeze:true}],
 ['less',{drag:1.15,K:4.07*.99}],['more',{drag:1.15,K:4.07*1.01}],
 ['soft',{drag:.61,Y:.55}],['mid',{drag:.61,Y:.8}],['hard',{drag:.61,Y:1.2}],
 ['closeLo',{drag:1.15255}],['closeHi',{drag:1.15262}],
 ['coarse',{drag:1.15255,clock:100}],['tight',{drag:1.15255,clock:800}]
];
function measure(M,cfg,p,name,save=false,extra=null){
 const {g}=p,{freeze=false,drag}=cfg;
 let firstPositive,sampleStep,firstBound,dwell=0,lastRate=0;
 const test=g&&!freeze,dt=1/cfg.clock;
 const A=trajectory(M,{...cfg,span:cfg.span||40,save,keys:g?[g.u.k,g.v.k]:null,onSample(s,m,j){
   if(extra)extra(s,m,j);
   if(!j)return;
   if(test&&abs(s.k-g.v.k)<.025)dwell+=dt;
   if(s.theta>=32)lastRate=max(lastRate,abs(s.v));
   if(!firstPositive&&s.v>=0){
      firstPositive=s;sampleStep=j;
      if(test){
         const target=m.sample(g.v.k,false,false,true);
         const current=s.U+.5*s.v*s.v;
         const margin=target.U+target.D-current;
         firstBound={target:target.U,cost:target.D,current,margin};
      }
   }
 }});
 const f=A.first,u=A.last,pre=test?surplus(g,drag):null;
 const row=clean({name,spot:cfg.spot,steps:cfg.steps,massN:cfg.massN,clock:cfg.clock,span:A.span,K:A.K,Y:cfg.Y,H:cfg.H,drag,freeze:+freeze,
    kBarrier:test?g.v.k:null,ratio:test?p.cut:null,onset:test?A.through?.theta:null,arrive:test?-A.through?.v||null:null,
    need:pre?.need,diffArrive:test?-A.through?.v-pre?.pre||null:null,through:test?A.second?.theta:null,throat:test?-A.second?.v||null:null,
    dwell:test?dwell:null,turn:f?.theta,turnK:f?.k,sampleStep,boundK:firstPositive?.k,target:firstBound?.target,cost:firstBound?.cost,current:firstBound?.current,margin:firstBound?.margin,
    end:u.k,left:u.k/A.K,speed:u.v,tailRate:lastRate,force:u.F,initial:A.start.U,final:u.U,D:u.D,after:f?u.D-f.D:null,loss:u.dragLoss,err:A.diff,
    direction:test?A.second?'past':A.first?'turn':'unknown':'outside'});
 return {row,A};
}
function run(list,F,file){
 const M=makeGeometry(F.spot,F.massN),data=[],profiles=new Map();
 for(let [id,opt]of list){
    const cfg={...F,...opt};
    const key=JSON.stringify([cfg.K,cfg.Y,cfg.H]);
    if(!profiles.has(key))profiles.set(key,profile(M,cfg));
    const p=profiles.get(key);
    const {row}=measure(M,cfg,p,id);data.push(row);
    console.log([id,cfg.clock,row.direction,row.left,row.turn,row.margin,row.err].join(' '));
 }
 csv(file,data);
}
if(require.main===module){
 const part=process.argv.find(x=>x.startsWith('--part='))?.split('=')[1];
 const conditions=[['a',{Y:.6377,drag:.61}],['b',{Y:.638,drag:.61}],['c',{Y:1.0835,drag:.61}],['d',{Y:1.0845,drag:.61}]];
 if(!part||part==='base')run([...mainCases,...conditions],{...main,clock:480},'松手复查');
 if(!part||part==='timing'){
   const errors=[1.12,1.15255,1.15258,1.15259,1.15262,1.18].flatMap(drag=>[64,100,150,200,300,500,800,1200].map(clock=>['time',{drag,clock}]));
   run(errors,{...main,spot:20,steps:4096,massN:768},'时间步加密');
 }
 if(!part||part==='fine')run([...mainCases.filter(([k])=>['lo','hi','soft','mid','hard','closeLo','closeHi'].includes(k)),...conditions],{...fine,clock:960},'细步复查');
 if(!part||part==='long')run(mainCases.filter(([k])=>!['coarse','tight'].includes(k)),{...main,spot:24,steps:4096,clock:360,span:100},'继续到一百');
}
module.exports={measure,mainCases};
