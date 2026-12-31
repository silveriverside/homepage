/* 从回放中的任一步分出来做松手试验。保留原有材料静长、位置和速度，
   移除打结夹具，使用少量持点防止整段绳漂走。试验不改时间轴缓存。 */
(function(root){
'use strict'
const node=typeof module!=='undefined'&&module.exports
const {Tying,at,STEP,lerp,distance}=node?require('./tie-physics.js'):root.TiePhysics
const {min,max,hypot,abs}=Math
class Trial{
  constructor(replay,frame){
    const snapshot=replay.seek(frame),base=replay.sim,plan=replay.plan
    const previous=replay.seek(snapshot.step-1)
    this.index=snapshot.step
    const options={model:base.model,iterations:12,method:'trial',seconds:Infinity,
      mu:base.material.friction,bend:base.material.bend,drag:.977,gravity:0,controls:g=>this.guide(g)}
    this.support=[]
    this.solver=new Tying(options,{cache:false})
    const s=this.sim=this.solver.sim
    s.p.set(snapshot.p);s.last.set(previous.p)
    for(let i=0;i<s.velocity.length;i++)s.velocity[i]=(s.p[i]-s.last[i])/STEP
    const poles=plan.id==='cow'||plan.id==='prusik'
    const kept=poles?[(s.n-1)>>1]:plan.id==='butterfly'?[0,s.n-1]:s.model.lines.map(l=>l.start)
    for(const i of kept)this.support.push({i,point:at(s.p,i)})
    this.factor=1
    s.broad(.22)
    this.solver.input(0)
    this.solver.store()
  }
  guide(g){
    for(const {i,point} of this.support)g.add(i,point,.065,1,2)
    if(!this.hold)return
    const {i,dest}=this.hold,s=g.sim
    const current=at(s.p,i),arc=s.arcs,limit=1.006
    let target=dest.slice()
    for(const anchor of this.support){
      if(s.owner[anchor.i]!==s.owner[i])continue
      const line=s.model.lines[s.owner[i]]
      let available=abs(arc[anchor.i]-arc[i])
      if(line.closed)available=min(available,arc[line.stop-1]-available)
      const d=distance(target,anchor.point)
      if(d>available*limit)target=lerp(anchor.point,target,available*limit/d)
    }
    const advance=min(1,.31*s.r[i]/max(.00001,distance(current,target)))
    g.add(i,lerp(current,target,advance),2.7,1,3)
  }
  grab(i,point){
    const s=this.sim
    if(!Number.isInteger(i)||i<0||i>=s.n||this.support.some(a=>a.i===i))return false
    if(!point||!point.every(Number.isFinite))return false
    this.hold={i,dest:point.slice()}
    return true
  }
  drop(){this.hold=null}
  step(){
    const s=this.sim
    s.gravity=this.factor*min(13,42*s.unit)*min(1,(s.steps+1)/45)
    this.solver.step()
  }
}
if(node)module.exports={Trial}
else root.TieTrial={Trial}
})(globalThis)
