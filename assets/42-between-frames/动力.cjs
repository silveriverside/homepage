'use strict';
const {designs,v:{add,sub,scale,dot,norm,clamp}}=require('./fold.cjs');
// 连续纸面的惯量。C、L、R 的各行是切比雪夫系数，K 为五个变形量的刚度。
function polynomial(a,t){
  let x=4*t-2,p=0,q=0,g=0,h=0;
  for(let j=a.length-1;j>=1;j--){
    let u=x*p-q+a[j],v=x*g-h+4*p;
    q=p;p=u;h=g;g=v;
  }
  return [.5*x*p-q+a[0],.5*x*g-h+2*p]
}
function metric(model,q){
  function get(A,x){
    const t=[],dt=[];
    for(let row of A){
      const [p,d]=polynomial(row,x);t.push(p);dt.push(d)
    }
    return [t,dt]
  }
  const [[C,D],[L,J],[R,H]]=[get(model.C,q[0]),get(model.L,q[1]),get(model.R,q[2])];
  const w=C.slice(1,4),dw=D.slice(1,4);
  const timesI=(A,[x,y,z])=>[A[0]*x+A[5]*y+A[4]*z,A[5]*x+A[1]*y+A[3]*z,A[4]*x+A[3]*y+A[2]*z];
  const b=(A,w)=>A[6]*w[0]+A[7]*w[1]+A[8]*w[2];
  const Iw=add(timesI(L,w),timesI(R,w));
  // 只存 00、01、02、11、22，12 项恒为零。
  const M=[C[0]+dot(w,Iw),b(L,w),b(R,w),L[9],R[9]];
  const dM=[
    [D[0]+2*dot(dw,Iw),b(L,dw),b(R,dw),0,0],
    [dot(w,timesI(J,w)),b(J,w),0,J[9],0],
    [dot(w,timesI(H,w)),0,b(H,w),0,H[9]]
  ];
  return {M,dM,y:[C[4],C[5],C[6],q[1],q[2]],dy:[D[4],D[5],D[6],1,1]}
}
function momentum(M,v){
  return [M[0]*v[0]+M[1]*v[1]+M[2]*v[2],M[1]*v[0]+M[3]*v[1],M[2]*v[0]+M[4]*v[2]]
}
function solveArrow(M,t,pin=0){
  const l=pin&2?0:1/M[3],r=pin&4?0:1/M[4];
  const s=M[0]-M[1]*M[1]*l-M[2]*M[2]*r;
  if(!(s>0&&M[3]>0&&M[4]>0))throw Error('非正定惯量');
  const a=pin&1?0:(t[0]-M[1]*t[1]*l-M[2]*t[2]*r)/s;
  return [a,(t[1]-M[1]*a)*l,(t[2]-M[2]*a)*r]
}

// 五个弹性变形，一组平衡弹簧和一组带内变量的松弛弹簧并联。
function law(K,c,F,v,m){
  let W=0,Q=0,strain=[0,0,0],memory=[],direct=[0,0,0],k=[0,0,0];
  for(let j=0;j<5;j++){
    let i=j<3?0:j-2,p=K[j],a=F.y[j],e=a-m[j],h=F.dy[j],u=h*v[i];
    W+=.5*p*((1-c.share)*a*a+c.share*e*e);
    Q+=p*(c.share*e*e/c.tau+c.rate*u*u);
    strain[i]+=p*h*(a-c.share*m[j]);
    memory.push(e/c.tau);
    direct[i]+=p*h*u*c.rate;k[i]+=p*h*h;
  }
  return {W,Q,strain,memory,direct,k}
}
// state = 三项幅度、三项速度、五个记忆变量、耗散、外功。
function evaluate(model,c,state,pin=0,acc=null){
  const q=state.slice(0,3),v=state.slice(3,6),m=state.slice(6,11);
  const F=metric(model,q),{M,dM}=F,p=momentum(M,v);
  const {W,Q,strain,memory,direct,k}=law(model.K,c,F,v,m);
  let rhs=scale(add(strain,add(direct,scale(p,c.drag))),-1);
  const kinetic=.5*dot(p,v);
  let loss=Q+2*c.drag*kinetic;
  for(let i=0;i<3;i++){
    const b=momentum(dM[i],v);
    rhs[i]+=.5*dot(v,b);
    for(let j=0;j<3;j++)rhs[j]-=v[i]*b[j]
  }
  const dv=acc||solveArrow(M,rhs,pin),tau=sub(momentum(M,dv),rhs);
  return {ds:[...v,...dv,...memory,loss,dot(tau,v)],M,k,rhs,tau,dv,kinetic,W,E:kinetic+W,loss}
}
function pattern(c){
  if(c.times)return c.times;
  return c.order===0?[[0,.42],[.38,.77],[.63,1]]:
              c.order===1?[[.58,1],[.23,.62],[0,.37]]:
              [[0,1],[0,1],[0,1]];
}
function grip(c,t){
  const T=c.T,A=c.amp,times=pattern(c);
  let q=[],v=[],a=[];
  for(let [r,s] of times){
    const d=T*(s-r),u=t>=s*T?1:t<=r*T?0:clamp((t-r*T)/d),w=1-u;
    q.push(A*u*u*u*(1+w*(3+6*w)));
    v.push(30*A*u*u*w*w/d);
    a.push(60*A*u*w*(1-2*u)/(d*d));
  }
  return {q,v,a}
}
function rk4(step,t,s,h){
  const shift=(a,k)=>s.map((x,i)=>x+k*a[i]);
  const l=step(t,s),m=step(t+h/2,shift(l,h/2)),n=step(t+h/2,shift(m,h/2)),p=step(t+h,shift(n,h));
  return s.map((x,i)=>x+h*(l[i]+2*m[i]+2*n[i]+p[i])/6)
}
function held(model,c){
  function E(t,X){
    const {q,v,a}=grip(c,t);
    return evaluate(model,c,[...q,...v,...X],0,a)
  }
  const step=(t,X)=>E(t,X).ds.slice(6);
  const cuts=pattern(c).flat().map(x=>x*c.T).sort((a,b)=>a-b);
  function advance(t,S,h){
    const end=t+h;
    for(let r of cuts)if(r>t+1e-13&&r<end-1e-13){
      S=rk4(step,t,S,r-t);t=r
    }
    return rk4(step,t,S,end-t)
  }
  function full(t,X){const {q,v}=grip(c,t);return [...q,...v,...X]}
  return {E,advance,full}
}
function finish(model,c,n=300){
  const H=held(model,c);
  let X=Array(7).fill(0),h=c.T/n;
  for(let j=0;j<n;j++)X=H.advance(j*h,X,h);
  return H.full(c.T,X)
}
function config(order=0,amp=.72,share=.58){
  return {T:.54,order,amp,share,tau:.26,rate:.01,drag:18}
}

// 成形时分别对三处施加位移约束。松手之后，最多保留一处静止的约束。
function experiment(model,c=config(),pin=0,h=.0005,decimate=4){
  const H=held(model,c),n=Math.round(c.T/h),m=Math.round(.72/h);
  if(Math.abs(n*h-c.T)>1e-10||Math.abs(m*h-.72)>1e-10||n%decimate||m%decimate)throw Error('采样网格');
  const trail=[],step=(t,Y)=>evaluate(model,c,Y,pin).ds;
  let drift=0,low=1,high=0,peak=[0,0,0],when=[0,0,0],pre=0;
  function push(t,Y,Z){
    const q=Y.slice(0,3);
    trail.push({t,q,v:Y.slice(3,6),k:Z.kinetic,W:Z.W,loss:Y[11],work:Y[12],tau:Z.tau});
  }
  let X=Array(7).fill(0);
  for(let i=0;i<n;i++){
    const t=i*h;
    if(i%decimate===0){
      const Z=H.E(t,X);push(t,H.full(t,X),Z);
      pre=Math.max(pre,Math.abs(Z.E+X[5]-X[6]));
    }
    X=H.advance(t,X,h);
  }
  const start=H.full(c.T,X),Z0=evaluate(model,c,start,pin);
  let Y=start;
  for(let i=0;i<=m;i++){
    const t=i*h;
    if(i%decimate===0){
      const Z=evaluate(model,c,Y,pin);
      push(c.T+t,Y,Z);
      drift=Math.max(drift,Math.abs(Z.E+Y[11]-Y[12]));
    }
    for(let j=0;j<3;j++){
      low=Math.min(low,Y[j]);high=Math.max(high,Y[j]);
      if(peak[j]<Y[j]){peak[j]=Y[j];when[j]=t}
    }
    if(i<m)Y=rk4(step,t,Y,h)
  }
  if(!(low>0&&high<1))throw Error('松手轨迹越出检查范围');
  return {trail,start,end:Y,Z0,drift,pre,low,high,peak,when,pin,c}
}
function fromTrial(run,t){
  const tr=run.trail,s=clamp(t)*(tr.length-1),j=Math.min(tr.length-2,Math.floor(s)),a=s-j;
  const x=tr[j],y=tr[j+1],blend=k=>x[k]*(1-a)+y[k]*a;
  return {t:blend('t'),q:x.q.map((p,i)=>(1-a)*p+a*y.q[i]),k:blend('k'),W:blend('W'),loss:blend('loss'),work:blend('work')}
}

// 每处用同样长的时间，动作之间只有停顿。改变停顿位置，同时配平末态储能。
const pauses={0:[0,2,1,2],1:[0,1,2,1],2:[2,0,1,0],3:[2,1,0,1]};
function pausePair(model,id,base=config()){
  const [a,b,c,probe]=pauses[id],f=.12,start=.25,later=.8;
  const X=finish(model,{...base,T:f,order:2},240);
  const Y=metric(model,X).y,U=[0,0,0];
  for(let i=0;i<5;i++)U[Math.max(0,i-2)]+=.5*model.K[i]*base.share*(Y[i]-X[i+6])**2;
  const r=x=>Math.exp(2*(x-1)/base.tau);
  const last=1+.5*base.tau*Math.log(1+U[b]*(r(start)-r(later))/U[c]);
  if(!(last>later+f&&last<1))throw Error('停顿时间不足');
  function trial(z,g){
    let times=[];
    times[a]=[0,f];times[b]=[z-f,z];times[c]=[g-f,g];
    return {...base,T:1,times,probe}
  }
  return [trial(start,1),trial(later,last)]
}
module.exports={polynomial,metric,momentum,solveArrow,law,evaluate,pattern,grip,rk4,held,finish,config,experiment,fromTrial,pauses,pausePair};
