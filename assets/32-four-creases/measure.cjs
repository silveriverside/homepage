'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,solve,setup,trials,sight,extrema,bisect,release,interpolateTrack,sub,len,dot,norm,mul,cross,direction}=require('./physics.js');
const {abs,max,min,PI,sin,cos,round,sqrt}=Math;
const store=process.argv.includes('--write'),summary={};
function table(name,rows){
 const f=path.join(__dirname,name+'.csv'),str=rows.map(row=>row.join(',')).join('\n')+'\n';
 if(store)fs.writeFileSync(f,str);else{
   const lines=fs.readFileSync(f,'utf-8').replaceAll('\r','').trim().split('\n');
   assert.equal(lines.length,rows.length);
   for(const [i,row] of rows.entries()){
    const cols=lines[i].split(',');assert.equal(cols.length,row.length);
    for(const [j,v] of row.entries()){
      if(cols[j]===String(v))continue;
      assert.ok(typeof v==='number'&&cols[j]!==''&&abs(+cols[j]-v)<1e-8,[name,i,j,cols[j],v].join(' '));
    }
   }
 }
 summary[name]=rows.length-1;
}
function sign(v){return v<0?'−':'+'}
const kind={low:'内谷',peak:'内峰',bound:'稳定止挡',high:'向内松开'};
const paths=['I','II'];
const es=[['配置','原图','更改项','编号','调整度','路径','先合折痕','正向山谷符号','位置弧度','位置类型','折角1度','折角2度','折角3度','折角4度','势能','广义质量','相邻内峰的最小势能增量']];
const cs=[['配置','原图','更改项','编号','调整度','稳定数','路径I内谷','路径I止挡','路径II内谷','路径II止挡']];
const ss=[['原图','取样坐标','每支等分','稳定数','路径I','路径II','解析总数']];
const labs=['原始','扇区取整','自然角取整','均取整'];
const base=[];
let maxDot=0,maxGap=0,maxDer=0,maxMass=0,minMass=1e9,checks=0,meet=0,opps=0;
for(const [id,s] of trials().entries()){
 const name='abcd'[s.id];
 const z=solve(s);
 if(s.change==='none'){
   base.push(z);
   assert.equal(z.stops.length,s.id+2);
   for(const axis of [0,1])for(let e=3;e<=12;e++){
     const N=2**e,num=z.branches.map(b=>sight(b,N,axis).length);
     ss.push([name,axis?'折角1':'几何角',N,num[0]+num[1],...num,z.stops.length]);
   }
 }
 const h=[id,name,id<16?labs[id%4]:s.j<3?'扇区':'自然角',id<16?'':s.j<3?s.j+1:s.j-2,s.delta];
 cs.push([...h,z.stops.length,...z.branches.flatMap(b=>[false,true].map(e=>b.stable.filter(t=>t.end===e).length))]);
 for(const b of z.branches){
   const test=extrema(b,4096);
   assert.equal(b.turns.length,test.length);
   for(const u of b.turns){
     assert.ok(abs(test[u.i].x-u.x)<1e-11);
     const {x,g}=u;
     if(!u.end)assert.ok(abs(g.dU)<1e-11);
     const t=u.low&&b.turns.some(a=>a.kind==='peak');
     es.push([...h,paths[b.j],b.bind+1,b.signs.map(sign).join(''),x,kind[u.kind],...g.q.map(v=>v*D),u.U,g.M,t?u.depth:'']);
     for(const f of [-1,1]){
       if(abs(x+f*1e-4)>b.xmax)continue;
       assert.equal(b.at(x+f*1e-4).U>g.U,u.low);
     }
   }
   for(let j=-256;j<=256;j++){
     const x=b.xmax*j/256,g=b.at(x,true);
     checks++;minMass=min(minMass,g.M);
     assert.ok(g.M>0);
     for(let i=0;i<4;i++){
       const e=g.rays[i],n=g.rays[(i+1)%4],alpha=s.a[i];
       maxDot=max(maxDot,abs(len(e)-1),abs(dot(e,n)-cos(alpha)),abs(dot(g.N[i],e)),abs(dot(g.N[i],n)));
       maxGap=max(maxGap,len(sub(n,direction(g,i,alpha))),abs(cos(g.q[i])-dot(g.N[(i+3)%4],g.N[i])),abs(sin(g.q[i])-dot(cross(g.N[(i+3)%4],g.N[i]),e)));
     }
     // 非相邻扇面若在内部相交，交线的一向须同时在两个扇角内部。
     if(j!==0&&abs(j)<256){
       for(let a=0;a<2;a++){
         const e=cross(g.N[a],g.N[a+2]);
         if(len(e)<1e-10)throw Error('另查共面情况');
         for(const sign of [1,-1]){
           const v=mul(norm(e),sign);opps++;
           if([a,a+2].every(i=>min(dot(v,g.side[i]),dot(v,cross(g.rays[(i+1)%4],g.N[i])))>1e-10))meet++;
         }
       }
     }
     if(abs(j)<256&&j%5===0){
       const h=1e-5,L=b.at(x-h,true),R=b.at(x+h,true);
       maxDer=max(maxDer,abs((R.U-L.U)/(2*h)-g.dU),...g.q.map((q,i)=>abs((R.q[i]-L.q[i])/(2*h)-g.b[i])));
       // 极角中点求积，半径方向先积出 1/4。独立检查惯量。
       let M=0;
       for(let i=1;i<4;i++)for(let u=0;u<48;u++){
         const p=s.a[i]*(u+.5)/48;
         const d=mul(sub(direction(R,i,p),direction(L,i,p)),.5/h);
         M+=dot(d,d)*s.a[i]/192;
       }
       maxMass=max(maxMass,abs(M/g.M-1));
     }
   }
 }
}
Object.assign(summary,{checks,maxDot,maxGap,maxDer,maxMass,minMass,opps,meet});
console.log('几何',summary);
assert.ok(maxDot<2e-11&&maxGap<2e-11&&maxDer<2e-7&&maxMass<.0004&&meet===0);
table('平衡点',es);table('角度取整',cs);table('等距采样',ss);

const rs=[['原图','支路','方式','起点几何角弧度','初始阻尼','切换几何角弧度','后阻尼','每时间步数','所在谷从一计','分类','止挡次数','翻过平片次数','首转折角1度','切换时刻','切换动能','总时间','末态折角1度','末动能','阻尼损失','碰撞损失','最大能量误差','与半步长最大角差度','与半步长最大动能差']];
const ks=[['原图','支路','方式','模型时间','折角1度','几何角弧度','归一动量','势能','动能','阻尼损失','碰撞损失']];
const cfg=[],b=base[3].branches[0];
for(const z of base)for(const a of z.branches){
 cfg.push([a,'展开',0,.45]);
 for(const u of a.turns)if(u.low||u.kind==='peak')for(const h of [-.004,.004]){
    const x=u.x+h;
    if(abs(x)>a.xmax)continue;
    cfg.push([a,kind[u.kind]+(h<0?'左':'右'),x,.45,null,null,u.low?a.stable.indexOf(u):-1]);
 }
}
cfg.push([b,'低',0,.2],[b,'早',0,.2,.60,.45],[b,'过峰',0,.2,1.25,.45],[b,'晚',0,.2,1.6,.45]);
let worst=0,delta=0,kdelta=0,distinct=new Set(),steps=0,nearfold=0;
for(const [a,name,x,c,gate,after,expect] of cfg){
 const on=a===b&&x===0;
 const runs=[64,128,256].map(n=>release(a,x,c,{dt:1/n,gate:gate??null,after:after??c,maxT:200}));
 for(const [j,r] of runs.entries()){
   const fine=runs[j+1],g=a.at(r.x);
   steps+=r.rows.length-1-r.hits.length;
   assert.ok(r.rest&&r.locked>=0&&r.locked===runs[0].locked);
   if(expect>=0)assert.equal(r.locked,expect);
   if(!j&&expect>=0)nearfold++;
   if(!j&&name==='展开')distinct.add([a.sheet.id,a.j,r.locked].join('/'));
   if(gate)assert.ok(r.fired&&r.fired.w>0&&r.fired.x===gate);
   worst=max(worst,r.maxerr);
   let d=0,dk=0;
   if(fine){
     assert.equal(r.hits.length,fine.hits.length);
     for(let h=0;h<r.hits.length;h++){
       const L=r.hits[h],R=fine.hits[h];assert.ok(abs(L.t-R.t)<2e-4);
       dk=max(dk,abs(L.shock-R.shock));
     }
     for(let k=0;k<r.rows.length;k+=4){
       const R=r.rows[k],q=interpolateTrack(fine,R.t);
       // 碰撞恰在不同步长之间时，动能左右极限要分开比较。
       d=max(d,abs(a.q1(q.x)-a.q1(R.x))*D);
       if(!r.hits.some(h=>abs(h.t-R.t)<.0005))dk=max(dk,abs(q.K-R.K));
     }
     delta=max(delta,d);kdelta=max(kdelta,dk);
   }
   if(on&&j===2){
     for(let i=0;i<=Math.floor(r.t*4)+1;i++){
       const h=interpolateTrack(r,min(r.t,i/4)),G=a.at(h.x);
       ks.push(['d','I',name,h.t,G.q[0]*D,h.x,h.w,G.U,h.K,h.heat,h.lost]);
     }
   }
   rs.push(['abcd'[a.sheet.id],paths[a.j],name,x,c,gate??'',after??'',round(1/r.dt),r.locked+1,r.normal?'稳定止挡':r.rest?'静止':'未定',r.hits.length,r.crossings.length,r.firstTurn?a.q1(r.firstTurn.x)*D:'',r.fired?.t??'',r.fired?.K??'',r.t,g.q[0]*D,.5*r.w*r.w,r.heat,r.lost,r.maxerr,fine?d:'',fine?dk:'']);
 }
}
Object.assign(summary,{steps,nearfold,flatStops:distinct.size,delta,kdelta,worst});
console.log('运动', {steps,nearfold,flatStops:distinct.size,delta,kdelta,worst});
assert.ok(worst<3e-6&&delta<.01&&kdelta<5e-5);
table('松手复核',rs);table('同一时钟',ks);

const bs=[['试验','切换后阻尼','每时间步数','边界','下端','上端','下端谷号','上端谷号','备注']];
let nSwitch=0;
for(let n of [64,128,256]){
 const run=(v,c)=>{
   const r=release(b,0,c===null?v:.2,{gate:c===null?null:v/D,after:c??v,dt:1/n,maxT:280,capture:true,history:false});
   nSwitch++;
   assert.ok(r.locked>=0,[n,c,v,r.t,r.x,r.locked].join(' '));
   return r.locked+1;
 };
 for(let c of [null,.35,.4,.45,.55,.8,1.2]){
   const hi=c===null?.3:120,lo=c===null?.2:1;
   const x0=run(lo,c),x1=run(hi,c);
   const targets=c===null?[1]:[1,2];
   assert.ok(c===null?(x0===3&&x1===1):(x0===1&&x1===3));
   for(let mode of targets){
     let u=lo,v=hi;
     for(let i=0;i<(c===null?23:25);i++){
        const mid=(u+v)/2,z=run(mid,c);
        if(c===null?z>1:z<=mode)u=mid;else v=mid;
     }
     const left=run(u,c),right=run(v,c);
     bs.push([c===null?'恒定':'从0.20提高',c??'',n,c===null?'折返临界':mode===1?'进入中间':'越过中间',u,v,left,right,c===null?'阻尼':'折角1度']);
   }
 }
}
table('切换位置',bs);
if(!(process.argv.includes('--fast'))){
 const scan=[['初始阻尼','切换折角1度','之后阻尼','稳定谷号','判定时间','切换时刻','切换动能','最大能量误差']];
 for(const after of [.35,.4,.45,.55,.8,1.2]){
   let last=0;
   for(let i=0;i<=131;i++){
     const r=release(b,0,i?.2:after,{gate:i?i/D:null,after,dt:1/96,maxT:160,capture:true,history:false});
     assert.ok(r.locked>=0&&r.locked+1>=last);
     last=r.locked+1;
     scan.push([i?.2:after,i,after,last,r.lockTime,r.fired?.t??'',r.fired?.K??'',r.maxerr]);
   }
 }
 table('逐度切换',scan);
}
console.log(JSON.stringify({...summary,nSwitch}));
