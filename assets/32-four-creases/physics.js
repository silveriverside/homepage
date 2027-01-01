const FourCreases=(()=>{
'use strict';
const {sin,cos,atan2,asin,acos,sqrt,exp,hypot,PI,abs,max,min,round,ceil,floor}=Math;
const D=180/PI,TAU=2*PI,S=x=>x*x,clamp=(x,a,b)=>max(a,min(b,x)),mix=(x,y,r)=>x+(y-x)*r;
const sum=v=>v.reduce((a,b)=>a+b,0);
function bisect(f,a,b,n=54){
 let x=f(a),y=f(b);
 if(x===0)return a;if(y===0)return b;
 if(!(x*y<0))throw Error('根未夹住 '+[a,b,x,y]);
 for(let i=0;i<n;i++){
  const c=(a+b)/2,q=f(c);
  if(c===a||c===b||q===0)return c;
  if((x>0)===(q>0)){a=c;x=q}else{b=c;y=q}
 }
 return (a+b)/2;
}
function setup(id,change='none',j=0,delta=0){
 // 原论文图 2 的四组扇区角、刚度、自然角。程序中的角均用弧度。
 const a=id===3?[1.1,2.0,1.9]:[1.4,1.6,1.9],k=id===3?[.3,.1,1,.6]:[1,1,1,1];
 const r=[[-1.2,1.8,2.3,.5],[-.1,-1.5,2.2,2.8],[-2.6,-2.9,3.1,2.4],[2.7,-2.1,-2.4,1.4]][id].slice();
 if(change==='sector'||change==='both')for(let i=0;i<3;i++)a[i]=round(a[i]*D)/D;
 if(change==='spring'||change==='both')for(let i=0;i<4;i++)r[i]=round(r[i]*D)/D;
 if(change==='adjust'){if(j<3)a[j]+=delta/D;else r[j-3]+=delta/D}
 a.push(TAU-sum(a));
 return {id,a,k,r,change,j,delta};
}
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,t)=>[a[0]*t,a[1]*t,a[2]*t],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>sqrt(dot(a,a)),norm=a=>mul(a,1/max(1e-14,len(a))),comb=(a,t,b,u)=>[a[0]*t+b[0]*u,a[1]*t+b[1]*u,a[2]*t+b[2]*u];
const O=[0,0,0],X=[1,0,0];
const direction=(g,i,z)=>comb(g.rays[i],cos(z),g.side[i],sin(z));
function branch(sheet,sigma){
 const {a,k,r}=sheet,c=a.map(cos),s=a.map(sin),p=s[0]*s[3],v=s[1]*s[2],t=min(p,v);
 const d0=cos(a[0]+a[3]),E=[c[0],s[0],0],toOne=sqrt(t/p);
 if(a.some(z=>z>=PI||z<=0)||abs(1-abs(d0))<1e-12||abs(p-v)<1e-12)throw Error('当前配置需要另行处理共线或等角退化');
 const A=a.map((u,j)=>(u/2-sin(2*u)/4)/S(s[j])),H=a.map((u,j)=>(s[j]-u*c[j])/(2*S(s[j])));
 const m3=.25*(A[1]+A[2]),m4=.25*(A[2]+A[3]),m34=.5*H[2];
 // x 取折 1 与折 3 中在球面余弦式里允许到 π 的那个折角的有向幅度。
 // 固定第 1 扇区，e1、e2 保持不动。在 e2、e4 与其叉积组成的基底里求 e3。
 function raw(x){
   const z=sin(.5*x),w=cos(.5*x),j=t*z*z;
   const q1=t===p?x:2*asin(toOne*z),q3=sigma*(t===v?x:2*asin(sqrt(t/v)*z));
   const b1=t===p?1:sqrt(t)*w/sqrt(p-j),b3=sigma*(t===v?1:sqrt(t)*w/sqrt(v-j));
   const P=sin(q1),Q=cos(q1),G=[c[3],-s[3]*Q,s[3]*P],Gd=[0,s[3]*P*b1,s[3]*Q*b1];
   const d=d0+2*j,dd=t*sin(x),sq=1-d*d;
   const b=c[2]-d*c[1],m=c[1]-d*c[2],n=-v*sin(q3),dn=-v*cos(q3)*b3;
   const B=cross(E,G),Bd=cross(E,Gd),F=[],Fd=[];
   for(let h=0;h<3;h++){
     F[h]=(m*E[h]+b*G[h]+n*B[h])/sq;
     Fd[h]=(dd*(2*d*F[h]-c[2]*E[h]-c[1]*G[h])+b*Gd[h]+dn*B[h]+n*Bd[h])/sq;
   }
   const y2=s[0]*F[2],y4=F[1]*G[2]-F[2]*G[1],x2=c[0]*c[1]-F[0],x4=c[2]*c[3]-F[0];
   const dy2=s[0]*Fd[2],dy4=Fd[1]*G[2]+F[1]*Gd[2]-Fd[2]*G[1]-F[2]*Gd[1];
   const b2=(x2*dy2+y2*Fd[0])/(x2*x2+y2*y2),b4=(x4*dy4+y4*Fd[0])/(x4*x4+y4*y4);
   const M=m3*dot(Fd,Fd)+m4*dot(Gd,Gd)+m34*dot(Fd,Gd);
   return {x,M,q:[q1,atan2(y2,x2),q3,atan2(y4,x4)],b:[b1,b2,b3,b4],rays:[X,E,F,G],vel:[O,O,Fd,Gd],y2,y4};
 }
 const signs=raw(.0001).q.map(Math.sign);
 let xmax=PI,bind=t===p?0:2;
 // 未到对角折痕的极限之前，可能先有某一邻折痕闭合。
 for(let j=1;j<=96;j++){
  const lo=(j-1)*PI/96,hi=j*PI/96,g=raw(hi);
  for(const h of [1,3])if(g.q[h]*signs[h]<0&&abs(g.q[h])>PI/2){
    const z=h===1?'y2':'y4',at=bisect(x=>raw(x)[z],lo,hi);
    if(at<xmax){xmax=at;bind=h}
  }
  if(xmax<PI)break;
 }
 function at(x,more=false){
   if(abs(x)>xmax+2e-9)throw Error('超过首次闭合位置 '+[sigma,x,xmax]);
   x=clamp(x,-xmax,xmax);
   const g=raw(x);
   if(abs(x)===xmax)g.q[bind]=Math.sign(x)*signs[bind]*PI;
   let U=0,F=0;
   for(let j=0;j<4;j++){
     const d=g.q[j]-r[j];U+=.5*k[j]*d*d;F+=k[j]*d*g.b[j];
   }
   g.U=U;g.dU=F;
   if(more){
     g.N=g.rays.map((e,j)=>norm(cross(e,g.rays[(j+1)%4])));
     g.side=g.rays.map((e,j)=>cross(g.N[j],e));
   }
   return g;
 }
 const qmax=at(xmax).q[0],q1=x=>2*asin(toOne*sin(x*.5));
 function fromOne(q){
   if(abs(q)>=qmax-1e-14)return Math.sign(q)*xmax;
   return toOne===1?q:2*asin(clamp(sin(.5*q)/toOne,-1,1));
 }
 const one=signs[1]<0&&signs[2]<0&&signs[3]<0;
 return {one,sigma,sheet,signs,xmax,bind,qmax,q1,fromOne,at,raw};
}

function extrema(B,N=512){
 const X=B.xmax,st=[];
 let old=-X,f=B.at(old).dU;
 st.push({x:old,kind:f>0?'bound':'high',end:true});
 for(let i=1;i<=N;i++){
   const x=i===N?X:2*X*(i/N-.5),v=B.at(x).dU;
   if(f*v<0||v===0&&i<N)st.push({x:bisect(u=>B.at(u).dU,old,x),kind:f<0?'low':'peak',end:false});
   old=x;f=v;
 }
 st.push({x:X,kind:f<0?'bound':'high',end:true});
 const rows=st.map((z,i)=>{
   const g=B.at(z.x),low=z.kind==='low'||z.kind==='bound';
   return {...z,low,g,i,U:g.U,q:g.q[0]};
 });
 for(const e of rows)if(e.low){
   const adj=[rows[e.i-1],rows[e.i+1]].filter(Boolean);
   const barrier=adj.filter(a=>a.kind==='peak');
   e.depth=min(...(barrier.length?barrier:adj).map(a=>a.U-e.U));
   e.edges=adj.map(a=>a.U-e.U);
 }
 return rows;
}
function solve(sheet,N=512){
 const branches=[branch(sheet,-1),branch(sheet,1)];
 for(const [j,b] of branches.entries()){
   b.j=j;b.turns=extrema(b,N);b.stable=b.turns.filter(x=>x.low);
 }
const stops=branches.flatMap((b,j)=>b.stable.map(s=>({...s,j})));
return {sheet,branches,stops};
}
function trials(){
 const list=[];
 for(let id=0;id<4;id++)
   for(const change of ['none','sector','spring','both'])list.push(setup(id,change));
 for(let j=0;j<7;j++)for(const delta of [-.5,-.1,.1,.5])list.push(setup(3,'adjust',j,delta));
 return list;
}
function sight(b,N,axis=0){
 const v=Array.from({length:N+1},(_,i)=>{
   const x=axis?b.fromOne(b.qmax*(2*i/N-1)):b.xmax*(2*i/N-1);
   return b.at(x);
 });
 return v.filter((g,i)=>g.U<(v[i-1]?.U??Infinity)&&g.U<(v[i+1]?.U??Infinity));
}
// 单个扇区固定，从选定位置静止松手。w = sqrt(M) x'。势能与折角用同一几何。
function atSpring(B,x){
 if(abs(x)<=B.xmax)return B.at(x);
 const g=B.raw(x);
 let F=0;
 for(let j=0;j<4;j++){
  const side=B.signs[j]*Math.sign(x);
  const theta=g.q[j]+(g.q[j]*side<0&&abs(g.q[j])>PI/2?side*TAU:0);
  F+=B.sheet.k[j]*(theta-B.sheet.r[j])*g.b[j];
 }
 g.dU=F;return g;
}
function pass(B,x,w,h,c,field=atSpring){
 const f=field(B,x),v=1/sqrt(f.M),a=w*v,e=-f.dU*v-c*w;
 const g=field(B,x+a*h/2),V=1/sqrt(g.M),u=w+e*h/2,b=u*V,j=-g.dU*V-c*u;
 const k=field(B,x+b*h/2),z=1/sqrt(k.M),y=w+j*h/2,d=y*z,m=-k.dU*z-c*y;
 const l=field(B,x+d*h),r=1/sqrt(l.M),s=w+m*h,t=s*r,n=-l.dU*r-c*s;
 return [x+(a+2*b+2*d+t)*h/6,w+(e+2*j+2*m+n)*h/6,c*h*(w*w+2*u*u+2*y*y+s*s)/6];
}
function catchWell(B,x,E){
 const turn=B.turns;
 for(let j=0;j<turn.length;j++){
   let s=turn[j];if(!s.low)continue;
   const left=turn[j-1],right=turn[j+1];
   if(left?.kind==='peak'&&(x<=left.x||E>=left.U-1e-11))continue;
   if(right?.kind==='peak'&&(x>=right.x||E>=right.U-1e-11))continue;
   return B.stable.indexOf(s);
 }
 return -1;
}
function release(B,x0,c,options={}){
 const dt=options.dt??1/96,field=options.field??atSpring;
 const maxT=options.maxT??100,tol=options.tol??1e-6,capture=options.capture??false;
 const history=options.history??true,rows=[],hits=[],crossings=[];
 let x=clamp(x0,-B.xmax,B.xmax),w=0,t=0,heat=0,lost=0,maxerr=0,peak=0,locked=-1,lockTime=-1;
 let firstTurn=null,normal=false,done=false,rest=false,quiet=false;
 const E0=B.at(x).U,gate=options.gate??null,after=options.after??c;
 let fired=null,drag=c;
 if(!(dt>0&&c>=0&&after>=0&&(!Number.isFinite(gate)||(gate>x&&gate<B.xmax))))throw Error('检查切换与阻尼');
 function record(){
   const g=B.at(x),K=.5*w*w,E=g.U+K,v=w/sqrt(g.M),err=E+heat+lost-E0;
   peak=max(peak,K);maxerr=max(maxerr,abs(err));
   const id=catchWell(B,x,E);
   if(locked===-1&&id!==-1){locked=id;lockTime=t}
   if(history)rows.push({x,v,w,t,U:g.U,K,heat,lost,err,locked});
   const pressing=abs(x)===B.xmax&&x*g.dU<=0&&w===0;
   normal=pressing;
   quiet=w===0&&abs(g.dU)<1e-13&&abs(x)<B.xmax&&B.turns.some(s=>s.kind==='peak'&&abs(x-s.x)<2e-11);
   rest=pressing||locked>=0&&abs(w)<tol&&abs(x-B.stable[locked].x)<tol&&abs(g.dU)<5*tol;
   done=quiet||rest||capture&&locked!==-1;
 }
 record();
 for(let i=0;!done&&t<maxT-1e-10&&i<ceil(maxT/dt)+32;i++){
   let h=min(dt,maxT-t),step=l=>pass(B,x,w,l,drag,field);
   let [r,y,q]=step(h),impact=false;
   if(!fired&&gate!==null&&r>=gate){
      h=bisect(l=>step(l)[0]-gate,0,h,45);
      [r,y,q]=step(h);r=gate;
      fired={x:r,t:t+h,w:y,K:.5*y*y,heat:heat+q};drag=after;
   }else if(abs(r)>B.xmax){
      const stop=Math.sign(r)*B.xmax;
      h=bisect(l=>step(l)[0]-stop,0,h,45);
      [r,y,q]=step(h);r=stop;impact=true;
   }
   if(!firstTurn&&w*y<0){
     const j=bisect(l=>step(l)[1],0,h,35);
     firstTurn={t:t+j,x:step(j)[0]};
   }
   if(x*r<0&&crossings.length<16)crossings.push(t+bisect(l=>step(l)[0],0,h,28));
   t+=h;x=r;w=y;heat+=q;
   if(impact){
     const before=.5*w*w;lost+=before;
     hits.push({x,t,w,shock:before});
     if(!firstTurn)firstTurn={x,t};
     if(history)rows.push({x,v:w/sqrt(B.at(x).M),w,t,U:B.at(x).U,K:before,heat,lost:lost-before,err:B.at(x).U+before+heat+lost-before-E0,locked});
     w=0;
   }
   record();
 }
 return {x0,c,gate,after,fired,dt,x,w,t,rows,hits,crossings,heat,lost,peak,maxerr,E0,rest,quiet,normal,firstTurn,locked,lockTime};
}
function interpolateTrack(R,t){
 const a=R.rows;
 if(t<=0)return a[0];if(t>=R.t)return a.at(-1);
 let l=0,r=a.length-1;
 while(l+1<r){const mid=(l+r)>>1;if(a[mid].t<=t)l=mid;else r=mid}
 const A=a[l],B=a[r],h=B.t-A.t,u=(t-A.t)/h,z=u*(1-u);
 const x=mix(A.x,B.x,u*u*(3-2*u))+z*h*((1-u)*A.v-u*B.v);
 return {x,t,heat:mix(A.heat,B.heat,u),lost:A.lost,w:mix(A.w,B.w,u),K:mix(A.K,B.K,u),locked:A.locked};
}
return {setup,branch,solve,trials,sight,extrema,release,pass,atSpring,interpolateTrack,catchWell,bisect,direction,add,sub,mul,dot,cross,len,norm,comb,clamp,mix,sum,D};
})();
if(typeof module!=='undefined')module.exports=FourCreases;
