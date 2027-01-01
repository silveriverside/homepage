'use strict';
// 在本目录运行 node 复算.cjs。复查点按整条母线和两种动作顺序抽样。
const fs=require('node:fs'),assert=require('node:assert/strict');
const {designs,prepare,folded,shapeMesh,conePoint,conic,stripSlices,area,next,intersects,
   v:{add,sub,scale,cross,dot,norm,unit,dp2,dm,ds,dp,cp,ln,mul,tr,toP,of2,xy,dir,rot,twist,arr,rad,PI,frame,spin,clamp,flipSide}}=require('./fold.cjs');
const {abs,sqrt,min,max,atan2,cos,sin,round,hypot}=Math;
function output(name,rows){
 const s=rows.map(a=>a.join(',')).join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(name,'\ufeff'+s);
 else assert.equal(fs.readFileSync(name,'utf8').replaceAll('\r',''),'\ufeff'+s,name+' 与重算不符');
}
function controls(t,j){
 const f=(x,y)=>{const s=clamp((t-x)/(y-x));return s**3*(10+s*(6*s-15))};
 return j?[f(.35,1),f(0,.58),f(.18,.74)]:[f(0,.42),f(.38,.77),f(.63,1)];
}
function analytic(d,K,q){
 const f=folded(K,d,q),{H,arms}=f;
 let tangent0=norm(add(H.planes[0].t,H.planes[1].t)),join=0,normal=0,total=area(K.inner);
 const gap=(a,b)=>norm(sub(a,b));
 let ide=abs(dot(H.o.A,H.o.Z));
 function check(A,B,C){
    ide=max(ide,abs(norm(A)-1),abs(norm(B)-1),abs(norm(C)-1),abs(dot(A,B)),abs(dot(A,C)),abs(dot(B,C)));
 }
 for(let i of [0,1]){
    const r=arms[i],S=K.sides[i],s=S.p;
    for(let j=0;j<=24;j++){
       const a=j/24,A=conic(H,a*PI,i);
       check(A.u,A.t,A.n);
       const u=S.chart[0][0]*(1-a)+S.chart.at(-1)[0]*a;
       const c=r.point(u,0),m=conePoint(H,c.xy,i);
       join=max(join,gap(c.p,m.p));normal=max(normal,gap(c.n,m.n));
       const row=r.row(max(...S.chart.map(v=>v[1]))*a);
       check(row.T,row.D,row.normal);
    }
    // 对每一截由左右两条线段夹出的带形求面积。
    for(let b of stripSlices(S.chart))total+=(b.b-b.a)*((b.ra-b.la)+(b.rb-b.lb))/2;
 }
 return {f,join,normal,tangent0,ide,total};
}
function triangulated(f,n){
 const {faces,rim}=shapeMesh(f,n);
 let material=0,space=0,stretch=0,sq=0,long=0,cnt=0,arc=0,outer=0;
 for(let [a,b,c]of faces){
    const h=.5*abs(cp(dm(b.xy,a.xy),dm(c.xy,a.xy))),z=.5*norm(cross(sub(b.p,a.p),sub(c.p,a.p)));
    material+=h;space+=z;
    if(z>h+1e-7)long+=z-h;
    for(let [u,v]of [[a,b],[b,c],[c,a]]){
       const len=ln(dm(u.xy,v.xy));if(len<1e-5)continue;
       let ds=norm(sub(u.p,v.p))/len-1;
       stretch=max(stretch,abs(ds));sq+=ds**2;cnt++;
    }
 }
 for(let [a,b]of rim){outer+=ln(dm(a.xy,b.xy));arc+=norm(sub(a.p,b.p))}
 return {material,space,stretch,rms:sqrt(sq/cnt),outer,arc,count:faces.length,long}
}
const fmt=(v,n=6)=>v.toFixed(n),grade=[18,36,72,144];
const list=[['纸样','照片序号','纸边点数','相对折点呈星形','面积','中央占比','短脊长度','短脊折角_度','转折角_度','左圆弧转量_度','右圆弧转量_度','左卷半径','右卷半径','左接线长','右接线长','左卷宽','右卷宽']];
const acc=[['纸样','状态数','接线位置_最大','接线法向_最大','背面相切_最大','正交残差_最大','积分面积绝对差_最大','离散面积绝对差_最大','三角化纸边长相对差_最大']];
const res=[['纸样','每个扇区细分','三角形数','面积相对差','边长相对差绝对值最大','边长相对差均方根','外缘相对差','面积偏大之和']];
const path=[['纸样','顺序','进度','中央驱动','左卷驱动','右卷驱动','短脊折角_度','转折角_度','左尖坐标x','左尖坐标y','左尖坐标z','右尖坐标x','右尖坐标y','右尖坐标z']];
for(let d of designs){
   const {K}=prepare(d),{shape,inner,sides}=K;
   const a=area(shape),b=area(inner),L=shape.reduce((t,p,i)=>t+ln(dm(p,next(shape,i))),0);
   assert(a>0&&b>0&&!intersects(shape).length&&!intersects(inner).length);
   assert(inner.every((p,i)=>cp(p,next(inner,i))>0));
   let star=shape.every((p,i)=>cp(p,next(shape,i))>0)&&abs(shape.reduce((v,p,i)=>v+twist(p,next(shape,i)),0)-2*PI)<1e-11;
   for(let [i,e] of sides.entries()){
      for(let r of [e.mid[0],e.mid.at(-1)])assert(atan2(r[1],r[0])>d.a&&atan2(r[1],r[0])<PI-d.b);
      assert(!intersects(e.chart).length);
   }
   const W=sides.map(s=>max(...s.chart.map(v=>v[1])));
   const rot=sides.map((s,i)=>min(W[i],s.p.arc)*s.p.sign/s.p.radius/rad);
   const join=sides.map(s=>ln(dm(s.mid[0],s.mid.at(-1))));
   const stamps=sides.map(e=>e.chart.reduce((a,b)=>a[1]>b[1]?a:b));
   let stats=[0,0,0,0,0,0,0],N=0;
   for(let j of [0,1])for(let n=0;n<=80;n++){
      const t=n/80,q=controls(t,j),{f,join,normal,tangent0,ide,total}=analytic(d,K,q);
      let v=[join,normal,tangent0,ide,abs(total-a),0,0];N++;
      if(!(n%10)){let e=triangulated(f,30);v[5]=abs(e.material-a);v[6]=abs(e.outer/L-1)}
      for(let k=0;k<v.length;k++)stats[k]=max(stats[k],v[k]);
      const ends=stamps.flatMap((e,i)=>f.arms[i].point(...e).p);
      path.push([d.name,j?'两侧先卷':'先折短脊',fmt(t,4),...[...q,f.alpha/rad,f.H.o.beta/rad,...ends].map(x=>fmt(x))])
   }
   const end=folded(K,d,[1,1,1]);
   list.push([d.name,d.from||'整纸',shape.length,star?'是':'否',...[a,b/a,ln(shape[0]),end.alpha/rad,end.H.o.beta/rad,...rot,...sides.map(s=>s.p.radius),...join,...W].map(x=>fmt(x))]);
   acc.push([d.name,N,...stats.map(x=>x.toExponential(3))]);
   assert(stats.slice(0,4).every(v=>v<1e-9)&&max(...stats)<1e-6&&stats[6]<1e-7,'材料面积、接线或纸边 '+d.name+' '+stats);
   let first;
   for(let n of grade){
      const q=triangulated(end,n),z=q.space/a-1;
      res.push([d.name,n,q.count,...[z,q.stretch,q.rms,q.arc/L-1,q.long].map(x=>x.toExponential(5))]);
      if(n===grade[0])first=abs(z);
      assert(abs(q.material-a)<1e-6&&abs(q.outer/L-1)<1e-7&&(!first||n!==144||abs(z)<first*.16),'细分收敛 '+d.name);
   }
   console.log(d.name,star?'星形':'非星形','转量',rot.map(x=>fmt(x,2)).join('、'),'误差',acc.at(-1).slice(2,5).join(' '));
}
output('卷边纸样.csv',list);output('相接误差.csv',acc);output('细分收敛.csv',res);output('两种顺序.csv',path);
