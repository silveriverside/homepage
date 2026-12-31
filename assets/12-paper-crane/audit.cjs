'use strict';
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {readFileSync,writeFileSync}=require('node:fs');
const source=readFileSync(join(__dirname,'index.html'),'utf8').split('<script>')[1];
const {positions,chapters,topology,pattern,identify,pose,coordinates,arcLengths,quadrature,dynamics,displayOffset,normal,minus,dot,cross,area,duration}=Function(source.split('const sheetVS=')[0]+source.slice(source.indexOf('const positions='),source.indexOf('const $=s=>'))+
 ';return {positions,chapters,topology,pattern,identify,pose,coordinates,arcLengths,quadrature,dynamics,displayOffset,normal,minus,dot,cross,area,duration}')();
const {min,max,abs,hypot}=Math;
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

function triangles(shot){
 const data=[],index=[],group=[];
 for(const [k,f] of shot.entries()){
   let start=data.length/11;
   for(const p of f.ps)data.push(...p,0,0,0,0,0,0,0,0);
   for(let j=2;j<f.ps.length;j++){
     index.push(start,start+j-1,start+j);group.push(k)
   }
 }
 return {data,index,group}
}// 找出共面且投影有正面积重叠的面片对，对照绘图偏移是否仍共面。
function flatContacts(model,f){
 const normals=f.shot.map(g=>normal(g.ps)),offsets=f.shot.map(g=>displayOffset(g,f,model.angles));
 const pairs=[];
 const tol=1e-7;
 function disjoint(p,q,n){
   for(let i=0;i<p.length;i++){
     const a=p[i],b=p[(i+1)%p.length],axis=cross(n,minus(b,a));
     if(q.every(x=>dot(minus(x,a),axis)<tol))return true;
   }
   return false;
 }
 for(let i=0;i<f.shot.length;i++)for(let j=0;j<i;j++){
   const p=f.shot[i].ps,q=f.shot[j].ps,n=normals[i],m=normals[j];
   if(abs(dot(n,m))<1-1e-9||q.some(a=>abs(dot(minus(a,p[0]),n))>tol))continue;
   if(disjoint(p,q,n)||disjoint(q,p,m))continue;
   pairs.push({i,j,rank:abs(dot(n,minus(offsets[i],offsets[j])))});
 }
 return pairs;
}

const distance=(p,q)=>hypot(...minus(p,q));
function topologyTest(m){
 assert.equal(m.mesh.length,72);
 assert.equal(m.verts.length-m.edges.length+m.mesh.length,1);
 assert.ok(m.mesh.every(f=>area(f.points.map(p=>p.uv))>0));
 assert.ok(abs(m.mesh.reduce((s,f)=>s+area(f.points.map(p=>p.uv)),0)-4)<1e-12);
 const interior=m.edges.filter(e=>e.sides.length===2),border=m.edges.filter(e=>e.sides.length===1);
 assert.equal(interior.length+border.length,m.edges.length);
 for(const {sides:[p,q]} of interior)assert.ok(p.a===q.b&&p.b===q.a);
 assert.equal(new Set(border.map(e=>e.a)).size,border.length);
 let edge=border[0],perimeter=0,count=0;
 do{
   const [p,q]=[m.verts[edge.a],m.verts[edge.b]];
   assert.ok([0,1].some(i=>abs(abs(p[i])-1)<1e-9&&abs(p[i]-q[i])<1e-9));
   perimeter+=distance(p,q);
   edge=border.find(e=>e.a===edge.b);assert.ok(edge);
   assert.ok(++count<=border.length);
 }while(edge!==border[0]);
 assert.ok(count===border.length&&abs(perimeter-8)<1e-10);
 const seen=new Set([0]);
 for(const i of seen)for(const k of m.mesh[i].edges)for(const {i:j} of m.edges[k].sides)seen.add(j);
 assert.equal(seen.size,m.mesh.length);
 // 单位刚体平移下的质量加权距离应等于 1。
 const norm=quadrature(m),p=coordinates(m,0);
 assert.ok(abs(norm(p,p.map(([x,y,z])=>[x+1,y,z]))-1)<1e-12);
 const stamps=identify(m);
 assert.equal(stamps.filter(t=>t.length>0).length,interior.length);
 assert.ok(stamps.every(s=>s.every(a=>a.i>=0&&a.i<8)));
}
function audit(){
 let gap=0,metric=0,faces=0,flat=0,poses=0,through=0,tied=0,workError=0,arcError=0,clockDiff=0,stopDrift=0;
 const rows=[];
 for(const [index,angles] of positions.entries()){
   const model=topology(pattern(angles));
   topologyTest(model);
   for(const [i,chapter] of chapters.entries()){
     for(let j=0;j<=100;j++){
       const f=pose(model,chapter[3]+chapter[2]*j/100),points=new Map();
       for(const p of f.shot){
         faces++;
         for(const [v,n] of p.nodes.entries()){
           const a=p.ps[v];assert.ok(a.every(Number.isFinite));
           if(points.has(n))gap=max(gap,distance(a,points.get(n)));
           points.set(n,a);
           for(let u=0;u<v;u++){
             const err=abs(distance(a,p.ps[u])-distance(p.points[v].uv,p.points[u].uv));
             metric=max(metric,err);
           }
         }
       }
       const tris=triangles(f.shot);through+=collide(tris)[0];poses++;
       if(j%10===0){
         const contacts=flatContacts(model,f);flat+=contacts.length;
         tied+=contacts.filter(p=>p.rank<1e-5).length;
       }
     }
   }
   const arcs=arcLengths(model),accurate=arcLengths(model,232);
   for(const [i,row] of arcs.entries())for(const [j,a] of row.entries())arcError=max(arcError,abs(a.length/accurate[i][j].length-1));
   for(const fixed of [false,true])for(const m of [.65,1,1.6]){
     const trial=dynamics(arcs,m,240,fixed),reference=dynamics(accurate,m,480,fixed);
     let work=0,heat=0,loss=0,speed=0;
     for(const r of trial.runs){
       work+=r.work;heat+=r.heat;loss+=r.loss;speed=max(speed,r.rest);
       stopDrift=max(stopDrift,r.drift);workError=max(workError,abs(r.work-r.loss-r.heat));
     }
     assert.ok(trial.trajectory.every((x,i,a)=>Number.isFinite(x)&&(!i||x>=a[i-1]-1e-10)));
     assert.ok(trial.rates.every(x=>x>=0&&Number.isFinite(x)));
     assert.ok(abs(trial.state(trial.end).q-duration)<1e-9);
     clockDiff=max(clockDiff,abs(trial.end-reference.end));
     rows.push([index+1,m,fixed?'固定':'临界',...[trial.end,speed,work,heat,loss,reference.end].map(v=>v.toFixed(7))]);
   }
 }
 console.log({姿态:poses,分片检查:faces,最长绝对差:metric,最大接缝差:gap,严格贯穿:through,共面样本对:flat,偏移重合:tied,功平衡最大误差:workError,弧长相对差:arcError,时长细化最大差:clockDiff,截断相对差:stopDrift});
 assert.ok(metric<1e-10&&gap<1e-10&&through===0&&tied===0&&workError<1e-9&&arcError<.0002&&clockDiff<.025&&stopDrift<.00081);
 const csv=['姿态,相对质量,阻尼,总时长,最大到位速度,驱动功,阻尼耗能,限位耗能,细化后时长',...rows.map(a=>a.join(','))].join('\n')+'\n';
 const path=join(__dirname,'阻尼对照.csv');
 if(process.argv.includes('--save'))writeFileSync(path,csv);
 else assert.equal(readFileSync(path,'utf8').replace(/\r/g,''),csv);
 console.log(csv.split('\n').slice(0,7).join('\n'));
}
audit();
