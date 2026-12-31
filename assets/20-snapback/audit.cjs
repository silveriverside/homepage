'use strict';
const {content,sheet,metric,heights,amplitude,conditions,decode,keys,nextLoad,startLoad}=require('./solve.cjs');
const {sweep}=require('./sweep.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,hypot,sqrt}=Math;
const {c,tracks}=content(),b=sheet(c),{mesh}=b;
const tri=c.tri,ref=heights(mesh,c.y),e=5808;
const delta={},out=[],header='条件,时间区间数,点与面,边对,角点与对边,二分次数,未判定,缓存起伏最大差,缓存额外起伏最大差,缓存选中折角最大差(度),缓存总势能最大相对误差,过零位置,过零时的额外起伏';
function test(k,dx,limit){
 delta[k]=max(delta[k]||0,abs(dx));assert.ok(abs(dx)<limit,k+' 偏差 '+dx);
}
const csv=a=>a.map(x=>typeof x==='number'?+x.toPrecision(11):x).join(',');
function verify(){
 // 独立用切向量叉积核对折角符号和弹性弯曲能。
 const sub=(x,p,q)=>[x[p]-x[q],x[p+1]-x[q+1],x[p+2]-x[q+2]];
 const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
 const dot=(u,v)=>u[0]*v[0]+u[1]*v[1]+u[2]*v[2];
 function checkEnergy(x,st){
   let eb=0,et=0;
   for(let j=0;j<x.length;j++)et+=mesh.mass[j/3|0]*(x[j]-c.y[j])**2;
   for(const h of b.hinges){
     const axis=sub(x,h.b,h.a),n=cross(axis,sub(x,h.c,h.a)),m=cross(sub(x,h.d,h.a),axis);
     const theta=Math.atan2(-dot(cross(n,m),axis)/hypot(...axis),dot(n,m));
     eb+=.5*h.K*theta**2;
     if(h===b.hinges[e])test('独立选边二面角',theta-b.phi[e],1e-10);
   }
   const r=metric(mesh,x,new Float64Array(mesh.elements.length));
   const E=b.energy();
   test('面内能',.5*r.energy-E.eface,1e-11);
   test('弯曲能',eb/mesh.total-E.ebend,1e-12);
   test('模具势能',.5*et*st/mesh.total**2-E.etool,1e-12);
 }
 const g=c.initial.slice();
 b.die(1,startLoad);b.evaluate(c.initial,g,true);
 const old=b.phi[e]*180/Math.PI;
 checkEnergy(c.initial,startLoad);
 b.die(1,nextLoad);b.evaluate(c.relaxed,g,true);
 const after=b.phi[e]*180/Math.PI;
 test('起始角',old-35.66,.03);test('相邻平衡位置',after+29.70,.03);
 console.log('第 5809 号折角',old,'→',after);
 for(const [index,t] of tracks.entries()){
   const cond=conditions[index];
   assert.equal(t.label,cond.label);assert.equal(t.cond.hold,cond.hold);assert.equal(t.cond.c,cond.c);assert.equal(t.cond.be,cond.be);
   const steps=decode(c.initial,t.frames.map(data=>({data}))),C=sweep(tri,c.base),err=[0,0,0,0];
   assert.deepEqual(steps[0],c.initial);assert.equal(steps.length,index<5?161:201);assert.equal(t.values.length,index<5?641:3201);
   b.die(1,t.cond.hold);
   let prev,firstCross=null,extra=null;
   const height=x=>amplitude(mesh,heights(mesh,x),ref);
   for(const [i,x] of steps.entries()){
     if(i)C.interval(prev,x);
     const r=height(x),z=t.values[i*t.stride];
     const potential=b.evaluate(x,g,true)/mesh.total;
     assert(Number.isFinite(potential));
     if(!(i%20))checkEnergy(x,t.cond.hold);
     [r.relief-z[0],r.extra-z[1],b.phi[e]*180/Math.PI-z[6],potential/t.initialE-z[3]].forEach((v,j)=>err[j]=max(err[j],abs(v)));
     if(firstCross===null&&r.relief<0){
       let l=0,h=1;
       for(let j=0;j<27;j++){
         const a=(l+h)*.5,p=height(x.map((u,i)=>prev[i]+a*(u-prev[i])));
         if(p.relief>0)l=a;else h=a;
         extra=p.extra;
       }
       firstCross=(i-1+(l+h)*.5)*t.dt*t.stride;
     }
     prev=x;
   }
   test('缓存原纹起伏',err[0],1e-5);test('其他起伏',err[1],1e-5);
   test('选边角度',err[2],.012);test('总势能',err[3],1e-4);
   for(const row of t.values){
     const [,,K,U,D,gap,,,,,,momentum]=row;
     assert.equal(row.length,keys.length);
     test('能量等式',K+U+D+gap-1,2e-10);
     test('求解残差做功',momentum,1e-6);assert.ok(K>=0&&D>=0&&U>=0);
     if(!cond.c)assert.equal(D,0);
     if(!cond.be)test('平均加速度的能量差',gap,.0002);
   }
   if(cond.be)assert(t.values.at(-1)[5]>.2);
   if(index>=5){
     const crosses=t.values.filter((v,j)=>j&&v[6]<=0&&t.values[j-1][6]>0);assert(crosses.length>=1);
     test('延时角度',t.values.at(-1)[6]+29.703,2);
   }
   if(index===0){test('过零时间',firstCross-1.772,.003);test('过零时额外起伏',extra-.708,.006)}
   if(index===2||index===3||index>=5)assert.equal(firstCross,null);
   const h=C.stat;assert(!h.unresolved);
   console.log(t.label,'首次过零',firstCross,'额外起伏',extra,'误差',err);
   out.push(csv([t.label,h.intervals,h.vf,h.ee,h.ve,h.subdivisions,h.unresolved,...err,firstCross??'',extra??'']));
 }
}
verify();
const text='\ufeff'+[header,...out].join('\n')+'\n';
const file=path.join(__dirname,'回放检查.csv');
if(process.argv.includes('--write'))fs.writeFileSync(file,text);
else assert.ok(text===fs.readFileSync(file,'utf8').replace(/\r/g,''));
console.log(delta);
