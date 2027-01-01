'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
function partition(row){
 if(row.s.roots.length!==3)return 'outside';
 return row.cut===null?'short':'cut';
}
function line(M,cfg,group,key){
 const {s,cold,g,cut,areaPlus,areaMinus,err,errFix}=profile(M,cfg);
 const free=areaPlus-areaMinus;
 const [u,v,w]=s.roots.map(z=>z.k);
 const status=partition({s,cut});
 if(s.roots.length>3)throw Error('有多个阻碍区，须重新划分区间');
 return clean({group,key,spot:cfg.spot,massN:cfg.massN,steps:cfg.steps,K:cfg.K,Y:cfg.Y,H:cfg.H,omega:M.omega,
     zeros:s.roots.length,k1:u,k2:v,k3:w,freezeZeros:cold.roots.length,kHold:cold.roots[0]?.k,
     x1:g?.u.x,x2:g?.v.x,areaPlus:g&&areaPlus,areaMinus:g&&areaMinus,net:g&&free,status,threshold:cut,
     speed:cut&&surplus(g,cut).pre,err,errFix});
}
function checkGrid(){
 const rows=[];
 const samples=[
   [12,512,256],[16,1024,384],[20,2048,512],[28,1024,1024],[28,2048,1024],[28,4096,1024],[28,8192,1024],[28,16384,1024],
   [28,8192,256],[28,8192,512],[28,8192,2048],[16,8192,1024],[20,8192,1024],[36,8192,1024],[48,8192,1024],
   [40,16384,2048],[52,32768,2048]];
 let M;
 for(let [spot,steps,massN]of samples){
    if(!M||M.Q.res!==spot||M.map.size!==massN)M=makeGeometry(spot,massN);
    const row=line(M,{...main,spot,steps,massN},'mesh','');
    rows.push(row);
    console.log(spot,steps,massN,row.threshold,row.err,row.errFix);
 }
 csv('力表加密',rows);
}
function scan(){
 const all=[],local=[],brackets=[];
 const sub={...main,steps:2048,spot:20,massN:512},M=makeGeometry(sub.spot,sub.massN);
 const sample=(k,v)=>line(M,{...sub,[k]:v},'wide',k);
 for(let [key,start,stop,step] of [['K',2.8,6.4,.025],['Y',.05,2.4,.01],['H',0,.125,.001]]){
    for(let i=0;i<=round((stop-start)/step);i++)all.push(sample(key,fmt(start+i*step)));
 }
 csv('改动一项',all);
 const U=makeGeometry(main.spot,main.massN);
 local.push(line(U,main,'center',''));
 for(let key of ['K','Y','H'])for(let mult of [.99,1.01])local.push(line(U,{...main,[key]:main[key]*mult},'near',key));
 csv('百分之一',local);console.table(local.map(({key,K,Y,H,threshold})=>({key,K,Y,H,threshold})));
 // 不把符号变化以外的空隙算成已证单调区。
 for(let key of ['K','Y','H']){
    const points=all.filter(z=>z.key===key),compare=x=>x.status==='cut'?(x.threshold>(key==='Y'?.61:1.15)?'past':'turn'):x.status;
    for(let j=1;j<points.length;j++){
      let a=points[j-1],b=points[j];
      if(compare(a)===compare(b))continue;
      const code=key+'-'+j;
      for(let n=0;n<9;n++){
         const c=sample(key,(a[key]+b[key])*.5);
         if(compare(a)===compare(c))a=c;else b=c;
      }
      console.log(key,a[key],b[key],compare(a),compare(b));
      for(let row of [a,b])brackets.push({...row,group:code,which:compare(row)});
    }
 }
 csv('变号附近',brackets);
}
function redouble(){
 const rows=[];
 for(let cfg of [main,fine]){
    const M=makeGeometry(cfg.spot,cfg.massN);
    for(let Y of [.55,.6377,.6380,.8,1.0835,1.0845,1.2]){
       const row=line(M,{...cfg,Y},'yield','Y');
       console.log(cfg.spot,Y,row.threshold);
       rows.push(row);
    }
 }
 csv('两次转变',rows);
}
const part=process.argv.find(x=>x.startsWith('--part='))?.split('=')[1];
if(!part||part==='grid')checkGrid();
if(!part||part==='scan')scan();
if(!part||part==='yield')redouble();
