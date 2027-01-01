'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect}=require('./panels.js');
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
function series(cb){
 let id=0;
 for(let k=0;k<5;k++)for(let h of [.2,.4,.8,1.6,2.5])for(let r of [.25,.5,1,1.5,2,4,8])for(let side of [0,1,-1]){
   let P=panels(k,h,r*h,side);
   for(let route=0;route<2;route++)for(let direction of [1,-1]){
      cb({id:id++,P,h,k,r,side,route,direction});
   }
 }
}
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname,'弦偏差上界.json'),'utf8')),envelope);
const cases=[],excluded=[],issues=[],segments=[],cornersHit=[],step=[];
let steps=0,deep=0,n=0,guard=1e6,worst=0,minAfter=1e5,dists=0;
const key=p=>p.a+'-'+p.b;
const ids=l=>l.map(key).sort().join(' ');
series(({id,P,k,h,r,side,route,direction:d})=>{
   const init=[id,names[k],h,r,h*r,side,route+1,d];
   if(P.bad){
      excluded.push([...init,P.limit,P.bad,P.least]);return
   }
   const b=branch(P.s,route*2-1),t=local(P,b,d);
   assert.ok(t.span.length);
   const C=clearance(P,b,d,t.x);
   assert.ok(C.ok,'未排除 '+id+' '+JSON.stringify(C.trouble));
   steps+=C.steps;deep=max(deep,C.depth);guard=min(guard,C.guard);
   n++;dists+=P.links.length-P.seams.length;
   const g=b.at(t.x*d),s=scene(P,g),sets=closePairs(s,1e-7,true);
   assert.equal(ids(sets.near),ids(t.span),'接触段 '+id);
   let err=0;
   const before=scene(P,b.at(d*(t.x-1e-5))),after=scene(P,b.at(d*(t.x+1e-5)));
   const safe=closePairs(before,0,true);
   assert.ok(safe.minsep>1e-8&&safe.near.length===0);
   for(let q of t.span){
     const at=atEdge(s,q);
     const delta=len(sub(at.a,at.b));
     const crossing=sat(after,q).sep;
     err=max(err,delta,abs(sat(s,q).sep),abs(edgeValue(P,q,g)));
     assert.ok(crossing<0);minAfter=min(minAfter,-crossing);
   }
   assert.ok(err<1e-10);worst=max(worst,err);
   const along=t.span.map(v=>v.overlap);
   cases.push([...init,P.least,g.q[0]*D,t.x*d,t.ties[0].t+1,t.ties[0].cap*D,t.ties.length,t.span.length,min(...along),max(...along),C.steps,C.depth,C.guard,safe.minsep,err,ids(t.span)]);
   if(t.ties.length!==t.span.length){
     issues.push([...init,t.ties.length,t.span.length,ids(t.ties.filter(q=>q.overlap<0))]);
   }
});
console.log({n,steps,deep,guard,dists,worst,minAfter});
assert.equal(cases.length,1620);assert.equal(excluded.length,480);assert.equal(issues.length,48);
const head=['编号','纸样','板厚毫米','退距与厚度比','单边退距毫米','厚度偏置','支路','方向'];
table('先碰到哪里',[...head,'最小板边毫米','首触折角1度','几何角弧度','局部折角类型','局部角度绝对值','到达极限的缝数','实际接触段数','最短接触段毫米','最长接触段毫米','区间投影次数','最深加密','非相邻投影余量毫米','前一小步最小分离投影毫米','接触误差毫米','接触板对从零起'],cases);
table('铺不下的板',[...head,'允许退距上限毫米','失效板数','最小残宽毫米'],excluded);
table('沿缝错开',[...head,'到达极限的缝数','相遇段数','错开板对从零起'],issues);
for(let k of [0,1,2,3,4])for(let h of [.2,.4,.5,.6,.8]){
 const R=panels(k,h,1);
 const rows=solve(R.s,2048),gmax=R.limit;
 for(let b of rows.branches)for(let q of b.turns.filter(v=>v.low||v.kind==='peak')){
    const m=max(...q.g.q.map(abs)),need=q.end?Infinity:h*.5*Math.tan(.5*m);
    const type=q.g.q.map(abs).indexOf(m);
    const hmax=q.end?0:2*gmax/Math.tan(.5*m);
    step.push([names[k],h,b.j+1,q.kind,q.q*D,type+1,m*D,Number.isFinite(need)?need:'无限',gmax,hmax,need<gmax?1:0]);
 }
}
table('谷与峰的厚度条件',['纸样','板厚毫米','支路','事件','折角1度','最深折角类型','该折角绝对值度','局部角度所需单边退距毫米','可铺板退距上限毫米','对应厚度上界毫米','单边退距有无可选区间'],step);
for(let l of [0,.7,.85]){
 const P=panels(2+[0,.7,.85].indexOf(l),.4,1.2),b=branch(P.s,-1),t=local(P,b),s=scene(P,b.at(t.x));
 for(let pair of t.ties){
   let e=atEdge(s,pair);
   segments.push([l,pair.a,pair.b,pair.start,pair.end,pair.overlap,sat(s,pair).sep,+(pair.overlap>=0),...(pair.overlap>=0?[...e.from,...e.to]:['','','','','',''])]);
 }
}
table('同角度的十五条缝',['调节量','板A','板B','下界毫米','上界毫米','有向重叠毫米','最大分离投影毫米','是否接触','首点X','首点Y','首点Z','末点X','末点Y','末点Z'],segments);
