/* 大行程牵引。只在两个端点施加有限的弹性力，内部节点、接触和滑动由同一求解器更新。
   各帧按需积分并缓存，向后拖动只读取缓存。展示单位不能换算为实物载荷。 */
(function(root){
'use strict'
const isNode=typeof module!=='undefined'&&module.exports
const {Simulation,STEP}=isNode?require('./mechanics.js'):root.FiberDynamics
const {create}=isNode?require('./patterns.js'):root.FiberPatterns
const {min,max,abs,hypot,sin,PI}=Math
const ids=['overhand','figure-eight','double-overhand','stevedore','slip']
const friction=[0,.3,.75]
const span=840,delay=180,duration=960
const mix=(a,b,u)=>a+(b-a)*u
function ease(x){const t=max(0,min(1,x));return t*t*(3-2*t)}
class Draw{
  constructor(id,mu=.3){
    if(!ids.includes(id)||!friction.includes(mu))throw Error('超出牵引实验范围')
    this.id=id
    const s=this.sim=new Simulation(create(id))
    this.length=s.len.reduce((a,b)=>a+b,0)
    this.tail=3*(s.n-1)
    s.tune({friction:mu,bend:.25,memory:0})
    // 去除展示图的夹点和自然弯度。各节点质量相同，重力为零。
    s.ends=[];s.w.fill(1)
    for(let i=0;i<s.n-2;i++)s.len2[i]=s.len[i]+s.len[i+1]
    this.frames=[]
    this.record()
  }
  targets(frame){
    const q=this.sim.rest,last=this.tail,t=ease(frame/span),r=this.length*.51
    const a=[mix(q[0],-r,t),q[1]*(1-t),q[2]*(1-t)]
    // 活结的两端一开始位于同侧。先抬起短尾，再向右牵引，避免目标直穿结体。
    const slip=this.id==='slip',u=slip?ease((frame-delay)/(span-delay)):t
    const h=slip?4*sin(PI*(ease(frame/delay)+u)*.5):0
    const b=[mix(q[last],r,u),q[last+1]*(1-u)+h,q[last+2]*(1-u)]
    return [a,b]
  }
  pull(offset,goal){
    const s=this.sim,v=s.velocity,p=s.p
    const dx=goal[0]-p[offset],dy=goal[1]-p[offset+1],dz=goal[2]-p[offset+2]
    const d=hypot(dx,dy,dz)
    const gain=min(650,700/(d+1e-9))
    for(let k=offset;k<offset+3;k++)v[k]+=STEP*((goal[k-offset]-p[k])*gain-5*v[k])
  }
  step(){
    const s=this.sim
    if(s.steps>=duration)return
    const [a,b]=this.targets(s.steps+1)
    this.pull(0,a)
    this.pull(this.tail,b)
    s.step()
    this.record()
  }
  record(){
    const s=this.sim,p=s.p,h=this.tail
    const ratio=hypot(p[0]-p[h],p[1]-p[h+1],p[2]-p[h+2])/this.length
    let peak=0
    for(let i=0;i<s.n-1;i++){
      const b=3*i,l=hypot(p[b+3]-p[b],p[b+4]-p[b+1],p[b+5]-p[b+2])
      peak=max(peak,abs(l/s.len[i]-1))
    }
    this.frames.push({step:s.steps,ratio,peak,p:p.slice()})
  }
  at(index){
    const k=min(duration,max(0,Math.round(index)))
    while(this.sim.steps<k)this.step()
    return this.frames[k]
  }
}
function csv(a,b){
  const columns=['模拟步','秒']
  for(const key of ['A','B'])for(const title of ['模型','摩擦','目标间距与初长比','端距与初长比','段应变绝对峰值'])columns.push(key+' '+title)
  const rows=[columns.join(',')]
  for(let k=0;k<=duration;k++){
    const row=[k,(k*STEP).toFixed(6)]
    for(const d of [a,b]){
      const [u,v]=d.targets(k),f=d.at(k)
      const ratio=hypot(u[0]-v[0],u[1]-v[1],u[2]-v[2])/d.length
      row.push(d.id,d.sim.material.friction,ratio.toFixed(8),f.ratio.toFixed(8),f.peak.toFixed(8))
    }
    rows.push(row.join(','))
  }
  return '\ufeff'+rows.join('\r\n')+'\r\n'
}
const api={Draw,ids,friction,duration,span,delay,csv}
if(isNode)module.exports=api
else root.FiberDraw=api
})(globalThis)
