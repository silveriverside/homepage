/* 离线复算。node validate-formation.cjs --csv
   读数只对这一组空间比例和轨迹成立。检查程序不从成品样本读取目标形状。 */
'use strict'
const assert=require('node:assert/strict')
const F=require('./formation.js')
const {STEP}=require('./tie-physics.js')
const {minRatio}=require('./validate-physics.cjs')
const {min,max,abs,PI,hypot}=Math
const f=(x,k=6)=>x.toFixed(k)
function needleClearance(s,bars){
  // 独立距离核对。固定工具轴上的位置，在纱线线段上求投影。沿半径渐变的工具轴作一维凸搜索。
  // 碰针的线为等半径。纺纱盘是握持件，不计入针具距离。
  let ratio=1
  for(const {points,r,radii,id} of bars){
    if(id==='disc')continue
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j],r0=radii?radii[j-1]:r,r1=radii?radii[j]:r
      const vx=b[0]-a[0],vy=b[1]-a[1],vz=b[2]-a[2],R=max(r0,r1)
      const p=s.p
      for(const i of s.segments){
        let skip=false
        const m=i*3,h=s.r[i]
        for(let d=0;d<3;d++)if(max(p[m+d],p[m+3+d])+h<min(a[d],b[d])-R||
          min(p[m+d],p[m+3+d])-h>max(a[d],b[d])+R){skip=true;break}
        if(skip)continue
        const ux=p[m+3]-p[m],uy=p[m+4]-p[m+1],uz=p[m+5]-p[m+2]
        const uu=ux*ux+uy*uy+uz*uz
        function gap(v){
          const x=a[0]+vx*v-p[m],y=a[1]+vy*v-p[m+1],z=a[2]+vz*v-p[m+2]
          const u=min(1,max(0,(x*ux+y*uy+z*uz)/uu))
          const t=h+r0+(r1-r0)*v,d=hypot(x-u*ux,y-u*uy,z-u*uz)
          ratio=min(ratio,d/t)
          return d-t
        }
        let lo=0,hi=1
        gap(0);gap(1)
        for(let k=0;k<32;k++){
          const t=(hi-lo)/3
          if(gap(lo+t)<gap(hi-t))hi-=t
          else lo+=t
        }
      }
    }
  }
  return ratio
}
const sweepTotal={pairs:0,withTool:0}
function check(id,options={}){
  const plan=F.make(id,options),run=F.start(plan,{...options,cache:true}),s=run.sim
  const {lines}=plan.model,l=lines[0],aux=lines[1],working=lines.at(-1),n=s.n,rest=s.len.slice()
  const info=[plan.lesson.name,run.noNeedle?'撤针':plan.turns?(plan.turns<0?'S':'Z')+abs(plan.turns):'原行程',n,run.total]
  let peak=0,shift=0,total=0,dist=1,tool=1,extra='',start,draw
  const first=Array(plan.gateCount).fill(-1)
  const length=lines.map(a=>rest.slice(a.start,a.stop-1).reduce((x,y)=>x+y))
  const sweep=process.argv.includes('--sweep')?require('./validate-motion.cjs').create(s):null
  let prior=run.tools.bars
  let prevPairs=0
  for(let k=0;k<=run.total;k++){
    if(k)run.step()
    const {p}=s,rec=run.current
    assert.equal(p.length,n*3)
    assert.equal(rec.step,k)
    if(k&&sweep)sweep.check(run.frames[k-1].p,rec.p,prior,run.tools.bars,k)
    prior=run.tools.bars
    const r=s.capture(),b={ratio:1}
    run.tools.project(s,b)
    if(k%8===0||k===run.total){
      const indep=minRatio(s)
      assert.ok(abs(indep-r.ratio)<.0001,id+' 线芯距离候选与独立计算不符')
      dist=min(dist,indep)
      tool=min(tool,needleClearance(s,run.tools.bars))
    }
    dist=min(dist,r.ratio)
    tool=min(tool,b.ratio)
    if(k)shift=max(shift,rec.shift)
    peak=max(peak,rec.peak)
    for(let i=0;i<lines.length;i++){
      let L=0
      for(let j=lines[i].start*3;j<(lines[i].stop-1)*3;j+=3)L+=hypot(p[j+3]-p[j],p[j+4]-p[j+1],p[j+5]-p[j+2])
      total=max(total,abs(L/length[i]-1))
    }
    if(plan.gateCount){
      const ends=run.grips.all.slice(0,run.grips.count).filter(g=>g.i>=working.start)
      assert.deepEqual(ends.map(g=>g.i+g.v),[working.start,working.stop-1])
      const cuts=F.gates(plan,p),paired=F.pairs(cuts)
      if(run.noNeedle||k===0)assert.equal(paired,0)
      if(!run.noNeedle){
        cuts.forEach((c,j)=>{
          if(F.pairs([c])&&first[j]===-1)first[j]=k
        })
        if(paired<prevPairs)throw Error(id+' 开口处成对穿越在第 '+k+' 步丢失')
        prevPairs=paired
      }
    }
    if(id==='draft'){
      if(!k)start=F.overlap(plan,p)
      if(k===360)draw=F.overlap(plan,p)
    }
  }
  const p=s.p
  assert.deepEqual(rest,s.len)
  assert.ok(peak<.06&&shift<.25&&total<.025&&dist>.97&&tool>.99,[id,options,peak,shift,total,dist,tool].join(' '))
  assert.deepEqual(run.seek(run.total-2),run.frames[run.total-2])
  assert.deepEqual(run.seek(run.total).p,new Float32Array(p))
  if(plan.gateCount){
    const cuts=F.gates(plan,p)
    assert.equal(F.pairs(cuts),run.noNeedle?0:plan.gateCount-(plan.hold?1:0))
    assert.ok(cuts.every((c,j)=>c.length===(run.noNeedle||plan.hold&&j===1?0:2)))
    if(!run.noNeedle){
      let prev=null,when=0
      for(const [j,c] of cuts.entries()){
        if(!c.length)continue
        assert.equal(c[0].dir,['knit','k2tog'].includes(id)?-1:1)
        assert.ok(c[0].at<c[1].at-1)
        assert.ok(first[j]>when)
        if(prev){
          if(plan.bed)assert.ok(c[0].at>prev[1].at,id+' 相邻针位应当取同一根纱的不同线弯')
          else assert.ok(c[0].at>prev[0].at&&c[1].at<prev[1].at,id+' 线弯进出次序异常')
        }
        prev=c;when=first[j]
      }
      extra='先后穿过 '+first.map(q=>q<0?'留圈':f(q*STEP,3)).join(' / ')+' 秒'
      if(plan.bed){
        const a=id==='miss'?[0,1,0,0]:id==='tuck'?[0,1,0,1]:[0,0,0,1]
        for(let k=run.total-100;k<=run.total;k+=4){
          const r=plan.rig(k*STEP)
          for(const j of [0,1,2]){
            const held=F.contents(plan,run.frames[k].p,r,j)
            assert.deepEqual(held,j===1?a:[0,0,0,1],id+' 第 '+k+' 步第 '+(j+1)+' 针钩内的材料')
          }
        }
        extra+=id==='miss'?' 中钩仅有旧圈':id==='tuck'?' 中钩旧圈与新纱同在':' 三钩各留一新圈'
      }
      if(['knit','purl','k2tog'].includes(id)){
        const tip=plan.rig(plan.seconds).tools[0].points.at(-1)
        for(const a of lines.slice(0,-1))for(let i=a.start;i<a.stop;i++)assert.ok(p[3*i+2]>tip[2]+.25)
      }
    }else extra='各旧圈均无穿越'
  }
  if(id==='cast'||id==='yo'){
    const a=F.around(p,l)
    assert.ok(id==='cast'?a>1&&a<1.16:a<-.85&&a>-1.06)
    assert.equal(run.grips.count,2)
    extra='沿针轴累计方位 '+f(a,3)+' 圈'
  }
  if(id==='bind'){
    assert.equal(F.passages(run.frames[0].p,l,aux).length,0)
    assert.equal(F.pairs([F.passages(p,l,aux)]),1)
    for(let i=l.start;i<l.stop;i++)assert.ok(p[i*3+1]<-.78)
    extra='青圈越过针尖后红圈两腿穿过'
  }
  if(plan.turns&&id!=='draft'){
    const turns=lines.map((a,i)=>F.angle(p,a,lines[(i+1)%lines.length]))
    assert.ok(turns.every(t=>abs(t-plan.turns)<.04))
    assert.equal(run.grips.count,lines.length*2)
    extra='相对卷数 '+turns.map(t=>f(t,3)).join(' / ')
  }
  if(id==='draft'){
    assert.ok(abs(start-draw-1.4)<.015)
    const lower=lines.filter((_,i)=>i%2).map(a=>F.angle(p,a))
    const upper=lines.filter((_,i)=>!(i%2)).map(a=>F.angle(p,a))
    assert.ok(lower.every(v=>abs(v-plan.turns)<.06)&&upper.every(v=>abs(v)<abs(plan.turns)*.85))
    extra='平均搭接 '+[start,draw,F.overlap(plan,p)].map(v=>f(v,3)).join(' / ')
  }
  const row=[...info,f(peak*100,4),f(total*100,4),f(shift),f(dist),f(tool),extra]
  if(sweep)for(const k in sweepTotal)sweepTotal[k]+=sweep.data[k]
  console.log(row.join('  '))
  return row
}
module.exports={needleClearance}
if(require.main===module){
  const all=[]
  for(const it of F.lessons){
    if(!it.opts.turns){
      all.push(check(it.id))
      if(F.make(it.id).gateCount)all.push(check(it.id,{noNeedle:true}))
    }else for(const direction of [-1,1]){
      for(const turns of it.id==='draft'?[1.4]:[1.5,2.5,3])all.push(check(it.id,{direction,turns}))
    }
  }
  if(process.argv.includes('--csv')){
    const cols='动作,条件,材料点,求解步,最大段应变%,单根总长最大变化%,最大步移与直径比,线芯最小间距比,工具最小间距比,末态或首次穿越'
    require('node:fs').writeFileSync(require('node:path').join(__dirname,'成圈复算.csv'),'\ufeff'+cols+'\n'+all.map(a=>a.join(',')).join('\n')+'\n')
  }
  if(sweepTotal.pairs)console.log('步间检查',JSON.stringify(sweepTotal))
  console.log('通过 '+all.length+' 组，共 '+all.reduce((a,b)=>a+b[3],0)+' 步。')
}