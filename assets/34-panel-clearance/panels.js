const Thick=(()=>{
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
 const X=axisGrid(def.wx??lengths(m,rhythm,amp,0).map(k=>k*aspect),u,def.anchorX??anchor);
 const Y=axisGrid(def.wy??lengths(n,rhythm,amp,1),v,def.anchorY??anchor);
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
// 长度以 U0 毫米为一格。中面运动与接触使用同一组折角。
const U0=25,names=['c 等距','d 等距','移 0','移 0.70','移 0.85'];
function draft(index){
 return index<2?sheet({id:index+2,anchor:1,law:1}):controlSheet([0,.7,.85][index-2]);
}
function panels(index=4,h=.4,gap=1.2,side=0,extra={}){
 const s=extra.base??draft(index),{m,n}=s.def;
 if(!(h>0&&gap>=0&&abs(side)<=1))throw Error('板厚、偏置或留缝无效');
 const face=[],by=[],X=s.X,Y=s.Y;
 let limit=Infinity,bad=0,least=Infinity,pairs=[0,0,0],bounds=[];
 const ref=U0;
 for(let y=0;y<2;y++)for(let x=0;x<2;x++){
   const alpha=s.a[y?(x?2:3):x?1:0];
   by.push({x,y,s:sin(alpha),c:(x===y?1:-1)*cos(alpha)});
 }
 for(let j=0;j<n;j++)for(let i=0;i<m;i++){
    const id=i+j*m;
    const x=X.w[i],y=Y.w[j],type=2*y+x;
    const A=by[type],W=ref*X.len[i],H=ref*Y.len[j];
    const pad=extra.pads?extra.pads(i,j,gap):[gap,gap,gap,gap];
    // 各边依次为左、右、下、上。沿相邻边截去的长度等于垂距除以角正弦。
    const q=[i?pad[0]:0,i<m-1?pad[1]:0,j?pad[2]:0,j<n-1?pad[3]:0].map(v=>v/A.s);
    const w=W-q[0]-q[1],l=H-q[2]-q[3];
    const cx=q[0]+.5*w,cy=q[2]+.5*l;
    const linear=[ref*X.p[i]+(1-x)*cx,ref*Y.p[j]+(1-y)*cy,-ref*X.q[i]-x*cx,-ref*Y.q[j]-y*cy];
    const ph=extra.thick?extra.thick(i,j,h):h;
    const shift=extra.shift?extra.shift(i,j,side):side;
    const nz=ph*.5*shift;
    const half=[.5*w,.5*l,.5*ph],mass=w*l*A.s/(ref*ref);
    const radius=sqrt(.25*(w*w+l*l+2*w*l*abs(A.c)+ph*ph));
    const v={i,j,id,W,H,A,x,y,type,q,w,l,cx,cy,nz,mass,linear,half,radius,shift,h:ph};
    face.push(v);
    if(w<1e-9||l<1e-9)bad++;
    least=min(least,w,l);
    if(i>0||i<m-1)bounds.push({id,k:0,g:A.s*W/((i>0)+(i<m-1))});
    if(j>0||j<n-1)bounds.push({id,k:1,g:A.s*H/((j>0)+(j<n-1))});
 }
 limit=min(...bounds.map(t=>t.g));
 const seams=[],links=[];
 for(const a of face)for(const b of face)if(b.id>a.id){
    const di=b.i-a.i,dj=b.j-a.j,edge=abs(di)+abs(dj)===1;
    const kind=edge?0:max(abs(di),abs(dj))===1?1:2;
    const p={a:a.id,b:b.id,kind};
    if(edge){
       const vertical=dj===0,f=actual(s,b.i,b.j,vertical);
       const A=vertical?along(a,1):along(a,3),B=vertical?along(b,0):along(b,2);
       const start=max(A[0],B[0]),end=min(A[1],B[1]);
       Object.assign(p,{vertical,t:f.t,sign:f.sign,start,end,overlap:end-start});seams.push(p);
    }
    links.push(p);pairs[kind]++;
 }
 return {s,index,h,gap,side,extra,face,by,bad,least,pairs,bounds,limit,seams,links,m,n,baseArea:s.area,mass:sum(face.map(v=>v.mass))};
}
function along(v,k){
  // 板边上两端沿原始铰线方向的投影。
  const {q,A,W,H}=v;
  if(k<2){
    const dx=k===0?q[0]:-q[1];return [q[2]+dx*A.c,H-q[3]+dx*A.c];
  }
  const dy=k===2?q[2]:-q[3];return [q[0]+dy*A.c,W-q[1]+dy*A.c];
}
function basisAt(by,g){
 return by.map(b=>{
   const u=b.x?mul(g.rays[2],-1):g.rays[0];
   const v=b.y?mul(g.rays[3],-1):g.rays[1];
   const n=mul(cross(u,v),1/b.s);
   return [u,v,n];
 });
}
function scene(P,g){
 const dirs=basisAt(P.by,g);
 const solids=P.face.map(f=>{
    const d=dirs[f.type],q=f.linear,a=g.rays;
    const center=add(add(comb(a[0],q[0],a[1],q[1]),comb(a[2],q[2],a[3],q[3])),mul(d[2],f.nz));
    return {f,center,d,basis:d.map((v,i)=>mul(v,f.half[i]))};
 });
 return {solids,g,P,dirs};
}
function boxAt(o,x,y,z){
 return add(add(o.center,mul(o.basis[2],z)),comb(o.basis[0],x,o.basis[1],y))
}
function corners(o){return [[-1,-1],[1,-1],[1,1],[-1,1]].flatMap(([x,y])=>[-1,1].map(z=>boxAt(o,x,y,z)))}
function inward(p,g){return Math.sign(p.sign*g.q[p.t])||p.closing||1}
function edgeValue(P,p,g){
 const H=P.h*(1+P.side*inward(p,g))*.5;
 const phi=abs(g.q[p.t])*.5;
 return 2*(P.gap*cos(phi)-H*sin(phi));
}
function local(P,b,direction=1){
 // 各类型的首条内缝保留所有同角、同号、同可用性等价的实际接触。
 const cache=new Map();
 const list=[];
 for(const p of P.seams){
   const key=p.sign*(p.t+1);
   let t=cache.get(key);
   if(!t){
     const sign=b.signs[p.t]*direction*p.sign;
     const H=P.h*(1+P.side*sign)*.5,cap=2*atan2(P.gap,H);
     let x=Infinity;
     if(cap>0&&H>0&&abs(b.at(direction*b.xmax).q[p.t])>=cap){
       x=bisect(a=>abs(b.at(direction*a).q[p.t])-cap,0,b.xmax);
     }else if(cap===0&&H>0)x=0;
     t={x,cap,closing:sign,H};cache.set(key,t)
   }
   if(Number.isFinite(t.x))list.push({...p,...t});
 }
 list.sort((a,b)=>a.x-b.x||a.a-b.a);
 const first=list[0]?.x??Infinity;
 const ties=list.filter(q=>abs(q.x-first)<1e-9);
 let span=ties.filter(v=>v.overlap>=-1e-10);
 return {x:first,list,ties,span,direction};
}

// 对平行六面体，分离轴候选由每个面法向和两块板各一条棱叉乘组成。
function support(o,r){
 const e=o.basis;return abs(dot(e[0],r))+abs(dot(e[1],r))+abs(dot(e[2],r))
}
function axes(a,b){
 const list=[];
 function addAxis(p){
    const l=len(p);if(l<1e-11)return;
    const n=mul(p,1/l);
    if(!list.some(q=>abs(dot(q,n))>1-8e-15))list.push(n)
 }
 for(let v of [a,b])for(let i=0;i<3;i++)addAxis(cross(v[i],v[(i+1)%3]));
 for(let A of a)for(let B of b)addAxis(cross(A,B));
 return list;
}
function axisTable(s){
 if(s.table)return s.table;
 const out=[];
 for(let i=0;i<4;i++)for(let j=0;j<=i;j++){
    const t=axes(s.dirs[i],s.dirs[j]);out[4*i+j]=t;out[4*j+i]=t;
 }
 s.table=out;return out;
}
function projection(s,p,r){
 const a=s.solids[p.a],b=s.solids[p.b];
 return dot(b.center,r)-dot(a.center,r)-support(a,r)-support(b,r)
}
function sat(s,p,early=false){
 const q=s.solids[p.a],v=s.solids[p.b],r=sub(v.center,q.center);
 let high=-Infinity,best=null;
 for(let axis of axisTable(s)[4*q.f.type+v.f.type]){
   const d=dot(r,axis);
   const sep=abs(d)-support(q,axis)-support(v,axis);
   if(sep>high){
     high=sep;best=d>=0?axis:mul(axis,-1);
     if(early&&high>1e-8)break;
   }
 }
 return {sep:high,n:best}
}
function closePairs(s,margin=0,all=false){
 let near=[],minsep=1e5,first=null;
 for(const q of s.P.links){
   const A=s.solids[q.a],B=s.solids[q.b];
   if(len(sub(A.center,B.center))-A.f.radius-B.f.radius>(all?max(margin,minsep):margin)+1e-8)continue;
   const v=sat(s,q);
   if(v.sep<=margin)near.push({...q,...v});
   if(v.sep<minsep){minsep=v.sep;first=q}
 }
 return {near,minsep,first};
}
function atEdge(s,p){
 // 接触段两个端点在理想铰轴上的投影由沿缝的重合区间给出。
 const P=s.P,A=s.solids[p.a],B=s.solids[p.b],v=p.vertical;
 const k=v?1:0,side=inward(p,s.g),shift=v?A.f.q[1]:A.f.q[3];
 const s1=v?-A.f.q[1]*A.f.A.c:-A.f.q[3]*A.f.A.c;
 const s2=v?B.f.q[0]*B.f.A.c:B.f.q[2]*B.f.A.c;
 const end=(o,t,z,i)=>v?boxAt(o,i,(t-z-o.f.cy)/o.f.half[1],side):boxAt(o,(t-z-o.f.cx)/o.f.half[0],i,side);
 const one=t=>end(A,t,s1,1),two=t=>end(B,t,s2,-1);
 const mid=(p.start+p.end)/2;
 return {from:one(p.start),to:one(p.end),a:one(mid),b:two(mid),dir:A.d[k],edge:p,side};
}

// 整体仍只有一个参数。位置写成常量、e3、e4 与局部板法向的线性组合。
function moments(P,law=1){
 if(P.bad)throw Error('留给实体的宽度不够');
 const weights=P.by.map(t=>[0,0,0]);
 let I=0,J=0,K=0;
 const factor=law===2?P.s.area/P.mass:1;
 for(let a of P.face){
   const d=factor*a.mass,p=a.linear[2]/U0,q=a.linear[3]/U0,z=a.nz/U0;
   I+=d*(S(p)+a.x*S(a.w/U0)/12);J+=d*(S(q)+a.y*S(a.l/U0)/12);
   K+=d*2*p*q;
   const v=weights[a.type];
   v[0]+=d*(S(z)+S(a.h/U0)/12);v[1]+=2*d*z*p;v[2]+=2*d*z*q;
 }
 if(law===0)return {mass:P.s.mass,T:weights.map(()=>[0,0,0]),factor:1};
 return {mass:[I,J,K],T:weights,factor};
}
function material(P,law=1){
 const {mass,T,factor}=moments(P,law);
 function inertial(g){
   if(law===0)return g;
   const r=g.rays,d=g.vel;
   let M=g.M;
   for(let k=1;k<4;k++){
     const {x,y,s}=P.by[k],u=x?2:0,v=y?3:1,A=T[k];
     const B=cross(d[u],r[v]),C=cross(r[u],d[v]);
     const N=mul(add(B,C),(x===y?1:-1)/s);
     M+=A[0]*dot(N,N)+A[1]*dot(d[2],N)+A[2]*dot(d[3],N);
   }
   g.M=M;return g;
 }
 return {mass,T,factor,inertial};
}
function narrowed(P,j=0,law=1,stop=true){
 const mu=material(P,law);
 const base=branch({...P.s,mass:mu.mass},j*2-1);
 const L=local(P,base,1),R=local(P,base,-1);
 if(stop&&(!L.span.length||!R.span.length||abs(L.x-R.x)>1e-9||P.extra.thick||P.extra.pads||P.extra.shift))throw Error('需要先求不对称接触的位置');
 const xmax=stop?L.x:base.xmax;
 const at=(x,more=false)=>mu.inertial(base.at(x,more));
 const raw=x=>mu.inertial(base.raw(x));
 const b={...base,j,xmax,at,raw,qmax:base.q1(xmax),mu,base,L,R,P,law};
 b.turns=extrema(b,512);
 b.stable=b.turns.filter(t=>t.low);
 return b;
}
function drop(P,c=.141,law=1,stop=true,settings={}){
 const b=narrowed(P,0,law,stop);
 const r=release(b,0,c,{dt:1/48,maxT:650,...settings});
 const first=r.hits[0];
 const label=!r.rest?'未静止':r.normal?'止挡':r.x<1.18?'前谷':'中谷';
 return {b,r,first,label};
}

// 逐段检查。每个世界坐标的弦偏差由二阶导数界和区段长度决定。
// 预计算的四项依次包住 |e3'|、|e4'|、|e3''|、|e4''|，分母为 64。
const envelope=[[[[350,63,2146,62],[314,63,2081,62],[240,63,1520,62],[172,63,939,62],[123,63,562,62],[90,63,345,62],[67,63,221,62],[51,63,148,62],[40,63,103,62],[32,62,75,62],[25,62,57,62],[20,62,45,62],[15,62,37,62],[12,62,32,62],[8,62,31,62],[4,62,34,63]],[[7,63,22,62],[7,63,22,62],[7,63,14,62],[6,63,8,62],[7,63,6,62],[7,63,6,62],[8,62,8,62],[9,62,10,62],[11,62,15,62],[15,62,23,63],[20,61,39,63],[28,61,70,65],[44,59,144,71],[77,57,334,88],[143,50,766,142],[206,35,922,205]]],[[[161,62,489,62],[157,62,490,62],[144,62,467,62],[127,62,403,62],[110,62,326,62],[94,62,254,62],[81,62,196,62],[70,62,151,62],[62,62,118,62],[56,62,92,62],[51,62,73,62],[47,62,58,62],[45,62,46,62],[44,62,42,62],[47,62,59,62],[51,62,88,62]],[[3,62,4,62],[3,62,5,62],[3,62,5,62],[3,62,4,62],[3,62,4,62],[3,62,3,62],[3,62,3,62],[3,62,4,62],[4,62,6,62],[5,62,8,62],[7,62,14,62],[10,62,26,62],[17,62,58,62],[34,62,175,62],[95,62,807,62],[307,62,2785,62]]]];
function bendBounds(P,B,slot){
 const g=P.s.id===3?1:0,route=B.sigma===1?1:0,q=envelope[g][route][slot],r=q.map(x=>x/64);
 const [d3,d4,h3,h4]=r;
 const N2=P.by.map(a=>(a.x*h3+a.y*h4+2*a.x*a.y*d3*d4)/a.s);
 return [h3,h4,...N2];
}
function clearance(P,B,dir,end,options={}){
 if(P.bad)throw Error('存在退化面');
 const cap=options.depth??20,eps=options.safety??1e-8;
 let todo=options.links??P.links.filter(q=>q.kind!==0),steps=0,states=0,refined=0,guard=1e30,depth=0;
 const live=options.track?[]:null;
 let trouble=null;
 function snapshot(x){states++;return scene(P,B.at(x*dir))}
 function segment(p0,p1,a,b,c,links,level){
   if(!links.length)return true;
   const [h3,h4]=c,L=(p1-p0)*(p1-p0)/8;
   const pending=[];
   depth=max(depth,level);
   for(const link of links){
     steps++;
     const n=link.a,m=link.b,A=P.face[n],E=P.face[m];
     const M=abs(A.linear[2]-E.linear[2])+A.x*A.half[0]+E.x*E.half[0];
     const N=abs(A.linear[3]-E.linear[3])+A.y*A.half[1]+E.y*E.half[1];
     const C=(M*h3+N*h4+(abs(A.nz)+A.half[2])*c[2+A.type]+(abs(E.nz)+E.half[2])*c[2+E.type])*L;
     const A0=a.solids[n],E0=a.solids[m],A1=b.solids[n],E1=b.solids[m];
     const d=sub(E0.center,A0.center),e=sub(E1.center,A1.center);
     const d0=len(d),r=A.radius+E.radius+C;
     // 先用两块板的包围球沿同一条固定轴排除，剩余用平行六面体投影。
     const quick=min(d0,dot(d,e)/max(d0,1e-14))-r;
     if(quick>eps){guard=min(guard,quick);continue}
     let h=sat(a,link),l=min(h.sep,projection(b,link,h.n))-C;
     if(l<=eps){
       const q=sat(b,link);
       l=max(l,min(q.sep,projection(a,link,q.n))-C);
     }
     if(l<=eps)pending.push(link);else guard=min(guard,l);
   }
   if(!pending.length)return true;
   const middle=.5*(p0+p1);
   const s=snapshot(middle);
   if(level>=cap){
      trouble={p0,p1,pending,sep:pending.map(p=>[a,s,b].map(g=>sat(g,p).sep))};
      return false;
   }
   refined++;
   return segment(p0,middle,a,s,c,pending,level+1)&&segment(middle,p1,s,b,c,pending,level+1);
 }
 const maxX=B.xmax;
 let last=0,a=snapshot(0);
 for(let i=0;i<16&&last<end;i++){
   const next=min(end,maxX*(i+1)/16);
   let c=bendBounds(P,B,i);
   // 浮点域中的分段点与真端点可能相差几个 ulp。取相邻段上界的较大者。
   for(let j of [i-1,i+1])if(j>=0&&j<16){
     const z=bendBounds(P,B,j);c=c.map((v,k)=>max(v,z[k]));
   }
   const s=snapshot(next);
   if(!segment(last,next,a,s,c,todo,0))break;
   if(live)live.push({next,guard,steps,depth});
   last=next;a=s;
 }
 return {steps,depth,states,refined,guard,ok:!trouble,trouble,live};
}

function balanced(P,[i,I,j,J],delta=0){
 if(P.bad||i<0||I>=P.m||j<0||J>=P.n||I<=i||J<=j||(i-I)%2||(j-J)%2)throw Error('配重位置无效');
 const idx=[i+P.m*j,I+P.m*j,i+P.m*J,I+P.m*J],factor=P.s.area/P.mass;
 const v=idx.map(k=>P.face[k]),f=v[0],cols=f.linear[2]-v[1].linear[2],rows=f.linear[3]-v[2].linear[3];
 if(!v.every(q=>q.type===f.type&&q.h===f.h&&q.nz===f.nz))throw Error('配重组不对称');
 const signs=[1,-1,-1,1];
 const min0=-min(v[0].mass,v[3].mass)*factor,max0=min(v[1].mass,v[2].mass)*factor;
 if(delta<=min0||delta>=max0)throw Error('配重后质量非正');
 const face=P.face.map(q=>{
   const k=idx.indexOf(q.id),add=k<0?0:signs[k]*delta;
   const mass=q.mass+add/factor;
   return {...q,mass,add,group:k===-1?0:signs[k],relative:mass/q.mass};
 });
 return {...P,face,idx,min0,max0,delta,rect:[i,I,j,J],coefficient:2*(cols/U0)*(rows/U0)};
}
function source4(n=6,h=.3,g=1.5,frac=.77){
 return panels(5,h,g,0,{base:frac===null?sheet({id:3,anchor:1,law:1,m:n,n}):controlSheet(frac)});
}


function backing(P){
 const base=panels(0,1,0,0,{base:P.s});
 const n=P.face.length;
 const face=P.face.concat(base.face.map((v,i)=>({...v,id:i+n,h:0,half:[...v.half.slice(0,2),0]})));
 const links=[];
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(i!==j)links.push({a:i,b:j+n,kind:3});
 return {...P,face,links};
}
function nearest(a,b){
 // 用顶点到面、棱到棱两类候选求分离中的两体最近点。允许一体为零厚度。
 let best=Infinity,A,B;
 function test(p,q){
   let t=sub(p,q),d=dot(t,t);
   if(d<best){best=d;A=p;B=q}
 }
 function hull(o){
   const points=corners(o),sides=[[0,2,4,6],[1,3,5,7]],edges=[];
   for(let i=0;i<8;i+=2){
     let j=(i+2)%8;sides.push([i,j,j+1,i+1]);edges.push([i,j],[i+1,j+1],[i,i+1]);
   }
   const line=edges.map(([i,j])=>{const p=points[i],v=sub(points[j],p);return {p,v,l:dot(v,v)}}).filter(v=>v.l>1e-25);
   const faces=sides.map(([i,j,_,h])=>{
     const p=points[i],u=sub(points[j],p),v=sub(points[h],p),n=cross(u,v),t=dot(n,n);
     return t<1e-25?null:{p,u,v,x:mul(cross(v,n),1/t),y:mul(cross(n,u),1/t)}
   }).filter(Boolean);
   return {points,line,faces};
 }
 const av=hull(a),bv=hull(b);
 function check(h,r,rev){
   const next=(p,q)=>rev?test(q,p):test(p,q);
   for(let p of h.points){
     for(let f of r.faces){
       const d=sub(p,f.p),x=dot(d,f.x),y=dot(d,f.y);
       if(x>=0&&x<=1&&y>=0&&y<=1)next(p,add(f.p,comb(f.u,x,f.v,y)));
     }
     for(let e of r.line){
       const t=clamp(dot(sub(p,e.p),e.v)/e.l,0,1);next(p,add(e.p,mul(e.v,t)));
     }
   }
 }
 check(av,bv,false);check(bv,av,true);
 for(let e of av.line)for(let f of bv.line){
   const n=cross(e.v,f.v),w=dot(n,n);if(w<1e-24*e.l*f.l)continue;
   const d=sub(f.p,e.p);
   const s=dot(n,cross(d,f.v))/w,t=dot(n,cross(d,e.v))/w;
   if(s>=0&&s<=1&&t>=0&&t<=1)test(add(e.p,mul(e.v,s)),add(f.p,mul(f.v,t)));
 }
 return {a:A,b:B,d:sqrt(best),mid:comb(A,.5,B,.5)};
}
function coordinates(o,p){
 const u=sub(p,o.center),[a,b,c]=o.d,T=dot(cross(a,b),c);
 return [dot(u,cross(b,c))/T/o.f.half[0],dot(u,cross(c,a))/T/o.f.half[1],o.f.half[2]?dot(u,c)/o.f.half[2]:0]
}
// 多条棱同时为最短时，逐帧换最近点会让镜头跳动。固定末姿态的材料位置。
function witness(P,B,x,p){
 const H=p.b>=P.face.length?backing(P):P;
 const z=scene(H,B.at(x)),A=z.solids[p.a],C=z.solids[p.b];
 const q=p.H!==undefined&&p.overlap>0?atEdge(z,p):nearest(A,C);
 const l=coordinates(A,q.a),r=coordinates(C,q.b);
 return {l,r,at(a,b){return {a:boxAt(a,...l),b:boxAt(b,...r)}}};
}
// 刻意改变退边以检验“相邻必先碰”。特殊组共用正向支路 I。
function special(id=0,value){
 if(id<2){
   const gap=value??(id?.25:.10);
   return panels(1,1,2.5,0,{pads:(i,j)=>Array(4).fill([15,20].includes(i+j*6)?gap:2.5)});
 }
 const h=value??(id===2?5:4);
 const base=sheet({id:3,anchor:1,law:1,wx:[1,1,.04,1,1,1]});
 const thick=(i,j)=>i+6*j===7||i+6*j===15;
 const pads=(i,j)=>{
   if(thick(i,j))return Array(4).fill(.125);
   const s=sin(base.a[[0,1,3,2][i%2+2*(j%2)]]),a=base.X.len[i]*25*.25*s,b=25*.25*s;
   return [a,a,b,b]
 };
 return panels(1,h,.125,0,{base,pads,thick:(i,j)=>thick(i,j)?h:.1})
}
// 递归排除所有早于窄区间的接触，在未排除的窗口里求投影的首次变号。
function findFirst(P,B=branch(P.s,-1),end=B.xmax,links=P.links){
 const C=clearance(P,B,1,end,{links,depth:18,safety:1e-9});
 if(C.ok)return {x:Infinity,ties:[],C};
 const {p0,p1,pending}=C.trouble;
 const lo=max(0,p0-1e-7),hi=min(end,p1+2e-6);
 const before=scene(P,B.at(lo)),after=scene(P,B.at(hi));
 const hits=[];
 // 从所有板对里复查窗内的根，避免相同角度多对同时相遇时漏报。
 for(let p of links){
   const a=sat(before,p).sep,b=sat(after,p).sep;
   if(a<-1e-9)throw Error('窗口之前已经穿过');
   if(b<=0&&a>=0){
     let x=bisect(x=>sat(scene(P,B.at(x)),p).sep,lo,hi,45);
     hits.push({...p,x})
   }
 }
 hits.sort((a,b)=>a.x-b.x||a.a-b.a||a.b-b.b);
 const x=hits[0]?.x;
 if(x===undefined||x-p1>2.1e-6||x<p0-2e-10)throw Error('接触未定，需进一步缩小步长');
 return {x,ties:hits.filter(t=>t.x-x<1e-9),C};
}
function specialLimit(id=0,value){
 const P=special(id,value),B=branch(P.s,-1);
 const H=backing(P),boards=findFirst(P,B);
 const skin=findFirst(H,B,min(boards.x+.00001,B.xmax));
 return {P,H,B,boards,skin,first:skin.x<boards.x?skin:boards};
}
function scenario(i){
 const cases=[
  [.85,.4,.40,1,'0.40 mm'],[.85,.4,.42,1,'0.42 mm'],
  [.85,.4,1.60,1,'1.60 mm'],[.85,.4,1.62,1,'1.62 mm'],
  [.77,.3,1.5,0,'整纸惯量'],[.77,.3,1.5,1,'切去缝边'],[.77,.3,1.5,2,'补回总重']
 ];
 const [z,h,g,rule,name]=cases[i];
 const p=source4(6,h,g,z);
 return {p,z,rule,name,c:.141};
}
return {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,nearest,backing,special,findFirst,specialLimit,scenario,coordinates,witness};
})();
if(typeof module!=='undefined')module.exports=Thick;
