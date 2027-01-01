// 保留正面颜色和执针次序两份独立检查，另按三维折线重算腿与旧圈头的前后顺序。
const assert=require('node:assert/strict')
const S=require('./swatch-core.js')
const {Simulation}=require('./mechanics.js')
const {knit}=require('./validate-textiles.cjs')
const {minRatio}=require('./validate-physics.cjs')
const {abs,max,min}=Math
let seed=165831049
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)>>>8)/16777216
const large=process.argv.includes('--full')
let samples=0,pairs=0,bent=0,ratio=1,worst=0,gap=Infinity,motion=0
function check(q,exercise=false){
  const {rows,cols}=q
  const code=S.encode(q)
  assert.deepEqual(S.decode('#'+code),q)
  for(const key of ['invert','mirror','turn','back']){
    assert.deepEqual(S.transform(S.transform(q,key),key),q)
  }
  assert.equal(S.size(q,6,6).cells[5],q.cells[cols-1])
  const {ordered,positions}=S.knitMap(q)
  assert.equal(ordered.length,cols*rows)
  const m=S.make(q),a=m.lines[0],s=new Simulation(m)
  assert.equal(m.lines.length,1)
  assert.equal(m.knit.chart.map(c=>c.join('')).join(''),q.cells)
  assert.ok(a.points[0][0]>a.points[1][0])
  assert.equal(Math.sign(a.points.at(-1)[0]),rows%2?-1:1)
  for(let j=0;j<rows;j++){
    const src=q.cells.slice(cols*j,cols*(j+1))
    const {steps,groups}=S.pass(q,j)
    const hands=j%2?src.replace(/[KP]/g,x=>x==='K'?'P':'K'):[...src].reverse().join('')
    assert.equal(steps.map(t=>t.work).join(''),hands)
    assert.equal(groups.map(t=>t.work.repeat(t.count)).join(''),hands)
    for(let i=0;i<cols;i++){
      const k=j*cols+i,st=m.knit.stitches[k],u=ordered[k],c=a.cues[k]
      assert.equal(positions[u.i],k)
      assert.equal(st.c,j%2?i:cols-i-1)
      assert.equal(st.c,u.x);assert.equal(st.type,u.type)
      assert.equal(c.c,u.x);assert.equal(c.j,u.y)
      assert.equal(c.type,u.type);assert.equal(c.i,st.i)
      if(k)assert.ok(c.i>a.cues[k-1].i)
    }
  }
  const touch=knit(s,true)
  assert.equal(touch.count,cols*(rows-1))
  pairs+=touch.count;gap=min(gap,touch.minGap);samples++
  const begin=minRatio(s)
  assert.ok(begin>=.99,code+' 初始距离不足 '+begin);ratio=min(ratio,begin)
  if(exercise){
    const {p}=s,i=m.knit.stitches[Math.floor(rows*cols*.5)].legs[0],grip=Array.from(p.slice(i*3,i*3+3))
    s.setLoad(1,0)
    for(let j=0;j<216;j++){
      if(j===36)s.pluck(i,[0,.6,.8])
      if(j===62)s.setLoad(0,0)
      if(j>=89&&j<148)s.pull(i,[grip[0]+.11,grip[1]-.32,grip[2]+min(1.25,(j-89)*.06)])
      if(j===148)s.release()
      s.step()
      if(j%6===5){
        const report=s.capture()
        worst=max(worst,report.peak)
        ratio=min(ratio,report.ratio)
        assert.ok(report.ratio>.95&&report.peak<.13,code+' 第 '+j+' 步 '+JSON.stringify(report))
      }
      if(j===130)motion=max(motion,abs(p[i*3+2]-grip[2]))
    }
    assert.ok(s.p.every(Number.isFinite));bent++
    const after=minRatio(s)
    assert.ok(after>.95)
  }
}
for(const [id] of S.patterns)check(S.preset(id),large||id==='diamond')
for(const key of ['','..','9.9.8.000000000000000000000','5.12.1.012345678901234','6.6.0.aaaaaaaa','9.9.0.000000000000000000001','11.3.0.#','99.99.0.1111111111']){
  assert.equal(S.decode(key),null)
}
for(const y of S.sizes)for(const x of S.sizes){
  for(let j=0;j<(large?3:1);j++){
    const q=S.generate(x,y,j,(c,r)=>random()<.5?'K':'P')
    check(q,large&&((x===y&&j===1)||((x===6||x===12)&&(y===6||y===12)&&j===2)))
  }
}
assert.ok(motion>.1)
console.log('针织试片通过',JSON.stringify({samples,pairs,bent,ratio,worst,gap,motion}))