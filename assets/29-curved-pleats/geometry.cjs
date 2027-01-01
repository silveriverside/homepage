'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const arg=process.argv.slice(2);
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,quadrature,inertia,table,solveMotion,flip}=
 Function(code+'\nreturn {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,quadrature,inertia,table,solveMotion,flip}')();
const {abs,max,min,sqrt,hypot,sin,cos,PI,asin,atan,atan2,floor,ceil,round,exp}=Math;
const S=x=>x*x,D=180/PI;
function near(x,y,e,label='差异超限'){assert.ok(abs(x-y)<=e,label+' '+x+' / '+y+' (限 '+e+')')}
function csv(...a){return a.map(z=>z==null?'':typeof z==='number'?Number(z.toPrecision(12)):z).join(',')}
function check(name,rows){
 const file=path.join(__dirname,name);
 if(arg.includes('--write'))fs.writeFileSync(file,rows.join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length);
  for(let i=0;i<rows.length;i++){
   if(old[i]===rows[i])continue;
   const a=old[i].split(','),b=rows[i].split(',');
   assert.equal(a.length,b.length);
   for(let j=0;j<b.length;j++)if(a[j]!==b[j]){
     assert.ok(a[j]&&b[j]);near(+a[j],+b[j],(abs(+b[j])+1)*5e-8,name+' 第 '+(i+1)+' 行第 '+(j+1)+' 列');
   }
  }
 }
}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const length=x=>hypot(...x);
const unit=x=>{const n=length(x);return x.map(y=>y/n)};
const certificates=['图样,折线数,压折量,带宽下界,长轴投影导数下界,母线最大张角上界(度),最小同向投影,折线间距网格,折量网格'];
const checks=['图样,母线间隔数,姿态数,三角形总数,最大接缝差,双精度最大相对边长误差,单精度最大相对边长误差,面积误差,解析法向折角差(度),光滑曲面与网格末端差,折角沿线最小值(度),折角沿线最大值(度)'];
const vel=['图样,固定边,折量,点位分段,积分分段,速度平方解析积分,实点差分积分,相对差,逐带面积弯曲能,总宽度弯曲能,独立折线弹性能,折角表弹性能,最大高斯曲率绝对值,几何展开方向误差'];
// 三个严格界。每个 u 区间用斜率上界扩张半格，每个 q 区间用母线转速上界扩张。
// 同一个截面里的线段在共同方向上的投影严格增长，截面又按 X 分开。
function audit(d){
 const K=4096,dr=abs(d.shift)+d.h.reduce((s,[a,n])=>s+abs(a*n*PI),0);
 const x=sqrt(1-S(d.q*dr));
 const a=[0,...d.a,0];
 let gap=Infinity,span=0;
 const R=d.a.reduce((s,j)=>s+2/abs(j),0);
 for(let i=0;i<=K;i++){
   const f=wave(d,i/K).f;
   for(let j=0;j<=d.n;j++){
     const w=splitAt(d,j+1,f)-splitAt(d,j,f);
     gap=min(gap,w-dr*abs(a[j]-a[j+1])/(2*K));
   }
   const al=angles(d,d.q*i/K,false).map(p=>p.theta);
   span=max(span,max(...al)-min(...al)+d.q*R/(2*K));
 }
 assert.ok(gap>0&&x>0&&span<PI,d.name+' 全域界限失效');
 certificates.push(csv(d.name,d.n,d.q,gap,x,span*D,cos(.5*span),K,K));
}
function panelCheck(d,N){
 let seam=0,len=0,gpu=0,areaGap=0,angle=0,xc=0,count=0,lo=180,hi=0;
 const xyz=a=>a.slice(0,3),testGPU=a=>xyz(a).map(Math.fround);
 for(const far of [false,true])for(let j=-8;j<=8;j++){
   count++;
   const q=d.q*j/8,e=geometry(d,q,far,N);
   let total=0;
   let proj=0;
   for(let t=0;t<=N*4;t++){
     const h=wave(d,t/(N*4)).p;
     proj+=(t===0||t===4*N?1:t%2?4:2)*sqrt(1-S(h*q))/(12*N);
   }
   xc=max(xc,abs(proj-e.stations.at(-1).X));
   for(let p=0;p<=d.n;p++){
     const r=e.rails[p],n=e.surfaceNormals[p];
     for(let t=0;t<=N;t++){
       if(p){
         const b=e.rails[p-1][t][1];
         seam=max(seam,length(sub(b,r[t][0])));
         const {p:h}=e.stations[t];
         // 用前一带的局部材料坐标恢复折线切线。独立比较切面法向算出的有向角。
         const m=e.panels[p-1],u=unit([sqrt(1-S(h*q)),h*(d.a[p-1]*m.dy-m.s*q*m.dz),h*(d.a[p-1]*m.dz+m.s*q*m.dy)]);
         const x=e.surfaceNormals[p-1][t],y=n[t];
         const signed=atan2(dot(cross(x,y),u),dot(x,y));
         angle=max(angle,abs(signed-angleAt(d,p-1,q,h))*D);
         if(j===8){lo=min(lo,abs(signed)*D);hi=max(hi,abs(signed)*D)}
       }
       if(t===N)continue;
       const [a,b]=r[t],[c,f]=r[t+1];
       for(const [i,k]of [[a,b],[a,c],[b,f],[c,f],[b,c],[a,f]]){
         const dist=hypot(i[3]-k[3],i[4]-k[4]);
         len=max(len,abs(length(sub(xyz(i),xyz(k)))/dist-1));
         gpu=max(gpu,abs(length(sub(testGPU(i),testGPU(k)))/dist-1));
       }
       for(const [x,y,z]of [[a,c,b],[b,c,f]]){
         const dir=cross(sub(xyz(y),xyz(x)),sub(xyz(z),xyz(x)));
         total+=.5*length(dir);
         assert.ok(dot(dir,n[t])>0,'面方向翻转');
       }
     }
   }
   const p=far?e.rails.at(-1)[0][1]:e.rails[0][0][0];
   near(length(sub(xyz(p),[0,far?stripW:0,0])),0,2e-13);
   areaGap=max(areaGap,abs(total-stripW));
 }
 assert.ok(len<1e-11&&angle<1e-9&&areaGap<1e-11&&seam<2e-13&&gpu<.0002);
 checks.push(csv(d.name,N,count,2*count*N*(d.n+1),seam,len,gpu,areaGap,angle,xc,lo,hi));
}
// 直接对夹持下物质点位置求差分，按两点高斯公式积分横向速度平方。
// 全程只用点的坐标和材料边界，不读速度递推、惯性表斜率或解析的速度分量。
function points(d,far,q,N=d.i===7?8192:2048){
 const eps=1e-5,a=geometry(d,q-eps,far,N),b=geometry(d,q+eps,far,N);
 const base=quadrature(d,d.i===7?512:256),ref=inertia(d,q,far,base);
 let M=0,E=0,Ec=0,K=0,iso=0;
 const center=angles(d,q,far);
 for(let i=0;i<=N;i++){
   const {f,p,h}=wave(d,i/N),u=i/N;
   const weight=(i===0||i===N?1:i%2?4:2)/(N*3);
   for(let j=0;j<=d.n;j++){
     const l=splitAt(d,j,f),r=splitAt(d,j+1,f),width=r-l;
     const p0=a.rails[j][i],p1=b.rails[j][i];
     for(let s of [-1,1]){
       const t=.5+s/sqrt(12);
       let speed=0;
       for(let k=0;k<3;k++){
         const p=(1-t)*(p1[0][k]-p0[0][k])+t*(p1[1][k]-p0[1][k]);
         speed+=S(p/(2*eps));
       }
       M+=.5*weight*width*speed;
     }
     // 平行母线在每条带内恒定。用曲线二阶导数投影核对曲率能。
     const panel=center[j],c=cos(panel.theta),s=sin(panel.theta),sg=panel.s;
     const w=sqrt(1-S(q*p));
     const xu=[w,-sg*q*p*s,sg*q*p*c],xv=[0,c,s],xuu=[-S(q)*p*h/w,-sg*q*h*s,sg*q*h*c];
     const normal=cross(xu,xv);
     const II=dot(normal,xuu);
     if(i%32===0){
       const delta=.001,at=(u,v)=>frameAt(panel,q,v,wave(d,u).f);
       const A=at(u-delta,-delta),C=at(u-delta,delta),D=at(u+delta,-delta),F=at(u+delta,delta);
       const duv=sub(sub(F,C),sub(D,A)),dvv=sub(sub(at(u,delta),at(u,0)),sub(at(u,0),at(u,-delta)));
       const uv=dot(normal,[0,...duv])/S(2*delta),vv=dot(normal,[0,...dvv])/S(delta);
       K=max(K,abs(II*vv-uv*uv));
     }
     iso=max(iso,abs(dot(xu,xv)),abs(dot(xu,xu)-1),abs(dot(xv,xv)-1));
     E+=weight*width*.5*B*S(II);
     if(j<d.n){
       const ds=hypot(1,p*d.a[j]),phi=2*asin(sin(atan(q/d.a[j]))*ds);
       Ec+=weight*ds*kH*.5*S(phi);
     }
   }
 }
 const t=table(d,far,128,384),y=t.pose(t.byQ(q),t.create());
 const joint=y.theta.reduce((s,x,i)=>s+t.quad.weights[i]*.5*x*x,0);
 vel.push(csv(d.name,far?'远':'近',q,N,base.N,ref.M,M,abs(M/ref.M-1),E,ref.E,Ec,joint,K,iso));
 near(M/ref.M,1,2e-5,'检查广义质量 '+d.name);near(E,ref.E,2e-5);near(Ec,joint,2e-5);near(iso,0,2e-14);near(K,0,1e-7);
}
for(const d of designs){
 audit(d);
 for(const n of [96,192,384])panelCheck(d,n);
 for(const far of [false,true])for(const q of [0,-.61*d.q,d.q])points(d,far,q);
 console.log(d.name,'全域范围、折线、夹持与速度检查通过');
}
check('折叠范围.csv',certificates);check('网格长度.csv',checks);check('速度与势能.csv',vel);
