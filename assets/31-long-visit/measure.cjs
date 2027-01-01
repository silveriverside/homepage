'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const raw=JSON.parse(html.split('const readings=')[1].split(';')[0]);
const core=html.split('<script id="count">')[1].split('</script>')[0];
const names='frames,applyRef,scanPaths,aggregate,blocks,steps,spans,ranges,standardPlan,keyOf,fits,longest,otherPhases,decompose,metric,kindOf,sideOf';
const {frames,applyRef,scanPaths,aggregate,blocks,steps,spans,ranges,standardPlan,keyOf,fits,longest,otherPhases,decompose,metric,kindOf,sideOf}=Function(core+'\nreturn {'+names+'}')();
const {tracks,refs}=frames(raw);applyRef(tracks,refs[0]);
const {min,max,abs}=Math;
const row=(...v)=>v.map(x=>x==null?'':typeof x==='number'?+x.toPrecision(13):x).join(',');
const ns=x=>x==null||x<0?'':x/10;
function store(name,table){
 const file=path.join(__dirname,name+'.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,table.join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').replaceAll('\r','').trim().split('\n');
  assert.equal(old.length,table.length);
  for(let i=0;i<old.length;i++){
    if(old[i]===table[i])continue;
    const a=old[i].split(','),b=table[i].split(',');
    assert.equal(a.length,b.length);
    for(let j=0;j<a.length;j++)if(a[j]!==b[j])assert.ok(a[j]&&b[j]&&abs(+a[j]-b[j])<1e-10,name+' 第'+(i+1)+'行 第'+(j+1)+'列');
  }
 }
 console.log(name,table.length-1);
}
const title='时段,指标,上限nm,窗宽ns,间隔ns';
const totals=[title+',记录号,相位ns,排除边界,段数,窗口数,有遗漏的窗口,各段跨度合计ns,全通过段数,部分遗漏段数,全遗漏段数,截在边界段数,段内越界点累计,补看后含多个长段,同相位全遗漏却有密集长段,按窗,按时长,按段,按段减按窗,最大一段的窗口比例,时长权重恒等式'];
const groups=[title+',记录内差别,记录组成差别,相位内差别,相位组成差别,总差别,短段数,只有一个窗的段数,仅一窗且有遗漏的段数,超过50窗的段数,超过50窗的起点数,超过50窗的遗漏窗数'];
const detail=[title+',记录号,相位ns,开始ns,末尾ns,左端不明,右端不明,窗数,遗漏窗数,份额,越界点数,首次越界ns,首次越界影响窗数,最早遗漏窗ns,首个通过窗ns,密集合格长段数,最长连续跨度ns,最长连续起点ns,峰值越界时刻ns'];
const anchors=['编号,记录号,选中段起点ns,锚点ns,相位ns,被直接采到,覆盖状态,开始ns,结束ns,窗口数,遗漏窗口'];
const views=['编号,记录号,相位ns,段起点ns,段终点ns,窗起点ns,窗终点ns,漏点数,漏点时刻ns'];
let num=0,extra=0,maxError=0,windows=0;
function check(x,y){
 const e=abs(x-y);assert.ok(e<1e-12);maxError=max(maxError,e);
}
function sample(id,s,e){
 if(!e)return;
 const t=tracks[e.k],g=blocks(t,e,s);
 for(const v of g)views.push(row(id,e.k+1,ns(e.phase),ns(e.a),ns(e.z),ns(v.i),ns(v.z),v.b,v.out.map(ns).join(' / ')));
 for(const {p,row:v,type}of otherPhases(tracks,s,e,e.first))anchors.push(row(id,e.k+1,ns(e.a),ns(e.first),ns(p),+(p===e.first%s.step),type,ns(v?.a),ns(v?.z),v?.n,v?.b));
 console.log(id,e.k+1,ns(e.phase),ns(e.a),ns(e.z),e.n,e.b,e.out,e.dense,ns(e.first));
}
for(const period of [0,1,2])for(const [key,eps] of [['r',-5],['r',0],['r',5],['d',0]])for(const span of spans)for(const step of steps){
 const s=scanPaths(tracks,{key,eps,span,step,period}),p=[period,key,s.u,ns(span),ns(step)];
 const {rows:r}=s,a=aggregate(r,span,step);num++;
 const w=decompose(r,'k',5,span,step),v=decompose(r,'phase',step,span,step),long=r.filter(e=>e.n>50);
 if(a.count){check(w[0]+w[1],a.gap);check(v[0]+v[1],a.gap)}
 groups.push(row(...p,...w,...v,a.gap,s.all.length-r.length,r.filter(e=>e.n===1).length,r.filter(e=>e.n===1&&e.b).length,long.length,metric(long,'n'),metric(long,'b')));
 const find=(k,phase,trim)=>{
   const R=r.filter(e=>fits(e,{k,phase,trim})),b=aggregate(R,span,step);
   if(b.count){
     const m=R.map(e=>e.f);
     check(b.expected,b.d);
     assert.ok(min(b.d,b.p,b.w)>=min(...m)-1e-12&&max(b.d,b.p,b.w)<=max(...m)+1e-12);
     if(step===1)assert.equal(b.b,0);
     if(step===span)check(b.w,b.d);
   }
   totals.push(row(...p,k<0?'':k+1,ns(phase),trim,b.count,b.n,b.b,b.D/10,b.none,b.mixed,b.every,b.cut,b.out,b.split,b.other,b.w,b.d,b.p,b.gap,b.share,b.expected));
 };
 for(const trim of [0,1]){
   for(let k=-1;k<5;k++)find(k,-1,trim);
   for(let phase=0;phase<step;phase++)find(-1,phase,trim);
 }
 for(const e of r){
   blocks(tracks[e.k],e,s);
   extra+=e.out;windows+=e.n;
   assert.equal(e.left,e.a-step<s.lo);assert.equal(e.right,e.z+step>s.hi);
   assert.equal(e.firstPass>=0,e.b<e.n);assert.equal(e.firstLoss>=0,e.b>0);
   detail.push(row(...p,e.k+1,ns(e.phase),ns(e.a),ns(e.z),+e.left,+e.right,e.n,e.b,e.f,e.out,ns(e.first),e.affected,ns(e.firstLoss),ns(e.firstPass),e.dense,ns(e.maxStreak),ns(e.streakA),ns(e.peak)));
 }
 const picked=keyOf(s)===keyOf(standardPlan);
 if(picked){
   assert.deepEqual([a.n,a.b],[4200,205]);
   sample(1,s,longest(r.filter(e=>e.flag===2)));
   sample(2,s,longest(r.filter(e=>e.out===1&&e.affected>1)));
   sample(3,s,longest(r.filter(e=>e.flag===2&&!e.left&&!e.right)));
   sample(4,s,r.find(e=>e.k===4&&e.a===1026));
 }
 if(key==='r'&&period===0&&step===5&&span===10&&eps===5)sample(5,s,longest(r.filter(e=>e.n===e.b&&e.dense)));
}
console.log('条件、窗口、逐段漏点、最大恒等误差',num,windows,extra,maxError);
for(const [name,table] of Object.entries({'加权汇总':totals,'分组与长度':groups,'每一段':detail,'锚点与相位':anchors,'五段逐窗':views}))store(name,table);
