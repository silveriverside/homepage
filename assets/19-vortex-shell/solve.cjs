'use strict';
// 求解器只读取封存在本页内的原片与模具，保留几何编号，按同一材料坐标比较。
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
// 先沿 x 扫过包围盒，再以开线段和三角面相交的严格内点计数。排除共边三角形。
function intersections(mesh,x){
 const {elements}=mesh;
 const boxes=new Array(elements.length),hits=[];
 for(let j=0;j<elements.length;j++){
   const {a,b,c}=elements[j];
   const lx=min(x[a],x[b],x[c]),hx=max(x[a],x[b],x[c]);
   const ly=min(x[a+1],x[b+1],x[c+1]),hy=max(x[a+1],x[b+1],x[c+1]);
   const lz=min(x[a+2],x[b+2],x[c+2]),hz=max(x[a+2],x[b+2],x[c+2]);
   const bx=x[b]-x[a],by=x[b+1]-x[a+1],bz=x[b+2]-x[a+2];
   const cx=x[c]-x[a],cy=x[c+1]-x[a+1],cz=x[c+2]-x[a+2];
   const nx=by*cz-bz*cy,ny=bz*cx-bx*cz,nz=bx*cy-by*cx;
   boxes[j]={a,b,c,lx,hx,ly,hy,lz,hz,bx,by,bz,cx,cy,cz,nx,ny,nz,j};
 }
 function edge(p,q,r){
   if(q===p.a||q===p.b||q===p.c||r===p.a||r===p.b||r===p.c)return false;
   const vx=x[q]-x[r],vy=x[q+1]-x[r+1],vz=x[q+2]-x[r+2];
   const den=p.nx*vx+p.ny*vy+p.nz*vz;
   if(abs(den)<1e-12)return false;
   const dx=x[q]-x[p.a],dy=x[q+1]-x[p.a+1],dz=x[q+2]-x[p.a+2];
   const u=(dx*p.nx+dy*p.ny+dz*p.nz)/den;
   if(u<1e-5||u>1-1e-5)return false;
   const rx=vy*dz-vz*dy,ry=vz*dx-vx*dz,rz=vx*dy-vy*dx;
   const b=(p.cx*rx+p.cy*ry+p.cz*rz)/den;
   const c=-(p.bx*rx+p.by*ry+p.bz*rz)/den;
   return b>1e-5&&c>1e-5&&b+c<1-1e-5;
 }
 boxes.sort((p,q)=>p.lx-q.lx);
 for(let j=0;j<boxes.length;j++){
   const p=boxes[j];
   for(let k=j+1;k<boxes.length;k++){
     const q=boxes[k];
     if(q.lx>p.hx)break;
     if(p.hy<q.ly||q.hy<p.ly||p.hz<q.lz||q.hz<p.lz)continue;
     if(edge(p,q.a,q.b)||edge(p,q.b,q.c)||edge(p,q.c,q.a)||edge(q,p.a,p.b)||edge(q,p.b,p.c)||edge(q,p.c,p.a))hits.push([p.j,q.j]);
   }
 }
 return hits;
}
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
function fibers(n){
 // [0,1] 高斯积分，通过对称性代表整个截面。
 const z=new Float64Array(n),w=z.slice();
 for(let i=0;i<n;i++){
   let r=cos(PI*(i+.75)/(n+.5)),h=0;
   for(let j=0;j<18;j++){
     let v=1,x=r;
     for(let k=1;k<n;k++){const p=((2*k+1)*r*x-k*v)/(k+1);v=x;x=p}
     h=n*(v-r*x)/(1-r*r);const q=r-x/h;
     if(abs(q-r)<2e-16)break;
     r=q;
   }
   z[i]=.5*(1+r);w[i]=3/((1-r*r)*h*h);
 }
 return {z,w};
}
function sheet(c,{thick=.004,yieldK=2,order=6,hard=-1,mould=c.y,over=1,softXY=1}={}){
 const mesh=material(c),{mass,total,elements,target,size}=mesh,L=sqrt(total),base=c.base;
 if(base.length!==3*size||c.pairs.length)throw Error('只支持整片平面');
 const reference=heights(mesh,target);
 const hinges0=hinges(mesh,(thick*L)**2/12,yieldK/L);
 const edge=hinges0.length,x=base.slice(),plastic=new Float64Array(order*edge),goal=x.slice(),phi=new Float64Array(edge);
 const sheetYield=yieldK*thick*.5;
 const P=new Float64Array(elements.length*4);
 const {z,w}=fibers(order),strain=new Float64Array(elements.length);
 let iso=0,slip=0,yieldArea=0,worstPlastic=0,lambda=0,loss=0,membrane=0,bending=0,spring=0,increment=0,turn=0,active=0,peak=0;
 function die(a,strength){
   lambda=strength/total;
   for(let i=0;i<x.length;i++)goal[i]=base[i]+(mould[i]-base[i])*(i%3===2?over*a:a*a*softXY);
 }
 function evaluate(v,grad,commit=false){
   let isoSum=0,planeD=0,changed=0,maxP=0,tool=0,en=0,eb=0,diss=0,big=0,limit=0,used=0;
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
     let aa,ab,bb;
     const trace=sqrt(E+G+2*det);
     if(hard>=0&&yieldK>0){
       // 膜内塑性应变以右伸长张量为基准。增量消元后对 U 的应力取包络导数。
       const a=(E+det)/trace,b=F/trace,c=(G+det)/trace,h=4*j;
       const X=a-1-P[h],Y=b-P[h+1],Z=c-1-P[h+2],alpha=P[h+3];
       const trial=sqrt(X*X+2*Y*Y+Z*Z);
       const delta=max(0,(trial-sheetYield-hard*alpha)/(1+hard));
       const f=trial>0?delta/trial:0,fac=1-f;
       en+=A*sq(trial-delta);isoSum+=A*hard*sq(alpha+delta);
       planeD+=A*sheetYield*delta;
       if(commit){
         P[h]+=f*X;P[h+1]+=f*Y;P[h+2]+=f*Z;P[h+3]+=delta;
         maxP=max(maxP,P[h+3]);if(P[h+3]>1e-10)changed+=A;
       }
       // 求 U D + D U = 2 T，因而 ∂W/∂F = FD。
       ab=(2*Y-b*(X/a+Z/c))*fac*a*c/(trace*det);
       aa=(fac*X-b*ab)/a;bb=(fac*Z-b*ab)/c;
     }else{
       const k=1/(det*trace);aa=1-(G+det)*k;ab=F*k;bb=1-(E+det)*k;
     }
     const rx=p*aa+f*ab,ry=q*aa+g*ab,rz=h*aa+d*ab;
     const sx=p*ab+f*bb,sy=q*ab+g*bb,sz=h*ab+d*bb;
     if(hard<0||yieldK===0)en+=A*(rx*rx+ry*ry+rz*rz+sx*sx+sy*sy+sz*sz);
     const vx=A*(s*rx+t*sx),vy=A*(s*ry+t*sy),vz=A*(s*rz+t*sz);
     const wx=A*r*sx,wy=A*r*sy,wz=A*r*sz;
     grad[a]-=vx+wx;grad[a+1]-=vy+wy;grad[a+2]-=vz+wz;
     grad[b]+=vx;grad[b+1]+=vy;grad[b+2]+=vz;
     grad[c]+=wx;grad[c+1]+=wy;grad[c+2]+=wz;
   }
   // 公共边的有向二面角和几何导数。改变节点次序会变号，历史也始终沿用同一编号。
   for(let j=0;j<edge;j++){
     const {a,b,c,d,K,Y}=hinges0[j];
     const u=v[b]-v[a],y=v[b+1]-v[a+1],h=v[b+2]-v[a+2],l2=u*u+y*y+h*h,l=sqrt(l2);
     const p=v[c]-v[a],q=v[c+1]-v[a+1],r=v[c+2]-v[a+2];
     const f=v[d]-v[a],g=v[d+1]-v[a+1],i=v[d+2]-v[a+2];
     const X=y*r-h*q,B=h*p-u*r,C=u*q-y*p;
     const U=g*h-i*y,V=i*u-f*h,W=f*y-g*u;
     const angle=Math.atan2(l*(X*f+B*g+C*i),X*U+B*V+C*W);
     if(abs(angle)>PI-1e-3||abs(angle-phi[j])>.78*PI)return Infinity;
     if(commit){phi[j]=angle;big=max(big,abs(angle))}
     let moment=0,bend=0,plasticity=0,some=false;
     if(yieldK>0){
       for(let k=0;k<order;k++){
         const u=j*order+k,t=z[k]*angle,old=plastic[u],trial=t-old;
         const e=min(Y,max(-Y,trial)),advance=trial-e;
         bend+=w[k]*e*e;moment+=w[k]*e*z[k];
         plasticity+=w[k]*Y*abs(advance);
         if(commit){
           const value=plastic[u]=old+advance;
           if(abs(value)>1e-11)some=true;
           if(abs(advance)>1e-11)used++;
         }
       }
     }else{moment=angle;bend=angle*angle}
     if(some)limit++;
     eb+=K*bend;diss+=K*plasticity;
     const A=K*moment*l;
     const A1=A/(X*X+B*B+C*C),A2=A/(U*U+V*V+W*W);
     const tx=X*A1,ty=B*A1,tz=C*A1,ux=U*A2,uy=V*A2,uz=W*A2;
     const t=(p*u+q*y+r*h)/l2,o=(f*u+g*y+i*h)/l2;
     const bx=t*tx+o*ux,by=t*ty+o*uy,bz=t*tz+o*uz;
     grad[c]+=tx;grad[c+1]+=ty;grad[c+2]+=tz;
     grad[d]+=ux;grad[d+1]+=uy;grad[d+2]+=uz;
     grad[b]-=bx;grad[b+1]-=by;grad[b+2]-=bz;
     grad[a]+=bx-tx-ux;grad[a+1]+=by-ty-uy;grad[a+2]+=bz-tz-uz;
   }
   if(commit){
     spring=.5*tool/total;membrane=.5*en/total;bending=.5*eb/total;
     iso=.5*isoSum/total;slip=planeD/total;yieldArea=changed/total;worstPlastic=maxP;
     increment=(diss+planeD)/total;loss+=increment;
     turn=big*rd;active=limit;peak=used;
   }
   return (en+eb+tool+isoSum)*.5+diss+planeD;
 }
 let preco;
 const dual=grad=>sqrt(max(0,dot(grad,preco.solve(grad.slice())))/total);
 function setup(strength){
   preco=factor(mesh,(strength+1e-4)/total,hinges0);
 }
 function measure(){
   const z=metric(mesh,x,strain);
   const hits=intersections(mesh,x);
   const shape=amplitude(mesh,heights(mesh,x),reference);
   return {membrane,bending,iso,slip,yieldArea,worstPlastic,spring,increment,loss,turn,active,flow:peak,edges:edge,large:z.large,
     stretch:z.deformation,peak:z.peak,drift:z.shift,hits:hits.length,...shape};
 }
 // 用线搜索拒绝能量上升和退化的候选。回溯与方向估计期间塑性变量始终冻结。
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
   if(!Number.isFinite(end)||abs(e-end)>1e-11*total)throw Error('塑性提交不一致');
   return {iter,back,resid:dual(grad),drop:(start-end)/total};
 }
 return {base,P,x,goal,mesh,hinges:hinges0,L,phi,strain,plastic,precondition:setup,measure,relax,evaluate,die,dual,order};
}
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
function schedule(first,last,strength){
 const frames=[];
 for(let j=0;j<=first;j++)frames.push({a:j/first,st:strength});
 for(let j=1;j<=last;j++)frames.push({a:1,st:strength*(1-j/last)**4});
 return frames;
}
function run(c,mould,params,report=()=>{},inspect=()=>{}){
 const {first=36,last=28,strength=75,tol=2e-7,limit=420,order=6}=params;
 const b=sheet(c,{...params,mould}),{x,goal,mesh,L}=b;
 const grid=schedule(first,last,strength);
 const pack=compress(c.base),frames=[];
 const prev=x.slice(),toolForce=x.slice().fill(0);
 let work=0,diss=0,estimated=Infinity;
 const angle=b.phi.slice();
 const P=b.P.slice();
 for(const [id,{a,st}] of grid.entries()){
   const coefficient=st===0?0:strength*4**Math.round(Math.log(st/strength)/Math.log(4));
   if(estimated!==coefficient){b.precondition(coefficient);estimated=coefficient}
   b.die(a,st);
   const options={tol,maxIter:st===0?limit*9:st<.5?limit*3:limit};
   const opt=b.relax(options);
   const q=b.measure();
   let du=0,rigid=[0,0,0],change=0,Y=0,hardening=0;
   for(let i=0;i<x.length;i++){
     const f=st*mesh.mass[(i/3)|0]*(goal[i]-x[i])/mesh.total;
     const dx=x[i]-prev[i];
     work+=.5*(toolForce[i]+f)*dx/mesh.total;toolForce[i]=f;
     du=max(du,abs(dx)/L);rigid[i%3]+=f/L;
   }
   for(let i=0;i<angle.length;i++)change=max(change,abs(angle[i]-b.phi[i])*rd);
   for(let i=0;i<P.length;i+=4){
     const d=b.P[i+3]-P[i+3];
     Y=max(Y,d);
     hardening=max(hardening,abs(d-hypot(b.P[i]-P[i],Math.SQRT2*(b.P[i+1]-P[i+1]),b.P[i+2]-P[i+2])));
   }
   if(hardening>1e-10)throw Error('面内增量不一致');
   diss+=q.slip;
   const balance=work-q.membrane-q.iso-q.bending-q.loss;
   const f={id,a,st,...opt,...q,du,change,deltaPlastic:Y,force:hypot(...rigid),work,balance,planeLoss:diss};
   report(f,b);inspect(f,b);
   frames.push({...f,data:pack(x)});
   prev.set(x);angle.set(b.phi);P.set(b.P);
 }
 return {params:{first,last,strength,tol,limit,order,...params},frames};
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
function content(file=path.join(__dirname,'index.html')){
 const html=fs.readFileSync(file,'utf8'),get=k=>JSON.parse(html.split('const '+k+'=')[1].split(';')[0]);
 const raw=get('frozen'),c=unpack(raw);
 const corrected=new Float64Array(Uint8Array.from(atob(raw.relaxed),x=>x.charCodeAt(0)).buffer);
 return {c,tracks:get('tracks'),corrected};
}
function mould(c,corrected,ratio){
 if(!ratio)return c.y;
 if(ratio===1)return corrected;
 return c.y.map((v,i)=>v+ratio*(corrected[i]-v));
}
const lawNames=['纯弹性','折角塑性','折角与面内塑性'],dieNames=['原模','校正模','折中模'];
const caseName=i=>dieNames[Math.floor(i/3)]+' · '+lawNames[i%3];
module.exports={sheet,content,mould,caseName,material,run,metric,intersections,heights,amplitude,schedule,decode,fibers,unpack};
if(require.main===module){
 const {c,tracks,corrected}=content(),args=process.argv.slice(2);
 const all=args.includes('--all'),index=Number(args.find(x=>x.startsWith('--case='))?.slice(7)||3)-1;
 if(!(tracks[index]&&Number.isInteger(index)))throw Error('编号为 1 至 9');
 const fine=args.includes('--fine');
 for(let i=0;i<tracks.length;i++){
   if(!all&&i!==index)continue;
   const track=tracks[i],p={...track.params};
   if(fine){
     if(p.yieldK===0)Object.assign(p,{first:48,last:96,tol:5e-8,limit:930});
     else Object.assign(p,{first:72,last:56,order:10,limit:650,tol:8e-8});
   }
   const {frames}=run(c,mould(c,corrected,p.ratio),p,f=>{
     if(f.id%16===0)console.log(caseName(i),f.id,'残差',f.resid,'穿插对数',f.hits);
   });
   const z=frames.at(-1);
   console.log(caseName(i),'最大残差',max(...frames.map(r=>r.resid)),'松手后原纹起伏',z.relief,'超限比例',z.large,'峰值',z.peak);
   if(!fine){
     const diff=max(...frames.map((f,j)=>max(...[f.relief,f.large,f.peak].map((x,k)=>abs(x-track.values[j][k])))));
     const a=decode(c.base,frames),b=decode(c.base,track.frames.map(data=>({data})));
     let displacement=0;
     for(let j=0;j<a.length;j++)for(let k=0;k<a[j].length;k++)displacement=max(displacement,abs(a[j][k]-b[j][k]));
     console.log('三项指标最大差',diff,'缓存坐标最大差',displacement);
     if(!(diff<1e-4&&displacement<5e-5))throw Error('求解路径与归档有差异，请检查浮点环境及数据版本');
   }
 }
}
