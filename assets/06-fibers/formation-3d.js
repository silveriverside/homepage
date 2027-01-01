/* global THREE, FiberStudio, FiberDynamics, TiePhysics */
(function(root){
'use strict'
const T=THREE,V=T.Vector3
const {PI,cos,sin,atan2,hypot,min,max,abs}=Math
const {motion,STEP,clamp,span}=TiePhysics
const Y=new V(0,1,0)
// 一条弯针连续扫出一个表面，针舌单独铰接。中线和碰撞胶囊取自同一组点。
function tube(q,r,n=36){
  const vs=[],ns=[],uv=[],idx=[]
  const a=q.map(p=>new V().fromArray(p))
  const d=a.slice(1).map((p,i)=>p.clone().sub(a[i]).normalize())
  const l=a.map((p,i)=>i===0?d[0]:i===a.length-1?d[i-1]:d[i].clone().add(d[i-1]).normalize())
  const ar=[0]
  for(let i=1;i<a.length;i++)ar[i]=ar.at(-1)+a[i].distanceTo(a[i-1])
  const total=ar.at(-1)+PI*r
  let U=abs(d[0].x)>.87?new V(0,0,1):new V(1,0,0),start=0
  function ring(i,u){
    const D=l[i],W=new V().crossVectors(U,D).normalize()
    U.crossVectors(D,W).normalize()
    for(let k=0;k<=n;k++){
      const phi=k*PI*2/n,R=U.clone().multiplyScalar(cos(phi)*cos(u)).addScaledVector(W,sin(phi)*cos(u)).addScaledVector(D,sin(u))
      const p=a[i].clone().addScaledVector(R,r)
      vs.push(...p.toArray());ns.push(...R.toArray());uv.push(k/n,(ar[i]+r*(u+PI/2))/total)
      if(start>0&&k<n){
        const x=start+k
        idx.push(x-n-1,x,x+1,x-n-1,x+1,x-n)
      }
    }
    start+=n+1
  }
  for(let j=-8;j<0;j++)ring(0,PI*j/16)
  for(let j=0;j<a.length;j++)ring(j,0)
  for(let j=1;j<=8;j++)ring(a.length-1,PI*j/16)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(ns,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  return g
}
function orient(mesh,a,b){
  const A=new V().fromArray(a),B=new V().fromArray(b)
  mesh.position.copy(A)
  mesh.quaternion.setFromUnitVectors(Y,B.sub(A).normalize())
}
function lathe(profile,N){
  const p=[],uv=[],idx=[]
  for(let j=0;j<profile.length;j++){
    const [r,y]=profile[j]
    for(let k=0;k<=N;k++){
      const a=PI*2*k/N
      p.push(r*cos(a),y,r*sin(a))
      uv.push(k/N,j/(profile.length-1))
      if(j>0&&k<N){
        const i=(N+1)*j+k
        idx.push(i-N-1,i,i+1,i-N-1,i+1,i-N)
      }
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
function spinner(st){
  const body=[],cursor=[],pieces=[]
  const piece=(g,k,col,name='body')=>{
    const m=st.helper(g,k,col)
    ;(name==='body'?body:cursor).push(m)
    return m
  }
  const gold='#c19a55',dark='#784529',green='#365d51'
  const profile=[[.01,-1.02],[.095,-1.02],[.125,-.96],[.136,-.76],[.238,-.69],[.79,-.624],[.944,-.544],[.983,-.482],[.983,-.375],[.931,-.33],[.601,-.275],[.483,-.117],[.457,-.068],[.02,-.068]]
  piece(lathe(profile,88),5,'#b77b44')
  for(const [rad,y,col] of [[.97,-.506,dark],[.983,-.443,gold],[.903,-.321,green],[.475,-.115,dark]]){
    const m=piece(new T.TorusGeometry(rad,.021,12,76),8,col)
    m.rotation.x=PI/2;m.position.y=y
  }
  const collars=Array.from({length:st.sim.model.lines.length===2?2:st.sim.model.lines.length===3?3:4},()=>{
    const m=piece(new T.TorusGeometry(st.sim.unit*.88,.029,10,36),8,'#c59957','cursor')
    m.rotation.x=PI/2
    return m
  })
  const pin=piece(new T.SphereGeometry(.081,22,16),8,'#eee4bb','cursor')
  const inset=piece(tube([[-.124,.017,0],[.124,-.026,0]],.034),8,'#e2c378','cursor')
  for(const m of body)pieces.push({m,p:m.position.y})
  return (state,on)=>{
    for(const {m,p} of pieces){
      m.visible=on;m.position.y=p+state.y
      if(m===body[0])m.rotation.y=-state.angle
    }
    const a=.19+state.angle
    collars.forEach((m,j)=>{const a=state.angle+(state.ends ? .19 : .145+PI/4)+2*PI*j/collars.length; const r=state.ends?Math.hypot(state.ends[0][1][0],state.ends[0][1][2]):.295;m.visible=on;m.position.set(r*cos(a),state.y-.035,r*sin(a))})
    pin.visible=on;inset.visible=on
    pin.position.set(.979*cos(a),state.y-.438,.979*sin(a))
    inset.position.set(.712*cos(a),state.y-.294,.712*sin(a))
    inset.rotation.y=-a
  }
}
function implement(st,bar){
  const {r,points:p,color}=bar
  if(bar.radii){
    const base=new V().fromArray(p[0]),shoulder=new V().fromArray(p[1]),tip=new V().fromArray(p[2])
    const L=base.distanceTo(shoulder),D=shoulder.distanceTo(tip),rt=bar.radii.at(-1)
    const a=Math.asin((r-rt)/D)
    const profile=[]
    function arc(h,r,u,v){
      for(let j=0;j<=8;j++){
        const t=u+(v-u)*j/8
        profile.push([r*cos(t),h+r*sin(t)])
      }
    }
    arc(0,r,-PI/2,0)
    arc(L,r,0,a)
    arc(L+D,rt,a,PI/2)
    const m=st.helper(lathe(profile,40),5,color)
    return (q,on)=>{
      m.visible=on
      orient(m,q.points[0],q.points[2])
    }
  }
  const straight=p.length===2
  const line=straight?[[0,0,0],[0,new V().fromArray(p[0]).distanceTo(new V().fromArray(p[1])),0]]:p.map(x=>x.map((q,k)=>q-p[0][k]))
  const mesh=st.helper(tube(line,r),bar.style===6?8:bar.style,color)
  return (q,on)=>{
    mesh.visible=on
    if(straight)orient(mesh,...q.points)
    else mesh.position.fromArray(q.points[0])
  }
}
// 给同一条管网格按材料坐标染三段颜色。跨色处沿用原顶点、法线和毛羽，只有两只实体线尾。
function dye(fibers,parts){
 const f=fibers.lines[3],a=parts[3],b=parts[4],bridge=parts[5]
 const srgb=hex=>[1,3,5].map(k=>parseInt(hex.slice(k,k+2),16)/255)
 const gold=srgb(bridge.color),blue=srgb(b.color)
 for(const node of [fibers.mesh,fibers.fluff]){
   if(!node)continue
   const {tint,position}=node.geometry.attributes
   for(let i=0;i<position.count;i++){
     const u=(position.getX(i)-f.offset)/f.sub+a.start
     if(u>=bridge.start)tint.setXYZ(i,...(u>=b.start?blue:gold))
   }
   tint.needsUpdate=true
 }
}
class Graphics{
  constructor(el,quality=1){
    this.st=new FiberStudio(el,quality)
  }
  use(plan){
    const s=this.st
    this.plan=plan
    this.spin=!!plan.turns
    const sim=new FiberDynamics.Simulation(plan.model,{dress:false})
    s.use(plan.model.id,sim)
    if(plan.edge)dye(s.fibers,plan.parts)
    s.body.position.set(0,0,0)
    this.tools=plan.rig(0).tools.map(bar=>implement(s,bar))
    this.rotor=this.spin?spinner(s):null
    Object.assign(s.sun,{left:-7,right:7,top:7,bottom:-7})
    s.sun.updateProjectionMatrix()
    s.uniforms.lightVP.value.multiplyMatrices(s.sun.projectionMatrix,s.sun.matrixWorldInverse)
    this.reset()
  }
  reset(){
    this.yaw=null;this.pitch=null;this.zoom=1;this.pan=[0,0];this.focus=null
  }
  resize(w,h,dpr){this.st.resize(w,h,dpr)}
  aim(t,mode,peer){
    const s=this.st,plan=this.plan
    const spin=this.spin
    const [yaw,pitch,X,Yc,Z,W,H]=this.shot=plan.shot?plan.shot(t):
      spin?[.15,.15,0,-.46,0,4,10.65]:
      motion([[0,-.994,.43,0,.37,.05,7.06,5.52],[2,-.981,.38,0,1.31,.17,8.35,6.91],
        [3.75,-1.01,.38,0,1.31,.17,8.35,6.91],[5,-1.159,.53,0,.51,.08,5.94,4.917],
        [6.67,-.82,.65,0,-.43,.08,5.71,4.42],[7.5,-.62,.59,0,-.48,.088,5.88,4.47]],t)
    s.orbit.rotation.set(this.pitch??pitch,this.yaw??yaw,this.plan.roll||0,'ZXY')
    const q=this.focus||[X,Yc,Z]
    s.body.position.set(-q[0],-q[1],-q[2])
    s.orbit.updateMatrixWorld(true)
    let maxScale=min(s.w/W,s.h/H),cx=0,cy=0
    // 依据两端和针钩的投影扩大画框，避免送线过程中截断线头。
    if(!this.focus&&this.yaw===null&&!this.spin){
      const box=s.bounds(s.body.matrixWorld,s.sim.p)
      if(peer)box.union(s.bounds(s.body.matrixWorld,peer.p))
      for(const part of this.state.tools){
        if(['left','right','holder','needle'].includes(part.id))box.expandByPoint(new V().fromArray(part.points.at(-1)).applyMatrix4(s.body.matrixWorld))
        else if(part.id==='hook'){
          for(const p of part.points.slice(1))box.expandByPoint(new V().fromArray(p).applyMatrix4(s.body.matrixWorld))
        }else for(const p of part.points)box.expandByPoint(new V().fromArray(p).applyMatrix4(s.body.matrixWorld))
      }
      const pad=.42
      const fw=max(W,box.max.x-box.min.x+2*pad),fh=max(H,box.max.y-box.min.y+2*pad)
      maxScale=min(s.w/fw,s.h/fh)
      cx=max(box.max.x+pad-s.w/(2*maxScale),min(0,box.min.x-pad+s.w/(2*maxScale)))
      cy=max(box.max.y+pad-s.h/(2*maxScale),min(0,box.min.y-pad+s.h/(2*maxScale)))
    }
    const pp=s.pp=s.fit=maxScale*this.zoom*(mode?.87:1)
    const hw=s.w*.5/pp,hh=s.h*.5/pp,dx=cx-this.pan[0]/pp,dy=cy+this.pan[1]/pp
    Object.assign(s.camera,{left:dx-hw,right:dx+hw,top:dy+hh,bottom:dy-hh})
    s.camera.updateProjectionMatrix();s.camera.updateMatrixWorld(true)
    s.shadowsDirty=true
  }
  render(frame,{tools=true,heat=false,split=false,full=false,peer=null,removed=false}={}){
    const {st:s,plan}=this,t=frame.step*STEP
    const state=this.state=plan.rig(t)
    const p=s.sim.p
    p.set(frame.p)
    this.aim(t,full,peer)
    const {n,heat:v,len}=s.sim
    for(let i=0;i<n;i++){
      const j=3*i
      v[i]=len[i]?hypot(p[j]-p[j+3],p[j+1]-p[j+4],p[j+2]-p[j+5])/len[i]-1:v[i-1]
    }
    s.uniforms.heat.value=heat?1:0;s.uniforms.diagram.value=split?1:0
    this.tools.forEach((fn,i)=>fn(state.tools[i],tools&&(!removed||state.tools[i].id==='rail')))
    if(this.rotor)this.rotor(state,tools)
    s.render(true)
  }
}
root.FormationGraphics=Graphics
})(globalThis)