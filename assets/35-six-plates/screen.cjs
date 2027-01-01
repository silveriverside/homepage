'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,backing,orders,six,tryUnit,tableQ,defaultsByPlan,slopes,layoutCase,arrangement,motionCase,reverseLevel,shortName}=require('./six.js');
const {max,min,round,abs,PI,sin,cos,sqrt,ceil,floor}=Math;
const write=process.argv.includes('--write');
function table(name,header,rows){
 const file=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,[header,...rows].map(r=>r.join(',')).join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length+1);assert.equal(old[0],header.join(','));
  for(const [i,v] of rows.entries()){
    const c=old[i+1].split(',');assert.equal(v.length,c.length);
    for(let j=0;j<v.length;j++)if(String(v[j])!==c[j])assert.ok(c[j]!==''&&typeof v[j]==='number'&&abs(v[j]-Number(c[j]))<1e-7,[name,i+1,j,v[j],c[j]].join(' '));
  }
 }
 console.log(name,rows.length);
}

// 两侧阻尼的轨迹算到能量低于相邻峰为止。门槛只作数值估计，另有区间保证。
function locate(b,rate,guess,well){
 const answer=new Map();
 const run=c=>{
   if(!answer.has(c)){
     const r=release(b,0,c,{dt:1/rate,maxT:850,history:false,capture:true});
     assert.ok(r.locked>=0,[c,r.x,r.t,r.w,r.maxerr].join(' '));
     answer.set(c,r.locked);
   }
   return answer.get(c);
 };
 let width=.000024,low=guess-width,high=guess+width;
 while(run(low)<=well||run(high)>well){
   width*=2;assert.ok(width<.02);low=guess-width;high=guess+width;
 }
 while(high-low>7e-10){
   const p=(low+high)*.5;
   if(run(p)>well)low=p;else high=p;
 }
 assert.ok(run(low)>well&&run(high)<=well);
 return {low,high}
}

const widths=[],rows=[],sens=[];
const common=R=>{
 const M=[];
 for(let j of [1,2]){
    const a=max(R[0][1],R[j][0]),b=min(R[3][0],R[j][1]);
    if(b>a+2e-9)M.push([a,b]);
 }
 if(M.length===2&&M[0][1]>=M[1][0])M.splice(0,2,[M[0][0],M[1][1]]);
 return M;
};
for(let k of [135,137,138,139,140,141,142,143,145,150]){
 const scale=k/100,p=layoutCase(0,scale);
 const q=tableQ(p,5800);
 const precise=[139,140,141,142,143].includes(k);
 const ccd=narrowed(p,0,2);
 assert.ok([p,backing(p)].every(P=>clearance(P,ccd.base,1,ccd.xmax).ok));
 for(let n of [240,800,2000,5800,...precise?['时间积分']:[]]){
    const Q=n==='时间积分'||n===5800?q:tableQ(p,n);
    const R=[];
    for(let id of [5,3,1,0]){
      const b=narrowed(arrangement(0,id,.25,scale),0,2);
      const m=[1,0].map(t=>{
         const g=Q.critical(t,.25*slopes[id]);
         if(n!=='时间积分')return g;
         const z=locate(b,60,g,t);return (z.low+z.high)/2;
      });
      R.push(m);rows.push([scale,n,id,...m]);
    }
    const a=common(R);
    widths.push([scale,n,a.length,...a[0]||['',''],...a[1]||['',''],a.reduce((p,[x,y])=>p+y-x,0)]);
    if(n==='时间积分'||n===240)console.log(scale,n,a);
 }
}
for(let delta of [-250,-150,-120,-100,-80,-50,-30,-20,-10,-5,0,5,10,20,30,50,80,100,120,150,250]){
   const scale=1.41+delta/25000,g=.09140;
   const test=layoutCase(0,scale),b=narrowed(test,0,2);
   assert.ok([test,backing(test)].every(P=>clearance(P,b.base,1,b.xmax).ok));
   const a=[5,3,1,0].map(id=>{
     const f=[36,72].map(hz=>motionCase(0,id,g,.25,scale,{dt:1/hz,maxT:950,history:false}));
     assert.equal(f[0].label,f[1].label);
     assert.ok(f[0].r.rest&&f[1].r.rest);
     return f[1].label;
   });
   sens.push([delta,scale,25*scale,50-25*scale,g,...a,new Set(a).size]);
}
table('两道峰的粗筛',['高行倍数','每段步数或方法','排法','过第二峰','过第一峰'],rows);
table('从粗筛到积分',['高行倍数','每段步数或方法','同时出现三种落点的区间数','第一段左','第一段右','第二段左','第二段右','总宽度'],widths);
table('行高扰动',['高行偏差微米','高行倍数','高行毫米','矮行毫米','阻尼','轻中重','中轻重','重轻中','重中轻','不同落点数'],sens);
