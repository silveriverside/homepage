const Ridge=(()=>{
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
function setup(id){
 const a=id===3?[1.1,2.0,1.9]:[1.4,1.6,1.9],k=id===3?[.3,.1,1,.6]:[1,1,1,1];
 const r=[[-1.2,1.8,2.3,.5],[-.1,-1.5,2.2,2.8],[-2.6,-2.9,3.1,2.4],[2.7,-2.1,-2.4,1.4]][id].slice();
 a.push(TAU-sum(a));
 return {id,a,k,r};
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
 const [m3,m4,m34]=sheet.mass??[1,1,0];
 // x 取折 1 与折 3 中在球面余弦式里允许到 π 的那个折角的有向幅度。
 // 固定一块由正 e1、e2 张成的面，e1、e2 保持不动。在 e2、e4 与其叉积组成的基底里求 e3。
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

// 横向步长方向交替取 e1、−e3，纵向是 e2、−e4。行列分别有自己的步长。
function lengths(N,mode,amount,axis){
 const seq=new Array(N).fill(1),j=floor(N/2);
 for(let k=0;k<j;k++){
   const phase=TAU*(k+.5)/j;
   const c=cos(phase),t=axis===0?1:-1;
   let a=1,b=1;
   if(mode===1)a=b=exp(amount*c);
   if(mode===2)a=b=exp(-amount*c);
   if(mode===3)a=b=exp(amount*t*(2*(k+.5)/j-1));
   if(mode===4){
      a=1+amount*(j<3?cos(TAU*k/j):sin(phase+t*.33));
      b=2-a;
   }
   if(mode===5){a=1+t*amount*.74;b=2-a}
   seq[k*2]=a;seq[k*2+1]=b;
 }
 if(j>0&&mode>=1&&mode<=3){
   const base=sum(seq.slice(0,2*j))/(2*j);
   for(let i=0;i<2*j;i++)seq[i]/=base;
 }
 return seq;
}
function axisGrid(u,start,anchor){
 const n=u.length,w=[],a=[0],b=[0];
 for(let i=0;i<n;i++){
   const sign=(i+start)%2;
   w.push(sign);
   a.push(a[i]+(!sign?u[i]:0));b.push(b[i]+(sign?u[i]:0));
 }
 let fixed=0,err=1e12;
 for(let i=0;i<n;i++)if(!w[i]&&abs((i+.5)-anchor*n)<err){
   fixed=i;err=abs((i+.5)-anchor*n);
 }
 return {w,len:u,first:a[n],second:b[n],fixed,phase:start,
         p:a.map(x=>x-a[fixed]),q:b.map(x=>x-b[fixed])};
}
function sheet(def={}){
 const {id=3,m=6,n=6,u=0,v=0,law=0,rhythm=0,amp=.78,aspect=1,anchor=.5}=def;
 const a=setup(id);
 const X=axisGrid(def.wx??lengths(m,rhythm,amp,0).map(k=>k*aspect),u,anchor);
 const Y=axisGrid(def.wy??lengths(n,rhythm,amp,1),v,anchor);
 if(m!==X.w.length||n!==Y.w.length||m<2||n<2||[...X.len,...Y.len].some(u=>!(u>0)))throw Error('无效边长');
 const counts=[(m-sum(X.w))*(n-1),(n-sum(Y.w))*(m-1),sum(X.w)*(n-1),sum(Y.w)*(m-1)];
 const span=[X.first*(n-1),Y.first*(m-1),X.second*(n-1),Y.second*(m-1)];
 // law = 0 每段弹簧相同，1 用实际折痕长度，2 对照组按四类配平且保留折痕总段数。
 const weights=law===0?counts:law===1?span:counts.map(()=>sum(counts)/4);
 let I=0,J=0,K=0,A=0;
 for(let i=0;i<m;i++)for(let j=0;j<n;j++){
    const sector=Y.w[j]?(X.w[i]?2:3):X.w[i]?1:0;
    const d=X.len[i]*Y.len[j]*sin(a.a[sector]);
    const x=(X.q[i]+X.q[i+1])/2,y=(Y.q[j]+Y.q[j+1])/2;
    A+=d;I+=d*(S(x)+S(X.q[i+1]-X.q[i])/12);J+=d*(S(y)+S(Y.q[j+1]-Y.q[j])/12);K+=d*2*x*y;
 }
 const mass=[I,J,K];
 return {...a,def:{id,m,n,u,v,law,rhythm,amp,aspect,anchor},counts,span,weights,X,Y,area:A,mass,
  k0:a.k,k:a.k.map((c,i)=>c*weights[i])};
}
function points(s,g,vel=false){
 const ee=vel?g.vel:g.rays,coords=[];
 const ix=s.X.p.map((w,i)=>comb(ee[0],w,ee[2],-s.X.q[i]));
 const iy=s.Y.p.map((w,j)=>comb(ee[1],w,ee[3],-s.Y.q[j]));
 for(const a of iy)for(const b of ix)coords.push(add(a,b));
 return coords;
}
function cells(s){
 const {m,n}=s.def,quads=[];
 for(let j=0;j<n;j++)for(let i=0;i<m;i++){
    const k=j*(m+1)+i;
    quads.push([k,k+1,k+m+2,k+m+1]);
 }
 return quads;
}
function seamType(s,i,j,vertical){
 const t=vertical?1+2*s.Y.w[j]:2*s.X.w[i];
 const sign=(vertical?(i+s.X.phase)%2:(j+s.Y.phase)%2)?-1:1;
 return {t,sign};
}
function actual(s,i,j,vertical){
 const {law}=s.def,{t,sign}=seamType(s,i,j,vertical);
 const k=s.k0[t]*(law===0?1:law===1?(vertical?s.Y.len[j]:s.X.len[i]):s.weights[t]/s.counts[t]);
 return {k,rest:s.r[t]*sign,t,sign};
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
// 一块面固定，从选定位置静止松手。w = sqrt(M) x'。势能与折角用同一几何。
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
function holdDef(a=0,b=0,c=0,d=0){
 const seq=(i,j)=>[1+i,1+j,1-i,1-j,1,1];
 return {id:3,m:6,n:6,u:0,v:0,wx:seq(a,b),wy:seq(c,d),anchor:1,law:1};
}
function held(a){return sheet(holdDef(...a))}

function controlSheet(z){return held([-.8,.8,z,0])}
function ridge(s,g){
 const {m,n}=s.def;
 // 取两族线中折角平方的均方根，按每条内部折线的长度加权。
 const span=s.span;
 return [0,1].map(i=>sqrt((span[i]*S(g.q[i])+span[i+2]*S(g.q[i+2]))/(span[i]+span[i+2])));
}
function compactPlan(config){
 let z=solve(config,1024);
 return z;
}
return {D,setup,sheet,axisGrid,branch,solve,extrema,bisect,add,sub,mul,len,dot,cross,norm,comb,mix,clamp,sum,controlSheet,holdDef,held,compactPlan,ridge,actual,points,cells,seamType,atSpring,release,interpolateTrack};
})();
if(typeof module!=='undefined')module.exports=Ridge;
