'use strict';
const CupMesh=((C)=>{
const {sin,cos,PI,max,min,abs,sqrt}=Math;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
const inc=(a,b,k)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>sqrt(dot(a,a));
const unit=a=>mul(a,1/max(len(a),1.e-12));
const middle=(a,b,t)=>inc(a,sub(b,a),t);
const width=12;
class Mesh{
 constructor(){
    this.v=new Float32Array(width*36000);
    this.i=new Uint32Array(6*36000);
    this.clear();
 }
 clear(){
    this.top=0;this.ptr=0;this.extent=[[100,100,100],[-100,-100,-100]];
 }
 point(p,n,u,v,j,s,t,id=0){
    const count=this.top++;
    if(this.top*width>this.v.length){
       const a=new Float32Array(this.v.length*2);a.set(this.v);this.v=a;
    }
    const b=this.v;{
      let k=count*width;
      b[k++]=p[0];b[k++]=p[1];b[k++]=p[2];
      b[k++]=n[0];b[k++]=n[1];b[k++]=n[2];
      b[k++]=u;b[k++]=v;b[k++]=j;b[k++]=s;b[k++]=t;b[k++]=id;
    }
    if(id===0)for(let j=0;j<3;j++){
       if(p[j]<this.extent[0][j])this.extent[0][j]=p[j];
       if(p[j]>this.extent[1][j])this.extent[1][j]=p[j];
    }
    return count;
 }
 quad(a,b,c,d){
    if(this.ptr+6>this.i.length){
       const next=new Uint32Array(this.i.length*2);next.set(this.i);this.i=next;
    }
    const m=this.i;
    let i=this.ptr;m[i++]=a;m[i++]=b;m[i++]=c;m[i++]=c;m[i++]=d;m[i++]=a;
    this.ptr=i;
 }
 grid(start,M,N,skip=1){
    for(let i=0;i<M-1;i++)for(let j=0;j<N-1;j++){
       let k=start+skip*(i*N+j),l=k+skip*N;
       this.quad(k,l,l+skip,k+skip);
    }
 }
}

// 折片的法向来自材料网格。几何求解仍使用零厚度中面，这里的薄边仅用于辨认四层。
function surface(mesh,a,options={}){
 const rolling=!!a.rollers;
 const vstep=a.stage>=5?60:18;
 const U=rolling?C.breakpoints(a,18):[0,.023,.075,.27,.58,.86,1];
 const V=[-1,-.997,-.988];
 for(let i=1;i<vstep;i++)V.push(i*2/vstep-1);
 V.push(.988,.997,1);
 const n=V.length,m=U.length;
 const rows=U.map(x=>a.row?a.row(x):null);
 const patches=[];
 const explode=options.explode||0;
 for(let j=0;j<4;j++){
    const dir=V.map(t=>C.original(j,t)),ray=V.map(t=>a.ray?a.ray(j,t):null);
    const cells=[];
    for(let r=0;r<m;r++){
      const line=[],u=U[r];
      for(let l=0;l<n;l++){
        const v=V[l],p=a.point(j,u,v,rows[r],ray[l]);
        const d=a.thick(j,u,v,rows[r],ray[l])*.485;
        p[2]+=explode*C.rank[j];
        line.push({p,d,uv:[dir[l][0]*u,dir[l][1]*u]});
      }
      cells.push(line);
    }
    for(let i=0;i<m;i++)for(let l=0;l<n;l++){
       const cell=cells[i][l],lo=cells[max(i-1,0)][l],hi=cells[min(m-1,i+1)][l];
       const radius=cells[max(i,1)];
       const dv=unit(sub(radius[min(n-1,l+1)].p,radius[max(l-1,0)].p));
       const du=sub(hi.p,lo.p);
       const normal=unit(cross(du,dv));
       cell.n=normal;
       cell.dir=dv;
    }
    patches.push(cells);
 }
 for(let j=0;j<4;j++){
   const S=patches[j];
   const prev=patches[(j+3)%4],next=patches[(j+1)%4];
   const start=mesh.top;
   for(let i=0;i<m;i++)for(let l=0;l<n;l++){
     const e=S[i][l],{d,n:N,uv,p}=e;
     const edge=min(l,n-1-l);
     let smooth=N;
     if(edge<=2){
       const pair=l<3?prev[i][n-1]:next[i][0],s=dot(pair.n,N);
       const w=[.5,.32,.065][edge]*C.part(s,-.975,-.58);
       smooth=unit(middle(N,pair.n,w));
     }
     const t=options.sharp?N:smooth;
     let polish=(edge<=2?[1,.92,.32][edge]:0);
     if(i===m-1)polish=max(polish,.38);
     // 在图层剖开时放大空隙。外表皮和内表皮共用材料坐标。
     const offset=d*(rolling||a.stage<7?1:min(1,.03+U[i]*15));
     const row=[];
     for(let k of [1,-1]){
        const r=inc(p,N,k*offset),normal=mul(t,k);
        const id=mesh.point(r,normal,uv[0],uv[1],j,k,polish);
        row.push({p:r,n:normal,id});
     }
     e.sides=row;
   }
   mesh.grid(start,m,n,2);mesh.grid(start+1,m,n,2);
   // 口沿有极薄的圆肩，材料正反面在边缘处相接。
   const lip=mesh.top;
   for(let l=0;l<n;l++){
      const e=S[m-1][l],f=unit(cross(e.dir,e.n));
      for(let h=0;h<=6;h++){
         const theta=PI*h/6,c=cos(theta),s=sin(theta);
         const N=inc(mul(e.n,c),f,s),P=inc(e.p,N,e.d);
         mesh.point(P,N,...e.uv,j,c,1.3);
      }
   }
   mesh.grid(lip,n,7);
 }
 if(explode===0)for(let j=0;j<4;j++){
    const a=patches[j],b=patches[(j+1)%4];
    for(let k=0;k<2;k++){
      const start=mesh.top;
      for(let i=0;i<m;i++){
         const p=a[i][n-1],q=b[i][0],e=p.sides[k],f=q.sides[k];
         // 一条折脊对应两片边界。近乎反折时沿着每层的外沿缝合。
         const dv=unit(sub(f.p,e.p)),du=sub(a[min(i+1,m-1)][n-1].p,a[max(i-1,0)][n-1].p);
         let N=unit(cross(du,dv));
         if(len(N)<.25)N=unit(cross(du,p.n));
         if(dot(N,e.n)+dot(N,f.n)<0)N=mul(N,-1);
         mesh.point(e.p,N,...p.uv,j,k? -1:1,1.15);
         mesh.point(f.p,N,...q.uv,j,k? -1:1,1.15);
      }
      mesh.grid(start,m,2);
    }
 }
 mesh.sheetCount=mesh.ptr;
}

// 辊筒绕 Y 轴转，端面刻线和筒壁共用周向坐标。
function machine(mesh,m){
 if(!m||m.fade<.0001)return;
 const {H2,spin,C:x,R,rise}=m;
 function turn(z,sgn,sections,kind=1){
    const start=mesh.top,N=88;
    for(let j=0;j<sections.length;j++){
       const [y,r,ang]=sections[j],a=cos(ang),b=sin(ang);
       for(let i=0;i<=N;i++){
          const t=2*PI*i/N,theta=t+sgn*spin;
          const p=sin(theta),q=cos(theta);
          mesh.point([x+r*p,y,z+r*q],[a*p,b,a*q],i/N,y,r,sgn,m.fade,kind);
       }
    }
    mesh.grid(start,sections.length,N+1);
 }
 const t=PI/2;
 for(let d of [-1,1]){
    const z=(R+.5*H2+rise)*d;
    turn(z,d,[[-1.172,0,-t],[-1.172,R-.025,-t],[-1.171,R-.018,-1.1],[-1.166,R-.009,-.72],[-1.159,R-.003,-.36],
       [-1.149,R,0],[-1.111,R,0],[-1.108,R-.004,-.6],[-1.102,R-.004,.6],[-1.099,R,0],[1.099,R,0],
       [1.102,R-.004,-.6],[1.108,R-.004,.6],[1.111,R,0],[1.149,R,0],[1.159,R-.003,.36],
       [1.166,R-.009,.72],[1.171,R-.018,1.1],[1.172,R-.025,t],[1.172,0,t]]);
    for(let s of [-1,1]){
       turn(z,d,[[1.17,.168,0],[1.184,.168,0],[1.19,.162,1.1],[1.19,.114,t],
          [1.195,.109,.35],[1.45,.109,0],[1.463,.096,.9],[1.463,0,t]].map(([y,r,b])=>[s*y,r,s*b]),2);
    }
 }
}
function build(obj,a,options={}){
 obj.clear();surface(obj,a,options);
 if(!options.noTools)machine(obj,a.rollers);
 return obj;
}
return {Mesh,build,add,sub,mul,inc,dot,cross,len,unit,middle,width};
})(typeof CupShape==='undefined'?require('./shape.js'):CupShape);
if(typeof module!=='undefined'&&module.exports)module.exports=CupMesh;
