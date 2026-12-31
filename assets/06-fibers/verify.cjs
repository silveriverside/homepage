// node verify.cjs [--full] 。不需要 WebGL。仅检查离散模型，不推断真实绳结的受力性能。
const assert = require('node:assert/strict')
const {items, groups} = require('./catalog.js')
const {create} = require('./patterns.js')
const {Simulation} = require('./mechanics.js')
const references = require('./references.js')
const fs = require('node:fs'),path=require('node:path')

// 从采样后的三维折线重新求交。以沿线出现的次序命名每一交叉点，大写表示靠近观察者。
function projection(s) {
  const p=s.p, crossings=s.model.lines.map(()=>[])
  const records=[]
  for(const i of s.segments) for(const j of s.segments) {
    if(j<=i+1)continue
    const a=i*3,b=j*3,u=p[a+3]-p[a],v=p[a+4]-p[a+1],w=p[b+3]-p[b],t=p[b+4]-p[b+1]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],det=u*t-v*w
    if(Math.abs(det)<1e-8)continue
    const q=(x*t-y*w)/det,r=(x*v-y*u)/det
    if(q<0||q>=1||r<0||r>=1)continue
    const z=p[a+2]+(p[a+5]-p[a+2])*q-p[b+2]-(p[b+5]-p[b+2])*r
    const name=String.fromCharCode(65+records.length)
    const m=s.owner[i],n=s.owner[j]
    crossings[m].push([i+q,name,z>0])
    crossings[n].push([j+r,name,z<0])
    records.push({i,j,m,n,z,x:p[a]+u*q,y:p[a+1]+v*q})
  }
  const code=crossings.map(a=>a.sort((a,b)=>a[0]-b[0]).map(([,c,over])=>over?c:c.toLowerCase()).join(''))
  return {code,records}
}
function checkStructure(it,s) {
  const id=it.id
  const count={overhand:3,'figure-eight':4,'double-overhand':5,stevedore:6,'figure-loop':16,reef:6,carrick:8}
  if(count[id]){
    const {code,records}=projection(s)
    assert.equal(records.length,count[id],id+' 交叉数')
    assert.ok(records.every(e=>Math.abs(e.z)>.4),id+' 穿压间距')
    if(['carrick','overhand','figure-eight','double-overhand','stevedore'].includes(id)) {
      assert.ok(code.every(c=>!/[A-Z]{2}|[a-z]{2}/.test(c)),id+' 上下交替')
    }
    if(id==='reef')assert.deepEqual(code,['AbCDeF','dEfaBc'])
    if(id==='carrick')assert.equal(records.filter(e=>e.m===e.n).length,2)
  }
  // 按实际高度排序，逐次交换槽位。可检测外束从上改成从下，或出现多余的交叉。
  const braids={plait:3,french:3,dutch:3,lace:3,'three-cord':3,'four-hair':4,'five-hair':5,'five-flat':5}
  if(braids[id]){
    const width=braids[id],L=s.model.lines
    const order=Array.from({length:width},(_,i)=>i).sort((i,j)=>s.p[3*L[i].start]-s.p[3*L[j].start])
    const ev=projection(s).records.filter(e=>e.m<width&&e.n<width&&e.m!==e.n).sort((a,b)=>b.y-a.y)
    assert.equal(ev.length,width===3?12:width===4?24:30,id+' 换道次数')
    ev.forEach(({m,n,z},j)=>{
      const i=order.indexOf(m),k=order.indexOf(n),slot=Math.min(i,k)
      assert.ok(Math.abs(z)>.18&&Math.abs(i-k)===1,id+' 换道顺序')
      const leftAbove=(i<k)===(z>0)
      if(width===3) {
        assert.equal(slot,1-j%2)
        assert.equal(leftAbove,id==='dutch'?slot===1:slot===0,id+' 第 '+j+' 处')
      }else if(width===4){
        assert.equal(slot,[2,1,0,1][j%4])
        assert.equal(leftAbove,j%4!==1)
      }else assert.equal(leftAbove,id==='five-flat'?slot<2:slot%2===1,id+' 五股穿压')
      order[i]=n;order[k]=m
    })
    const feeds=L.filter(l=>l.fan)
    assert.equal(feeds.length,id==='lace'?4:['french','dutch'].includes(id)?9:0)
    for (const l of feeds){
      if(id==='lace')assert.equal(l.fan.side,1)
      assert.ok(l.fan.target<3&&l.fan.at>0)
    }
  }
  if(id==='fishtail'){
    assert.equal(s.model.lines.length,9)
    for(const line of s.model.lines){
      const sides=[]
      for(let i=line.start;i<line.stop;i++){
        const x=s.p[3*i]
        if(Math.abs(x)>.6&&sides.at(-1)!==Math.sign(x))sides.push(Math.sign(x))
      }
      assert.ok(sides.length>=3,'每缕应至少从两边各换一次')
    }
  }
  if(id==='waterfall'){
    const {records}=projection(s)
    for(let j=2;j<s.model.lines.length;j++){
      const zs=records.filter(e=>e.n===j&&e.m<2).map(e=>e.z)
      assert.ok(zs.length===2&&zs[0]*zs[1]<0,'垂落发片需要穿过两条横束')
    }
  }
  if(id==='bubble'){
    assert.equal(s.model.ties.length,5)
    assert.ok(s.model.lines.every(l=>l.pins.length===5))
  }
  if(s.model.weave) {
    const {nx,ny,delta}=s.model.weave
    const {records}=projection(s)
    const cells=records.filter(e=>e.m!==e.n)
    assert.equal(cells.length,nx*ny,id+' 每格恰好一次经纬交叉')
    const seen=new Set()
    for(const e of cells){
      const x=Math.round(e.x/delta+(nx-1)/2),y=Math.round(-e.y/delta+(ny-1)/2)
      const above=({ plain:(x+y)%2===0, basket:((x>>1)+(y>>1))%2===0, twill:[0,1].includes((x+40-y)%4),
        'satin-weave':(x+50-2*y)%5!==0 })[id]
      assert.equal(e.z>0,above,id+' '+x+' '+y)
      seen.add(x+','+y)
    }
    assert.equal(seen.size,nx*ny)
  }
  if(s.stitch){
    const signs=[]
    for(let i=0;i<s.n;i++){
      const z=s.p[i*3+2]
      if(Math.abs(z)>.08 && signs.at(-1)!==Math.sign(z))signs.push(Math.sign(z))
    }
    assert.equal(signs.length,s.model.cloth.holes.length-1,id+' 正反面过针数')
  }
}
const round=x=>Math.round(x*1e5)/1e5
function trial(it,full) {
  const sim=new Simulation(create(it.id)),before=sim.capture()
  const s=sim
  assert.ok(s.p.every(Number.isFinite)&&s.len.every(Number.isFinite))
  assert.ok(s.segments.every(i=>s.len[i]>.0001),'零长绳段 '+it.id)
  assert.ok(before.ratio>.998,'装配后胶囊重叠 '+it.id+' '+before.ratio)
  checkStructure(it,s)
  const result={id:it.id,n:s.n,lines:s.model.lines.length}
  if(full) {
    s.pluck()
    s.setLoad(.7,.35)
    for(let t=0;t<144;t++)s.step()
    const held=s.capture()
    assert.ok(held.displacement>.001,'未响应 '+it.id)
    s.setLoad(0,0)
    for(let t=0;t<288;t++)s.step()
    const back=s.capture()
    assert.ok(back.energy<.02&&back.displacement<.075,'卸载后残余 '+it.id)
    s.reset()
    const i=s.segments.filter(i=>s.w[i]&&s.w[i+1]).sort((a,b)=>{
      const f=k=>Math.abs(s.p[3*k]-s.center[0])+Math.abs(s.p[3*k+1]-s.center[1])-.54*s.p[3*k+2]
      return f(a)-f(b)
    })[0]
    const dest=[.55,.3,.7].map((d,j)=>s.rest[3*i+j]+d*s.unit*2)
    s.pull(i,dest)
    for(let t=0;t<60;t++)s.step()
    const moved=s.capture()
    assert.ok(moved.displacement>.001,'牵拉 '+it.id)
    s.release()
    for(let t=0;t<190;t++)s.step()
    const free=s.capture()
    for(const stats of [held,back,moved,free]){
      assert.ok(stats.ratio>.86 && stats.strain<.065 && stats.peak<.60, it.id+' '+JSON.stringify(stats))
    }
    Object.assign(result,{move:round(held.displacement),relativeGap:round(held.ratio),
      mean:round(held.strain),peak:round(held.peak),rest:round(back.displacement),
      grab:round(moved.displacement),grabGap:round(moved.ratio),grabPeak:round(moved.peak),release:round(free.displacement)})
  }
  s.reset();assert.deepEqual(s.p,s.rest)
  return result
}
module.exports={projection,trial}
if(require.main===module){
  assert.deepEqual(groups.map((_,i)=>items.filter(t=>t.group===i).length),[20,10,10,10])
  assert.equal(new Set(items.map(t=>t.id)).size,50)
  assert.equal(references.length,50)
  const photos=references.flatMap(r=>r.photos)
  for(const r of references){
    assert.ok(r.photos.length && r.links.length>=2)
    for(const p of r.photos) {
      assert.ok(p.license&&p.by&&fs.existsSync(path.join(__dirname,p.src)),p.src)
      if(p.url)assert.ok(p.terms&&p.url.startsWith('https://commons.wikimedia.org/'))
    }
  }
  let errors=0
  const full=process.argv.includes('--full')
  for(const it of items){
    try{const row=trial(it,full);if(full)console.log(JSON.stringify(row))}
    catch(e){console.error(it.id,e.message);errors++}
  }
  if(errors)process.exitCode=1
  console.log('样本 '+items.length+'，本地图 '+photos.length+'，异常 '+errors)
}
