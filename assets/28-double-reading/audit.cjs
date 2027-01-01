'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const argv=process.argv.slice(2),write=argv.includes('--write'),quick=argv.includes('--quick');
if(write&&quick)throw Error('需要完成全部核对才可导出');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const engine=html.split('// 叶形纸开始')[1].split('// 读数计算结束')[0];
const {paper,mechanism,aligned,point,rad,scaleH,stepsOf,maskOf,levels,record,masks,sitesAt,least,offset,dataOf,distance,sourceSurvey,compatibleSources,nearest}=
 Function(engine+';return {paper,mechanism,aligned,point,rad,scaleH,stepsOf,maskOf,levels,record,masks,sitesAt,least,offset,dataOf,distance,sourceSurvey,compatibleSources,nearest}')();
const {min,max,abs,round}=Math,H=scaleH(50,72);
const row=(...p)=>p.map(x=>typeof x==='number'?+x.toPrecision(12):Array.isArray(x)?x.map(v=>+v.toPrecision(12)).join(' '):x).join(',');
function output(name,lines){
 const f=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(f,lines.join('\n')+'\n');
 else{
   const old=fs.readFileSync(f,'utf8').trim().split(/\r?\n/);
   assert.equal(old.length,lines.length);
   for(let i=0;i<lines.length;i++)if(lines[i]!==old[i]){
     const a=lines[i].split(','),b=old[i].split(',');
     assert.equal(a.length,b.length);
     for(let j=0;j<a.length;j++)if(a[j]!==b[j]){
       const x=a[j].split(' '),y=b[j].split(' ');
       assert.equal(x.length,y.length);
       assert.ok(x.every((t,k)=>t&&y[k]&&abs(t-y[k])<1e-8),name+' 第 '+(i+1)+' 行第 '+(j+1)+' 列不一致');
     }
   }
 }
 console.log(name,lines.length-1);
}
// 独立从八段方向构造读数，长度单位 h/D。按编号填表，使用整数计算。
function integerRecords(N,D){
 const z=new Int16Array(256*4);
 for(let word=0;word<256;word++){
   const m=(word^(word<<1))&255;
   let val=0;
   for(let j=0;j<8;j+=2){
     const s=word>>j&1?1:-1,t=word>>(j+1)&1?1:-1;
     z[m*4+j/2]=val+D*s+N*t;
     val+=D*(s+t);
   }
 }
 const xs=sitesAt(N/D);
 for(const m of masks){
   assert.equal(maskOf(stepsOf(m)),m);
   record(m,xs).forEach((v,j)=>assert.ok(abs(D*v-z[m*4+j])<1e-10));
 }
 return z;
}
// 对 32,640 组来源逐一遍历 256 种单张。每项是 |b+xw|。
// 误差上界 u 对 w 限定一个闭区间。与权重范围同时相交等价于两两相交。
// 例如两约束所需 u 为 |b1*x2-b2*x1|/(|x1|+|x2|)。只比较整数交叉积。
// 锚点差为 0。未知零点将四项和锚点的十个两两差都列入，最后再除以 2。
function enumerate(N,D,L,Q,free=false){
 const v=integerRecords(N,D),n=free?10:4;
 const b=new Int32Array(n),x=new Int32Array(n);
 const stats=()=>({p:9999999,q:1,count:0,example:null,zero:0});
 const marks=[stats(),stats()];
 let tested=0,collisions=0,affected=0;
 for(let i=0;i<255;i++)for(let j=i+1;j<256;j++){
   let any=false;
   for(let l=0;l<4;l++)x[l]=v[4*i+l]-v[4*j+l];
   if(free)for(let t=4,l=0;l<4;l++)for(let s=0;s<l;s++)x[t++]=x[l]-x[s];
   other:for(let k=0;k<256;k++){
     tested++;
     const rec=marks[+(k!==i&&k!==j)];
     for(let l=0;l<4;l++)b[l]=v[4*j+l]-v[4*k+l];
     if(free)for(let t=4,l=0;l<4;l++)for(let s=0;s<l;s++)b[t++]=b[l]-b[s];
     let p=0,q=1;
     for(let l=0;l<n;l++){
       const left=b[l]*Q+x[l]*L,right=b[l]*Q+x[l]*(Q-L);
       const val=max(0,min(left,right),min(-left,-right));
       if(val*q>p*Q){p=val;q=Q;if(p*rec.q>q*rec.p)continue other}
       if(2*L===Q||!x[l])continue;
       for(let s=0;s<l;s++){
         if(!x[s])continue;
         const u=abs(b[l]*x[s]-b[s]*x[l]),d=abs(x[l])+abs(x[s]);
         if(u*q>p*d){p=u;q=d;if(p*rec.q>q*rec.p)continue other}
       }
     }
     if(!p){rec.zero++;collisions++;any=true}
     if(p*rec.q<q*rec.p){
       let lo=L/Q,hi=1-L/Q;
       for(let l=0;l<n;l++)if(x[l]){
         lo=max(lo,-b[l]/x[l]-p/q/abs(x[l]));
         hi=min(hi,-b[l]/x[l]+p/q/abs(x[l]));
       }
       assert.ok(lo<=hi+1e-10);
       rec.p=p;rec.q=q;rec.count=0;rec.example=[i,j,k,(lo+hi)/2];
     }
     if(p*rec.q===q*rec.p)rec.count++;
   }
   affected+=+any;
 }
 assert.equal(tested,8355840);
 for(const rec of marks){
   rec.d=rec.p/rec.q/D/(free?2:1);
   const [i,j,k,w]=rec.example;
   const gap=dataOf([i,j,k],w,N/D,1,free);
   assert.ok(abs(gap.d-rec.d)<1e-11);
 }
 const best=least(N/D,L/Q,free);
 assert.ok(abs(best.d-min(...marks.map(s=>s.d)))<1e-11,'首个差段法与全遍历不符');
 return {marks,best,collisions,affected,tested};
}
const total=['里程平移除以20,最少权重,浮动零点,遍历总项,距离除以h,双记录临界误差mm,精确重合项,至少一处重合的来源对,单张来自来源时的距离除以h,该下界重数,单张另选时距离除以h,该下界重数,后一情形甲,乙,单张,甲所占比例'];
const witnesses=['最少权重,浮动零点,里程平移除以20,甲,乙,单张,甲所占比例,平移单张mm,距离mm,双记录临界误差mm,里程mm,混合mm,平移后单张mm,共同记录mm,最大单点差mm'];
const geometry=['侧脉角,半角,里程平移除以20,三维核对点数,最大深度差mm,最大俯视误差mm'];
const scan=['最少权重,浮动零点,里程平移mm,临界误差mm,甲,乙,单张,甲所占比例'];
const origins=['甲所占比例,里程平移除以20,来源对,不同混合,唯一来源对,最大重数,混合与单张精确重合对数'];
const cases=[[1,2,1,2],[1,3,1,2],[2,3,1,2],[7,20,1,2],[1,3,1,4],[1,5,1,4],[1,11,1,10],[0,1,1,2],[1,1,1,2],[3,4,2,5],[2,7,3,8]];
for(const [N,D,L,Q]of cases){
 const r=N/D,a=L/Q;
 const source=sourceSurvey(r,a);
 origins.push(row(a,r,source.pairs,source.groups,source.unique,source.largest,source.hits));
 if(a===.5&&r===.5)assert.deepEqual([source.pairs,source.groups,source.unique,source.largest,source.hits],[32640,3011,240,128,1574]);
 if(a===.5&&r===1/3)assert.deepEqual([source.groups,source.unique,source.largest,source.hits],[6305,1024,128,0]);
 if(a===.25&&r===.2)assert.deepEqual([source.groups,source.unique,source.largest,source.hits],[65280,65280,1,0]);
 if(quick&&N!==1)continue;
 for(const free of [false,true]){
   const z=enumerate(N,D,L,Q,free),{best,marks:[u,v]}=z;
   if(abs(r-offset(a))<1e-12)assert.ok(abs(best.d-2*a*a/(1+a)/(free?2:1))<1e-12);
   total.push(row(r,a,+free,z.tested,best.d,best.eps*H,z.collisions,z.affected,u.d,u.count,v.d,v.count,...v.example));
   const e=dataOf(best.m,best.w,r,H,free);
   assert.ok(abs(best.d*H-e.d)<1e-11);
   assert.notEqual(best.m[0],best.m[1]);
   assert.ok(best.w>=a-1e-10&&best.w<=1-a+1e-10);
   assert.ok(e.common.every((y,k)=>abs(y-e.z[k])<=.5*e.d+1e-9&&abs(y-e.mean[k])<=.5*e.d+1e-9));
   witnesses.push(row(a,+free,r,...best.m,best.w,e.shift,e.d,e.d/2,e.xs,e.mean,e.z,e.common,max(...e.residual.map(abs))));
   if(N===1&&D===2&&a===.5)assert.equal(z.affected,1574);
 }
 console.log('相对位置',r,'比例下界',a,'两种零点核对完成');
}
if(quick)process.exit(0);
for(const a of [.5,.4,1/3,.25,.2,.1])for(const free of [false,true]){
 const opt=least(offset(a),a,free,H);
 for(let j=0;j<=200;j++){
   const v=least(j/200,a,free,H);
   assert.ok(v.d<=opt.d+1e-10);
   scan.push(row(a,+free,j/10,v.eps,...v.m,v.w));
 }
}
for(const a of [30,50,80])for(const q of [0,18,72]){
 const p=paper(a),poses=masks.map(m=>mechanism(p,m).evaluate(rad*q,true));
 for(const r of [.5,1/3,.2,1/11,.35]){
   const xs=sitesAt(r,true);
   const map=(v,x)=>aligned(point(v,x/180,0),v.beta).map(t=>t*180);
   let gap=0,screen=0;
   for(const m of masks){
     const pose=poses[m],origin=map(pose,20);
     const y=record(m,xs,scaleH(a,q));
     for(let j=0;j<xs.length;j++){
       const u=map(pose,xs[j]),k=map(poses[0],xs[j]);
       gap=max(gap,abs(u[2]-origin[2]-y[j]));
       screen=max(screen,abs(u[0]-k[0]),abs(u[1]-k[1]));
     }
   }
   assert.ok(max(screen,gap)<1e-10);
   geometry.push(row(a,q,r,256*5,gap,screen));
 }
}
const base=dataOf([85,86,171],.5,.5,H);
assert.ok(base.d<1e-10);
assert.equal(compatibleSources([85,86],.5,.5,1,false).length,4);
assert.equal(compatibleSources([0,1],.5,1/3,1,false).length,128);
assert.equal(compatibleSources([85,86],.5,1/3,1,false).length,1);
assert.equal(nearest([85,86],.5,.5,H)[0].id,171);
output('混合与单张',total);output('临界记录',witnesses);output('移动测点',scan);output('混合来源',origins);output('三维复查',geometry);
