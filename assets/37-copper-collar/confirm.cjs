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

// 另一条积分路径。保留同一积分点与质量弧长表，独立计算张量、切线、屈服投影和力。
// 以瞬时力推进速度 Verlet，在两次半步之间正好解线性阻尼。无撞击，专查松手后的长尾。
function verlet(M,id,{drag=1.06,rate=2,span=24,save=false,goal=null}={}){
 const {map,omega,d,P,Q}=M,A=P.A;
 const law=laws[id],h=1+law.H,c=drag*omega;
 const N=Q.nodes.length,p=new Float64Array(3*N);
 function update(k){
    let f=0;
    const a=A*A,t=k*k/(a+k*k),dt=2*k*a/((a+k*k)*(a+k*k));
    for(let i=0;i<N;i++){
       const z=Q.nodes[i],l=3*i;
       let x=0,y=0,u=0,dx=0,dy=0,du=0;
       if(z.side===2){
          const m=hypot(1/A,z.x-P.m);
          x=-2*atan(m*k);dx=-2*m/(1+(m*k)**2);
       }else if(!z.side){
          x=k;dx=1;
       }else{
          // 用 B²−(1+r t)B−j t=0 的正根，直接作隐式微分。
          const r=2*A*(z.y-P.b),j=(A*(z.x-P.m))**2,g=1+r*t;
          const H=hypot(g,2*sqrt(j*t)),B=(g+H)/2,Bd=dt*(r*B+j)/H;
          const s=A*(P.m-z.x)/B,sd=-s*Bd/B;
          const R=1/(1+s*s*t),Rd=-R*R*(s*s*dt+2*s*sd*t);
          const ax=2*R-1,ay=2*t*s*R,b=-k/B;
          const axd=2*Rd,ayd=2*((t*sd+dt*s)*R+t*s*Rd),bd=-(1+b*Bd)/B;
          x=b*ax*ax;y=b*ax*ay;u=b*ay*ay;
          dx=bd*ax*ax+2*b*ax*axd;dy=bd*ax*ay+b*(axd*ay+ax*ayd);du=bd*ay*ay+2*b*ay*ayd;
       }
       // 独立用 (xx,xy,yy) 存储对称张量，对角线外的分量显式计两次。
       const cap=z.side===2?law.hinge:law.yield;
       const X=x-h*p[l],Y=y-h*p[l+1],Z=u-h*p[l+2],L=X*X+2*Y*Y+Z*Z;
       if(L>cap*cap){
          const a=cap/sqrt(L);
          p[l]=(x-a*X)/h;p[l+1]=(y-a*Y)/h;p[l+2]=(u-a*Z)/h;
       }
       f+=z.w*(z.side===2?kl:kb)*((x-p[l])*dx+2*(y-p[l+1])*dy+(u-p[l+2])*du);
    }
    return f/map.rate(k);
 }
 const kAim=goal??d.k,n=ceil(217*rate);
 let k=kAim,z=map.s(k),v=0,F=0;
 // 按 k 均分重走单调加载，随后以另一组时间步松开。
 for(let j=1;j<=n;j++)F=update(k*j/n);
 const nFree=ceil(max(span/.029,span/omega/.0095)*rate);
 const dt=span/omega/nFree,visc=exp(-.5*dt*c);
 const nodes=save?[[0,k,0]]:null;
 let low=k;
 for(let j=1;j<=nFree;j++){
    v=(v-.5*dt*F)*visc;
    z+=v*dt;
    invariant(abs(z)<map.total,'交叉计算只适用于未碰止挡路径');
    k=map.k(z);low=min(low,k);
    F=update(k);
    v=v*visc-.5*dt*F;
    if(save)nodes.push([j*dt,k,v]);
 }
 return {nodes,k,low,v,F,p};
}
const metricsData=[],timeData=[],coeffs=[],frames=[];
const A=process.argv.find(s=>s.startsWith('--sample='));
for(let [i,d]of designs.entries()){
 if(A&&+A.split('=')[1]!==i)continue;
 const lo=model(d,14,320),mid=model(d,22,640),hi=model(d,30,960);
 const {P,Q,map}=mid;
 let e0=0,e1=0,e2=0,e3=0,e4=0;
 for(let j=0;j<=40;j++){
    let k=mid.stop.k*(j+.277)/41;
    const h=2e-6;
    const b0=bends(Q,k,new Float64Array(3*Q.nodes.length));
    let alt=0;
    for(let l=0;l<Q.nodes.length;l++){
       const {x,y,w,side}=Q.nodes[l];
       const {axis:[a,b],curvature:v,angle}=fields(P,x,y,k,!!side);
       let B=side===2?[angle,0,0]:[a*a*v,sqrt(2)*a*b*v,b*b*v];
       for(let q=0;q<3;q++)e0=max(e0,abs(B[q]-b0[3*l+q]));
       if(side===2)continue;
       const du=scale(sub(point(P,x,y,k+h),point(P,x,y,k-h)),.5/h);
       e1=max(e1,norm(sub(du,slopeK(P,x,y,k))));
       alt+=w*dot(du,du);
    }
    e2=max(e2,abs(map.rate(k)**2-alt)/alt);
    e3=max(e3,abs(map.k(map.s(k))-k));
    e4=max(e4,abs(map.rate(k)/hi.map.rate(k)-1));
 }
 const Kref=map.rate(0)**2*mid.omega**2;
 const V=material(Q,0).next(1e-6,true);
 const Ke=2*(V.face+V.line)*1e12;
 assert.ok(e0<1e-10&&e1<1e-8&&e2<1e-5&&e3<1e-10&&abs(Ke-Kref)<1e-8);
 coeffs.push([d.name,Q.nodes.length,e0,e1,e2,e3,e4,abs(Ke-Kref)]);
 console.log('几何与质量',d.name,e0,e1,e2,e3,e4);
 const set=[[0,1.06],[1,1.06],[2,1.06],[3,1.06],[4,1.06]];
 if(i===1)set.push([4,1.12],[4,1.18]);
 for(let [id,drag]of set){
    const span=id===4?(!i?112:40):24;
    const first=simulate(lo,id,{rate:1,span,drag});
    const half=simulate(mid,id,{rate:1,span,drag});
    const main=simulate(mid,id,{rate:2,span,drag});
    const fine=simulate(hi,id,{rate:2,span,drag});
    const alt=verlet(mid,id,{rate:2.6,span,drag,save:true});
    const f=w=>metrics(mid,w);
    let a=f(first),b=f(half),c=f(main),r=f(fine),V=alt.k/main.kAim;
    const rateError=abs(b.ratio-c.ratio),quadError=abs(r.ratio-c.ratio),solver=abs(V-c.ratio);
    let err=0,spread=0;
    for(let j=0;j<=256;j++){
       const q=j/256,k=exactAt(mid,main,main.leave+q*(main.end-main.leave)),t=q*(alt.nodes.length-1);
       let l=floor(t),s=t-l,kA=alt.nodes[l][1]*(1-s)+alt.nodes[min(l+1,alt.nodes.length-1)][1]*s;
       err=max(err,abs(k-kA)/main.kAim);
       const kt=exactAt(mid,half,half.leave+q*(half.end-half.leave));
       spread=max(spread,abs(k-kt)/main.kAim);
    }
    console.log(d.name,id,drag,...[rateError,quadError,solver,err,spread].map(t=>t.toExponential(3)));
    assert.ok(rateError<.005&&quadError<.005&&solver<.005&&err<.02&&spread<.02);
    metricsData.push([d.name,laws[id].name,drag,span,a.ratio,b.ratio,c.ratio,r.ratio,V,rateError,quadError,solver,err,spread]);
 }
 if(i!==0)continue;
 for(let [res,rate,N]of [[12,1,384],[20,2,512],[24,4,768],[30,8,1024]]){
    const M=model(d,res,N);
    for(let jump of [.18,.184,.26]){
       let W=simulate(M,1,{rate,jump,span:2.2}),R=nearEvent(M,W),H=W.hits[0],s=R.spans[0];
       let t0=H?H.time-W.leave:null,t1=s?s[0]-W.leave:null,t2=s?s[1]-W.leave:null;
       timeData.push([res,rate,N,jump,W.hits.length,t0??'',R.gap,t1??'',t2??'',s?s[1]-s[0]:0,W.energyError]);
       assert.ok(W.hits.length===+(jump===.26)&&R.spans.length===+(jump>.18));
    }
 }
}
if(!A){
 table('运动交叉核验',['样片','材料组','阻尼倍率','观察长度θ','粗算终点比例','减少时间步数','基准终点比例','加密积分点','另算力与速度Verlet','终点时间步差','终点空间差','终点算法差','沿途257点算法最大差','沿途257点时间步最大差'],metricsData);
 table('质量核验',['样片','节点数','曲率场误差','位置对k导数误差','质量差分相对误差','弧长反解偏差','弧长导数空间相对差','起始刚度差'],coeffs);
 table('碰撞时间核验',['积分阶数','时间倍率','质量网格','松手速度','碰撞次数','延时','最小缝','近邻起点','近邻终点','时长','能量残差'],timeData);
}
