'use strict';
// 独立地从 3D 边向量及 Gram 矩阵复核伸缩。使用正投影像素占据率比较轮廓。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').split('<script>')[1];
const {unpack,material,initialize,intersections,setups,bends,last,cameraRot,bounds}=Function(html.split('const snapshot=')[0]+';return kernel();')();
const snapshots=JSON.parse(html.split('const snapshot=')[1].split(';')[0]);
const {min,max,floor,ceil,abs,sqrt,hypot}=Math;
function gram(x,a,b,c){
 const u=[0,1,2].map(k=>x[b+k]-x[a+k]),v=[0,1,2].map(k=>x[c+k]-x[a+k]);
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
 const A=hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])/2;
 return [dot(u,u),dot(u,v),dot(v,v),A];
}
function check(m,x,r){
 const {src:{tri,base},elements}=m;
 let err=0,area=0,bad=0,peak=0;
 for(let j=0;j<elements.length;j++){
   const {a,b,c}=elements[j],i=3*j;
   const [u,v,w,A]=gram(base,3*tri[i],3*tri[i+1],3*tri[i+2]),[e,f,g,B]=gram(x,a,b,c);
   const prod=B/A,q=(w*e+u*g-2*f*v)/(4*A*A);
   const hi=sqrt((q+sqrt(max(0,q*q-4*prod*prod)))/2),lo=prod/hi,d=max(hi-1,1-lo);
   area+=A;peak=max(peak,d);if(d>.1)bad+=A;
   err+=A*((hi-1)**2+(lo-1)**2);
 }
 assert.ok(abs(bad/area-r.large)<1e-10&&abs(peak-r.peak)<1e-6&&abs(sqrt(err/(2*area))-r.deformation)<2e-8);
}
// 复核素材 09 的开边穿过三角面判据。写法独立于页面，阈值相同。
function collide(sheet){
 const {data:d,index:a}=sheet;
 const pt=j=>[d[j*11],d[j*11+1],d[j*11+2]];
 const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
 const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
 const cross=([x,y,z],[X,Y,Z])=>[y*Z-z*Y,z*X-x*Z,x*Y-y*X];
 const hits=[];
 function pierce([A,B,C],p,q){
   const v=sub(p,q),e=sub(B,A),f=sub(C,A),w=sub(p,A),N=cross(e,f),l=dot(N,v);
   if(Math.abs(l)<1e-12)return false;
   const u=dot(w,N)/l;if(u<1e-5||u>1-1e-5)return false;
   const b=dot(w,cross(f,v))/l, c=dot(w,cross(v,e))/l;
   return b>1e-5&&c>1e-5&&b+c<1-1e-5;
 }
 const all=[];
 for(let i=0;i<a.length;i+=3){
   let v=[pt(a[i]),pt(a[i+1]),pt(a[i+2])],L=[],R=[];
   for(let k=0;k<3;k++){L.push(Math.min(...v.map(p=>p[k])));R.push(Math.max(...v.map(p=>p[k])))}
   all.push({v,L,R,i});
 }
 all.sort((a,b)=>a.L[0]-b.L[0]);let total=0;
 for(let j=0;j<all.length;j++){
   const p=all[j];
   for(let m=j+1;m<all.length;m++){
     const q=all[m];
     if(q.L[0]>p.R[0])break;
     if(p.L[1]>q.R[1]||p.R[1]<q.L[1]||p.L[2]>q.R[2]||p.R[2]<q.L[2])continue;
     for(let k=0;k<3;k++)if(pierce(p.v,q.v[k],q.v[(k+1)%3])||pierce(q.v,p.v[k],p.v[(k+1)%3])){
       if(hits.length<8)hits.push([p.i/3,q.i/3]);
       total++;break;
     }
   }
 }
 return [total,hits];
}

function oldHits(m,x){
 const data=new Float64Array(m.n*11);
 m.dof.forEach((v,i)=>data.set(x.subarray(3*v,3*v+3),11*i));
 return collide({data,index:m.src.tri})[0];
}
function silhouette(m,x,view,N){
 let sum=0;
 const {center,size}=bounds(m.target),factor=.93*N/hypot(...size);
 for(const turn of [-.75,0,.75]){
   const r=cameraRot(view.yaw+turn,view.pitch,view.roll);
   function mask(x){
     const M=new Uint8Array(N*N),uv=new Float64Array(x.length);
     for(let j=0;j<x.length;j+=3){
       const a=x[j]-center[0],b=x[j+1]-center[1],c=x[j+2]-center[2];
       uv[j]=(a*r[0]+b*r[3]+c*r[6])*factor+.5*N-.5;
       uv[j+1]=(a*r[1]+b*r[4]+c*r[7])*factor+.5*N-.5;
     }
     for(const {a,b,c} of m.elements){
       const X=uv[a],Y=uv[a+1],U=uv[b],V=uv[b+1],P=uv[c],Q=uv[c+1];
       const dx=U-X,dy=V-Y,ex=P-X,ey=Q-Y,D=dx*ey-dy*ex;
       if(abs(D)<1e-12)continue;
       const lx=ceil(min(X,U,P)),ly=ceil(min(Y,V,Q)),hx=floor(max(X,U,P)),hy=floor(max(Y,V,Q));
       assert.ok(lx>=0&&ly>=0&&hx<N&&hy<N,'投影超出窗口');
       for(let y=ly;y<=hy;y++)for(let x=lx;x<=hx;x++){
         const u=((x-X)*ey-(y-Y)*ex)/D,v=(dx*(y-Y)-dy*(x-X))/D;
         if(u>=-1e-10&&v>=-1e-10&&u+v<=1+1e-10)M[y*N+x]=1;
       }
     }
     return M;
   }
   const A=mask(m.target),B=mask(x);
   let both=0,either=0;
   for(let i=0;i<A.length;i++){both+=A[i]&B[i];either+=A[i]|B[i]}
   sum+=1-both/either;
 }
 return sum/3;
}
function slope(m,x){
 let angle=0;
 for(const {a,b,c,A} of m.elements){
   function unit(x){
     const u=x[b]-x[a],v=x[b+1]-x[a+1],w=x[b+2]-x[a+2],p=x[c]-x[a],q=x[c+1]-x[a+1],s=x[c+2]-x[a+2];
     const N=[v*s-w*q,w*p-u*s,u*q-v*p],l=hypot(...N);
     return N.map(n=>n/l);
   }
   const [d,e,f]=unit(x),[p,q,r]=unit(m.target);
   angle+=A*Math.acos(max(-1,min(1,p*d+q*e+r*f)));
 }
 return angle/m.total*180/Math.PI;
}
function reproduce(){
 const table=['编号,名称,位置权重,抗弯系数,初始超限%,末态超限%,主伸缩均方根%,局部最大%,点位偏移均方根%,点位偏移最大%,平均法线偏转度,轮廓差512%,轮廓差1024%,穿插步数,首个穿插步,穿插最多步,穿插峰值对数,末态穿插对数,末步最大增量%,末值目标函数'];
 const pct=n=>(n*100).toFixed(5);
 let count=0,delta=0;
 for(let id=0;id<snapshots.length;id++){
   const m=material(unpack(snapshots[id])),setup=setups[id],{weight}=setup;
   for(const bend of bends){
     const sim=initialize(m,weight,bend),r0=sim.measure();check(m,sim.x,r0);
     let prev=Infinity,num=0,first=0,peak=0,when=0,hits=0,r;
     for(let i=0;i<=last;i++){
       if(i)sim.step();
       r=sim.measure();
       assert.ok(r.energy<=prev+1e-11&&r.pass===i,'目标函数增加或计数错误');
       prev=r.energy;
       hits=intersections(m,sim.x).length;
       if([0,3,48,96].includes(i))assert.equal(hits,oldHits(m,sim.x));
       if(i===0)assert.equal(hits,0);
       if(hits){if(!num)first=i;num++}
       if(hits>peak){peak=hits;when=i}
       count++;
     }
     check(m,sim.x,r);
     if(bend>0)assert.equal(num,0);
     if(!bend&&id===0)assert.equal(hits,17);
     if(!bend&&id===3){assert.equal(num,76);assert.equal(hits,0)}
     if(!bend&&id===5)assert.ok(r.deformation<1e-6&&r.shift<1e-6);
     const s512=silhouette(m,sim.x,setup,512),s1024=silhouette(m,sim.x,setup,1024);
     delta=max(delta,abs(s512-s1024));
     const line=[m.src.id,m.src.title,weight,bend,...[r0.large,r.large,r.deformation,r.peak,r.shift,r.maxDrift].map(pct),
       slope(m,sim.x).toFixed(5),pct(s512),pct(s1024),num,first||'',when||'',peak,hits,pct(r.maxMove),r.energy.toPrecision(8)];
     table.push(line.join(','));
     console.log(m.src.title,bend,pct(r.large),pct(s1024),num,when,peak);
   }
 }
 const result=table.join('\n')+'\n',file=path.join(__dirname,'松弛对照.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,result);
 else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r',''),result);
 console.log(count,'个状态。两档投影轮廓差最多相差',pct(delta),'个百分点');
}
if(require.main===module)reproduce();
module.exports={silhouette,check,slope,oldHits};
