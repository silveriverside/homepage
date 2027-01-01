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

const bases=[{"G":[0.008159140893352849,-0.03393894246371068,0.1141050380566128],"N":[0,1,0],"span":[[0,350],[0,172],[0,171]]},{"G":[-0.06768819787569896,-0.07048890102612314,0.07244727373459849],"N":[0.13854074694323454,0.9900984335128069,0.022617546106874758],"span":[[0,156],[0,157],[0,400]]},{"G":[0.014450676219385731,-0.07518794085142617,-0.010610628555531625],"N":[-0.8400181796176531,0.23341220641265117,-0.48978382967327755],"span":[[1,250],[1,251],[1,134]]},{"G":[-0.21042392795734924,-0.4839719353318049,0.08060842932716965],"N":[-0.04918523372509867,0.865967031823318,0.49767651399128715],"span":[[1,24],[0,400],[1,400]]},{"N":[-0.5237910592893928,0.00884160064931611,0.8518008877117081],"span":[[0,203],[2,161],[2,162]],"G":[-0.014341093930796604,-0.02291727249806464,0.12714410342628849]},{"G":[-2.918162010241931e-17,-0.9272629514532746,-0.008505856936053031],"N":[0,0.9477597720119569,0.3189849754390378],"span":[[2,200],[1,400],[2,400]]}];
function pedestalFrame(id,az=0,el=11,base=null){
 let d=designs[id],N=base||bases[id].N,C=frame(...d.cam)[2],R=unit(cross(N,C)),W=cross(R,N);
 return cameraOrbit([R,N,W],az,el);
}
function footPrint(id,P,k){
 const N=bases[id].N,G=bases[id].G;
 let a=Infinity;
 const p=[];
 function sample(x,y){
   const v=point(P,x,y,k);
   p.push(v);a=min(a,dot(v,N));
 }
 for(let j=0;j<4;j++){
   const [x,y]=P.corners[j],[u,v]=P.corners[(j+1)%4];
   for(let i=0;i<=400;i++)sample(x+(u-x)*i/400,y+(v-y)*i/400);
 }
 for(let [l,r]of P.arcs)for(let i=0;i<=400;i++){
   let t=l+(r-l)*i/400;sample(t,P.f(t));
 }
 const bot=p.filter(v=>dot(v,N)<a+.0048);
 const mid=scale(bot.reduce(add,[0,0,0]),1/bot.length);
 let O=add(scale(mid,.47),scale(G,.53));
 O=add(O,scale(N,a-dot(O,N)-.00061));
 const R=max(...bot.map(v=>norm(sub(v,O))));
 return {N,O,R:max(id===0?.364:.32,R+.038)};
}
function verifyBase(id,d){
 const P=specimen(d),Q=quadrature(P,51),k=d.k;
 const {N,G,span}=bases[id],place=footPrint(id,P,k);
 let lowest=100,delta=0;
 const value=(i,t)=>{
    let x,y;
    if(i===4){
       let [s,u]=P.arcs[0];x=s+t*(u-s);y=P.f(x);
    }else{
       const [a,b]=P.corners[i],[u,v]=P.corners[(i+1)%4];
       x=a+(u-a)*t;y=b+(v-b)*t;
    }
    return point(P,x,y,k);
 };
 for(let i=0;i<5;i++)for(let j=0;j<=8192;j++){
    let s=value(i,j/8192);lowest=min(lowest,dot(s,N));
 }
 const G0=[0,0,0];
 for(let {x,y,side,w}of Q.nodes)if(side!==2){
    let s=point(P,x,y,k);lowest=min(lowest,dot(s,N));for(let j=0;j<3;j++)G0[j]+=s[j]*w;
 }
 const [p,q,r]=span.map(([i,j])=>value(i,j/400));
 const u=sub(q,p),v=sub(r,p),w=sub(G0,p);
 const aa=dot(u,u),bb=dot(u,v),cc=dot(v,v),h=aa*cc-bb*bb;
 const a=(dot(w,u)*cc-bb*dot(w,v))/h,b=(dot(w,v)*aa-bb*dot(w,u))/h;
 const z=add(p,add(scale(u,a),scale(v,b)));
 const est=norm(sub(G,G0)),angle=norm(cross(N,unit(sub(G0,z))));
 const width=norm(cross(u,v)),small=width/max(norm(u),norm(v),norm(sub(q,r)));
 const floor=max(...[p,q,r].map(s=>dot(s,N)-lowest));
 const edge=max(...[p,q,r].map(s=>norm(sub(s,place.O))))/place.R;
 return [d.name,...G0,...N,...span.flat(),a,b,1-a-b,small,floor,edge,est,angle];
}

const rows=designs.map((d,i)=>verifyBase(i,d));
for(let r of rows){
   assert.ok(min(...r.slice(13,16))>.03&&r[16]>.0001&&r[17]<4e-6&&r[18]<1&&r[19]<1e-7&&r[20]<1e-8);
}
table('落座估计',['样片','重心x','重心y','重心z','上方向x','上方向y','上方向z','点p边','点p序','点q边','点q序','点r边','点r序','落点权q','落点权r','落点权p','最小高','加密后最大高度差','底座半径占比','重心加密偏差','法向误差'],rows);
