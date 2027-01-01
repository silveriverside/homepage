'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const arg=process.argv.slice(2);
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const fields='family,baseModel,experimentNames,coefficients,central,trial,thresholdPercent,calibratedCuts,criticalNear,centerDamping,designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate';
const {family,baseModel,experimentNames,coefficients,central,trial,thresholdPercent,calibratedCuts,criticalNear,centerDamping,designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate}=Function(code+'\nreturn {'+fields+'}')();
const map=JSON.parse(html.split('<script id="locus" type="application/json">')[1].split('</script>')[0]);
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

// 不从弧线图估计是否相接。用原纸中点，另一种折角表达式和储能、功分项再算一次。
function split({B,kH,limit:Y,qTop:Q},q,N=32768){
 let A=0,U=0,P=0,D0=0,segments=0,first=false;
 for(let i=0;i<N;i++){
   const a=PI*(2*i+1)/N,p=PI*(.09*cos(a)+.048*cos(2*a)),s=hypot(1,p);
   const d0=2*asin(Q*s/hypot(1,Q)),d=2*asin(q*s/hypot(1,q));
   const orig=max(0,d0-Y),e=d-orig,plastic=max(0,-Y-e);
   const h=-PI*PI*(.18*sin(a)+.192*sin(2*a));
   A+=.5*stripW*B*S(h)*(S(Q)/(1-S(Q*p))-S(q)/(1-S(q*p)));
   U+=.5*7*kH*s*(S(d0-orig)-S(max(-Y,e)));
   P+=7*kH*Y*s*plastic;
   if(plastic>0&&!first)segments++;
   first=plastic>0;
 }
 return {A:A/N,U:U/N,P:P/N,R:(A+U-P)/N,segments};
}
const curves=['只改哪一项,相对改变量百分数,面弯曲系数,线铰刚度,弹性极限角度,压折峰值,中央界限,无阻尼最低折量,中央界限减最低折量,到达中央的能量余量,中央间隙投影mm,中央新增永久角度,首次回转时段数,七道回程塑性功'];
const checks=['只改哪一项,相对改变量百分数,临界相对改变量百分数,独立法中央折量,面释放能,线释放弹性能,新增塑性功,余量,与分段方法余量之差,无阻尼时间法最低折量,与能量求根折量差,第一回转时刻,时间法判断的段数,最小空白mm,正中新增永久角度,同比刚度缩放时间差'];
const drag=['只改哪一项,相对改变量百分数,平移mm,中央触界阻尼,加密阻尼,阻尼之差,直接积分折量差,减小阻尼时的折量差,增加阻尼时的折量差,复核阻尼增量,未屈服间隙的长边投影mm,减小阻尼时的中央新增永久角度,页面临界阻尼,与加密阻尼差,页面时间法折量差'];
const axial=axialTable(192),rootTime=baseModel.walk(10.8,0,false,320,{axial}).t;
function cTable(f,i,delta){
 for(const mm of [0,10.8,21.6]){
   const a=centerDamping(f,mm,128,128),b=centerDamping(f,mm,512,256);
   const h=min(.00001,b/3);
   function motion(c){return f.walk(mm,c,false,480,{axial})}
   const x=motion(b),y=motion(b-h),z=motion(b+h),q=f.qCenter;
   assert.ok(b>0&&y.min<q&&z.min>q);
   near(x.min,q,2e-9);near(a,b,1.5e-6);
   const picked=criticalNear(f,mm),now=f.walk(mm,picked,false,160,{axial:axialTable()});near(now.min,q,3e-8);near(picked,b,1e-7);
   const g=z.rev.bands;assert.equal(g.length,4);
   drag.push(csv(experimentNames[i],delta,mm,a,b,b-a,x.min-q,y.min-q,z.min-q,h,180*(g[2][0]-g[1][1]),D*(theta(f.qTop,S(pCenter))-theta(y.min,S(pCenter))-2*f.limit),picked,picked-b,now.min-q));
 }
}
for(let j=0;j<5;j++){
 const cut=thresholdPercent(j),s=experimentNames[j];
 if(j<4)near(cut,calibratedCuts[j],1e-9);else assert.equal(calibratedCuts[j],null);
 let prev=null,total=0,sign=0;
 for(let i=0;i<=400;i++){
   const p=(i-200)/100,coeff=coefficients(j,p),o=family(coeff),r=central(o);
   assert.ok(o.qFree>o.qAll&&o.qFree<o.qDip);
   curves.push(csv(s,p,o.B,o.kH,o.limit*D,o.qTop,r.target,r.q,r.delta,r.m,r.space,r.middle,r.n,r.power));
   if(j===4){near(r.q,qFree,2e-13);near(r.space,3.867866587,1e-8)}
   if(prev!==null){
     if(r.m*prev<0)total++;
     const dir=Math.sign(r.m-prev);
     if(sign)assert.equal(sign,dir);sign=dir;
   }
   prev=r.m;
 }
 assert.equal(total,j===4?0:1);
 console.log(s,cut,'离散余量差符号',sign);
 const levels=[-2,-1,0,1,2];
 if(cut!==null)levels.push(cut-.01,cut,cut+.01);
 for(const p of levels.sort((a,b)=>a-b)){
   const coeff=coefficients(j,p),f=family(coeff),z=central(f);
   const R=hypot(1,.042*PI),t=asin(R*f.qTop/hypot(1,f.qTop))-f.limit;
   const v=sin(t)/R,mid=v/sqrt(1-v*v);
   near(mid,f.qCenter,1e-14);
   const A=split(coeff,mid),time=f.walk(10.8,0,false,480,{axial}),ends=time.rev.bands;
   near(A.R,z.m,3e-11);near(time.min,z.q,5e-10);
   if(p!==cut)assert.equal(ends.length,z.n);else near(A.R,0,1e-11);
   const err=j===4?time.t-rootTime/sqrt(1+p/100):null;
   if(err!==null)near(err,0,2e-8);
   checks.push(csv(s,p,cut,mid,A.A,A.U,A.P,A.R,A.R-z.m,time.min,time.min-z.q,time.t,p===cut?'触界':ends.length,p===cut?0:z.space,z.middle,err));
   if(p!==cut&&z.m>0)cTable(f,j,p);
 }
}
function largest(rows,k){return max(...rows.slice(1).map(x=>abs(+x.split(',')[k])))}
console.log('能量和时间',curves.length-1,checks.length-1,largest(checks,8),largest(checks,10),largest(checks,15));
console.log('重加阻尼',drag.length-1,largest(drag,5),largest(drag,6),largest(drag,13),largest(drag,14));
check('材料参数试算.csv',curves);check('中央能量复核.csv',checks);check('恢复阻尼.csv',drag);

// 同比例调整刚度时，阻尼是否也跟着换算，将改变“同一个实验”的含义。
const collapse=['刚度同比变化百分数,平移mm,基准阻尼,换算后阻尼,原始回转时刻,同比换算后回转时刻,还原时间最大折量差,最小折量差,还原耗散差,固定阻尼回转折量差,固定阻尼段数,基准段数,固定阻尼下投影间隙mm,基准投影间隙mm'];
for(const mm of [0,10.8,21.6]){
 const nearLimit=boundaryAt(map,mm)[1];
 for(const c of [0,.00046,nearLimit*.999,nearLimit*1.001]){
  const u=baseModel.walk(mm,c,false,320,{axial});
  for(const p of [-2,2]){
   const h=1+p/100,r=sqrt(h),f=family(coefficients(4,p)),s=f.walk(mm,c*r,false,320,{axial}),v=c?f.walk(mm,c,false,320,{axial}):s;
   let worst=0;
   for(let i=0;i<=500;i++){
     const time=u.t*i/500;
     worst=max(worst,abs(atTime(u,time).q-atTime(s,time/r).q));
   }
   near(worst,0,3e-8);near(s.t*r,u.t,3e-8);near(s.min,u.min,4e-9);near(s.D/h,u.D,4e-9);
   const space=b=>b.length===4?180*(b[2][0]-b[1][1]):null;
   collapse.push(csv(p,mm,c,c*r,u.t,s.t,worst,s.min-u.min,s.D/h-u.D,v.min-u.min,v.rev.bands.length,u.rev.bands.length,space(v.rev.bands),space(u.rev.bands)));
  }
 }
}
const changed=collapse.slice(1).filter(x=>x.split(',')[10]!==x.split(',')[11]);
assert.equal(changed.length,6);
console.log('同一时间尺度',collapse.length-1,largest(collapse,6),largest(collapse,7),largest(collapse,8),'固定阻尼时改变段数',changed.length);
check('同比和阻尼.csv',collapse);
const examples=['面弯曲系数相对原值百分数,阻尼,平移mm,界限阻尼,最低折量,段数,中央间隔mm,正中新增永久角度,单道屈服比例'];
for(const mm of [0,10.8,21.6]){
 const f=family(coefficients(0,1)),t=f.walk(mm,.00046,false,480,{axial}),b=t.rev.bands;
 assert.equal(b.length,mm===0?3:4);
 examples.push(csv(1,.00046,mm,centerDamping(f,mm,512,256),t.min,b.length,b.length===4?180*(b[2][0]-b[1][1]):null,max(0,D*(theta(f.qTop,S(pCenter))-theta(t.min,S(pCenter))-2*f.limit)),t.rev.fraction));
}
check('只换三个位置.csv',examples);
