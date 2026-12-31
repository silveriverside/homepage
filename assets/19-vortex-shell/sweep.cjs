'use strict';
// 只检验缓存解码后的折面与相邻帧之间的线性三维轨迹。
// 给每个不相邻的特征对找分离方向。一个固定方向只要在区间两端都严格分离，线性运动中便一直分离。
// 找不到同一方向时，二分时间重试。失败的区间计为未判定，不能用抽样代替。
const {min,max,sqrt,abs}=Math;
function sweep(tri,base,epsilon=1e-8,maxLevel=15){
 const count=base.length/3,faces=tri.length/3;
 const edges=[],seen=new Set();
 for(let i=0;i<tri.length;i++){
   const a=tri[i],b=tri[i-i%3+(i+1)%3],k=min(a,b)*count+max(a,b);
   if(!seen.has(k)){seen.add(k);edges.push(3*a,3*b)}
 }
 const n=edges.length/2;
 const stat={intervals:0,edgeCount:n,vf:0,ee:0,ve:0,subdivisions:0,maxDepth:0,unresolved:0,examples:[]};
 const vx=new Float64Array(base.length*2),ex=new Float64Array(n*6);
 const order=Array.from({length:n},(_,j)=>j),vertices=Array.from({length:count},(_,j)=>j);
 const storage=Array.from({length:maxLevel+3},()=>new Float64Array(12));
 const p=storage[0],q=storage[1];
 // 得到一组彼此分离的支持平面。V-E 是线段，V-F 是三角形，E-E 是平行四边形。
 function split(U,V,k,level){
   const M=storage[2+level],h=3*k;
   let x=0,y=0,z=0;
   for(let j=0;j<h;j+=3){
     x+=(M[j]=.5*(U[j]+V[j]));y+=(M[j+1]=.5*(U[j+1]+V[j+1]));z+=(M[j+2]=.5*(U[j+2]+V[j+2]));
   }
   function separates(a,b,c){
     const length=sqrt(a*a+b*b+c*c);
     if(!(length>0))return false;
     if(a*x+b*y+c*z<0){a=-a;b=-b;c=-c}
     const threshold=epsilon*length;
     for(let i=0;i<h;i+=3){
       if(U[i]*a+U[i+1]*b+U[i+2]*c<=threshold||V[i]*a+V[i+1]*b+V[i+2]*c<=threshold)return false;
     }
     return true;
   }
   if(separates(x,y,z))return true;
   if(k>2){
     const a=M[3]-M[0],b=M[4]-M[1],c=M[5]-M[2];
     const l=M[6]-M[0],m=M[7]-M[1],n=M[8]-M[2];
     if(separates(b*n-c*m,c*l-a*n,a*m-b*l))return true;
   }
   // 从原点向凸包的各边作投影。这里只用来寻找候选轴，最终判据始终用两端全部顶点。
   for(let i=0;i<(k===2?3:h);i+=3){
     const j=(i+3)%h;
     const a=M[j]-M[i],b=M[j+1]-M[i+1],c=M[j+2]-M[i+2];
     const s=min(1,max(0,-(a*M[i]+b*M[i+1]+c*M[i+2])/max(1e-35,a*a+b*b+c*c)));
     if(separates(M[i]+s*a,M[i+1]+s*b,M[i+2]+s*c))return true;
   }
   if(level>=maxLevel)return false;
   stat.subdivisions++;stat.maxDepth=max(stat.maxDepth,level+1);
   return split(U,M,k,level+1)&&split(M,V,k,level+1);
 }
 function record(kind,frame,indices){
   stat.unresolved++;
   if(stat.examples.length<16)stat.examples.push({kind,frame,indices:indices.map(x=>x/3)});
 }
 function interval(A,B){
   const frame=stat.intervals++;
   let dx=0;
   for(let i=0;i<count;i++){
     for(let k=0;k<3;k++){
       const a=A[i*3+k],b=B[i*3+k],t=i*6+k;
       if(!Number.isFinite(a)||!Number.isFinite(b))throw Error('位置非有限值');
       vx[t]=min(a,b)-epsilon;vx[t+3]=max(a,b)+epsilon;
     }
     dx=max(dx,vx[i*6+3]-vx[i*6]);
   }
   vertices.sort((i,j)=>vx[6*i]-vx[6*j]);
   for(let f=0;f<faces;f++){
     const a=tri[3*f]*3,b=tri[3*f+1]*3,c=tri[3*f+2]*3;
     // 任一三角形若退化，至少一个角点在对边上。
     for(let r=0;r<3;r++){
       const u=r===0?a:r===1?b:c,v=r===0?b:r===1?c:a,t=r===0?c:r===1?a:b;
       for(let k=0;k<3;k++){
         p[k]=A[u+k]-A[v+k];p[k+3]=A[u+k]-A[t+k];
         q[k]=B[u+k]-B[v+k];q[k+3]=B[u+k]-B[t+k];
       }
       stat.ve++;
       if(!split(p,q,2,0))record('角点与对边',frame,[u,v,t]);
     }
     const l=min(vx[2*a],vx[2*b],vx[2*c]),r=max(vx[2*a+3],vx[2*b+3],vx[2*c+3]);
     const d=min(vx[2*a+1],vx[2*b+1],vx[2*c+1]),u=max(vx[2*a+4],vx[2*b+4],vx[2*c+4]);
     const z=min(vx[2*a+2],vx[2*b+2],vx[2*c+2]),w=max(vx[2*a+5],vx[2*b+5],vx[2*c+5]);
     let lo=0,hi=count;
     while(lo<hi){const mid=(lo+hi)>>1;if(vx[vertices[mid]*6]<l-dx-epsilon)lo=mid+1;else hi=mid}
     for(let i=lo;i<count;i++){
       const pt=vertices[i]*3,s=pt*2;
       if(vx[s]>r)break;
       if(pt===a||pt===b||pt===c||vx[s+3]<l||vx[s+1]>u||vx[s+4]<d||vx[s+2]>w||vx[s+5]<z)continue;
       for(let k=0;k<3;k++){
         p[k]=A[pt+k]-A[a+k];p[k+3]=A[pt+k]-A[b+k];p[k+6]=A[pt+k]-A[c+k];
         q[k]=B[pt+k]-B[a+k];q[k+3]=B[pt+k]-B[b+k];q[k+6]=B[pt+k]-B[c+k];
       }
       stat.vf++;if(!split(p,q,3,0))record('点与面',frame,[pt,a,b,c]);
     }
   }
   for(let i=0;i<n;i++){
     const a=2*edges[2*i],b=2*edges[2*i+1];
     for(let k=0;k<3;k++){
       ex[6*i+k]=min(vx[a+k],vx[b+k]);ex[6*i+3+k]=max(vx[a+3+k],vx[b+3+k]);
     }
   }
   order.sort((i,j)=>ex[6*i]-ex[6*j]);
   for(let i=0;i<n;i++){
     const a=edges[2*order[i]],b=edges[2*order[i]+1],s=6*order[i];
     for(let j=i+1;j<n;j++){
       const r=order[j]*6;
       if(ex[r]>ex[s+3])break;
       if(ex[r+1]>ex[s+4]||ex[r+4]<ex[s+1]||ex[r+2]>ex[s+5]||ex[r+5]<ex[s+2])continue;
       const c=edges[2*order[j]],d=edges[2*order[j]+1];
       if(a===c||a===d||b===c||b===d)continue;
       for(let k=0;k<3;k++){
         p[k]=A[a+k]-A[c+k];p[k+3]=A[b+k]-A[c+k];p[k+6]=A[b+k]-A[d+k];p[k+9]=A[a+k]-A[d+k];
         q[k]=B[a+k]-B[c+k];q[k+3]=B[b+k]-B[c+k];q[k+6]=B[b+k]-B[d+k];q[k+9]=B[a+k]-B[d+k];
       }
       stat.ee++;if(!split(p,q,4,0))record('边与边',frame,[a,b,c,d]);
     }
   }
   return stat;
 }
 return {interval,stat};
}
module.exports={sweep};
