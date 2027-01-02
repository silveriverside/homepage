'use strict';
// 目标与受力图共用材料点编号。最小化扣除重心后按质量加权的位置差。
// 对称的 4 × 4 矩阵用 Jacobi 旋转找最大特征值，单位四元数排除了镜像。
const SpiralRegistration=(()=>{
 const {sqrt,abs,atan2,sin,cos,max}=Math;
 function principal(A){
   const B=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
   for(let h=0;h<16;h++){
     let changed=false;
     for(let i=0;i<3;i++)for(let j=i+1;j<4;j++){
       const d=A[i*4+j];
       if(abs(d)<1.e-15)continue;
       changed=true;
       const angle=.5*atan2(2*d,A[5*j]-A[5*i]);
       const c=cos(angle),s=sin(angle);
       for(const m of [A,B])for(let k=0;k<4;k++){
          const a=m[4*k+i],b=m[4*k+j];
          m[4*k+i]=c*a-s*b;m[4*k+j]=s*a+c*b;
       }
       for(let k=0;k<4;k++){
          const a=A[4*i+k],b=A[4*j+k];
          A[4*i+k]=c*a-s*b;A[4*j+k]=s*a+c*b;
       }
       A[i*4+j]=A[j*4+i]=0;
     }
     if(!changed)break;
   }
   let k=0;for(let j=1;j<4;j++)if(A[j*5]>A[k*5])k=j;
   return [B[k],B[k+4],B[k+8],B[k+12]];
 }
 function fit(s,X,Y=s.target){
   const w=s.topology.weights,n=w.length;
   let mass=0;
   const p=[0,0,0],q=[0,0,0],A=Array(9).fill(0);
   for(let i=0;i<n;i++){
      mass+=w[i];
      for(let j=0;j<3;j++){
         p[j]+=w[i]*X[3*i+j];q[j]+=w[i]*Y[3*i+j];
      }
   }
   for(let j=0;j<3;j++){p[j]/=mass;q[j]/=mass}
   for(let i=0;i<n;i++){
     for(let j=0;j<3;j++){
        const u=w[i]*(X[3*i+j]-p[j]);
        for(let k=0;k<3;k++)A[3*j+k]+=u*(Y[3*i+k]-q[k]);
     }
   }
   const [a,b,c,d,e,f,g,h,k]=A;
   const [r,x,y,z]=principal([
      a+e+k, f-h, g-c, b-d,
      f-h, a-e-k, b+d, c+g,
      g-c, b+d, e-a-k, f+h,
      b-d, c+g, f+h, k-a-e
   ]);
   const M=[
      1-2*(y*y+z*z),2*(x*y-r*z),2*(x*z+r*y),
      2*(x*y+r*z),1-2*(x*x+z*z),2*(y*z-r*x),
      2*(x*z-r*y),2*(y*z+r*x),1-2*(x*x+y*y)
   ];
   let sum=0,top=0;
   const Z=new Float64Array(X.length),delta=new Float64Array(n);
   for(let i=0;i<n;i++){
     const k=i*3,b=X[k]-p[0],c=X[k+1]-p[1],d=X[k+2]-p[2];
     let l2=0;
     for(let j=0;j<3;j++){
       const v=M[3*j]*b+M[3*j+1]*c+M[3*j+2]*d+q[j];
       Z[k+j]=v;l2+=(v-Y[k+j])**2;
     }
     delta[i]=sqrt(l2);
     top=max(top,l2);sum+=w[i]*l2;
   }
   return {X:Z,delta,rms:sqrt(sum/mass),max:sqrt(top),M};
 }
 return {fit};
})();
