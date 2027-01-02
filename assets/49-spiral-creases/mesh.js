'use strict';
const SpiralMesh=((S)=>{
 const {unit,dot,add,sub,mul,scale,cross,clamp,v3}=S,{min,max,sqrt,hypot,acos,abs}=Math;
 const stride=24;
 function update(s,X,out,errors){
   const {tri:T,flat:U,faces:F,topology:{next,prev,other,areas,line,ids,rim}}=s;
   const size=(T.length+6*rim.length)*stride;
   const buffer=out&&out.length===size?out:new Float32Array(size);
   const normal=new Float64Array(T.length);
   const smooth=new Float64Array(T.length*3);
   const width=new Float64Array(T.length);
   const ratio=new Float64Array(F);
   for(let i=0;i<T.length;i+=3){
      const ia=T[i]*3,ib=T[i+1]*3,ic=T[i+2]*3;
      const ux=X[ib]-X[ia],uy=X[ib+1]-X[ia+1],uz=X[ib+2]-X[ia+2];
      const vx=X[ic]-X[ia],vy=X[ic+1]-X[ia+1],vz=X[ic+2]-X[ia+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;
      const len=sqrt(x*x+y*y+z*z)||1.e-12;
      const a=sqrt((ux-vx)**2+(uy-vy)**2+(uz-vz)**2),b=sqrt(vx*vx+vy*vy+vz*vz),c=sqrt(ux*ux+uy*uy+uz*uz);
      normal[i]=x/len;normal[i+1]=y/len;normal[i+2]=z/len;
      width[i]=len/c;width[i+1]=len/a;width[i+2]=len/b;
      ratio[i/3]=.5*len/areas[i/3];
      const ca=acos(clamp((b*b+c*c-a*a)/(2*b*c),-1,1)),cb=acos(clamp((a*a+c*c-b*b)/(2*a*c),-1,1));
      for(let j=0;j<3;j++){
         const off=ids[i+j]*3,w=(j===0?ca:j===1?cb:Math.PI-ca-cb)/len;
         smooth[off]+=x*w;smooth[off+1]+=y*w;smooth[off+2]+=z*w;
      }
   }
   function write(o,Xi,nn,uv,bound,nt,facet,tan){
      buffer[o]=Xi[0];buffer[o+1]=Xi[1];buffer[o+2]=Xi[2];
      buffer[o+3]=nn[0];buffer[o+4]=nn[1];buffer[o+5]=nn[2];
      buffer[o+6]=uv[0];buffer[o+7]=uv[1];
      buffer[o+8]=bound[0];buffer[o+9]=bound[1];buffer[o+10]=bound[2];
      buffer[o+11]=nt[0];buffer[o+12]=nt[1];buffer[o+13]=nt[2];buffer[o+14]=facet;
      buffer[o+15]=tan[0];buffer[o+16]=tan[1];buffer[o+17]=tan[2];
   }
   const blank=[0,0,0];
   for(let i=0;i<T.length;i+=3){
      const normalAt=v3(normal,i/3);
      const x=v3(X,T[i]),u=v3(U,T[i]);
      const A=sub(v3(X,T[i+1]),x),B=sub(v3(X,T[i+2]),x);
      const tangent=unit(scale(mul(A,U[3*T[i+2]+1]-u[1]),B,-(U[3*T[i+1]+1]-u[1])));
      const type=[0,0,0],bevel=[0,0,0],ink=[0,0,0];
      for(let k=0;k<3;k++){
         const e=i+k,j=other[e],l=line[e];
         type[k]=j<0?1:l<0?0:s.goal[l]>0?2:-2;
         if(l>=0){
            const n=v3(normal,Math.floor(j/3));
            const w=1-dot(normalAt,n);
            const direction=unit(sub(v3(X,T[next(e)]),v3(X,T[e])));
            const a=dot(cross(n,normalAt),direction);
            bevel[k]=(a<0?1:-1)*sqrt(clamp(.5*w));
            ink[k]=abs(s.goal[l]);
         }
      }
      for(let k=0;k<3;k++){
         const h=i+k,l=(k+1)%3;
         const dst=h*stride;
         let n=unit(v3(smooth,ids[h]));
         const f=dot(n,normalAt);
         // 锥尖不能用整圈的平均法向抹平。保留每个扇片本身的朝向。
         if(f<.965)n=unit(scale(n,sub(normalAt,n),clamp((.965-f)*18)));
         const dist=[...blank];dist[l]=width[i+l];
         write(dst,v3(X,T[h]),n,v3(U,T[h]),dist,type,errors?errors[T[h]]:ratio[i/3],tangent);
         for(let e=0;e<3;e++){buffer[dst+18+e]=bevel[e];buffer[dst+21+e]=ink[e]}
      }
   }
   let ix=T.length;
   for(const k of rim){
      const a=T[k],b=T[next(k)],na=unit(v3(smooth,ids[k])),nb=unit(v3(smooth,ids[next(k)]));
      const A=v3(X,a),B=v3(X,b),t=unit(sub(B,A)),edge=unit(cross(t,add(na,nb)));
      for(const corner of [0,2,1,1,2,3]){
         const f=corner>=2?-.00175:.00175,n=(corner&1)?nb:na;
         const e=scale((corner&1)?B:A,n,f),j=ix++*stride;
         write(j,e,unit(scale(edge,n,Math.sign(f)*.32)),v3(U,(corner&1)?b:a),[1,1,1],blank,-1,t);
         for(let u=0;u<6;u++)buffer[j+18+u]=0;
      }
   }
   return buffer;
 }
 return {stride,update};
})(ScrollSheet);
