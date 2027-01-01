'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
const {certify,readFixed}=require('./certify.cjs');
const {validate}=require('./check-rk.cjs');
const {material}=require('./check-motion.cjs');
const text=n=>fs.readFileSync(path.join(__dirname,n+'.csv'),'utf8');
function records(n){
 const [h,...lines]=text(n).trim().split(/\r?\n/),keys=h.split(',');
 return lines.map(line=>{
    const a=line.split(',');
    invariant(keys.length===a.length,'列数变化 '+n);
    return Object.fromEntries(a.map((s,j)=>[keys[j],s===''?null:Number.isFinite(+s)?+s:s]));
 });
}
function verify(){
 const source=text('首段力表'),bound=certify(source);
 const alt=validate(source,text('两端验算'));
 for(let t of bound){
    let v=alt.find(x=>x.ratio===t.ratio);
    invariant(v.v>=t.preL&&v.v<=t.preH&&v.w>=t.needL&&v.w<=t.needH&&t.order===v.order,'独立速度检查与证书不符');
 }
 let rej=false;
 try{readFixed(source.replace(/1\.769121353607/,'1.769121353606'))}catch{rej=true}
 invariant(rej,'应拒绝频率不一致的表');
 const cfg={...main,spot:15,massN:384,steps:512},M=makeGeometry(cfg.spot,cfg.massN);
 const P=M.P,m=stateMachine(M,cfg),n=material(M.Q,{yield:cfg.Y,hinge:1e6,H:cfg.H});
 let dF=0,dU=0,dP=0,di=0,dm=0;
 for(let [from,to,count]of [[0,4.07,512],[4.07,.012,300],[.012,1.4,60],[1.4,-1.5,160],[-1.5,2.6,100]]){
    for(let j=1;j<=count;j++){
       const k=from+(to-from)*j/count;
       const u=m.sample(k,true,false,true),v=n.next(k,true);
       dF=max(dF,abs(n.force(k)/M.map.rate(k)-u.F));
       dU=max(dU,abs(v.face+v.line-u.U));
       dP=max(dP,abs(v.df-u.D));
       di=max(di,abs(k-M.map.k(M.map.s(k))));
       if(j%38===0){
          const eps=1e-5;
          for(let p of M.Q.nodes)if(p.side<2){
             const x=point(P,p.x,p.y,k-eps),y=point(P,p.x,p.y,k+eps),z=slopeK(P,p.x,p.y,k);
             for(let i=0;i<3;i++)dm=max(dm,abs((y[i]-x[i])/(2*eps)-z[i]));
          }
       }
    }
 }
 console.log({dF,dU,dP,di,dm});
 invariant(dF<1e-7&&dU<1e-11&&dP<1e-12&&di<1e-12&&dm<3e-8,'两个材料实现不同或惯量导数异常');
 const grid=records('力表加密'),cmp=records('离散梯度复查'),wide=records('改动一项'),tight=records('两次转变');
 invariant(grid.length===17&&grid.at(-1).err<2e-10&&abs(grid.at(-1).threshold-1.152584)<2e-7,'曲线加密异常');
 invariant(cmp.length===21&&cmp.filter(t=>t.clock===640).every(t=>abs(t.r-t.other)<.00003)&&cmp.some(t=>t.clock===120&&abs(t.r-t.other)>.45),'时间差异未重现');
 invariant(wide.length===507&&tight.length===14,'参数扫描不完整');
 for(let i=0;i<tight.length;i++)invariant((tight[i].threshold>.61)===([0,1,5,6].includes(i%7)),'门槛变号失败');
 const read=n=>Object.fromEntries(records(n).map(z=>[z.name,z]));
 const mainRun=read('松手复查'),fineRun=read('细步复查'),long=read('继续到一百');
 for(let key of ['lo','hi','soft','mid','hard','closeLo','closeHi']){
    const u=mainRun[key],v=fineRun[key],w=long[key];
    invariant(u.direction===v.direction&&u.direction===w.direction&&abs(u.left-v.left)<.00003&&abs(v.left-w.left)<.00003,'终点复查 '+key);
 }
 invariant(mainRun.coarse.direction==='turn'&&mainRun.tight.direction==='past','保留步长反例');
 invariant(['lo','hi'].every(k=>fineRun[k].margin>300*fineRun[k].err)&&fineRun.closeHi.margin<fineRun.closeHi.err,'回转后余量异常');
 const travel=records('越过和离开');
 invariant(travel.length===9&&travel.slice(4,8).every(v=>abs(v.plusGate-.929632)<.0001&&abs(v.plusVisible-3.47745)<.0002),'时间推迟量有偏差');
 console.log('位置、材料、两次变号、终点、时间步反例及延迟复查通过。');
}
verify();
