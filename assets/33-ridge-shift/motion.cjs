'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,sheet,solve,setup,branch,ridge,controlSheet,held,release,interpolateTrack,atSpring,points,cells,actual,add,sub,mul,len,dot,cross,norm,sum}=require('./fold.js');
const {max,min,round,floor,abs,PI,sin,cos,sqrt}=Math;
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

const squares=[],timing=[],visits=[],between=[],families=[],checks=[];
const triples=[0,.7,.85].map(controlSheet),base=triples[0];
let dE=0,dMass=0,anchorDist=0,cornerDist=0,move=0,dPt=0,dPlan=0;
function integral(s,b,x){
 const eps=1e-5;
 const g=b.at(x),c=cells(s);
 const p=points(s,g),left=points(s,b.at(x-eps)),right=points(s,b.at(x+eps));
 const speeds=right.map((v,i)=>mul(sub(v,left[i]),.5/eps));
 let m=0;
 for(const [i,j,,l] of c){
   const area=len(cross(sub(p[j],p[i]),sub(p[l],p[i])));
   for(const r of [-1,1])for(const q of [-1,1]){
      const u=.5+r/sqrt(12),v=.5+q/sqrt(12);
      const vel=add(speeds[i],add(mul(sub(speeds[j],speeds[i]),u),mul(sub(speeds[l],speeds[i]),v)));
      m+=area*dot(vel,vel)/4;
   }
 }
 return m;
}
const ref=solve(base);
for(let [k,s] of triples.entries()){
 assert.equal(s.X.fixed,4);assert.equal(s.Y.fixed,4);
 assert.ok(s.weights.every(a=>abs(a-15)<1e-11));
 assert.ok(abs(s.area-base.area)<1e-11);
 const z=solve(s);
 for(let j=0;j<2;j++)for(let i=-120;i<=120;i++){
   const b=z.branches[j],x=b.xmax*i/120,g=b.at(x),h=ref.branches[j].at(x);
   dE=max(dE,abs(g.U-h.U),abs(g.dU-h.dU));
   if(abs(i)<120)dMass=max(dMass,abs(integral(s,b,x)/g.M-1));
   const p=points(s,g),r=points(base,h);
   for(let a of [32,33,39,40])anchorDist=max(anchorDist,len(sub(p[a],r[a])));
   for(let a of [0,6,42,48])cornerDist=max(cornerDist,len(sub(p[a],r[a])));
   for(let a=0;a<49;a++){
     const y=floor(a/7);
     const goal=[1,2].includes(y)?mul(g.rays[1],[0,.7,.85][k]):[0,0,0];
     dPt=max(dPt,len(sub(sub(p[a],r[a]),goal)));
   }
   if(!j&&i>=0&&i%4===0)checks.push([[0,.7,.85][k],i/120,g.q[0]*D,g.M,g.U,g.dU]);
 }
}
console.log({dE,dMass,anchorDist,cornerDist,dPt});
assert.ok(max(dE,dMass,anchorDist,cornerDist,dPt)<1e-8);
table('相同势能',['调节量','相对几何角','折角1度','广义质量','势能','势能导数'],checks);
function guide(s,x,c,n,full=false){
 const b=solve(s,256).branches[0];
 const R=release(b,0,c,{dt:1/n,maxT:500,capture:!full,history:full});
 assert.ok(R.locked>=0&&(!full||R.rest),[x,c,n,R.t,R.locked,R.x].join(' '));
 return R;
}
let top=0;
for(let rhythm=0;rhythm<=4;rhythm++){
 const s=sheet({id:3,anchor:1,rhythm,law:1});
 const r=guide(s,rhythm,.12,96,true);
 assert.ok(s.weights.every(n=>abs(n-15)<1e-9));
 families.push([rhythm,...s.X.len,...s.Y.len,s.area,...s.mass,r.locked+1,r.x*D,r.t,r.maxerr]);
}
table('原先的夹法',['排布',...[1,2,3,4,5,6].map(i=>'宽'+i),...[1,2,3,4,5,6].map(i=>'高'+i),'面积','I','J','K','稳定谷号','终点折角1度','时间','能量最大误差'],families);
const five=[-.8,-.4,0,.4,.8];
for(const a of five)for(const b of five)for(const c of five)for(const d of five){
 const s=held([a,b,c,d]),r=guide(s,[a,b,c,d],.12,32);
 assert.notEqual(r.locked,1);
 top+=r.locked===2;
 squares.push([a,b,c,d,...s.mass,r.locked+1,r.lockTime,r.maxerr]);
}
assert.equal(top,177);
table('同一夹持625',['a','b','c','d','I','J','K','锁定谷号','锁定时刻','能量最大误差'],squares);
function approxAxes(N=900,c=.12){
 const a=setup(3),B=branch(a,-1),end=1.985221913778,dx=end/N,table=[];
 let prev=B.at(0).U;
 for(let i=0;i<N;i++){
    const g=B.at(dx*(i+.5)),u=g.vel[2],v=g.vel[3],U=B.at(dx*(i+1)).U;
    table.push([dot(u,u),dot(v,v),dot(u,v),15*(prev-U)]);
    prev=U;
 }
 return s=>{
   let r=0,minK=100,h=0;
   const [I,J,K]=s.mass;
   for(let i=0;i<N;i++){
     const [a,b,z,w]=table[i],m=I*a+J*b+K*z,loss=.5*c*dx*sqrt(m);
     const y=sqrt(max(0,loss*loss+2*r+w))-loss;
     r=y*y-r;
     if(r<=0)return [i*dx<1.178?0:1,i*dx,r,minK];
     if(i*dx>1.03&&i*dx<1.45)minK=min(minK,r);
   }
   return [2,end,r,minK]
 }
}
const screen=approxAxes(786,.12),brute=[];
for(let a=-9;a<=9;a++){
 const row=[0,0,0];
 for(let b=-9;b<=9;b++)for(let c=-9;c<=9;c++)for(let d=-9;d<=9;d++){
    const [k]=screen(held([a/10,b/10,c/10,d/10]));row[k]++;
 }
 brute.push([a/10,...row]);
}
table('近似初筛',['第一项','预计前谷','预计中谷','预计止挡'],brute);
console.log('初筛',[1,2,3].map(i=>sum(brute.map(a=>a[i]))));
for(let [k,s]of triples.entries()){
 const e=[0,.70,.85][k],b=solve(s).branches[0],rates=[24,48,96,192],runs=rates.map(n=>guide(s,e,.141,n,true));
 for(let [h,R]of runs.entries()){
    assert.equal(R.locked,2-k);
    const other=runs[h+1];let ad=0,kd=0,velocity=0;
    for(let i=0;i<R.rows.length;i+=6){
      if(!other)break;
      const v=R.rows[i],w=interpolateTrack(other,v.t);
      ad=max(ad,abs(v.x-w.x)*D);if(!R.hits.some(t=>abs(t.t-v.t)<1e-6))kd=max(kd,abs(v.K-w.K));
    }
    if(other){
      assert.equal(R.hits.length,other.hits.length);
      for(const [j,p]of R.hits.entries())kd=max(kd,abs(p.shock-other.hits[j].shock));
    }
    timing.push([e,rates[h],R.locked+1,R.t,R.firstTurn?.t??'',R.firstTurn?.x*D||'',R.lockTime,R.x*D,R.heat,R.lost,R.maxerr,other?ad:'',other?kd:'']);
    if(!h)console.log('步长检查',e,ad,kd,R.maxerr);
    assert.ok(R.maxerr<1e-7&&ad<.001&&kd<1e-6);
    if(h===3)for(let i=0;i<=Math.floor(R.t*2)+1;i++){
      const w=interpolateTrack(R,min(R.t,i/2));
      visits.push([e,w.t,w.x*D,b.at(w.x).M,b.at(w.x).U,w.K,w.heat,w.lost]);
    }
 }
}
table('动态对时',['调节量','每时间步数','最终谷号','模型时间','首个折返或撞击时刻','首个折返或撞击位置度','锁定时刻','最终位置度','阻尼耗散','止挡损失','能量最大误差','步长减半的角差度','步长减半的动能差'],timing);
table('三张纸松手',['调节量','模型时间','折角1度','广义质量','势能','动能','阻尼耗散','碰撞损失'],visits);
for(let r of [24,48,96,192]){
 for(let target of [1,0]){
   let lo=.4,hi=.9;
   for(let j=0;j<26;j++){
      const mid=(lo+hi)/2,v=guide(controlSheet(mid),mid,.141,r);
      if(v.locked>target)lo=mid;else hi=mid;
   }
   const a=guide(controlSheet(lo),lo,.141,r),b=guide(controlSheet(hi),hi,.141,r);
   assert.equal(a.locked,target+1);assert.equal(b.locked,target);
   between.push([r,target===1?'止挡到中谷':'中谷到前谷',lo,hi,a.locked+1,b.locked+1]);
 }
}
table('行高的临界值',['每时间步数','边界','调节量下界近似','调节量上界近似','左侧谷号','右侧谷号'],between);
const moves=[];
let prev=2;
for(let k=0;k<=180;k++){
 const h=k/200,s=controlSheet(h);
 const r=guide(s,h,.141,48),q=guide(s,h,.141,96);
 assert.equal(r.locked,q.locked);assert.ok(r.locked<=prev);
 prev=r.locked;
 moves.push([h,1+h,1-h,...s.mass,q.locked+1,q.lockTime,q.maxerr]);
}
table('移动两条折痕',['调节量','第一行高','第三行高','I','J','K','锁定谷号','锁定时刻','能量最大误差'],moves);
