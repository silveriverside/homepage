'use strict';
// node assets/19-vortex-shell/audit.cjs [--write]
// 按实际解码后的顶点复核。能量计算保留在 solve.cjs，不能用插值帧倒推塑性历史。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {content,sheet,mould,material,caseName,decode,metric,heights,amplitude,fibers,intersections}=require('./solve.cjs');
const {sweep}=require('./sweep.cjs');
const {c,tracks,corrected}=content(),mesh=material(c),ref=heights(mesh,c.y),{base,tri}=c;
const {min,max,abs,hypot,sqrt,sin,cos}=Math;
const checks={};
function limit(key,n,tol){
 if(!Number.isFinite(n)||abs(n)>tol)throw Error(key+' '+n+' 超出 '+tol);
 checks[key]=max(checks[key]||0,abs(n));
}
// 从两条原始边与三维边的 Gram 矩阵直接求广义特征值。
function geometry(x){
 let bad=0,A=0,peak=0,worst=0,dilate=0;
 for(let i=0;i<tri.length;i+=3){
   const a=tri[i]*3,b=tri[i+1]*3,c=tri[i+2]*3;
   const p=base[b]-base[a],q=base[b+1]-base[a+1],u=base[c]-base[a],v=base[c+1]-base[a+1];
   const s=p*p+q*q,t=p*u+q*v,r=u*u+v*v,D=(p*v-u*q)**2;
   const X=x[b]-x[a],Y=x[b+1]-x[a+1],Z=x[b+2]-x[a+2];
   const l=x[c]-x[a],m=x[c+1]-x[a+1],n=x[c+2]-x[a+2];
   const e=X*X+Y*Y+Z*Z,f=X*l+Y*m+Z*n,g=l*l+m*m+n*n;
   const sum=(r*e+s*g-2*t*f)/D,det=(e*g-f*f)/D;
   const hi=sqrt(.5*(sum+sqrt(max(0,sum*sum-4*det)))),lo=sqrt(det)/hi;
   const d=max(hi-1,1-lo),area=sqrt(D)/2;
   if(d>peak){peak=d;worst=i/3;dilate=hi-1>1-lo?hi-1:lo-1}
   if(d>.1)bad+=area;
   A+=area;
 }
 limit('原片面积',A-mesh.total,1e-9);
 return {peak,large:bad/A,worst,dilate};
}
function controls(){
 const q=fibers(6);
 let g=0;for(let j=0;j<6;j++)g+=q.w[j]*q.z[j]**2;
 limit('弹性刚度积分',g-1,1e-12);
 const T=Uint16Array.of(0,1,2,3,4,5);
 const a=Float64Array.of(-1,0,0,1,0,0,0,2,0,-.2,.5,-.6,.2,.5,-.6,0,1,-.6);
 const b=a.slice();for(let i=11;i<a.length;i+=3)b[i]+=2;
 assert(sweep(T,a).interval(a,b).unresolved>0,'顶点中途穿过三角面漏检');
 for(let i=9;i<a.length;i+=3){a[i]+=5;b[i]+=5}
 assert.equal(sweep(T,a).interval(a,b).unresolved,0);
 const z=Float64Array.of(-1,0,0,1,0,0,0,1,0,0,-1,-.4,0,.2,-.4,.6,-.2,-.4);
 const y=z.slice();for(let i=11;i<z.length;i+=3)y[i]+=1.7;
 const swept=sweep(T,z).interval(z,y);
 assert(swept.examples.some(e=>e.kind==='边与边'),'边交叉漏检');
 const top=Float64Array.of(0,0,0,1,0,0,0,1,0);
 assert(sweep(T.slice(0,3),top).interval(top,Float64Array.of(0,0,0,1,0,0,0,-1,0)).unresolved>0,'退化漏检');
 // 同时检查薄片能量导数、屈服历史冻结和刚体不变性。
 for(const i of [0,1,2]){
   const {params:p}=tracks[i];
   const b=sheet(c,p),x=c.y.map((v,i)=>.4*v+.6*base[i]);
   const g=x.slice(),other=g.slice();
   b.die(.3,0);
   const e0=b.evaluate(x,g,false);
   const y=x.slice();for(let j=0;j<x.length;j+=3){
     y[j]=cos(.91)*x[j]+sin(.91)*x[j+2]+.22;
     y[j+1]=x[j+1]-.55;y[j+2]=-sin(.91)*x[j]+cos(.91)*x[j+2]+.36;
   }
   limit('刚体运动的能量变化',b.evaluate(y,other,false)-e0,1e-12);
   const h=heights(mesh,x),k=heights(mesh,y);
   for(let j=0;j<h.length;j++)limit('高度刚体不变性',h[j]-k[j],1e-11);
   for(let l=0;l<7;l++){
     const step=1e-7,d=x.map((_,j)=>sin(.897*j+l*.57)),P=x.map((v,j)=>v+d[j]*step),Q=x.map((v,j)=>v-d[j]*step);
     const f=(b.evaluate(P,other)-b.evaluate(Q,other))/(2*step);
     let a=0;for(let j=0;j<g.length;j++)a+=g[j]*d[j];
     limit('能量方向导数',a-f,2e-6);
   }
   assert(!b.P.some(x=>x!==0)&&!b.plastic.some(x=>x!==0));
   b.evaluate(x,other,true);
   const D=b.evaluate(x,other,true);
   limit('不动时的耗散',b.measure().increment,1e-13);assert(D>=0&&D<=e0+1e-10);
 }
}
controls();
const csv=['模具与材料,帧,阶段,压弯行程,刚度,原纹起伏(%),超限面积(%),最大伸缩(%),最坏面编号,该面有向偏差(%),额外起伏相对参考的均方根比,形状余弦'];
const out=['条件,区间数,点面对,不共端点边对,角点与对边,二分次数,最大递归深度,未判定数量,解码最大坐标误差上界'];
let pairs=0,intervals=0;
const toRow=a=>a.map(x=>typeof x==='number'?+x.toFixed(10):x).join(',');
for(const [i,row] of tracks.entries()){
 const tag=caseName(i),{first,last,params}=row;
 const steps=decode(base,row.frames.map(data=>({data}))),C=sweep(tri,base),maxError=max(...row.frames.map(([k])=>k/2));
 const field=new Float64Array(mesh.elements.length);
 for(const [j,x] of steps.entries()){
   const r=geometry(x),f=metric(mesh,x,field),h=amplitude(mesh,heights(mesh,x),ref);
   const a=min(j/first,1),st=params.strength*(1-max(0,j-first)/last)**4;
   if(j===0)assert.deepEqual(x,base);
   if(j>0)C.interval(steps[j-1],x);
   limit('独立主伸长偏差',f.peak-r.peak,1e-6);
   limit('独立超限面积',f.large-r.large,1e-8);
   limit('解码起伏误差',h.relief-row.values[j][0],2e-5);
   limit('解码超限面积误差',f.large-row.values[j][1],.0005);
   limit('解码最大伸缩误差',f.peak-row.values[j][2],.002);
   if(j===first||j===steps.length-1)assert.equal(intersections(mesh,x).length,0);
   csv.push(toRow([tag,j,j===0?'平片':j<=first?'压弯':'撤模',a,st,100*h.relief,100*r.large,100*r.peak,r.worst+1,100*r.dilate,h.extra,h.corr]));
 }
 const s=C.stat;
 if(s.unresolved)console.log(s.examples);
 assert.equal(s.unresolved,0);
 out.push(toRow([tag,s.intervals,s.vf,s.ee,s.ve,s.subdivisions,s.maxDepth,s.unresolved,maxError]));
 intervals+=s.intervals;pairs+=s.vf+s.ee+s.ve;
 console.log(tag,'已检查',s.intervals,'个区间');
}
for(const [label,lines] of [['成形回弹',csv],['连续检查',out]]){
 const file=path.join(__dirname,label+'.csv'),v='\ufeff'+lines.join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(file,v);
 else assert.ok(fs.readFileSync(file,'utf8').replace(/\r/g,'')===v,label+' 与存档不同');
}
console.log({intervals,pairs,checks});
