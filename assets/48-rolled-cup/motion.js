'use strict';
// 撑口。四片同弯，两条对脊在接触时可以相挨，不能互换位置。
const CupMechanics=(()=>{
const {PI,sin,cos,sqrt,atan,atan2,hypot,abs,exp,log,min,max}=Math;
const rad=PI/180;
const clip=(x,l=0,h=1)=>min(h,max(l,x));
const smooth=x=>(x=clip(x),x*x*(3-2*x));
function check(ok,msg){if(!ok)throw Error(msg)}
function gauss(n){
 const nodes=[];
 for(let j=1;j<=n;j++){
    let x=cos(PI*(j-.25)/(n+.5)),g;
    for(let i=0;i<34;i++){
       let a=1,b=x;
       for(let k=2;k<=n;k++){const next=((2*k-1)*x*b-(k-1)*a)/k;a=b;b=next}
       g=n*(x*b-a)/(x*x-1);
       x-=b/g;if(abs(b/g)<2.e-16)break;
    }
    nodes.push([x,2/((1-x*x)*g*g)]);
 }
 return nodes;
}
const base={k:2.865,h:.051,s:-.037,thickness:1,yield_ratio:1,n:18,damp:1,scale:1,rate:1,
 task:'together',step:.005,hold:.45,ends:.45,rest:1.6,tool:[135,88],goal:[.438,.858],
 rebend:0,branch:'plate',delay:.68,tip:.08,contact:true,wall:true,gGuard:.1};
function setup(user={}){
 const d={...base,...user};
 const {k,h,s,n,step}=d;
 check(k>=1.35&&k<=5,'伸长比不在求解范围内');
 d.alpha=2*atan(1/k);
 const cap=hypot(d.alpha,d.gGuard);
 d.lambda=cap/(sin(d.alpha)*Math.tan(.5*cap));
 d.pressing=1.9*d.rate;
 d.off=d.pressing+d.hold;d.free=d.off+d.ends;d.end=d.free+d.rest;
 d.steps=Math.round(d.end/step);
 check(abs(d.steps*step-d.end)<1.e-8,'时间段需与步长对齐');
 let integral=0;
 d.quad=gauss(n).map(([w,a])=>{
   const r=sqrt(1+(w/k)**2)*(1+h*(1-w*w)+s*w);
   integral+=a*log(r/d.tip)*k/(k*k+w*w);
   return [atan(w/k)/d.alpha,.25*a*r*r];
 });
 const L=hypot(1,1/k);
 d.K=[6*L*(1-s),6*L*(1+s),4*integral/d.alpha**2].map(x=>x*d.thickness**3);
 d.Y=[13,13,9].map(x=>x*rad*d.yield_ratio/d.thickness);
 d.vis=[4*d.damp,.66*d.damp];d.stiff=d.tool.map(x=>x*d.scale);
 d.drive=t=>drive(d,t);
 return d;
}
function drive(d,t){
 const u=t/d.pressing,delay=d.delay;
 if(d.probe){
   const u0=smooth(u),s=smooth((d.free-t)/d.ends)*smooth(4*u);
   return [s*d.stiff[0],s*d.stiff[1],d.probe[0]+(d.goal[0]-d.probe[0])*u0,d.probe[1]+(d.goal[1]-d.probe[1])*u0];
 }
 let s=smooth((d.free-t)/d.ends),a=smooth(u),b=a;
 if(d.task==='pull')b=0;
 else if(d.task==='first'){a=smooth(u/delay);b=smooth((u-1+delay)/delay)}
 else if(d.task==='second'){b=smooth(u/delay);a=smooth((u-1+delay)/delay)}
 else if(d.task==='reverse'){a=smooth(u/.68);b=(1+d.rebend)*smooth(u/.62)-d.rebend*smooth((u-.62)/.38)}
 else if(d.task==='off')s=a=b=0;
 else check(d.task==='together','未知工具动作');
 return [d.stiff[0]*s,d.stiff[1]*s,d.goal[0]*a,d.goal[1]*b];
}
// 母线上的点按原方片质量积分。P 与 Q 固定在两个互相垂直的平面内。
function state(d,b,g,geo=false){
 const alpha=d.alpha,c=hypot(alpha,g),R=alpha/c,cs=cos(c*.5),sn=sin(c*.5),v=R*sn;
 const l=1-2*v*v,H=1-v*v,B=sin(b),D=cos(b),A=l/D;
 check(abs(A)<.999999999,'两条折脊已达当前几何分支的极限');
 const X=sqrt(1-A*A),Z=A+D,j=.5/v;
 const P=R*cs/(2*H),L=-g*j/(c*H);
 const Tx=-X*j,Ty=B*j,Tz=(D-A)*j;
 const Vx=P*X-L*A*B,Vy=P*B-L*X*D,Vz=P*Z+L*X*B;
 const t0=2*atan2(X*(Tz*cs+Vz*sn)-A*(Tx*cs+Vx*sn),Ty*cs+Vy*sn);
 const t1=2*atan2(D*(Ty*cs-Vy*sn)-B*(Tz*cs-Vz*sn),-Tx*cs+Vx*sn);
 const e=[t0,t1,g];
 // 对球面参数直接求导。数值复核程序另外用复步法计算。
 const cg=g/c,rg=-R*cg/c,vg=rg*sn+.5*R*cs*cg;
 const Ag=-4*v*vg/D,Ab=A*B/D;
 const Xg=-A*Ag/X,Xb=-A*Ab/X;
 const Pg=(rg*cs-.5*R*cg*sn)/(2*H)+P*2*v*vg/H;
 const Lg=-j/(c*H)+L*(2*v*vg/H-cg/c-vg/v);
 const TgX=-Xg*j-Tx*vg/v,TgY=-Ty*vg/v,TgZ=-Ag*j-Tz*vg/v;
 const TbX=-Xb*j,TbY=D*j,TbZ=(-B-Ab)*j;
 const VgX=Pg*X+P*Xg-Lg*A*B-L*Ag*B;
 const VgY=Pg*B-Lg*X*D-L*Xg*D;
 const VgZ=Pg*Z+P*Ag+Lg*X*B+L*Xg*B;
 const VbX=P*Xb-L*(Ab*B+A*D);
 const VbY=P*D-L*(Xb*D-X*B);
 const VbZ=P*(Ab-B)+L*(Xb*B+X*D);
 let aa=0,ab=0,bb=0;
 for(let i=0;i<d.quad.length;i++){
   const item=d.quad[i],w=item[0],a=item[1];
   const s=sin(w*c),q=cos(w*c);
   const f=R*(q-cs),y=R*s,fg=rg*(q-cs)+R*cg*(sn*.5-w*s),yg=rg*s+R*cg*w*q;
   const dx=.5*Xb+f*VbX+y*TbX,dy=.5*D+f*VbY+y*TbY,dz=.5*(Ab-B)+f*VbZ+y*TbZ;
   const ex=.5*Xg+f*VgX+fg*Vx+y*TgX+yg*Tx,ey=f*VgY+fg*Vy+y*TgY+yg*Ty;
   const ez=.5*Ag+f*VgZ+fg*Vz+y*TgZ+yg*Tz;
   aa+=(dx*dx+dy*dy+dz*dz)*a;ab+=(dx*ex+dy*ey+dz*ez)*a;bb+=(ex*ex+ey*ey+ez*ez)*a;
 }
 const det=aa*bb-ab*ab;
 check(det>0,'质量矩阵失去正定性');
 const M=[bb/det,-ab/det,aa/det];
 if(geo)return {e,M,a:Math.acos(A),b,X,A,B,D,c,R,cs,Tx,Ty,Tz,Vx,Vy,Vz};
 return {e,M};
}
function derivatives(d,x,y){
 const h=8.e-6;
 const at=(a,b)=>{
    const p=state(d,x+a,y+b),q=state(d,x-a,y-b);
    return [p.e.map((e,i)=>(e-q.e[i])/(2*h)),p.M.map((e,i)=>(e-q.M[i])/(2*h))];
 };
 return [at(h,0),at(0,h)];
}
const quadratic=(H,x,y)=>H[0]*x*x+2*H[1]*x*y+H[2]*y*y;
function init(d){
 const {M,e}=state(d,0,0);
 return {q:[0,0],mom:[0,0],e,M,p:[PI,0,0],U:0,T:0,t:0,W:[0,0],drag:0,loss:[0,0,0],impulse:0,wall:0,impact:0,error:0,residual:0,tool:[0,0]};
}
function advance(d,A,t,dt=d.step){
 const {K,Y,lambda}=d;
 const q=A.q,H=A.M,e=A.e,r=A.p,px=A.mom[0],py=A.mom[1];
 const s=d.drive(t),u=d.drive(t+dt);
 let a=dt*(H[0]*px+H[1]*py),b=dt*(H[1]*px+H[2]*py);
 const [Dx,Dy]=derivatives(d,q[0]+.5*a,q[1]+.5*b);
 const m=[0,0,0],tau=[0,0,0],f=[0,0,0],loss=[0,0,0];
 function evaluate(a,b,done=false,closed=false){
   const X=q[0]+a,Z=q[1]+b,vx=a/dt,vy=b/dt;
   const {M:G,e:E}=state(d,X,Z);
   const i=H[0]+G[0],j=H[1]+G[1],k=H[2]+G[2],w=4/(i*k-j*j);
   const P=(k*vx-j*vy)*w-px,Q=(i*vy-j*vx)*w-py;
   const n=a*a+b*b,scale=n>1.e-16?1/n:0;
   let x=0,y=0,energy=0;
   for(let l=0;l<3;l++){
      const change=E[l]-e[l];
      const p=d.branch==='plate'?clip(r[l],E[l]-Y[l],E[l]+Y[l]):r[l];
      const mid=.5*(e[l]+E[l]-p-r[l]),delta=change===0?0:(p-r[l])/change;
      const sig=K[l]*(mid+(abs(change)>1.e-14?delta*(Math.sign(p-r[l])*Y[l]-mid):0));
      const z=(change-a*Dx[0][l]-b*Dy[0][l])*scale;
      x+=sig*(Dx[0][l]+a*z);y+=sig*(Dy[0][l]+b*z);
      const h=(G[l]-H[l]-a*Dx[1][l]-b*Dy[1][l])*scale;
      m[l]=Dx[1][l]+a*h;tau[l]=Dy[1][l]+b*h;
      if(done){f[l]=p;energy+=.5*K[l]*(E[l]-p)**2;loss[l]=Y[l]*K[l]*abs(p-r[l])}
   }
   const tt=((2*s[0]+u[0])*(s[2]-q[0])+(s[0]+2*u[0])*(u[2]-X))/6;
   const vv=((2*s[1]+u[1])*(s[3]-q[1])+(s[1]+2*u[1])*(u[3]-Z))/6;
   const fx=tt-x-d.vis[0]*vx-.25*(quadratic(m,px,py)+quadratic(m,P,Q));
   const fy=vv-y-d.vis[1]*vy-.25*(quadratic(tau,px,py)+quadratic(tau,P,Q));
   const rx=P-px-fx*dt,ry=Q-py-fy*dt;
   if(!done)return [rx,ry];
   const drag=dt*(d.vis[0]*vx*vx+d.vis[1]*vy*vy);
   const T=.5*quadratic(G,P,Q),wall=closed>=2?ry:0,impulse=(closed&1)?rx-lambda*wall:0,impact=-impulse*vx-wall*(lambda*vx+vy);
   const error=tt*a+vv*b-drag-impact-loss[0]-loss[1]-loss[2]-(T+energy-A.U-A.T);
   const residual=max(abs(rx-impulse-lambda*wall),abs(ry-wall));
   check(residual<2.e-9&&abs(error)<1.e-9&&impulse>=-1.e-10&&wall>=-1.e-10,'运动求解未能收敛，时间 '+t.toFixed(5));
   return {q:[X,Z],mom:[P,Q],M:G,e:E,p:f,U:energy,T,t:t+dt,W:[tt*a,vv*b],drag,loss,impulse,wall,impact,error,residual,tool:[tt,vv]};
 }
 function solve(closed){
   const eps=1.e-7;
   if(closed)a=-q[0];
   for(let i=0;i<12;i++){
      const [x,y]=evaluate(a,b);
      if(abs(y)<=2.e-11&&(closed||abs(x)<=2.e-11))break;
      const G=evaluate(a,b+eps);
      if(closed)b-=y*eps/(G[1]-y);
      else{
         const F=evaluate(a+eps,b);
         const p=F[0]-x,q=F[1]-y,r=G[0]-x,s=G[1]-y,t=eps/(p*s-q*r);
         a-=t*(s*x-r*y);b-=t*(p*y-q*x);
      }
   }
 }
 solve(false);
 let active=0;
 if(d.contact&&q[0]+a<0.){
   solve(true);active=1;
 }
 // 脊处贴住时，还要防止脊边两片向内穿越。约束 g + λ b ≥ 0 取切触条件的保守内界。
 if(d.contact&&d.wall&&q[1]+b+lambda*(q[0]+a)<0){
   active=2;
   const eps=1.e-7;
   for(let i=0;i<12;i++){
     b=-q[1]-lambda*(q[0]+a);
     const [x,y]=evaluate(a,b),r=x-lambda*y;
     if(abs(r)<=2.e-11)break;
     const w=evaluate(a+eps,b-lambda*eps);
     a-=r*eps/(w[0]-lambda*w[1]-r);
   }
   if(q[0]+a<0.){active=3;a=-q[0];b=-q[1]}
 }
 check(!d.wall||!d.contact||q[1]+b>=-d.gGuard,'壁弯越过已检查的负向范围');
 return evaluate(a,b,true,active);
}
function path(d,seed=null){
 const st=init(d);
 if(seed){
   const q=seed.q.slice(),p=seed.p.slice(),mom=seed.mom.slice(),{M,e}=state(d,q[0],q[1]);
   const U=e.reduce((s,x,i)=>s+.5*d.K[i]*(x-p[i])**2,0),T=.5*quadratic(M,mom[0],mom[1]);
   Object.assign(st,{q,p,mom,M,e,U,T});
 }
 const steps=[st];
 let work=0,drag=0,impact=0,loss=0,error=0;
 let X=0,Y=0,defect=0,impulse=0,plastic=[0,0,0];
 const a=steps[0];
 Object.assign(a,{work,plastic,cost:0,damage:0,drain:0,X,Y});
 for(let i=0;i<d.steps;i++){
   const v=advance(d,steps[i],i*d.step);
   work+=v.W[0]+v.W[1];X+=v.W[0];Y+=v.W[1];
   plastic=plastic.map((x,i)=>x+v.loss[i]);loss+=v.loss[0]+v.loss[1]+v.loss[2];
   drag+=v.drag;impact+=v.impact;impulse+=v.impulse;error+=abs(v.error);
   defect=max(defect,v.residual);
   Object.assign(v,{work,plastic,cost:drag+impact+loss,damage:loss,drain:drag,X,Y});
   steps.push(v);
 }
 function at(t){
    const z=clip(t/d.step,0,d.steps);
    let i=Math.min(d.steps-1,Math.floor(z)),u=z-i,a=steps[i],b=steps[i+1];
    const out={};
    for(const k of Object.keys(a)){
      if(typeof a[k]==='number')out[k]=a[k]+u*(b[k]-a[k]);
      else out[k]=a[k].map((x,k2)=>x+u*(b[k][k2]-x));
    }
    return out;
 }
 return {d,steps,at,work,drag,impact,impulse,loss,error,defect,plastic};
}
return {init,advance,setup,state,path,base,drive,rad,clip,smooth};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=CupMechanics;
