'use strict';
const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,sin,cos,tan,atan2,hypot,acos,PI}=Math;
const text=fs.readFileSync(join(__dirname,'index.html'),'utf8');
const body=text.split('// 叶形纸开始')[1].split('// 叶形纸结束')[0];
const {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}=Function(body+'\nreturn {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}')();
const write=process.argv.includes('--write'),full=write||process.argv.includes('--full');
const residuals={};
function check(name,d,tol=1e-9){
 residuals[name]=max(residuals[name]||0,abs(d));
 if(!Number.isFinite(d)||abs(d)>tol)throw Error(name+' 超出容差 '+d);
}
function save(name,rows){
 const data=rows.map(r=>r.map(v=>typeof v==='number'?Number(v.toPrecision(12)):v).join(',')).join('\n')+'\n';
 const file=join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,data);
 else if(full){
   const ref=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
   assert.equal(ref.length,rows.length);
   for(const [i,r]of rows.entries()){
     const a=ref[i].split(',');assert.equal(a.length,r.length);
     for(const [j,v]of r.entries())if(typeof v==='number')check(name+'复算',v-Number(a[j]),max(1,abs(v))*5e-9);else assert.equal(v,a[j]);
   }
 }
 console.log(name,rows.length-1);
}

// 仅沿首次打开且尚未回到平片的单调部分。改以 z = sqrt(q0−q) 作自变量。
// y = sqrt(2 动能)，dy/dz = 2z(R/y − C/sqrt(M))，dt/dz = 2z sqrt(M)/y。
// 方程不使用质量的导数，也不前进仿真时钟。在降温项为零时还可直接用势能差。
function byWork(mech,target=.9,N=192){
 const q0=72*rad;
 let l=0,h=q0;
 for(let i=0;i<60;i++){
   const q=(l+h)/2;
   if(mech.evaluate(q).area>=target)l=q;else h=q;
 }
 const delta=sqrt(q0-l)/N;
 function rate(z,y){
   const e=mech.evaluate(q0-z*z),r=sqrt(e.M);
   if(z===0)return [sqrt(2*e.R),r*sqrt(2/e.R)];
   return [2*z*(e.R/y-e.C/r),2*z*r/y];
 }
 let t=0,y=0;
 for(let j=0;j<N;j++){
   const a=rate(j*delta,y),b=rate((j+.5)*delta,y+delta*a[0]/2);
   const c=rate((j+.5)*delta,y+delta*b[0]/2),d=rate((j+1)*delta,y+delta*c[0]);
   y+=delta*(a[0]+2*b[0]+2*c[0]+d[0])/6;
   t+=delta*(a[1]+2*b[1]+2*c[1]+d[1])/6;
 }
 return [t,l,.5*y*y];
}
const angleName=a=>a?a:'50到30';
function id(i){return Array.from({length:8},(_,j)=>i&(1<<j)?j+1:'·').join('')}
const rows=[['倾角','侧线刚度比','编号','活动折对','对数','初始能量','初始惯量','初始投影占比','首次九成时半角度','时间步0.004','时间步0.002','时间步0.001','沿展开量积分时间','过线动能','时间最大差','相对能量误差细步','首次九成时间不确定度']];
const pairs=[['倾角','侧线刚度比','原编号','新编号','增加折对','增加初始储能','原九成时刻','新九成时刻','新减旧','数值分辨限','结果']];
const groups=[['倾角','侧线刚度比','255','85','170','最快','最短时间','最慢','最长时间','变快','变慢','难分辨','最大逆转原编号','最大逆转新编号','最大延迟','最小绝对时差','最大交叉法差']];
let steps=0;
function solve(a,ratio){
 const p=paper(a);
 const cases=[];
 let err=0;
 const n=full?256:0;
 for(const i of (n?Array.from({length:n},(_,i)=>i):[0,1,3,5,85,170,254,255])){
   const mech=mechanism(p,i,ratio,.04),r0=mech.evaluate(72*rad);
   const coarse=path(mech,.004,4,72*rad,true),medium=path(mech,.002,4,72*rad,true),fine=path(mech,.001,4,72*rad,true);
   steps+=coarse.frames.length+medium.frames.length+fine.frames.length-3;
   assert.ok(Number.isFinite(fine.first),'未在 τ=4 前通过 '+a+' '+i);
   const [t,angle,kinetic]=byWork(mech,.9,384),z=fine.at(fine.first);
   check('过线条件',z.area-.9,1e-10);
   check('过线角',z.q-angle,1e-10);
   check('动能交叉检查',z.K-kinetic,3e-6);
   check('动能积分时间',t-fine.first,2e-7);
   check('粗步与中步',coarse.first-medium.first,1e-5);
   check('中步与细步',medium.first-fine.first,1e-6);
   check('时间步0.001能量',fine.worst,1e-7);
   const maxDiff=max(abs(t-fine.first),abs(medium.first-fine.first),abs(coarse.first-fine.first));
   const unc=max(1e-9,10*abs(t-fine.first),10*abs(medium.first-fine.first));
   if(!ratio)check('中线相同初始能',r0.U-2*(72*rad)**2,1e-13);
   cases.push({i,t:fine.first,U:r0.U,unc});
   err=max(err,abs(t-fine.first));
   rows.push([angleName(a),ratio,i,id(i),mech.flags.filter(Boolean).length,r0.U,r0.M,r0.area,angle/rad,coarse.first,medium.first,fine.first,t,z.K,maxDiff,fine.worst,unc]);
 }
 let faster=0,slower=0,unresolved=0,big=-Infinity,ex=[],small=Infinity;
 for(const c of cases)for(let j=0;j<8;j++)if(!(c.i&(1<<j))){
   const d=cases.find(v=>v.i===c.i+(1<<j));if(!d)continue;
   const diff=d.t-c.t,prec=c.unc+d.unc;
   if(diff>big){big=diff;ex=[c.i,d.i]}
   small=min(small,abs(diff));
   if(abs(diff)<=prec)unresolved++;else if(diff<0)faster++;else slower++;
   pairs.push([angleName(a),ratio,c.i,d.i,j+1,d.U-c.U,c.t,d.t,diff,prec,abs(diff)<=prec?'难分辨':diff<0?'变快':'变慢']);
 }
 const top=cases.reduce((u,v)=>u.t<v.t?u:v),last=cases.reduce((u,v)=>u.t>v.t?u:v);
 const g=[angleName(a),ratio,...[255,85,170].map(i=>cases.find(v=>v.i===i).t),top.i,top.t,last.i,last.t,faster,slower,unresolved,...ex,big,small,err];
 if(full)assert.equal(slower+faster+unresolved,1024);
 groups.push(g);
 console.log(a,ratio,'快 慢 难分',faster,slower,unresolved,'最大方法差',err);
}
for(const a of (full?settings:[50,80,0]))for(const r of [.2,0])solve(a,r);
save('展开时间',rows);save('多一道折痕',pairs);save('时间汇总',groups);
console.log(steps,'个时间子步',residuals);
