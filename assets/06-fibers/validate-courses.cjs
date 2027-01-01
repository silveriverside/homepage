// node validate-courses.cjs [--csv]。每种中针行程正常接织一次，第二次只在后一行撤去三针。
'use strict'
const assert=require('node:assert/strict')
const F=require('./formation.js'),C=require('./courses.js')
const {minRatio}=require('./validate-physics.cjs')
const {needleClearance}=require('./validate-formation.cjs')
const sweep=require('./validate-motion.cjs')
const {abs,min,max,hypot,round}=Math
const mark=q=>q.map(t=>t.length===2&&t[0].dir===-t[1].dir?1:0)
const data=[]
function run(id,withdraw,prior){
  const plan=C.make(id),r=F.start(plan,{cache:true,noNeedle:withdraw}),s=r.sim
  const lines=plan.model.lines,[left,held,right,red,blue]=lines
  const base=s.len.slice(),before=r.frames[0]
  const original=F.start(F.make(id))
  const swept=sweep.create(s)
  const end1=round(plan.start*120)
  const active=[1,id==='course'?1:0,1],hold=id!=='course'
  let prev=before,rods=r.tools.bars
  const first=[]
  let high=0,shift=0,dist=1,tool=1,whole=0
  let oldCount=0,newCount=0
  for(let k=0;k<=r.total;k++){
    if(k)r.step()
    const f=r.current,p=f.p,bars=r.tools.bars
    if(k<=end1){
      if(k)original.step()
      assert.deepEqual(p.subarray(0,blue.start*3),original.current.p,'第一行发生变化 '+k)
    }
    if(withdraw&&k<plan.secondStep)assert.deepEqual(p,prior.frames[k].p,'撤针之前已有差异 '+k)
    const {before:old,after,keep}=plan.chart(p)
    const redPairs=mark(old)
    assert.ok(F.pairs(old)>=oldCount,'已接好的旧圈发生脱落 '+k)
    oldCount=F.pairs(old)
    if(k>=end1)assert.deepEqual(redPairs,active,'上一行开口丢失 '+k)
    const cuts=plan.cuts(p,k)
    if(k>=plan.secondStep){
      const pairs=F.pairs(cuts)
      if(withdraw){
        assert.equal(pairs,0)
        assert.ok(bars.every(o=>o.id==='rail'))
      }
      assert.ok(pairs>=newCount,'第二行退套 '+k)
      newCount=pairs
      for(const [j,c] of cuts.entries())if(mark([c])[0]&&!first[j])first[j]=k
    }
    const driven=r.grips.all.slice(0,r.grips.count).map(g=>g.i+g.v)
    assert.deepEqual(driven.filter(i=>i>=blue.start),[blue.start,blue.stop-1])
    if(k<=end1)assert.deepEqual(driven.filter(i=>i>=red.start&&i<red.stop),[red.start,red.stop-1])
    if(k===end1||k===plan.secondStep-1){
      assert.deepEqual(F.contents(plan,p,plan.rig(k/120)),[0,+hold,0,+(id!=='miss'),0])
    }
    const d=s.capture(),t={ratio:1}
    r.tools.project(s,t)
    if(k%8===0||k===r.total){
      const v=minRatio(s)
      assert.ok(abs(v-d.ratio)<.0001)
      dist=min(dist,v);tool=min(tool,needleClearance(s,bars))
    }
    dist=min(dist,d.ratio);tool=min(tool,t.ratio)
    high=max(high,f.peak)
    if(k)shift=max(shift,f.shift)
    if(k)swept.check(prev.p,p,rods,bars,k)
    for(const l of lines){
      let len=0,rest=0
      for(let i=l.start;i<l.stop-1;i++){
        const j=3*i
        len+=hypot(p[j]-p[j+3],p[j+1]-p[j+4],p[j+2]-p[j+5]);rest+=s.len[i]
      }
      whole=max(whole,abs(len/rest-1))
    }
    prev=f;rods=bars
  }
  assert.deepEqual(s.len,base)
  assert.ok(high<.04&&shift<.24&&dist>.99&&tool>.99&&whole<.02,JSON.stringify({high,shift,dist,tool,whole}))
  const p=prev.p,state=plan.rig(plan.seconds),r2=plan.chart(p)
  const check=plan.cuts(p,r.total)
  const sum=id==='tuck'?4:3
  assert.deepEqual(mark(r2.after),withdraw?[0,0,0]:[1,id==='miss'?0:1,1])
  assert.deepEqual(mark([r2.keep]),[+(hold&&!withdraw)])
  assert.ok(check.every(q=>q.length===(withdraw?0:2)))
  for(const x of [left,right])assert.equal(F.passages(p,x,blue).length,0)
  if(!withdraw){
    // 第二行先后形成三个相邻线弯。集圈时同一弯穿过两层，材料序号区间相嵌。
    for(const row of check)assert.deepEqual(row.map(a=>a.dir),[1,-1])
    assert.ok(check[0][1].at<check[1][0].at&&check.at(-2)[1].at<check.at(-1)[0].at)
    if(id==='tuck'){
      const [b,c]=check.slice(1,3).sort((x,y)=>x[0].at-y[0].at)
      assert.ok(b[0].at<c[0].at&&b[1].at>c[1].at)
    }
    for(const j of [0,1,2])assert.deepEqual(F.contents(plan,p,state,j),[0,0,0,0,1])
    assert.equal(newCount,sum)
  }else assert.equal(newCount,0)
  const a=swept.data
  const out=[plan.lesson.name,withdraw?'第二行撤针':'连续两行',s.n,r.total,oldCount,newCount,
    first.length?first.map(k=>(k/120).toFixed(3)).join(' / '):'无',
    (100*high).toFixed(4),(100*whole).toFixed(4),shift.toFixed(6),dist.toFixed(6),tool.toFixed(6),a.margin,a.pairs,a.withTool]
  data.push(out);console.log(out.join('  '))
  return r
}
for(const id of ['course','miss','tuck'])run(id,true,run(id,false))
if(process.argv.includes('--csv')){
  const cols='动作,条件,材料点,时间步,第一行穿圈数,第二行穿圈数,第二行按圈口首次穿过秒,最大段应变%,最大总长变化%,最大步移与直径比,线芯间距比,工具间距比,步间中心线分隔下界与最小直径比,步间纱纱线段对,步间纱针线段对'
  require('node:fs').writeFileSync(require('node:path').join(__dirname,'接织复算.csv'),'\ufeff'+cols+'\n'+data.map(x=>x.join(',')).join('\n')+'\n')
}
console.log('接织的原行程与撤针对照共 '+data.length+' 组通过')