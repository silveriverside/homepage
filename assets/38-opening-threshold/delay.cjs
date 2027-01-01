'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,exp,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const {main,fine,csv,clean,fmt,profile}=require('./curve.cjs');
// 段内力是 F + a y。求 y'' + c y' = F + a y 的第一段正速度运动。
// 先查何时速度变号，再在此之前找位置交点。只给当前的单调段继续计时。
function flight(F,a,v,c,h){
 const half=c/2,d2=half*half+a,d=sqrt(abs(d2)),b=F-half*v;
 let turn=Infinity;
 if(d2<0)turn=Math.atan2(v*d,-b)/d;
 else if(b< -v*d)turn=d>0?Math.atanh(-v*d/b)/d:-v/b;
 const advance=t=>{
    const s=half*t,r=d*t;
    if(abs(s)+r<.5){
       // 短时间用同一解的幂级数，避免两个相近的指数函数相减。
       let p=v*t,z=.5*(F-c*v)*t*t,y=p+z,w=p+2*z;
       for(let n=3;n<22;n++){
          let o=(a*t*t*p/(n-1)-c*t*z)/n;
          y+=o;w+=n*o;
          if(abs(o)+abs(z)<abs(y)*2e-19)break;
          p=z;z=o;
       }
       return [y,w/t];
    }
    if(d2>0&&r>1e-5){
       const alpha=a/(half+d),beta=-half-d;
       const f=.5*(v+b/d),g=.5*(v-b/d);
       const integral=u=>u===0?t:Math.expm1(u*t)/u;
       return [f*integral(alpha)+g*integral(beta),f*exp(alpha*t)+g*exp(beta*t)];
    }
    const C=exp(-s)*(d2<=0?Math.cos(r):Math.cosh(r));
    const S=exp(-s)*(r===0?t:d2<0?Math.sin(r)/d:Math.sinh(r)/d);
    return [v*S+F*(C+half*S-1)/a,v*C+b*S];
 };
 let lo=0,hi=min(turn,1/(d+half),v>0?h/v:sqrt(2*h/F));
 let [y,w]=advance(hi);
 for(let i=0;y<h&&hi<turn;i++){
    if(i>100||hi>100)throw Error('单调段过长');
    hi=min(turn,hi*1.5);[y,w]=advance(hi);
 }
 if(y<h)return {dt:turn,y,v:0,turned:true};
 let t=hi;
 for(let j=0;j<80;j++){
    if(abs(y-h)<h*5e-15||hi-lo<t*2e-15)break;
    if(y>h)hi=t;else lo=t;
    let guess=t+(h-y)/w;
    t=guess>lo&&guess<hi?guess:(lo+hi)*.5;
    [y,w]=advance(t);
 }
 invariant(w>=0&&Math.abs(y-h)<h*1e-8,'分段解异常');
 return {dt:t,y:h,v:w,turned:false};
}
function timeByLeg(rows,i,j,omega,drag,endX){
 let t=0,v=0,a=null,b=null,turn=null;
 for(let l=1;l<rows.length;l++){
    const u=rows[l-1],z=rows[l];
    const p=flight(u.F,(z.F-u.F)/(z.x-u.x),v,omega*drag,min(z.x,endX)-u.x);
    t+=p.dt;v=p.v;
    if(p.turned){
       turn={theta:t*omega,x:u.x+p.y};break;
    }
    if(l===i)a={theta:t*omega,v};
    if(l===j)b={theta:t*omega,v};
    if(z.x>=endX)break;
 }
 return {a,b,turn,end:turn?null:{theta:omega*t,v}};
}
function delay(){
 const p=profile(makeGeometry(main.spot,main.massN),main),{g,s}=p;
 const w=+s.omega.toFixed(12);
 const round12=v=>round(v*1e12)/1e12;
 const rows=s.rows.map(z=>({x:round12(z.x),F:round12(z.F)}));
 const fixedCsv=fs.readFileSync(path.join(__dirname,'首段力表.csv'),'utf8').trim().split(/\r?\n/).slice(1);
 invariant(fixedCsv.length===g.j+1,'节点数量变化');
 fixedCsv.forEach((line,k)=>{
    const [idx,x,F,om]=line.split(',').map(Number);
    invariant(idx===k&&om===w&&abs(rows[k].x-x)<3e-11&&abs(rows[k].F-F)<3e-10,'模型与首段偏离');
    rows[k]={x,F};
 });
 const b=rows[g.j].x,end=b+.035;
 const run=drag=>timeByLeg(rows,g.i,g.j,w,drag,end);
 // 除去有限区间整数判别，这里独立用浮点飞行时间找中心。
 let lo=1.1525841,hi=1.1525842;
 for(let i=0;i<25;i++){
    const m=(lo+hi)*.5,t=run(m);
    if(t.b)lo=m;else hi=m;
 }
 const pivot=(lo+hi)*.5,t0=rows[g.j-1],t1=rows[g.j+1],a=-t0.F/(b-t0.x),a1=t1.F/(t1.x-b),c=w*pivot;
 const gap=sqrt(c*c+4*a),l=.5*(sqrt(c*c+4*a1)-c),power=.5*(1+c/gap);
 const tenth=w*Math.log(10)/gap,extra=w*Math.log(10)*power/l;
 console.log({pivot,b,end,a,a1,c,gap,l,power,tenth,fromStart:tenth+extra});
 const output=[];
 for(let j=2;j<=10;j++){
    const d=10**-j,P=run(pivot-d),Q=run(pivot+d);
    invariant(P.b&&P.end&&Q.turn,'未呈现双侧分开');
    const last=output.at(-1);
    const row={
       j,delta:d,below:pivot-d,above:pivot+d,gate:P.b.theta,gateSpeed:P.b.v,visible:P.end.theta,turn:Q.turn.theta,gap:b-Q.turn.x,
       plusGate:last?P.b.theta-last.gate:null,plusVisible:last?P.end.theta-last.visible:null,plusTurn:last?Q.turn.theta-last.turn:null,
       powerSpeed:last?Math.log10(last.gateSpeed/P.b.v):null,powerGap:last?Math.log10(last.gap/(b-Q.turn.x)):null
    };
    output.push(row);
 }
 csv('越过和离开',output.map(clean));
 console.table(output.map(({j,gate,visible,turn,plusGate,plusVisible,powerSpeed,powerGap})=>clean({j,gate,visible,turn,plusGate,plusVisible,powerSpeed,powerGap})));
 for(let d of [1.12,1.15255,1.15262,1.18])console.log(d,run(d));
}
if(require.main===module)delay();
module.exports={flight,timeByLeg};
