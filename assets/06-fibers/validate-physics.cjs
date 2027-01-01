// node validate-physics.cjs [--extremes] [--json] [--csv]。--csv 会检查三组条件，全部通过后更新汇总表。
// 单元检查与成品测试分开。仿真尺度为相对量。这里没有拟合或验证实际材料。
const {items}=require('./catalog.js')
const {create}=require('./patterns.js')
const {Simulation,STEP}=require('./mechanics.js')
const {Experiment,command,duration}=require('./experiment.js')
const assert=require('node:assert/strict')
const {abs,min,max,hypot,sqrt}=Math
const approx=(a,b,tol=1e-8)=>assert.ok(abs(a-b)<=tol,a+' 和 '+b+' 相差超过 '+tol)
function strand(points,r=.1,pins=[]){
  return {points,r,radii:points.map(()=>r),pins}
}
const system=(...lines)=>new Simulation({kind:'cord',lines,joins:[],poles:[],stretch:'y'},{dress:false})
function basics(){
  // 无外力的自由直杆。阻尼下质心平移服从等比级数。
  const p=Array.from({length:16},(_,i)=>[.5*i,0,0])
  const s=system(strand(p))
  s.tune({memory:0})
  for(let i=0;i<s.n;i++)s.velocity[i*3+1]=1
  for(let t=0;t<120;t++)s.step()
  const expect=STEP*.968*(1-.968**120)/(1-.968)
  for(let i=0;i<s.n;i++){approx(s.p[i*3+1],expect);approx(s.p[i*3],p[i][0])}
  // 共线时线性化是精确的。检查整股解的每一行残差与质心。
  const k=system(strand(p))
  const alpha=.0018
  k.p[0]-=.24;k.p[21]+=.13
  const before=k.p.reduce((x,y)=>x+y)
  k.stretchLine(alpha)
  for(let i=0;i<k.n-1;i++)approx(k.p[3*i+3]-k.p[3*i]-k.len[i]+alpha*k.lambda[i],0)
  approx(k.p.reduce((x,y)=>x+y),before)
  // 两段正交、等质量，沿法向分开。加入摩擦后切向相对位移应更小。
  function crossing(friction){
    const q=system(strand([[-.5,0,0],[.5,0,0]]),strand([[0,-.5,.16],[0,.5,.16]]))
    q.tune({friction})
    q.last[6]-=.01;q.last[9]-=.01
    for(let i=0;i<12;i++)q.collide(true)
    approx(minRatio(q),1)
    if(friction===0)approx(q.p[8]-q.p[2],.2)
    approx(q.p[8]+q.p[2]+q.p[11]+q.p[5],.32)
    approx(q.p[6]+q.p[0]+q.p[9]+q.p[3],0)
    return .01+q.p[6]-(q.p[0]+.5)
  }
  assert.ok(abs(crossing(.51))<abs(crossing(0))*.01)
  // 重力变向时，关闭世界坐标中的回形项，检验刚体旋转下的等价性。
  function rotation(rot){
    const raw=[[0,0,0],[.51,.13,-.06],[1.08,-.09,.12],[1.6,0,.08]]
    const body=system(strand(rot?raw.map(([x,y,z])=>[-y,x,z]):raw,.095,[0]))
    body.tune({memory:0,friction:0})
    body.down=rot?[1,0,0]:[0,-1,0]
    body.setLoad(0,.4)
    for(let i=0;i<36;i++)body.step()
    return body.p
  }
  const a=rotation(false),b=rotation(true)
  for(let i=0;i<a.length;i+=3){approx(a[i],b[i+1],1e-7);approx(a[i+1],-b[i],1e-7);approx(a[i+2],b[i+2],1e-7)}
  // 输入由模拟时钟驱动。用两种刷新间隔走完同一脉冲。
  function run(fps,observe=false){
    const sim=new Simulation(create('carrick')),e=new Experiment(sim)
    e.start()
    for(let j=0;j<=fps*3;j++){
      sim.advance(1/fps,e)
      if(observe)sim.capture()
    }
    assert.equal(e.mode,'done')
    assert.equal(sim.steps,duration)
    return [sim.p,e.history]
  }
  assert.deepEqual(run(30),run(75,true))
}
// 独立枚举所有相隔足够远的线段对。用一条线段到另一段两端及内部驻点的距离做交叉检查。
// 不使用仿真的候选列表、法向投影或接触计数。
function minRatio(s){
  const A=s.segments.map(i=>{
    const x=s.p[3*i],y=s.p[3*i+1],z=s.p[3*i+2]
    const a=s.p[3*i+3]-x,b=s.p[3*i+4]-y,c=s.p[3*i+5]-z
    const r=max(s.r[i],s.r[i+1])
    return {i,x,y,z,a,b,c,d:a*a+b*b+c*c,r:s.r[i],dr:s.r[i+1]-s.r[i],m:s.owner[i],
      left:x+min(0,a)-r,right:x+max(0,a)+r,top:y+max(0,b)+r,bottom:y+min(0,b)-r,
      low:z+min(0,c)-r,high:z+max(0,c)+r}
  })
  const clamp=t=>max(0,min(1,t))
  let worst=1
  for(let i=0;i<A.length;i++){
    const u=A[i],line=s.model.lines[u.m]
    for(let j=i+1;j<A.length;j++){
      const v=A[j]
      if(u.left>v.right||u.right<v.left||u.bottom>v.top||v.bottom>u.top||u.low>v.high||v.low>u.high)continue
      if(u.m===v.m){
        const len=s.arcs[v.i]-s.arcs[u.i]
        if(v.i-u.i<3||len<line.r*3.56||(line.closed&&s.arcs[line.stop-1]-len<line.r*3.56))continue
      }
      const x=v.x-u.x,y=v.y-u.y,z=v.z-u.z
      const uv=u.a*v.a+u.b*v.b+u.c*v.c,ux=u.a*x+u.b*y+u.c*z,vx=v.a*x+v.b*y+v.c*z
      const denom=u.d*v.d-uv*uv
      let best=Infinity,gap=0
      function point(a,b){
        const d=(x+b*v.a-a*u.a)**2+(y+b*v.b-a*u.b)**2+(z+b*v.c-a*u.c)**2
        if(d<best){best=d;gap=u.r+u.dr*a+v.r+v.dr*b}
      }
      point(0,clamp(-vx/v.d));point(1,clamp((uv-vx)/v.d))
      point(clamp(ux/u.d),0);point(clamp((ux+uv)/u.d),1)
      if(denom>1e-13*u.d*v.d){
        const a=(ux*v.d-uv*vx)/denom,b=(uv*ux-vx*u.d)/denom
        if(a>=0&&a<=1&&b>=0&&b<=1)point(a,b)
      }
      worst=min(worst,sqrt(best)/gap)
    }
  }
  return worst
}
function compare(s,it){
  const a=minRatio(s),b=s.capture().ratio
  assert.ok(abs(a-b)<.0001,it.id+' 第 '+s.steps+' 步，独立距离 '+a+' 候选距离 '+b)
  return a
}
function check(it,config){
  const s=new Simulation(create(it.id)),test=new Experiment(s)
  let ratio=compare(s,it),peak=0,free=0,rel=0,freeStep=0,relStep=0
  const steps=config?420:duration
  if(config){s.tune(config);s.pluck();s.setLoad(1,1)}
  else test.start()
  for(let t=1;t<=steps;t++){
    if(config){
      if(t===181)s.setLoad(0,1)
      if(t===301)s.setLoad(0,0)
      s.step()
      if(!(t%2))test.measure()
    }else test.step()
    if(!(t%2)&&test.reading.shift>free){free=test.reading.shift;freeStep=t}
    if(t%6===0){
      const report=s.capture()
      ratio=min(ratio,report.ratio)
      assert.ok(s.p.every(Number.isFinite)&&s.velocity.every(Number.isFinite),it.id+' 出现非有限值')
      peak=max(peak,report.peak)
      for(const i of s.segments){
        const a=i*3,p=s.p
        const d=sqrt((p[a+3]-p[a])**2+(p[a+4]-p[a+1])**2+(p[a+5]-p[a+2])**2)
        const target=s.len[i]*(s.stitch?1-.052*s.tension:1)
        const value=abs(d/target-1)
        if(value>rel){rel=value;relStep=t}
      }
    }
    if(t===60||t===144||t===204||t===steps)ratio=min(ratio,compare(s,it))
  }
  const end=test.reading.shift
  if(!config){
    assert.equal(test.mode,'done')
    assert.equal(test.history.length,181)
    for(const p of test.history)approx(p.drive,command(p.step))
    assert.ok(free>1e-5,it.id+' 自由节点未响应')
    assert.ok(end<.15,it.id+' 卸载后位移 '+end)
  }
  const results={id:it.id,ratio,peak,rel,free,end,freeStep,relStep,steps,n:s.n,fixed:s.ends.length,...s.material}
  assert.ok(ratio>(config?.82:.94)&&peak<(config?.36:.16),JSON.stringify(results))
  return results
}
function run(){
  basics()
  let errors=0
  const csv=process.argv.includes('--csv')
  const table=['编号,名称,模型,实验,总步数,节点数,受控节点数,抗弯倍率,摩擦,回形比例,最小线芯距与合计半径比（上限1）,相对初始长度的应变绝对峰值,相对目标静长的应变绝对峰值,目标应变峰值所在步,自由节点最大位移（d）,位移峰值所在步,末步自由节点最大位移（d）']
  const modes=[['拉放',null]]
  if(csv||process.argv.includes('--extremes'))modes.push(['无回形低抗弯',{memory:0,friction:0,bend:.25}],['高摩擦高抗弯',{memory:1,friction:1,bend:2}])
  for(const [name,mode] of modes){
    const rows=[]
    for(const it of items)try{
      const result=check(it,mode)
      if(process.argv.includes('--json'))console.log(JSON.stringify({name,...result}))
      rows.push(result)
      if(csv){
        const r=result
        table.push([it.n,it.name,r.id,name,r.steps,r.n,r.fixed,r.bend,r.friction,r.memory,
          r.ratio.toFixed(8),r.peak.toFixed(8),r.rel.toFixed(8),r.relStep,
          r.free.toFixed(8),r.freeStep,r.end.toFixed(8)].join(','))
      }
    }catch(e){console.error(it.id,e.message);errors++}
    const metrics=mode?['ratio','peak','rel']:['ratio','peak','rel','free','end']
    console.log(name,rows.length,metrics.map(key=>{
      const a=rows.sort((x,y)=>(x[key]-y[key])*(key==='ratio'?1:-1))[0]
      return a?key+' '+a[key].toFixed(6)+' ('+a.id+')':''
    }).join('　'))
  }
  if(errors)process.exitCode=1
  else if(csv){
    assert.equal(table.length,1+items.length*modes.length)
    require('node:fs').writeFileSync(require('node:path').join(__dirname,'拉放数据.csv'),'\ufeff'+table.join('\n')+'\n')
  }
  console.log('单元与独立线段距离检查完成，异常 '+errors)
}
module.exports={basics,check,minRatio}
if(require.main===module)run()
