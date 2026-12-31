/* node validate-tie.cjs [--csv]。逐步复核打结演示的标准输入。
   线段距离用端点与内部驻点求最小值，独立于仿真的碰撞代码。 */
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {Tying,STEP,at,distance,span,lerp,periodicLength}=require('./tie-physics.js')
const {make,ids}=require('./tie-plans.js')
const {Simulation}=require('./mechanics.js')
const {create}=require('./patterns.js')
const {items}=require('./catalog.js')
const {projection,knotDeterminant}=require('./verify.cjs')
const {abs,max,min,hypot,sqrt,floor,round,PI}=Math
const clamp=t=>min(1,max(0,t))
const pointTo=(x,y,z,a,b,c,d)=>{
  const f=clamp(-(x*a+y*b+z*c)/d)
  x+=f*a;y+=f*b;z+=f*c
  return x*x+y*y+z*z
}
function segmentTo(dx,dy,dz,a,b,c,u,v,w,aa,bb){
  const ab=a*u+b*v+c*w,det=aa*bb-ab*ab
  if(det>1e-17){
    const ad=dx*a+dy*b+dz*c,bd=dx*u+dy*v+dz*w
    const t=(ab*bd-bb*ad)/det,s=(aa*bd-ab*ad)/det
    if(t>=0&&t<=1&&s>=0&&s<=1){
      const x=dx+t*a-s*u,y=dy+t*b-s*v,z=dz+t*c-s*w
      return x*x+y*y+z*z
    }
  }
  return min(pointTo(-dx,-dy,-dz,u,v,w,bb),pointTo(-dx-a,-dy-b,-dz-c,u,v,w,bb),
    pointTo(dx,dy,dz,a,b,c,aa),pointTo(dx-u,dy-v,dz-w,a,b,c,aa))
}
class Survey{
  constructor(s){
    this.s=s
    this.rest=s.len.slice()
    this.ax=new Float64Array(3*s.n);this.left=this.ax.slice();this.right=this.ax.slice()
    this.scale=s.r.slice()
    this.near=1;this.body=1;this.pole=Infinity;this.offset=0;this.speed=0
    this.strain=0;this.total=0;this.turn=1
    this.initial=s.len.reduce((u,v)=>u+v)
  }
  step(){
    const s=this.s,p=s.p,r=s.r,a=this.ax,L=this.left,H=this.right,B=this.scale
    const order=s.segments,lines=s.model.lines
    let whole=0
    for(const l of lines){
      if(l.closed){
        for(let k=0;k<3;k++)assert.equal(p[k+3*l.start],p[k+3*(l.stop-1)])
      }
      for(let i=l.start;i<l.stop;i++){
        const v=3*i
        const x=p[v]-s.last[v],y=p[v+1]-s.last[v+1],z=p[v+2]-s.last[v+2]
        this.speed=max(this.speed,sqrt(x*x+y*y+z*z)/(2*r[i]))
        if(i===l.stop-1)continue
        for(let k=v;k<v+3;k++){
          a[k]=p[k+3]-p[k];L[k]=min(p[k],p[k+3])-r[i];H[k]=max(p[k],p[k+3])+r[i]
        }
        const dx=a[v],dy=a[v+1],dz=a[v+2]
        B[i]=dx*dx+dy*dy+dz*dz
        const d=sqrt(B[i])
        assert.ok(d>0&&s.len[i]===this.rest[i])
        whole+=d
        this.strain=max(this.strain,abs(d/s.len[i]-1))
        const back=i===l.start?(l.closed?3*(l.stop-2):v):v-3
        const fwd=i===l.stop-2?(l.closed?3*(l.start+1):v+3):v+6
        // 护套的三次 Hermite 圆整权重在 0 与 1/6 之间，开口使用单侧导数。
        // 两个二阶差分系数的绝对值和至多为 t(1−t)/2 + (t³+(1−t)³)/6 = 1/6。
        for(const j of [back,fwd]){
          const g=j===back?v:v+3,u=j===back?1:-1
          const X=dx-u*(p[g]-p[j]),Y=dy-u*(p[g+1]-p[j+1]),Z=dz-u*(p[g+2]-p[j+2])
          this.offset=max(this.offset,sqrt(X*X+Y*Y+Z*Z)/(6*r[i]))
        }
        if(i>l.start||l.closed){
          const x=p[v]-p[back],y=p[v+1]-p[back+1],z=p[v+2]-p[back+2]
          this.turn=min(this.turn,(dx*x+dy*y+dz*z)/(d*sqrt(x*x+y*y+z*z)))
        }
        for(const pole of s.model.poles){
          const y=p[v+1]-pole.y,z=p[v+2]-pole.z
          const dist=sqrt(pointTo(y,z,0,dy,dz,0,dy*dy+dz*dz+1e-30))
          this.pole=min(this.pole,(dist-pole.r)/r[i])
        }
      }
    }
    this.total=max(this.total,abs(whole/this.initial-1))
    // 穷举所有不共端点的边，仅在包围盒间距大于合计半径时跳过精算。
    for(let k=0;k<order.length;k++){
      const i=order[k],v=i*3,l=lines[s.owner[i]]
      for(let j=k+1;j<order.length;j++){
        const h=order[j],b=h*3
        if(H[v]<L[b]||H[b]<L[v]||H[v+1]<L[b+1]||H[b+1]<L[v+1]||H[v+2]<L[b+2]||H[b+2]<L[v+2])continue
        const same=s.owner[i]===s.owner[h]
        if(same&&(h===i+1||l.closed&&i===l.start&&h===l.stop-2))continue
        const d=segmentTo(p[v]-p[b],p[v+1]-p[b+1],p[v+2]-p[b+2],
           a[v],a[v+1],a[v+2],a[b],a[b+1],a[b+2],B[i],B[h])
        const t=sqrt(d)/(r[i]+r[h])
        this.near=min(this.near,t)
        const delta=s.arcs[h]-s.arcs[i]
        if(!same||(h-i>=3&&delta>=3.56*l.r&&(!l.closed||s.arcs[l.stop-1]-delta>=3.56*l.r)))this.body=min(this.body,t)
      }
    }
  }
  result(){
    // 任一时刻到较近一步的时间至多半步。两段距离减少量除以合计半径
    // 至多为 speed。三次曲线的两项偏差折算后至多再减 offset。
    return {gap:this.body,strain:this.strain,change:this.total,speed:this.speed,
      straight:this.near-this.speed,spline:this.near-this.speed-this.offset,
      pole:this.pole===Infinity?null:this.pole,poleMargin:this.pole===Infinity?null:this.pole-this.speed-this.offset,turn:this.turn}
  }
}
// 分别检查闭环线性化的每一行。两份首尾坐标必须相同且不凭空改变质心。
function seamUnit(){
  const s=new Simulation(make('prusik').model,{dress:false}),p=s.p
  for(let i=0;i<s.n-1;i++){
    p[i*3]+=.042*Math.sin(i*.28)
    p[i*3+1]+=.066*Math.cos(i*.157)
  }
  p.set(p.subarray(0,3),p.length-3)
  const q=p.slice(),alpha=.0002
  periodicLength(s,alpha,1)
  for(let i=0;i<s.n-1;i++){
    const a=3*i,old=distance(at(q,i),at(q,i+1))
    let err=old-s.len[i]+alpha*s.lambda[i]
    for(let j=a;j<a+3;j++)err+=(p[j+3]-q[j+3]-p[j]+q[j])*(q[j+3]-q[j])/old
    assert.ok(abs(err)<1e-10)
  }
  for(let j=0;j<3;j++){
    let sum=0
    for(let i=j;i<p.length-3;i+=3)sum+=p[i]-q[i]
    assert.ok(abs(sum)<1e-10&&p[j]===p[p.length-3+j])
  }
}
function cylinder(s){
  const p=s.p,P=[],pairs=[]
  let a=0,b=0
  for(let i=0;i<s.n;i++){
    const x=p[3*i],z=p[3*i+2],v=Math.atan2(x,z)
    a+=Math.atan2(Math.sin(v-b),Math.cos(v-b));b=v
    P.push([a,p[3*i+1],Math.hypot(x,z)])
  }
  const step=Math.PI*2
  for(let i=0;i<s.n-1;i++)for(let j=0;j<i-1;j++){
    const [x,y,z]=P[i],[q,r,h]=P[j]
    const u=P[i+1][0]-x,v=P[i+1][1]-y,w=P[j+1][0]-q,k=P[j+1][1]-r
    const n=Math.round((x-q)/step),dx=q-x+step*n,dy=r-y
    const det=u*k-v*w
    if(Math.abs(det)<1e-12)continue
    const f=(dx*k-dy*w)/det,g=(dx*v-dy*u)/det
    if(f>=0&&f<1&&g>=0&&g<1){
      const d=z+(P[i+1][2]-z)*f-h-(P[j+1][2]-h)*g
      pairs.push([j+g,d<0?1:-1,Math.abs(d)],[i+f,d>0?1:-1,Math.abs(d)])
    }
  }
  const waves=P.slice(1).filter((p,i)=>p[1]*P[i][1]<0).length
  pairs.sort((a,b)=>a[0]-b[0])
  return {turns:(P.at(-1)[0]-P[0][0])/step,waves,code:pairs.map(p=>p[1]>0?'+':'-').join(''),min:Math.min(...pairs.map(p=>p[2]))}
}
function view(s,x=0,y=0){
  const p=s.p.slice()
  for(let i=0;i<p.length;i+=3){p[i]+=x*p[i+2];p[i+1]+=y*p[i+2]}
  return projection({...s,p})
}
function rod(s){
  const p=s.p.slice(),turn=[0,0]
  for(let j=0;j<p.length;j+=3){
    const a=Math.atan2(p[j+1],p[j+2])
    p[j+2]=hypot(p[j+1],p[j+2])
    p[j+1]=a
    if(j){
      const diff=a-p[j-2]
      turn[p[j]>0?1:0]+=Math.atan2(Math.sin(diff),Math.cos(diff))/(2*PI)
    }
  }
  const segments=s.segments.filter(i=>abs(p[3*i+1])<1.46&&abs(p[3*i+4])<1.46)
  return {turn,total:turn[0]+turn[1],code:projection({...s,p,segments}).code[0]}
}
// 有开口的绳没有唯一闭合方式。只在已知视角和约定端点关系下用投影作回归量。
function structure(s,placed){
  const id=s.model.id,proj=projection(s)
  const target={overhand:3,'figure-eight':5,'double-overhand':5,stevedore:9,'figure-loop':1,
    butterfly:1,fisherman:5,zeppelin:3,clove:1,constrictor:3}
  if(target[id])for(let j=0;j<s.model.lines.length;j++)assert.equal(knotDeterminant(proj,j),target[id],id+' 端点闭合')
  if(id==='monkey'){
    for(let k=0;k<3;k++)for(const side of [-1,1]){
      const a=(k+1)%3,v=[],p=s.p
      for(const i of s.segments){
        const b=3*i
        if(side*p[b+k]>1.51&&p[b+a]*p[b+3+a]<0)v.push(p[b+(k+2)%3])
      }
      assert.ok(v.length===3&&abs(v[0]-v[1])>.48&&abs(v[1]-v[2])>.48,id+' 六面各三圈')
    }
    return '三组三圈'
  }
  if(id==='turks-head'){
    const z=cylinder(s)
    assert.equal(z.code,'+-'.repeat(10));assert.equal(z.waves,10)
    assert.ok(abs(z.turns-3)<.11&&z.min>.4)
    return '圆周交替十处'
  }
  if(s.model.poles.length){
    const z=rod(s)
    if(id==='cow'||id==='prusik'){
      const t=id==='cow'?1:3
      assert.deepEqual(z.turn.map(round),[t,-t])
      const n=(s.n-1)/2
      assert.ok(s.p[3*n+2]>s.model.poles[0].r+s.unit*2&&s.p[1]<s.p[3*n+1])
      return '左右反向各'+t+'圈'
    }
    assert.equal(floor(z.total),2)
    assert.equal(z.code,id==='clove'?'aABb':'aBACcb')
    return '柱面 '+z.code
  }
  if(id==='slip'){
    const peak=round((s.n-1)*36/s.len.reduce((a,b)=>a+b,0))
    assert.ok(s.p[0]<-5&&s.p.at(-3)<-1.5&&s.p[peak*3]>6.2)
    return '折回穿孔和短尾抽脱'
  }
  if(id==='reef'){
    assert.deepEqual(proj.code,['AbCDeF','cBafEd'])
    return '先后两个反向半结'
  }
  if(placed){
    // 与成品图核对相同视角下的逐股穿压。特定密集样本从端正视角略微偏开，避免近切。
    const eye=({'double-sheet':[0,.053],fisherman:[.052,.012],zeppelin:[0,.053]})[id]||[]
    const comparison=new Simulation(create(id))
    const a=view(s,...eye).code,b=view(comparison,...eye).code
    assert.deepEqual(a,b,id+' 收口前与图录核对')
    return '逐股穿压 '+a.map(c=>c.length).join('/')
  }
  if(['carrick','sheet','bowline','figure-loop'].includes(id))assert.deepEqual(proj.code,projection(new Simulation(create(id))).code)
}
const {slipTrial}=require('./tie-plans.js')
// 单结与活结共用同一只初始绳圈。在两个夹持位置之间沿绳取边界，
// 用中心点和边界组成一张仅供检验的三角扇。它对绳不施力。
function aperture(s,g,traces,step){
  const p=s.p
  const material=h=>h.i+h.v
  const first=material(g.all[1]),last=material(g.all[4])
  const tip=material(g.all[g.count-1])
  const active=material(g.all.slice(0,g.count).find(h=>h.role===3))
  let cx=0,cy=0,cz=0
  for(let j=first*3;j<=last*3;j+=3){
    cx+=p[j];cy+=p[j+1];cz+=p[j+2]
  }
  const n=last-first+1
  cx/=n;cy/=n;cz/=n
  for(const v of (tip===active?[active]:[active,tip])){
    const name=v===active?'work':'short'
    const trace=traces[name]??(traces[name]={z:null,through:[]})
    const x=p[v*3]-cx,y=p[v*3+1]-cy,z=p[v*3+2]-cz
    let side=null,gap=Infinity
    for(let i=first;i<=last;i++){
      const a=i*3,b=(i===last?first:i+1)*3
      const u=p[a]-cx,w=p[a+1]-cy,r=p[a+2]-cz
      const h=p[b]-cx,k=p[b+1]-cy,t=p[b+2]-cz
      const det=u*k-w*h
      if(abs(det)>1e-12){
        const f=(x*k-y*h)/det,l=(u*y-w*x)/det
        if(f>=0&&l>=0&&f+l<=1)side=z-f*r-l*t
      }
      const dx=h-u,dy=k-w,dz=t-r
      gap=min(gap,pointTo(u-x,w-y,r-z,dx,dy,dz,dx*dx+dy*dy+dz*dz+1e-20))
    }
    if(side!==null&&trace.z!==null&&(trace.z>=0)!==(side>=0)){
      trace.through.push({step,back:side<0,ratio:sqrt(gap)/(2*s.unit)})
    }
    trace.z=side
  }
}
function clipCheck(s,g,out){
  // 相邻夹持点之间应留出与折弯相符的弧长，避免把余绳挤成连续的小折。
  let prev=0,bend=0
  for(let i=1;i<g.count;i++){
    const a=g.all[i-1],b=g.all[i]
    const arc=s.arcs[b.i]+s.len[b.i]*b.v
    const chord=hypot(b.x-a.x,b.y-a.y,b.z-a.z)
    assert.ok(arc>prev)
    const fraction=chord/(arc-prev)
    out.minChord=min(out.minChord,fraction)
    out.maxChord=max(out.maxChord,fraction)
    prev=arc
  }
  const p=s.p
  for(let i=1;i<s.n-1;i++){
    for(let k=i*3;k<i*3+3;k++){
      const diff=(p[k+3]-p[k])/s.len[i]-(p[k]-p[k-3])/s.len[i-1]
      bend+=diff*diff
    }
  }
  out.count++
  out.maxBend=max(out.maxBend,bend)
  out.bend+=bend
}
function inspect(id,unfasten=false,weighted=process.argv.includes('--weight')){
  const p=make(id),formed=round((p.end??(id==='butterfly'?17.08:6.7))/STEP)
  if(unfasten)slipTrial(p)
  p.weighted=weighted
  const r=new Tying(p),s=r.sim,survey=new Survey(s)
  const initial=s.p.slice()
  const traces={}
  const clip=p.method==='grip'?{minChord:Infinity,maxChord:0,bend:0,maxBend:0,count:0}:null
  const until=round((unfasten?12:p.seconds)/STEP)
  const item=items[ids.indexOf(id)]
  const stages=p.phases
  assert.ok(stages.length>=4&&stages[0].frame===0&&stages.every((a,i)=>a.frame<r.total&&(!i||a.frame>stages[i-1].frame)))
  let check
  assert.equal(projection(s).records.length,0,id+' 起始投影')
  for(let k=0;k<=r.total;k++){
    if(k)r.step()
    survey.step()
    if(clip&&k<800){
      clipCheck(s,r.grips,clip)
      if(k>=336)aperture(s,r.grips,traces,k)
    }
    if(k===formed)check=structure(s,true)
    if(k===until)structure(s,false)
    if(k===round(4.18/STEP)&&id==='reef')assert.equal(projection(s).records.length,3)
    if(k===round(4.92/STEP)&&id==='butterfly')assert.equal(projection(s).records.length,2)
    if(k===round(5.46/STEP)&&id==='overhand')assert.equal(projection(s).records.length,2)
    if(s.model.lines[0].closed)assert.ok(r.grips.pair.length===1)
  }
  if(unfasten){
    assert.ok(distance(at(s.p,0),at(s.p,s.n-1))>.995*r.length)
    assert.equal(projection(s).records.length,0)
  }
  const out={id,seconds:r.total*STEP,steps:r.total,n:s.n,stages:stages.length,check,...survey.result()}
  if(clip){
    assert.ok(clip.minChord>.68&&clip.maxChord<1.02&&clip.maxBend<3,JSON.stringify(clip))
    const events=traces.work.through
    assert.ok(events.length===1&&events[0].back&&events[0].ratio>2,JSON.stringify(traces))
    assert.ok(events[0].step>=stages[2].frame&&events[0].step<stages[3].frame)
    if(id==='slip')assert.deepEqual(traces.short.through,[])
    out.aperture=events[0]
    out.grip={minChord:clip.minChord,maxChord:clip.maxChord,meanBend:clip.bend/clip.count,maxBend:clip.maxBend}
  }
  if(unfasten)out.id+='-release'
  const why=()=>JSON.stringify(out)
  if(process.argv.includes('--json'))console.log(JSON.stringify(out,(k,v)=>typeof v==='number'?Number(v.toFixed(6)):v))
  assert.ok(out.gap>.995&&out.strain<.015&&out.change<.003,why())
  assert.ok(out.straight>.18&&out.spline>.15&&out.turn>.45&&out.speed<.2,why())
  if(out.pole!==null)assert.ok(out.pole>.98&&out.poleMargin>.62,why())
  // 回看、往前寻找和读取画面缓存不改变模拟状态。
  assert.deepEqual(r.seek(0).p,new Float32Array(initial))
  assert.equal(r.seek(formed).step,formed)
  assert.deepEqual(r.seek(r.total).p,new Float32Array(s.p))
  return [item.num+' '+item.name+(unfasten?'再抽脱':''),Number(out.seconds.toFixed(6)),out.steps,out.n,out.stages,check,
    ...['change','strain','gap','speed','straight','spline','pole','poleMargin','turn'].map(k=>out[k]===null?'':out[k].toFixed(8))]
}
function run(){
  seamUnit()
  const summary=[['样本','时长（秒）','步数','离散点','步骤','检查内容','整绳总长相对偏差上限','局部段长相对偏差上限','最小非局部距离与合计半径比（上限1）','最大步移（直径）','步间折线间距下界（合计半径）','步间三次曲线间距下界（合计半径）','距柱面最小距离（半径）','步间曲线距柱面下界（半径）','相邻段方向余弦下界']]
  const selection=process.argv.filter(v=>/^\d+$/.test(v)).map(x=>ids[Number(x)-1])
  let failed=0
  for(const id of selection.length?selection:ids){
    try{summary.push(inspect(id));if(id==='slip')summary.push(inspect(id,true))}
    catch(e){failed++;console.error(id,e.message.slice(0,660),e.stack.split('\n').find(t=>t.includes(' at ')))}
  }
  if(failed)throw Error('检查未通过 '+failed+' 项')
  if(process.argv.includes('--csv')){
    assert.equal(summary.length,22)
    fs.writeFileSync(path.join(__dirname,process.argv.includes('--weight')?'自重数据.csv':'打结数据.csv'),'\ufeff'+summary.map(r=>r.join(',')).join('\r\n')+'\r\n')
  }
  console.log('核对通过',summary.length-1,'组，其中包括活结抽脱续算。')
}
if(require.main===module)run()
module.exports={Survey,inspect,structure,slipTrial,cylinder,rod,seamUnit,segmentTo,pointTo}
