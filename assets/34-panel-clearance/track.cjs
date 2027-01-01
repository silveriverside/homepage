'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,nearest,backing,special,findFirst,specialLimit,coordinates,witness}=require('./panels.js');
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
const rows=[];
function inspect(name,P,B,T,p){
 const H=p.b>=P.face.length?backing(P):P;
 const w=witness(P,B,T,p);
 const digits=[...w.l,...w.r];
 assert.ok(max(...digits.map(abs))<1+1e-8);
 const classify=q=>['面内','面','棱','顶点'][q.filter(v=>abs(abs(v)-1)<=1e-7).length];
 let control=0,coarse1=null,coarse2=null,peak=0,switching=0,maxerr=0,actual,prev=null,second=null;
 for(let i=0;i<=300;i++){
   const z=scene(H,B.at(T*i/300)),a=z.solids[p.a],b=z.solids[p.b];
   const q=w.at(a,b),near=nearest(a,b);
   const v=comb(q.a,.5,q.b,.5);
   const d=len(sub(q.a,q.b));
   maxerr=max(maxerr,near.d-d);actual=near.d;
   if(second){
     const jump=(u,v,w)=>len(add(sub(v,u),sub(v,w)));
     peak=max(peak,jump(second.v,prev.v,v));
     switching=max(switching,jump(second.n,prev.n,near.mid));
   }
   if(i===300)assert.ok(abs(d-near.d)<1e-8);
   if(i%2===0){
    if(coarse2)control=max(control,len(add(sub(coarse1,coarse2),sub(coarse1,v))));
    coarse2=coarse1;coarse1=v;
   }
   second=prev;prev={v,n:near.mid};
 }
 assert.ok(maxerr<1e-8&&peak<.025&&peak*3.92<control,[name,peak,control,maxerr].join(' '));
 rows.push([name,p.a,p.b%36,p.b>=36?'薄片':'板',classify(w.l),classify(w.r),...digits,actual,maxerr,control,peak,switching]);
}
const P=panels(4,.4,1.2),B=branch(P.s,-1),t=local(P,B);
for(let p of t.ties)inspect('同一角度',P,B,t.x,p);
for(let i=0;i<4;i++){
 const {P,B,boards,skin}=specialLimit(i);
 for(let o of [boards,skin])for(let p of o.ties)inspect('不对称 '+i,P,B,o.x,p);
}
console.log('跟踪固定点最大二阶差',max(...rows.map(r=>r.at(-2))),'直接跟踪最近点',max(...rows.map(r=>r.at(-1))));
table('追踪接触点',['组','板号A','板或面号B','第二个对象','A处','B处','A宽','A长','A厚','B宽','B长','B厚','末帧最短距离','最短距离高于固定点距的最大误差','150步固定点中点最大二阶差毫米','300步固定点中点最大二阶差毫米','最近点中点最大二阶差毫米'],rows);
