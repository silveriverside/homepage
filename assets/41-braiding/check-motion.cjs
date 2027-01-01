// node check-motion.cjs。不需要渲染器。读真实节点，不读界面进度来判断换手或下落。
const assert=require('node:assert/strict')
const {Hair,dist,order,dt,ease}=require('./locks.js')
const run=(m,n)=>{while(n-->0)m.advance()}
function errors(m){
  let max=0,total=0
  for(const l of m.all){
    assert.deepEqual(l.p[0],l.root)
    let a=0,b=0
    for(let j=1;j<l.n;j++){
      const d=dist(l.p[j-1],l.p[j]),r=m.rest(l,j)
      max=Math.max(max,Math.abs(d/r-1))
      a+=d;b+=r
    }
    total=Math.max(total,Math.abs(a/b-1))
  }
  return {max,total}
}
for(const mode of ['classic','french','dutch']){
  const m=new Hair(mode),lines=m.all.map(l=>l.p.slice())
  const worst={max:0,total:0}
  const crosses=new Set()
  let minGap=Infinity
  const check=()=>{
    const stats=errors(m)
    for(const k in worst)worst[k]=Math.max(worst[k],stats[k])
    for(const l of m.all)assert(l.p.every((p,j)=>p===lines[l.id][j]))
    for(const l of m.feeds)if(l.gather===1)assert(l.p.slice(l.j).every((p,j)=>dist(p,m.main[l.key].p[j+l.target])<1e-6))
  }
  // 在外束刚好与中束相交时读它们的前后；每次换手后按横坐标重新排序。
  for(let j=0;j<=m.full*54;j++){
    m.advance(j/54)
    const k=m.k,n=Math.floor(k)
    check()
    if(j/54<=m.count+1)for(const l of m.main){
      for(let h=l.grip+1;h<l.n;h++)assert(l.p[h][1]-l.p[h-1][1]<.05,'换手时自由端反折')
    }
    if(k>=0&&k<=m.count&&Number.isInteger(k)){
      const xs=m.main.map(l=>l.p[l.grip][0])
      assert.deepEqual([0,1,2].sort((a,b)=>xs[a]-xs[b]),order(k))
      check()
    }
    if(k>0&&k<m.count&&Math.abs(k-n-.5)<.014){
      const ids=order(n),at=i=>{const L=m.main[ids[i]];return L.p[L.edge]}
      crosses.add(n)
      const a=at(n%2?0:2),b=at(1)
      assert(Math.abs(a[0]-b[0])<.48)
      assert((a[2]-b[2])*(m.under?-1:1)>.59)
    }
  }
  assert.equal(crosses.size,m.count)
  assert(m.feeds.every(l=>l.gather===1))
  for(const A of m.main)for(const B of m.main.slice(A.id+1)){
    for(let j=9;j<A.edge-2;j++)for(let h=8;h<B.edge-2;h++)minGap=Math.min(minGap,dist(A.p[j],B.p[h]))
  }
  assert(minGap>.7)
  console.log(mode,'收尾时辫身主束节点最小间距（略去束口）',minGap)
  m.release(true);for(let i=0;i<180;i++){m.advance();check()}
  assert(Math.max(...m.main.map((l,i)=>dist(l.p[l.tape],m.main[(i+1)%3].p[m.main[(i+1)%3].tape])))<2.1)
  assert(worst.max<.012&&worst.total<.001)
  const realTime=new Hair(mode)
  let least=1
  for(let tick=0;tick<90*(m.count+1);tick++){
    const u=tick/90,k=Math.floor(u)
    realTime.advance(k+ease(u-k))
    for(const l of realTime.main){
      const total=(l.n-1-l.grip)*l.r
      if(total>0)least=Math.min(least,(l.p[l.grip][1]-l.p.at(-1)[1])/total)
    }
  }
  assert(least>.93,'换手期间发梢过度缩聚')
  console.log('每手一秒，握点以下自然垂高与对应静长的最小比值',least)
  console.log(mode,m.count,'手',m.all.length,'绺，检查点最大相对误差',worst)
}
const bun=new Hair()
for(let j=0;j<=bun.last*36;j++)bun.advance(j/36)
const mid=()=>bun.main.reduce((s,l)=>s+l.p[l.tape][1]/3,0)
bun.release(true,true)
const y0=mid()
run(bun,180)
const y=mid()
assert(Math.abs(y-y0)<.6)
bun.unpin()
assert.equal(y,mid())
assert(!bun.fixed.length&&bun.free)
run(bun,Math.round(3/dt))
assert(y-mid()>5)
console.log('发圈中心高度，夹住前、持夹两秒、撤夹三秒',y0,y,mid())
const m=new Hair()
for(let i=0;i<=4*60;i++)m.advance(i/60)
run(m,110)
const l=m.main[order(3)[0]],p=l.p[l.grip],x=p[0],tip=l.p.at(-1).slice()
m.release()
run(m,120)
console.log('松手，左侧原握点横移',p[0]-x,'发梢位移',dist(l.p.at(-1),tip))
assert(dist(l.p.at(-1),tip)>.3)
assert(errors(m).max<1e-5)
