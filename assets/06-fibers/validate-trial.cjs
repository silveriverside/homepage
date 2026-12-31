// 对每个结分别在起步、穿线、收口后松手，试拉一次并检查演示的缓存可以原样接回。
const {Trial}=require('./tie-trial.js')
const {Tying,at,distance}=require('./tie-physics.js')
const {ids,make}=require('./tie-plans.js')
const {minRatio}=require('./validate-physics.cjs')
const assert=require('node:assert/strict')
const {max,min,sin,PI}=Math
function check(id,levels){
  const p=make(id)
  p.weighted=process.argv.includes('--weight')
  const r=new Tying(p)
  const end=r.seek(r.total).p.slice()
  const row={id,peak:0,speed:0,gap:1,move:Infinity,contact:0}
  for(const v of levels){
    const k=Math.round(v*r.total),f=r.seek(k).p.slice(),b=new Trial(r,k),s=b.sim
    const handle=Math.floor(s.n*.38)
    assert.deepEqual(s.len,r.sim.len)
    assert.deepEqual(new Float32Array(s.p),f)
    let moved=0
    const aim=at(f,handle)
    for(let j=1;j<=420;j++){
      if(j===115)assert.ok(b.grab(handle,at(s.p,handle)))
      if(j>=115&&j<240){
        const dx=sin((j-115)*PI/125)
        b.grab(handle,[aim[0]+4*s.unit*dx,aim[1]+5*s.unit*dx,aim[2]+6*s.unit*dx])
      }
      if(j===240)b.drop()
      b.step()
      const q=b.solver.current
      row.peak=max(row.peak,q.peak)
      row.speed=max(row.speed,q.shift)
      moved=max(moved,distance(at(s.p,handle),aim)/s.unit)
      const report={ratio:1}
      if(s.collide(false,1,report))row.contact++
      row.gap=min(row.gap,report.ratio)
      if(j%30===0)row.gap=min(row.gap,minRatio(s))
      if(s.model.lines[0].closed)assert.deepEqual(s.p.slice(0,3),s.p.slice(-3))
    }
    row.move=min(row.move,moved)
    assert.deepEqual(r.seek(k).p,f)
    assert.deepEqual(r.seek(r.total).p,end)
    assert.deepEqual(new Float32Array(r.sim.p),end)
  }
  const text=JSON.stringify(row,(k,v)=>typeof v==='number'?Number(v.toFixed(5)):v)
  if(process.argv.includes('--json'))console.log(text)
  return row
}
const selected=process.argv.filter(v=>/^\d+$/.test(v)).map(x=>ids[Number(x)-1])
const levels=[0,.54,1]
const results=(selected.length?selected:ids).map(id=>check(id,levels))
for(const row of results){
  assert.ok(row.peak<.08&&row.speed<.4&&row.gap>.96&&row.move>.3,JSON.stringify(row))
}
console.log(results.length*levels.length,'次松手与交互试拉通过')
