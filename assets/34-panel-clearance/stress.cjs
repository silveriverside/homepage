'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,nearest,backing,special,findFirst,specialLimit}=require('./panels.js');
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
let total=0,steps=0,guard=1e9,deep=0;
const films=[],small=[],test=[];
function check(P,k,route,d){
   const b=branch(P.s,route*2-1),t=local(P,b,d);
   assert.ok(t.span.length);
   const H=backing(P);
   const c=clearance(H,b,d,t.x);
   assert.ok(c.ok,[k,P.h,P.gap,P.side,route,d,JSON.stringify(c.trouble)].join(' '));
   guard=min(c.guard,guard);deep=max(c.depth,deep);total+=H.links.length;steps+=c.steps;
   return [c.steps,c.depth,c.guard];
}
series(({id,P,k,h,r,side,route,direction:d})=>{
 if(P.bad)return;
 const result=check(P,k,route,d);
 films.push([id,...result]);
});
console.log({total,steps,guard,deep});
table('连接片检查',['编号','板对其他连接面的区间步数','最深细分','投影余量毫米'],films);
for(let k=0;k<5;k++)for(let side of [0,-1,1,-.6,.6]){
 const h=.45,limit=panels(k,h,0).limit;
 const P=panels(k,h,limit*(1-1e-6),side);
 assert.equal(P.bad,0);assert.ok(panels(k,h,limit,side).bad>0);
 for(let route of [0,1])for(let d of [1,-1]){
   const B=branch(P.s,route*2-1),t=local(P,B,d);
   let c=clearance(P,B,d,t.x);
   assert.ok(c.ok);assert.ok(t.span.length>0);
   let hits=closePairs(scene(P,B.at(d*t.x)),1e-8).near;
   assert.equal(hits.length,t.span.length);
   small.push([k,side,route+1,d,P.gap,P.least,t.ties.length,t.span.length,c.guard,...check(P,k,route,d)]);
 }
}
table('几乎退完的格子',['纸样号','偏置','支路','折向','单边退距毫米','最小板边毫米','同角缝数','实接触数','板间投影余量毫米','连接片步数','最深细分','连接片投影余量毫米'],small);
console.log({total,steps,guard,deep,least:min(...small.map(r=>r[5]))});
const choices=[0,1,2,3].map(i=>[i,null]);
for(let g=5;g<=30;g++)choices.push([0,g/100]);
for(let h=25;h<=70;h++)choices.push([2,h/10]);
for(let [i,value] of choices){
 const {P,B,H,boards,skin,first}=specialLimit(i,value??undefined);
 for(const event of [boards,skin]){
   const cover=event===skin,c=event.C;
   if(c.ok)continue;
   const z=event.x,p0=c.trouble.p0,p1=c.trouble.p1;
   const T=cover?H:P;
   const tight=clearance(T,B,1,z-1e-7,{depth:28,safety:1e-10,links:T.links});
   assert.ok(tight.ok,'首触前的区间仍不确定');
   const s=scene(T,B.at(z)),before=scene(T,B.at(p0-2e-6)),after=scene(T,B.at(p1+2.1e-6));
   assert.ok(z>=p0-2e-10&&z<=p1+2e-6);
   const links=closePairs(s,1e-8).near;
   assert.equal(links.length,event.ties.length);
   let a=0,d=0,margin=1e5;
   for(let p of T.links)if(!event.ties.some(e=>e.a===p.a&&e.b===p.b)){
       margin=min(margin,sat(s,p).sep);
   }
   for(let e of event.ties){
     const contact=nearest(s.solids[e.a],s.solids[e.b]);
     a=max(a,contact.d);
     assert.ok(sat(before,e).sep>1e-8&&sat(after,e).sep<1e-8);
     d=max(d,abs(sat(s,e).sep));
   }
   assert.ok(margin>1e-8&&a<1e-8&&d<1e-8);
   const key=event.ties.map(e=>e.a+'-'+(e.b-(cover?36:0))).sort().join(' ');
   test.push([i,value??'',cover?'板与连接片':'板与板',+(event===first),event.ties[0].kind,key,z*D,(z-1e-7)*D,(p1+2e-6)*D,tight.steps,tight.guard,a,d,margin]);
 }
}
table('不对称退边',['样本','变化参数','检查对象','最先','类型','板对或板与连接面从零起','折角1度','待查小窗左端度','待查小窗右端度','区间步','窗前投影余量毫米','接触点误差毫米','分离轴误差毫米','其他板对最小分离投影毫米'],test);
console.log("接触复查",test.length,"最早不确定窗口合并后的投影余量下限",min(...test.map(a=>a[10])))
