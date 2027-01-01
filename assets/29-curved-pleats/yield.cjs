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
// 在已记录的 44 条回放上，用各处折角独立查找回程屈服。
// 与页面比较时只用角度阈值与原片线元累加，不借用页面的解析反解。
const raw=JSON.parse(html.split('const motionDB=')[1].split(';\n')[0]);
const part=html.split('// 回程中 θ')[1].split('const el=id=>')[0];
const {yieldMap,threshold}=Function(code+'\n// 回程中 θ'+part+'\nreturn {yieldMap,threshold}')();
const release=['图样,固定边,折量峰值,首次回程屈服界限上确界估计,首次回转时刻,全程最小折量,回程塑性功,按阈值判定的弧长比,直接求角的弧长比,比例差,每条折线的阈值取点数'];
const rx=['图样,固定边,采样点时刻,回放折量最低值,回放回程屈服弧长比,直接求角的弧长比,比例差,回程新增塑性功'];
const {sample,nfields}=Function(code+'\nreturn {sample,nfields}')();
const get=(s,t)=>sample(s,t);
function evaluate(d,q,n){
 let total=0,hit=0;
 for(let j=0;j<d.n;j++){
   const a=d.a[j];
   for(let i=0;i<n;i++){
     const p=wave(d,(i+.5)/n).p,w=hypot(1,a*p);
     const ang=z=>2*asin(w*z/hypot(z,a));
     const fixed=max(0,ang(d.q)-limit);
     total+=w;
     if(ang(q)-fixed<-limit)hit+=w;
   }
 }
 return hit/total;
}
let diff=0;
for(const d of designs){
 let onset=-Infinity;
 for(let i=0;i<=8192;i++){
   const p=wave(d,i/8192).p;
   for(const a of d.a)onset=max(onset,threshold(d,a,p));
 }
 for(const far of [false,true]){
   const m=raw.find(v=>v.d===d.i&&v.far===far&&v.memory);
   const data=new Float32Array(Uint8Array.from(Buffer.from(m.raw,'base64')).buffer);
   const key=[d.name,far?'远':'近'];
   const r=yieldMap(d),u=r(m.min),c=evaluate(d,m.min,32768);
   diff=max(diff,abs(c-u));
   assert.equal(m.min<onset-1e-6,m.additional>1e-12);
   release.push(csv(...key,d.q,onset,m.turn,m.min,m.additional,u,c,abs(c-u),4096));
   for(const t of [...new Set([0,.17,.39,.47,.6,.8,1,1.5,3,8,64,m.turn])]){
     if(t===null)continue;
     const s=get(data,t);
     let low=s.q;
     for(let i=0;i<data.length&&data[i]<=t;i+=nfields)if(data[i]>=0)low=min(low,data[i+1]);
     if(t>=m.turn&&abs(low-m.min)<1e-4)low=min(low,m.min);
     const f=r(low),g=evaluate(d,low,8192);
     diff=max(diff,abs(f-g));
     rx.push(csv(...key,t,low,f,g,abs(f-g),max(0,s.plastic-m.release)));
   }
 }
}
console.log('末值与时间抽样共',release.length+rx.length-2,'个，最大弧长比例差',diff);
assert.ok(diff<.0012);
check('回程屈服.csv',release);check('弧长抽查.csv',rx);
