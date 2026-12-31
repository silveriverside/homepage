/* 打结过程的运动方程和抓点。步长、线段胶囊与普通操作台一致。
   所有绳在第 0 步有完整的材料编号。抓点作用于连续材料坐标，松开时没有位置替换。 */
(function(root){
'use strict'
const node=typeof module!=='undefined'&&module.exports
const {Simulation,STEP}=node?require('./mechanics.js'):root.FiberDynamics
const {sample}=node?require('./patterns.js'):root.FiberPatterns
const {min,max,sin,cos,PI,hypot,sqrt,abs,ceil,floor,round,exp}=Math
const clamp=t=>max(0,min(1,t))
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t
const lerp=(p,q,t)=>[mix(p[0],q[0],t),mix(p[1],q[1],t),mix(p[2],q[2],t)]
const distance=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const at=(p,i)=>[p[3*i],p[3*i+1],p[3*i+2]]
// 曲线只用于制备未打结的绳子、规划手和导眼。它不替代求解之后的绳芯。
class Path{
  constructor(points,step=.043,poly=false){
    const p=this.p=step>0?sample(points,step,poly):points
    const a=this.arc=[0]
    for(let j=1;j<p.length;j++)a.push(a[j-1]+distance(p[j],p[j-1]))
    this.length=a[a.length-1]
  }
  get(s){
    let lo=0,hi=this.p.length-1
    const a=this.arc
    s=max(0,min(s,this.length))
    while(hi>lo+1){
      const j=(hi+lo)>>1
      if(a[j]>s)hi=j
      else lo=j
    }
    return lerp(this.p[lo],this.p[hi],(s-a[lo])/(a[hi]-a[lo]||1))
  }
  nodes(spacing,even=false){
    let n=max(5,round(this.length/spacing))
    if(even)n+=n%2
    return Array.from({length:n+1},(_,i)=>this.get(this.length*i/n))
  }
}
// 在时间戳之间用三次 Hermite 插值。第一、末帧及停留段速度为零。
function motion(keys,t){
  let j=0
  const n=keys.length
  while(j<n-2&&t>keys[j+1][0])j++
  const a=keys[max(0,j-1)],b=keys[j],c=keys[j+1],d=keys[min(j+2,n-1)]
  const h=c[0]-b[0],u=clamp((t-b[0])/h),alpha=u*(1-u)*(1-u),beta=u*u*(u-1)
  const p=[]
  for(let k=1;k<b.length;k++){
    const v=(c[k]-b[k])/h
    const before=j===0?0:(b[k]-a[k])/(b[0]-a[0])
    const after=j===n-2?0:(d[k]-c[k])/(d[0]-c[0])
    const m=before*v>0?2*v*before/(v+before):0,q=after*v>0?2*v*after/(v+after):0
    p.push(mix(b[k],c[k],smooth(u))+h*(m*alpha+q*beta))
  }
  return p
}
const span=(t,a,b)=>smooth((t-a)/(b-a))
function scene(id,lines,poles=[],yaw=0,pitch=0){
  return {id,kind:'knot',ties:[],joins:[],poles,yaw,pitch,stretch:'x',
    lines:lines.map(({points,r,color,closed=false,name='绳'})=>({
      points,r,radii:points.map(()=>r),color,style:'sheath',name,pins:[],twist:1,
      closed,tip:'',flat:1
    }))}
}
function times(description){
  const phases=description.map(([t,label,detail])=>({t,frame:round(t/STEP),label,detail}))
  return phases
}
class GripSet{
  constructor(sim){
    this.sim=sim
    this.all=[]
    this.count=0
    this.pair=[]
    for(const l of sim.model.lines)if(l.closed){
      const a=l.start,b=l.stop-1
      sim.w[a]=sim.w[b]=2
      this.pair.push([3*a,3*b])
    }
  }
  // 在相邻两节点的线性组合上施加柔性约束。参数 alpha 为柔度除以时间步的平方。
  // s 可以变化，让绳子经过导眼，或保持不变，让夹子夹住同一小段。
  add(s,target,alpha=.35,weight=1,role=0){
    if(weight<.0001)return
    const sim=this.sim
    let j=floor(s),v=s-j
    if(!sim.len[j]){j--;v=1}
    const u=1-v,ix=this.count++
    const g=this.all[ix]||(this.all[ix]={})
    g.i=j;g.u=u;g.v=v;g.a=3*j;g.x=target[0];g.y=target[1];g.z=target[2]
    g.role=role;g.weight=weight;g.lx=g.ly=g.lz=0
    g.alpha=alpha/(weight*weight)
    g.wa=u*sim.w[j];g.wb=v*sim.w[j+1]
    g.im=1/(g.wa*u+g.wb*v+g.alpha)
    return g
  }
  apply(){
    const p=this.sim.p
    for(let i=0;i<this.count;i++){
      const g=this.all[i],{a,u,v,im,wa,wb,alpha}=g
      const x=(g.x-p[a]*u-p[a+3]*v-alpha*g.lx)*im
      const y=(g.y-p[a+1]*u-p[a+4]*v-alpha*g.ly)*im
      const z=(g.z-p[a+2]*u-p[a+5]*v-alpha*g.lz)*im
      g.lx+=x;g.ly+=y;g.lz+=z
      p[a]+=x*wa;p[a+1]+=y*wa;p[a+2]+=z*wa
      p[a+3]+=x*wb;p[a+4]+=y*wb;p[a+5]+=z*wb
    }
  }
  close(){
    // 闭环首尾是同一材料点的两份半质量表示。
    const p=this.sim.p
    for(const [a,b] of this.pair)for(let j=0;j<3;j++)p[a+j]=p[b+j]=(p[a+j]+p[b+j])*.5
  }
}
// 单个闭环的首、尾截面在显存里分开，在线芯方程里共用同一个自由度。
// 舍去最后一行和列，余下的是开链三对角矩阵 T。用同一次分解解 T x = b 和
// T y = q，q 是被舍列，最后用 Schur 补恢复后一条边的拉力。
function periodicLength(s,alpha,gain){
  const p=s.p,m=s.n-2,t=s.tangent,x=s.row,z=s.invDiag,side=s.side
  const y=s.seamColumn||(s.seamColumn=new Float64Array(m+1))
  const dot=(i,j)=>-(t[i]*t[j]+t[i+1]*t[j+1]+t[i+2]*t[j+2])
  for(let i=0;i<=m;i++){
    const b=3*i,dx=p[b+3]-p[b],dy=p[b+4]-p[b+1],dz=p[b+5]-p[b+2]
    const l=sqrt(dx*dx+dy*dy+dz*dz)+1e-14
    t[b]=dx/l;t[b+1]=dy/l;t[b+2]=dz/l
    x[i]=s.len[i]-l-alpha*s.lambda[i]
  }
  const first=dot(0,3*m),last=dot(3*m-3,3*m)
  for(let i=0;i<m;i++){
    let d=2+alpha
    y[i]=i===0?first:i===m-1?last:0
    if(i){
      const e=dot(3*i-3,3*i),f=side[i]=e*z[i-1]
      d-=e*f;x[i]-=e*x[i-1];y[i]-=e*y[i-1]
    }
    z[i]=1/d;x[i]*=z[i];y[i]*=z[i]
  }
  for(let i=m-2;i>=0;i--){
    x[i]-=side[i+1]*x[i+1];y[i]-=side[i+1]*y[i+1]
  }
  const tail=(x[m]-first*x[0]-last*x[m-1])/(2+alpha-first*y[0]-last*y[m-1])
  for(let i=0;i<=m;i++){
    const u=gain*(i===m?tail:x[i]-tail*y[i])
    s.lambda[i]+=u
    const a=i*3,b=i===m?0:a+3
    for(let k=0;k<3;k++){
      p[a+k]-=u*t[a+k]
      p[b+k]+=u*t[a+k]
    }
  }
  for(let k=0;k<3;k++)p[3*m+3+k]=p[k]
}
function seamBend(s,strength,bend){
  const p=s.p,a=(s.n-2)*3,b=3
  for(let j=0;j<3;j++){
    const f=(2*p[j]-p[a+j]-p[b+j])*strength/6
    p[a+j]+=f;p[b+j]+=f;p[j]-=2*f;p[a+b+j]=p[j]
  }
  const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2]
  const d=sqrt(x*x+y*y+z*z)+1e-14
  const c=1.8/bend,i=s.n-2
  const u=(s.len[i]+s.len[0]-d-c*s.lambda2[i])/(2+c)
  s.lambda2[i]+=u
  for(let j=0;j<3;j++){
    const h=(p[b+j]-p[a+j])*u/d
    p[b+j]+=h;p[a+j]-=h
  }
}
class Tying {
  constructor(plan,settings={}){
    this.plan=plan
    const s=this.sim=new Simulation(plan.model,{dress:false})
    s.flex.fill(0)
    s.material.memory=0
    s.material.friction=settings.mu??plan.mu??.24
    s.material.bend=settings.bend??plan.bend??1
    s.gravity=plan.gravity??(plan.weighted?.075*min(13,42*s.unit):0)
    this.grips=new GripSet(s)
    if(this.grips.pair.length&&plan.model.lines.length!==1)throw Error('闭环打结当前只支持整根闭环')
    this.total=round(plan.seconds/STEP)
    this.length=s.len.reduce((u,v)=>u+v,0)
    this.cache=settings.cache!==false
    this.frames=[]
    for(const l of s.model.lines)for(let i=l.start;i<l.stop-2;i++)s.len2[i]=s.len[i]+s.len[i+1]
    this.input(0)
    this.store()
  }
  input(frame){
    this.grips.count=0
    this.plan.controls(this.grips,frame*STEP)
  }
  step(){
    const s=this.sim,g=this.grips,plan=this.plan
    if(s.steps>=this.total)return
    this.input(++s.steps)
    const p=s.p,v=s.velocity,last=s.last,dt=STEP
    last.set(p)
    const drag=plan.drag??.966
    for(let i=0;i<p.length;i++){
      v[i]=drag*v[i]+(i%3===1?-dt*s.gravity:0)
      p[i]+=dt*v[i]
    }
    s.lambda.fill(0);s.lambda2.fill(0)
    s.prepareContacts()
    const n=plan.iterations||8,compliance=g.pair.length?.00014:.00042
    for(let k=0;k<n;k++){
      if(k<n-2){
        g.apply()
        s.curve(.038*s.material.bend)
        s.constraints(2,1.8/s.material.bend,k%2===0)
        if(g.pair.length){
          g.close()
          seamBend(s,.038*s.material.bend,s.material.bend)
        }
      }
      if(k===1||k===n-3||k===n-1){
        if(g.pair.length)periodicLength(s,compliance,.95)
        else s.stretchLine(compliance,.95)
      }
      else s.constraints(1,compliance,k%2===1)
      if(k===2)s.prepareContacts()
      s.collide(k<n-2)
      s.obstacles(k<n-2)
      if(g.pair.length)g.close()
    }
    s.collide(false);s.obstacles()
    if(g.pair.length)g.close()
    // 夹住同一批材料点的两条开绳在下垂后收口较急，再平衡局部伸长和接触。
    if(plan.weighted&&plan.method==='grip'){
      for(let k=0;k<9;k++){
        s.stretchLine(.00024,.97)
        s.collide(false);s.obstacles()
      }
    }
    for(let i=0;i<p.length;i++)v[i]=(p[i]-last[i])/dt
    this.store()
  }
  store(){
    const s=this.sim,p=s.p
    let length=0,peak=0,shift=0
    for(let i=0;i<s.n;i++){
      const j=3*i
      if(s.len[i]){
        const x=p[j]-p[j+3],y=p[j+1]-p[j+4],z=p[j+2]-p[j+5]
        const d=sqrt(x*x+y*y+z*z)
        length+=d;peak=max(peak,abs(d/s.len[i]-1))
      }
      const x=p[j]-s.last[j],y=p[j+1]-s.last[j+1],z=p[j+2]-s.last[j+2]
      shift=max(shift,sqrt(x*x+y*y+z*z)/(s.r[i]*2))
    }
    const record=this.current={step:s.steps,length,peak,shift,count:this.grips.count}
    if(this.cache){
      record.p=new Float32Array(p)
      this.frames.push(record)
    }
    return record
  }
  seek(step){
    const k=min(this.total,max(0,round(step)))
    while(this.sim.steps<k)this.step()
    return this.cache?this.frames[k]:this.current
  }
}
const api={Tying,Path,GripSet,periodicLength,scene,motion,clamp,smooth,mix,span,lerp,distance,at,times,STEP}
if(node)module.exports=api
else root.TiePhysics=api
})(globalThis)
