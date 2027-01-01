// node verify.cjs [--full] 。不需要 WebGL。仅检查离散模型，不推断真实绳结的受力性能。
const assert = require('node:assert/strict')
const {items, groups} = require('./catalog.js')
const {create} = require('./patterns.js')
const {Simulation} = require('./mechanics.js')
const references = require('./references.js')
const fs = require('node:fs'),path=require('node:path')

const {projection,routes}=require('./routes.js')
const {plan}=require('./assembly.js')
// 对单根开绳的两端，在当前投影的无穷远处无交叉地接合。删掉其余绳股。
// 过股颜色的两倍等于两个入、出下股的颜色之和。取一个余子式计算结行列式。
// 这是指定闭合条件下的回归量。同值不能证明两个结构等价，对任意开放绳端也没有唯一数值。
function knotDeterminant({records,crossings},index=0){
  const hits=crossings[index].filter(([,,,j])=>records[j].m===records[j].n)
  const n=hits.length/2
  if(n<=1)return 1
  const rows=Array.from({length:n},()=>Array(n).fill(0))
  const tags=new Map()
  let arc=0
  for(const [,,over,j] of hits){
    if(!tags.has(j))tags.set(j,tags.size)
    const row=rows[tags.get(j)]
    if(over)row[arc]+=2
    else {row[arc]--;arc=(arc+1)%n;row[arc]--}
  }
  let value=1
  for(let i=0;i<n-1;i++){
    const b=rows.findIndex((r,j)=>j>=i&&j<n-1&&Math.abs(r[i])>1e-10)
    if(b<0)return 0
    ;[rows[b],rows[i]]=[rows[i],rows[b]]
    const d=rows[i][i];value*=d
    for(let j=i+1;j<n-1;j++){
      const factor=rows[j][i]/d
      for(let k=i;k<n-1;k++)rows[j][k]-=factor*rows[i][k]
    }
  }
  return Math.round(Math.abs(value))
}
function checkStructure(it,s) {
  const id=it.id
  const expected={overhand:[3],'figure-eight':[5],'double-overhand':[5],stevedore:[9],
    'figure-loop':[1],slip:[1],butterfly:[1],fisherman:[5,5],zeppelin:[3,3],clove:[1],constrictor:[3]}
  if(expected[id]){
    const p=projection(s)
    assert.deepEqual(p.crossings.map((_,i)=>knotDeterminant(p,i)),expected[id],id+' 单股闭合行列式')
  }
  if(id==='sheet'||id==='double-sheet'){
    const {crossings,records}=projection(s),under=crossings[1].map(([,,u])=>u?'+':'-').join('')
    assert.equal(records.filter(e=>e.m===e.n).length,1)
    assert.equal(under,id==='sheet'?'-++--+-+':'-++--++--+-+',id+' 过湾及自穿')
  }
  if(s.model.poles.length||id==='turks-head'){
    // 柱面展开，只比较正面半周。角坐标的跳变发生在背面，不能算一次交叉。
    const p=s.p.slice(),winding=[0,0]
    let total=0
    for(let b=0;b<p.length;b+=3){
      const u=id==='turks-head'?p[b]:p[b+1],v=p[b+2]
      p[b+1]=Math.atan2(u,v);p[b+2]=Math.hypot(u,v)
      if(b){
        const delta=p[b+1]-p[b-2],turn=Math.atan2(Math.sin(delta),Math.cos(delta))/(2*Math.PI)
        winding[p[b]>0?1:0]+=turn
        total+=turn
      }
    }
    if(id==='clove'||id==='constrictor'){
      const segments=s.segments.filter(i=>Math.abs(p[3*i+1])<1.46&&Math.abs(p[3*i+4])<1.46)
      const {code}=projection({...s,p,segments})
      assert.equal(code[0],id==='clove'?'aABb':'aBACcb',id+' 柱前穿压')
      assert.equal(Math.floor(total),2)
    }
    if(id==='cow'||id==='prusik'){
      const n=id==='cow'?1:3
      assert.deepEqual(winding.map(Math.round),[n,-n],id+' 左右反向绕圈')
      if(id==='prusik')assert.deepEqual(s.p.slice(0,3),s.p.slice(-3))
    }
    if(id==='turks-head'){
      assert.ok(Math.abs(total-3)<.05)
      const peaks=[0,0]
      for(const i of s.segments) if(s.p[3*i+1]*s.p[3*i+4]<0)peaks[s.p[3*i+1]>0?1:0]++
      assert.deepEqual(peaks,[5,5])
    }
  }
  if(id==='monkey'){
    const p=s.p
    for(let k=0;k<3;k++) for(let side of [-1,1]){
      const stripe=[],axis=(k+1)%3
      for(const i of s.segments){
        const b=i*3
        if(p[b+k]*side>1.51&&p[b+axis]*p[b+axis+3]<0)stripe.push(p[b+(k+2)%3])
      }
      assert.equal(stripe.length,3,'猴拳结每面都有三道外圈')
      assert.ok(Math.abs(stripe[0]-stripe[1])>.55&&Math.abs(stripe[1]-stripe[2])>.55)
    }
  }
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
  if(['four-round','kumihimo','box','twist','cordage'].includes(id)){
    for(const [j,l] of s.model.lines.entries()){
      const changes=[0,0],p=s.p
      let rotation=0
      for(let i=l.start+1;i<l.stop;i++){
        const b=i*3
        const delta=Math.atan2(p[b+2],p[b])-Math.atan2(p[b-1],p[b-3])
        rotation+=Math.atan2(Math.sin(delta),Math.cos(delta))/(2*Math.PI)
        for(let k=0;k<2;k++)if(p[b+2*k]*p[b+2*k-3]<0)changes[k]++
      }
      if(id==='box')assert.deepEqual(changes,j<2?[10,0]:[0,10],'方编须保留四角')
      else if(id==='twist'||id==='cordage'){
        assert.ok(rotation>2.7&&l.twist>0,'合股与表面加捻方向')
      }else {
        assert.ok(Math.abs(rotation)>1.97&&Math.sign(rotation)===(j%2?1:-1),id+' 斜股交错')
      }
    }
  }
  if(['cobra','spiral','net'].includes(id)){
    const p=s.p.slice()
    if(id==='spiral'){
      // 将已经扭转的结体展开到两根芯绳所在的局部截面。
      for(let j=0;j<p.length;j+=3){
        const a=p[j+1]/.195*.146,x=p[j],z=p[j+2]
        p[j]=x*Math.cos(a)-z*Math.sin(a);p[j+2]=z*Math.cos(a)+x*Math.sin(a)
      }
    }
    const {records,crossings}=projection({...s,p})
    const half=id==='net'?36:12
    assert.equal(records.length,half*7,id+' 半结穿压总数')
    if(id!=='net'){
      assert.equal(records.filter(e=>e.m===1&&e.n===2).length,0,'两根芯绳不可互换')
      const a=crossings[0].map(x=>x[2]?'+':'-').join('')
      assert.equal(a,id==='spiral'?'-+++-+---+'.repeat(6):'-+++-'.repeat(12),id+' 工作绳的换向')
    }
  }
  if(id==='hitch-row'){
    const p=s.p,axis=s.model.lines[0]
    const b=3*(axis.stop-1),angle=Math.atan2(p[1]-p[b+1],p[b]-p[0])
    for(const l of s.model.lines.slice(1)){
      let turn=0,prev
      for(let i=l.start;i<l.stop;i++){
        const j=3*i,x=p[j],y=p[j+1]
        const a=Math.atan2(x*Math.sin(angle)+y*Math.cos(angle),p[j+2])
        if(i>l.start)turn+=Math.atan2(Math.sin(a-prev),Math.cos(a-prev))/(2*Math.PI)
        prev=a
      }
      assert.ok(turn>2.41&&turn<2.58,'两圈整绕和两侧相反的垂线')
    }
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
    const holes=({running:12,back:18,cross:24,chain:16,'satin-stitch':80,herringbone:18})[id]
    assert.equal(s.model.cloth.holes.length,holes,id+' 穿布次数')
    const front=projection(s).records.filter(e=>s.p[3*e.i+2]>.13&&s.p[3*e.j+2]>.13)
    assert.equal(front.length,({cross:6,chain:13,herringbone:8})[id]||0,id+' 绣面交叉点')
    assert.ok(front.every(e=>e.z<0),id+' 后一针压住前一针')
    const signs=[]
    for(let i=0;i<s.n;i++){
      const z=s.p[i*3+2]
      if(Math.abs(z)>.08 && signs.at(-1)!==Math.sign(z))signs.push(Math.sign(z))
    }
    assert.equal(signs.length,s.model.cloth.holes.length-1,id+' 正反面过针数')
  }
}
// 标记按静长计。再从初始绳段独立累加一次，量测针孔的平面误差。
// 复核多股时间轴。每个交叉的两侧分别从静长插值回三维点，不能用进度百分比代替。
function checkAssembly(it,s,paths){
  const lines=s.model.lines
  const a=plan(s,paths)
  if(!((it.n>=9&&it.n<=14)||(it.n>=21&&it.n<=44)||(it.n>50&&lines.length>1))){
    assert.equal(lines.length,1)
    assert.equal(a,null)
    return
  }
  assert.ok(a&&a.duration>0&&a.cues.length>0)
  assert.ok(lines.length<=24)
  assert.equal(a.track.length,lines.length)
  const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,it.id+' 里程不符 '+x+' / '+y)
  const length=lines.map(l=>[0])
  for(const [m,l] of lines.entries()){
    const dist=length[m]
    for(let i=l.start;i<l.stop-1;i++)dist.push(dist.at(-1)+s.len[i])
    const path=a.track[m]
    assert.ok(path.length>=2)
    for(const [k,[t,u]] of path.entries()){
      assert.ok(t>=-1e-7&&t<=1+1e-7&&u>=0&&u<=1,it.id+' 时间轴越界')
      if(k)assert.ok(t>path[k-1][0]&&u>path[k-1][1])
      close(a.time(m,u),t);close(a.progress(m,t),u)
    }
    close(a.progress(m,0),0);close(a.progress(m,1),1)
    for(let i=0;i<=100;i++)close(a.progress(m,a.time(m,i/100)),i/100)
  }
  function point(m,u){
    const d=length[m],q=u*d.at(-1)
    let j=0
    while(j<d.length-2&&q>d[j+1])j++
    const f=(q-d[j])/(d[j+1]-d[j]),b=(lines[m].start+j)*3
    return [0,1,2].map(k=>s.rest[b+k]*(1-f)+s.rest[b+k+3]*f)
  }
  for(const [k,c] of a.cues.entries()){
    assert.ok(c.label.length>1&&c.t>=0&&c.t<=1+1e-8)
    if(k)assert.ok(c.t-a.cues[k-1].t>.001,it.id+' 标注重叠')
    const m=a.focus(c.t)
    assert.ok(m>=-1&&m<lines.length)
    if(m>=0)assert.ok(point(m,a.progress(m,c.t)).every(Number.isFinite))
  }
  const {yaw,pitch,ties,weave}=s.model
  const screen=([x,y,z])=>[
    x*Math.cos(yaw)+z*Math.sin(yaw),
    y*Math.cos(pitch)-(z*Math.cos(yaw)-x*Math.sin(yaw))*Math.sin(pitch)]
  const joined=[21,22,23,25,26,28,29,31,32,34].includes(it.n)
  for(const [m,path] of paths.entries())for(const e of path){
    if(e.otherT===undefined)continue
    const p=screen(point(m,e.t)),q=screen(point(e.other,e.otherT))
    close(p[0],q[0]);close(p[1],q[1])
    if(joined||(it.id==='waterfall'&&m>=2))close(a.time(m,e.t),a.time(e.other,e.otherT))
  }
  if(s.model.kind==='knot'){
    close(a.time(0,1),a.time(1,0))
    close(a.time(1,1),1)
  }
  for(const [m,l] of lines.entries())if(l.fan){
    const {target,at}=l.fan,d=length[target]
    close(a.time(m,1),a.time(target,d[at]/d.at(-1)))
    assert.ok(a.cues.some(c=>c.focus===m&&Math.abs(c.t-a.time(m,1))<1e-7))
  }
  assert.equal(a.bands.length,ties.length)
  for(const [k,band] of ties.entries())close(a.bands[k],Math.max(...band.members.map(([m,i])=>a.time(m,length[m][i]/length[m].at(-1)))))
  if(it.id==='fishtail'){
    assert.equal(a.cues.length,23)
    for(const c of a.cues.slice(0,-1))close(point(c.focus,a.progress(c.focus,c.t))[0],0)
  }
  if(['cobra','spiral','net'].includes(it.id)){
    const grid=it.id==='net'
    assert.equal(a.cues.length,grid?5:13)
    const stages=grid?a.cues:a.cues.slice(1)
    for(const [j,c] of stages.entries()){
      const edge=grid?(1.5-j)*13.85*.124:(5-j)*(it.id==='cobra'?3.85:3.88)*.195
      for(const m of grid?lines.keys():[0,3])close(point(m,a.progress(m,c.t))[1],edge)
    }
  }
  if(weave){
    const {nx,ny}=weave
    assert.equal(a.cues.length,1+ny)
    for(let m=0;m<nx;m++)close(a.time(m,1),a.time(nx,0))
    for(const [k,e] of paths[nx].entries()){
      const j=Math.floor(k/nx),time=a.time(nx,e.t),col=k%nx
      assert.equal(e.other,j%2?nx-1-col:col)
      assert.ok(a.cues[j].t<time&&time<a.cues[j+1].t)
    }
  }
}
function checkRoutes(it,s) {
  const paths=routes(s)
  assert.equal(paths.length,s.model.lines.length)
  checkAssembly(it,s,paths)
  for(const a of paths){
    assert.ok(a.length>=1,it.id+' 走线缺标注')
    for(const [i,e] of a.entries()){
      assert.ok(e.t>=0&&e.t<=1&&e.label.length>1)
      if(i)assert.ok(e.t-a[i-1].t>1e-5,it.id+' 两处标记过近')
    }
  }
  if(it.id==='carrick'){
    assert.deepEqual(paths.map(a=>a.length),[8,8])
    assert.ok(paths.every(a=>a.every((e,i)=>i===0||e.label[0]!==a[i-1].label[0])))
  }
  if(s.model.weave){
    const {nx,ny}=s.model.weave
    assert.equal(paths.at(-1).length,nx*ny)
    for(const a of paths.slice(0,-1))assert.equal(a.length,ny)
  }
  if(s.stitch){
    const total=s.len.reduce((a,b)=>a+b,0),holes=s.model.cloth.holes
    const t=paths[0].filter(e=>e.kind==='in'||e.kind==='out')
    assert.equal(t.length,holes.length)
    let j=0,sum=0
    t.forEach((e,k)=>{
      assert.equal(e.kind,k%2?'in':'out')
      const q=e.t*total
      while(j<s.n-2&&sum+s.len[j]<q)sum+=s.len[j++]
      const u=(q-sum)/s.len[j]
      const dist=d=>s.rest[j*3+d]*(1-u)+s.rest[j*3+d+3]*u-(holes[k][d]||0)
      assert.ok(Math.abs(dist(2))<1e-5&&Math.hypot(dist(0),dist(1))<.013,it.id+' 针孔 '+k)
    })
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
  checkRoutes(it,s)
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
      assert.ok(stats.ratio>.96 && stats.strain<.043 && stats.peak<.12, it.id+' '+JSON.stringify(stats))
    }
    Object.assign(result,{move:round(held.displacement),relativeGap:round(held.ratio),
      mean:round(held.strain),peak:round(held.peak),rest:round(back.displacement),
      grab:round(moved.displacement),grabGap:round(moved.ratio),grabPeak:round(moved.peak),release:round(free.displacement)})
  }
  s.reset();assert.deepEqual(s.p,s.rest)
  return result
}
module.exports={projection,trial,knotDeterminant}
if(require.main===module){
  assert.deepEqual(groups.map((_,i)=>items.filter(t=>t.group===i).length),[20,10,10,10,10,5,5])
  assert.equal(new Set(items.map(t=>t.id)).size,70)
  assert.equal(references.length,items.length)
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
