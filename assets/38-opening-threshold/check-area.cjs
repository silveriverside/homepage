'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
// 颜色取自原片上每个材料点第一次再次屈服时的驱动量。
// 对应从松手到第一次回转的单调段，后面保持当时的记录。
function firstChange(K,Y,H,N=128,steps=160){
 const P=specimen(shape),{A,m,b}=P,Q={nodes:[]},idx=[],h=1+H;
 const cut=K>Y?K-2*Y:-Y;
 const bytes=new Uint8Array(N*N*2),triggers=[];
 const sample=(i,k)=>{
   const a=round(limit((k+1)/6,0,1)*65535);
   bytes[i*2]=a>>8;bytes[i*2+1]=a&255;
 };
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    let [x,y]=P.xy((i+.5)/N-.5,(j+.5)/N-.5);
    const z=y-P.f(x),top=z>0;
    if(!top){sample(j*N+i,cut);triggers.push(cut)}
    if(z<-.05)continue;
    y=max(y,P.f(x));
    Q.nodes.push({x,y,w:0,side:1,h:y-b,r:x-m});
    idx.push(top?j*N+i:-1-j*N-i);
 }
 const mat=stateMachine({Q,P,map:{rate:()=>1}},{K,Y,H,steps});
 mat.load();
 const {p}=mat.snapshot();
 for(let j=0;j<idx.length;j++){
    const {x,y}=Q.nodes[j],i=3*j,r=-A*(x-m),gap=2*A*(y-b);
    const e0=h*p[i],e1=h*p[i+1],e2=h*p[i+2];
    function flowing(k){
       const t=k*k/(A*A+k*k),s=1+gap*t,R=sqrt(s*s+4*r*r*t);
       const B=s>=0?.5*(R+s):2*r*r*t/(R-s),u=r/B;
       const J=1/(1+t*u*u),g=2*J-1,l=2*t*u*J,z=-k/B;
       const a=z*g*g-e0,b=z*g*l-e1,c=z*l*l-e2;
       return a*a+2*b*b+c*c>Y*Y+2e-11;
    }
    let mark=-1;
    for(let a=1;a<=steps;a++){
       let b=K-(K+.95)*a/steps;
       if(flowing(b)){
          let z=b+(K+.95)/steps;
          for(let l=0;l<14;l++){
             const s=.5*(b+z);
             if(flowing(s))b=s;else z=s;
          }
          mark=(b+z)*.5;break;
       }
    }
    if(idx[j]>=0){triggers.push(mark);sample(idx[j],mark)}
    else sample(-idx[j]-1,mark);
 }
 triggers.sort((a,b)=>a-b);
 invariant(triggers.length===N*N,'原片面积点数变化');
 return {bytes,N,cut,triggers};
}
function frontArea(front,k){
 let a=0,b=front.triggers.length;
 while(b>a){
    let m=(a+b)>>1;
    if(front.triggers[m]>k)b=m;else a=m+1
 }
 return 1-a/front.triggers.length;
}
function check(){
 const rows=[];
 for(let [K,Y,H]of [[4.07,.45,.045],[4.0293,.45,.045],[4.1107,.45,.045],[4.07,.55,.045],[4.07,.8,.045],[4.07,1.2,.045]]){
    const base=firstChange(K,Y,H),fine=firstChange(K,Y,H,272,640);
    // 检查高密度积分点沿相同卸载方向逐步改变的塑性面积。
    const M=makeGeometry(38,256),m=stateMachine(M,{K,Y,H,steps:4096});
    m.load();
    let A=m.snapshot(),E=new Uint8Array(m.cone.length),seen=0,rod=false,wide=0,areaQ=0,at=0,first=0;
    for(let j=1;j<=2048;j++){
       const k=K-(K+.1)*j/2048;
       m.sample(k);
       const B=m.snapshot();
       if(!rod&&abs(B.pr-A.pr)>1e-12){rod=true;seen+=m.area0}
       for(let i=0;i<E.length;i++)if(!E[i]){
          const n=i*3;
          if(abs(B.p[n]-A.p[n])+abs(B.p[n+1]-A.p[n+1])+abs(B.p[n+2]-A.p[n+2])>1e-11){
             seen+=m.cone[i].w;E[i]=1;
          }
       }
       if(!first&&seen>0)first=k;
       const v=frontArea(base,k);
       wide=max(wide,abs(frontArea(fine,k)-v));
       if(abs(seen-v)>areaQ){areaQ=abs(seen-v);at=k}
       A=B;
    }
    rows.push(clean({K,Y,H,first,mark:base.triggers.at(-1),lower:base.cut,wide,areaQ,at}));
 }
 csv('着色复查',rows);console.table(rows);
}
if(require.main===module)check();
