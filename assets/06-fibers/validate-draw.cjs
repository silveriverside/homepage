// 独立复核。测试只涵盖这里给出的输入与步间直线轨迹，不保证渲染外皮或任意抓取。
const {Draw,ids,friction,duration,csv}=require('./draw.js')
const {knotDeterminant,projection}=require('./verify.cjs')
const {minRatio}=require('./validate-physics.cjs')
const assert=require('node:assert/strict')
const {min,max,sqrt,hypot,abs}=Math
// 从一步的起、终点构造包围球。一段在步内任意时刻的点都在四端点的凸包内，
// 所以若两个球分离，这两条移动的线段也不可能相交。包含相隔一条短边的近邻。
function clearance(p,q,r){
  const n=p.length/3-1
  const tx=new Float64Array(n),ty=tx.slice(),tz=tx.slice(),size=tx.slice()
  let margin=Infinity
  for(let i=0;i<n;i++){
    const a=i*3
    const x=tx[i]=(p[a]+p[a+3]+q[a]+q[a+3])*.25
    const y=ty[i]=(p[a+1]+p[a+4]+q[a+1]+q[a+4])*.25
    const z=tz[i]=(p[a+2]+p[a+5]+q[a+2]+q[a+5])*.25
    const d=(v,j)=>(v[j]-x)**2+(v[j+1]-y)**2+(v[j+2]-z)**2
    size[i]=sqrt(max(d(p,a),d(p,a+3),d(q,a),d(q,a+3)))
    for(let j=0;j<i-1;j++){
      const ds=(x-tx[j])**2+(y-ty[j])**2+(z-tz[j])**2
      margin=min(margin,sqrt(ds)-size[i]-size[j])
    }
  }
  return margin/(2*r)
}
const invariants={overhand:3,'figure-eight':5,'double-overhand':5,stevedore:9}
function inspect(id,mu){
  const d=new Draw(id,mu),s=d.sim
  const expected=invariants[id]
  let gap=1,margin=1,peak=0,minDX=1,bad=0,near=0,speed=0,closes=0
  for(let i=1;i<=duration;i++){
    const prev=d.frames.at(-1)
    d.step()
    const cur=d.frames.at(-1)
    const bound=clearance(prev.p,cur.p,s.unit)
    const dist=minRatio(s)
    const pr=projection(s)
    if(expected){
      if(knotDeterminant(pr)!==expected)bad++
      for(let j=3;j<cur.p.length-3;j+=3)if(cur.p[j]<cur.p[0]||cur.p[j]>cur.p.at(-3))closes++
    }
    if(abs(s.capture().ratio-dist)>1e-6)near++
    gap=min(gap,dist);peak=max(peak,cur.peak);margin=min(margin,bound)
    for(let b=0;b<cur.p.length;b+=3)speed=max(speed,hypot(cur.p[b]-prev.p[b],cur.p[b+1]-prev.p[b+1],cur.p[b+2]-prev.p[b+2])/(2*s.unit))
  }
  const f=d.frames.at(-1)
  for(let i=0;i<s.n-1;i++)minDX=min(minDX,(s.p[i*3+3]-s.p[i*3])/s.len[i])
  const result={id,mu,gap,peak,margin,bad,near,speed,closes,final:f.ratio,minDX,hits:projection(s).records.length}
  const why=()=>JSON.stringify(result)
  assert.ok(gap>.99&&peak<.04&&margin>.32&&speed<.08,why())
  assert.ok(!near&&!bad&&!closes,why())
  if(id==='slip'){
    assert.ok(result.hits===0&&minDX>.99&&f.ratio>.995,why())
  }else assert.ok(f.ratio<.7&&minDX<0,why())
  // 随机读取已算过的时间步不改变求解状态。下标和记录一一对应。
  const check=d.at(85)
  assert.equal(check.step,85)
  assert.deepEqual(d.at(duration).p,s.p)
  if(process.argv.includes('--json'))console.log(JSON.stringify(result,(k,v)=>typeof v==='number'?Number(v.toFixed(6)):v))
  return result
}
function run(){
  const a=new Draw('slip'),b=new Draw('overhand')
  const sample=a.at(483).p.slice()
  const text=csv(a,b)
  const rows=text.trim().split(/\r?\n/)
  assert.equal(rows.length,962)
  assert.equal(rows.at(-1).split(',')[1],'8.000000')
  assert.ok(rows.every(r=>r.split(',').length===12))
  assert.deepEqual(a.at(483).p,sample)
  const table=['模型,摩擦,模拟步数,最小线芯距与合计半径比（上限1）,步间包围球最小间隙（直径）,最大单步节点位移（直径）,段应变绝对峰值,最终端距与初长比,最终各段沿横轴前进量与段初长比的最小值,最终正面投影交叉数,指定闭合检验值']
  const records=[]
  for(const id of ids)for(const mu of friction){
    const r=inspect(id,mu)
    records.push(r)
    const values=[r.gap,r.margin,r.speed,r.peak,r.final,r.minDX].map(v=>v.toFixed(8))
    table.push([id,mu,duration,...values,r.hits,invariants[id]||''].join(','))
  }
  if(process.argv.includes('--csv')){
    require('node:fs').writeFileSync(require('node:path').join(__dirname,'牵引数据.csv'),'\ufeff'+table.join('\n')+'\n')
  }
  console.log('牵引对照',records.length,'组，'+duration*records.length+' 步；最小步间间隙下界',
    min(...records.map(r=>r.margin)).toFixed(4),'d，最小距离比',
    min(...records.map(r=>r.gap)).toFixed(5),'，最大段应变',max(...records.map(r=>r.peak)).toFixed(5))
}
if(require.main===module)run()
