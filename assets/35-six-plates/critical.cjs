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
const cuts=[],summary=[],spots=[],vis=[];
for(let plan of [0,1,2]){
 const p=layoutCase(plan),q=tableQ(p,5800);
 const rates=[36,72];
 for(let eps of [.25,0,.125,.5]){
    const R=[],M=[];
    for(let i of eps?[5,3,1,0]:[5]){
       const w=slopes[i]*eps,t=narrowed(arrangement(plan,i,eps),0,2);
       const row=[];
       for(let well of [1,0]){
          const x=q.critical(well,w),g=rates.map(hz=>locate(t,hz,x,well));
          assert.ok(abs(g[0].low-g[1].low)<2e-8,[plan,i,eps,well,g[0].low,g[1].low].join(' '));
          const m=(g[1].low+g[1].high)/2;
          row.push(m);
          cuts.push([plan,eps,i,well===0?'第一峰':'第二峰',x,g[0].low,g[0].high,g[1].low,g[1].high,m]);
       }
       R.push(row);
    }
    if(!eps)while(R.length<4)R.push(R[0]);
    for(let i=1;i<R.length;i++)assert.ok(R[i][0]>=R[i-1][0]&&R[i][1]>=R[i-1][1]);
    if(plan===1)assert.ok(R.every(([a,b])=>abs(a-b)<2e-9));
    for(let j of [1,2]){
       const a=max(R[0][1],R[j][0]),b=min(R[3][0],R[j][1]);
       if(b>a+2e-9)M.push([a,b]);
    }
    if(M.length===2&&M[0][1]>=M[1][0])M.splice(0,2,[M[0][0],M[1][1]]);
    summary.push([plan,eps,M.length,...M[0]||['',''],...M[1]||['','']]);
    vis.push({plan,eps,cuts:R,common:M});
    const grid=[defaultsByPlan[plan]];
    if(eps===.25){
      grid.push(...(plan===0?[.09129,.09133,.09137,.09141,.09145,.09148,.09152,.09163,.09173,.0918]:plan===1?[.095,.0963,.0965,.0967,.099]:[.11014,.11019,.11033,.11038,.11048]));
    }
    for(let c of grid){
      const out=(eps?[5,3,1,0]:[5]).map((i,j)=>{
        const r=motionCase(plan,i,c,eps,1.41,{dt:1/72,history:false});
        const [a,b]=R[j],id=c<a?2:c<b?1:0;
        assert.equal(r.label,['前谷','中谷','止挡'][id],[plan,eps,i,c,a,b].join(' '));
        return r.label;
      });
      spots.push([plan,eps,c,...out,...(eps?[]:[out[0],out[0],out[0]]),new Set(out).size])
    }
    console.log(plan,eps,JSON.stringify(M));
 }
}
table('两道阻尼分界',['试片','轻重差','排法','峰','动能预估','36步下','36步上','72步下','72步上','数值分界'],cuts);
table('同阻尼三个落点',['试片','轻重差','区间数','最小区间左端','最小区间右端','另一区间左端','另一区间右端'],summary);
table('阻尼两侧松手',['试片','轻重差','阻尼','轻中重','中轻重','重轻中','重中轻','不同落点数'],spots);
const file=path.join(__dirname,'分界.json');
if(write)fs.writeFileSync(file,JSON.stringify(vis,null,1)+'\n');
else{
 const old=JSON.parse(fs.readFileSync(file,'utf8'));
 for(let [j,k] of vis.entries()){
   assert.equal(k.eps,old[j].eps);assert.equal(k.plan,old[j].plan);
   for(let i of [0,1,2,3])for(let n of [0,1])assert.ok(abs(old[j].cuts[i][n]-k.cuts[i][n])<2e-9);
 }
}
