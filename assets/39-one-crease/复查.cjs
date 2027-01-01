'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,acos,asin,log,tan,sign,mixed,mix,wrap,clip01,smooth,softer,I,step,turn,band,normProfile,magnitude,half,ray,pair,openHalf,pattern,prepared,boundary,material,stableEnd,precursor,blendBand,prepare,motion,nodes,weights,radialGrid,integra,bending,outlineArea,designs}=require('./paper.cjs');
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

// 投影方向在 xz 平面，单位法线在小圆上，逐段求点积最小值。
function normalFloor(piece,v){
 let low=1;
 for(const r of piece.segments){
    let a=r.h*dot(v,r.axis),x=-r.k*r.h*dot(v,r.E),y=-r.k*r.h*dot(v,r.T);
    const s=wrap(atan2(-y,-x));
    low=min(low,dot(v,r.N),a+x*cos(r.angle)+y*sin(r.angle));
    if(s<=r.angle+1e-11)low=min(low,a-hypot(x,y));
 }
 return low;
}
function l1(p){let s=0,u=0;for(let [x,v]of p){u+=(x-s)*abs(v);s=x}return u}
function between(p,q){return l1(p.map(([s,k],j)=>[s,k-q[j][1]]))}
// p(s) 是扇区的曲率权重，k(s) = a p(s)。从 (u,t,n)=(ex,ey,ez) 出发走 π。
// ε 为一次中心估计的浮点余量。以有限差分求导，截断误差另计。
// 由正交演化得 |δU|≤∫|δk|，|∂aU|≤W，|∂aaU|≤W²。W=∫|p|。
// G=(U+ex)/a=∫[0,1] ∂aU(λa) dλ 保持有界。归一化的方向就是 Z。
function checkHalf(g,j){
 const ang=g.axis[j]*rad,v=[sin(ang),0,cos(ang)],ca=cos(ang),sa=abs(sin(ang));
 const epsilon=2e-7,h=1e-6;
 const data={boxes:0,depth:0,normal:1,deriv:1,top:1,side:j};
 const record=(d,n,m=1,z=1)=>{
   data.boxes++;data.depth=max(data.depth,d);data.normal=min(data.normal,n);
   data.deriv=min(data.deriv,m);data.top=min(data.top,z);
 };
 function box(initial){
    const Q=initial?t=>blendBand(g,j,t):()=>g.profiles[j].map(([x,k])=>[x,k*g.amps[j]]);
    const V=between(Q(0),Q(1)),upper=initial?1.08:1;
    const target=sin(g.top*rad/2);
    function visit(a,b,t0,t1,count){
       const r=.5*(a+b),s=.5*(t0+t1),ar=r-a,tr=s-t0;
       const P=Q(s),W=max(l1(Q(t0)),l1(Q(t1))),part=half(P,r,1);
       const B=turn(P,r).U,dp=scale(sub(turn(P,r+h).U,turn(P,r-h).U),.5/h);
       const Xn=norm(sub(I[0],B)),Zn=norm(add(I[0],B));
       const dU=ar*W+b*tr*V,dG=.5*W*W*ar+V*tr*(1+.5*b*W);
       const dZ=min(2,2*dG*r/Zn),dX=min(2,2*dU/Xn);
       const dD=W*W*(ar+.5*h)+tr*V*(1+b*W);
       const F=normalFloor(part,v),D=.5*dot(dp,part.H[2]);
       const bD=D-.5*(dD+W*dZ)-epsilon;
       const bN=F-dU-dZ*ca-dX*sa-epsilon;
       const bT=(initial&&b===upper)?turn(P,upper).m-target-.5*upper*tr*V-epsilon:1;
       if(min(bD,bN,bT,Xn-dU,Zn/r-dG)>1e-5){
          record(count,bN,bD,bT);return;
       }
       if(count>35||D<0||F<0)throw Error(g.name+' 第 '+j+' 半片的连续性需要复查 '+JSON.stringify({a,b,t0,t1,D,F,bN,bD,bT}));
       if(W*ar>(.7+b)*tr*V){
          visit(a,r,t0,t1,count+1);visit(r,b,t0,t1,count+1);
       }else{
          visit(a,b,t0,s,count+1);visit(a,b,s,t1,count+1);
       }
    }
    visit(0,upper,0,initial?1:0,0)
 }
 box(true);box(false);

 // 弯点萌生时 U+ex 只有二阶。用二、三阶导数界分别处理过渡区和起点。
 const C=g.endA,P=sqrt(4*C*tan(15*rad)/(4-PI));
 const w1=PI*(2*C+P),w2=PI*(2*C+2*P),L=w1*w1+w2;
 const tail=1e-3;
 const first=ca*cos(15*rad)-w1*tail-sa*L*tail*tail/2
     -ca*(w1**3+3*w1*w2)*tail/(6*C)-epsilon;
 invariant(first>.01,'初始展开的锥面法向未通过');record(0,first);
 function launch(a,b,d){
    const q=.5*(a+b),z=q-a;
    const p=P*q*(1-q),c=C*q*q,U=stableEnd(c,p);
    const part=half([[PI/2,c+p],[PI,c-p]],1,1,0,U),f=normalFloor(part,v);
    const D=min(w1,L*b)*z,Xn=norm(sub(I[0],U)),Zn=norm(add(I[0],U));
    const low=f-w1*z-2*D*(ca/Zn+sa/Xn)-epsilon;
    if(min(low,Xn-D)>1e-5&&Zn>D){record(d,low);return}
    invariant(d<32,'转折初段需要继续细分');launch(a,q,d+1);launch(q,b,d+1);
 }
 launch(tail,1,0);
 return data;
}
function boundChecks(){
 return designs.map((d,i)=>{
    const g=prepare(d);
    return [checkHalf(g,0),checkHalf(g,1)];
 });
}

// 对称扇区的另一种求解。L 是半宽，T 为小圆上的半圆心角。
// 直段与小圆相切，所以两折线端点的半弦长
// d = cos(L) cos(T) + L sin(L) sin(T)/T 。
function symmetric(L,B){
 let a=L,b=PI,d=cos(B/2);
 let chord=t=>cos(L)*cos(t)+L*sin(L)*sin(t)/t;
 invariant(chord(a)>=d-1e-12&&chord(b)<=d+1e-12,'不在第一支');
 for(let j=0;j<50;j++){
    let t=.5*(a+b);
    if(chord(t)>d)a=t;else b=t;
 }
 let T=(a+b)*.5,K=(T/L)**2-1;
 let DL=-sin(L)*cos(T)+(sin(L)+L*cos(L))*sin(T)/T,DT=-cos(L)*sin(T)+L*sin(L)*(T*cos(T)-sin(T))/(T*T);
 let derivative=2*T/(L*L)*(-DL/DT-T/L);
 return {T,K,derivative};
}
function arcCost(p,deg=90,r=.00625,density=2){
 let L=PI*.5*p,{T,K,derivative}=symmetric(L,deg*rad);
 const f=x=>log(.5/(r*max(cos(x),sin(x))));
 function integrate(a,b){
    let h=(b-a)/2/density,S=0;
    for(let i=0;i<density;i++)for(let j=0;j<4;j++){
       let t=a+h*(2*i+1);S+=h*weights[j]*(f(t+h*nodes[j])+f(t-h*nodes[j]));
    }
    return S;
 }
 let w=L>PI/4?integrate(0,PI/4)+integrate(PI/4,L):integrate(0,L);
 return {p,deg,r,K,T,E:2*K*w,slope:PI*(K*f(L)+derivative*w)};
}
function minimum(deg=90,r=.00625,density=2){
 let lo=.01,hi=1;
 for(let i=0;i<42;i++){
   let x=(lo+hi)*.5;
   if(arcCost(x,deg,r,density).slope>0)hi=x;else lo=x;
 }
 return arcCost((lo+hi)*.5,deg,r,density);
}
// 镜像分布只算到半圈中间。对称面法向是中点切向量，弦长的一半为 -t_x。
// 在每个小扇区内保持常曲率。用一维积分精确到空间加密误差。
function optimized(n=12,deg=90,core=.00625){
 const d=cos(deg*rad*.5),h=PI/(2*n);
 const profile=arr(n,i=>[(i+1)*h,1]);
 const g=prepared({beta:90,phi:0,bands:[[0,1]]});
 const p0=radialGrid(g,[...profile,[PI,0]],1).slice(0,n);
 const w=p0.map(({W,J})=>J-W*log(core));
 const tri=(v,k)=>{
    const [u,t,m]=v,r=1/sqrt(1+k*k),z=h/r,dx=(1-cos(z))*r*r,dy=sin(z)*r;
    return [u+dx*(k*m-u)+dy*t,t*cos(z)+dy*(k*m-u),m+k*dx*(u-k*m)-k*dy*t]
 };
 const target=a=>{
    let v=[1,0,0];for(let k of a)v=tri(v,k);
    return d+v[1];
 };
 const project=a=>{
    let l=0,r=1;
    while(target(a.map(k=>r*k))<0){r*=1.2;invariant(r<8,'放大范围')}
    for(let j=0;j<48;j++){
       let m=(l+r)*.5;
       if(target(a.map(k=>m*k))>0)r=m;else l=m;
    }
    return a.map(k=>k*.5*(l+r));
 };
 const gradient=a=>{
    const eps=.00008;
    let cur=[1,0,0],x=a.map(k=>{let c=cur;cur=tri(cur,k);return c}),v=[0,1,0],z=arr(n,()=>0);
    for(let i=n-1;i>=0;i--){
       const k=a[i];
       z[i]=dot(v,sub(tri(x[i],k+eps),tri(x[i],k-eps)))/(.00016);
       v=I.map(q=>dot(v,tri(q,k)));
    }
    return z;
 };
 let a=project(w.map((s,i)=>sin((i+.5)*h)*h/s*4)),res=10,it=0;
 for(;it<130;it++){
    const b=project(gradient(a).map((q,i)=>q/w[i]*4));
    res=max(...a.map((k,i)=>abs(k-b[i])));
    if(res<1e-9)break;
    a=project(a.map((k,i)=>mix(k,b[i],.8)));
 }
 const z=gradient(a);
 const lam=2*w[0]*a[0]/z[0];
 const KKT=max(...a.map((k,i)=>abs(2*w[i]*k-lam*z[i])/h));
 const E=a.reduce((s,k,i)=>s+2*k*k*w[i],0);
 const bands=[[...a,...a.slice().reverse()].map((x,i)=>[(i+1)/(2*n),x])];
 return {n,deg,E,KKT,res,it,goal:target(a),bands};
}
const digits=(x,n=8)=>+x.toFixed(n);
const pairs=boundChecks(),p0=.00625;
const interval=[],press=[],properties=[],errors=[],curves=[],guides=[];
let maxHere=0,count=0,maxFrame=0;
for(let [i,d]of designs.entries()){
 const g=prepare(d);
 const final=motion(g,1);
 let maxArea=0,maxFold=0,maxOrthogonal=0,maxMid=0,maxRadius=0;
 for(let j=0;j<2;j++){
    const s=pairs[i][j];
    interval.push([d.name,j?'负':'正',d.axis[j],s.boxes,s.depth,digits(s.normal,10),digits(s.deriv,10),digits(s.top,10)]);
    count+=s.boxes;
 }
 const energy=bending(g,final,p0),test=bending(g,final,p0,2);
 const perimeter=g.corners.reduce((s,[x,y],j,A)=>s+hypot(x-A[(j+1)%A.length][0],y-A[(j+1)%A.length][1]),0);
 assert.ok(abs(energy.area-outlineArea(g))<2e-10);
 assert.ok(abs(energy.E-test.E)<5e-9);
 const reduced=bending(g,final,p0*2);
 assert.ok(abs(energy.E-reduced.E-energy.K*log(2))<1e-10);
 properties.push([d.name,d.beta,...final.alpha.map(x=>digits(x/rad,5)),digits(energy.area),digits(perimeter),digits(g.inner),
    ...g.reach.map(e=>digits(e.R)),digits(energy.K),digits(energy.E),digits(reduced.E),digits(energy.top)]);
 let last;
 const normGap=(a,b)=>norm(sub(a,b));
 for(let m=0;m<=1600;m++){
   const s=m/1600,z=motion(g,s);
   maxFold=max(maxFold,z.closure);
   const halves=[z.plus,z.minus];
   for(let p of halves){
      let q=ray(p,PI);
      maxMid=max(maxMid,normGap(q.u,p.U1));
      for(let a of p.segments){
         const l=mix(a.a,a.b,.32);
         const {u,t,n}=ray(p,l),r=scale(cross(u,t),p.side);
         maxOrthogonal=max(maxOrthogonal,abs(norm(u)-1),abs(norm(t)-1),abs(dot(t,u)),normGap(r,n));
         const edge=g.edge(p.side*l);
         maxRadius=max(maxRadius,abs(norm(scale(u,edge.R))-edge.R));
      }
   }
   if(last)maxFrame=max(maxFrame,abs(z.alpha[0]-last.alpha[0]),abs(z.alpha[1]-last.alpha[1]),abs(z.beta-last.beta));
   if(m%40===0){
      const q=bending(g,z);
      maxArea=max(maxArea,abs(q.area-energy.area));
      press.push([d.name,digits(s),digits(z.beta/rad,6),...z.alpha.map(x=>digits(x/rad,6)),digits(q.E),digits(q.K)]);
   }
   last=z;
 }
 const e=[maxFold,maxOrthogonal,maxRadius,maxMid,maxArea];
 assert.ok(max(...e)<2e-9,d.name+' 几何误差超限');
 maxHere=max(maxHere,...e);
 errors.push([d.name,...e.map(x=>+x.toExponential(4))]);
}
table('纸样与转角',['名称','转折量度','正向折角度','反向折角度','面积','周长','内侧保守半径','正向长度','反向长度','对数项系数','核心1比160面能','核心1比80面能','最大绝对球面测地曲率'],properties);
table('分段检查',['名称','半张','投影轴倾角度','子区间数','最大深度','法向余量','导数余量','上端余量'],interval);
table('翻折过程',['名称','动作进度','转折量度','正向折角度','反向折角度','面能','对数项系数'],press);
table('误差记录',['名称','接缝','局部标架','径向长度','起折端点','面积'],errors);
console.log('最大几何差',maxHere,'每步最大转角',maxFrame/rad,'分区合计',count);
assert.ok(maxFrame/rad<.41);

for(let deg of [15,60,90,135,170])for(let core of [.003125,.00625,.0125]){
 const q=minimum(deg,core),check=minimum(deg,core,4);
 let signs=0,prev=-1;
 for(let i=1;i<=1000;i++){
   const z=arcCost(i/1000,deg,core);
   if(prev!==sign(z.slope))signs++;
   prev=sign(z.slope);
 }
 const whole=arcCost(1,deg,core);
 assert.ok(abs(q.p-check.p)<2e-9&&abs(q.E-check.E)<1e-8);
 guides.push([deg,1/core,digits(q.p,10),digits(q.E),digits(whole.E),digits(1-q.E/whole.E),signs]);
}
table('哪段弯曲',['转折量度','核心半径分母','单段占比','驻点面能','全部匀弯面能','相对降低','千点扫过导数变号数'],guides);
for(let j of [8,9,11,14]){
 const g=prepare(designs[j]),p=g.bands[0],U=bending(g,motion(g,1));
 const z=arcCost(p[1]-p[0]);
 assert.ok(abs(U.E-z.E)<2e-9);
}
for(let n of [1,2,4,8,16,32,64,128,256]){
 let solution=optimized(n);
 let {E,KKT,it,bands,res,goal}=solution;
 const g=prepared({beta:90,bands,phi:0}),b=openHalf(g,1);
 const q=bending(g,b);
 assert.ok(abs(E-q.E)<1e-8&&res<2e-9&&KKT<1e-6&&abs(goal)<1e-9);
 curves.push([2*n,digits(q.E,10),digits(b.alpha[0]/rad),it,+KKT.toExponential(5),+goal.toExponential(5)]);
 if(n===2||n===8)assert.equal(JSON.stringify(designs[n===2?15:16].bands[0].map(r=>r[1])),JSON.stringify(bands[0].map(r=>digits(r[1]))));
}
table('多段降低',['半张的扇区数','面能','折痕角度','迭代数','驻点残差密度','端点约束残差'],curves);
console.log('几何、折角和弯曲代价复核完成');
