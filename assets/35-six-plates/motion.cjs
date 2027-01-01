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
   assert.ok(r.rest&&T,[tag,title,rate,r.t,label].join(' '));
   if(expected!==null)assert.equal(label,labels[expected],[tag,title,rate,label]);
   if(!ref)ref={r,b,label};
   else{
     assert.equal(ref.label,label);
     assert.ok(abs(ref.r.firstTurn.x-T.x)<1e-6&&abs(ref.r.firstTurn.t-T.t)<.0004,[tag,title,rate,ref.r.firstTurn.t-T.t].join(' '));
   }
   assert.ok(r.maxerr<2e-7,[tag,title,rate,r.maxerr].join(" "));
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

function diff(a,b){assert.equal(a.length,b.length);return max(...a.map((v,i)=>abs(v-b[i])))}
function sums(P){
 const mass=P.s.area/P.mass;
 const cols=Array(P.m).fill(0),rows=Array(P.n).fill(0);
 for(let v of P.face){cols[v.i]+=mass*v.mass;rows[v.j]+=mass*v.mass}
 const loads=P.face.map(v=>mass*v.mass).sort((a,b)=>a-b);
 return {cols,rows,loads};
}
const result=[],proof=[],samples=[],list=[],blocks=[];
function controls(){
 const test=[];
 for(let z of [null,.77,.55]){
   const p=source4(6,.3,1.5,z);
   for(let rect of (z===null?[[1,3,1,3]]:[[1,5,1,5],[1,5,0,4]])){
      const a=balanced(p,rect);
      const gain=z===null?a.max0/4:z===.77?.02:.5,c=z===null?.1144:.141;
      const base=sums(p),w=material(p,2),initial=gauss(p);
      let inventory=null;
      for(let [i,delta] of [-gain,0,gain].entries()){
         const P=balanced(p,rect,delta),rule=2;
         const goal=z===.77?+(i===2):z===.55?i:i===2?2:0;
         const {list,b}=motion(P,rule,c,z===null?'等距':z,rect.join('-'),[delta],goal,z===null);
         test.push(...list);
         const totals=sums(P);
         assert.ok(max(diff(base.rows,totals.rows),diff(base.cols,totals.cols))<1e-11);
         if(z===null&&i!==1){
           if(i===0)inventory=totals.loads;
           else assert.ok(diff(inventory,totals.loads)<1e-11)
         }
         const m=b.mu.mass;
         assert.ok(max(abs(m[0]-w.mass[0]),abs(m[1]-w.mass[1]),abs(m[2]-w.mass[2]-delta*a.coefficient))<1e-10);
         const f=gauss(P);
         for(let j=0;j<=48;j++){
            const x=b.xmax*j/48,u=initial(b,x,w.factor),v=f(b,x,w.factor);
            assert.ok(max(diff(u.G,v.G),diff(u.vel,v.vel),abs(v.M/b.at(x).M-1))<1e-8);
         }
      }
   }
 }
 table('先试四块板',['移线量','矩形列列行行从零起','质量增减',...headers],test);
}
function run(plan){
 const p=layoutCase(plan),c=defaultsByPlan[plan];
 const base=sums(p),natural=material(p,2),ref=gauss(p);
 const n=p.face.length;
 const mass=natural.factor;
 let inventory=null,profile=new Map();
 for(let id=0;id<6;id++){
   const P=arrangement(plan,id);
   const totals=sums(P);
   inventory=inventory??totals.loads;
   const row=diff(base.rows,totals.rows),col=diff(base.cols,totals.cols),stock=diff(inventory,totals.loads);
   const v=P.face[P.idx[0]];
   let shape=0;
   for(let k of P.idx){
      const f=P.face[k];
      shape=max(shape,abs(f.w-v.w),abs(f.l-v.l),abs(f.h-v.h),abs(f.A.c-v.A.c));
      assert.ok(f.mass>0);
      blocks.push([plan,id,k,f.j+1,f.i+1,f.relative,mass*f.mass,f.w,f.l,f.h,f.A.c,f.add]);
   }
   const expected=[2,2,2,plan===1?0:1,plan===1?0:1,0][id];
   const study=motion(P,2,c,plan,id,[shortName(id)],expected,true);
   const {b,ref:r,guard}=study;
   result.push(...study.list);
   const test=gauss(P),m=b.mu.mass;
   const k0=natural.mass[2],u=slopes[id];
   const delta=abs(m[2]-k0-u*P.coefficient*.25);
   const pure=max(abs(m[0]-natural.mass[0]),abs(m[1]-natural.mass[1]),...b.mu.T.map((e,j)=>diff(e,natural.T[j])));
   let eM=0,eG=0,eV=0,eS=0,eU=0,eC=0,eZ=0;
   const g0=narrowed(p,0,2);
   for(let j=0;j<=240;j++){
     const x=b.xmax*j/240,g=b.at(x),a=ref(b,x,mass),w=test(b,x,mass);
     eM=max(eM,abs(w.M/g.M-1));
     eG=max(eG,len(sub(a.G,w.G)));eV=max(eV,len(sub(a.vel,w.vel)));
     eS=max(eS,abs(w.mass-p.s.area));eU=max(eU,abs(g.U-g0.at(x).U));
     eC=max(eC,abs(g.M-a.M-u*P.coefficient*.25*dot(g.vel[2],g.vel[3])));
     if(j%10===0)samples.push([plan,id,x*D,g.U,g.M,w.M,dot(g.vel[2],g.vel[3]),...a.G,...w.G,...w.vel]);
     const key=u+'/'+j;
     if(profile.has(key))eZ=max(eZ,abs(profile.get(key)-g.M));else profile.set(key,g.M);
   }
   proof.push([plan,id,p.s.area,row,col,stock,shape,eS,eG,eV,eU,eM,eC,eZ,delta,pure,guard]);
   assert.ok(max(row,col,stock,shape,eS,eG,eV,eU,eM,eZ,delta,pure)<1e-8&&eC<2e-7);
   list.push([plan,id,u,shortName(id),...m,guard,r.r.firstTurn.t,r.r.t,r.label]);
 }
 console.log('六块板',plan,'完成');
}
assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname,'弦偏差上界.json'),'utf8')),envelope);
controls();
for(let k=0;k<3;k++)run(k);
table('每块有多重',['试片','排法','板号','行','列','相对质量','板质量','边长毫米','另一边毫米','厚毫米','夹角余弦','增减量'],blocks);
table('六块板的松手',['试片','排法','第二行',...headers],result);
table('六块板的惯量',['试片','排法','折算系数','第二行','I','J','K交叉系数','区间分离投影余量毫米','首次折返时刻','停下时刻','落点'],list);
table('行列与重心',['试片','排法','总质量','行差','列差','清单差','全等差','总质量差','同姿态重心差毫米','同姿态重心导数差','势能差','惯量相对差','交叉项差','同组惯量差','系数预测差','纯项差','动作区间分离余量毫米'],proof);
table('同姿态看重心',['试片','排法','折角1度','势能','广义惯量','高斯点惯量','速度点积','原重心X','原重心Y','原重心Z','重心X','重心Y','重心Z','重心导数X','重心导数Y','重心导数Z'],samples);
console.log('最大误差',proof[0].slice(3,-1).map((_,i)=>max(...proof.map(r=>r[i+3]))));
console.log('最大能量差',max(...result.map(r=>r.at(-3))),'最小投影余量',min(...proof.map(r=>r.at(-1))));
