'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
const {sin,cos,atan,exp}=Math;
const kb=.08,kl=.032,rt2=sqrt(2);
// 曲率张量打平为 (Kxx, √2 Kxy, Kyy)，欧氏内积等于 Frobenius 内积。弧线铰链只用一个分量。
function bends(Q,k,K){
 const A=Q.P.A,a=A*A,b=k*k,C=a+b,G=2*A*b;
 let i=0;
 for(let z of Q.nodes){
    let u=0,v=0,w=0;
    if(z.side===0)u=k;
    else if(z.side===2)u=-2*atan(k*sqrt(1/a+z.r*z.r));
    else{
       const h=C-G*z.h;
       const root=sqrt(h*h+4*C*G*z.gap);
       const t=h>=0?2*z.gap/(h+root):(root-h)/(2*C*G),B=1+G*t;
       const p=-A*z.r/B,D=C+b*p*p;
       const y=(C-b*p*p)/D,x=-2*b*p/D;
       u=-k*y*y/B;v=rt2*k*x*y/B;w=-k*x*x/B;
    }
    K[i++]=u;K[i++]=v;K[i++]=w;
 }
 return K;
}
function material(Q,law){
 const n=3*Q.nodes.length;
 const {H}=law,h=1+H;
 const coeff=Q.nodes.map(z=>z.w*(z.side===2?kl:kb));
 const Y=Q.nodes.map(z=>z.side===2?law.hinge:law.yield);
 const buf=()=>new Float64Array(n);
 let K=buf(),p=buf(),T=buf(),R=buf();
 // 径向回归。R 只做试算，根求出以后才覆盖旧塑性变量。
 // 不直接相减两个几乎相等的总能。以增量式算 ΔU+D，避免在速度过零时损失精度。
 function next(k,save=false,derivative=null){
    bends(Q,k,T);
    let work=0,face=0,line=0,df=0,dl=0,count=0,F=0,active=0;
    for(let i=0,l=0;i<n;i+=3,l++){
       const B=coeff[l],y=Y[l];
       const a=T[i]-h*p[i],b=T[i+1]-h*p[i+1],c=T[i+2]-h*p[i+2],L=a*a+b*b+c*c;
       const excess=L>y*y?sqrt(L)-y:0,ratio=excess?excess/((excess+y)*h):0;
       const x=T[i]-K[i],u=T[i+1]-K[i+1],v=T[i+2]-K[i+2];
       const s=K[i]-p[i],t=K[i+1]-p[i+1],w=K[i+2]-p[i+2];
       work+=B*(x*(s+.5*x)+u*(t+.5*u)+v*(w+.5*v)-.5*excess*excess/h);
       if(derivative)F+=B*(s*derivative[i]+t*derivative[i+1]+w*derivative[i+2]);
       if(!save)continue;
       const A=R[i]=p[i]+ratio*a,C=R[i+1]=p[i+1]+ratio*b,D=R[i+2]=p[i+2]+ratio*c;
       const e=T[i]-A,g=T[i+1]-C,f=T[i+2]-D;
       let U=.5*B*(e*e+g*g+f*f+H*(A*A+C*C+D*D)),d=B*y*excess/h;
       if(Q.nodes[l].side===2){line+=U;dl+=d}else{
           face+=U;df+=d;
           if(A*A+C*C+D*D>1e-18)count+=Q.nodes[l].w;
           if(ratio>0)active+=Q.nodes[l].w;
       }
    }
    if(save){
       [K,T]=[T,K];[p,R]=[R,p];
    }
    return {work,face,line,df,dl,count,active,F};
 }
 const der=buf(),lo=buf(),hi=buf();
 // 极小增量的连续极限。只对试算的曲率场差分，不改写塑性记忆。
 function force(k){
    const eps=2e-6;
    bends(Q,k-eps,lo);bends(Q,k+eps,hi);
    for(let i=0;i<n;i++)der[i]=(hi[i]-lo[i])/(2*eps);
    return next(k,false,der).F;
 }
 return {law,next,force,state:()=>({K:K.slice(),p:p.slice()})};
}
// 沿弧长 z=∫√M dk 做一次隐式离散梯度步。
// dz=dt*(v0+v1)/2，dv=−dt*((ΔU+D)/dz+c*(v0+v1)/2)。
// 此处试算不改材料，先保证步长没有跨过零厚度止挡。
function advance(map,mat,z,k0,v,dt,c){
 const limitZ=map.total;
 let f0;
 const oldForce=()=>f0??(f0=mat.force(k0)/map.rate(k0));
 let evals=0;
 function residue(u){
    const dz=dt*u;
    let grad=0;
    if(abs(dz)<2e-7){
       // 速度几乎为零时延拓同向差商，避开两次曲率求值相减的舍入噪声。
       const h=dz>=0?min(2e-7,limitZ-z):max(-2e-7,-limitZ-z);
       grad=oldForce();
       if(abs(h)>1e-11&&dz)grad+=dz/h*(mat.next(map.k(z+h)).work/h-grad);
    }
    else grad=mat.next(map.k(z+dz)).work/dz;
    evals++;return 2*(u-v)+dt*(grad+c*u);
 }
 // 若位置达到边界，先用步内平衡式求命中时间，再算余下的一小步。
 function event(end){
    let dz=end-z;
    invariant(abs(dz)>1e-12,'在止挡上向外推进');
    let F=mat.next(map.k(end)).work/dz;
    let a=0,b=dt;
    for(let j=0;j<60;j++){
       let t=(a+b)/2;
       if(Math.sign(dz)*(2*dz+(c*dz-2*v)*t+F*t*t)>0)a=t;else b=t;
    }
    const t=.5*(a+b);
    return {z1:end,v1:2*dz/t-v,dt:t,hit:true,evals};
 }
 let lo=(-limitZ-z)/dt,hi=(limitZ-z)/dt;
 let x=limit(v,lo,hi),fx=residue(x);
 if(x===lo&&fx>0)return event(-limitZ);
 if(x===hi&&fx<0)return event(limitZ);
 for(let j=0;j<32;j++){
    if(abs(fx)<2e-12)break;
    if(fx<0)lo=x;else hi=x;
    let y=limit(x-fx/(2+c*dt),lo,hi),fy=residue(y);
    if(y===lo&&fy>0)return event(-limitZ);
    if(y===hi&&fy<0)return event(limitZ);
    if(fy<0)lo=y;else hi=y;
    if(abs(fy)<2e-12){x=y;fx=fy;break}
    const next=y-fy*(y-x)/(fy-fx);
    x=next>lo&&next<hi?next:(lo+hi)*.5;
    fx=residue(x);
 }
 invariant(abs(fx)<1e-8,'离散梯度未收敛 '+[k0,v,dt,x,fx,lo,hi]);
 return {z1:z+x*dt,v1:2*x-v,dt,hit:false,evals};
}
function runDG(M,cfg){
 const {K,steps,H,Y,drag,clock}=cfg;
 const {map,omega,Q}=M,m=material(Q,{H,yield:Y,hinge:1e6});
 let initial;
 for(let j=1;j<=steps;j++)initial=m.next(K*j/steps,true);
 let z=map.s(K),k=K,v=0,thetaTurn=0,kTurn=0,diss=0,visc=0,err=0,energy=initial.face+initial.line;
 const dt=1/(omega*clock),c=drag*omega;
 for(let j=1;j<=clock*40;j++){
    let {z1,v1,hit}=advance(map,m,z,k,v,dt,c);
    invariant(!hit,'试样意外触边');
    const mid=(z1-z)/dt;
    visc+=c*dt*mid*mid;
    if(!thetaTurn&&v<0&&v1>=0){
       const t=v/(v-v1);
       thetaTurn=(j-1+t)/clock;kTurn=map.k(z+.5*t*v*dt);
    }
    v=v1;z=z1;k=map.k(z);
    const a=m.next(k,true);
    diss+=a.df+a.dl;
    err=max(err,abs(energy-.5*v*v-a.face-a.line-diss-visc));
 }
 return {thetaTurn,kTurn,r:k/K,visc,diss,err};
}
function test(){
 const runs=[],cfg={...main,spot:18,steps:3072,massN:512},M=makeGeometry(cfg.spot,cfg.massN);
 const pairs=[[1.12,.45],[1.18,.45],[.61,.55],[.61,.8],[.61,1.2],[1.15255,.45],[1.15262,.45]];
 for(let [drag,Y]of pairs)for(let clock of [120,320,640]){
    const opt={...cfg,Y,drag,clock};
    const dg=runDG(M,opt),full=trajectory(M,opt);
    const row=clean({drag,Y,clock,spot:cfg.spot,steps:cfg.steps,massN:cfg.massN,...dg,other:full.last.k/opt.K,
        otherTurn:full.first.theta,otherD:full.D,otherLoss:full.dragLoss,otherErr:full.diff});
    runs.push(row);console.log(drag,Y,clock,row.r,row.other,row.err);
 }
 csv('离散梯度复查',runs);
}
if(require.main===module)test();
module.exports={runDG,material};
