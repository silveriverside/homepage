'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const args=process.argv.slice(2),write=args.includes('--write'),full=write||args.includes('--full');
const source=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const src=source.split('// 纸叠平衡开始')[1].split('// 纸叠平衡结束')[0];
const {stack,rad,w,paths}=Function(src+'\nreturn {stack,rad,w,paths}')();
const {max,min,abs,sqrt,hypot,PI}=Math;
const counts={states:0,interfaces:0,analytical:0,mirrors:0};
const stats={};
function test(name,x,tol=5e-8){
 stats[name]=max(stats[name]||0,abs(x));
 if(!Number.isFinite(x)||abs(x)>tol)throw Error(name+' 超出误差 '+x);
}
function record(file,rows){
 const content=rows.map(row=>row.map(x=>typeof x==='number'?+x.toPrecision(11):x).join(',')).join('\n')+'\n';
 const name=path.join(__dirname,file+'.csv');
 if(write)fs.writeFileSync(name,content);
 else if(full){
   const ref=fs.readFileSync(name,'utf8').trim().split(/\r?\n/);
   assert.equal(ref.length,rows.length);
   for(const [i,r]of rows.entries()){
     const a=ref[i].split(',');assert.equal(a.length,r.length);
     for(const [j,x]of r.entries()){
       if(typeof x==='number')test(file+'比对',x-Number(a[j]),max(1,abs(x))*3e-8);
       else assert.equal(x,a[j]);
     }
   }
 }
 console.log(file,rows.length-1);
}
// 由每页原纸长度与实际弧长独立重建各页平衡，避免使用对偶问题中的消元矩阵。
function audit(B,A){
 const {n,b,m,dg,q,lock,angle,gamma,h}=B;
 let prev=null,peak=0,mismatch=0,spare=0,degenerate=0,steps=0,maxStrain=0,maxIt=0;
 const ext=new Float64Array(n*m);
 test('压区总和',B.weights.reduce((s,v)=>s+v,0)-1);
 for(const [f,a]of A.frames.entries()){
   const t=f/A.div;counts.states++;
   let U=0,R=0,total=0,theta=0,W=0,D=0,loss=0,p=1;
   maxIt=max(maxIt,a.it);
   if(t>=4)p=(5-t)**3;
   test('压力路径',a.pressure-p);
   for(let j=0;j<m;j++){
     const K=a.K[j];let M=n*K/12,net=0;
     for(let i=0;i<n;i++){
       const k=n*j+i,dL=m*(a.u[k+n]-a.u[k]),e=q[i]*K-dL;
       ext[k]=e;M+=q[i]*e;U+=.5*(e*e+K*K/12)/m;net+=e;
       assert(w+h*dL>0&&w+h*q[i]*K>0);
       maxStrain=max(maxStrain,abs(h*e/(w+h*dL)));
     }
     test('各截面轴力合计',net);test('各段弯矩',M-a.M[j]);
     R+=M*dg[j]/m;total+=abs(K)/m;theta+=K/m;
     if(prev)W+=.5*(a.M[j]+prev.M[j])*(K-prev.K[j])/m;
     if(t<=2)test('压弯和回平',K-dg[j]*angle*rad*min(t,2-t));
     else if(t<=3&&!A.direct)test('仅一自由度',K-dg[j]*a.amp);
     else if(t<=4){
       const goal=A.direct?A.milestones[2].M[j]*max(0,3-t):A.milestones[3].M[j]*(4-t);
       test('弯矩路径',M-goal);
     }else test('各段自由',M);
   }
   for(let j=0;j<=m;j++){
     const weight=((j?B.factor(j-1):0)+(j<m?B.factor(j):0))/(2*m);
     const cap=weight*gamma;
     let mean=0;
     for(let i=0;i<n;i++){
       const r=j*n+i,k=j*b+i;
       mean+=a.u[r];
       const left=j>0?ext[r-n]:0,right=j<m?ext[r]:0;
       const F=(i?a.force[k-1]:0)-(i<b?a.force[k]:0);
       test('页上节点平衡',right-left+F);
       if(i>=b)continue;
       counts.interfaces++;
       const d=a.u[r+1]-a.u[r],v=prev?d-prev.u[r+1]+prev.u[r]:d;
       test('页差',d-a.g[k]);test('滑移',v-a.slide[k]);
       if(j===lock){test('对齐位置',d);continue}
       const z=a.force[k];
       test('摩擦界',max(0,abs(z)-cap*p),3e-9);
       test('摩擦互补',v*z-abs(v)*cap*p,1e-8);
       loss+=v*z;D+=.5*abs(v)*cap*(p+(prev?prev.pressure:p));
     }
     test('共同平移',mean);test('内外标记',a.fields[j]-h*(a.u[(j+1)*n-1]-a.u[j*n]));
   }
   test('弯角',total-a.total);test('净角',theta-a.net);test('弹性能',U-a.U);
   test('整体力矩',R-a.R);test('弯矩功',W-a.W);test('摩擦耗散',D-a.D);test('步末耗散',loss-a.loss);
   if(t>=2&&t<=3)test('卸载整体力矩',R-(3-t)*A.milestones[2].R);
   if(t>=3)test('卸后整体力矩',R);
   if(t>4&&prev)test('不增加能量',max(U-prev.U,0));
   if(t===5||!gamma&&t>=2){test('自由回平',total);test('自由无能量',U)}
   if(t<=1)spare+=a.optional;
   if(a.optional>1e-8)steps++;
   degenerate+=a.optional;mismatch=max(mismatch,abs(a.work-a.friction-U));peak=max(peak,U);
   prev=a;
 }
 return {gap:mismatch/max(peak,1e-12),maxStrain,maxIt,steps,spare,degenerate};
}
function mirror(A,B){
 const {n,m,b}=A.b;
 let r=0,h=0,z=0;
 assert.equal(A.a.frames.length,B.a.frames.length);
 for(const [f,v]of A.a.frames.entries()){
   counts.mirrors++;
   const t=B.a.frames[f];
   for(let j=0;j<m;j++)r=max(r,abs(v.K[j]-t.K[m-1-j]),abs(v.M[j]-t.M[m-1-j]));
   for(let j=0;j<=m;j++){
     const k=m-j;
     for(let i=0;i<n;i++)h=max(h,abs(v.u[j*n+i]+t.u[k*n+i]));
     for(let i=0;i<b;i++)z=max(z,abs(v.force[j*b+i]+t.force[k*b+i]));
   }
   test('镜像储能',t.U-v.U);test('镜像耗散',v.friction-t.friction);
 }
 test('镜像弯曲',r);test('镜像材料位置',h);test('镜像受力',z);
 return [r,h,z];
}
const solve=(cfg,direct=0,div=48,through=5)=>{
 const b=stack(cfg),a=b.sequence(div,direct,through),p=audit(b,a);
 return {b,a,p};
};

// 两张纸单调弯成圆弧，无对齐点。解析对照按节点累计压力，独立于力场消元。
function formula(B,a){
 const {weights,m,h,gamma}=B;
 if(B.n!==2||B.k!==0||B.lock>=0||!(gamma>0)||a<0)throw Error('解析式只在两页自由单调圆弧上使用');
 let sum=0,l=m,r=0;
 const S=new Float64Array(m),g=new Float64Array(m+1);
 for(let j=0;j<=m;j++){
   const before=sum;sum+=weights[j];
   if(before<=.5+1e-12&&sum>=.5-1e-12){l=min(l,j);r=max(r,j)}
   if(j<m){
     S[j]=-min(a/2,gamma*sum,gamma*(1-sum));
     g[j+1]=g[j]+h*(a+2*S[j])/m;
   }
 }
 const width=h*max(0,a-gamma)*(r-l)/m;
 return {S,l,r,g,lo:g.map(x=>x-g[r]),hi:g.map(x=>x-g[l]),width};
}

const table=[['段数','每程步数','纸页','形状','γ','重压区','固定点','分步累计角','直接累计角','角差','分步净角','直接净角','分步左端外减内刻度差mm','分步右端外减内刻度差mm','直接左端外减内刻度差mm','直接右端外减内刻度差mm','最大轴向应变','最大能量残差除以峰值储能','镜像弯矩曲率最大差','镜像位移最大差除以纸厚','镜像力最大差']];
function lockTrial(o,div){
 const {n,m,k,gamma,bias,pin}=o;
 const opposite={...o,orient:k===1?-1:1,pin:pin<0?-1:1-pin,bias:bias===0?0:3-bias};
 const err=[0,0,0],A=[];
 let peak=0,worst=0;
 for(let direct=0;direct<2;direct++){
   const a=solve(o,direct,div),q=solve(opposite,direct,div);
   const e=mirror(a,q);for(let j=0;j<3;j++)err[j]=max(err[j],e[j]);
   A.push(a.a.milestones[4]);peak=max(peak,a.p.maxStrain);worst=max(worst,a.p.gap);
 }
 const [x,y]=A;
 table.push([m,div,n,paths[k],gamma,['均匀','左','右'][bias],pin<0?'自由':pin,x.total/rad,y.total/rad,(x.total-y.total)/rad,x.net/rad,y.net/rad,x.fields[0],x.fields[m],y.fields[0],y.fields[m],peak,worst,...err]);
 return (x.total-y.total)/rad;
}
for(const [m,div]of (full?[[16,32],[32,48],[64,48],[64,96],[64,192],[128,96],[128,192],[256,192]]:[[32,32],[64,96]])){
 const o={n:4,k:2,gamma:.3,bias:1,angle:135,m};
 const d=[0,1,-1,.5].map(pin=>lockTrial({...o,pin},div));
 assert.ok(d[0]>.15&&d[1]<-.05&&d[2]>.05);
 if(m===64&&div===96){
   test('旧左端重压差',d[0]-.26151,.0001);test('旧右端重压差',d[1]+.15043,.0001);
   test('自由两端',d[2]-.113682,.00002);
 }
 console.log('分辨率',m,div,d.map(x=>+x.toFixed(5)));
}
if(full)for(const n of [2,4,8])for(let k=0;k<3;k++)for(const gamma of [0,.3,5])for(const pin of [-1,0,.25,.5])for(const bias of [0,1]){
 const d=lockTrial({n,k,gamma,pin,m:32,angle:135,bias},32);
 if(!gamma)test('无摩擦路径差',d);
}
record('纸叠镜像',table);

// 把压力集中到两个等长区域。两条解从相同初态出发，每个增量分别取可行区间的两端。
const slips=[['纸页','段数','每程步数','γ','空区比例','均匀底压份额','左右偏置','阶段','左端外减内刻度下界mm','左端外减内刻度上界mm','右端外减内刻度下界mm','右端外减内刻度上界mm','相对平移区间宽mm','累计弯角度','弹性能','耗散','最大位移差非恒定误差','最大曲率差','最大耗散差']];
function slipTrial(p,div){
 const A=solve({...p,resolve:-1},0,div),B=solve({...p,resolve:1},0,div);
 const {n,m,gamma,gap,back,balance}=A.b;let a=0,h=0,u=0,d=0,energy=0;
 for(const [i,L]of A.a.frames.entries()){
   const R=B.a.frames[i],delta=R.fields[0]-L.fields[0];
   test('平移范围方向',min(delta,0));
   for(let j=0;j<=m;j++)a=max(a,abs(R.fields[j]-L.fields[j]-delta));
   for(let j=0;j<m;j++)h=max(h,abs(R.K[j]-L.K[j]));
   u=max(u,abs(R.U-L.U));energy=max(energy,abs(R.friction-L.friction));
   if(i===div)d=delta;
   if(i%div===0)slips.push([n,m,div,gamma,gap,back,balance,i/div,L.fields[0],R.fields[0],L.fields[m],R.fields[m],delta,L.total/rad,L.U,L.friction,a,h,energy]);
 }
 test('整体平移',a);test('曲率与平移无关',h);test('储能与平移无关',u);test('摩擦耗散与平移无关',energy);
 if(n===2&&gamma>0&&(back||balance))test('压弯可行宽度',d,5e-8);
 if(n===2&&gamma>0&&balance===0&&back===0)test('压弯解析宽度',d-.15*gap*max(0,p.angle*rad-gamma));
}
for(const n of (full?[2,4,8]:[2]))for(const m of (full?[16,64,128]:[32])){
 for(const [back,balance]of [[0,0],[0,.001],[0,-.001],[.02,0],[.02,.001],[.02,-.001]]){
   slipTrial({n,m,gamma:.3,k:0,angle:135,bias:3,gap:.5,back,balance},m===128?96:64);
 }
}
record('纸边区间',slips);

const precise=[['段数','空区比例','底压份额','左右偏置','γ','中位区间左节点','中位区间右节点','解析峰值区间宽mm','左端外减内刻度最小mm','左端外减内刻度最大mm','右端外减内刻度最小mm','右端外减内刻度最大mm','最大层力偏差','最大片间标记偏差mm','最大区间误差mm']];
for(const m of (full?[16,32,64,128]:[32]))for(const gap of [0,.125,.25,.5,.75])for(const back of [0,.001,.045])for(const balance of [-.005,-.001,0,.001,.1])for(const gamma of [.3,1,3]){
 const cfg={n:2,m,gap,back,balance,gamma,bias:3,k:0};
 const a=stack({...cfg,resolve:-1}),b=stack({...cfg,resolve:1}),n=32;
 const A=a.sequence(n,0,1),B=b.sequence(n,0,1);
 let e1=0,e2=0,e3=0;
 for(let j=0;j<=n;j++){
   const u=A.frames[j],v=B.frames[j],r=formula(a,j*rad*135/n);
   for(let k=0;k<m;k++)e1=max(e1,abs(r.S[k]-u.S[k]),abs(r.S[k]-v.S[k]));
   for(let k=0;k<=m;k++){
     e2=max(e2,abs(u.fields[k]-r.lo[k]),abs(v.fields[k]-r.hi[k]));
     e3=max(e3,abs(v.fields[k]-u.fields[k]-r.width));
   }
   test('解析与节点力',e1,1e-9);test('解析与位移',e2,1e-9);test('解析与范围',e3,1e-9);
   if(j===n)precise.push([m,gap,back,balance,gamma,r.l,r.r,r.width,r.lo[0],r.hi[0],r.lo[m],r.hi[m],e1,e2,e3]);
   counts.analytical++;
 }
}
record('双页解析',precise);
console.log('核对计数',counts,'最大残差',stats);
