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
const {columns,nfields,order,density,compact,sample}=Function(code+'\nreturn {columns,nfields,order,density,compact,sample}')();
const cache=arg.find(s=>s.startsWith('--cache='))?.slice(8);
const disk=html.includes('const motionDB=[')?JSON.parse(html.split('const motionDB=')[1].split(';\n')[0]):null;
const checkSamples=['图样,固定边,折痕,长边积分分段,时间步长,求解姿态数,回放关键帧,所有计算步折量最大误差,速度最大误差,能量各项最大误差占驱动功,能量收支最大差,首次一半时间差,首次过平时差,全域插值最大折量超限,方向运动角的最大误差(度)'];
const library=[];
const normal=fs.readFileSync(path.join(__dirname,'时间与能量.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
for(const d of designs){
 for(const far of [false,true]){
   const N=density(d),tab=table(d,far,N,384);
   for(const memory of [false,true]){
     const i=order(d.i,far,memory),s=solveMotion(tab,memory,1/160),base=compact(s);
     assert.equal(i,library.length);
     const meta={i,d:d.i,far,memory,half:s.half,cross:s.cross,turn:s.turns[0]?.t??null,
       min:s.minQ,top:s.start.work,release:s.start.plastic,additional:s.finish.plastic-s.start.plastic,
       rise:s.finish.q,peak:s.peakK,range:s.tailSpan,err:s.err,
       raw:Buffer.from(base.buffer).toString('base64')};
     const v=normal.find(r=>r[0]===d.name&&r[1]===(far?'远':'近')&&r[2]===(memory?'弹塑性':'弹性')&&+r[3]===N&&+r[4]===384&&+r[5]===1/160);
     assert.ok(v,'缺少基准数据');
     near(+v[20],s.finish.q,2e-7);near(+v[21],meta.additional,2e-7);
     if(s.half===null)assert.equal(v[15],'');else near(+v[15],s.half,1e-7);
     library.push(meta);
     let data=base;
     if(!arg.includes('--write')){
       const b=disk[i];
       assert.equal(b.i,i);
       for(const name of ['half','cross','turn','min','top','release','additional','rise','peak','range'])near(b[name],meta[name],2e-7);
       const bytes=Uint8Array.from(Buffer.from(b.raw,'base64'));
       data=new Float32Array(bytes.buffer);
     }
     let q=0,vel=0,en=0,defect=0,over=0,phi=0;
     for(const r of s.rows){
       const z=sample(data,r.t);
       q=max(q,abs(z.q-r.q));vel=max(vel,abs(z.v-r.v));
       for(let k of ['K','hinge','face','plastic','loss','work'])en=max(en,abs(r[k]-z[k])/meta.top);
       defect=max(defect,abs(z.gap));
       for(let a of d.a)phi=max(phi,abs(2*atan(z.q/a)-2*atan(r.q/a))*D);
     }
     // 每段 Hermite 插值的一阶导数是二次多项式，两个内部驻点都要检查。
     for(let k=0;k<data.length-nfields;k+=nfields){
       const i=k+nfields,y=data[k+1],z=data[i+1],h=data[i]-data[k];
       const a=data[k+2]*h,b=data[i+2]*h;
       const A=3*(2*(y-z)+a+b),B=2*(3*(z-y)-2*a-b),C=a;
       const disc=sqrt(B*B-4*A*C);
       for(const u of [0,1,(-B+disc)/(2*A),(-B-disc)/(2*A),A===0?-C/B:NaN]){
         if(u>=0&&u<=1)over=max(over,abs(sample(data,data[k]+u*h).q)-d.q);
       }
     }
     function compare(x,y){
       if(x===null)return null;
       let l=x-s.h,r=x+s.h;
       assert.ok(sample(data,l).q>=y&&sample(data,r).q<=y);
       for(let j=0;j<40;j++){const m=.5*(l+r);if(sample(data,m).q>y)l=m;else r=m}
       return (l+r)*.5-x;
     }
     const dt=compare(s.half,d.q*.5),dc=compare(s.cross,0);
     assert.ok(q<1.4e-5&&vel<.0019&&en<.00015&&defect<2e-6&&over<1e-5);
     checkSamples.push(csv(d.name,far?'远':'近',memory?'弹塑性':'弹性',N,s.h,s.rows.length,data.length/nfields,q,vel,en,defect,dt,dc,over,phi));
   }
 }
 console.log(d.name,'回放通过',library.at(-1).raw.length);
}
check('回放误差.csv',checkSamples);
if(arg.includes('--write')){
 if(!cache)throw Error('请指定回放数据输出文件 --cache=...');
 fs.writeFileSync(cache,JSON.stringify(library));
}
