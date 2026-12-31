// 运行 node assets/16-paper-slip/audit.cjs [--write]
'use strict';
const fs=require('fs'),path=require('path'),assert=require('node:assert/strict');
const src=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').split('// 纸叠求解开始')[1].split('// 纸叠求解结束')[0];
const {book,paths,rules,w,tail,lead,profile,mesh}=new Function(src+'\nreturn {book,paths,rules,w,tail,lead,profile,mesh}')();
const {min,max,abs,cos,sin,PI,sqrt,hypot}=Math;
const stats={};
function error(k,v,lim){
 if(!Number.isFinite(v)||abs(v)>lim)throw Error(k+' '+v+' 超出 '+lim);
 stats[k]=max(stats[k]||0,abs(v));
}
let checks=0,cells=0,loops=0,maxIt=0,worst=0,peakStrain=0,most=0;
function audit(b,F,prev){
 const {m,n,k,h,q,dg,cap,rule,gamma}=b,{a,u,t,edge,friction}=F;
 let M=0,W=0,de=0;
 const reach=new Float64Array(n);
 for(let j=0;j<m;j++){
   let resultant=0;
   for(let i=0;i<n;i++){
     const r=j*n+i,c=q[i],l=w/m,phi=(b.g[j+1]-b.g[j])*a;
     const arc=l+h*c*phi,mat=l+h*(u[r]-(j?u[r-n]:0));
     assert(arc>0&&mat>0);
     const strain=(arc-mat)/l*w/h;
     error('小应变与精确应变最大差',(arc-mat)/l-(arc/mat-1),.0025);
     reach[i]+=mat;
     resultant+=strain;
     M+=(strain*c+a*dg[j]/12)*dg[j]/m;
     W+=(strain**2+(a*dg[j])**2/12)/(2*m);
     peakStrain=max(peakStrain,abs(arc/mat-1));
     if(rule!==2&&!(rule===3&&j===m-1)){
       const next=j===m-1?0:q[i]*a*dg[j+1]-m*(u[r+n]-u[r]);
       const balance=next-strain+(i?t[r-1]:0)-t[r];
       error('逐节点力残差',balance,3e-8);
     }
     if(i<n-1&&prev&&rule===1){
       const dv=u[r+1]-u[r]-prev.u[r+1]+prev.u[r];
       error('摩擦上限',max(0,abs(t[r])-cap[r]),1e-10);
       error('摩擦互补',t[r]*dv-cap[r]*abs(dv),2e-10);
       de+=t[r]*dv;
     }
     error('上下页反对称',u[r]+u[j*n+n-1-i],2e-8);
     if(rule===0)error('自由滑动的轴向伸缩',strain,1e-9);
     if(rule===2)error('粘合时相对位移',u[r],1e-11);
     cells++;
   }
   error('截面合力',resultant,2e-8);
 }
 for(let i=0;i<n;i++){
   const free=tail-h*u[n*(m-1)+i];
   assert(free>0);
   error('各纸原长',reach[i]+free+lead-(lead+w+tail),2e-10);
 }
 if(rule===3)error('两端对齐',edge,1e-11);
 if(rule===2||rule===0||rule===3){
   const K=n/12*(1+(n*n-1)*(rule===2?1:rule===3?b.g[m]**2:0));
   error('解析刚度',M-a*K,2e-8);
 }
 if(rule===0){
   for(let j=0;j<=m;j++)error('自由多层错位',F.fields[j]-b.g[j]*a*(n-1)*h,1e-10);
 }
 error('独立能量',W-F.U,2e-8);error('独立反力',M-F.R,2e-8);
 error('摩擦功',de-F.D,2e-8);
 assert(de>=-1e-10);
 maxIt=max(maxIt,F.it);
 most=max(most,abs(F.edge));checks++;
}
function exactTwo(m,gamma,a){
 const b=book({m,n:2,k:0,gamma,rule:1}),start=b.sequence(1,[0]).frames[0];
 const s=b.move(a,start);
 let d=0;
 for(let j=0;j<m;j++){
   const x=(j+1)/m;
   d+=max(0,a-2*gamma*(1-x+.5/m))/m;
   const limit=gamma?gamma*max(0,x-max(0,1-a/(2*gamma)))**2+max(0,a-2*gamma)*x:a*x;
   error('两页离散解析差',s.u[2*j+1]-s.u[2*j]-d,3e-10);
   error('两页连续解误差',s.u[2*j+1]-s.u[2*j]-limit,gamma/(4*m*m)+1e-9);
 }
}
for(const m of [8,16,32,64,128])for(const g of [0,.5,1,5,8,20])for(const a of [0,.05,.8,1.2,PI/2,2.3,PI])exactTwo(m,g,a);
const f=x=>abs(x)<1e-9?'0':x.toFixed(8).replace(/0+$/,'').replace(/\.$/,'');
const data=[['弯法','层间条件','层数','厚度_mm','累计弯角_deg','摩擦界γ','网格','单程步数','正弯纸边差_mm','正弯中点差_mm','最大绝对错位_mm','正弯反力','正弯中面最大精确伸缩比差','首次回平纸边差_mm','首次回平中点差_mm','首次回平反力','最终储能','摩擦耗散','梯形积分外功','外功减储能及耗散']];
const run=(options,div=40,verify=true)=>{
 const b=book(options),{n,h,k,rule,m,gamma,angle}=b;
 const {frames,at}=b.sequence(div);
 const r=frames[div],z=frames[2*div],s=frames.at(-1);
 const e=s.work-s.U-s.friction;
 const norm=max(1e-6,...frames.map(f=>abs(f.work)));
 if(verify){
   for(let i=0;i<frames.length;i++)audit(b,frames[i],frames[i-1]);
   for(const p of [.122,.781,1.003,1.846,2.82,3.33,3.989])audit(b,at(p),frames[Math.floor(p*div)]);
   if(rule!==1)error('无摩擦能量平衡',e,2e-8);
   worst=max(worst,abs(e)/norm);
   loops++;
 }
 data.push([paths[k],rules[rule],n,h,angle,rule===1?gamma:'',m,div,...[r.edge,r.fields[m/2],r.peak,r.R,r.exact,z.edge,z.fields[m/2],z.R,s.U,s.friction,s.work,e].map(f)]);
 return [r.edge,r.peak,z.edge,z.peak,s.friction,abs(e),abs(e)/norm];
};
for(const k of [0,1,2])for(const n of [2,4,8,12])for(const [rule,gamma] of [[0,0],[1,1],[1,5],[1,12],[2,0],[3,0]])for(const [angle,h] of [[90,.15],[145,.2],[40,.1]])run({k,n,h,angle,rule,gamma});
console.log({checks,cells,loops,maxIt,worst,most,peakStrain,stats});
const convergence=[['弯法','网格','单程步数','正弯纸边差_mm','正弯峰值_mm','回平纸边差_mm','回平峰值_mm','累计耗散','能量误差','能量误差除以最大绝对累计功']];
for(const k of [0,1,2]){
 for(const [m,div] of [[16,80],[32,80],[64,80],[96,80],[32,20],[32,40],[32,160],[32,320]]){
   const x=run({k,rule:1,gamma:5,m},div,false);data.pop();
   convergence.push([paths[k],m,div,...x.map(f)]);
 }
}
function csv(name,values){
 const file=path.join(__dirname,name+'.csv'),out=values.map(a=>a.join(',')).join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(file,out);
 else assert.equal(fs.readFileSync(file,'utf8').replace(/\r/g,''),out,name);
}
csv('纸叠对照',data);csv('网格步长',convergence);
console.table(convergence.filter(r=>r[1]===32&&[40,320].includes(r[2])));

let vertices=0,states=0,arcs=0;
function geometry(b,s,spread){
 const {n,h,m,k}=b,obj=mesh(b,s,spread),p=obj.profile;
 const {data,index}=obj;
 const ends=Array.from({length:n},()=>[]),guide=p.point(0,w);
 const unit=.043;
 assert(index.every(i=>i>=0&&i<data.length/11));
 // 从绘制顶点与原纸的材质坐标，反查纸页末端在切线上的位置。
 for(let t=0;t<data.length;t+=11){
   const [x,y,z,nx,ny,nz,u,v,layer,kind,d]=data.subarray(t,t+11);
   const i=Math.round((n-1)*layer);
   error('单位法线',hypot(nx,ny,nz)-1,1e-6);
   error('侧边坐标',y/unit-v,6e-6);
   if(kind===3&&u>0){
     assert.equal(u,81);
     const ext=(x/unit-guide.x)*guide.c+(z/unit-guide.z)*guide.v;
     ends[i].push(ext);
     error('网格末端错位',ext-(tail-h*s.u[(m-1)*n+i]),6e-6);
   }
   if(kind===2&&v<0&&u>0&&u<58){
     // 逆解原纸刻度所处的位置，不依赖网格行号。
     const xx=p.mark(i,u),r=p.point(i,xx,h*d);
     error('网格与纸上标签',hypot(r.x-x/unit,r.z-z/unit),1.5e-5);
   }
   vertices++;
 }
 for(let i=0;i<n;i++)assert.equal(ends[i].length,4);
 error('网格两表层差',ends[0][0]-ends[n-1][0]-s.edge,1.2e-5);
 // 在连续导向弧上逐段独立检查几何弧长和表面贴合。
 for(let j=0;j<4*m;j++){
   const x=w*j/(4*m),l=w/(4*m),da=b.dg[Math.floor(j/4)]*s.a/(4*m);
   for(let i=0;i<n;i++){
     const A=p.point(i,x),B=p.point(i,x+l);
     assert(B.label>A.label);
     const chord=hypot(B.x-A.x,B.z-A.z),arc=abs(da)<1e-8?chord:chord*da/(2*sin(da/2));
     error('偏置弧长',arc-l-da*(b.q[i]*(b.h+p.gap)),1e-11);
     if(i){
       const a=p.point(i,x,-h/2),c=p.point(i-1,x,h/2);
       error('相邻纸面间隙',hypot(a.x-c.x,a.z-c.z)-p.gap,1e-11);
     }
     arcs++;
   }
 }
 states++;
}
for(const k of [0,1,2])for(const rule of [0,1,2,3])for(const [n,angle,h] of [[8,90,.15],[12,145,.2]]){
 const b=book({n,k,rule,angle,h}),p=b.sequence();
 for(const t of [0,.43,1,1.76,2,2.15,3,3.61,4])for(const expand of [false,true])geometry(b,p.at(t),expand);
}
console.log({vertices,states,arcs,stats});
