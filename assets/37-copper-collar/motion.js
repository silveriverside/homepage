// 受几何约束的单自由度薄片模型。用 Node 计算运动与收支，浏览器只需播放表和几何函数。
'use strict';
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,pattern,foot,point,fields,widthPhase,designs,landmarks,specimen,chord,widest,conePlanes,coneInterval,contact,mesh,extents}=require('./sheet.js');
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
// 三组无量纲材料实验，另加两组只允许一种留痕的对照。只换屈服与硬化，不把着色器的颜色当作材料测量。
const laws=[
 {name:'全弹性',yield:1e6,hinge:1e6,H:0},
 {name:'易留痕',yield:.45,hinge:.18,H:.045},
 {name:'难留痕',yield:2.1,hinge:.82,H:.15},
 {name:'只留折线',yield:1e6,hinge:.18,H:.045},
 {name:'只留弯面',yield:.45,hinge:1e6,H:.045}
];
const kb=.08,kl=.032,rt2=sqrt(2);
function model(d,res=16,nMass=512){
 const P=specimen(d),stop=contact(P),Q=quadrature(P,res);
 const map=arcMetric(Q,stop.k,nMass);
 const K0=kb+kl*Q.nodes.reduce((s,z)=>s+(z.side===2?z.w*4*(1/(P.A*P.A)+z.r*z.r):0),0);
 const omega=sqrt(K0)/map.speed[0];
 return {d,P,stop,Q,map,omega,K0};
}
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
function material(Q,id=1){
 const law=laws[id],n=3*Q.nodes.length;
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
function simulate(M,law=1,{speed=0,rate=1,drag=1.06,restitution=.23,span=16,capture=false,jump=null,goal=null}={}){
 const {d,stop,Q,map,omega}=M,mat=material(Q,law);
 const launch=!!speed||jump!==null;
 const kAim=goal??(launch?stop.k*.966:d.k),zAim=map.s(kAim);
 const c=drag*omega;
 let z=0,k=0,v=0,t=0,uf=0,ul=0,df=0,dl=0,visc=0,bump=0,work=0;
 let energyError=0,returnError=0,impulse=0,evals=0,count=0,active=0;
 const track=[],hits=[];
 function sample(stage){
    const E=.5*v*v+uf+ul;
    const err=E+df+dl+visc+bump-work;
    energyError=max(energyError,abs(err));
    track.push({stage,t,z,k,v,dk:v/map.rate(k),uf,ul,df,dl,visc,bump,work,count,active,err});
 }
 function commit(stage,t1,k1,z1,v1,driven){
    const a=mat.next(k1,true),dt=t1-t,vm=(z1-z)/dt;
    const inc=a.face+a.line-uf-ul+a.df+a.dl,loss=c*dt*vm*vm;
    returnError=max(returnError,abs(inc-a.work));
    if(driven)work+=.5*(v1*v1-v*v)+a.work+loss;
    visc+=loss;uf=a.face;ul=a.line;df+=a.df;dl+=a.dl;
    t=t1;z=z1;k=k1;v=v1;count=a.count;active=a.active;
    sample(stage);
 }
 sample('flat');
 // 发射速率以无阻尼、同一材料状态直接到止挡所需的单步功为基准。
 // 此处只用于挑选试验条件，实际临界值在轨迹上测量。
 const strokes=ceil(180*rate);
 let scaleV=0;
 if(launch){
    let aux=material(Q,law);
    for(let i=1;i<=strokes;i++)aux.next(kAim*i/strokes,true);
    scaleV=sqrt(2*max(0,aux.next(stop.k).work));
 }
 const tip=jump??(speed*scaleV),press=min(4.5/omega,tip?2*zAim/tip:Infinity);
 for(let j=1;j<=strokes;j++){
    const u=j/strokes,x=u**3*(10+u*(-15+6*u)),dx=30*u**2*(1-u)**2;
    const w=u**3*(-4+u*(7-3*u)),dw=u**2*(-12+u*(28-15*u));
    let K=launch?map.k(x*zAim+press*tip*w):x*kAim;
    let S=map.s(K),V=launch?dx*zAim/press+tip*dw:map.rate(K)*kAim*dx/press;
    commit('roll',press*u,K,S,V,true);
 }
 if(!launch){
    t+=.78/omega;active=0;sample('hold');
 }
 const start=track.length-1,leave=t,begin=capture?mat.state():null;
 const steps=ceil(max(span/.034,span/omega/.012)*rate),duration=span/omega;
 for(let j=1;j<=steps;j++){
    const end=leave+duration*j/steps;
    let left=end-t;
    while(left>1e-12){
       const u=advance(map,mat,z,k,v,left,c);evals+=u.evals;
       commit(u.hit?'before':'free',t+u.dt,map.k(u.z1),u.z1,u.v1,false);
       if(u.hit){
          invariant(hits.length<7,'多次撞止挡，需要持续接触求解');
          const approach=v;v=-restitution*v;
          const loss=.5*(approach**2-v*v);
          bump+=loss;impulse+=abs(approach-v);
          active=0;hits.push({time:t,at:track.length-1,k,approach,after:v,loss});
          sample('after');
       }
       left=end-t;
    }
 }
 const restForce=mat.force(k)/map.rate(k);
 return {track,hits,omega,c,id:law,kAim,tip,scaleV,press,start,leave,end:t,energyError,returnError,impulse,evals,restForce,
         begin,finish:capture?mat.state():null};
}
// 对翻领，先相遇的两个端点间的弦长随 0→2π 单调变小。量的是同一对端点。
function edgeGap(k){return abs(k)<1e-9?1:abs(2*sin(.5*k)/k)}
function gate(q){
 let a=0,b=tau;
 for(let i=0;i<62;i++){let u=.5*(a+b);if(edgeGap(u)>q)a=u;else b=u}
 return .5*(a+b);
}
function atStep(a,b,t){
 const h=b.t-a.t,x=t-a.t;
 return h>0?a.z+x*(a.v+.5*x/h*(b.v-a.v)):b.z;
}
function exactAt(M,W,t){
 const a=W.track;
 let l=W.start,r=a.length-1;
 while(l+1<r){let m=(l+r)>>1;if(a[m].t<=t)l=m;else r=m}
 return M.map.k(atStep(a[l],a[r],t));
}
function nearEvent(M,W,eps=.001){
 invariant(M.d.name==='翻领','端点判据只用于翻领');
 const Z=M.map.s(gate(eps)),T=W.track;
 const spans=[];
 let peak={z:0,t:0};
 for(let i=W.start+1;i<T.length;i++){
    const a=T[i-1],b=T[i],h=b.t-a.t;
    if(h<=1e-14)continue;
    const split=[a.t,b.t];
    if(a.v*b.v<0)split.splice(1,0,a.t+h*a.v/(a.v-b.v));
    for(let t of split){
       let z=atStep(a,b,t);if(z>peak.z)peak={z,t};
    }
    for(let j=1;j<split.length;j++){
       let lo=split[j-1],hi=split[j];
       const A=atStep(a,b,lo)>=Z,B=atStep(a,b,hi)>=Z;
       if(!A&&!B)continue;
       if(A!==B){
          let l=lo,r=hi;
          for(let k=0;k<55;k++){
             let u=.5*(l+r);
             if((atStep(a,b,u)>=Z)===A)l=u;else r=u;
          }
          if(A)hi=(l+r)/2;else lo=(l+r)/2;
       }
       if(spans.length&&abs(spans.at(-1)[1]-lo)<1e-10)spans.at(-1)[1]=hi;
       else spans.push([lo,hi]);
    }
 }
 const top=M.map.k(peak.z);
 return {spans,k:top,gap:edgeGap(top),time:peak.t};
}
function strobe(M,W,period,phase,eps=.001){
 let seen=0,small=Infinity,times=[];
 for(let j=0;;j++){
    const t=(phase+j)*period;
    if(t>.24+1e-12)break;
    const gap=edgeGap(exactAt(M,W,W.leave+t));
    small=min(small,gap);if(gap<=eps)seen++;
    times.push([t,gap]);
 }
 return {small,seen,times};
}
function metrics(M,W){
 const {track:a,hits,start}=W,F=a.at(-1),B=a[start],release=a.slice(start),K=W.kAim;
 const kmin=min(...release.map(q=>q.k)),kmax=max(...release.map(q=>q.k));
 const {P}=M,arc=P.arcs[0],s=.5*(arc[0]+arc[1]);
 const p=-P.A*(s-P.m),angle=k=>2*atan(k*hypot(1,p)/P.A);
 return {end:F.k,ratio:F.k/K,angle:angle(F.k)/angle(K),angle0:angle(K),kmin,kmax,df:F.df-B.df,dl:F.dl-B.dl,
    leaveFace:B.uf,leaveLine:B.ul,leaveDF:B.df,leaveDL:B.dl,visc:F.visc-B.visc,vel:F.v,extra:W.energyError,hit:hits[0]?.time??0};
}
// 回放只内插算出的节点。位姿从 k 重新求，两条相邻状态之间不混合顶点。
const GAP_EPS=.001;
function refGap(k){return abs(k)<1e-8?1:abs(2*sin(.5*k)/k)}
function between(a,b,t){
 const h=b[0]-a[0],u=h>0?limit((t-a[0])/h,0,1):1,v=1-u;
 const k=a[1]+u*u*(3-2*u)*(b[1]-a[1])+h*u*v*(v*a[2]-u*b[2]);
 const q=[t,k];
 for(let i=2;i<a.length;i++)q.push(v*a[i]+u*b[i]);
 return q;
}
function readAt(clip,t){
 const a=clip.frames;
 let lo=0,hi=a.length-1;
 t=limit(t,a[0][0],a[hi][0]);
 while(hi-lo>1){const m=(lo+hi)>>1;if(a[m][0]<=t)lo=m;else hi=m}
 const p=between(a[lo],a[hi],t);
 const [,k,dk,v,uf,ul,df,dl,visc,bump,work]=p;
 return {t,k:limit(k,-clip.bound,clip.bound),dk,v,uf,ul,df,dl,visc,bump,work,kin:.5*v*v};
}
function compact(M,W,strict=false){
 const T=W.track,a=T.map(q=>[q.t,q.k,q.dk,q.v,q.uf,q.ul,q.df,q.dl,q.visc,q.bump,q.work]);
 const cuts=new Set([0,T.length-1,W.start]);
 const normE=max(.01,T[W.start].work);
 for(let i=1;i<T.length;i++)if(T[i].stage!==T[i-1].stage||T[i].v*T[i-1].v<0){
    cuts.add(i);cuts.add(i-1);
 }
 function refine(i,j){
    if(j<=i+1)return;
    let w=1,p=-1;
    for(let l=i+1;l<j;l++){
       const q=between(a[i],a[j],a[l][0]);
       let d=abs(q[1]-a[l][1])/(strict?2e-8:.00005);
       d=max(d,abs(q[3]-a[l][3])/(.002*sqrt(normE)));
       for(let h=4;h<q.length;h++)d=max(d,abs(q[h]-a[l][h])/(.0007*normE));
       if(d>w){p=l;w=d}
    }
    if(p<0)return;
    cuts.add(p);refine(i,p);refine(p,j);
 }
 let ix=[...cuts].sort((a,b)=>a-b);
 for(let j=1;j<ix.length;j++)refine(ix[j-1],ix[j]);
 const frames=[...cuts].sort((a,b)=>a-b).map(j=>a[j].map((x,i)=>+x.toPrecision(i<3?11:6)));
 let clip={omega:W.omega,press:W.press,leave:W.leave,end:W.end,id:W.id,aim:W.kAim,tip:W.tip,bound:M.stop.k,hits:W.hits,frames};
 let maxError=0,spanError=0;
 for(let q of T){
    let x=readAt(clip,q.t);
    maxError=max(maxError,abs(x.k-q.k));
 }
 if(strict){
    for(let m=0;m<=4800;m++){
       let t=W.leave+.24*m/4800;
       let g=exactAt(M,W,t),h=readAt(clip,t).k;
       spanError=max(spanError,abs(g-h));
    }
 }
 return {clip,maxError,spanError};
}
module.exports={laws,kb,kl,gauss,quadrature,slopeK,mass,arcMetric,bends,model,material,advance,simulate,edgeGap,gate,strobe,exactAt,nearEvent,metrics,readAt,compact,between};
