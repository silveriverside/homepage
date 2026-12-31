'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const file=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const kernel=file.split('// 纸叠平衡开始')[1].split('// 盖面套色图案')[0];
const {stack,profile,mesh,lead,tail,w}=Function(kernel+'\nreturn {stack,profile,mesh,lead,tail,w}')();
const {abs,max,min,hypot,PI,sin}=Math;
const report={frames:0,marks:0,meshes:0,minStretch:1,minRadius:Infinity,maxError:{}};
function check(key,x,tol=2e-9){
 report.maxError[key]=max(report.maxError[key]||0,abs(x));
 if(!(abs(x)<=tol))throw Error(key+' 偏差 '+x);
}
// 中面、每页标签和上下表面分别求。展开间隔只改主视图，绝不能篡改标签。
function examine(p,states,times){
 const {n,m,h,q}=p;
 for(const t of times){
   const a=states.at(t),F=profile(p,a),E=profile(p,a,min(4.5,16/n));
   report.frames++;
   check('左端',F.start[0]-F.start[n-1]-a.fields[0]);
   check('右端',F.end[0]-F.end[n-1]-a.fields[m]);
   const pad=[-lead,-8,0,7.52,30,47.32,w,w+8,w+tail];
   for(let i=0;i<n;i++){
     check('左标签',F.point(i,F.start[i]).label+lead);check('右标签',F.point(i,F.end[i]).label-w-tail);
     for(const v of pad){
       const x=F.mark(i,v);
       check('反查标签',F.point(i,x).label-v);check('分层',E.point(i,x).label-v);
       report.marks++;
     }
     for(let j=0;j<m;j++){
       const x=w*j/m,z=w*(j+1)/m,A=F.point(i,x),B=F.point(i,z);
       const D=a.K[j]/m,k=D/2;
       const chord=(z-x+q[i]*h*D)*(abs(k)<1e-8?1:sin(k)/k);
       const d=B.label-A.label;
       const strain=(z-x+q[i]*h*D)/d;
       report.minStretch=min(report.minStretch,strain);
       assert.ok(d>0&&strain>0);
       check('段弦长',hypot(B.x-A.x,B.z-A.z)-chord);
       check('原纸长度',d-(z-x)-h*(a.u[(j+1)*n+i]-a.u[j*n+i]));
       const L=F.point(i,x,-h/2),R=F.point(i,x,h/2);
       check('厚度',hypot(L.x-R.x,L.z-R.z)-h);
       check('法线方向',(L.x-R.x)*A.c+(L.z-R.z)*A.v);
       if(i){
         const P=F.point(i-1,x,h/2);check('层间贴合',hypot(L.x-P.x,L.z-P.z));
       }
       if(a.K[j])report.minRadius=min(report.minRadius,abs(w/a.K[j])-n*h/2);
     }
   }
   if(t%1===0)for(const spread of [false,true]){
     const R=mesh(p,a,spread),v=R.data.length/11;
     report.meshes++;
     assert.equal(R.levels.length,2*v);assert.equal(R.index.length%3,0);
     assert.ok(R.index.every(x=>x<v));assert.ok(R.data.every(Number.isFinite));
     for(let j=0;j<v;j++){
       const k=j*11;
       check('顶点单位法线',hypot(R.data[k+3],R.data[k+4],R.data[k+5])-1,1e-6);
       const tag=R.data[k+6];
       assert.ok(tag>=-lead-1e-6&&tag<=w+tail+1e-6);
     }
   }
 }
}
for(const resolve of [-1,1])for(const balance of [0,.001,-.001])for(const back of [0,.01]){
 const b=stack({n:2,gamma:.3,angle:135,k:0,bias:3,resolve,balance,back});
 examine(b,b.sequence(64,0,1),Array.from({length:28},(_,i)=>i/27));
}
for(const n of [2,4,8])for(const k of [0,1,2])for(const pin of [-1,0,.5,1])for(const direct of [0,1]){
 const b=stack({n,pin,k,gamma:n===4?.3:5,angle:135});
 examine(b,b.sequence(96,direct),Array.from({length:56},(_,i)=>i/11));
}
assert.ok(report.minRadius>0);
console.log(report);
