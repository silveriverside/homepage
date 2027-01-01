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
const data=[],aggregate=[],mismatches=[],special=[],rhythms=[];
const alpha=id=>'abcd'[id];
const N=8192;
function coefficients(b){
 const z=new Float64Array((N+1)*4);
 for(let i=0;i<=N;i++){
   const g=b.at(b.xmax*(2*i/N-1));
   for(let j=0;j<4;j++)z[4*i+j]=b.sheet.k[j]*(g.q[j]-b.sheet.r[j])*g.b[j];
 }
 return z;
}
function count(z,n,p){
 let k=0,old=0;
 const [a,b,c,d]=p;
 for(let i=0;i<=N*4;i+=4*N/n){
   const v=a*z[i]+b*z[i+1]+c*z[i+2]+d*z[i+3];
   if(v>0&&old<=0)k++;
   if(v!==0)old=v;
 }
 return k+(old<0?1:0);
}
function pointwise(s,g,velocities=false){
 const {m,n}=s.def,pts=points(s,g),quads=cells(s);
 const normals=quads.map(([a,b,c,d])=>norm(cross(sub(pts[b],pts[a]),sub(pts[d],pts[a]))));
 const angle=(a,b,d)=>Math.atan2(dot(d,cross(a,b)),dot(a,b));
 let maxAngle=0,maxEdge=0,maxFace=0,maxSeal=0,E=0,A=0;
 let totals=[0,0,0,0],ranges=[0,0,0,0];
 for(let j=0;j<n;j++)for(let i=0;i<m;i++){
    const idx=j*m+i,[a,b,c,d]=quads[idx].map(t=>pts[t]),r=sub(b,a),t=sub(d,a);
    const mu=norm(r),nu=norm(t);
    const l=len(r),h=len(t);
    maxEdge=max(maxEdge,abs(l-s.X.len[i]),abs(h-s.Y.len[j]));
    const sector=s.Y.w[j]?(s.X.w[i]?2:3):s.X.w[i]?1:0;
    const sign=s.X.w[i]===s.Y.w[j]?1:-1;
    maxFace=max(maxFace,abs(dot(mu,nu)-sign*cos(s.a[sector])));
    maxSeal=max(maxSeal,len(sub(add(a,c),add(b,d))));
    A+=len(cross(r,t));
    function test(vertical,q,z){
       const {k,t,rest,sign}=actual(s,i,j,vertical);
       totals[t]++;ranges[t]+=z;
       let theta=q;
       if(abs(abs(q)-PI)<1e-7&&q*sign*g.q[t]<0)theta=-q;
       maxAngle=max(maxAngle,abs(theta-sign*g.q[t]));
       E+=k*(theta-rest)**2/2;
    }
    if(i>0)test(true,angle(normals[idx],normals[idx-1],nu),h);
    if(j>0)test(false,angle(normals[idx-m],normals[idx],mu),l);
 }
 assert.deepEqual(totals,s.counts);
 assert.ok(ranges.every((v,i)=>abs(v-s.span[i])<1e-8));
 return [maxEdge,maxFace,maxSeal,maxAngle,abs(E-g.U),abs(A-s.area)];
}
function physical(s,b){
 const hi=Array(6).fill(0);let n=0;
 for(let i=0;i<=64;i++){
   const g=b.at((i/32-1)*b.xmax),metrics=pointwise(s,g);
   n++;metrics.forEach((x,k)=>hi[k]=max(hi[k],x));
   assert.ok(max(...metrics)<1e-8,[s.def.id,b.j,i,metrics].join(','));
 }
 return [hi,n];
}
const worst=Array(6).fill(0);let samples=0;
function audit(s){
 const z=solve(s,2048);
 for(const b of z.branches){
   const [v,l]=physical(s,b);samples+=l;v.forEach((d,j)=>worst[j]=max(worst[j],d));
 }
 return z;
}
for(let id=0;id<4;id++){
 const ref=solve(setup(id),2048),tables=ref.branches.map(coefficients);
 const bins=new Map();
 for(let m=2;m<=32;m++)for(let n=2;n<=32;n++)for(let u=0;u<2;u++)for(let v=0;v<2;v++){
   const s=sheet({id,m,n,u,v}),w=s.weights;
   const k=tables.map(b=>count(b,N,w));
   const number=sum(k),init=[alpha(id),m,n,u,v,...w];
   const numbers=[128,512,2048].map(d=>sum(tables.map(b=>count(b,d,w))));
   if(numbers.some(a=>a!==number))mismatches.push([...init,...numbers,number]);
   if(m===n&&m%2===0)assert.equal(number,id+2);
   let ratio='',predict='';
   if(!(m%2||n%2)){
     ratio=w[0]/w[1];
     if(id===3){
       predict=ratio>=1.0757436448581825?3:ratio<.9776264740825647||ratio>1.0032115915928414?4:5;
       assert.equal(number,predict);
     }
   }
   data.push([...init,...k,number,ratio,predict]);
   const key=[m%2,n%2,number].join(',');
   bins.set(key,(bins.get(key)||0)+1);
   if([6,5].includes(m)&&[6,5].includes(n)||id===3&&!(u||v)&&[[24,26],[26,28],[10,8],[12,10],[4,6],[6,4]].some(([a,b])=>m===a&&n===b)){
     const z=audit(s);assert.equal(z.stops.length,number);
     for(const a of z.stops){
       const f=ridge(s,a.g);
       special.push([...init,number,a.j+1,a.end?'止挡':'谷',a.x,a.q*D,a.U,a.g.M,...f.map(d=>d*D)]);
     }
   }
 }
 for(const [key,n]of bins)aggregate.push([alpha(id),...key.split(','),n]);
}
for(let id of [2,3])for(let law=0;law<3;law++)for(let i=0;i<=5;i++){
 for(const [m,n]of [[6,6],[9,8],[14,12]]){
 const s=sheet({id,m,n,rhythm:i,law,anchor:1}),z=audit(s);
 rhythms.push([alpha(id),m,n,i,law,s.area,...s.weights,...s.mass,z.stops.length,
     z.stops.map(s=>(s.j+1)+'/'+(s.q*D).toFixed(5)).join(' ')]);
 }}
for(const x of [0,.7,.85])audit(controlSheet(x));
console.log({samples,worst});
const basic=['图组','列数','行数','横起始奇偶','纵起始奇偶','第一类段数','第二类段数','第三类段数','第四类段数'];
table('裁边枚举',[...basic,'支路I','支路II','停点合计','两边均偶时的横纵比','d两边均偶的临界预测'],data);
table('停点统计',['图组','列奇偶','行奇偶','停点数','计入起始奇偶的条件数'],aggregate);
table('加密差异',[...basic,'128段','512段','2048段','8192段'],mismatches);
table('方向与边界',[...basic,'本片总停点','支路','类型','几何角弧度','折角1度','势能','广义质量','横折线均方根度','纵折线均方根度'],special);
table('改变间距',['图组','列数','行数','排布','弹性规则','面积','第一类倍数','第二类倍数','第三类倍数','第四类倍数','I','J','K','停点数','支路和折角1度'],rhythms);
