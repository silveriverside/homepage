const Sheet=(()=>{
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
const designs=[
 {
  "name": "翻领",
  "en": "Movement",
  "A": 4.95,
  "m": -0.10343434343434343,
  "b": 0.43522919191919196,
  "k": 5.98,
  "tilt": 0,
  "cam": [4.1,3,0.8],
  "alt": [85.1,3,0]
 },
 {
  "name": "起角",
  "en": "Opening",
  "A": 1.515,
  "m": -0.924,
  "b": 0.893,
  "tilt": -5.63,
  "k": 4.07,
  "cam": [166,-12.7,-3.1]
 },
 {
  "name": "回湾",
  "en": "Change",
  "A": 3.4,
  "m": 0.067,
  "b": 0.168,
  "tilt": -16.7,
  "k": 2.715,
  "cam": [-32.7,32.6,83.5]
 },
 {
  "name": "内卷",
  "en": "Inner Spiral",
  "A": 4.13,
  "m": -0.229,
  "b": -0.166,
  "tilt": 8.48,
  "k": 9.27,
  "cam": [-19.4,-22.3,-4.8]
 },
 {
  "name": "潮壳",
  "en": "Ocean",
  "A": 3.55,
  "m": 0.19,
  "b": 0.536,
  "tilt": 9.84,
  "k": 5.99,
  "cam": [-36,57.7,-55.7]
 },
 {
  "name": "先碰角",
  "en": "",
  "A": 1,
  "m": 0,
  "b": -0.45,
  "tilt": 0,
  "k": 6.84,
  "cam": [23,37,-11]
 }
];
const observed=[[[81,214],[93,142],[111,107],[136,88],[157,73],[177,67],[213,76],[252,92],[284,139],[311,178],[324,205],[322,224],[299,281],[274,342],[271,390],[263,395],[233,400],[223,379],[216,392],[199,398],[177,398],[152,391],[153,212]],
 [[515,396],[525,315],[530,259],[531,218],[519,207],[520,172],[532,135],[552,108],[580,89],[610,77],[637,84],[681,103],[718,137],[738,170],[751,200],[696,206],[643,218],[606,231],[618,238],[618,394],[598,405],[542,406]],
 [[115,335],[115,270],[116,255],[126,234],[162,183],[197,132],[206,173],[198,192],[198,206],[201,219],[211,230],[235,240],[224,252],[204,262],[205,310],[177,313],[153,317],[133,324],[118,330]],
 [[539,206],[603,180],[671,156],[727,143],[738,190],[743,246],[742,289],[735,342],[660,349],[603,339],[558,333],[576,294],[576,257],[559,233],[541,230]],
 [[43,365],[55,321],[77,290],[118,238],[166,174],[211,118],[218,112],[237,111],[264,119],[283,137],[305,155],[320,177],[330,219],[330,277],[327,365],[280,359],[221,354],[153,354],[85,357]],
 [[98,292],[80,215],[69,154],[71,124],[80,95],[97,80],[121,66],[150,62],[166,65],[178,89],[219,122],[251,149],[295,185],[321,225],[299,216],[273,222],[257,245],[287,249],[303,265],[325,293],[276,269],[268,276],[259,272],[225,269],[186,282],[135,290]]];
function landmarks(j,alt=false){
 const polygon=observed[j?j+1:+alt];
 if(!polygon)return null;
 const x=polygon.map(q=>q[0]),y=polygon.map(q=>q[1]),h=max(...y)-min(...y),w=max(...x)-min(...x);
 const mid=[min(...x)+.5*w,min(...y)+.5*h];
 return {w:w/h,path:polygon.map(([u,v])=>[(u-mid[0])/h,(mid[1]-v)/h])};
}
function specimen({A,m,b,tilt}){
 return pattern(A,m,b,tilt)
}
// 圆柱区是方片与抛物线下方的交集。最宽水平截线的端点卷过一整圈时相遇。
function chord(P,y){
 const {A,m,b,c,d}=P;
 if(y>b+1e-10)return null;
 const h=sqrt(max(0,2*(b-y)/A));
 let l=m-h,r=m+h;
 for(const [u,v] of [[c,d],[-d,c]]){
    if(abs(u)<1e-12){if(abs(v*y)>.5+1e-9)return null;continue}
    const w=-v*y/u,L=.5/abs(u);
    l=max(l,w-L);r=min(r,w+L);
 }
 return {l,r,width:r-l};
}
function widest(P){
 const {A,b,c,d}=P;
 const cuts=[b,...P.corners.map(q=>q[1]),...P.roots.map(q=>q.y)];
 // 每段宽度为常数 + 斜率 q 乘 y + n*sqrt(2(b-y)/A)。
 // 若一端落在抛物线上，另一端的直线斜率给出唯一可能的内部极大点。
 if(abs(c*d)>1e-13)for(let q of [abs(c/d),abs(d/c)])cuts.push(b-.5/(A*q*q));
 let width=0,y=0,l=0,r=0;
 for(let v of cuts){
    const t=chord(P,v);
    if(t&&t.width>width){({width,l,r}=t);y=v}
 }
 invariant(width>1e-8,'圆柱区没有宽度');
 // 最宽处可能是一整段。两端坐标取等宽截线的临界值。
 const ys=cuts.filter(v=>abs((chord(P,v)?.width||0)-width)<1e-10);
 return {width,y,l,r,start:min(...ys),end:max(...ys),k:tau/width,side:'cyl'};
}
const peval=(a,t)=>a.reduceRight((s,u)=>s*t+u,0);
const psum=(a,b,x=1)=>arr(max(a.length,b.length),i=>(a[i]||0)+x*(b[i]||0));
function prod(a,b){
 let c=new Array(a.length+b.length-1).fill(0);
 a.forEach((x,i)=>b.forEach((y,j)=>c[i+j]+=x*y));return c
}
function rootsIn(poly,lo,hi){
 const a=[...poly],tol=max(1,...a.map(abs))*1e-12;
 while(a.length&&abs(a.at(-1))<tol)a.pop();
 if(a.length<2)return [];
 if(a.length===2){
    const h=-a[0]/a[1];return h>=lo-1e-11&&h<=hi+1e-11?[limit(h,lo,hi)]:[];
 }
 const crit=rootsIn(a.slice(1).map((x,i)=>x*(i+1)),lo,hi);
 const cuts=[lo,...crit,hi],out=cuts.filter(h=>abs(peval(a,h))<tol);
 for(let i=1;i<cuts.length;i++){
    let u=cuts[i-1],v=cuts[i],du=peval(a,u),dv=peval(a,v);
    if(du*dv>=0)continue;
    for(let j=0;j<62;j++){
        const w=.5*(u+v);
        if(du*peval(a,w)<=0)v=w;else u=w;
    }
    out.push(.5*(u+v));
 }
 return out;
}
// 锥面区的两个同位点必须同半径、同 y，且关于 m 对称。令 h=jπ/k，v=B−1。
// 两点回到方片坐标为 (m±(1+v)h, b−Ah²/2 + g(h)v)。
// 方片的四条边给出 q(h)v≤a(h)。区间首次可行时 v=0 或有两个端点重合。
function conePlanes(P,j){
 const {A,b,m,c,d}=P;
 const pol=[];
 for(let [u,w] of [[c,d],[-d,c],[-c,-d],[d,-c]]){
    const a=[.5-u*m-w*b,-abs(u),w*A*.5];
    const q=[w/(2*A),abs(u),-.5*w*A*(1-1/(PI*j)**2)];
    pol.push({a,q});
 }
 return pol;
}
function coneInterval(pol,h){
 let lo=0,hi=Infinity;
 for(let r of pol){
    const a=peval(r.a,h),q=peval(r.q,h);
    if(abs(q)<1e-13){if(a< -1e-10)return null}
    else if(q>0)hi=min(hi,a/q);
    else lo=max(lo,a/q);
 }
 if(hi<lo-2e-9||!Number.isFinite(hi))return null;
 return [lo,max(lo,hi)];
}
function contact(P){
 const base=widest(P);
 let best=base;
 const H=min(P.r-abs(P.m),.5/max(abs(P.c),abs(P.d)));
 if(H<1e-10)return best;
 for(let j=1;j*PI<=H*best.k+1e-10;j++){
    const planes=conePlanes(P,j),h0=j*PI/best.k;
    const events=[H,h0];
    for(let i=0;i<4;i++){
       const {a,q}=planes[i];
       events.push(...rootsIn(a,h0,H),...rootsIn(q,h0,H));
       for(let l=0;l<i;l++){
          const {a:e,q:f}=planes[l];
          events.push(...rootsIn(psum(prod(a,f),prod(e,q),-1),h0,H));
       }
    }
    for(let h of events.sort((a,b)=>b-a)){
       if(h<=0)continue;
       const pair=coneInterval(planes,h);
       if(!pair)continue;
       const k=PI*j/h;
       if(k>=best.k-1e-9)break;
       const B=1+pair[0],t=(B-1)/(2*P.A*k*k);
       const l=P.m-B*h,r=P.m+B*h,y=P.b-.5*P.A*B*h*h+(P.A*P.A+k*k)*t;
       best={k,y,l,r,side:'cone',j,B,width:r-l,base};break;
    }
 }
 return best;
}
// 光滑解用原片坐标求值。只在绘图时沿折痕分片，边界点使用同一个抛物线值。
function mesh(P,density=160,wall=true,align=true){
 const vertices=[],indices=[],sq=(x,y,top,tip=0,ring=0)=>{
    const n=vertices.length/5;vertices.push(x,y,top,tip,ring);return n
 };
 const tri=(a,b,c)=>indices.push(a,b,c);
 const quad=(a,b,c,d)=>{tri(a,b,c);tri(a,c,d)};
 // 预先在首触截线的两端加列，即使画面较小也能使两条母线准确对上。
 let segments=0;
 const hits=[];
 if(align){
    const q=contact(P),ends=[q.y];
    if(q.side==='cyl'&&q.end-q.start>1e-9)ends.push(q.start,q.end);
    for(let y of ends){
       const w=q.side==='cyl'?chord(P,y):q;
       hits.push([w.l,y],[w.r,y]);
    }
 }
 const pieces=[];
 for(let h of P.pieces){
    let x0=h.x0;
    for(let [x]of hits.sort((a,b)=>a[0]-b[0]))if(x>x0+1e-7&&x<h.x1-1e-7){
       pieces.push({x0,x1:x,kind:h.kind});x0=x;
    }
    pieces.push({x0,x1:h.x1,kind:h.kind});
 }
 for(let {x0,x1,kind}of pieces){
   const nx=max(1,ceil((x1-x0)*density));
   for(let side of [0,1]){
      if((side&&kind<0)||(!side&&kind>0))continue;
      const ny=side?max(8,ceil(density*.55)):1;
      let last=0;
      for(let j=0;j<=nx;j++){
         const x=j===nx?x1:x0+(x1-x0)*j/nx,[lo,hi]=P.bounds(x),y=limit(P.f(x),lo,hi);
         const begin=side?y:lo,end=side?hi:y,k=vertices.length/5;
         // 圆柱侧母线沿 y，一层足够。锥面侧保留多层跟随母线转向。
         for(let l=0;l<=ny;l++){
            sq(x,begin+(end-begin)*l/ny,side);
            if(j&&l)quad(last+l-1,k+l-1,k+l,last+l);
         }
         last=k;
      }
   }
   segments+=nx;
 }
 const main=indices.length;
 if(wall)for(let k=0;k<4;k++){
    const [x0,y0]=P.corners[k],[x1,y1]=P.corners[(k+1)%4];
    const roots=[0,...P.roots.filter(r=>r.side===k&&r.t>1e-10&&r.t<1-1e-10).map(r=>r.t).sort((a,b)=>a-b),1];
    for(let [x,y]of hits){
       const t=(x-x0)*(x1-x0)+(y-y0)*(y1-y0);
       if(abs((x-x0)*(y1-y0)-(y-y0)*(x1-x0))<1e-8&&t>1e-7&&t<1-1e-7&&!roots.some(h=>abs(h-t)<1e-7))roots.push(t);
    }
    roots.sort((a,b)=>a-b);
    for(let j=1;j<roots.length;j++){
       const u=roots[j-1],v=roots[j],mid=(u+v)/2;
       const side=+(y0+(y1-y0)*mid>P.f(x0+(x1-x0)*mid));
       const n=max(1,ceil(density*(v-u))),nr=10;
       let b=0;
       for(let i=0;i<=n;i++){
         const f=u+(v-u)*i/n,a=vertices.length/5;
         for(let h=0;h<=nr;h++){
             sq(x0+f*(x1-x0),y0+f*(y1-y0),side,k+1,h*tau/nr);
             if(i&&h)quad(b+h-1,a+h-1,a+h,b+h);
         }
         b=a;
       }
    }
 }
 return {data:new Float32Array(vertices),idx:new Uint32Array(indices),main,segments};
}
function extents(P,k,cam,detail=104){
 let a=[Infinity,Infinity,Infinity],z=a.map(v=>-v);
 function take(x,y,top){
    const x3=point(P,x,y,k,top);
    for(let j=0;j<3;j++){let u=dot(x3,cam[j]);a[j]=min(a[j],u);z[j]=max(z[j],u)}
 }
 for(let {x0,x1,kind}of P.pieces){
   const n=max(3,ceil((x1-x0)*detail));
   for(let j=0;j<=n;j++){
      const x=x0+(x1-x0)*j/n,[lo,hi]=P.bounds(x);
      take(x,lo);take(x,hi);
      if(!kind)take(x,P.f(x),false);
   }
 }
 const span=sub(z,a),center=mul(tr(cam),scale(add(z,a),.5));
 return {a,z,span,center};
}
return {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,pattern,foot,point,fields,widthPhase,designs,landmarks,specimen,chord,widest,conePlanes,coneInterval,contact,mesh,extents};
})();
if(typeof module!=='undefined')module.exports=Sheet;
