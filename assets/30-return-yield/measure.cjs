'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const arg=process.argv.slice(2);
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const fields='designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate';
const {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,flip,uW,qTop,pMax,hVar,uDip,pDip,pCenter,qTouch,qDip,qCenter,qAll,qWell,qFree,energyTop,lengthOne,drawn,widthOf,moments,analyticM,lengthSpeed,theta,localCritical,slopeAt,requiredSlope,gauss,integral,contactBands,reverse,forceTable,zeroOf,smoothForce,branch,meet,axialTable,walk,atTime,screenTol,snapToCut,boundaryAt,positionAt,mapData,bound,interpolate}=Function(code+'\nreturn {'+fields+'}')();
const map=JSON.parse(html.split('<script id="locus" type="application/json">')[1].split('</script>')[0]);
const {abs,max,min,sqrt,hypot,sin,cos,PI,asin,atan,atan2,floor,ceil,round,exp}=Math;
const S=x=>x*x,D=180/PI;
function near(x,y,e,label='差异超限'){assert.ok(abs(x-y)<=e,label+' '+x+' / '+y+' (限 '+e+')')}
function csv(...a){return a.map(z=>z==null?'':typeof z==='number'?Number(z.toPrecision(12)):z).join(',')}
function check(name,rows){
 const file=path.join(__dirname,name);
 if(arg.includes('--write'))fs.writeFileSync(file,rows.join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length);
  for(let i=0;i<rows.length;i++){
   if(old[i]===rows[i])continue;
   const a=old[i].split(','),b=rows[i].split(',');
   assert.equal(a.length,b.length);
   for(let j=0;j<b.length;j++)if(a[j]!==b[j]){
     assert.ok(a[j]&&b[j]);near(+a[j],+b[j],(abs(+b[j])+1)*5e-8,name+' 第 '+(i+1)+' 行第 '+(j+1)+' 列');
   }
  }
 }
}

// 一套面积速度积分与时间法用上一轮的逐带算法。独立于页面用的闭式横向质量。
// 不读取其他素材。这里保留上一轮的方程，保证换角与网格的复查可以重跑。
// 密度取 1。对横向 v 积分时把速度拆成中点速度与斜率，二次项精确积到边界。
function quadrature(d,N){
 if(N%2||N<4)throw Error('辛普森积分需要正偶数分段');
 const nodes=[],unique=[...new Set(d.a.map(abs))];
 const weights=[],stiffness=[],slopes=[],widthInv=[],rawGroups=[];
 for(let j=0;j<=N;j++){
   const u=j/N,{f,p,h}=wave(d,u),weight=(j===0||j===N?1:j%2?4:2)/(3*N);
   const cuts=d.b.map((b,i)=>b+d.a[i]*f);cuts.unshift(0);cuts.push(stripW);
   const widths=d.b.map((_,i)=>cuts[i+1]-cuts[i]);widths.push(stripW-cuts.at(-2));
   const mids=widths.map((_,i)=>(cuts[i]+cuts[i+1])/2);
   nodes.push({u,f,p2:p*p,h2:h*h,weight,widths,mids});
   for(const a of unique){
     const ds=hypot(1,p*a);
     const m=d.a.filter(aj=>abs(aj)===a).length;
     weights.push(kH*weight*m*ds);
     slopes.push(p*p);
     stiffness.push(ds/a);
     widthInv.push(1/(a*a));
     rawGroups.push([j,a]);
   }
 }
 const vector=l=>Float64Array.from(l);
 return {N,nodes,n:weights.length,weights:vector(weights),scale:vector(stiffness),slopes:vector(slopes),inv:vector(widthInv),rawGroups};
}
function inertia(d,q,far,quad){
 const t=angles(d,q,far);
 let M=0,E=0,F=0,dX=0,prev=0,pprev=0;
 const {N,nodes}=quad;
 for(let i=0;i<=N;i++){
   const {f,p2,h2,weight,widths,mids}=nodes[i];
   const c=1-q*q*p2;
   if(!(c>0))throw Error('出现退化母线');
   const g=-q*p2/sqrt(c);
   // 实际上只在偶数站点完成两个小区间的累积。奇数站点用同一个二次式的前半段。
   if(i&1){
     const p=nodes[i+1].p2;
     dX+=(5*prev+8*g+q*p/sqrt(1-q*q*p))/(12*N);
   }else if(i)dX+=(-pprev+8*prev+5*g)/(12*N);
   pprev=prev;prev=g;
   let rot=0;
   for(let j=0;j<t.length;j++){
     const {ry,rz,dy,dz,vy,vz,s,rate}=t[j],w=widths[j],v=mids[j];
     const y=ry+v*vy-s*f*(dz+q*vz),z=rz+v*vz+s*f*(dy+q*vy);
     rot+=w*(y*y+z*z+rate*rate*w*w/12);
   }
   M+=weight*(stripW*dX*dX+rot);
   const bend=B*weight*stripW*h2/c;
   E+=.5*q*q*bend;
   F+=q*bend/c;
 }
 return {M,E,F};
}
// 以 s=∫√M dq 作坐标。Hermite 表使用解析的势能导数、折角导数及质量。
// 表中角度先乘各自的山谷符号，均取 q 增加时为正的一面。
function table(d,far,N=64,R=384){
 const quad=quadrature(d,N),n=quad.n;
 const make=()=>new Float64Array(R+1);
 const step=d.q/(R-8),s=make(),speed=make(),potential=make(),grad=make();
 const angles0=new Float64Array((R+1)*n),rate0=new Float64Array((R+1)*n);
 for(let i=0;i<=R;i++){
   const q=i*step,{M,E,F}=inertia(d,q,far,quad);
   speed[i]=sqrt(M);potential[i]=E;grad[i]=F;
   if(!(M>0))throw Error('惯性积分异常');
   if(i)s[i]=s[i-1]+step*(speed[i-1]+speed[i]+4*sqrt(inertia(d,q-.5*step,far,quad).M))/6;
   for(let j=0;j<n;j++){
     const k=n*i+j,w=sqrt(1-q*q*quad.slopes[j]);
     angles0[k]=2*atan(q*quad.scale[j]/w);
     rate0[k]=2*quad.scale[j]/(w*(1+q*q*quad.inv[j]));
   }
 }
 function byQ(q){
   const u=min(R,abs(q)/step),i=min(floor(u),R-1),v=u-i;
   return Math.sign(q)*interpolate(step,s[i],s[i+1],speed[i],speed[i+1],v);
 }
 function byS(z){
   const v=abs(z);
   let l=0,r=R;
   if(v>s[R]+1e-8)throw Error('超出质量表 '+v+' > '+s[R]);
   while(r-l>1){const m=(l+r)>>1;if(v<s[m])r=m;else l=m}
   const h=s[r]-s[l];
   let q=interpolate(h,step*l,step*r,1/speed[l],1/speed[r],(v-s[l])/h);
   // 校正互逆误差，避免在折返处影响小位移做功。
   const t=bound(q/step-l,0,1);
   q+=(v-interpolate(step,s[l],s[r],speed[l],speed[r],t))/(speed[l]*(1-t)+speed[r]*t);
   return Math.sign(z)*q;
 }
 function create(){
   return {s:0,q:0,m:0,face:0,force:0,theta:new Float64Array(n),slope:new Float64Array(n)};
 }
 function pose(z,result){
   const q=byS(z),r=abs(q)/step,i=min(floor(r),R-1),x=r-i,y=1-x;
   const a=x*x*(3-2*x),b=step*x*y*y,c=-step*x*x*y;
   const da=6*x*y/step,db=y*(1-3*x),dc=x*(3*x-2);
   const sg=q<0?-1:1;
   const m=da*(s[i+1]-s[i])+db*speed[i]+dc*speed[i+1];
   result.s=z;result.q=q;result.m=m;
   result.face=interpolate(step,potential[i],potential[i+1],grad[i],grad[i+1],x);
   result.force=sg*(da*(potential[i+1]-potential[i])+db*grad[i]+dc*grad[i+1])/m;
   const k=i*n;
   for(let j=0;j<n;j++){
     const t=k+j,o=angles0[t],inc=angles0[t+n]-o;
     result.theta[j]=sg*(o+a*inc+b*rate0[t]+c*rate0[t+n]);
     result.slope[j]=(da*inc+db*rate0[t]+dc*rate0[t+n])/m;
   }
   return result;
 }
 return {d,far,quad,n,step,byS,byQ,pose,create,top:s[R-8],peak:s[R],M0:speed[0]**2,MP:speed[R-8]**2,N,R};
}
// 驱动段规定 q，静止后撤去驱动。自由段在质量弧长 s 里做功。
// 塑性变量只存折线的永久转角。面始终有弹性。
function solveMotion(tab,memory=false,h=1/80,end=64,options={}){
 const {d,quad,top,byQ,pose,create}=tab;
 const {weights,n}=quad,c=options.c??cD,Y=memory?(options.yield??limit):Infinity;
 const bias=new Float64Array(n),sumK=weights.reduce((x,y)=>x+y,0);
 let a=pose(0,create()),b=create(),velocity=0;
 let Vh=0,K=0,diss=0,plast=0,work=0,rest=0,stress=0,err=0,iterations=0;
 const rows=[],turns=[],time0=options.loading??4;
 const track=options.track??true;
 function evaluate(store){
   let v=0,harden=0,avg=0,peak=0,total=0;
   for(let j=0;j<n;j++){
     const p=bias[j],trial=b.theta[j]-p;
     const el=bound(trial,-Y,Y),dp=trial-el,k=weights[j];
     const old=a.theta[j]-p;
     // Δ(线弹性能)+屈服矩×塑性转角的总变差。避免用两个几乎相等的大数相减。
     total+=.5*k*(el+old)*(el-old);
     if(dp!==0)harden+=k*Y*abs(dp);
     if(store){
       bias[j]=p+dp;avg+=k*(p+dp);peak=max(peak,abs(el));v+=.5*k*el*el;
     }
   }
   if(store){
     Vh=v;rest=avg/sumK;stress=peak;plast+=harden;
   }
   const ds=b.s-a.s;
   if(abs(ds)>6e-6)return (b.face-a.face+total+harden)/ds;
   let F=.5*(a.force+b.force);
   for(let j=0;j<n;j++){
     const e=bound(b.theta[j]-bias[j],-Y,Y);
     F+=.5*weights[j]*((a.theta[j]-bias[j])*a.slope[j]+e*b.slope[j]);
   }
   return F;
 }
 function row(t){
   const gap=work-K-Vh-a.face-plast-diss;
   err=max(err,abs(gap));
   return {t,q:a.q,s:a.s,v:velocity/a.m,w:velocity,M:a.m*a.m,K,face:a.face,hinge:Vh,rest,peak:stress,plastic:plast,loss:diss,work,gap};
 }
 function swap(){const c=a;a=b;b=c}
 const L=round(time0/h),M=round(end/h);
 if(abs(L*h-time0)>1e-7||abs(M*h-end)>1e-7)throw Error('时间步不能覆盖全程');
 // 压折到位时一阶、二阶导数都连续归零。
 if(track)rows.push(row(-time0));
 for(let i=1;i<=L;i++){
   const x=i/L,q=d.q*x*x*x*(10+x*(-15+6*x)),v=30*d.q*x*x*S(1-x)/time0;
   pose(i===L?top:byQ(q),b);
   const next=v*b.m;
   diss+=.5*h*c*(velocity*velocity+next*next);
   velocity=next;K=.5*next*next;
   evaluate(true);swap();
   work=K+Vh+a.face+plast+diss;
   if(track)rows.push(row(i===L?0:(i-L)*h));
 }
 const start=row(0);
 function trial(dt){
   let mid=velocity;
   for(let i=0;i<32;i++){
     pose(a.s+dt*mid,b);
     const q=(velocity-.5*dt*evaluate(false))/(1+.5*c*dt);
     if(abs(q-mid)<5e-13){
       iterations=max(iterations,i+1);
       return 2*mid-velocity;
     }
     mid=q;
   }
   throw Error(d.name+' 未收敛，步长 '+dt);
 }
 function accept(dt,next){
   const mid=.5*(velocity+next);
   evaluate(true);diss+=dt*c*mid*mid;velocity=next;K=.5*next*next;
   swap();
 }
 let half=null,cross=null,minQ=d.q,maxQ=d.q,tail1=d.q,tail2=-d.q,maxVel=0,peakK=0;
 const halfS=byQ(.5*d.q);
 function segment(dt,time,split){
   const old=a.s;
   let next=trial(dt);
   if(split&&velocity*next<0&&abs(velocity)>1e-10&&abs(next)>1e-10){
     // 在转向点分步，避免漏去一个步长内先加载后卸载的塑性功。
     let l=0,r=dt;
     for(let i=0;i<35;i++){
       const m=.5*(l+r);
       if(velocity*trial(m)>0)l=m;else r=m;
     }
     const part=.5*(l+r);
     segment(part,time,false);
     if(abs(velocity)>1e-8)throw Error('转向根未定位');
     velocity=0;K=0;turns.push(row(time+part));
     segment(dt-part,time+part,false);
     return;
   }
   function passes(z){
     let l=0,r=dt;
     for(let j=0;j<35;j++){
       const m=.5*(l+r);trial(m);
       if(b.s>z)l=m;else r=m;
     }
     next=trial(dt);
     return time+.5*(l+r);
   }
   if(half===null&&old>halfS&&b.s<=halfS)half=passes(halfS);
   if(cross===null&&old>0&&b.s<=0)cross=passes(0);
   accept(dt,next);
   minQ=min(minQ,a.q);maxQ=max(maxQ,a.q);peakK=max(peakK,K);
   if(time+dt>=end-4){
     tail1=min(tail1,a.q);tail2=max(tail2,a.q);maxVel=max(maxVel,abs(velocity/a.m));
   }
 }
 for(let i=1;i<=M;i++){
   segment(h,(i-1)*h,true);
   const state=row(i*h);
   if(track)rows.push(state);
 }
 return {rows,start,finish:row(end),turns,half,cross,h,end,minQ,maxQ,peakK,err,tailSpan:tail2-tail1,maxVel,iterations,loading:time0,d,far:tab.far,memory};
}
function measure(){
 const mass=['移动量mm,固定角,折量,解析广义质量,逐带积分,相对差,对带宽的导数,低分辨率轴向积分相对差'];
 let e=0,mind=Infinity,high=0;
 for(let i=0;i<=120;i++){
   const mm=21.6*i/120;
   for(const far of [false,true]){
     const d=drawn(mm,far),Z=quadrature(d,128),x=widthOf(mm,far);
     for(let j=0;j<=16;j++){
       const q=qTop*j/16;
       const a=analyticM(q,x,lengthSpeed(q,128)),b=inertia(d,q,far,Z).M;
       const err=abs(a/b-1),D=4*(3*S(.085)-15*x*x+6.29*x+3*hVar*q*q)/S(1+q*q);
       const low=analyticM(q,x,lengthSpeed(q,64));
       const gap=abs(low/b-1);
       e=max(e,err);mind=min(mind,D);high=max(high,gap);
       mass.push(csv(mm,far?'远':'近',q,a,b,err,D,gap));
     }
   }
 }
 assert.ok(mind>0&&e<2e-13&&high<5e-6);
 check('质量随带宽变化.csv',mass);
 console.log('广义质量',mass.length-1,e,mind,high);
}
function maps(){
 const file=['移动量mm,近角两段消失c,近角四段减至两段c,远角两段消失c,远角四段减至两段c,外界限加密差,内界限加密差,外界限反射差,内界限反射差,外界限粗算差,内界限粗算差'];
 const a=mapData(128,96,forceTable(32,12)),b=mapData(256,192),c=mapData(512,256),
       d=mapData(512,256,smoothForce,true),g=mapData(1024,384,forceTable(80,32));
 const I=meet(qTouch,512,256),J=meet(qDip,512,256);
 let h=[0,0,0,0,0,0],pmax=[0,0],midmax=[0,0];
 for(let i=0;i<=120;i++){
   const m=c[i][0];
   for(const k of [1,2]){
      near(c[i][k],map[i][k],2e-10);near(c[i][k],d[120-i][k],1e-10);
      if(i)assert.ok(c[i][k]<c[i-1][k]&&d[i][k]>d[i-1][k]);
      const diffs=[c[i][k]-g[i][k],c[i][k]-b[i][k],c[i][k]-a[i][k]];
      diffs.forEach((v,j)=>h[2*j+k-1]=max(h[2*j+k-1],abs(v)));
   }
   file.push(csv(m,c[i][1],c[i][2],d[i][1],d[i][2],c[i][1]-g[i][1],c[i][2]-g[i][2],c[i][1]-d[120-i][1],c[i][2]-d[120-i][2],c[i][1]-a[i][1],c[i][2]-a[i][2]));
 }
 const checks=['移动量mm,区间分数,两段界限重算,两段插值差,四段界限重算,四段插值差,两段反求位置差mm,四段反求位置差mm'];
 for(let i=0;i<120;i++)for(const t of [.25,.5,.75]){
   const m=(i+t)*.18,C=[I.damp(widthOf(m)),J.damp(widthOf(m))],B=boundaryAt(map,m),Q=C.map((v,k)=>positionAt(map,v,k)-m);
   for(let k=0;k<2;k++){
     midmax[k]=max(midmax[k],abs(B[k]-C[k]));pmax[k]=max(pmax[k],abs(Q[k]));
   }
   checks.push(csv(m,t,C[0],B[0]-C[0],C[1],B[1]-C[1],Q[0],Q[1]));
 }
 console.log('各档临界阻尼',h,'插值差',midmax,'位置差',pmax);
 assert.ok(max(...h)<5e-6&&max(...midmax)<5e-6&&max(...pmax)<1e-4);
 check('阻尼界限.csv',file);check('界限插值.csv',checks);
 const u=I.mm(.38),v=J.mm(.08);
 console.log('反求界限',u,I.mm(.38,true),v,J.mm(.08,true));
 return [u,v];
}
function previous([m,n]){
 const list=['折线移动mm,固定角,c,沿折线分段,步长,折量表分段,首次最低折量,回转时刻,反向塑性功,时间法折量差,时间法时差,连续求积功差,几段,连续方法几段,累计能量差'];
 for(const [d,c]of [[0,0],[10.8,0],[21.6,0],[0,.38],[10.8,.38],[21.6,.38],[m-.01,.38],[m+.01,.38],[n-.01,.08],[n+.01,.08]]){
   for(const far of [false,true]){
     const reference=walk(d,c,far,480);
     for(const [N,step,R]of [[64,160,384],[128,320,384],[256,640,560],[512,1280,768]]){
       const g=drawn(d,far),tab=table(g,far,N,R);
       const o=solveMotion(tab,true,1/step,2,{c,loading:.125,track:false});
       const f=o.turns[0],k=contactBands(f.q).length,z=reference.rev.bands.length;
       const P=f.plastic-o.start.plastic;
       list.push(csv(d,far?'远':'近',c,N,1/step,R,f.q,f.t,P,f.q-reference.min,f.t-reference.t,P-reference.rev.work,k,z,o.err));
       if(N>=128)assert.equal(k,z);
       if(N===512)assert.ok(abs(f.q-reference.min)<2e-6&&abs(P-reference.rev.work)<4e-7);
     }
   }
 }
 check('逐带运动复查.csv',list);
 console.log('复查',list.length-1,'条件');
}
function main(){measure();previous(maps())}
main();
