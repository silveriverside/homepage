'use strict';
// 求解器只读取封存在本页内的原片与撤力前状态，保留几何编号，按同一材料坐标比较。
const fs=require('node:fs'),path=require('node:path');
const {abs,min,max,sqrt,hypot,sin,cos,PI}=Math;
const bound=(a,b,c)=>min(c,max(b,a)),sq=x=>x*x;
function unpack(s){
 const typed=(p,T)=>new T(Uint8Array.from(atob(p),x=>x.charCodeAt(0)).buffer);
 return {...s,base:typed(s.base,Float64Array),y:typed(s.y,Float64Array),tri:typed(s.tri,Uint16Array),group:typed(s.group,Uint16Array),uvm:typed(s.uvm,Int16Array)};
}
// 参考平面决定每片三角形的面积及两个材料方向。
function material(c){
 const {base,y,tri,pairs}=c,n=y.length/3;
 const rep=Int32Array.from({length:n},(_,j)=>j);
 for(const [a,b] of pairs)rep[b]=a;
 const index=new Map(),dof=rep.map(j=>{
   if(!index.has(j))index.set(j,index.size);
   return index.get(j);
 }),size=index.size;
 const target=new Float64Array(3*size),mass=new Float64Array(size),elements=[];
 for(let i=0;i<n;i++)for(let k=0;k<3;k++)target[3*dof[i]+k]=y[3*i+k];
 let total=0;
 for(let j=0;j<tri.length;j+=3){
   const a=tri[j],b=tri[j+1],c=tri[j+2];
   const edge=(i,k)=>[base[3*i]-base[3*k],base[3*i+1]-base[3*k+1],base[3*i+2]-base[3*k+2]];
   const e=edge(b,a),f=edge(c,a),l=hypot(...e),h=(e[0]*f[0]+e[1]*f[1]+e[2]*f[2])/l;
   const v=hypot(e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0])/l;
   const A=l*v*.5;
   if(!(A>1e-13))throw Error('参考三角形退化');
   const nodes=[dof[a],dof[b],dof[c]];
   const u=[-1/l,1/l,0],w=[(h/l-1)/v,-h/(l*v),1/v];
   for(const p of nodes)mass[p]+=A/3;
   total+=A;
   elements.push({A,nodes,u,w,a:3*nodes[0],b:3*nodes[1],c:3*nodes[2],s:1/l,t:-h/(l*v),r:1/v});
 }
 return {n,dof,size,target,mass,elements,total,src:c};
}
// 通过参考两侧面积之和的三分之一分配一条内边的弯曲带宽。
function hinges(mesh,bend,yieldK){
 const {elements,src:{base,tri},dof,total}=mesh,edges=new Map(),rows=[];

 for(let t=0;t<tri.length;t++){
   const i=3*(t/3|0),a=tri[t],b=tri[i+(t+1)%3],c=tri[i+(t+2)%3];
   let j=a,k=b;
   if(dof[j]>dof[k]){j=b;k=a}
   const p=dof[j],q=dof[k],code=p*dof.length+q;
   const dx=base[k*3]-base[j*3],dy=base[k*3+1]-base[j*3+1],dz=base[k*3+2]-base[j*3+2],l=hypot(dx,dy,dz);
   const rho=(dx*(base[3*c]-base[3*j])+dy*(base[3*c+1]-base[3*j+1])+dz*(base[3*c+2]-base[3*j+2]))/(l*l);
   const h=2*elements[i/3].A/l,opp=dof[c];
   if(!edges.has(code)){edges.set(code,{h,rho,opp});continue}
   const other=edges.get(code),H=other.h,R=other.rho;
   const nodes=[p,q,opp,other.opp],grad=[(rho-1)/h+(R-1)/H,-rho/h-R/H,1/h,1/H];
   const width=(h+H)/3,K=bend*l/width,Y=yieldK*width;
   rows.push({nodes,grad,K,Y,width,l,a:3*p,b:3*q,c:3*opp,d:3*other.opp});
 }
 return rows;
}
// 构造稀疏分解，给三个分量使用同一逆算子。这里只用作预条件，不会用平面刚度替代最终的弯矩。
function factor(mesh,lambda,rows){
 const {size,mass,elements}=mesh,live=new Uint8Array(size).fill(1);
 const matrix=Array.from(live,()=>new Map()),diagonal=mass.map(a=>a*lambda);
 for(const {nodes,u,w,A} of elements)for(let j=0;j<3;j++)for(let k=0;k<3;k++){
   const a=nodes[j],b=nodes[k],v=A*(u[j]*u[k]+w[j]*w[k]);
   if(a===b)diagonal[a]+=v;
   else matrix[a].set(b,(matrix[a].get(b)||0)+v);
 }
 for(const {nodes,grad,K} of rows)for(let i=0;i<4;i++)for(let j=0;j<4;j++){
   const a=nodes[i],b=nodes[j],v=K*grad[i]*grad[j];
   if(a===b)diagonal[a]+=v;
   else matrix[a].set(b,(matrix[a].get(b)||0)+v);
 }
 const order=new Int32Array(size),offsets=new Int32Array(size+1),cols=[],values=[];
 for(let row=0;row<size;row++){
   let best=size,p=-1;
   for(let k=0;k<size;k++)if(live[k]&&matrix[k].size<best){best=matrix[k].size;p=k}
   const d=diagonal[p];
   if(!(d>0))throw Error('系统失去正定性');
   order[row]=p;live[p]=0;
   const list=matrix[p];offsets[row]=cols.length;
   for(const [a,x] of list){
     const r=matrix[a],ratio=x/d;
     r.delete(p);cols.push(3*a);values.push(ratio);
     for(const [b,y] of list){
       if(a===b)diagonal[a]-=ratio*y;
       else r.set(b,(r.get(b)||0)-ratio*y);
     }
   }
   list.clear();
 }
 offsets[size]=cols.length;
 const js=Int32Array.from(cols),weights=Float64Array.from(values);
 function solve(B){
   for(let k=0;k<size;k++){
     const r=order[k],p=3*r,x=B[p],y=B[p+1],z=B[p+2];
     for(let h=offsets[k];h<offsets[k+1];h++){
       const q=js[h],w=weights[h];
       B[q]-=x*w;B[q+1]-=y*w;B[q+2]-=z*w;
     }
     B[p]/=diagonal[r];B[p+1]/=diagonal[r];B[p+2]/=diagonal[r];
   }
   for(let k=size-1;k>=0;k--){
     const p=3*order[k];
     let x=B[p],y=B[p+1],z=B[p+2];
     for(let h=offsets[k];h<offsets[k+1];h++){
       const q=js[h],w=weights[h];
       x-=w*B[q];y-=w*B[q+1];z-=w*B[q+2];
     }
     B[p]=x;B[p+1]=y;B[p+2]=z;
   }
   return B;
 }
 return {solve,nonzeros:js.length};
}
// 两个主伸长相对初始平面的偏差。
function metric(mesh,x,strain,lambda=0,rows=[],pass=0,maxMove=0){
   const {size,elements,mass,target,total}=mesh;
   let maxDrift=0,shift=0,err=0,bad=0,peak=0,thin=0,thick=0;
   for(let j=0;j<size;j++){
     const i=3*j,dev=sq(x[i]-target[i])+sq(x[i+1]-target[i+1])+sq(x[i+2]-target[i+2]);
     shift+=dev*mass[j];maxDrift=max(maxDrift,dev);
   }
   for(let j=0;j<elements.length;j++){
     const {a,b,c,s,t,r,A}=elements[j];
     const ux=x[b]-x[a],uy=x[b+1]-x[a+1],uz=x[b+2]-x[a+2];
     const p=ux*s,q=uy*s,h=uz*s;
     const f=t*ux+r*(x[c]-x[a]),g=t*uy+r*(x[c+1]-x[a+1]),d=t*uz+r*(x[c+2]-x[a+2]);
     const E=p*p+q*q+h*h,F=p*f+q*g+h*d,G=f*f+g*g+d*d;
     const det=sqrt(sq(q*d-h*g)+sq(h*f-p*d)+sq(p*g-q*f));
     const hi=sqrt(.5*(E+G+sqrt(sq(E-G)+4*F*F))),lo=det/hi;
     const dev=max(hi-1,1-lo);
     strain[j]=hi-1>1-lo?hi-1:lo-1;
     if(dev>.1)bad+=A;
     if(hi>1.1)thick+=A;if(lo<.9)thin+=A;
     err+=A*(sq(hi-1)+sq(lo-1));peak=max(peak,dev);
   }
   let bending=0;
   for(const {nodes:n,grad:q,K} of rows)for(let k=0;k<3;k++)
     bending+=K*sq(q[0]*x[3*n[0]+k]+q[1]*x[3*n[1]+k]+q[2]*x[3*n[2]+k]+q[3]*x[3*n[3]+k]);
   return {pass,maxMove,bending:bending/total,energy:(err+lambda*shift+bending)/total,deformation:sqrt(err/(2*total)),large:bad/total,
     thin:thin/total,thick:thick/total,peak,shift:sqrt(shift)/total,maxDrift:sqrt(maxDrift/total)};
 }


const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s};
const add=(a,v,b)=>{for(let i=0;i<a.length;i++)a[i]+=v*b[i]};
const rd=180/PI;
// 用原始平面坐标拟合两个方向，去掉平移和整片倾斜，保留板面的长波翘曲。
// X,Y 两个加权一阶矩的叉乘与最小二乘仿射拟合的法向量同向。
function heights(mesh,x){
 const {mass,total,src:{base}}=mesh;
 let X=0,Y=0,Z=0,U=0,V=0;
 for(let i=0,j=0;i<x.length;i+=3,j++){
   const m=mass[j]/total;
   X+=x[i]*m;Y+=x[i+1]*m;Z+=x[i+2]*m;
   U+=base[i]*m;V+=base[i+1]*m;
 }
 let a=0,b=0,c=0,d=0,e=0,f=0;
 for(let i=0,j=0;i<x.length;i+=3,j++){
   const u=mass[j]*(base[i]-U),v=mass[j]*(base[i+1]-V);
   a+=x[i]*u;b+=x[i+1]*u;c+=x[i+2]*u;
   d+=x[i]*v;e+=x[i+1]*v;f+=x[i+2]*v;
 }
 const nx=b*f-c*e,ny=c*d-a*f,nz=a*e-b*d,t=1/hypot(nx,ny,nz);
 const out=mass.slice();
 for(let i=0,j=0;i<x.length;i+=3,j++)out[j]=t*((x[i]-X)*nx+(x[i+1]-Y)*ny+(x[i+2]-Z)*nz);
 return out;
}
function amplitude(mesh,h,ref){
 const {mass,total}=mesh;
 let l=0,r=0,m=0;
 for(let i=0;i<h.length;i++){
   const a=mass[i];l+=a*h[i]*h[i];r+=a*ref[i]*ref[i];m+=a*h[i]*ref[i];
 }
 return {relief:m/r,corr:l<1e-24?0:m/sqrt(l*r),extra:sqrt(max(0,l-m*m/r)/r),rms:sqrt(l)/total,range:(max(...h)-min(...h))/sqrt(total)};
}
// 与准静态对照使用同一无塑性势能，另外允许一次大刚度移动目标表示隐式惯性项。
function sheet(c){
 const mesh=material(c),{mass,total,elements,size}=mesh,L=sqrt(total),base=c.base;
 if(base.length!==3*size||c.pairs.length)throw Error('网格需要单张平片');
 const hinges0=hinges(mesh,(.006*L)**2/12,0),edge=hinges0.length;
 const x=base.slice(),goal=x.slice(),phi=new Float64Array(edge);
 let lambda=0;
 function die(a,strength){
   lambda=strength/total;
   for(let i=0;i<x.length;i++)goal[i]=base[i]+(c.y[i]-base[i])*(i%3===2?a:a*a);
 }
 let ebend=0,etool=0,eface=0;
 function evaluate(v,grad,commit=false){
   let tool=0,en=0,eb=0;
   for(let i=0;i<v.length;i+=3){
     const k=lambda*mass[i/3],dx=v[i]-goal[i],dy=v[i+1]-goal[i+1],dz=v[i+2]-goal[i+2];
     grad[i]=k*dx;grad[i+1]=k*dy;grad[i+2]=k*dz;
     tool+=k*(dx*dx+dy*dy+dz*dz);
   }
   // 3×2 极分解。纯弹性时，能量为两主伸长相对 1 的偏差平方和的一半，乘原片面积。
   for(let j=0;j<elements.length;j++){
     const {a,b,c,s,t,r,A}=elements[j];
     const ix=v[b]-v[a],iy=v[b+1]-v[a+1],iz=v[b+2]-v[a+2];
     const p=ix*s,q=iy*s,h=iz*s;
     const f=t*ix+r*(v[c]-v[a]),g=t*iy+r*(v[c+1]-v[a+1]),d=t*iz+r*(v[c+2]-v[a+2]);
     const E=p*p+q*q+h*h,F=p*f+q*g+h*d,G=f*f+g*g+d*d;
     const det=sqrt(sq(q*d-h*g)+sq(h*f-p*d)+sq(p*g-q*f));
     if(det<.1)return Infinity;
     const trace=sqrt(E+G+2*det),k=1/(det*trace),aa=1-(G+det)*k,ab=F*k,bb=1-(E+det)*k;
     const rx=p*aa+f*ab,ry=q*aa+g*ab,rz=h*aa+d*ab;
     const sx=p*ab+f*bb,sy=q*ab+g*bb,sz=h*ab+d*bb;
     en+=A*(rx*rx+ry*ry+rz*rz+sx*sx+sy*sy+sz*sz);
     const vx=A*(s*rx+t*sx),vy=A*(s*ry+t*sy),vz=A*(s*rz+t*sz);
     const wx=A*r*sx,wy=A*r*sy,wz=A*r*sz;
     grad[a]-=vx+wx;grad[a+1]-=vy+wy;grad[a+2]-=vz+wz;
     grad[b]+=vx;grad[b+1]+=vy;grad[b+2]+=vz;
     grad[c]+=wx;grad[c+1]+=wy;grad[c+2]+=wz;
   }
   // 公共边的有向二面角和几何导数。改变节点次序会变号，历史也始终沿用同一编号。
   for(let j=0;j<edge;j++){
     const {a,b,c,d,K}=hinges0[j];
     const u=v[b]-v[a],y=v[b+1]-v[a+1],h=v[b+2]-v[a+2],l2=u*u+y*y+h*h,l=sqrt(l2);
     const p=v[c]-v[a],q=v[c+1]-v[a+1],r=v[c+2]-v[a+2];
     const f=v[d]-v[a],g=v[d+1]-v[a+1],i=v[d+2]-v[a+2];
     const X=y*r-h*q,B=h*p-u*r,C=u*q-y*p;
     const U=g*h-i*y,V=i*u-f*h,W=f*y-g*u;
     const angle=Math.atan2(l*(X*f+B*g+C*i),X*U+B*V+C*W);
     if(abs(angle)>PI-1e-3||abs(angle-phi[j])>.78*PI)return Infinity;
     if(commit)phi[j]=angle;
     eb+=K*(angle*angle);
     const A=K*angle*l;
     const A1=A/(X*X+B*B+C*C),A2=A/(U*U+V*V+W*W);
     const tx=X*A1,ty=B*A1,tz=C*A1,ux=U*A2,uy=V*A2,uz=W*A2;
     const t=(p*u+q*y+r*h)/l2,o=(f*u+g*y+i*h)/l2;
     const bx=t*tx+o*ux,by=t*ty+o*uy,bz=t*tz+o*uz;
     grad[c]+=tx;grad[c+1]+=ty;grad[c+2]+=tz;
     grad[d]+=ux;grad[d+1]+=uy;grad[d+2]+=uz;
     grad[b]-=bx;grad[b+1]-=by;grad[b+2]-=bz;
     grad[a]+=bx-tx-ux;grad[a+1]+=by-ty-uy;grad[a+2]+=bz-tz-uz;
   }
   if(commit){ebend=.5*eb/total;eface=.5*en/total;etool=.5*tool/total}
   return (en+eb+tool)*.5;
 }
 let preco;
 const dual=grad=>sqrt(max(0,dot(grad,preco.solve(grad.slice())))/total);
 function setup(strength){
   preco=factor(mesh,(strength+1e-4)/total,hinges0);
 }
 // 用线搜索拒绝能量上升和退化的候选。只在接受一步后更新二面角。
 function relax({maxIter=160,tol=1e-6,memory=13}={}){
   const grad=new Float64Array(x.length),g2=grad.slice(),cand=grad.slice(),dir=grad.slice(),history=[];
   let e=evaluate(x,grad),start=e,back=0,iter=0;
   if(!isFinite(e))throw Error('无效起点');
   let resid=dual(grad);
   for(;iter<maxIter&&resid>tol;iter++){
     dir.set(grad);
     for(let j=history.length-1;j>=0;j--){
       const h=history[j];
       h.k=dot(h.dx,dir)/h.d;add(dir,-h.k,h.dy);
     }
     preco.solve(dir);
     for(const h of history)add(dir,h.k-dot(h.dy,dir)/h.d,h.dx);
     let slope=dot(dir,grad);
     if(!(slope>0))throw Error('下降方向失效');
     let alpha=1,value;
     while(true){
       for(let i=0;i<x.length;i++)cand[i]=x[i]-alpha*dir[i];
       value=evaluate(cand,g2);
       if(value<=e-1e-4*alpha*slope+1e-20*total)break;
       back++;alpha*=.5;
       if(alpha<1e-12)throw Error('无法降低势能 '+[iter,resid,slope,e,value]);
     }
     const h=history.length>=memory?history.shift():{dx:grad.slice(),dy:grad.slice()};
     for(let i=0;i<x.length;i++){
       h.dx[i]=cand[i]-x[i];h.dy[i]=g2[i]-grad[i];
     }
     h.d=dot(h.dx,h.dy);
     if(h.d>1e-18*total)history.push(h);
     x.set(cand);grad.set(g2);e=value;
     if(iter%8===7||iter===maxIter-1)resid=dual(grad);
   }
   const end=evaluate(x,grad,true);
   if(!Number.isFinite(end)||abs(e-end)>1e-11*total)throw Error('提交能量不一致');
   return {iter,back,resid:dual(grad),drop:(start-end)/total};
 }
 return {base,x,goal,mesh,hinges:hinges0,L,phi,precondition:setup,relax,evaluate,die,dual,energy:()=>({ebend,eface,etool})};
}
// 压缩只作用于回放缓存。对前一帧解码值作差，下一帧会消除上一帧的大部分舍入误差。
function compress(base){
 const prev=base.slice();
 return x=>{
   let a=0;for(let j=0;j<x.length;j++)a=max(a,abs(x[j]-prev[j]));
   if(a<1e-18)return [0,''];
   const k=a/32766,code=new Int16Array(x.length);
   for(let j=0;j<x.length;j++){code[j]=Math.round((x[j]-prev[j])/k);prev[j]+=code[j]*k}
   return [k,Buffer.from(code.buffer).toString('base64')];
 };
}
function decode(base,frames){
 let prev=base;
 return frames.map(f=>{
   const [k,data]=f.data;
   if(!k)return prev.slice();
   const bytes=Uint8Array.from(atob(data),s=>s.charCodeAt(0)),code=new Int16Array(bytes.buffer);
   if(code.length!==base.length)throw Error('帧长度不正确');
   const x=prev.map((v,i)=>v+code[i]*k);prev=x;return x;
 });
}

function prepare(c,progress=()=>{}){
 const b=sheet(c),{x}=b;
 let approx=-1,initial,relaxed,initialResid,relaxedResid;
 for(let i=0;i<=53;i++){
   const st=75*(1-max(0,i-36)/28)**4;
   const rate=75*4**Math.round(Math.log(st/75)/Math.log(4));
   if(rate!==approx){b.precondition(rate);approx=rate}
   b.die(min(1,i/36),st);
   const stats=b.relax({tol:2e-7,maxIter:420});
   progress(i,stats);
   if(i===52){initial=x.slice();initialResid=stats.resid}
   if(i===53){relaxed=x.slice();relaxedResid=stats.resid}
 }
 return {initial,relaxed,initialResid,relaxedResid};
}

const startLoad=75*(1-16/28)**4,nextLoad=75*(1-17/28)**4;
const conditions=[];
for(const c of [.8,.3,1.6]){
 for(const T of c===.8?[0,1,4,8,16,32]:[0,8,32]){
   for(const shape of T?[1,2]:[0]){
     conditions.push({id:conditions.length+1,c,T,shape,label:['突卸','匀速','缓启缓停'][shape]});
   }
 }
}
function loadAt(t,T,shape){
 if(!T||t>=T)return nextLoad;
 if(t<=0)return startLoad;
 const u=t/T,r=shape===1?u:u*u*(3-2*u);
 return startLoad+(nextLoad-startLoad)*r;
}
function release(raw){
 const c=unpack(raw);
 const float=v=>new Float64Array(Uint8Array.from(atob(v),x=>x.charCodeAt(0)).buffer);
 return {...c,initial:float(raw.initial),relaxed:float(raw.relaxed)};
}

// 能量以尚未改变模具时的能量为基准。参数功与模具对片材的功分别积分。
function timeline(c,{c:drag,T,shape,dt=.00625,duration=T+40,tol=7e-9,sub=.05},events={}){
 const b=sheet(c),{x,L,mesh,goal}=b,{total:S,mass}=mesh;
 const n=x.length,count=Math.round(duration/dt),stride=Math.round(sub/dt);
 if(!stride||abs(stride*dt-sub)>1e-10||abs(count*dt-duration)>1e-10||count%stride)throw Error('步长与缓存网格不匹配');
 const x0=c.initial.slice(),v0=x0.slice(),f0=x0.slice(),force=x0.slice(),v=x0.slice().fill(0);
 const reference=heights(mesh,c.y),strain=new Float64Array(mesh.elements.length);
 const tau=dt*L,lambda=(4+2*dt*drag)/sq(dt);
 const pack=compress(x0),angle=5808;
 let hold=loadAt(0,T,shape),oldHold=startLoad;
 let loss=0,num=0,closure=0,work=0,workCross=0,workSheet=0,toolDelta=0;
 const records=[],cache=[];
 b.precondition(lambda+nextLoad);
 x.set(x0);b.die(1,startLoad);
 const initialE=b.evaluate(x,force,true)/S;
 const initialTool=b.energy().etool,initialSheet=initialE-initialTool;
 let base=initialE;
 function sample(i,solver){
   b.die(1,hold);
   const U=b.evaluate(x,force,true)/S;
   if(!isFinite(U))throw Error('表面无效 '+i);
   const {eface,ebend,etool}=b.energy();
   let K=0,acc=0,res=0,power=0,dx=0,speed=0;
   let wPar=0,wCross=0,wSheet=0;
   for(let j=0;j<n;j+=3){
     const m=mass[j/3],vn=sq(v[j])+sq(v[j+1])+sq(v[j+2]);
     K+=.5*m*vn;speed=max(speed,vn);
     for(let a=j;a<j+3;a++){
       const d=x[a]-x0[a],r=x[a]-goal[a],r0=x0[a]-goal[a];
       wPar+=m*(sq(r0)+sq(r));
       wCross+=m*r0*r;
       wSheet-=m*d*(oldHold*r0+hold*r);
       if(!i)continue;
       const dv=v[a]-v0[a],vel=d/tau;
       const f=.5*(force[a]+f0[a]);
       const mismatch=dv+tau*f/m+dt*drag*vel;
       res+=m*sq(mismatch);
       power+=d*f;
       dx+=m*sq(d);
       acc+=m*vel*mismatch;
     }
   }
   K/=S;
   const ds=hold-oldHold,dw=.25*ds*wPar/sq(S);
   work+=dw;
   workCross+=.5*ds*wCross/sq(S);
   workSheet+=.5*wSheet/sq(S);
   toolDelta+=.25*ds*dx/sq(S);
   loss+=drag*dt*dx/sq(tau)/S;
   num+=power/S-(U-base)+dw;
   closure+=acc/S;
   base=U;oldHold=hold;
   const h=heights(mesh,x),f=amplitude(mesh,h,reference),r=metric(mesh,x,strain);
   const row={i,tau:dt*i,hold,K:K/initialE,U:U/initialE,Uf:eface/initialE,Ub:ebend/initialE,Ut:etool/initialE,
     work:work/initialE,workCross:workCross/initialE,workSheet:workSheet/initialE,toolDelta:toolDelta/initialE,
     damping:loss/initialE,gap:(initialE+work-K-U-loss)/initialE,sheetGap:(initialSheet+workSheet-K-eface-ebend-loss)/initialE,
     defect:num/initialE,residual:closure/initialE,stepError:sqrt(res/S),
     ...f,edge:b.phi[angle]*rd,speed:sqrt(speed),peak:r.peak,large:r.large,...solver};
   if(abs(row.gap-(num-closure)/initialE)>2e-10||abs(row.U-row.Uf-row.Ub-row.Ut)>1e-10)throw Error('离散能量等式不成立 '+i);
   if(abs(row.work-row.workCross-row.toolDelta)>1e-10||abs(row.sheetGap+row.toolDelta-row.gap)>1e-10||
      abs(row.Ut-initialTool/initialE-row.workCross+row.workSheet)>1e-10)throw Error('两种功的离散关系不成立 '+i);
   records.push(row);
   if(i%stride===0)cache.push({data:pack(x),i});
   events.sample?.(row,b,v);
 }
 sample(0,{iter:0,resid:0});
 for(let i=1;i<=count;i++){
   x0.set(x);v0.set(v);f0.set(force);
   hold=loadAt(i*dt,T,shape);
   b.die(1,lambda+hold);
   for(let j=0;j<n;j++){
     const advance=(tau*v0[j]-.25*tau*tau*f0[j]/mass[j/3|0])/(1+.5*dt*drag);
     const z=x0[j]+advance;
     goal[j]=(lambda*z+hold*goal[j])/(lambda+hold);
     x[j]=z;
   }
   const solver=b.relax({maxIter:192,tol,memory:8});
   if(solver.resid>tol*2)throw Error('时间步残差超限 '+i+' '+solver.resid);
   for(let j=0;j<n;j++)v[j]=v0[j]+2*((x[j]-x0[j])/tau-v0[j]);
   sample(i,solver);
 }
 return {dt,stride,records,cache,initialE,initialTool,initialSheet};
}
function content(){
 const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
 const get=k=>{const marker='const '+k+'=',i=html.indexOf(marker);
   return i<0?null:JSON.parse(html.slice(i+marker.length,html.indexOf(';',i)))};
 return {c:release(get('frozen')),tracks:get('tracks')};
}
function run(c,cond){
 const C=require('./sweep.cjs').sweep(c.tri,c.base),prev=c.initial.slice();
 const data=timeline(c,cond,{sample:(row,b)=>{
   if(row.i)C.interval(prev,b.x);
   prev.set(b.x);
 }});
 return {...data,label:cond.label,cond,ccd:C.stat};
}

const steps=[.025,.0125,.00625];
function calc(id,level,extra={}){
 if(!conditions[id-1]||!steps[level])throw Error('编号 1 到 21，步长档 0、1、2');
 const {c}=content();
 const q=conditions[id-1],cond={...q,dt:steps[level],duration:q.T+40,sub:.05,...extra};
 return run(c,cond);
}
function first(R,k='edge'){
 const j=R.findIndex(x=>x[k]<0);
 if(j<1)return null;
 const l=R[j-1],r=R[j];
 return l.tau+(r.tau-l.tau)*l[k]/(l[k]-r[k]);
}
function peak(R,k='K'){return R.reduce((m,x)=>x[k]>m[k]?x:m)}
module.exports={content,sheet,metric,heights,amplitude,conditions,startLoad,nextLoad,run,decode,compress,prepare,timeline,calc,first,peak,steps,loadAt};
if(require.main===module){
 const argv=process.argv.slice(2),opt=(k,d)=>argv.find(s=>s.startsWith('--'+k+'='))?.slice(k.length+3)??d;
 if(argv.includes('--prepare')){
   const {c}=content(),a=prepare(c);
   for(const k of ['initial','relaxed']){
     const d=max(...a[k].map((v,i)=>abs(v-c[k][i])));
     if(d>1e-5)throw Error('准静态节点与缓存有出入 '+d);
     console.log(k,'最大坐标误差',d);
   }
   if(!opt('case'))process.exit(0);
 }
 const id=Number(opt('case',6)),level=Number(opt('level',1)),out=opt('out');
 const r=calc(id,level);
 if(r.ccd.unresolved)throw Error('出现未分离区间');
 console.log('路径',id,'步长',r.dt,'首次反向',first(r.records),'动能峰值',peak(r.records).K,'末角',r.records.at(-1).edge);
 if(out)fs.writeFileSync(out,JSON.stringify(r));
}
