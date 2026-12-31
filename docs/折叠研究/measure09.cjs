// 在仓库根目录执行 node docs/折叠研究/measure09.cjs。只读取旧版，不改变原求解器。
'use strict';
const {readFileSync,writeFileSync}=require('node:fs');
const {join}=require('node:path');
const assert=require('node:assert/strict');
const file=join(__dirname,'../../assets/09-fold-motion/index.html');
const src=readFileSync(file,'utf8').split('<script>')[1];
const {makeSheet,isLink,FRAMES}=Function(src.split('const sheetVS=')[0]+';return {makeSheet,isLink,FRAMES}')();
const names=JSON.parse(src.split('const cases=')[1].split(';')[0]).map(r=>r[0]);
const {sqrt,abs,max,min,hypot}=Math;
const diff=(a,i,j)=>[a[i]-a[j],a[i+1]-a[j+1],a[i+2]-a[j+2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const pct=x=>+(x*100).toFixed(4);
function frameMetric({sim:{x,base,uid},index}){
  const mesh=[],edges=[],seen=new Set();
  let area=0,skipped=0;
  for(let k=0;k<index.length;k+=3){
    const a=uid[index[k]],b=uid[index[k+1]],c=uid[index[k+2]];
    if(a===b||b===c||a===c){skipped++;continue}
    const p=diff(base,b,a),q=diff(base,c,a);
    const E=dot(p,p),F=dot(p,q),G=dot(q,q),D=E*G-F*F;
    if(D<=1e-18){skipped++;continue}
    const w=.5*sqrt(D);
    const quality=2*sqrt(3)*w/(E+G-F);
    mesh.push({a,b,c,E,F,G,D,w,quality});
    area+=w;
    for(let [i,j] of [[a,b],[b,c],[c,a]]){
      if(i>j)[i,j]=[j,i];
      const key=i*base.length+j;
      if(!seen.has(key)){seen.add(key);edges.push([i,j,hypot(...diff(base,i,j))])}
    }
  }
  const span=sqrt(edges.reduce((s,e)=>s+e[2]**2,0));
  const measure=()=>{
    let small=0,huge=0,big=0,ok=0,poor=0,worstQ=1,okPeak=0,peak=0,sign=0,rms=0,dilated=0,squeezed=0,aspect=0;
    for(const [i,j,l] of edges){
      const e=hypot(...diff(x,i,j))/l-1;
      if(abs(e)>peak){peak=abs(e);sign=e}
      rms+=(e*l)**2;
    }
    for(const {a,b,c,E,F,G,D,w,quality} of mesh){
      const p=diff(x,b,a),q=diff(x,c,a);
      const e=dot(p,p),f=dot(p,q),g=dot(q,q);
      // 主伸长比的平方是度量张量对 (g_t,g_0) 的两个广义特征值。
      const tr=(e*G+g*E-2*f*F)/D,det=max(0,(e*g-f*f)/D);
      const l=.5*(tr+sqrt(max(0,tr*tr-4*det)));
      const hi=sqrt(l),lo=l>1e-18?sqrt(det/l):0;
      const dev=max(abs(1-lo),abs(hi-1));
      if(dev>.05)small+=w;
      if(dev>.1)big+=w;
      if(dev>.2)huge+=w;
      if(quality<.1)poor+=w;
      else {if(dev>.1)ok+=w;okPeak=max(okPeak,dev)}
      if(dev>aspect)worstQ=quality;
      if(hi>1.1)dilated+=w;
      if(lo<.9)squeezed+=w;
      aspect=max(aspect,dev);
    }
    return {small:small/area,huge:huge/area,poor:poor/area,ok:ok/area,worstQ,okPeak,peak,sign,rms:sqrt(rms)/span,large:big/area,dilated:dilated/area,squeezed:squeezed/area,aspect};
  };
  return {measure,skipped,faces:mesh.length};
}
function audit(i,create=makeSheet){
  const m=create(i),{sim}=m,{measure,faces,skipped}=frameMetric(m);
  let rms=0,worst=0,when=0,sign=0,largest=0,at=0,last,angular=0,worstQ=0,okPeak=0;
  for(let k=0;k<=FRAMES;k++){
    if(k)sim.step();
    const r=measure(),own=sim.measure();
    assert.ok(Number.isFinite(r.large+r.aspect+r.peak+r.rms));
    assert.ok(abs(own.rms-r.rms)<1e-8&&abs(own.peak-r.peak)<1e-8,'独立统计和内建边长不一致 '+i);
    rms=max(rms,r.rms);
    if(r.peak>worst){when=k;worst=r.peak;sign=r.sign}
    if(r.large>largest){largest=r.large;at=k}
    if(r.aspect>angular){angular=r.aspect;worstQ=r.worstQ}
    okPeak=max(okPeak,r.okPeak);last=r;
  }
  if(isLink(i))assert.ok(worst<1e-9&&largest===0);
  return {编号:i+1,作品:names[i],三角形:faces,跳过:skipped,整体峰值:pct(rms),最偏边有符号:pct(sign),边峰步:worst<1e-9?0:when,超限面积峰值:pct(largest),面积峰步:at,末帧超限面积:pct(last.large),末帧过伸:pct(last.dilated),末帧过缩:pct(last.squeezed),末帧超过5:pct(last.small),末帧超过20:pct(last.huge),瘦三角面积:pct(last.poor),末帧超限且非瘦:pct(last.ok),主伸缩最大偏离:pct(angular),极值处质量:+worstQ.toFixed(7),非瘦主伸缩峰值:pct(okPeak)};
}
function checkKnown(){
 const base=[0,0,0,1,0,0,0,1,0],uid=[0,3,6];
 const run=x=>frameMetric({sim:{x,base,uid},index:[0,1,2]}).measure();
 assert.ok(run([2,-2,1,2,-2,2,1,-2,1]).aspect<1e-12);
 const simple=run([0,0,0,1,0,0,1,1,0]);
 assert.ok(abs(simple.aspect-(sqrt(5)-1)/2)<1e-12);
 assert.ok(simple.dilated===1&&simple.squeezed===1&&simple.large===1);
 const flat=run([0,0,0,1,0,0,0,0,0]);
 assert.ok(flat.aspect===1&&flat.squeezed===1);
}
if(require.main===module){
 checkKnown();
 const rows=names.map((_,i)=>audit(i));
 console.table(rows);
 const csv=[Object.keys(rows[0]),...rows.map(r=>Object.values(r))].map(r=>r.join(',')).join('\n')+'\n';
 const target=join(__dirname,'09-基线.csv');
 if(process.argv.includes('--save'))writeFileSync(target,csv);
 else assert.equal(readFileSync(target,'utf8').replace(/\r/g,''),csv);
}
module.exports={audit,frameMetric,makeSheet,names,FRAMES};
