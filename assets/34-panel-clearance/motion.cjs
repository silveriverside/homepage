'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,nearest,backing,special,findFirst,specialLimit,scenario}=require('./panels.js');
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
// 以每个实体内的 2×2×2 个高斯点直接计算动能。坐标按长度单位归一化。
function gauss(P){
 const e=1/sqrt(3),ab=[-e,e],g=[];
 for(let i of ab)for(let j of ab)for(let k of ab)g.push([i,j,k]);
 return (b,x,fac)=>{
    const h=.0001;
    const at=t=>scene(P,b.raw(t)).solids;
    const [s,l,r,u,v]=[x,x-h,x+h,x-2*h,x+2*h].map(at);
    let mass=0,M=0,G=[0,0,0],vel=G;
    for(let i=0;i<s.length;i++){
       const dm=P.face[i].mass*fac/8;
       for(let p of g){
         const X=o=>boxAt(o[i],...p);
         const d=comb(sub(X(r),X(l)),8,sub(X(u),X(v)),1);
         const V=mul(d,1/(12*h*U0));
         mass+=dm;G=add(G,mul(X(s),dm));vel=add(vel,mul(V,dm));
         M+=dm*dot(V,V);
       }
    }
    return {mass,M,G:mul(G,1/mass),vel:mul(vel,1/mass)};
 }
}
const labels=['前谷','中谷','止挡'];
function motion(P,rule,c,tag,title,other,expected,slow=false){
 const list=[],Track=[];
 let ref=null;
 const hz=slow?[24,48,96,192]:[48,96];
 for(let rate of hz){
   const {b,r,label}=drop(P,c,rule,true,{dt:1/rate,maxT:900,tol:1e-8,history:false});
   const T=r.firstTurn;
   assert.ok(r.rest&&T,[tag,title,rate,r.t,label]);
   if(expected!==null)assert.equal(label,labels[expected],[tag,title,rate,label]);
   if(!ref)ref={r,b,label};
   else{
     assert.equal(ref.label,label);
     assert.ok(abs(ref.r.firstTurn.x-T.x)<1e-6&&abs(ref.r.firstTurn.t-T.t)<.0004,[tag,title,rate,ref.r.firstTurn.t-T.t]);
   }
   assert.ok(r.maxerr<2e-7,[tag,title,rate,r.maxerr]);
   list.push([tag,title,...other,c,rule,rate,P.h,P.gap,b.xmax*D,b.at(b.xmax).dU,T.t,T.x*D,r.hits.length,r.lost,r.heat,r.E0,b.at(r.x).U,r.maxerr,label,r.x*D]);
 }
 const {b}=ref;
 const h=clearance(P,b.base,1,b.xmax),m=clearance(backing(P),b.base,1,b.xmax);
 assert.ok(h.ok&&m.ok);
 const hit=closePairs(scene(P,b.at(b.xmax)),1e-8).near;
 assert.equal(hit.length,b.L.span.length);
 return {list,b,ref,guard:min(h.guard,m.guard)};
}
const headers=['阻尼','惯量规则','步频','板厚毫米','单边退距毫米','止挡度','止挡势能导数','首个折返时刻','首个折返度','碰撞次数','碰撞损失','阻尼损失','初能','末势能','全程最大收支误差','落点','末角度'];
const end=[0,2,1,2,1,2,0];
const table1=[],table2=[],gates=[];
for(let i=0;i<end.length;i++){
 const {p,z,rule,name,c}=scenario(i);
 const {list,b,ref,guard}=motion(p,rule,c,i,name,[z],end[i],true);
 table1.push(...list);
 const Q=rule===0?panels(0,1e-10,0,0,{base:p.s}):p;
 const test=gauss(Q),G0=b.mu.factor;
 let mass=0,M=0;
 for(let k=0;k<=240;k++){
   const x=k/240*b.xmax,o=test(b,x,G0);
   M=max(M,abs(o.M/b.at(x).M-1));mass=o.mass;
 }
 assert.ok(M<2e-9&&abs(mass-(rule===1?p.mass:p.s.area))<1e-9);
 table2.push([i,rule,mass,p.s.area,p.mass,mass/p.s.area,M,b.L.ties.length,b.L.span.length,guard]);
}
for(let x of [0,2,4]){
 const {p}=scenario(x);
 const b=branch(p.s,-1);
 for(let v of narrowed(p,0,1,false).turns.filter(v=>!v.end&&v.x>0)){
   let t=max(...v.g.q.map(abs)),g=p.h*.5*Math.tan(.5*t);
   for(let e of [-.001,.001]){
     if(g+e>=p.limit)continue;
     let q=panels(0,p.h,g+e,0,{base:p.s});
     let t=local(q,b);
     assert.ok(e*(t.x-v.x)>0);
     gates.push([x,v.kind,v.x*D,g,e,t.x*D,b.at(t.x).dU,p.limit]);
   }
 }
}
table('相遇后去哪',['编号','条件','调节量',...headers],table1);
table('高斯点复核',['编号','惯量规则','积分总质量','去料前面积','去料后面积','相对质量','241个姿态惯量最大相对差','同角段','接触数','无其他接触的投影余量毫米'],table2);
table('停在峰的两边',['对照编号','极值','极值角度','临界单边退距毫米','变化毫米','止挡度','止挡势能导数','可铺板上限毫米'],gates);
console.log('惯量校验',max(...table2.map(r=>r[6])),'能量误差',max(...table1.map(r=>r.at(-3))));
