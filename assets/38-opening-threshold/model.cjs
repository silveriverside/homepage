'use strict';

const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp}=Math;
const tau=2*PI,rad=PI/180;
const limit=(v,a,b)=>min(b,max(v,a));
const add=(x,y)=>[x[0]+y[0],x[1]+y[1],x[2]+y[2]];
const sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]];
const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
const scale=(x,k)=>[x[0]*k,x[1]*k,x[2]*k];
const norm=x=>sqrt(dot(x,x)),unit=x=>scale(x,1/max(1e-18,norm(x)));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mul=(M,x)=>[dot(M[0],x),dot(M[1],x),dot(M[2],x)];
const tr=M=>[0,1,2].map(i=>M.map(v=>v[i]));
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i));
const invariant=(bool,msg)=>{if(!bool)throw Error(msg)};
function frame(yaw,pitch,roll=0){
 const a=rad*yaw,b=rad*pitch,c=rad*roll;
 const W=[sin(a)*cos(b),sin(b),cos(a)*cos(b)],R=[cos(a),0,-sin(a)],U=cross(W,R);
 return [add(scale(R,cos(c)),scale(U,sin(c))),sub(scale(U,cos(c)),scale(R,sin(c))),W];
}
function pattern(A,m,b,tilt=0){
 invariant(A>0,'抛物线曲率要为正');
 const c=cos(tilt*rad),d=sin(tilt*rad),r=.5*(abs(c)+abs(d));
 const xy=(u,v)=>[c*u-d*v,d*u+c*v];
 const uv=(x,y)=>[c*x+d*y,-d*x+c*y];
 const f=x=>b-.5*A*(x-m)**2;
 const corners=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(p=>xy(...p));
 const roots=[],xs=corners.map(p=>p[0]);
 function bounds(x){
   let lo=-2,hi=2;
   if(abs(c)>1e-10){const a=-.5/abs(c)+x*d/c;lo=max(lo,a);hi=min(hi,a+1/abs(c))}
   if(abs(d)>1e-10){const a=-.5/abs(d)-x*c/d;lo=max(lo,a);hi=min(hi,a+1/abs(d))}
   return [lo,hi];
 }
 for(let i=0;i<4;i++){
    let [x,y]=corners[i],[x1,y1]=corners[(i+1)%4];
    const dx=x1-x,dy=y1-y;
    const a=.5*A*dx*dx,l=dy+A*(x-m)*dx,z=y-f(x);
    let disc=l*l-4*a*z;
    if(disc< -1e-12)continue;
    const den=-.5*(l+Math.sign(l||1)*sqrt(max(0,disc)));
    const s=a>1e-14?[den/a,abs(den)<1e-18?0:z/den]:[-z/l];
    for(let h of s)if(h>=-1e-10&&h<=1+1e-10){
       let r=limit(h,0,1),u=x+dx*r;
       if(!roots.some(v=>abs(v.x-u)<1e-9))roots.push({side:i,t:r,x:u,y:f(u)});
       xs.push(u);
    }
 }
 xs.sort((a,b)=>a-b);roots.sort((a,b)=>a.x-b.x);
 const knots=xs.filter((v,j)=>j===0||abs(v-xs[j-1])>1e-9),pieces=[],arcs=[];
 for(let i=1;i<knots.length;i++){
   const x0=knots[i-1],x1=knots[i],t=.5*(x0+x1);
   const [lo,hi]=bounds(t),g=f(t);
   if(x1-x0<1e-10)continue;
   const kind=g<=lo?1:g>=hi?-1:0;
   pieces.push({x0,x1,kind});
   if(!kind){
      if(arcs.length&&abs(arcs.at(-1)[1]-x0)<1e-9)arcs.at(-1)[1]=x1;
      else arcs.push([x0,x1]);
   }
 }
 return {A,m,b,tilt,c,d,r,xy,uv,corners,bounds,f,knots,roots,pieces,arcs};
}
// 以抛物线横坐标 s 与母线参数 t 给两片配对。x,y 为已转到轴线方向的原纸坐标。
function foot(p,x,y,k,top=y>p.f(x)){
 const {A,m,b}=p;
 if(!top)return {s:x,t:0,B:1};
 const C=A*A+k*k,G=2*A*k*k,d=C-G*(y-b);
 const gap=max(0,y-b+.5*A*(x-m)**2);
 const f=sqrt(d*d+4*C*G*gap);
 const t=d>=0?2*gap/(d+f):(f-d)/(2*C*G),B=1+G*t;
 const s=m+(x-m)/B;
 return {s,t,B};
}
function point(P,x,y,k,top=y>P.f(x)){
 const {s,t,B}=foot(P,x,y,k,top);
 const u=k*s,h=sin(.5*u);
 return k===0?[x,y,0]:[B*sin(u)/k,y-2*k*k*t,2*h*h/k-2*P.A*k*t*cos(u)];
}
function fields(P,x,y,k,top=y>P.f(x)){
 const {s,t,B}=foot(P,x,y,k,top),{A,m}=P,p=-A*(s-m),u=k*s;
 const w=1+p*p,M=A*A+k*k*w;
 const C=cos(u),S=sin(u);
 const N=[-S,0,C],V=[0,1,0],E=[C,0,S];
 const j=top?-2*A*k/M:0,l=top?(A*A-k*k*w)/M:1;
 const normal=add(scale(N,l),scale(sub(scale(E,p),V),j));
 const dx=top?-2*k*k*p/M:0,dy=top?(A*A+k*k*(1-p*p))/M:1;
 // 原片上的主弯曲方向 (dy,-dx)，垂直于母线 (dx,dy)。
 const ds=hypot(dx,dy),curvature=top?-k*ds*ds/B:k,axis=[dy/ds,-dx/ds];
 const angle=-2*atan(k*sqrt(w)/A);
 const D=top?add(scale(V,l),scale(N,j)):V;
 const T=add(E,scale(V,p));
 const U=sub(scale(T,dy),scale(D,p)),W=sub(D,scale(T,dx));
 return {normal,D,T,U,W,axis,curvature,angle,s,t,B,p,dx,dy};
}
function widthPhase(P,k){
 return 2*P.r*abs(k);
}
// 质量密度按原片面积均匀分布。积分点留在材料坐标原位，不随母线重排。
function gauss(n){
 const t=[];
 for(let i=0;i<n;i++){
   let x=cos(PI*(i+.75)/(n+.5)),m=0;
   for(let j=0;j<30;j++){
      let u=0,v=1;
      for(let l=1;l<=n;l++){let w=((2*l-1)*x*v-(l-1)*u)/l;u=v;v=w}
      m=n*(u-x*v)/(1-x*x);
      if(abs(v)<1e-15)break;
      x-=v/m;
   }
   t.push([(1+x)*.5,1/((1-x*x)*m*m)]);
 }
 return t;
}
function quadrature(P,res=16){
 const nodes=[],q=gauss(res),{A,m,b}=P;
 let area=0,line=0;
 function put(x,y,w,side){
    if(w<=0)return;
    nodes.push({x,y,w,side,gap:y-P.f(x),h:y-b,r:x-m});
    if(side===2)line+=w;else area+=w
 }
 for(let {x0,x1,kind} of P.pieces){
    const qx=gauss(max(5,ceil((x1-x0)*res*1.5)));
    for(let [u,du]of qx){
       const x=x0+(x1-x0)*u,w=(x1-x0)*du,[lo,hi]=P.bounds(x),mid=limit(P.f(x),lo,hi);
       if(mid>lo)put(x,.5*(mid+lo),w*(mid-lo),0);
       if(hi>mid)for(let [z,dz]of q)put(x,mid+(hi-mid)*z*z,w*dz*(hi-mid)*2*z,1);
    }
 }
 for(let [x0,x1]of P.arcs)for(let [u,w]of gauss(res*2)){
    const x=x0+(x1-x0)*u;
    put(x,P.f(x),w*(x1-x0)*hypot(1,A*(x-m)),2);
 }
 invariant(abs(area-1)<1e-11,'积分面积不为一');
 return {P,nodes,area,line,res};
}
// 同一材料点对驱动量 k 的导数，包含上半片的换母线项。在 k=0 用连续极限。
function slopeK(P,x,y,k,side=y>P.f(x)){
 const {A,m}=P,{s,t,B}=foot(P,x,y,k,side);
 const a=k*s,u=sin(a),v=cos(a),h=2*sin(.5*a)**2;
 const D=1+(A*(s-m))**2,M=A*A+k*k*D;
 const dk=-2*k*t*D/M,db=4*A*A*A*k*t/M,ds=-(s-m)*db/B;
 const small=abs(a)<1e-4;
 const f=small?-(a/3)*(1-a*a*.1):(a*v-u)/(a*a);
 const g=small?.5-a*a/8:(a*u-h)/(a*a);
 return [db*s*(small?1-a*a/6:u/a)+B*(v*ds+s*s*f),
         -db/A,
         db*s*(small?.5*a:h/a)+B*(u*ds+s*s*g)-2*A*(t+k*dk)];
}
function mass(Q,k){
 let m=0;
 for(let node of Q.nodes)if(node.side!==2){
   const v=slopeK(Q.P,node.x,node.y,k,!!node.side);m+=node.w*dot(v,v);
 }
 return m;
}
function arcMetric(Q,bound,size=512){
 const step=bound/size,acc=[0],speed=[sqrt(mass(Q,0))];
 for(let i=1;i<=size;i++){
    let z=sqrt(mass(Q,i*step));
    speed.push(z);
    const mid=sqrt(mass(Q,(i-.5)*step));
    acc.push(acc[i-1]+step*(speed[i-1]+4*mid+z)/6);
 }
 function patch(j,t){
    let h=acc[j+1]-acc[j];
    return acc[j]+t*t*(3-2*t)*h+step*t*(1-t)*((1-t)*speed[j]-t*speed[j+1]);
 }
 function s(k){
    let u=abs(k)/step,j=min(size-1,floor(u));
    invariant(abs(k)<bound+1e-7,'超出驱动区间');
    return Math.sign(k)*patch(j,u-j);
 }
 function rate(k){
    const u=abs(k)/step,j=min(size-1,floor(u)),t=u-j;
    return 6*t*(1-t)*(acc[j+1]-acc[j])/step+(1-t)*(1-3*t)*speed[j]+t*(3*t-2)*speed[j+1];
 }
 function k(z){
    const v=min(abs(z),acc[size]);
    let l=0,r=size;
    while(r-l>1){const m=(r+l)>>1;if(acc[m]>v)r=m;else l=m}
    let x=(v-acc[l])/(acc[r]-acc[l]);
    for(let j=0;j<4;j++)x=limit(x+(v-patch(l,x))/(step*rate((l+x)*step)),0,1);
    return Math.sign(z)*(l+x)*step;
 }
 return {bound,size,step,s,rate,k,total:acc[size],speed};
}
// 与前一轮同一套起角试样。保留独立几何，不读取其他素材。
const shape={"name":"起角","en":"Opening","A":1.515,"m":-0.924,"b":0.893,"tilt":-5.63,"k":4.07,"cam":[166,-12.7,-3.1]};
const specimen=({A,m,b,tilt})=>pattern(A,m,b,tilt);
const nominal=Object.freeze({K:4.07,Y:.45,H:.045,B:.08,L:.032,spot:22,steps:2048,massN:640});
function makeGeometry(spot=nominal.spot,massN=nominal.massN){
 const P=specimen(shape),Q=quadrature(P,spot);
 const kMax=6.59007799951599;
 const map=arcMetric(Q,kMax,massN);
 const lin=Q.nodes.reduce((s,z)=>s+(z.side===2?z.w*4*(1/(P.A*P.A)+z.r*z.r):0),0);
 const w2=(B,L)=>(B+L*lin)/map.speed[0]**2;
 return {P,Q,map,kMax,w2,omega:sqrt(w2(nominal.B,nominal.L))};
}
// P 记录折后留下的对称曲率。H、Y 相同的卷面共享一个标量。
// 外翻面各点分别算，(xx,xy,yy) 中的 xy 在内积里按两次计。
function stateMachine(M,opt={}){
 opt={...nominal,...opt};
 const {Q,P,map}=M,A=P.A,S=A*A,{B,L,Y,H}=opt;
 const hard=1+H;
 const cone=Q.nodes.filter(z=>z.side===1),rod=Q.nodes.filter(z=>z.side===0),line=Q.nodes.filter(z=>z.side===2);
 const area0=rod.reduce((s,z)=>s+z.w,0);
 const n=cone.length,Z=n*3;
 const t1=Float64Array.from(cone,z=>2*A*z.h);
 const t2=Float64Array.from(cone,z=>-A*z.r);
 const t3=Float64Array.from(cone,z=>z.w);
 const a=Float64Array.from(line,z=>hypot(1/A,z.r)),w=Float64Array.from(line,z=>z.w);
 const p=new Float64Array(Z);let pr=0;
 function sample(k,commit=true,frozen=false,metrics=false){
    const den=S+k*k,t=k*k/den,td=2*k*S/(den*den);
    let energy=0,force=0,plastic=0,yielding=0;
    const tr=k-hard*pr;
    const change=frozen?0:Math.sign(tr)*max(0,abs(tr)-Y)/hard;
    const pr1=pr+change;
    let f0=area0*(k-pr1),U0=area0*((k-pr1)**2+H*pr1*pr1);
    if(change!==0){plastic+=area0*abs(change);yielding+=area0}
    for(let i=0,j=0;i<n;i++,j+=3){
       // 对 B²=(1+r t)B + p² t 的正根作隐式微分。
       const r=t1[i],u=t2[i],z=t3[i],g=1+r*t,b2=u*u;
       const root=sqrt(g*g+4*b2*t),b=g>=0?.5*(g+root):2*b2*t/(root-g);
       const db=td*(r*b+b2)/root,m=u/b,md=-m*db/b;
       const e=1/(1+t*m*m),ed=-e*e*m*(td*m+2*t*md);
       const v=2*e-1,y=2*t*m*e,dv=2*ed,dy=2*((td*m+t*md)*e+t*m*ed);
       const h=-k/b,dh=-(1+h*db)/b;
       const x=h*v*v,q=h*v*y,l=h*y*y;
       const dx=dh*v*v+2*h*v*dv,dq=dh*v*y+h*(dv*y+v*dy),dl=dh*y*y+2*h*y*dy;
       let r0=p[j],r1=p[j+1],r2=p[j+2];
       if(!frozen){
          const gx=x-hard*r0,gy=q-hard*r1,gz=l-hard*r2,d2=gx*gx+2*gy*gy+gz*gz;
          if(d2>Y*Y){
             const R=sqrt(d2),mu=(1-Y/R)/hard;
             r0+=mu*gx;r1+=mu*gy;r2+=mu*gz;
             if(metrics){plastic+=z*(R-Y)/hard;yielding+=z}
             if(commit){p[j]=r0;p[j+1]=r1;p[j+2]=r2}
          }
       }
       const tx=x-r0,ty=q-r1,tz=l-r2;
       force+=z*(tx*dx+2*ty*dq+tz*dl);
       if(metrics)energy+=z*(tx*tx+2*ty*ty+tz*tz+H*(r0*r0+2*r1*r1+r2*r2));
    }
    let thetaF=0,thetaU=0;
    for(let j=0;j<a.length;j++){
       const theta=-2*atan(a[j]*k),grad=-2*a[j]/(1+a[j]*a[j]*k*k);
       thetaF+=w[j]*theta*grad;
       if(metrics)thetaU+=w[j]*theta*theta;
    }
    if(commit&&!frozen)pr=pr1;
    const speed=map.rate(k);
    const face=B*(f0+force),hinge=L*thetaF;
    if(!metrics)return (face+hinge)/speed;
    return {k,F:(face+hinge)/speed,face:face/speed,line:hinge/speed,
       rod:B*f0/speed,cone:B*force/speed,U:.5*(B*(U0+energy)+L*thetaU),
       ur:.5*B*U0,uc:.5*B*energy,ul:.5*L*thetaU,D:B*Y*plastic,yielding,pr:pr1};
 }
 function snapshot(){return {p:p.slice(),pr}}
 function restore(s){p.set(s.p);pr=s.pr}
 function load(steps=opt.steps){
   for(let i=1;i<=steps;i++)sample(opt.K*i/steps);
 }
 return {M,opt,sample,load,restore,snapshot,cone,area0};
}
function firstPath(M,opt={}){
 const m=stateMachine(M,opt),{K,B,L,steps}=m.opt,z0=M.map.s(K);
 const n=opt.n||steps,omega=sqrt(M.w2(B,L));
 m.load();
 const start=m.snapshot();
 const f=stateMachine(M,opt);f.restore(start);
 const nodes=[];
 let diss=0;
 for(let i=0;i<=n;i++){
   const k=K*(1-i/n),r=m.sample(k,true,false,true),x=z0-M.map.s(k);
   const fixed=opt.single?null:f.sample(k,false,true,true);
   diss+=r.D;
   const frozen=fixed?fixed.F:0,Uf=fixed?fixed.U:0;
   nodes.push({...r,x,diss,frozen,Uf});
 }
 return {cfg:m.opt,omega,z0,area0:m.area0,rows:nodes,start};
}
function mixRecord(v,w,r){
 const t={};
 for(let k in v)t[k]=v[k]+r*(w[k]-v[k]);
 return t
}
function signBreaks(tab,key='F'){
 const roots=[],rows=[];
 for(let [j,z]of tab.rows.entries()){
    if(j){
       const w=tab.rows[j-1],u=w[key],v=z[key];
       if(u*v<0){
          const a=mixRecord(w,z,u/(u-v));a[key]=0;
          roots.push({...a,j:rows.length,up:v>0});rows.push(a);
       }else if(v===0)roots.push({...z,j:rows.length,up:u<0});
    }
    rows.push(z);
 }
 return {omega:tab.omega,roots,key,rows};
}
function firstBarrier(s){
 const {rows,roots,key}=s;
 if(!roots.length||roots[0].up||roots.length<2)return null;
 let i=roots[0].j,j=roots[1].j;
 return {i,j,u:roots[0],v:roots[1],f:s,pre:rows.slice(0,i+1),back:rows.slice(i,j+1).reverse()};
}
// 动能过段的梯形近似，不在这一函数里作误差保证。
function launch(a,k,c,dir=1,start=128){
 let v=0,sign=dir>0?1:-1;
 for(let j=1;j<a.length;j++){
    const h=sign*(a[j].x-a[j-1].x),T=max(0,(a[j][k]+a[j-1][k])*sign*h);
    let count=max(1,ceil(start/j));
    if(count<2){
        v=max(0,sqrt((v-sign*.5*c*h)**2+T)-sign*.5*c*h);
    }else{
        const step=h/count,A=a[j-1][k]*sign,B=(a[j][k]-a[j-1][k])*sign/count;
        const u=.5*sign*c*step;
        for(let i=0;i<count;i++)v=max(0,sqrt((v-u)**2+step*(2*A+(2*i+1)*B))-u)
    }
 }
 return v
}
function surplus(g,ratio){
 const c=ratio*g.f.omega;
 let pre=launch(g.pre,g.f.key,c,1),need=launch(g.back,g.f.key,c,-1);
 return {pre,need,surplus:.5*(pre*pre-need*need)};
}
function estimate(g,rounds=38){
 if(!g||surplus(g,0).surplus<=0)return null;
 let a=0,b=1;
 while(surplus(g,b).surplus>0&&b<128)b*=2;
 for(let i=0;i<rounds;i++){
    const m=(a+b)*.5;
    if(surplus(g,m).surplus>0)a=m;else b=m
 }
 return (a+b)*.5;
}
// 时间域复核。在第一次回转以后仍按速度方向更新材料。返回实际的释放历史。
// 先半个势能步，再作完整的阻尼和平移，再另半个势能步。
function trajectory(M,opt={}){
 const m=stateMachine(M,opt),{K,B,L,steps,drag=1.12,clock=120,span=40,freeze=false,save=false}=m.opt;
 const {map}=M,omega=sqrt(M.w2(B,L)),count=round(clock*span),dt=span/(count*omega),c=drag*omega;
 m.load();
 const damping=exp(-dt*c),travel=c===0?dt:(1-damping)/c;
 let k=K,z=map.s(k),v=0,a=m.sample(k,false,true,true),E=a.U;
 const turns=[],records=[];
 let D=0,j=0,dragLoss=0,diff=0,peak=0,first=null,through=null,second=null,top=K,open=K;
 const getFields=typeof opt.onSample==='function';
 function frame(){
    const y={theta:j*span/count,k,z,U:a.U,v,F:a.F,D,dragLoss,active:a.yielding,pr:a.pr,err:a.U+.5*v*v+D+dragLoss-E};
    if(save)records.push(y);
    if(getFields)opt.onSample(y,m,j);
    return y;
 }
 const start=frame();
 let prev=start,last=start;
 for(j=1;j<=count;j++){
    let b=v-.5*dt*a.F;
    z+=b*travel;
    invariant(abs(z)<map.total,'越过几何止挡');
    k=map.k(z);
    const r=m.sample(k,true,freeze,true);
    D+=r.D;dragLoss+=.5*b*b*(1-damping*damping);
    v=b*damping-.5*dt*r.F;
    a=r;
    open=min(open,k);top=max(top,k);
    last=frame();diff=max(diff,abs(last.err));peak=max(peak,abs(v));
    if(prev.v<0&&v>=0||prev.v>0&&v<=0){
       const t=abs(prev.v)/(abs(prev.v)+abs(v)),P=mixRecord(prev,last,t);
       P.z=prev.z+prev.v*t*dt*.5;P.k=map.k(P.z);
       P.dir=prev.v<0?-1:1;
       if(!first)first=P;
       turns.push(P);
    }
    if(!first&&opt.keys){
       for(let [i,x]of opt.keys.entries())if(k<=x&&prev.k>x){
          const t=(prev.k-x)/(prev.k-k),p=mixRecord(prev,last,t);
          if(!i)through=p;else second=p
       }
    }
    prev=last;
 }
 return {K,omega,drag,span,clock,through,second,turns,start,first,last,diff,peak,open,top,D,dragLoss,records};
}

module.exports={shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord};
