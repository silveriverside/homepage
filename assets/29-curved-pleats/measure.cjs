'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const arg=process.argv.slice(2);
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,quadrature,inertia,table,solveMotion,flip}=
 Function(code+'\nreturn {designs,stripW,B,kH,cD,limit,wave,splitAt,angles,geometry,angleAt,frameAt,quadrature,inertia,table,solveMotion,flip}')();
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
// 先验证单道直折解析解，再测其他形状。内存中只需保存一个姿态族和两条时间轴。
const rows=['图样,固定边,折痕,长边分段,折量分段,时间步长,自由段时长,起始广义质量,压到顶广义质量,位移弧长,面弯曲能,折线弹性能,压折塑性功,压折耗散,外部功,首次到一半τ,首次过平τ,最低折量,第一次反转τ,转向次数,末折量,回程新增塑性功,末永久角均值(度),动能峰,最大能量差,末四单位折量范围,末四单位最大速度,最大求解迭代,能量差占总功,直折与解析解最大角差(度),最大角差出现时刻'];
const history=['图样,固定边,折痕,时间,折量,折量速度,广义质量,动能,面弯曲能,折线弹性能,塑性功,阻尼耗散,外部功,永久角均值(度),最大弹性转角(度),能量差'];
const pairs=['固定边,折痕,分段,折量分段,时间步长,甲一半时间,乙一半时间,乙用时除以甲,甲回程塑性,乙回程塑性,甲终点,乙终点,甲换边与乙轨迹最大差,乙换边与甲轨迹最大差'];
const controls=['图样,固定边,折痕,时间步长,长边分段,折量分段,相对基准的首次到一半时差,相对基准的最低折量差,回程新增塑性功之差,末折量之差,全时域最大折量差,发生时间'];
const all=new Map();
function measure(d,far,mem,N,R,h,tab){
 const T=64,s=solveMotion(tab,mem,h,T);
 const label=[d.name,far?'远':'近',mem?'弹塑性':'弹性'],u=s.start,v=s.finish;
 assert.ok(s.err<2e-8&&s.iterations<24);
 assert.ok(s.maxQ<=d.q+1e-7&&s.minQ>=-d.q-1e-7);
 let diff=0,tHit=0,pp=0,dp=0;
 const omega2=3*kH/(.34**3),w=sqrt(omega2-cD*cD/4);
 for(const r of s.rows){
   near(r.work,r.K+r.face+r.hinge+r.plastic+r.loss,3e-8);
   assert.ok(r.M>0&&r.plastic>=pp-1e-12&&r.loss>=dp-1e-12);
   assert.ok(r.K>=0&&r.face>=-1e-12&&r.hinge>=0);
   if(mem)assert.ok(r.peak<=limit+1e-10);
   else near(r.plastic,0,1e-12);
   pp=r.plastic;dp=r.loss;
   if(r.t>=0&&d.i===10&&!mem){
     const x=2*atan(d.q)*exp(-cD*r.t/2)*(cos(w*r.t)+cD/(2*w)*sin(w*r.t));
     const z=abs(2*atan(r.q)-x)*D;
     if(z>diff){diff=z;tHit=r.t}
   }
   if(R===384&&N===64&&h===1/160&&d.i<=2&&abs(round(r.t*20)-r.t*20)<1e-9){
     history.push(csv(...label,r.t,r.q,r.v,r.M,r.K,r.face,r.hinge,r.plastic,r.loss,r.work,r.rest*D,r.peak*D,r.gap));
   }
 }
 rows.push(csv(...label,N,R,h,T,tab.M0,tab.MP,tab.top,u.face,u.hinge,u.plastic,u.loss,u.work,s.half,s.cross,s.minQ,s.turns[0]?.t,
    s.turns.length,v.q,v.plastic-u.plastic,v.rest*D,s.peakK,s.err,s.tailSpan,s.maxVel,s.iterations,s.err/u.work,diff||null,tHit||null));
 if(d.i===10&&!mem){console.log('直折',N,R,h,'角度误差',diff);assert.ok(diff<.06)}
 return {...s,rows:Float64Array.from(s.rows,r=>r.q),diff,label,tab:null,dp:v.plastic-u.plastic,N,R};
}
function whole(a,b){
 let v=0,t=0;
 const step=max(a.h,b.h);
 for(let j=0;j<=round((a.end+a.loading)/step);j++){
   const e=abs(a.rows[round(j*step/a.h)]-b.rows[round(j*step/b.h)]);
   if(e>v){v=e;t=j*step-a.loading}
 }
 return [v,t];
}
const options=[[64,384,1/160],[64,384,1/80],[64,384,1/320],[128,384,1/160],[256,384,1/160],[64,768,1/160],[64,192,1/160]];
for(const [N,R,h]of options){
 for(const d of designs){
   if(N===256&&![0,1,2,7,8].includes(d.i))continue;
   for(const far of [false,true]){
     const tab=table(d,far,N,R);
     for(const mem of [false,true]){
       const val=measure(d,far,mem,N,R,h,tab);
       const key=[d.i,+far,+mem].join('-');
       if(h===1/160&&N===64&&R===384)all.set(key,val);
       const base=all.get(key);
       if(val!==base)controls.push(csv(...val.label,h,N,R,val.half==null||base.half==null?null:val.half-base.half,val.minQ-base.minQ,val.dp-base.dp,
          val.finish.q-base.finish.q,...whole(val,base)));
       if(d.i<3)all.set('this-'+key,val);
     }
   }
 }
 for(const far of [0,1])for(const mem of [0,1]){
   const get=(i,f=far)=>all.get('this-'+[i,f,mem].join('-'));
   const a=get(0),b=get(1),c=get(2);
   for(const k of ['face','hinge','plastic']){near(a.start[k],b.start[k],2e-11);near(c.start[k],b.start[k],2e-11)}
   const ac=whole(a,get(1,1-far))[0],bc=whole(b,get(0,1-far))[0];
   // 两边都报，不能仅看是否交换先后。
   near(ac,0,1e-7,'换边差');near(bc,0,1e-7,'换边差');near(whole(c,get(2,1-far))[0],0,1e-7);
   pairs.push(csv(far?'远':'近',mem?'弹塑性':'弹性',N,R,h,a.half,b.half,b.half/a.half,a.dp,b.dp,a.finish.q,b.finish.q,ac,bc));
 }
 console.log(N,R,h,'累计',rows.length-1,'条');
}
check('时间与能量.csv',rows);check('固定边.csv',pairs);check('步长与积分.csv',controls);check('七道折线.csv',history);
