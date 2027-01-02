'use strict';
// 每一片只用原方片的材料坐标 (u,v)。u 从中心走向边界，v 沿原边逆时针走。
// 四层叠放时，w = v,−v,v,−v。理想中面与供观看的薄层间隔分开。
const CupShape=((M)=>{
const {PI,atan,asin,atan2,sin,cos,exp,log,tan,hypot,sqrt,max,min,abs}=Math;
const {clip,smooth}=M;
const mix=(x,y,t)=>x+(y-x)*t;
const part=(t,x,y)=>smooth((t-x)/(y-x));
const ro=(x,y,c,s)=>[c*x-s*y,s*x+c*y];
const L=Math.SQRT2;
const baseGauge=.044;
const rolls=.395;
const rank=[-1.5,1.5,.5,-.5];
const corners=[[1,-1],[1,1],[-1,1],[-1,-1]];
const plus=[1,-1,-1,1],side=[1,1,-1,-1];
const stroke=(j,v)=>j&1?-v:v;
const times=[0,.115,.225,.325,.425,.525,.586,.703,1];
const target=[.43806822931148753,.8581307461681413];
const tools={
 first:[.46745706758102906,1.0770116322792245],
 together:[.5842463001742295,.9777122154303586],
 second:[.5826452480955296,.9756962006676172]
};
const tasks=Object.keys(tools);
const conditions={k:2.865,h:.051,s:-.037};
const baseMotion=(task='first')=>M.path(M.setup({task,goal:tools[task]}));
function replay(z,p=.14,q=0){
 const d=M.setup({probe:target,goal:[target[0]+p,target[1]+q],hold:.25,rest:.9});
 return M.path(d,z.steps.at(-1));
}
function original(j,v){
 const a=corners[j],b=corners[(j+1)%4],p=(1+v)*.5;
 return [mix(a[0],b[0],p),mix(a[1],b[1],p)];
}
function hinge(j,u,v,theta,phi,gauge=baseGauge){
 const [x,y]=original(j,v);
 let h=u*(x-y)/L,l=u*(x+y)/L;
 const d=.25*gauge;
 let z=-1.5*d;
 if(j>=2)[l,z]=ro(l,z+d,cos(theta),-sin(theta)),z-=d;
 if(j===1||j===2)[h,z]=ro(h,z,cos(phi),-sin(phi));
 return [(h+l)/L,(l-h)/L,z];
}
// 穿过两个圆柱间的空隙。J' = H/H0。以尖端为原点，通过累积截面积反求轧向坐标。
function mill(inlet,outlet,C,dir=1,H0=baseGauge,R=rolls){
 const H1=H0/inlet,H2=H0/outlet,d=H1-H2,xc=sqrt(R*d-.25*d*d);
 function gap(x){
    if(x<=0)return H2;
    if(x>=xc)return H1;
    return H2+2*(R-sqrt(R*R-x*x));
 }
 const area=x=>((H2+2*R)*x-x*sqrt(R*R-x*x)-R*R*asin(x/R))/H0;
 const Ac=area(xc);
 function J(x){
    return x<=0?x/outlet:x>=xc?Ac+(x-xc)/inlet:area(x);
 }
 function inverse(a){
    if(a<=0)return a*outlet;
    if(a>=Ac)return xc+inlet*(a-Ac);
    let x=xc*a/Ac;
    for(let i=0;i<6;i++){
       let s=(area(x)-a)*H0/gap(x);
       x=clip(x-s,0,xc);
       if(abs(s)<2.e-14)break;
    }
    return x;
 }
 const A=J(-dir*C);
 const lo=-dir*A,hi=dir*(Ac-A);
 function at(u){
    const x=inverse(A+dir*u);
    return {X:C+dir*x,H:gap(x)};
 }
 const start=dir>0?-.58:inlet+.58;
 const spin=-dir*outlet*(A-J(-dir*start))/R;
 return {inlet,outlet,dir,C,H0,H1,H2,R,xc,Ac,lo,hi,J,inverse,gap,at,spin};
}

// 沿着叠片的另一条边把上两层翻开。初态和末态的姿态分别与轧辊和撑口局部坐标一致。
function lift(k,h,s,angle,stand,gauge=baseGauge){
 const alpha=2*atan(1/k),a=sin(alpha),c=cos(alpha),t=cos(angle),f=sin(angle);
 const scale=hypot(k,1);
 const rx=-.5*PI*(1-stand),rz=-atan(k)*(1-stand);
 const C=cos(rx),S=sin(rx),ca=cos(rz),sa=sin(rz);
 const body=(x,y,z)=>[ca*x-sa*(C*y-S*z),sa*x+ca*(C*y-S*z),S*y+C*z];
 return function(j,u,v){
   const w=stroke(j,v),g=1+h*(1-w*w)+s*w,l=u*g*scale;
   const flipped=(j===1||j===2);
   const z=.25*gauge/(k*g*g);
   const height=z*rank[j];
   const e=l*.5*(1-w)*a;
   // 同一对层绕一条位置固定的轴转。两层中面间距按厚度四分之一计。
   const x=flipped?e*t-height*f:e;
   const y=(flipped?-e*f-height*t:-height)-z*.5*(1-t);
   return body(x,y,l*(.5*(1+w)+.5*(1-w)*c));
 };
}
function curved(d,b,g){
 const a=M.state(d,b,g,true),{k,h,s}=d;
 const {X,A,B,D,c,R,cs,Tx,Ty,Tz,Vx,Vy,Vz}=a;
 function ray(j,v){
    const w=stroke(j,v),phi=atan(w/k);
    const r=1+h*(1-w*w)+s*w,len=r*hypot(k,w);
    const t=c*phi/d.alpha,p=R*(cos(t)-cs),q=R*sin(t);
    return [plus[j]*len*(X*.5+p*Vx+q*Tx),side[j]*len*(B*.5+p*Vy+q*Ty),
           len*(.5*(A+D)+p*Vz+q*Tz),r];
 }
 return {a,ray};
}
// 无轧制的几何对照。在 α = π/2 的极限，保持 a 不变，另两道脊从同向转到水平。
function unroll(b){
 const B=sin(b),C=cos(b);
 return function(j,v){
   const w=stroke(j,v);
   return [plus[j]*L*(1-w)*.5,side[j]*L*B*(1+w)*.5,L*C*(1+w)*.5,1];
 };
}
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
// 六图估计的另一种解。仅用于终形对照。
function asymmetric(params){
 const [k,split,...rest]=params,G=rest.slice(0,4),h=rest[4],s=rest[5];
 const alpha=2*atan(1/k),x=sin(split*alpha),y=cos(split*alpha);
 const wt=G.map(g=>hypot(g,alpha)),R=wt.map(c=>alpha/c);
 const v=wt.map((c,i)=>R[i]*sin(c*.5)),cc=v.map(t=>1-2*t*t);
 function end(i,j,sign){
    const a=(cc[i]-cc[j])/(2*x),b=(cc[i]+cc[j])/(2*y);
    if(a*a+b*b>1)throw Error('四片不能闭合');
    return [a,sign*sqrt(1-a*a-b*b),b];
 }
 const P=[[x,0,y],end(0,1,1),[-x,0,y],end(3,2,-1)];
 const frames=P.map((p,i)=>{
    const q=P[(i+1)%4],H=sqrt(1-v[i]*v[i]);
    const C=q.map((u,j)=>(u+p[j])/(2*H)),T=q.map((u,j)=>(u-p[j])/(2*v[i]));
    const B=cross(C,T);
    return {C,T,B,H};
 });
 return function(j,t){
    const {C,T,B,H}=frames[j],c=wt[j],r=R[j],phi=atan(t/k);
    const u=phi/alpha*c,cs=cos(.5*c),p=r*(cos(u)-cs)/H;
    const X=H+r*cs*p,Y=r*sin(u),Z=-G[j]/c*p;
    const scale=1+h*(1-t*t)+s*stroke(j,t),l=hypot(k,t)*scale;
    return [0,1,2].map(i=>l*(C[i]*X+T[i]*Y+B[i]*Z)).concat(scale);
 };
}

// 工艺时钟以 0～1 走完。仅撑口段的时钟映射到归一化动力学。
function sheet(z,t,options={}){
 const {paper=false,thin=false,local=false,free=null,force=null}=options;
 const gauge=thin?0:baseGauge;
 const d=z.d,T=times;
 const k=paper?1:free?free[0]:d.k;
 const h=paper?0:free?free[6]:d.h,s=paper?0:free?free[7]:d.s;
 const data={k,h,s,gauge,t};
 const stage=local||free?7:T.slice(1).reduce((i,a)=>i+(t>=a),0);
 data.stage=min(stage,7);
 const dt=data.stage,u=local||free?clip(t):clip((t-T[dt])/(T[dt+1]-T[dt]));
 data.u=u;
 if(dt<2){
    const a=dt?PI:PI*part(u,.095,.925),b=dt?PI*part(u,.055,.94):0;
    data.theta=a;data.phi=b;
    data.point=(j,r,v)=>hinge(j,r,v,a,b,gauge);
    data.thick=()=>gauge/4;
 }else if(dt<5){
    const i=dt-2,inlet=k**(i/3),outlet=k**((i+1)/3);
    const dir=i===1?-1:1;
    const c0=dir>0?-.58:inlet+.58,c1=dir>0?outlet+.58:-.58;
    // 每道进、出都在接触区外，换向时先升起辊组。
    const C=mix(c0,c1,part(u,.05,.95));
    const m=mill(inlet,outlet,C,dir);
    // 换向时辊仍在画面中。下一道从前一道的实际滚角继续，离开叠片后才收小间隙。
    let spin=m.spin;
    for(let pass=0;pass<i;pass++){
       const p=k**(pass/3),q=k**((pass+1)/3),d=pass===1?-1:1;
       spin+=mill(p,q,d===1?q+.58:-.58,d).spin;
    }
    const pad=i===0&&!options.mounted?1-part(u,0,.162):i===2&&!options.mounted?part(u,.838,1):0;
    const gap=i===0?0:.5*(m.H1-m.H2)*(1-part(u,.005,.105));
    const rise=5.3*pad+gap;
    const e=thin?0:.25;
    const size=m.at(1).X;
    data.length=size;
    data.row=r=>m.at(r);
    data.point=(j,r,v,row=m.at(r))=>[row.X,r*stroke(j,v),e*row.H*rank[j]];
    data.thick=(j,r,v,row=m.at(r))=>row.H*e;
    data.rollers=paper?null:{...m,fade:1,rise,spin};
 }else if(dt===5){
    const p=part(u,.08,.95);
    const scale=w=>1+p*(h*(1-w*w)+s*w);
    data.point=(j,r,v)=>{
       const w=stroke(j,v),g=scale(w);
       return [r*k*g,r*w*g,.25*gauge*rank[j]/(k*g*g)];
    };
    data.thick=(j,r,v)=>.25*gauge/(k*scale(stroke(j,v))**2);
    data.correction=p;
 }else if(dt===6){
    const a=part(u,.035,.90),angle=PI*a,stand=part(u,.18,.972);
    data.angle=angle;data.stand=stand;
    data.point=lift(k,h,s,angle,stand,gauge);
    data.thick=(j,r,v)=>.25*gauge/(k*(1+h*(1-v*v)+s*stroke(j,v))**2);
 }else{
    const p=force||z.at(d.end*u);
    let b=p.q[0],G=p.q[1],ray;
    if(paper){
       b=PI*.5*part(u,.025,.69);G=0;ray=unroll(b);
    }else if(free){
       ray=asymmetric(free);
    }else{
       const result=curved(d,b,G);ray=result.ray;data.a=result.a;
    }
    const sep=free?0:1-part(hypot(b,.4*G),0,.08);
    data.ray=ray;data.b=b;data.G=G;data.p=p;
    data.point=(j,r,v,unused,q=ray(j,v))=>{
       const y=q[1]*r+.125*gauge*side[j]*sep/(k*q[3]*q[3]);
       return [q[0]*r,y,q[2]*r];
    };
    data.thick=(j,r,v,unused,q=ray(j,v))=>.25*gauge/(k*q[3]*q[3]);
 }
 return data;
}
function breakpoints(a,n=28){
 const r=[];
 for(let i=0;i<=n;i++)r.push(i/n);
 if(a.rollers){
    const {lo,hi}=a.rollers;
    for(let i=0;i<=14;i++){
       const u=mix(lo,hi,i/14);
       if(u>0&&u<1)r.push(u);
    }
    r.sort((a,b)=>a-b);
 }
 return r.filter((v,i)=>!i||v-r[i-1]>1.e-5);
}
return {original,hinge,mill,lift,curved,unroll,asymmetric,sheet,breakpoints,rank,stroke,baseGauge,rolls,times,tools,tasks,target,conditions,baseMotion,replay,part,mix};
})(typeof CupMechanics==='undefined'?require('./motion.js'):CupMechanics);
if(typeof module!=='undefined'&&module.exports)module.exports=CupShape;
