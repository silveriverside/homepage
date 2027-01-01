/* 线芯动力学。输入初形只在装配时使用，逐帧求解在模型坐标中进行。
   XPBD 距离约束 + 局部曲率保持 + 绳段胶囊接触。单位为展示比例和秒。 */
(function(root){
'use strict'
const {abs,max,min,sqrt,exp,hypot}=Math
const clamp=t=>min(1,max(0,t))
const STEP=1/120
const F=n=>new Float64Array(n)
const D=(p,a,b)=>{const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2];return sqrt(x*x+y*y+z*z)}
class Simulation {
  constructor(model,{dress=true}={}) {
    this.model=model
    const lines=model.lines
    let n=0
    for(const l of lines){l.start=n; n+=l.points.length; l.stop=n}
    this.n=n
    const p=this.p=F(n*3), r=this.r=F(n), w=this.w=F(n)
    this.last=F(3*n); this.raw=F(3*n); this.rest=F(3*n)
    this.velocity=F(3*n);this.owner=new Uint16Array(n)
    this.len=F(n);this.len2=F(n);this.lambda=F(n);this.lambda2=F(n)
    this.ends=[];this.segments=[];this.arcs=F(n);this.flex=F(n*3)
    this.heat=F(n)
    this.tangent=F(n*3);this.row=F(n);this.invDiag=F(n);this.side=F(n)
    this.gravity=0;this.strength=0;this.tension=0
    this.down=[0,-1,0];this.grab=null;this.force=0;this.lastTouch=0;this.paused=false
    this.steps=0;this.sleeping=true;this.acc=0
    this.stitch=model.kind==='stitch';this.hair=model.kind==='hair'
    this.cloth=model.kind==='weave'
    this.defaults={memory:1,bend:1,friction:this.hair?.24:this.cloth?.57:.42}
    this.material={...this.defaults}
    this.maxR=Math.max(...lines.map(l=>l.r))
    const radii=lines.map(l=>l.r).sort((a,b)=>a-b)
    this.unit=radii[radii.length>>1]
    let lo=[1e3,1e3,1e3],hi=[-1e3,-1e3,-1e3]
    lines.forEach((l,m)=>{
      const a=l.start
      for(let k=0;k<l.points.length;k++){
        const i=a+k,b=i*3,q=l.points[k]
        this.owner[i]=m;r[i]=l.radii[k]
        w[i]=1/max(.35,(l.r/this.unit)**2)
        for(let d=0;d<3;d++){p[b+d]=q[d];lo[d]=min(lo[d],q[d]);hi[d]=max(hi[d],q[d])}
        if(k){this.segments.push(i-1);this.arcs[i]=this.arcs[i-1]+D(p,b,b-3)}
      }
      for(const k of new Set(l.pins)){w[a+k]=0;this.ends.push(a+k)}
    })
    this.center=hi.map((v,i)=>(v+lo[i])*.5)
    this.size=max(...hi.map((v,i)=>v-lo[i]))
    this.axis=(hi[0]-lo[0]>=hi[1]-lo[1])?0:1
    this.order=this.segments.slice()
    this.minB=F(n*3);this.maxB=F(n*3)
    this.checkpoints=F(n*3);this.buffer=0
    this.contacts=new Uint32Array(max(128,n*48));this.count=0
    this.raw.set(p)
    this.bound = model.joins.map(([a,ia,b,ib])=>[lines[a].start+ia,lines[b].start+ib,0])
    this.bake()
    if(dress)this.arrange()
    this.bake()
    this.broad(.16)
  }
  bake() {
    const p=this.p
    this.rest.set(p);this.last.set(p)
    for(const l of this.model.lines){
      for(let i=l.start;i<l.stop-1;i++){
        const a=3*i
        this.len[i]=D(p,a,a+3)
        if(i+2<l.stop) {
          this.len2[i]=D(p,a,a+6)
          for(let k=a;k<a+3;k++)this.flex[k]=p[k]+p[k+6]-2*p[k+3]
        }
      }
    }
    for(const b of this.bound)b[2]=D(p,b[0]*3,b[1]*3)
  }
  // 造型装配和动力学分开。放松手定控制点中的挤压，之后测量静长。
  arrange(){
    const p=this.p,q=this.raw,r=this.r,w=this.w, fixed=this.ends
    if(!this.stitch) for(const i of fixed)w[i]=.14
    const n=this.cloth?20:this.stitch?27:this.hair?42:58
    for(let j=0;j<n;j++){
      const t=j/(n-1)
      if(j%4===0)this.broad(.26)
      this.edges(.48,.094)
      this.curve(.12*(1-t))
      if(j<n-6) for(let b=0;b<this.n;b++){
        if(!w[b])continue
        const k=3*b,f=.022*(1-t)
        p[k]+=f*(q[k]-p[k]);p[k+1]+=f*(q[k+1]-p[k+1]);p[k+2]+=f*(q[k+2]-p[k+2])
      }
      this.collide(false,1.015)
      this.obstacles()
    }
    for(let j=0;j<(this.hair?26:10);j++){if(!(j%4))this.broad(.13);this.collide(false,1.012);this.obstacles()}
    for(const l of this.model.lines)if(l.closed){
      const a=3*l.start,b=3*(l.stop-1)
      for(let k=0;k<3;k++)p[a+k]=p[b+k]=(p[a+k]+p[b+k])*.5
    }
    for(const i of fixed) w[i]=0
    this.broad(.2)
  }
  // 用最长轴扫描线段包围盒。在稳定的索引上插入排序，沿用上一子步的顺序。
  broad(pad=.16) {
    const a=this.axis, b=(a+1)%3,c=(a+2)%3
    const p=this.p,r=this.r,order=this.order,owner=this.owner,lines=this.model.lines
    const low=this.minB,high=this.maxB,arc=this.arcs
    for(let j=0;j<order.length;j++){
      const i=order[j],d=3*i,h=max(r[i],r[i+1])*(1+pad)
      for(let k=d;k<d+3;k++){
        low[k]=min(p[k],p[k+3])-h;high[k]=max(p[k],p[k+3])+h
      }
      const x=low[d+a]
      let q=j-1
      while(q>=0&&low[3*order[q]+a]>x){order[q+1]=order[q];q--}
      order[q+1]=i
    }
    let count=0, pairs=this.contacts
    for(let j=0;j<order.length;j++) {
      const i=order[j],d=3*i, stop=high[d+a]
      for(let k=j+1;k<order.length;k++){
        const v=order[k],g=v*3
        if(low[g+a]>stop)break
        if(high[d+b]<low[g+b]||high[g+b]<low[d+b]||high[g+c]<low[d+c]||high[d+c]<low[g+c])continue
        if(owner[i]===owner[v]){
          const line=lines[owner[i]],u=abs(arc[i]-arc[v])
          if(abs(i-v)<3||u<line.r*3.56||(line.closed&&arc[line.stop-1]-u<line.r*3.56))continue
        }
        if(count>=pairs.length){const grown=new Uint32Array(pairs.length*2);grown.set(pairs);pairs=this.contacts=grown}
        pairs[count++]=i;pairs[count++]=v
      }
    }
    this.count=count
    this.checkpoints.set(p)
    this.buffer=pad
  }
  // 只在全部端点都没有离开上次包围盒的余量时复用候选对。
  prepareContacts(){
    const p=this.p,q=this.checkpoints,slack=this.buffer*.78
    for(let i=0;i<this.n;i++){
      const b=i*3,limit=slack*this.r[i]
      if(abs(p[b]-q[b])>limit||abs(p[b+1]-q[b+1])>limit||abs(p[b+2]-q[b+2])>limit){
        this.broad(.24)
        return
      }
    }
  }
  // 两条有界线段间的最近点。按重心权重把法向与摩擦修正分回四个端点。
  collide(friction,fill=1,report=null) {
    const pairs=this.contacts,p=this.p,r=this.r,w=this.w,last=this.last
    const mu=this.material.friction
    let hits=0
    for(let it=0;it<this.count;it+=2) {
      const i=pairs[it],j=pairs[it+1],a=i*3,b=j*3
      const ux=p[a+3]-p[a],uy=p[a+4]-p[a+1],uz=p[a+5]-p[a+2]
      const vx=p[b+3]-p[b],vy=p[b+4]-p[b+1],vz=p[b+5]-p[b+2]
      const dx=p[a]-p[b],dy=p[a+1]-p[b+1],dz=p[a+2]-p[b+2]
      const uu=ux*ux+uy*uy+uz*uz+1e-15,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz+1e-15
      const du=dx*ux+dy*uy+dz*uz,dv=dx*vx+dy*vy+dz*vz,det=uu*vv-uv*uv
      let s=det>1e-13*uu*vv?clamp((uv*dv-vv*du)/det):0
      let t=(uv*s+dv)/vv
      if(t<0){t=0;s=clamp(-du/uu)}
      else if(t>1){t=1;s=clamp((uv-du)/uu)}
      const h=((1-s)*r[i]+s*r[i+1]+(1-t)*r[j]+t*r[j+1])*fill
      const nx=dx+s*ux-t*vx,ny=dy+s*uy-t*vy,nz=dz+s*uz-t*vz
      const dd=nx*nx+ny*ny+nz*nz
      if(dd>=h*h)continue
      hits++
      const d=sqrt(dd)+1e-12
      if(report){
        if(d/h<report.ratio){report.ratio=d/h;report.pair=[i,j];report.gap=d-h}
        continue
      }
      const wa=(1-s)*w[i],wb=s*w[i+1],wc=(1-t)*w[j],wd=t*w[j+1]
      const sum=wa*(1-s)+wb*s+wc*(1-t)+wd*t
      if(sum<1e-9)continue
      const scale=(h-d)*.93/(sum*d)
      let x=nx*scale,y=ny*scale,z=nz*scale
      if(friction&&dd>1e-13){
        const rx=nx-(last[a]*(1-s)+last[a+3]*s-last[b]*(1-t)-last[b+3]*t)
        const ry=ny-(last[a+1]*(1-s)+last[a+4]*s-last[b+1]*(1-t)-last[b+4]*t)
        const rz=nz-(last[a+2]*(1-s)+last[a+5]*s-last[b+2]*(1-t)-last[b+5]*t)
        const normal=(rx*nx+ry*ny+rz*nz)/dd
        const tx=rx-normal*nx,ty=ry-normal*ny,tz=rz-normal*nz
        const f=min(1,mu*(h-d)/(sqrt(tx*tx+ty*ty+tz*tz)+1e-9))/sum
        x-=tx*f;y-=ty*f;z-=tz*f
      }
      p[a]+=x*wa;p[a+1]+=y*wa;p[a+2]+=z*wa
      p[a+3]+=x*wb;p[a+4]+=y*wb;p[a+5]+=z*wb
      p[b]-=x*wc;p[b+1]-=y*wc;p[b+2]-=z*wc
      p[b+3]-=x*wd;p[b+4]-=y*wd;p[b+5]-=z*wd
    }
    return hits
  }
  obstacles(friction=false){
    const p=this.p,r=this.r,w=this.w
    for(const pole of this.model.poles) {
      const h=pole.r,y=pole.y,z=pole.z
      for(let i=0;i<this.n;i++){
        const b=3*i
        if(!w[i]||abs(p[b])>pole.span/2)continue
        const dy=p[b+1]-y,dz=p[b+2]-z,d=sqrt(dy*dy+dz*dz)+1e-10
        const R=h+r[i]*1.036
        if(d<R){
          const uy=dy/d,uz=dz/d
          p[b+1]=y+R*uy;p[b+2]=z+R*uz
          if(friction){
            const dx=p[b]-this.last[b]
            const along=(p[b+1]-this.last[b+1])*uz-(p[b+2]-this.last[b+2])*uy
            const k=min(1,.45*this.material.friction*(R-d)/(sqrt(dx*dx+along*along)+1e-10))
            p[b]-=k*dx;p[b+1]-=k*along*uz;p[b+2]+=k*along*uy
          }
        }
      }
    }
    if(this.stitch){
      const t=this.model.cloth.thickness
      for(let i=0;i<this.n;i++){
        if(!w[i])continue
        const b=3*i+2,v=this.raw[b],s=v>0?1:-1
        p[b]=s*max(s*p[b],min(abs(v),t+r[i]))
      }
    }
  }
  // 初始松弛用普通长度投影。动力学中改用 XPBD，乘子在每个子步内累计。
  edges(stiff,bend){
    const p=this.p,w=this.w
    for(const l of this.model.lines)for(let i=l.start;i<l.stop-1;i++){
      const a=i*3
      for(let j=1;j<=2;j++){
        if(i+j>=l.stop)break
        const b=a+j*3,d=D(p,a,b),sum=w[i]+w[i+j]
        if(d<1e-9||!sum)continue
        const h=((j===1?this.len[i]:this.len2[i])/d-1)*(j===1?stiff:bend)/sum
        for(let k=0;k<3;k++){
          const u=(p[a+k]-p[b+k])*h
          p[a+k]+=u*w[i];p[b+k]-=u*w[i+j]
        }
      }
    }
  }
  // 距离约束的雅可比每行仅与左右两行相交。沿一股一次求解整组三对角方程，
  // 使端部扰动能传到长直芯的中部。折角和接触仍需在子步内重新线性化。
  stretchLine(alpha,gain=1) {
    const p=this.p,w=this.w,t=this.tangent,r=this.row,diag=this.invDiag,side=this.side
    const lambda=this.lambda,scale=this.stitch?1-.052*this.tension:1
    for(const l of this.model.lines) {
      const start=l.start,end=l.stop-2
      for(let i=start;i<=end;i++){
        const a=i*3
        const x=p[a+3]-p[a],y=p[a+4]-p[a+1],z=p[a+5]-p[a+2]
        const d=sqrt(x*x+y*y+z*z)+1e-12
        t[a]=x/d;t[a+1]=y/d;t[a+2]=z/d
        let A=w[i]+w[i+1]+alpha,B=this.len[i]*scale-d-alpha*lambda[i]
        if(i>start){
          const e=-w[i]*(t[a]*t[a-3]+t[a+1]*t[a-2]+t[a+2]*t[a-1])
          const k=e*diag[i-1]
          A-=k*e;B-=e*r[i-1]
          side[i]=k
        }
        diag[i]=1/A
        r[i]=B*diag[i]
      }
      let next=0
      for(let i=end;i>=start;i--){
        const a=i*3
        const dl=(i===end?r[i]:r[i]-side[i+1]*next)
        next=dl
        const h=dl*gain,u=w[i]*h,v=w[i+1]*h
        lambda[i]+=h
        p[a]-=u*t[a];p[a+1]-=u*t[a+1];p[a+2]-=u*t[a+2]
        p[a+3]+=v*t[a];p[a+4]+=v*t[a+1];p[a+5]+=v*t[a+2]
      }
    }
  }
  constraints(j,alpha,reverse) {
    const lengthScale=this.stitch?1-.052*this.tension:1
    const p=this.p,w=this.w,dst=j===1?this.len:this.len2,lambda=j===1?this.lambda:this.lambda2
    for(const l of this.model.lines){
      const end=reverse?l.start-1:l.stop-j,inc=reverse?-1:1
      for(let i=reverse?l.stop-1-j:l.start;i!==end;i+=inc){
        const a=i*3,b=(i+j)*3
        const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2]
        const d=sqrt(x*x+y*y+z*z)+1e-12
        const delta=(lengthScale*dst[i]-d-alpha*lambda[i])/(w[i]+w[i+j]+alpha)
        lambda[i]+=delta
        const h=delta/d,u=h*w[i],v=h*w[i+j]
        p[a]+=x*u;p[a+1]+=y*u;p[a+2]+=z*u
        p[b]-=x*v;p[b+1]-=y*v;p[b+2]-=z*v
      }
    }
  }
  curve(strength) {
    const p=this.p,w=this.w,bend=this.flex
    for(const l of this.model.lines)for(let i=l.start;i<l.stop-2;i++){
      const fact=strength/(w[i]+4*w[i+1]+w[i+2]+.001)
      for(let k=i*3;k<i*3+3;k++){
        const c=(bend[k]-p[k]+2*p[k+3]-p[k+6])*fact
        p[k]+=w[i]*c;p[k+3]-=2*w[i+1]*c;p[k+6]+=w[i+2]*c
      }
    }
  }
  links() {
    const p=this.p,w=this.w
    for(const [i,j,l] of this.bound) {
      const a=i*3,b=j*3, d=D(p,a,b),f=.91*(l/(d+1e-9)-1)/(w[i]+w[j]+.01)
      for(let k=0;k<3;k++) {
        const q=f*(p[a+k]-p[b+k])
        p[a+k]+=w[i]*q;p[b+k]-=w[j]*q
      }
    }
  }
  capture(){
    // 测量时不改变下一步的候选顺序，防止读取数值本身影响轨迹。
    if(!this.inspector){
      const probe=this.inspector=Object.create(this)
      probe.minB=F(3*this.n);probe.maxB=F(3*this.n);probe.checkpoints=F(3*this.n)
      probe.order=this.segments.slice()
      probe.contacts=new Uint32Array(this.contacts.length)
    }
    const probe=this.inspector
    probe.broad(.001)
    const report={ratio:1,pair:null,gap:0}
    report.contacts=probe.collide(false,1,report)
    let length=0,restLength=0,strain=0,displacement=0,energy=0,maxVel=0,peak=0
    for(let i=0;i<this.n;i++){
      const a=i*3
      const v=hypot(this.velocity[a],this.velocity[a+1],this.velocity[a+2])
      const dist=hypot(this.p[a]-this.rest[a],this.p[a+1]-this.rest[a+1],this.p[a+2]-this.rest[a+2])
      displacement=max(displacement,dist);maxVel=max(maxVel,v);energy+=v*v
      if(this.len[i]){
        const d=D(this.p,a,a+3),e=abs(d/this.len[i]-1)
        length+=d;restLength+=this.len[i];strain+=e;peak=max(peak,e)
      }
    }
    return { ...report,n:this.n,steps:this.steps,length,restLength,strain:strain/this.segments.length,peak,displacement,maxVel,energy:energy/this.n}
  }

  reset(){
    this.p.set(this.rest);this.last.set(this.rest);this.velocity.fill(0)
    this.tension=this.strength=this.gravity=this.force=this.acc=this.steps=this.lastTouch=0
    this.grab=null;this.heat.fill(0);this.sleeping=true
    this.order=this.segments.slice();this.broad(.16)
  }
  wake(){this.sleeping=false;this.lastTouch=this.steps}
  pull(i,target) {
    if(i<0||i>=this.n)return
    if(!this.w[i]){
      const l=this.model.lines[this.owner[i]]
      for(let k=1;k<l.stop-l.start;k++){
        if(i+k<l.stop&&this.w[i+k]){i+=k;break}
        if(i-k>=l.start&&this.w[i-k]){i-=k;break}
      }
    }
    const b=3*i,rest=this.rest
    const d=Math.hypot(...target.map((x,k)=>x-rest[b+k]))
    const reach=this.stitch?.36:this.cloth?.85:this.size*.235
    const dest=target.map((x,k)=>rest[b+k]+(x-rest[b+k])*min(1,reach/(d+1e-6)))
    // 指尖覆盖一小段弧长。保留左右最近的锚点，用剩余线长约束手能到达的区域。
    if(this.grab?.i===i)this.grab.dest=dest
    else {
      const members=[[i,1]],anchors=[]
      const l=this.model.lines[this.owner[i]],spread=max(this.r[i]*2.46,this.unit*1.47)
      for(const dir of [-1,1]){
        let arc=0
        for(let j=i+dir;j>=l.start&&j<l.stop;j+=dir){
          arc+=this.len[dir<0?j:j-1]
          if(!this.w[j]){anchors.push([j,arc]);break}
          if(arc<spread)members.push([j,.5+.5*Math.cos(Math.PI*arc/spread)])
        }
      }
      this.grab={i,dest,members,anchors}
    }
    this.wake()
    return i
  }
  release(){this.grab=null;this.wake()}
  // 根据距触点的三维距离给一簇节点速度，而非逐帧改写位置。
  pluck(index=-1,dir=[.28,.75,.6]){
    const p=this.p
    if(index<0){
      let best=1e8
      for(let i=0;i<this.n;i++)if(this.w[i]){
        const a=3*i,s=(p[a]-this.center[0])**2+(p[a+1]-this.center[1])**2-.46*p[a+2]
        if(s<best){index=i;best=s}
      }
    }
    const width=this.unit*(this.stitch?4.3:this.cloth?5.1:4.4)
    const amplitude=this.stitch?3.4:this.cloth?6.9:9.4
    for(let i=0;i<this.n;i++) {
      if(!this.w[i])continue
      const u=D(p,3*i,index*3)/width
      if(u>2.2)continue
      const f=amplitude*exp(-u*u*1.24)
      for(let k=0;k<3;k++)this.velocity[3*i+k]+=f*dir[k]
    }
    this.wake()
  }
  tune(settings={}){
    const a=this.material
    if(Number.isFinite(settings.memory))a.memory=clamp(settings.memory)
    if(Number.isFinite(settings.friction))a.friction=clamp(settings.friction)
    if(Number.isFinite(settings.bend))a.bend=max(.25,min(4,settings.bend))
    this.wake()
  }
  setLoad(t,g) {
    this.strength=clamp(t);this.gravity=clamp(g);this.wake()
  }
  step(){
    const p=this.p,v=this.velocity,w=this.w,q=this.rest,prev=this.last
    const drag=this.grab,dt=STEP,gravity=this.gravity*min(22,(this.cloth?52:70)*this.unit)
    const {memory,bend}=this.material
    const k=(this.hair?28:this.stitch?55:this.cloth?25:23)*memory
    const damp=this.hair?.973:this.stitch?.936:.968
    // 芯纱几乎没有几何余量。包缠时先限制端距增量，避免把伸长集中在直芯的末段。
    const rate=this.stitch?0:this.cloth?.032:this.model.spin?(this.model.id==='wrapped-yarn'?.019:.045):this.model.id==='bubble'?.023:this.hair?.051:this.model.kind==='cord'?min(.065,.324*this.unit):this.model.poles.length?.076:.104
    this.steps++
    this.tension+=(this.strength-this.tension)*.082
    prev.set(p)
    for(const i of this.ends){
      for(let a=0;a<3;a++) {
        const axis=this.model.stretch
        const factor=((a===0&&axis!=='y')||(a===1&&axis!=='x'))?rate*this.tension:0
        p[i*3+a]=q[i*3+a]+(q[i*3+a]-this.center[a])*factor
      }
    }
    for(let i=0;i<this.n;i++){
      if(!w[i])continue
      const b=i*3
      for(let j=0;j<3;j++){
        const a=b+j
        v[a]=v[a]*damp+dt*(gravity*this.down[j]+(q[a]-p[a])*k)
        p[a]+=dt*v[a]
      }
    }
    this.lambda.fill(0);this.lambda2.fill(0)
    this.prepareContacts()
    const n=this.n>1000?(this.cloth&&memory<.4?7:5):8
    let handle
    if(drag){
      const a=drag.i*3
      const aim=drag.dest.slice()
      const slack=this.stitch?1.026-.052*this.tension:1.025
      for(let cycle=0;cycle<3;cycle++)for(const [i,arc] of drag.anchors) {
        const b=i*3,dx=aim[0]-p[b],dy=aim[1]-p[b+1],dz=aim[2]-p[b+2]
        const ratio=slack*arc/(hypot(dx,dy,dz)+1e-12)
        if(ratio<1){
          aim[0]=p[b]+dx*ratio;aim[1]=p[b+1]+dy*ratio;aim[2]=p[b+2]+dz*ratio
        }
      }
      const del=aim.map((x,j)=>x-prev[a+j]),d=hypot(...del)
      const f=min(.36,max(.32*this.r[drag.i],.15*this.unit)/(d+.00001))
      handle=del.map((x,j)=>prev[a+j]+x*f)
    }
    for(let j=0;j<n;j++){
      if(drag){
        const b=3*drag.i
        const dx=handle[0]-p[b],dy=handle[1]-p[b+1],dz=handle[2]-p[b+2]
        for(const [index,gain] of drag.members){
          const q=3*index,g=.19*gain
          p[q]+=dx*g;p[q+1]+=dy*g;p[q+2]+=dz*g
        }
      }
      // 固定针孔附近的弯曲保持与目标静长相互牵制。让最后两轮专注于长度和接触。
      if(!this.stitch||j<n-2){
        if(memory>0)this.curve((this.stitch?.42:this.hair?.19:.27)*memory*sqrt(bend))
        this.constraints(2,(this.hair?.6:.39)/bend,j%2===0)
      }
      // 布面和圆杆会反向截住整股的位移。此处用局部投影交替消化边界反力。
      if(j===n-3&&!this.stitch&&!this.model.poles.length&&this.model.id!=='bubble')this.stretchLine(.0018,.86)
      else this.constraints(1,.0018,j%2!==0)
      if(this.bound.length)this.links()
      this.collide(true,1)
      this.obstacles(true)
    }
    // 绣线在两道针孔之间再正反各扫一次，分散孔口附近的伸长。
    if(this.stitch)for(let j=0;j<2;j++){
      this.constraints(1,.0018,j===0)
      this.collide(true)
      this.obstacles(true)
    }else{
      // 编织密集处的末轮接触可能把伸长留给一两个短段。再扫一次静长，交替满足接触。
      this.constraints(1,.0018,false)
      this.collide(false)
      this.obstacles(true)
    }
    // 末轮只沿线段接触法向修正，避免重复累加切向摩擦。仍须满足支撑物约束。
    for(let j=0;j<(this.stitch?2:1);j++){
      this.collide(false)
      this.obstacles(true)
    }
    // 紧密合股时，夹点前的短段容易承受整条线的拉伸。沿全股再传递张力，
    // 只投影接触法向，避免重复累积摩擦。直芯被外圈围住，改用交替的局部扫掠。
    if(this.model.spin){
      const core=this.model.id==='wrapped-yarn'
      for(let j=0;j<(core?16:4);j++){
        if(core)this.constraints(1,.0018,j%2===0)
        else this.stretchLine(.0018,.84)
        this.collide(false)
      }
    }
    let high=0
    for(let i=0;i<this.n;i++){
      const a=3*i
      if(this.len[i]){
        const strain=D(p,a,a+3)/(this.len[i]*(this.stitch?1-.052*this.tension:1))-1
        this.heat[i]+=(strain-this.heat[i])*.26
      } else this.heat[i]=this.heat[i-1]
      if(!w[i])continue
      for(let j=a;j<a+3;j++){
        const velocity=(p[j]-prev[j])/dt
        v[j]=max(-14,min(14,velocity))
        high=max(high,abs(velocity))
      }
    }
    this.force=high
    const quiet=!drag && abs(this.strength-this.tension)<1e-4
    if(quiet&&this.steps-this.lastTouch>40&&high<.004){this.sleeping=true;v.fill(0)}
    if(quiet&&this.steps-this.lastTouch>960&&high<.065){this.sleeping=true;v.fill(0)}
  }
  advance(dt,experiment) {
    if(this.paused||this.sleeping)return false
    this.acc+=min(dt,1/22)
    let moved=false
    while(this.acc>=STEP&&!this.sleeping&&!this.paused){
      this.acc-=STEP
      if(experiment)experiment.step()
      else this.step()
      moved=true
    }
    return moved
  }
}
const api={Simulation,STEP}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberDynamics=api
})(globalThis)
