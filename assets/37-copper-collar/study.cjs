'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,pattern,foot,point,fields,widthPhase,designs,landmarks,specimen,chord,widest,conePlanes,coneInterval,contact,mesh,extents}=require('./sheet.js');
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
const {laws,kb,kl,gauss,quadrature,slopeK,mass,arcMetric,bends,model,material,advance,simulate,edgeGap,gate,strobe,exactAt,nearEvent,metrics,readAt,compact,between}=require('./motion.js');

const modes=['全面弹性','较早屈服','较晚屈服','只许折线留痕','只许弯面留痕'];
const xPrint=[],yPrint=[],marks=[],study=[],stills=[],branches=[],quick=[];
const db={roll:[],drift:[],gate:[]};
function row(M,W,i,id,drag,span,tag){
 const {clip,maxError}=compact(M,W);
 const a=W.track[W.start],b=W.track.at(-1),f=metrics(M,W);
 const q=readAt(clip,W.leave+16/W.omega);
 invariant(!W.hits.length&&W.energyError<1e-8&&W.returnError<1e-10,'能量或止挡异常');
 invariant(maxError<5.1e-5,'压缩过大');
 const s=[designs[i].name,modes[id],drag];
 const end=W.track.at(-1);
 xPrint.push([...s,M.Q.nodes.length,M.map.speed[0]**2,M.omega,W.press,W.leave,span,W.end,W.kAim,q.k,q.k/W.kAim,f.end,f.ratio,f.angle,b.v,W.restForce,f.kmin,f.kmax]);
 yPrint.push([...s,a.work,a.uf,a.ul,a.df,a.dl,a.visc,a.count,b.uf,b.ul,.5*b.v*b,b.df-a.df,b.dl-a.dl,b.visc-a.visc,b.count,W.energyError,W.returnError,maxError,W.track.length,clip.frames.length]);
 for(let offset of [0,.25,.5,1,2,3,4,6,8,12,16,20,24,32,40,48,56,64,72,80,88,96,104,112]){
    if(offset>span)continue;
    const t=W.leave+offset/W.omega;
    const {k,dk,v,uf,ul,df,dl,visc}=readAt(clip,t);
    marks.push([...s,offset,t,k,k/W.kAim,dk,v,uf,ul,df,dl,visc]);
 }
 console.log([tag,i,id,drag,f.ratio.toFixed(7),W.energyError.toExponential(2),W.track.length,clip.frames.length].join(' '));
 return clip;
}
for(let i=0;i<designs.length;i++){
 const M=model(designs[i],22,640),list=[];
 for(let id=0;id<5;id++){
    const span=id===4?(i===0?112:40):24;
    const W=simulate(M,id,{rate:2,span});
    list.push(row(M,W,i,id,1.06,span,'基准'));
 }
 db.roll.push(list);
 if(i===1)for(let drag of [1.12,1.18]){
    const W=simulate(M,4,{rate:2,drag,span:40});
    db.drift.push(row(M,W,i,4,drag,40,'阻尼'));
 }
}
table('松手以后',['样片','材料组','阻尼倍率','积分点','平展质量系数','基准角频率','压到时刻','松手时刻','观察长度θ','终点时刻','目标k','θ16的k','θ16保留比例','终点k','终点保留比例','折线横坐标中点转角终点保留比例','终点质量速度','终点势能导数','松手后最小k','松手后最大k'],xPrint);
table('功和耗散',['样片','材料组','阻尼倍率','外功','松手弯面储能','松手折线储能','加载弯面塑耗','加载折线塑耗','加载黏耗','松手有塑性面积','终点弯面储能','终点折线储能','终点动能','释放弯面塑耗','释放折线塑耗','释放黏耗','终点有塑性面积','最大能量残差','单步增量恒等式误差','回放节点卷量最大偏差','求解帧数','回放帧数'],yPrint);
table('长短时刻',['样片','材料组','阻尼倍率','松手后θ','时间','k','保留比例','卷速','质量速度','弯面储能','折线储能','弯面累计塑耗','折线累计塑耗','累计黏耗'],marks);
const A=model(designs[0],24,768);
for(let jump of [.18,.184,.26]){
 const W=simulate(A,1,{rate:4,jump,span:2.2});
 const {clip,maxError,spanError}=compact(A,W,true);
 const R=nearEvent(A,W),hit=W.hits[0],interval=R.spans[0];
 invariant(maxError<3e-8&&spanError<5e-7&&W.energyError<1e-8,'接触试算');
 invariant(W.hits.length===+(jump===.26)&&R.spans.length===+(jump>.18),'接触与接近需分开');
 clip.gate={peak:R.time-W.leave,gap:R.gap,enter:interval?interval[0]-W.leave:null,exit:interval?interval[1]-W.leave:null,hit:hit?hit.time-W.leave:null,marks:[]};
 for(let dt of [.04,.02,.01,.005]){
    let count=0,frames=[];
    for(let phase=0;phase<16;phase++){
       const r=strobe(A,W,dt,phase/16);
       if(r.seen)count++;
       frames.push(r.seen);
       stills.push([jump,dt,phase,dt*phase/16,r.times.length,r.seen,r.small]);
       for(let [t,g]of r.times){
         const z=edgeGap(readAt(clip,W.leave+t).k);
         invariant((z<=.001)===(g<=.001),'回放改变了观测结论');
       }
    }
    clip.gate.marks.push(frames);
    study.push([jump,W.leave,hit?hit.time-W.leave:'',hit?.approach??'',hit?.after??'',hit?.loss??0,R.time-W.leave,R.gap,clip.gate.enter??'',clip.gate.exit??'',interval?interval[1]-interval[0]:0,dt,count,W.energyError,spanError]);
 }
 db.gate.push(clip);
 console.log('采样',jump,clip.gate.marks.map(r=>r.filter(Boolean).length),maxError,spanError);
}
table('接近与相遇',['松手质量速度','松手时刻','相遇延时','相遇前质量速度','相遇后质量速度','碰撞损失','最小缝延时','最小缝','近邻起点','近邻终点','近邻时长','取样间隔','16相位中见近邻的相位数','最大能量残差','4801时刻回放k最大偏差'],study);
table('起拍时刻',['松手质量速度','取样间隔','相位序号','首帧距松手','帧数','有几帧近邻','样本最小缝'],stills);
const bits=JSON.stringify(db);
const out=process.argv.find(q=>q.startsWith('--out='));
if(out)fs.writeFileSync(out.slice(6),bits);
else{
 const file=path.join(__dirname,'index.html'),page=fs.readFileSync(file,'utf8');
 const tag=/const recordings=(.*);\/\/ 运动表/;
 if(write){invariant(tag.test(page),'没有找到内嵌运动表');fs.writeFileSync(file,page.replace(tag,'const recordings='+bits+';// 运动表'))}
 else{
    const via=JSON.parse(page.match(tag)[1]);
    for(let item of ['roll','drift','gate'])for(let [i,d] of db[item].flat().entries()){
       const q=via[item].flat()[i];
       for(let [t,k]of d.frames)invariant(abs(readAt(q,t).k-k)<.00011,'内嵌曲线不同');
    }
 }
}
console.log('内嵌记录字节',bits.length);
