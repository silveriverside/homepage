'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,sheet,solve,setup,branch,ridge,controlSheet,points,cells,actual,add,sub,mul,len,dot,cross,norm,sum}=require('./fold.js');
const {max,min,round,abs,PI,sin,cos,sqrt}=Math;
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
// 平行四边形的内部交线和重叠面积判据。边界相接不算。
const tol=2e-9;
function geometry(vertices,q){
 const p=q.map(j=>vertices[j]),edges=p.map((v,i)=>sub(p[(i+1)%4],v));
 const n=norm(cross(edges[0],edges[1]));
 const lo=[0,1,2].map(i=>min(...p.map(a=>a[i]))),hi=[0,1,2].map(i=>max(...p.map(a=>a[i])));
 return {p,n,d:dot(n,p[0]),edges,lo,hi};
}
function slice(a,b,w){
 const h=a.p.map(q=>dot(b.n,q)-b.d);
 if(!(min(...h)<-tol&&max(...h)>tol))return null;
 let lo=Infinity,hi=-Infinity;
 for(let i=0;i<4;i++){
   const j=(i+1)%4;
   if(h[i]*h[j]>0)continue;
   const den=h[i]-h[j];if(abs(den)<1e-14)continue;
   const v=dot(w,a.p[i])+dot(w,a.edges[i])*h[i]/den;
   lo=min(lo,v);hi=max(hi,v);
 }
 return [lo,hi];
}
function overlap(a,b){
 for(let i=0;i<3;i++)if(a.hi[i]<b.lo[i]-tol||b.hi[i]<a.lo[i]-tol)return 0;
 const c=cross(a.n,b.n),d=len(c);
 if(d>1e-9){
   const w=mul(c,1/d),left=slice(a,b,w);
   if(!left)return 0;
   const right=slice(b,a,w);
   return right&&min(left[1],right[1])-max(left[0],right[0])>tol?1:0;
 }
 if(abs(dot(a.n,b.p[0])-a.d)>tol)return 0;
 for(const e of [a.edges[0],a.edges[1],b.edges[0],b.edges[1]]){
    const v=norm(cross(a.n,e)),u=a.p.map(p=>dot(v,p)),t=b.p.map(p=>dot(v,p));
    if(min(max(...u),max(...t))-max(min(...u),min(...t))<tol)return 0;
 }
 return 2;
}
function check(m,p){
 let bad=0,flat=0,pairs=0,noShared=0,far=0;
 const faces=m.map(q=>geometry(p,q));
 for(let i=0;i<faces.length;i++)for(let j=0;j<i;j++){
   const h=overlap(faces[i],faces[j]);
   const shared=m[i].some(a=>m[j].includes(a));
   pairs++;if(!shared)noShared++;
   if(h===1)bad++;
   if(h===2)flat++;
   if(h&&!shared)far++;
 }
 return [pairs,noShared,bad,flat,far];
}
function reversal(){
 const s=sheet({id:3,m:6,n:6});
 const b=solve(s).branches[0],m=cells(s);
 const pos=points(s,b.at(.68));
 // 故意把第三步换成第二步反向。第三列面与第二列面完全重合。
 for(let j=0;j<=6;j++){
    const v=j*7,q=sub(pos[v+1],pos[v+3]);
    for(let i=3;i<=6;i++)pos[v+i]=add(pos[v+i],q);
 }
 const q=check(m,pos);
 assert.ok(q[3]>=6);console.log('反向坏例',q);
 const a=geometry([[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]],[0,1,2,3]);
 const b2=geometry([[0,-2,-1],[0,2,-1],[0,2,1],[0,-2,1]],[0,1,2,3]);
 assert.equal(overlap(a,b2),1);
}
reversal();
const results=[];
const configs=[
 sheet({id:2}),sheet({id:3}),sheet({id:3,m:5,n:6,u:1}),sheet({id:3,m:6,n:5,v:1}),
 sheet({id:0,m:3,n:4,u:1}),sheet({id:1,m:9,n:12,u:1,v:1,rhythm:3}),
 sheet({id:2,m:12,n:12,rhythm:4}),sheet({id:3,m:14,n:9,rhythm:2}),
 controlSheet(0),controlSheet(.70),controlSheet(.85)
];
let checked=0,all=0,total=0,far=0;
for(const [k,s]of configs.entries()){
 const m=cells(s),z=solve(s),{id,u,v,rhythm}=s.def;
 for(const b of z.branches){
   const dir=(x)=>{
     const g=b.at(x),e=g.rays,n=b.j?cross(e[1],e[3]):cross(e[0],e[2]);
     const a=dot(n,e[b.j?0:1]),w=-dot(n,e[b.j?2:3]);
     return [a,w];
   };
   const pointsToCheck=Array.from({length:129},(_,j)=>j/64-1);
   for(let h of [-1,1])for(let j of [1e-4,1e-6,1e-8])pointsToCheck.push(h*(1-j));
   for(let t of pointsToCheck){
     const x=t*b.xmax,g=b.at(x),p=points(s,g),[a,w]=dir(x);
     const q=check(m,p);
     checked++;all+=q[0];total+=q[1];far+=q[4];
     if(abs(t)<1){
        if(t!==0)assert.ok(a*w>0,[k,b.j,t,a,w].join(' '));
        assert.equal(q[2]+q[3],0,[k,b.j,t,...q].join(' '));
     }else{
        assert.ok(q[2]===0&&q[3]>0,[k,b.j,t,...q].join(' '));
     }
     if(abs(t)===1||abs(t)===.5||t===0||abs(t)===1-1e-8)
      results.push([k,'abcd'[id],s.def.m,s.def.n,b.j+1,t,g.q[0]*D,a,w,...q]);
   }
 }
}
console.log({checked,all,total,far});
table('自交检查',['试片','参数组','列数','行数','支路','相对几何角','折角1度','第一步投影','第二步投影','面片对数','无共享顶点对数','内部相穿','共面重叠','无共享顶点相交或重合'],results);
