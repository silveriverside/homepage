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

// 逐时检查独立于动能曲线相接。相邻时间用质量弧长速度与角度的变换。
const events=['移动量mm,速度阻尼,外界限,内界限,段数,最低折量,回转时刻,两端触及时刻,内段触及时刻,每道折痕已屈服弧长比,每道弧长mm,回程七道塑性功,黏性耗散,峰值塑性增量度,外端长边投影mm,中央未屈服间隔投影mm,动能最高,起点质量,回转点质量,累积能量差'];
const checks=['移动量mm,速度阻尼,步长,步数,最低折量,与加密折量差,时间差,连续弧长比差,新增功差,最大能量差,触及端点时差,内部触及时差,时间中点插值折量差,换角折量差,换角时差,理论区域'];
const hi=meet(qTouch,512,256),lo=meet(qDip,512,256);
let tc=0,mq=0,mt=0,mp=0,ma=0,mk=0,mf=0,ms=0,w=0,r1=0,r2=0;
function run(mm,c){
 const [a,b]=boundaryAt(map,mm),ref=walk(mm,c,false,640),g=ref.rev;
 const count=c<b?4:c<a?2:0;
 const width=g.bands.length===4?(g.bands[2][0]-g.bands[1][1])*180:null;
 if(abs(a-c)>2e-6&&abs(b-c)>2e-6)assert.equal(count,g.bands.length);
 if(c===0){near(g.q,qFree,3e-10);near(width,3.867866587,1e-5)}
 if(g.bands.length===4)assert.ok(width>3.8678);
 if(g.bands.length===2)assert.ok(g.bands[0][1]<.12);
 events.push(csv(mm,c,a,b,g.bands.length,ref.min,ref.t,ref.first,ref.inside,g.fraction,180*g.length,g.work,ref.D,g.peak*D,g.bands.length?g.bands[0][1]*180:0,width,ref.peak,ref.rows[0].M,ref.rows.at(-1).M,ref.err));
 const reflected=walk(21.6-mm,c,true,160);
 for(const m of [80,160,320]){
   const q=walk(mm,c,false,m),n=q.rows.length;
   assert.ok(q.rows.every((r,j,a)=>!j||r.q<=a[j-1].q&&r.D>=a[j-1].D&&r.w<=0));
   let dq=0;
   for(let i=1;i<q.rows.length;i++){
     const t=.5*(q.rows[i].t+q.rows[i-1].t),r=atTime(q,t),z=atTime(ref,t);
     dq=max(dq,abs(r.q-z.q));
   }
   const times=(t,u)=>t===null||u===null?null:t-u;
   const t1=times(q.first,ref.first),t2=times(q.inside,ref.inside);
   const rev=q.rev;
   checks.push(csv(mm,c,q.dt,n-1,q.min,q.min-ref.min,q.t-ref.t,rev.fraction-g.fraction,rev.work-g.work,q.err,t1,t2,dq,
    m===160?q.min-reflected.min:null,m===160?q.t-reflected.t:null,count));
   if(m===160){
     mq=max(mq,abs(q.min-ref.min));mt=max(mt,abs(q.t-ref.t));mp=max(mp,abs(rev.work-g.work));ma=max(ma,abs(rev.fraction-g.fraction));
     mk=max(mk,q.err);mf=max(mf,abs(q.min-reflected.min));ms=max(ms,abs(q.t-reflected.t));
     w=max(w,dq);r1=max(r1,abs(t1||0));r2=max(r2,abs(t2||0));
     near(q.min,ref.min,3e-8);near(q.t,ref.t,1.2e-6);
   }
 }
 tc++;
}
for(let j=0;j<=12;j++)for(const drag of [0,.04,.07,.1,.16,.25,.35,.38,.55,.9,1.3,1.5])run(1.8*j,drag);
for(const [c,cut]of [[.38,hi],[.08,lo]]){
 const d=cut.mm(c);
 for(const delta of [-.5,-.1,-.01,-.001,.001,.01,.1,.5])run(d+delta,c);
}
console.log('时间法',tc,{mq,mt,mp,ma,mk,mf,ms,w,r1,r2});
check('第一次回转.csv',events);check('时间法复核.csv',checks);
const cuts=['移动mm,判定位置,临界阻尼,时间法折量,界限折量,差,动能上支,动能下支,临界阻尼减0.00001时位置差,临界阻尼加0.00001时位置差'];
let err1=0,err2=0,minDev=1;
for(const [i,cut,target]of [[1,hi,qTouch],[2,lo,qDip]])for(const r of map){
 const mm=r[0],c=r[i],g=walk(mm,c,false,160),a=walk(mm,c-.00001,false,80),b=walk(mm,c+.00001,false,80);
 const x=widthOf(mm);
 cut.set(x);
 const U=cut.hi.run(c),V=cut.lo.run(c);
 assert.ok(a.min<target&&b.min>target);
 assert.ok(g.min>=qFree-1e-7);near(g.min,target,3e-8);
 err1=max(err1,abs(g.min-target));err2=max(err2,abs(U-V));minDev=min(minDev,target-a.min,b.min-target);
 cuts.push(csv(mm,i===1?'两端':'内部',c,g.min,target,g.min-target,U,V,a.min-target,b.min-target));
}
console.log('界限独立核对',cuts.length-1,err1,err2,minDev);
check('界限双向检验.csv',cuts);
