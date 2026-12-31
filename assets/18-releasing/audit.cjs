// node assets/18-releasing/audit.cjs [--write] [--full]
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').split('// 力学模型开始')[1].split('function cameraRot')[0];
const {book,metal,paths,mesh,profile,w,lead,tail,rad}=new Function(src+'\nreturn {book,metal,paths,mesh,profile,w,lead,tail,rad}')();
const {max,min,abs,PI,sin,cos,hypot}=Math;
const stats={};let checks=0,cells=0,most=0,strain=0,neg=0,much=0,geometry=0;
function error(k,v,tol=1e-8){
 if(!Number.isFinite(v)||abs(v)>tol)throw Error(k+' 残差 '+v+'  超过 '+tol);
 stats[k]=max(stats[k]||0,abs(v));
}
function audit(b,p){
 const {n,m,q,h,dg,gamma,bias}=b;
 let prev,peak=0,history=0,maxU=0;
 for(const [id,s] of p.frames.entries()){
   const t=id/p.div;
   checks++;most=max(most,s.it);strain=max(strain,s.exact);
   let U=0,R=0,D=0,W=0;
   for(let j=0;j<m;j++){
     let M=n*s.K[j]/12;
     for(let i=0;i<n;i++){
       cells++;
       const r=j*n+i;
       // 直接由当前几何长度、原纸长度和编号取内力，不依赖求解时的降维和消元。
       const stretch=k=>q[i]*s.K[k]-m*(s.u[k*n+i]-(k?s.u[(k-1)*n+i]:0));
       const e=stretch(j);
       M+=q[i]*e;
       U+=(e*e+s.K[j]**2/12)/(2*m);
       const slope=j+1===m?-e:stretch(j+1)-e;
       const force=(i?s.t[r-1]:0)-(i<n-1?s.t[r]:0);
       error('各页平衡',slope+force,3e-8);
       if(i===n-1)continue;
       const weight=x=>!bias?1:(bias===1?x<.25:x>.75)?2.5:.5;
       const base=gamma*(weight((j+.5)/m)+(j===m-1?0:weight((j+1.5)/m)))/(2*m);
       error('摩擦上界',max(0,abs(s.t[r])-s.pressure*base));
       if(!prev)continue;
       const slip=s.u[r+1]-prev.u[r+1]-(s.u[r]-prev.u[r]);
       error('滑动耗散',s.t[r]*slip-s.pressure*base*abs(slip));
       D+=abs(slip)*.5*(s.pressure+prev.pressure)*base;
     }
     error('弯矩',M-s.M[j]);R+=M*dg[j]/m;
     if(prev)W+=(M+prev.M[j])*(s.K[j]-prev.K[j])/(2*m);
     if(t<=2)error('成形曲率',s.K[j]-dg[j]*b.angle*rad*min(t,2-t));
     else if(t<=3&&!p.mode)error('模具形状',s.K[j]-dg[j]*s.amplitude);
     else if(t<=4){
        const target=p.mode?p.milestones[2].M[j]*max(0,3-t):p.milestones[3].M[j]*(4-t);
        error('撤模',M-target);
     }else error('无矩',M);
   }
   error('反力',R-s.R);error('弹性能',U-s.U);
   if(t>=2&&t<=3)error('整体释放',R-(3-t)*p.milestones[2].R);
   if(t>=3)error('零反力',R);
   error('压力',s.pressure-min(1,(5-t)**3));
   error('功',s.W-W);error('耗散',s.D-D);
   if(t>=4&&prev&&t!==4)error('松压释能',max(s.U-prev.U,0),1e-7);
   if(t===5){error('解除后弯曲',s.total);error('解除后储能',U);error('解除后摩擦',max(...s.t.map(abs)))}
   if(!gamma&&t>=2){error('无摩擦极限',s.total);error('无摩擦剩能',U)}
   peak=max(peak,s.exact);maxU=max(maxU,s.U);
   history=max(history,abs(s.work-s.U-s.friction));
   prev=s;
 }
 const f=p.milestones[5];
 const balance=history/max(f.work,maxU,1e-14);
 much=max(much,balance);
 return {peak,balance,history,work:f.work,loss:f.friction};
}
function shape(b,s){
 const o=profile(b,s),{m,n,h}=b;
 geometry++;
 for(let i=0;i<n;i++){
   const end=o.end[i],right=o.point(i,end),left=o.point(i,-lead);
   error('两端材料坐标',right.label-left.label-(lead+w+tail));
   for(let j=0;j<m;j++){
     const a=o.point(i,j*w/m,h/2),z=o.point(i,(j+1)*w/m,h/2);
     const da=s.K[j]/m;
     error('切向转角',z.v*a.c-z.c*a.v-sin(da));
     const len=(w+(b.q[i]+.5)*h*s.K[j])/m;
     error('外圆弧长度',hypot(z.x-a.x,z.z-a.z)-len*(abs(da)<1e-10?1:sin(da/2)/(da/2)));
     if(i<n-1){
       const v=o.point(i+1,j*w/m,-h/2);
       error('相邻接触',hypot(v.x-a.x,v.z-a.z));
     }
   }
 }
 for(const gaps of [true,false]){
   const t=mesh(b,s,gaps),L=t.levels.length;
   for(const i of t.index)assert(i<L);
   for(const x of t.data)assert(Number.isFinite(x));
 }
}
const main=['弯法,页数,峰值(度),摩擦界,压平纸边差(mm),压平整体弯矩,导向卸力弯角,导向局部弯矩峰值,分步撤模弯角,沿程最小Lκ(度),沿程最大Lκ(度),分步两端转角差,直接撤模弯角,分步与直接弯角差,分步最大伸缩(%),最终分步耗散,分步能量平衡相对偏差(%)'];
const scan=['弯法,分段,每程步数,压平右边差,总弯矩撤掉后弯角,局部弯矩峰值,全撤弯角,两端转角差,直接卸载弯角,分步做功,分步耗散,能量最大残差'];
const row=a=>a.map(v=>typeof v==='string'?v:abs(v)<.5e-8?0:+v.toFixed(8)).join(',');
const full=process.argv.includes('--full')||process.argv.includes('--write');
let largest=null,greater=0,smaller=0;
for(const k of process.argv.includes('--zones')?[]:[0,1,2]){
 for(const n of (full?[2,4,8,12]:[8]))for(const angle of (full?[45,65,90,120,135]:[90])){
   for(const gamma of [0,1,3,5,9,16,30]){
     const b=book({n,k,gamma,angle}),a=b.sequence(48),d=b.sequence(48,1);
     const A=audit(b,a);audit(b,d);
     const [o,f,z,r,u,v]=a.milestones,c=d.milestones[4],delta=(u.total-c.total)/rad;
     if(delta>1e-6)greater++;else if(delta< -1e-6)smaller++;
     if(!largest||abs(largest.delta)<abs(delta))largest={n,k,angle,gamma,delta};
     if(gamma===5&&angle===90&&n===8){
       for(const s of [f,z,r,u,a.at(4.75),v,c])shape(b,s);
       if(k===0){error('压平错位',z.edge-.32360946,1e-7);error('压平弯矩',z.R+13.71724601,1e-7)}
     }
     main.push(row([paths[k],n,angle,gamma,z.edge,z.R,r.total/rad,r.extreme,u.total/rad,
       min(...u.K)/rad,max(...u.K)/rad,u.net/rad,c.total/rad,delta,100*A.peak,A.loss,100*A.balance]));
   }
   for(const Y of [0,30,60,90]){
     const b=book({k,angle,n}),bar=metal(b,Y),s=bar.at(4);
     error('金属零矩',s.m);error('金属压平',bar.at(2).total);error('弯角峰值',bar.at(1).total-angle*rad);
     if(!Y||Y>=angle)error('弹性回平',s.total);
     if(angle===90&&Y===30)error('金属截面',s.total/rad-100/3);
     if(n===8&&angle===90)shape(bar.b,s);
   }
 }
 for(const [m,div] of [[16,48],[32,24],[32,48],[32,96],[64,48],[64,96],[128,96]]){
   if(!full&&m>64)continue;
   const b=book({k,m}),a=b.sequence(div),d=b.sequence(div,1),A=audit(b,a);audit(b,d);
   const [o,f,z,r,u,v]=a.milestones;
   scan.push(row([paths[k],m,div,z.edge,r.total/rad,r.extreme,u.total/rad,u.net/rad,d.at(4).total/rad,A.work,A.loss,A.history]));
 }
 console.log(paths[k]+' 核查完成');
}
const zones=['重压位置,分段,每程步数,平均摩擦上限,分步累积弯角,直接累积弯角,分步减直接,分步端部有向差,直接端部有向差,分步残差,直接残差'];
for(const bias of [0,1,2]){
 for(const [m,div] of [[16,24],[32,48],[64,48],[64,96],[64,192],[128,96],[128,192],[256,384]]){
   if(!full&&m>64)continue;
   const gamma=.3,b=book({m,n:4,k:2,gamma,bias,angle:135});
   let sum=gamma*(bias===0?1:bias===1?2.5:.5)*.5/m;
   for(let j=0;j<m;j++)sum+=b.cap[j*4];
   error('压力积分',sum-gamma);
   const a=b.sequence(div),d=b.sequence(div,1),A=audit(b,a),D=audit(b,d);
   const u=a.milestones[4],v=d.milestones[4],delta=(u.total-v.total)/rad;
   if(bias===1)assert(delta>.21);if(bias===2)assert(delta<-.05);
   zones.push(row([['均匀','左','右'][bias],m,div,sum,u.total/rad,v.total/rad,delta,u.net/rad,v.net/rad,A.history,D.history]));
   if(m===64&&div===96){shape(b,u);shape(b,v)}
 }
}
console.log({conditions:main.length-1,checks,cells,most,strain,much,greater,smaller,largest,geometry,stats});
for(const [name,lines] of [['分步卸载',main],['卸载收敛',scan],['对调压力',zones]]){
 if(lines.length<2)continue;
 const file=path.join(__dirname,name+'.csv'),csv='\ufeff'+lines.join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(file,csv);
 else if(full)assert.ok(csv===fs.readFileSync(file,'utf8').replace(/\r/g,''),name+' 与存档不同');
}
