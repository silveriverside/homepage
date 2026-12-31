'use strict';
const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,sin,cos,tan,atan2,hypot,acos,PI}=Math;
const text=fs.readFileSync(join(__dirname,'index.html'),'utf8');
const body=text.split('// 叶形纸开始')[1].split('// 叶形纸结束')[0];
const {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}=Function(body+'\nreturn {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}')();
const write=process.argv.includes('--write'),full=write||process.argv.includes('--full');
const residuals={};
function check(name,d,tol=1e-9){
 residuals[name]=max(residuals[name]||0,abs(d));
 if(!Number.isFinite(d)||abs(d)>tol)throw Error(name+' 超出容差 '+d);
}
function save(name,rows){
 const data=rows.map(r=>r.map(v=>typeof v==='number'?Number(v.toPrecision(12)):v).join(',')).join('\n')+'\n';
 const file=join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,data);
 else if(full){
   const ref=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
   assert.equal(ref.length,rows.length);
   for(const [i,r]of rows.entries()){
     const a=ref[i].split(',');assert.equal(a.length,r.length);
     for(const [j,v]of r.entries())if(typeof v==='number')check(name+'复算',v-Number(a[j]),max(1,abs(v))*5e-9);else assert.equal(v,a[j]);
   }
 }
 console.log(name,rows.length-1);
}

// 按刚体顶点的运动重建角、面积和速度。与时间积分读取的矩不同，
// 下面在每个三角形三个边中点上做二次准确的速度平方积分。
const pairs=[0,1,2,3,8,17,64,85,127,128,170,187,192,237,254,255];
const configurations=full?Array.from({length:256},(_,i)=>i):pairs;
const rows=[['倾角','半角度','已检折法','纸面点俯视最大差','纸面点高度最大差','投影最小','投影最大','最小纵向导数','最小投影行列式','等倾角解析最大偏差','侧线拼缝最大偏差','三角形逐边误差','重建折角误差']];
const cov=[['倾角','编号','半角度','解析惯量','三点积分惯量','惯量导数差','势能导数差','速度误差','角度储能差','半角反向速度误差']];
const counts={config:0,triangleStage:0,edges:0,align:0,speeds:0,forces:0};
const sub=(x,y)=>x.map((v,j)=>v-y[j]),norm=v=>hypot(...v),cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a],dot=(v,w)=>v.reduce((s,x,j)=>s+x*w[j],0);
const dd=(v,w)=>atan2(norm(cross(v,w)),dot(v,w));
function area0(p){
 const y=p.rim;
 let t=0;
 for(let i=1;i<y.length;i++)t+=(y[i][0]-y[i-1][0])*(y[i][1]+y[i-1][1]);
 return t;
}
function validate(p){
 check('原面积与分片',area0(p)-p.area,2e-12);
 for(const a of p.creases){
   const dist=([x,y])=>x-a.x-a.cot*y;
   let crosses=0;
   for(let j=1;j<p.rim.length;j++)if((dist(p.rim[j])>0)!==(dist(p.rim[j-1])>0))crosses++;
   assert.equal(crosses,1);
   check('斜线长度',hypot(a.x-a.end[0],a.end[1])-a.length);
 }
 // 共享边重合。每一个内边必须被两个三角形以相反方向遍历。
 const edges=new Map(),all=new Set();
 function edge(a,b){
   const name=x=>x.map(v=>Math.round(1e10*v)).join(',');a=name(a);b=name(b);
   all.add(a);all.add(b);assert.notEqual(a,b);
   const k=a<b?a+'|'+b:b+'|'+a,v=edges.get(k)||[0,0];
   v[0]++;v[1]+=a<b?1:-1;edges.set(k,v);
 }
 let f=0;
 for(const part of p.parts)for(const tri of part.tris)for(const r of [-1,1]){
   const a=tri.map(([x,y])=>[x,r*y]);if(r<0)a.reverse();
   edge(a[0],a[1]);edge(a[1],a[2]);edge(a[2],a[0]);f++;
 }
 const boundary=new Map();
 for(const [k,[n,s]]of edges){
   if(n===2)assert.equal(s,0);
   else{assert.equal(n,1);for(const x of k.split('|'))boundary.set(x,(boundary.get(x)||0)+1)}
 }
 assert.equal(all.size-edges.size+f,1);assert.ok([...boundary.values()].every(x=>x===2));
 assert.equal(boundary.size,p.rim.length*2-2+2*blades);
}
function samples(p){
 return p.parts.map(t=>{
   const points=new Map();
   for(const tri of t.tris)for(const v of tri)points.set(v.join(','),v);
   return [...points.values()];
 });
}
function geometry(p,degrees){
 const q=degrees*rad,verts=samples(p),ref=mechanism(p,0).evaluate(q,true);
 let xErr=0,zErr=0,low=Infinity,high=0,minX=Infinity,minJ=Infinity,h=0,glue=0,sides=0,err=0;
 for(const mask of configurations){
   counts.config++;
   const f=mechanism(p,mask),z=f.evaluate(q,true);
   const to=(j,x,y,d=0)=>point(z,x,y,j,d);
   let last,U=0;
   for(let j=0;j<z.bands.length;j++){
     const v=z.bands[j],pos=v[0],T=[pos[2],0,pos[3]],V=[pos[4],pos[6],pos[5]],N=cross(T,V);
     check('刚性矩阵',max(abs(norm(T)-1),abs(norm(V)-1),abs(dot(T,V))));
     const a=aligned(T,z.beta)[0],J=a*pos[6];minX=min(a,minX);minJ=min(J,minJ);
     assert.ok(J>0);
     const middle=dd(N,[N[0],-N[1],N[2]]);
     err=max(err,abs(middle-abs(2*q)));U+=.5*middle*middle/9;
     if(last){
       const e=p.creases[j-1],expect=f.flags[j-1]?2*atan2(abs(sin(q)),cos(q)*e.c):0;
       const give=dd(last,N);
       err=max(err,abs(give-expect));
       U+=f.ratio*e.length*give*give;
       for(const [x,y]of [[e.x,0],e.end,[e.end[0],-e.end[1]]]){
         glue=max(glue,norm(sub(to(j,x,y),to(j-1,x,y))));
         check('共边速度',norm(sub(to(j,x,y,1),to(j-1,x,y,1))));
       }
     }
     last=N;
     for(const [x,y]of verts[j]){
       const r=aligned(to(j,x,y),z.beta),b=aligned(point(ref,x,y,j),z.beta);
       xErr=max(xErr,hypot(r[0]-b[0],r[1]-b[1]));zErr=max(zErr,abs(r[2]-b[2]));
       counts.align+=2;
       if(p.alpha){
         const T=sin(q),a=atan2(T*tan(rad*p.alpha),1);
         const ux=x*cos(a)+y*T*sin(a),uy=y*cos(q);
         h=max(h,hypot(ux-r[0],uy-r[1]));
       }
     }
   }
   check('由法向求回能量',U-z.U);low=min(low,z.area);high=max(high,z.area);
   if(pairs.includes(mask)){
     let projected=0;
     for(const part of p.parts)for(const tri of part.tris){
       const pts=tri.map(([x,y])=>aligned(to(part.j,x,y),z.beta));
       for(let i=0;i<3;i++){
         const k=(i+1)%3;
         sides=max(sides,abs(norm(sub(pts[i],pts[k]))-norm(sub(tri[i],tri[k]))));counts.edges++;
       }
       projected+=cross(sub(pts[1],pts[0]),sub(pts[2],pts[0]))[2];
       counts.triangleStage++;
     }
     check('逐片投影面积',projected/p.area-z.area);
   }
 }
 check('面片边长',sides);check('内缝',glue);check('折角',err);
 if(p.alpha){check('全部投影点',xErr);check('解析式',h);check('面积不变',high-low);check('投影公式',high-cos(q)/hypot(1,tan(rad*p.alpha)*sin(q)))}
 else if(degrees===72)assert.ok(xErr>.01);
 rows.push([p.alpha||'50到30',degrees,configurations.length,xErr,zErr,low,high,minX,minJ,h,glue,sides,err]);
}

// 对原纸三角形的三个边中点取几何差分。由中心差分重建广义惯量。
function speed(p,mask,degrees){
 const f=mechanism(p,mask),q=degrees*rad,h=3e-6;
 const r=f.evaluate(q,true),left=f.evaluate(q-h,true),right=f.evaluate(q+h,true),mirror=f.evaluate(-q,true);
 let m=0,vel=0,flip=0;
 for(const part of p.parts)for(const tri of part.tris){
   const [a,b,c]=tri;
   const area=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);
   for(let j=0;j<3;j++){
     const v=tri[j],w=tri[(j+1)%3],x=(v[0]+w[0])/2,y=(v[1]+w[1])/2;
     const pt=(z,i)=>point(z,x,y,part.j,i);
     const d=sub(pt(right,0),pt(left,0)).map(t=>t/(2*h)),u=pt(r,1),z=pt(mirror,1);
     m+=density*area*dot(d,d)/3;
     vel=max(vel,norm(sub(d,u)));
     flip=max(flip,hypot(z[0]+u[0],z[1]+u[1],z[2]-u[2]));
     counts.speeds++;
   }
 }
 const energy=2*q*q+p.creases.reduce((sum,c,j)=>!f.flags[j]?sum:sum+f.ratio*c.length*(2*atan2(sin(q),cos(q)*c.c))**2,0);
 const dM=(right.M-left.M)/(2*h)-r.DM,dU=(right.U-left.U)/(2*h)-r.R;
 check('速度差分',vel,1e-7);check('质量积分相对差',(m-r.M)/r.M,1e-7);
 check('惯量导数相对差',dM/max(1,abs(r.DM)),5e-6);check('势能导数差',dU,2e-7);
 check('势能值',r.U-energy);check('角反向速度',flip);
 cov.push([p.alpha||'50到30',mask,degrees,r.M,m,dM,dU,vel,r.U-energy,flip]);counts.forces++;
}
for(const alpha of (full?settings:[50,80,0])){
 const p=paper(alpha);validate(p);
 for(const q of (full?[-85,-72,-50,-20,-1,0,.01,10,25,45,60,72,80,85]:[0,45,72]))geometry(p,q);
 for(const i of (full?pairs:[0,85,255]))for(const q of (full?[-72,-15,0,.01,4,35,60,72]:[0,72]))speed(p,i,q);
 console.log(alpha,rows.at(-1).slice(3,9));
}
save('俯视坐标',rows);save('惯量复核',cov);
console.log(counts,residuals);
