'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const arg=process.argv.slice(2);
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const fields='designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate';
const {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate}=Function(code+'\nreturn {'+fields+'}')();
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

// 用每道折痕的自变量 u 判断，所有长度按原纸弧长计算。
function form(rows,key,cut,u,n){
 const p=slopeAt(u),r=p*p,p2=-(PI**3)*(.36*cos(2*PI*u)+.768*cos(4*PI*u)),s=sqrt(1+r);
 const a=2*s/((1+S(cut))*sqrt(1-S(cut)*r));
 const b=-p*p2*(qTop/sqrt(1-S(qTop)*r)-cut/sqrt(1-S(cut)*r))/s;
 const w=sqrt(a/b),C=n*w*s,H=C*(2/3)*a*kH*7*limit;
 console.log(key,'a b w C H',a,b,w,C,H);
 let ratio=0,power=0;
 for(let j=0;j<=10;j++){
   const delta=.001/(4**j),q=cut-delta,rev=reverse(q,40);
   const pieces=rev.bands.filter(([l,r])=>u?(l>0&&r<1):(l===0||r===1));
   assert.equal(pieces.length,2);
   let L=0,P=0;
   for(const [l,h]of pieces){
     L+=integral(l,h,t=>hypot(1,slopeAt(t)),32);
     P+=7*kH*limit*integral(l,h,t=>{
       const u=S(slopeAt(t));
       return hypot(1,slopeAt(t))*(theta(qTop,u)-theta(q,u)-2*limit);
     },32);
   }
   rows.push(csv(key,delta,L,P,ratio?L/ratio:null,power?P/power:null,L/sqrt(delta),C,P/(delta*sqrt(delta)),H));
   if(j>=8){
     near(L/sqrt(delta)/C,1,.00005);
     near(P/(delta*sqrt(delta))/H,1,.00005);
   }
   ratio=L;power=P;
 }
}
function audit(){
 const rows=['位置,低过界限δ,该部分单折痕弧长,七道折痕该部分新增塑性功,与上次弧长比,与上次功之比,弧长除以δ平方根,弧长极限系数,功除以δ的1.5次方,功的极限系数'];
 form(rows,'两端',qTouch,0,2);form(rows,'内部',qDip,uDip,4);
 check('刚越过界限.csv',rows);
}
function free(){
 const g=reverse(qFree),mid=(g.bands[2][0]-g.bands[1][1])*180;
 const list=['中点数,第一回程最低量,与解析求积差,中部界限,中部间隙长边投影mm,越界弧长比,累积塑性功,与连续积分功差,恰好到中点尚缺的能量'];
 for(const n of [128,512,2048,8192,32768,131072]){
   // 用反正弦复算二面角，用弹性能与塑性功之和求根。取原纸上的固定中点。
   function E(q){
     let V=0,H=0,L=0,arc=0;
     for(let i=0;i<n;i++){
       const u=(i+.5)/n;
       const slope=PI*(.09*cos(2*PI*u)+.048*cos(4*PI*u)),ds=hypot(1,slope);
       const second=-(.18*sin(2*PI*u)+.192*sin(4*PI*u))*PI*PI;
       const d=2*asin(qTop*ds/hypot(1,qTop))-2*asin(q*ds/hypot(1,q));
       const e=limit-d;
       const excess=max(0,-e-limit);
       V+=.5*stripW*B*S(second)*(S(q)/(1-S(q*slope))-S(qTop)/(1-S(qTop*slope)));
       V+=.5*7*kH*ds*(S(max(e,-limit))-S(limit));H+=7*kH*limit*ds*excess;
       arc+=ds;L+=excess>0?ds:0;
     }
     return {E:(V+H)/n,D:H/n,F:L/arc};
   }
   const q=zeroOf(x=>E(x).E,.30,.35),d=E(q),critical=E(qCenter);
   const b=zeroOf(u=>{
     const s=hypot(1,PI*(.09*cos(2*PI*u)+.048*cos(4*PI*u)));
     return 2*(asin(qTop*s/hypot(1,qTop))-asin(q*s/hypot(1,q))-limit);
   },.38,.5);
   const gap=(1-2*b)*180;
   console.log(n,q,gap,d.F,d.D,critical.E);
   assert.ok(q>qCenter&&critical.E>0);
   if(n>=32768){near(q,qFree,1e-11);near(gap,mid,1e-8);near(d.D,g.work,1e-10)}
   list.push(csv(n,q,q-qFree,qCenter,gap,d.F,d.D,d.D-g.work,critical.E));
 }
 check('中央间隔.csv',list);
}
audit();free();
