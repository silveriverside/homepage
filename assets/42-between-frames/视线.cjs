'use strict';
// 固定两点的正交取景。先用横向投影剔除，再在射线上比较投影三角形与点的深度。
const {shapeMesh,designs,v:{dot,cross,sub,unit,scale,add,rad,norm}}=require('./fold.cjs');
const {gauge}=require('./两点.cjs');
function preselect(faces,B,q){
  const list=[];
  for(const [a,b,c] of faces){
    const u=dot(B,a.p)-q,v=dot(B,b.p)-q,w=dot(B,c.p)-q;
    if(Math.min(u,v,w)>1e-9||Math.max(u,v,w)<-1e-9)continue;
    list.push({u,v,w,a:a.p,b:b.p,c:c.p});
  }
  return list
}
function depth(list,x,A,W){
  let mx=0;
  for(const {u,v,w,a,b,c} of list){
    const p=sub(a,x),q=sub(b,x),r=sub(c,x);
    const y=dot(A,p),z=dot(A,q),d=dot(A,r);
    const U=v*d-w*z,V=w*y-u*d,T=u*z-v*y,s=U+V+T;
    if(Math.abs(s)<1e-11)continue;
    if(Math.min(U/s,V/s,T/s)<-2e-9)continue;
    const h=(U*dot(p,W)+V*dot(q,W)+T*dot(r,W))/s;
    mx=Math.max(mx,h)
  }
  return mx
}
function watch(id,sample,degrees,n=40,stride=32,bias=0){
 const G=gauge(id),T=G.axis(bias*rad),candidates=degrees.map(deg=>{
   const W=G.lens(bias*rad,deg*rad),V=unit(cross(W,T));
   return {W,V,deg,bias,low:1,hit:0,total:0,first:[],size:1}
 });
 for(let j=0;j<2;j++){
   const {run}=sample[id][j];
   for(let k=0;k<run.length;k+=stride){
     const pose=G.build(run[k].slice(0,3).map(t=>t*1e-11));
     const {faces}=shapeMesh(pose,n);
     const pts=G.pair(pose);
     const obs=pts.map(p=>preselect(faces,T,dot(p.p,T)));
     for(const c of candidates){
       const W=c.W,V=c.V;
       let ok=true;
       for(let i=0;i<=1;i++){
         const p=pts[i];
         let d=depth(obs[i],p.p,V,W);
         if(d>1e-5){
            if(c.first.length<3)c.first.push([j,k,i,d]);
            ok=false;
         }
         if(G.probe)c.low=Math.min(c.low,Math.abs(dot(p.n,W)));
         else if(i===1)c.low=Math.min(c.low,Math.abs(dot(W,cross(pose.H.B,pose.H.planes[0].t))));
       }
       const D=sub(pts[1].p,pts[0].p);
       c.size=Math.min(c.size,Math.hypot(dot(T,D),dot(V,D))/norm(D));
       if(!ok)c.hit++;
       c.total++;
     }
   }
 }
 return candidates.sort((a,b)=>a.hit-b.hit||Math.min(b.low,b.size)-Math.min(a.low,a.size))
}
module.exports={watch};

// 主结果中的双檐采用理想切向分量。另给出绕反向母线偏转 30 度的选项。
if(require.main===module){
  const {grid}=require('./出轨迹.cjs'),data=grid(),fs=require('node:fs');
  const all=[[0,6,0],[1,177,0],[2,162,0],[2,0,30],[3,345,0]];
  let rows=['纸样,绕读数轴转角,偏角,剖分数,步距,姿态数,出现遮挡的姿态数,局部法线最小点积绝对值,相对长度下限'];
  for(let [id,d,a] of all)for(let [n,h] of [[40,1],[100,8]]){
    const z=watch(id,data,[d],n,h,a)[0];
    const line=[designs[id].name,d,a,n,h,z.total,z.hit,z.low.toFixed(8),z.size.toFixed(8)].join(',');
    rows.push(line);console.log(line);
    if(z.hit)console.log(z.first);
  }
  const fn='标记可见性.csv',text=rows.join('\n')+'\n';
  if(process.argv.includes('--write'))fs.writeFileSync(fn,text);
  if(fs.readFileSync(fn,'utf8').replace(/\r/g,'')!==text)throw Error('视线检查结果有变化')
}
