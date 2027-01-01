'use strict';
// 一边转短脊，一边分别卷起两条侧边。定义和单位见 NOTES.md。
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
const {acos,asin,atanh,log,tan,sign}=Math;
const I=[[1,0,0],[0,1,0],[0,0,1]];
const mixed=(a,x,b,y,c=0,z=0)=>[a*x[0]+b*y[0]+(c?c*z[0]:0),a*x[1]+b*y[1]+(c?c*z[1]:0),a*x[2]+b*y[2]+(c?c*z[2]:0)];
const mix=(a,b,s)=>a+(b-a)*s;


const clamp=(x,a=0,b=1)=>max(a,min(b,x));
const sinc=x=>abs(x)<1e-4?1-x*x*(1/6-x*x/120):sin(x)/x;
const cosc=x=>.5*sinc(.5*x)**2;
const toP=(X,Y,x,y)=>mixed(x,X,y,Y);
const of2=(p,X,Y)=>mixed(p[0],X,p[1],Y);
const xy=(a,b,s)=>[mix(a[0],b[0],s),mix(a[1],b[1],s)];
const dm=(x,y)=>[x[0]-y[0],x[1]-y[1]],dp=(x,y)=>[x[0]+y[0],x[1]+y[1]],ds=(x,t)=>[x[0]*t,x[1]*t];
const cp=(x,y)=>x[0]*y[1]-x[1]*y[0],dp2=(x,y)=>x[0]*y[0]+x[1]*y[1];
const ln=v=>sqrt(dp2(v,v)),un=v=>ds(v,1/max(1e-16,ln(v)));
const rot=v=>[-v[1],v[0]],dir=t=>[cos(t),sin(t)];
const twist=(u,v)=>atan2(cp(u,v),dp2(u,v));
const spin=(a,b)=>atan2(norm(cross(a,b)),dot(a,b));
const V0=[0,0,0];

// 原纸上，一段直线从 q 指向 p。直线方向在这一小片上转 d，法向绕直线转 k。
// 取参数 t∈[0,1]，标架三列为 L、M、N。L′=d M，M′=−d L+k N，N′=−k M。
// 角速度 k L+d N 不动。在每个扇区上直接旋转标架。
function swing(L,M,N,d,k){
 const z=sqrt(d*d+k*k),f=sinc(z),b=cosc(z);
 return {L:mixed(1-d*d*b,L,d*f,M,d*k*b,N),M:mixed(-d*f,L,cos(z),M,k*f,N),N:mixed(d*k*b,L,-k*f,M,1-k*k*b,N)};
}
function localFrame(a,X,Y){
 const n=rot(a);
 return [of2(a,X,Y),of2(n,X,Y),cross(X,Y)];
}
function swingAxes(l,X,Y,d,k){
 const [L,M,N]=localFrame(l,X,Y),r=swing(L,M,N,d,k);
 const e=[l[0]*cos(d)-l[1]*sin(d),l[1]*cos(d)+l[0]*sin(d)];
 return {X:toP(r.L,r.M,e[0],-e[1]),Y:toP(r.L,r.M,e[1],e[0]),N:r.N,L,M,l,L1:r.L,M1:r.M};
}
function sector(a,b,g,x=I[0],y=I[1]){
 const l=dir(a),d=b-a;
 return swingAxes(l,x,y,d,g);
}
function bridge(a,b,g,h){
 // 已知扇区之间的平面。两端各自反向和正向走到折线。
 const p=sector(a,0,-g),q=sector(PI-b,PI,h);
 const A=p.L1,B=q.L1;
 return {A,B,T:p.M1,Z:q.M1,beta:PI-spin(A,B)};
}

// D_q 是 F_q(√(a²+g²)) 相对 F_q(a) 的差除以 g²，F₀=cos、F₁=sinc、F₂=cosc。
// 将差写成幂级数，避免平纸附近两个相近数相减。
function quotient(a,g){
 const y=a*a,x=y+g*g;
 let d=1,b=1,c=0,s=0,u=0,f=1;
 for(let j=1;j<=13;j++){
    let n=2*j;
    f=-f/(n*(n-1));
    c+=f*d;s+=f*d/(n+1);u+=f*d/((n+1)*(n+2));
    b*=y;d=d*x+b;
 }
 return [c,s,u];
}
// 直折痕的里端记作 O，外端 A。OB 是把 AO 反向延长得到的母线。
// 上下半张以 O 为中心，夹在两扇形间的区域保持平，只有 OA 两侧允许法向不连续。
function tangentTurn(a,b,g){
 if(!g)return 0;
 const [,s,u]=quotient(a,g);
 const x=1+g*g*a*(s*sin(a)-a*u*cos(a)),y=-a*(s*cos(a)+a*u*sin(a)),z=a*cosc(hypot(a,g));
 const cb=cos(b),sb=sin(b);
 function gap(k){
   const h=k*g,[c,s]=quotient(b,h);
   const t=k*k*(b*cb*s-sb*c);
   const v=-1-h*h*(b*sb*s+cb*c);
   return x*t+y*v+z*k*sinc(hypot(b,h));
 }
 let l=0,r=.75;
 invariant(gap(l)<0&&gap(r)>0,'相切条件未包住根');
 for(let i=0;i<49;i++){
    const k=(l+r)*.5;
    if(gap(k)<0)l=k;else r=k;
 }
 return g*(l+r)*.5;
}
function regular(a,b,g){
 const h=tangentTurn(a,b,g),o=bridge(a,b,g,h);
 return {...o,g,h,a,b};
}
function basis(a,b,g,tilt=0,twistA=0,flip=1,axis=[89,118]){
 const o=regular(a,b,g);
 const e=un(axis),f=rot(e);
 const U=[cos(tilt)*e[0],cos(tilt)*e[1],sin(tilt)];
 const V0=[-sin(tilt)*e[0],-sin(tilt)*e[1],cos(tilt)],T=[f[0],f[1],0];
 const V=scale(toP(V0,T,cos(twistA),sin(twistA)),flip);
 const W=toP(T,V0,cos(twistA),-sin(twistA));
 const B=toP(U,V,-cos(o.beta),sin(o.beta));
 const eZ=unit(cross(o.Z,o.A)),eY=cross(eZ,o.A);
 const planes=[1,-1].map(side=>{
    const F=x=>mixed(dot(x,o.A),U,side*dot(x,eY),W,dot(x,eZ),V);
    const X=F(I[0]),Y=F(I[1]),m=F(o.T),t=F(o.Z),N=F(I[2]);
    const rays=[U,of2(dir(a),X,Y),of2(dir(PI-b),X,Y),B];
    return {X,Y,F,m,t,rays,N,s0:a,s1:PI-b,side};
 });
 return {o,planes,U,B,V,W}
}

// 纸样坐标与测图时的像素尺度一致。它们在纸上量，与相机和纸面朝向无关。
// 每个卷区切成弯段和可选的直段，弧长与原纸上的距离相等。
function prepare(d){
 const shape=d.points;
 const sides=d.arms.map(({join,end,radius,direction,stop},i)=>{
   const ext=shape.slice(join,end+1),mid=ext.map(x=>flipSide(x,i));
   const q=mid[i?0:mid.length-1],r=mid[i?mid.length-1:0];
   const t=un(dm(r,q)),m=rot(t),orig=ds(m,dp2(q,m));
   const chart=mid.map((v,k)=>[dp2(dm(v,orig),t),k&&k<ext.length-1?dp2(dm(v,orig),m):0]);
   invariant(chart.every(x=>x[1]>=0),'卷区越过接线');
   const p={i,sign:direction,radius,t,m,orig,arc:stop};
   return {p,first:[shape[join]],last:[shape[end]],ext,mid,chart,join,end}
 });
 const inner=shape.filter((v,i)=>!sides.some(s=>i>s.join&&i<s.end));
 return {K:{shape,sides,inner},d,scaleFactor:1/sqrt(area(shape))};
}
function planeTurn(p,u,t=1){
 const v=min(u,p.arc);
 const a=p.sign*t*v/p.radius,c=sinc(a),s=a*cosc(a);
 return [v*c+(u-v)*cos(a),v*s+(u-v)*sin(a),a];
}
function flipSide(x,i){return [x[0],i?-x[1]:x[1]]}
const next=(A,i)=>A[(i+1)%A.length];
const area=A=>A.reduce((t,p,i)=>t+cp(p,next(A,i)),0)*.5;
function intersects(A){
 let out=[];
 for(let i=0;i<A.length;i++){
  for(let j=i+2;j<A.length;j++){
    if(!i&&j===A.length-1)continue;
    let x=A[i],y=next(A,i),z=A[j],w=next(A,j);
    let u=dm(y,x),v=dm(w,z),p=dm(z,x),r=cp(u,v);
    let t=cp(p,v)/r,b=cp(p,u)/r;
    if(min(t,b,1-t,1-b)>1e-9)out.push([i,j,t,b]);
  }
 }
 return out;
}

// u 沿母线，v 是从独立卷边的起线向外量的弧长。
// 卷边方向由各自的符号给定。接合处的法线与扇区使用同一个标架。
function trackRoll(H,flap,i,amp){
 const {p}=flap,{X,Y,N}=H.planes[i];
 const org=of2(p.orig,X,Y),T=of2(p.t,X,Y),M=of2(p.m,X,Y);
 const tail=p.arc;
 function row(v){
    let [x,y,a]=planeTurn(p,v,amp);
    const D=toP(M,N,cos(a),sin(a)),normal=toP(N,M,cos(a),-sin(a));
    return {c:add(org,toP(M,N,x,y)),normal,D,T,M,v,k:v<tail?amp*p.sign/p.radius:0};
 }
 function point(u,v,f=row(v)){
   const xy=flipSide(dp(p.orig,dp(ds(p.t,u),ds(p.m,v))),i);
   return {xy,p:add(f.c,scale(T,u)),n:f.normal,u,v,part:i+1,k:f.k};
 }
 return {point,row,tail,T,M,org,N};
}
function folded(K,d,drives){
 const H=basis(d.a,d.b,d.g*drives[0],d.tilt,d.twist||0,d.flip||1,d.axis);
 const arms=K.sides.map((c,i)=>trackRoll(H,c,i,drives[i+1]));
 const alpha=spin(H.planes[0].m,scale(H.planes[1].m,-1));
 return {H,arms,alpha,drives,K,d}
}
function conic(H,s,i){
 const {a,b,g,h}=H.o,{F}=H.planes[i];
 const p=s<a?sector(a,s,(s-a)*g/a):s>PI-b?sector(PI-b,s,(s-PI+b)*h/b):null;
 const u=p?p.L1:[cos(s),sin(s),0],n=p?p.N:I[2],t=p?p.M1:[-sin(s),cos(s),0];
 return {u:F(u),n:F(n),t:F(t),side:i?-1:1,k:s<a?g/a:s>PI-b?h/b:0};
}
function conePoint(H,xy,i=xy[1]<0?1:0){
 const r=ln(xy),s=atan2(abs(xy[1]),xy[0]),q=conic(H,s,i);
 return {xy,p:scale(q.u,r),n:q.n,part:0,v:s,u:r,k:r?q.k/r:0}
}
function stripSlices(q,extra=[],fn=null,eps=1e-10){
 const sort=q.map(v=>v[1]).concat(extra).sort((a,b)=>a-b);
 let cuts=[sort[0]],pieces=[];
 for(let v of sort)if(v-cuts.at(-1)>eps)cuts.push(v);
 for(let j=1;j<cuts.length;j++){
    const a=cuts[j-1],b=cuts[j],mid=(a+b)/2,x=[];
    for(let i=0;i<q.length;i++){
       let p=q[i],r=next(q,i);
       if((p[1]>mid)!==(r[1]>mid)){
          const c=(r[0]-p[0])/(r[1]-p[1]),f=t=>p[0]+c*(t-p[1]);
          x.push([f(mid),f(a),f(b),i]);
       }
    }
    x.sort((p,r)=>p[0]-r[0]);
    for(let k=0;k<x.length;k+=2){
       const u=x[k],v=x[k+1];
       const slice={a,b,la:u[1],lb:u[2],ra:v[1],rb:v[2],left:u[3],right:v[3]};
       if(fn)fn(slice);else pieces.push(slice);
    }
 }
 return pieces;
}
function rayLoop(ring,angles,sideFn){
 for(let i=0;i<ring.length;i++){
   const p=ring[i],q=next(ring,i),u=dm(q,p);
   let c=[0];
   for(let a of angles){
      const e=dir(a),t=cp(p,e)/cp(e,u);
      if(t>1e-9&&t<1-1e-9&&dp2(xy(p,q,t),e)>0)c.push(t);
   }
   c.push(1);c.sort((a,b)=>a-b);
   for(let j=1;j<c.length;j++)if(c[j]-c[j-1]>1e-12)sideFn(xy(p,q,c[j-1]),xy(p,q,c[j]),i)
 }
}
function shapeMesh(state,n=54){
 const {H,arms,K}=state,faces=[],rim=[];
 const flags=K.sides.flatMap(S=>[S.first.at(-1)]);
 const {a,b}=H.o;
 const angles=[0,PI];
 for(let j=1;j<=n;j++)angles.push(a*j/n,-a*j/n,PI-b*j/n,-PI+b*j/n);
 const face=(P,Q,R,edge=0)=>{
   if(abs(cp(dm(P.xy,R.xy),dm(Q.xy,R.xy)))>1e-12)faces.push([P,Q,R,edge]);
   if(edge&1)rim.push([Q,R]);
   if(edge&2)rim.push([R,P]);
   if(edge&4)rim.push([P,Q]);
 };
 rayLoop(K.inner,angles,(p,q,j)=>{
   const i=p[1]+q[1]<0?1:0,c=conePoint(H,p,i),e=conePoint(H,q,i);
   const o={p:V0,xy:[0,0],n:V0,k:0,u:0,v:0,part:0};
   c.radial=e.radial=true;
   face(o,c,e,flags.includes(K.inner[j])?0:1);
 });
 for(let i=0;i<2;i++){
   const arm=arms[i],s=K.sides[i];
   const h=max(...s.chart.map(v=>v[1])),d=min(h,arm.tail);
   const k=ceil(n*2*d/arm.tail);
   for(let j=1;j<s.chart.length;j++){
      let p=s.chart[j-1],q=s.chart[j];
      if(abs(p[1]-q[1])<1e-10)rim.push([arm.point(...p),arm.point(...q)]);
   }
   stripSlices(s.chart,arr(k,j=>d*(j+1)/k),({a,b,la,lb,ra,rb})=>{
     const p=arm.row(a),q=arm.row(b);
     const A=arm.point(la,a,p),B=arm.point(ra,a,p),C=arm.point(rb,b,q),D=arm.point(lb,b,q);
     for(let v of [A,B,C,D])v.k=p.k;
     face(A,B,C,1);
     face(A,C,D,2);
   });
 }
 return {faces,rim,state};
}

const designs=[
{"name":"翻影","from":"9","axis":[89,118],"a":0.29,"b":0.37,"g":1.23,"tilt":-0.28,"twist":0,"flip":1,"points":[[153.789818,0],[163.240026,17.249243],[172.261518,45.55757],[175.077593,74.620335],[176.686176,116.436698],[174.397731,155.023494],[172.244402,186.225361],[171.859972,189.6807],[163.362143,232.121099],[115.469801,312.52573],[66.959951,373.206063],[37.224288,413.733446],[30.955615,422.288251],[26.711093,427.464152],[19.952959,428.315133],[2.46245,427.763694],[-31.662146,421.456863],[-79.183167,409.525434],[-118.217819,399.918893],[-161.398628,389.121806],[-155.051034,362.789435],[-143.611467,324.818588],[-130.484289,292.34359],[-119.578957,265.899443],[-107.505235,242.512961],[-106.993679,233.121273],[-92.450243,207.651871],[-69.150288,155.645365],[-60.046945,106.905573],[-58.603377,89.376954],[-57.711602,40.636415],[-69.731602,-27.267638],[-87.147213,-70.092705],[-110.368551,-103.574094],[-146.84996,-148.927471],[-127.589038,-154.157855],[-71.786629,-170.486841],[3.99724,-191.087206],[76.607753,-225.147442],[96.972054,-225.641391],[119.647668,-238.458092],[150.312646,-257.02718],[173.311081,-277.543168],[192.68873,-300.813474],[196.086345,-306.208286],[183.090936,-323.754678],[166.747785,-345.170608],[155.102258,-359.753954],[172.482157,-373.800434],[180.726181,-383.709323],[187.746532,-396.575412],[193.377303,-410.991654],[194.507513,-427.244258],[203.90276,-413.579093],[208.963356,-403.157337],[213.028497,-384.293294],[216.295245,-351.990743],[219.033113,-321.870316],[228.05465,-281.411392],[254.006049,-229.45035],[262.836328,-190.344337],[258.519749,-165.920131],[257.433664,-163.496821],[250.498254,-148.519334],[239.678295,-122.249105],[225.757601,-93.202756],[208.2744,-62.851293],[194.546793,-42.971528],[172.715595,-20.619598]],"arms":[{"join":7,"end":28,"radius":119.8769,"direction":1,"stop":322.954374},{"join":35,"end":62,"radius":53.134619,"direction":1,"stop":149.480913}],"cut":true,"sep":[17,48]},
{"name":"折页","from":"","axis":[89,118],"a":0.29,"b":0.37,"g":0.66,"tilt":0.48,"twist":-0.81,"flip":1,"points":[[160,0],[160,193.8],[160,360],[-280,360],[-280,114.6],[-280,-157],[-280,-340],[160,-340],[160,-201]],"arms":[{"join":1,"end":4,"radius":90,"direction":1,"stop":213.6283},{"join":5,"end":8,"radius":105,"direction":-1,"stop":245.567826}],"cut":false,"sep":[36,46]},
{"name":"双檐","from":"","axis":[0,1],"a":0.29,"b":0.37,"g":1.12,"tilt":0.72,"twist":-0.24,"flip":1,"points":[[220,0],[220,187.2],[220,220],[-220,220],[-220,94.8],[-220,-121.04],[-220,-220],[220,-220],[220,-128.96]],"arms":[{"join":1,"end":4,"radius":42,"direction":1,"stop":125.349547},{"join":5,"end":8,"radius":40,"direction":1,"stop":117.286126}],"cut":false,"sep":[36,46]},
{"name":"回书","from":"","axis":[0,1],"a":0.29,"b":0.37,"g":1.02,"tilt":0.66,"twist":-0.47,"flip":1,"points":[[74,0],[74,99.8],[74,420],[-366,420],[-366,231.8],[-366,-181.32],[-366,-430],[74,-430],[74,-172.52]],"arms":[{"join":1,"end":4,"radius":94,"direction":1,"stop":259.216301},{"join":5,"end":8,"radius":92,"direction":-1,"stop":240.855437}],"cut":false,"sep":[36,46]}
];
if(typeof module!=='undefined')module.exports={
 designs,prepare,folded,shapeMesh,conePoint,conic,basis,sector,regular,tangentTurn,planeTurn,trackRoll,stripSlices,area,next,intersects,
 v:{add,sub,scale,cross,dot,norm,unit,dp2,un,dm,ds,dp,cp,ln,mul,tr,toP,of2,xy,dir,rot,twist,arr,rad,PI,frame,spin,clamp,flipSide}
};
