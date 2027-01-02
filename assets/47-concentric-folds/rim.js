'use strict';
const OuterEdge=(()=>{
// 一个材料点对应周向一个采样位置。求最小二乘平面后沿它的法线数高点。
function read(view,cut=.01){
 const {m,s}=view,n=m.n;
 const xyz=Array.from({length:n},(_,j)=>s.a[(j+1)*m.m-1]);
 let cx=0,cy=0,cz=0;
 for(const [x,y,z]of xyz){cx+=x;cy+=y;cz+=z}
 cx/=n;cy/=n;cz/=n;
 let xx=0,yy=0,zz=0,xy=0,yz=0,zx=0;
 for(const v of xyz){
   const x=v[0]-cx,y=v[1]-cy,z=v[2]-cz;
   xx+=x*x;yy+=y*y;zz+=z*z;xy+=x*y;yz+=y*z;zx+=z*x;
 }
 const a=yy*zz-yz*yz,b=zx*yz-xy*zz,c=xy*yz-yy*zx,d=xx*zz-zx*zx,e=xy*zx-xx*yz,f=xx*yy-xy*xy;
 let u=0,v=0,w=1;
 for(let i=0;i<13;i++){
   const r=a*u+b*v+c*w,s=b*u+d*v+e*w,t=c*u+e*v+f*w;
   const gain=(t<0?-1:1)/Math.max(1e-20,Math.hypot(r,s,t));
   u=gain*r;v=gain*s;w=gain*t;
 }
 const h=xyz.map(([x,y,z])=>(x-cx)*u+(y-cy)*v+(z-cz)*w);
 const list=[];
 for(let i=0;i<n;i++){
    if(h[i]<=h[(i+n-1)%n]||h[i]<=h[(i+1)%n])continue;
    const prom=step=>{
       let min=h[i];
       for(let j=1;j<n;j++){
          const p=h[(i+j*step+n)%n];
          if(p>h[i])break;
          if(p<min)min=p;
       }
       return h[i]-min;
    };
    const strength=Math.min(prom(1),prom(-1));
    if(strength>1.e-5)list.push({index:i,amount:h[i],strength,hit:strength>=cut,pos:view.view(xyz[i])});
 }
 const high=Math.max(...h),low=Math.min(...h);
 return {h,xyz,peaks:list,count:list.filter(v=>v.hit).length,p2p:high-low,high,low,cut};
}
function ridge(x,vertices){
 let y=-Infinity;
 let p=vertices.at(-1);
 for(const q of vertices){
    if((p[0]<x)!==(q[0]<x)){
        const a=(x-p[0])/(q[0]-p[0]);
        y=Math.max(y,p[1]*(1-a)+a*q[1]);
    }
    p=q;
 }
 return y;
}
// 列上所有三角形的投影区间并起来。最大空白区间给出内孔。
function column(view,x,minGap){
 const pts=view.xy,T=view.m.T;
 const spans=[];
 for(const [i,j,k]of T){
   const a=pts[i],b=pts[j],c=pts[k];
   const u=a[0]<x,v=b[0]<x,w=c[0]<x;
   if(u===v&&v===w)continue;
   const at=(p,q)=>p[1]+(q[1]-p[1])*(x-p[0])/(q[0]-p[0]);
   let y1,y2;
   if(u===v){y1=at(a,c);y2=at(b,c)}
   else if(u===w){y1=at(a,b);y2=at(c,b)}
   else{y1=at(b,a);y2=at(c,a)}
   spans.push([Math.min(y1,y2),Math.max(y1,y2)]);
 }
 if(!spans.length)return [];
 spans.sort((a,b)=>a[0]-b[0]);
 let hi=spans[0][1],w=minGap,a=null,b=null;
 for(let i=1;i<spans.length;i++){
    const [x,y]=spans[i];
    if(x-hi>w){a=hi;b=x;w=x-hi}
    hi=Math.max(hi,y);
 }
 return [spans[0][0],hi,a,b];
}
return {read,column,ridge};
})();
