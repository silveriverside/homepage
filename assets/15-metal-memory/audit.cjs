'use strict';
const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const src=fs.readFileSync(join(__dirname,'index.html'),'utf8').split('<script>')[1].split('// 物理模型结束')[0];
const {rad,virgin,response,torque,sectionPath,experiment,forms,laws,routes,fiber,neutral,thick}=Function(src+';return {rad,virgin,response,torque,sectionPath,experiment,forms,laws,routes,fiber,neutral,thick}')();
const {abs,sign,max,min,hypot,sin,cos,PI}=Math;
const analytic=q=>abs(q)<1?q:sign(q)*(1.5-.5/q**2);
const gap=(u,v)=>abs(u-v);
function reference(){
 let mono=0,rev=0,free=0,analyticEnergy=0,fb=0;
 for(let n=0;n<=240;n++){
   const q=n/12,a=response(virgin(),q);
   mono=max(mono,gap(a.m,analytic(q)));
   const W=q<=1?.5*q*q:1.5*q+.5/q-1.5;
   analyticEnergy=max(analyticEnergy,gap(a.U+a.D,W));
   const end=torque(a,0);
   free=max(free,gap(end.q,q-analytic(q)),abs(end.m));
   // 从单调加载到 q 后反向，在 [-q,q] 内减去两倍半程的原始弯矩曲线。
   for(let j=0;j<=100;j++){
     const x=q*(1-j/50);
     rev=max(rev,gap(response(a,x).m,analytic(q)-2*analytic((q-x)/2)));
   }
   // 在首次加载过程中也用目标弯矩反求，跨屈服分支必须进行括区间求解。
   if(q>1)fb=max(fb,gap(torque(virgin(),a.m).q,q));
 }
 console.log('单调、反弯、自由残余、能量、跨分支反解最大误差',mono,rev,free,analyticEnergy,fb);
 assert.ok(max(mono,rev,free,analyticEnergy)<1e-10&&fb<1e-9);
}
function fibers(){
 // 独立的等厚小层积分器，无解析分片，检查非单调加载与耗散累加。
 let seed=45936;
 function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
 const path=Array.from({length:90},()=>26*(random()-.5));
 let result=[];
 for(const n of [64,256,1024,4096]){
   const memory=new Float64Array(n);
   let s=virgin(),D=0,dev=0,st=0;
   for(const q of path){
     let M=0,U=0;
     s=response(s,q);
     for(let j=0;j<n;j++){
       const z=(j+.5)/n,trial=z*q-memory[j],v=max(-1,min(1,trial));
       const p=z*q-v;
       M+=3*v*z/n;U+=1.5*v*v/n;D+=3*abs(p-memory[j])/n;
       memory[j]=p;
       st=max(st,gap(v,fiber(s,z).stress));
     }
     dev=max(dev,gap(M,s.m),gap(U,s.U),abs(D-s.D)/max(1,D));
   }
   result.push(dev);assert.ok(st<5e-11);
 }
 console.log('90 次不规则换向，64/256/1024/4096 分层的最大偏差',result);
 assert.ok(result[3]<2e-6&&result[3]<result[0]/100);
}
function workTest(model,substeps){
 let work=0,start=model.evaluate(0);
 for(let step=1;step<=substeps*model.steps.length;step++){
   const e=model.evaluate(step/substeps);
   for(const [j,z] of model.zones.entries()){
     const a=start.values[j],b=e.values[j];
     work+=(z.h-z.l)*(a.m+b.m)*.5*(b.q-a.q);
   }
   start=e;
 }
 return abs(work-start.U-start.D)/max(1,start.D+start.U);
}
function verify(){
 const rows=['形状,路径,本构,主弯区加载角,第一弯区屈服角,第一弯区峰值力矩,撤力前第一弯区角,撤力后第一弯区角,第一弯区残余表面应力,全长弹性能,全长塑性耗散,最终最大残余力矩'];
 let states=0,maximum=0,drift=0,stress=0,mirror=0,geom=0,coarse=0,fine=0,worst=0,angleSpan=0;
 for(let f=0;f<forms.length;f++)for(let r=0;r<routes.length;r++)for(let l=0;l<laws.length;l++)for(const angle of [15,30,60,90,120,145]){
   const model=experiment(f,r,l,angle),twin=experiment(f,r,l,angle,true),phase=model.steps.length;
   const z=model.zones[0],theta=(z.h-z.l)*model.Ky/rad;
   let prev=0;
   for(let i=0;i<=phase*48;i++){
     const t=i/48,a=model.evaluate(t),b=twin.evaluate(t),path=neutral(model,a);
     assert.ok(a.D+1e-11>=prev);prev=a.D;states++;
     angleSpan=max(angleSpan,path.span);
     for(const {k} of path.intervals)worst=max(worst,abs(k*thick/2));
     // 对称截面、应力限值、力矩控制、能量一致性。
     for(let j=0;j<a.values.length;j++){
       const v=a.values[j],w=b.values[j];
       mirror=max(mirror,abs(v.q+w.q),abs(v.m+w.m),gap(v.U,w.U),gap(v.D,w.D));
       const step=min(phase-1,Math.floor(t)),q0=model.zones[j].path[step];
       if(model.steps[step]===null)drift=max(drift,abs(v.m-q0.m*(1-t+step)));
       if(!model.elastic){
         for(const part of v.parts)for(const y of [part.l,part.h])
           stress=max(stress,abs(fiber(v,y).stress)-1);
       }
       assert.ok(v.U>=-1e-12&&v.D>=-1e-12);
     }
     if(model.elastic)assert.equal(a.D,0);
     // 各段的中心线与有限厚度两面都必须前进，且局部纤维长度与截面应变相符。
     for(const cell of path.intervals){
       const h=1e-6,s=(cell.l+cell.h)/2;
       for(const y of [-1,0,1]){
         const [x,z]=path.point(s-h,y),[X,Z]=path.point(s+h,y);
         assert.ok(X>x);
         geom=max(geom,abs(hypot(X-x,Z-z)/(2*h)-(1+y*thick*cell.k/2)));
       }
     }
   }
   const end=model.evaluate(phase),q=end.values[0],res=max(...end.values.map(v=>abs(v.m)));
   if(model.elastic)for(const v of end.values)assert.ok(abs(v.q)<1e-10);
   maximum=max(maximum,res);
   coarse=max(coarse,workTest(model,24));fine=max(fine,workTest(model,384));
   const fmt=v=>(abs(v)<5e-10?0:v).toFixed(8);
   rows.push([forms[f].name,routes[r].name,laws[l].name,angle,...[theta,z.path[1].m,z.path[phase-1].q*theta,q.q*theta,fiber(q,-1).stress,end.U,end.D,res].map(fmt)].join(','));
 }
 console.log({状态数:states,末态力矩:maximum,卸载力矩误差:drift,镜像:mirror,超屈服:stress,几何:geom,最大表面应变:worst,最大方向跨度度:angleSpan/rad,外功粗误差:coarse,外功细误差:fine});
 assert.ok(max(maximum,drift,stress,mirror)<1e-10&&geom<1e-8&&angleSpan<PI&&worst<.03);
 assert.ok(fine<.0006&&fine<coarse/8);
 const csv=rows.join('\n')+'\n',file=join(__dirname,'卸载对照.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,csv);
 else assert.equal(fs.readFileSync(file,'utf8').replaceAll('\r',''),csv);
}
reference();fibers();verify();
// 对画面上的每个截面单独检查。坐标投影回中性线基底，不能依赖画面截图推断厚度。
function meshCheck(){
 const code=fs.readFileSync(join(__dirname,'index.html'),'utf8').split('<script>')[1].split('const sheetVS=')[0];
 const {geometry}=Function(code+';return {geometry}')();
 let err=0,normal=0,tension=0,count=0,frames=0;
 for(let f=0;f<4;f++)for(const angle of [30,90,145]){
   const sims=[experiment(f,1,1,angle),experiment(f,1,1,angle,true)];
   const mesh=geometry(sims);
   for(const t of [0,.45,1,1.5,2,2.75,3]){
     const s=mesh.update(t);
     const {data,levels}=s;frames++;
     assert.ok(s.index.every(i=>i<levels.length));
     assert.ok(data.every(Number.isFinite)&&levels.every(Number.isFinite));
     for(let x=0;x<levels.length;x++){
       const i=11*x,id=data[i+10],arc=data[i+6]/3.6,sim=sims[id];
       const path=s.paths[id],[a,b,phi]=path.point(arc);
       const dx=data[i]/3.6-a,dz=data[i+2]/3.6-b;
       const y=(dx*sin(phi)-dz*cos(phi))*2/thick;
       err=max(err,abs(dx*cos(phi)+dz*sin(phi)),max(0,abs(y)-1)*thick/2);
       normal=max(normal,abs(hypot(data[i+3],data[i+4],data[i+5])-1));
       const j=sim.zones.findIndex(p=>p.l<arc-1e-6&&p.h>arc+1e-6);
       if(j>=0){
         const exact=fiber(s.frames[id].values[j],max(-1,min(1,y))).stress;
         tension=max(tension,abs(exact-levels[x]));count++;
       }
     }
   }
 }
 console.log({画面状态:frames,受弯顶点:count,切向偏移或外溢:err,法线:normal,表面应力:tension});
 assert.ok(err<1e-6&&normal<1e-6&&tension<.0005);
}
meshCheck();
