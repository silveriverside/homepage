// 可重复的三秒牵拉。按物理步编号驱动，与显示器帧率无关。
(function(root){
'use strict'
const duration=360
const smooth=t=>t*t*(3-2*t)
function command(frame){
  return .7*(frame<=60?smooth(frame/60):frame<=144?1:frame<204?smooth((204-frame)/60):0)
}
class Experiment{
  constructor(sim){
    this.sim=sim
    this.reset()
  }
  reset(){
    this.history=[]
    this.frame=-1
    this.mode='idle'
    this.measure()
  }
  start(){
    this.sim.reset();this.sim.paused=false
    this.reset()
    this.frame=0
    this.mode='run'
    this.sim.wake()
  }
  cancel(){
    if(this.mode==='idle')return
    this.mode='idle'
    this.frame=-1
    this.sim.wake()
  }
  measure(){
    const s=this.sim
    let peak=0,d2=0
    for(let i=0;i<s.n;i++){
      peak=Math.max(peak,Math.abs(s.heat[i]))
      if(!s.w[i])continue
      const a=i*3,x=s.p[a]-s.rest[a],y=s.p[a+1]-s.rest[a+1],z=s.p[a+2]-s.rest[a+2]
      d2=Math.max(d2,x*x+y*y+z*z)
    }
    const sample={step:s.steps,peak,shift:Math.sqrt(d2)/(2*s.unit),drive:s.strength,tension:s.tension,
      gravity:s.gravity,...s.material}
    const a=this.history
    if(a.length&&a[a.length-1].step===s.steps)a[a.length-1]=sample
    else a.push(sample)
    while(a.length>181||a[0].step<s.steps-duration)a.shift()
    this.reading=sample
    return sample
  }
  csv(){
    const rows=['样本,模拟步,时间（秒）,输入档位,平滑档位,重力开关,相对抗弯,摩擦,回形比例,自由节点最大位移（代表直径）,局部绝对应变峰值（平滑）']
    for(const p of this.history)rows.push([this.sim.model.id,p.step,(p.step/120).toFixed(6),
      p.drive.toFixed(6),p.tension.toFixed(6),p.gravity,p.bend,p.friction,p.memory,
      p.shift.toFixed(8),p.peak.toFixed(8)].join(','))
    return '\ufeff'+rows.join('\r\n')+'\r\n'
  }
  step(){
    const s=this.sim,run=this.mode==='run'
    if(run){
      this.frame++
      s.strength=command(this.frame)
      s.wake()
    }
    s.step()
    if(!(s.steps%2)||s.sleeping)this.measure()
    if(run&&this.frame===duration){
      this.mode='done'
      s.paused=true
      s.acc=0
    }
  }
}
const api={Experiment,command,duration}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberExperiment=api
})(globalThis)
