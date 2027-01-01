'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {designs}=require('./fold.cjs');
const {grid}=require('./出轨迹.cjs');
const {counts,duties,trial}=require('./快门.cjs');
const name='逐帧核算.csv';
function check(n){
  const R=grid(n);
  let out=[],count=0;
  for(let id=0;id<4;id++)for(let unit of [0,1])for(let f of duties)for(let m of counts){
    const a=trial(R,id,m,f,unit);
    const {e,T,D,caught:c,strong:s,diff:d,later:l}=a;
    const [x,y]=d.witnesses.at(-1),length=d.witnesses.length-1;
    assert.equal(length,d.prefix?d.prefix-1:m);
    const res=d.cost(x,y,length);
    assert(res<=2*T);
    const arr=[c,s,...l];
    for(let {all,part} of arr)assert(part>=0&&part<=1+1e-12&&(!all||Math.abs(part-1)<1e-10));
    const fields=[designs[id].name,unit?'两点投影':'动作幅度',m,f/4,...arr.flatMap(h=>[h.part.toFixed(10),Number(h.all)]),
                d.single,d.prefix,length,x/D,y/D,(res/(2*T)).toFixed(9),d.nodes,d.maxBox];
    out.push(fields);
    count+=d.nodes;
  }
  return {out,count,R};
}
if(require.main===module){
  const h='纸样,信号,间隔数,快门占比,甲起步覆盖,甲起步全相位,甲严格覆盖,甲严格全相位,甲整段覆盖,甲整段全相位,乙整段覆盖,乙整段全相位,最早单张,最短前缀,仍可能混淆的张数,甲起拍比例,乙起拍比例,最大差除以两倍误差,分区数,最深层数';
  const p=check(1536),fine=check(3072),fmt=z=>z.map(a=>a.join(',')).join('\n');
  const csv=[h,fmt(p.out),''].join('\n');
  if(process.argv.includes('--write'))fs.writeFileSync(name,csv);
  assert.equal(fs.readFileSync(name,'utf8').replace(/\r/g,''),csv);
  console.log('组合与分区',p.out.length,p.count);
  let max=0,worst='',maxq=0,maxp=0,change=[];
  let by=[0,0,0,0,0];
  p.out.forEach((r,k)=>{
    let s=fine.out[k];
    for(let i=4;i<12;i+=2)if(Math.abs(r[i]-s[i])>max){max=Math.abs(r[i]-s[i]);worst=r.slice(0,4)+' 第 '+(i+1)+' 列'}
    if([5,7,9,11,12,13].some(j=>r[j]!==s[j]))change.push(r.slice(0,4));
    by[0]+=r[5];by[1]+=r[7];by[2]+=!r[12];by[3]+=!r[13];by[4]+=r[13]>0&&r[13]!==r[12];
  });
  p.R.forEach((t,i)=>t.forEach((q,j)=>q.run.forEach((row,k)=>{
    row.forEach((v,l)=>{
      const d=Math.abs(v-fine.R[i][j].run[2*k][l]);
      if(l<3)maxq=Math.max(maxq,d/1e11);else maxp=Math.max(maxp,d/1e8)
    })
  })));
  console.log({max,worst,maxq,maxp,change,by});
}
