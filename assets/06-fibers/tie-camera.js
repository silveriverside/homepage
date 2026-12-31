/* global THREE,FiberStudio,FiberDynamics,TiePhysics,TieSurface */
(function(root){
'use strict'
const {motion,mix,clamp,span,STEP,GripSet}=TiePhysics
const {min,max,abs,round,cos,sin,hypot,PI}=Math
const T=THREE,V=T.Vector3,identity=new T.Matrix4()
// 每个取景标记为秒、左右转角、俯仰角、画心、横向跨度和纵向跨度。
// 取景独立于动力学。自动跟随聚焦于结体，切到全绳能看到另一端送来的余量。
function shots(p){
  const a=p.id,d=p.end||0,f=p.seconds
  if(a==='overhand')return [
    [0,-.09,.17,-2.8,.31,0,16.2,10.2],[1.2,-.13,.17,-1,.92,0,14.8,10.8],
    [2.75,-.26,.15,1.12,.5,.3,16.3,10.1],[4.24,-.52,-.09,.52,.44,1.61,13.12,10.35],
    [5.36,-.76,-.31,.28,0,.32,12.4,8.2],[6.73,-.13,.13,.11,-.01,0,13.87,7.68],
    [8.52,.16,.19,-.2,-.16,0,15.93,8],[10.08,.34,.31,-.09,.14,.11,12.1,6.12],
    [12,-.12,.27,0,.21,0,8.3,4.34]]
  if(a==='slip')return [
    [0,-.1,.21,-1.3,.25,0,17.64,10.05],[1.49,.05,.09,.56,.45,.25,18.5,11.14],
    [2.8,.16,.15,1.55,.79,.82,17.9,10.1],[4.37,-.35,.31,.17,.66,1.62,13.61,10.5],
    [5.39,-.77,-.26,.46,-.6,.54,12.25,9.54],[6.92,-.19,.11,.21,-.03,.15,14.7,7.98],
    [9.87,.07,-.16,1.62,0,.23,15,6.72],[12,-.17,-.22,2.44,.22,0,14.71,6.74],
    [13.7,-.42,.34,1.3,2.4,.37,13,10.4],[17,.13,.27,1.14,1.9,0,13.4,7.8],
    [19.7,.33,.12,.32,1.49,-.45,8.91,6.67],[21.49,-.27,.32,.15,.84,-.92,8.65,5.29],
    [22.7,.13,.27,.94,.57,0,18,7.6],[24.67,0,0,5,.1,0,54,11]]
  if(a==='butterfly')return [
    [0,-.25,.12,0,-4.62,0,17.5,16.3],[2.45,.32,.21,0,-4.88,0,17.3,16.8],
    [4.91,-.23,.24,0,-4.55,0,16.94,16.85],[6.84,-.74,.47,0,-.91,-3,19.1,13],
    [8.76,-.25,.19,0,2.44,-.78,17.57,12.18],[10.43,.43,.29,0,.89,1,16.5,10.4],
    [12.18,.19,.14,0,.57,.3,11.39,8.24],[13.93,-.63,-.31,0,.36,0,12.05,9.55],
    [15.77,-.39,.01,0,-.34,-.61,13.62,10.07],[17.31,-.09,.15,0,-.59,-.44,15.6,11.73],
    [20.99,.37,.09,0,-2,.18,19.3,14.5],[22,.08,.15,0,-2.57,.17,17,14.44]]
  if(a==='cow'||a==='prusik'){
    const many=a==='prusik'
    const v=many?[[0,.47,-.32],[1.64,.76,-2.18],[2.63,.42,-3.77],[3.92,.63,-5.69],[5.09,.29,-6.46],
      [6.68,-.82,-7.46],[7.9,-.86,-5.27],[9.47,-.41,-6.47],[11.81,.75,-7.32],[13.64,.81,-5.11],
      [15.09,.26,-6.03],[17.16,-.55,-6.53],[19.4,-.11,-6.54],[22.4,.53,-6.81],[25.4,.13,-6.44]]:
      [[0,.45,-.33],[1.95,.62,-1.65],[3.56,.54,-3.31],[5.06,.71,-5],[6.6,.2,-5.94],[8.74,-.57,-6.67],[11.6,-.46,-6.69],[13.67,.16,-6.48]]
    return v.map(([t,y,z])=>{
      const u=span(t,d-2.5,d+.12),w=span(t,d,f)
      return [t,y,z,0,-.15-1.26*u-1.2*w,.12,many?7.5+3.8*u:8.96+1.69*u, (many?4.95:6.14)+3.24*u+3.1*w]
    })
  }
  if(a==='clove'||a==='constrictor')return [
    [0,-.21,-.17,0,-1,.2,10.6,9.6],[1.62,.65,1.45,-.7,.1,0,9,6.81],
    [2.33,.73,2.98,-.64,0,0,8.6,5.82],[3.63,.3,5.98,-.26,-.06,.3,8.2,6.34],
    [5.38,-.67,6.98,.66,.24,0,8.07,6],[6.58,-.93,5.25,.32,-.08,0,8.52,6.24],
    [7.54,.16,5.95,0,.09,1.38,7.45,5.8],[8.83,.42,5.84,-.19,.33,.62,8.96,8.28],
    [f,a==='clove'?-.22:.32,6.03,0,0,0,9.96,9.24]]
  if(a==='monkey')return [
    [0,.4,-.22,.24,-1,0,8,8],[3,.16,.25,0,-.34,0,7.52,5.78],
    [6.1,.58,-.39,0,-.13,0,6.88,5.5],[8.71,1.23,-.21,0,0,0,6.6,5.83],
    [12.3,2.47,.55,.02,0,0,7.1,5.7],[14.48,3.81,1.14,0,0,0,6.76,6],
    [17.4,4.34,.89,0,0,0,6.54,5.58],[20.71,5.8,.42,0,-.41,0,7.5,6.09],
    [f,6.95,-.46,0,-.52,0,7.83,6.93]]
  if(a==='turks-head')return [
    [0,-.17,.63,0,0,0,8.7,9.4],[2.39,-.62,-.42,0,0,0,8.49,6.39],
    [4.74,-1.12,.33,0,0,0,8.3,6.1],[7.55,-3.01,.65,0,0,0,8.57,6.89],
    [9.19,-5.29,.21,0,0,0,8.5,6.13],[11.77,-7.93,.27,0,0,0,8.27,6.17],
    [14.94,-11.99,.48,0,-.14,0,8.92,7.57],[f,-12.71,.85,0,-.19,0,8.6,8.53]]
  if(a==='figure-loop')return [
    [0,-.17,.18,0,2.83,0,9.43,10.8],[3.1,-.22,.02,0,-.52,0,8.3,8.08],
    [5.43,.48,.05,0,0,0,7.86,10.5],[7.34,.07,.13,0,-1.64,0,11.2,14.31],
    [9.18,-.42,-.22,0,-2.86,0,8.03,9.55],[11.54,.36,-.1,0,.45,0,7.72,8.7],
    [14.1,.11,.29,0,1.24,0,8.2,11.33],[15.69,-.13,.24,0,.11,0,9.3,16.46],
    [f,.12,.03,0,0,0,10.2,17.81]]
  if(a==='bowline')return [
    [0,-.2,.08,-.56,-.15,0,12.5,9],[3,-.4,.23,-1.57,.02,.2,10.8,7.62],
    [5.28,.09,.03,0,-.31,0,13.73,8.52],[7.34,.54,.08,-1.65,.1,0,9.1,6.36],
    [9.42,-.43,-.16,-1.04,.06,0,9.9,6.54],[10.77,-.1,.08,.18,-.25,0,13.02,8.35],
    [f,.16,.21,1.18,0,0,16.21,7.98]]
  const two=p.tracks?.length===2
  const wide=a==='carrick'||a==='double-overhand'||a==='double-sheet'
  const width=wide?14.67:13.57,h=wide?7.49:6.88
  const finish=two?(a==='fisherman'?12.78:width*.92):a==='stevedore'?12.05:10.33
  const h2=a==='zeppelin'?9.15:h
  const direction=a==='double-overhand'?-1:1
  return [[0,-.05,.04,0,0,0,width+.92,h2],[d*.36,.27*direction,.24,0,0,0,width,h2],
    [d*.63,-.46*direction,-.3,-.46,0,0,width*.87,h2*.95],[d*.82,.26*direction,.19,.2,0,.15,width*.87,h2*.92],
    [d,-.04,.04,0,0,0,width,h2],[mix(d,f,.53),-.34*direction,.27,0,0,0,width*1.03,h2],
    [f,.14,.14,0,.17,0,finish,min(h2,finish*.59)]]
}
// 在取景草图之外，按这一帧真实的绳材位置留出空间。只有直尾和未送入的
// 余绳允许出画，镜头不参与力学。所有计算只依赖当帧，倒拖时间轴也能复现。
function frameTarget(st,plan,t,p,mat,center,fit,w,h,guide){
  if(!guide)return fit
  const id=plan.id,n=st.sim.n,s=st.sim
  const m=mat.elements
  const x0=center.x,y0=center.y
  let x1=x0-.27*w/fit,x2=x0+.27*w/fit,y1=y0-.27*h/fit,y2=y0+.27*h/fit
  function keep(i,u=1,pad=2){
    const j=3*i
    const x=m[0]*p[j]+m[4]*p[j+1]+m[8]*p[j+2]
    const y=m[1]*p[j]+m[5]*p[j+1]+m[9]*p[j+2]
    const radius=max(pad*s.r[i],min(.12*w,.12*h,15)/fit)
    x1=min(x1,mix(x0,x-radius,u));x2=max(x2,mix(x0,x+radius,u))
    y1=min(y1,mix(y0,y-radius,u));y2=max(y2,mix(y0,y+radius,u))
  }
  if(id==='overhand'||id==='slip'){
    const slip=id==='slip',k=1-span(t,7.37,8.76)
    for(let i=0;i<n;i++){
      let u=k
      if(slip){
        u=max(u,span(t,6.4,7.3)*(1-span(t,16.8,18.4))*span(i,22,55))
        if(t>21.4)u=max(u,span(t,21.4,24.5))
      }
      keep(i,u)
    }
  }else if(id==='butterfly'){
    for(let i=0;i<n;i++)keep(i,1-span(abs(i-(n-1)/2)/n,.217,.327),2.55)
  }else if(id==='cow'||id==='prusik'){
    const arrive=span(t,plan.end-4,plan.end+.57)
    for(let i=0;i<n;i++)keep(i,max(arrive,1-span(min(i,n-1-i)/n,.019,.085)))
  }else for(let j=0;j<plan.tracks.length;j++){
    const track=plan.tracks[j],l=plan.model.lines[j],last=l.stop-1
    const d=track.pathAt(t)/track.ds
    const spec=track.spec
    const start=spec[0][0],end=spec.at(-1)[0]
    const head=span(t,start-1.38,start)*(1-span(t,end,end+1.23))
    const lo=id==='figure-loop'?.72:id==='monkey'?.067:.12
    for(let i=l.start;i<=last;i++){
      const k=(last-i)/(last-l.start)
      const loose=1-span(last-i-d,-2,8)
      const include=1-span(k,1-lo,1-lo+.115)
      let u=loose*include
      if(id==='figure-loop'){
        u=max(u,loose*max(span(t,14.18,16.2),span(t,6,7.45)*(1-span(t,8.39,10.14))))
      }
      if(id==='clove'||id==='constrictor')u=max(u,loose*span(t,end-.85,end+1.27))
      keep(i,max(u,head*(1-span(last-i,0,9))),1.88)
    }
  }
  // 水平和竖直方向各留 4% 空白。局部越界时先平移，仍无空间才后退。
  const pp=min(fit,.922*w/(x2-x1),.922*h/(y2-y1))
  const rx=.462*w/pp,ry=.462*h/pp
  center.x=min(max(x0,x2-rx),x1+rx)
  center.y=min(max(y0,y2-ry),y1+ry)
  return pp
}
class Lens{
  constructor(studio){
    this.st=studio
    this.reset()
  }
  reset(){
    this.spin=null;this.aim=null;this.zoom=1;this.shift=[0,0];this.override=null
    this.lock=null
  }
  use(plan){
    this.plan=plan;this.keys=shots(plan)
    this.reset()
  }
  view(f,mode,settings={}){
    const st=this.st,sz=st.w,ht=st.h,t=f.step*STEP
    const a=motion(this.keys,t)
    let [yaw,pitch,cx,cy,cz,sx,sy]=a
    if(settings.reduced||mode==='all'){
      yaw=this.plan.model.yaw;pitch=this.plan.model.pitch
    }
    if(this.spin)[yaw,pitch]=this.spin
    st.yaw=yaw;st.pitch=pitch
    st.orbit.rotation.set(pitch,yaw,0,this.plan.model.poles.length?'YXZ':'XYZ')
    // 绕屏幕竖轴转半圈。与简单翻转图像不同，深度及遮挡都反向。
    if(settings.rear)st.orbit.rotateOnWorldAxis(new V(0,1,0),PI)
    st.body.position.set(0,0,0)
    st.orbit.updateMatrixWorld(true)
    const mat=st.body.matrixWorld
    const box=st.bounds(mat,f.p)
    const full=box.getCenter(new V()),dim=box.getSize(new V())
    const mini=sz<660,low=ht<370
    const left=settings.bare?0:mini?8:20
    const right=settings.bare?0:mini?51:min(119,sz*.068+32)
    const top=settings.bare?0:mini?(low?36:48):low?42:73
    const base=settings.bare?0:low?25:mini?34:45
    const w=max(70,sz-left-right),h=max(45,ht-base-top)
    const allScale=min(w/dim.x,h/dim.y)*(settings.bare?.91:.89)
    const target=new V(cx,cy,cz).applyMatrix4(mat)
    const guide=mode==='all'||settings.trial?0:this.plan.id==='overhand'||this.plan.id==='slip'?1:span(t,.34,min(2.83,this.plan.seconds*.167))
    const k=min(w/sx,h/sy)
    const center=full.clone().lerp(target,guide)
    const fit=frameTarget(st,this.plan,t,f.p,mat,center,allScale*(k/allScale)**guide,w,h,guide)
    let pp=fit*this.zoom
    if(settings.trial&&this.lock){
      center.copy(this.lock.center);pp=this.lock.scale*this.zoom
    }
    this.center=center.clone();this.fit=pp/this.zoom
    const depth=dim.length()
    const world=st.bounds(identity,f.p).getCenter(new V())
    st.body.position.copy(world).negate()
    st.orbit.updateMatrixWorld(true)
    world.applyQuaternion(st.orbit.quaternion)
    center.sub(world)
    const dx=center.x+((right-left)*.5-this.shift[0])/pp
    const dy=center.y+((top-base)*.5+this.shift[1])/pp
    st.fit=this.fit;st.pp=pp
    const hw=sz/(2*pp),hh=ht/(2*pp)
    const dist=max(36,depth*.58+6)
    st.camera.position.z=dist
    Object.assign(st.camera,{left:dx-hw,right:dx+hw,top:dy+hh,bottom:dy-hh,near:1,far:dist*2+1})
    st.camera.updateProjectionMatrix();st.camera.updateMatrixWorld(true)
    // 投影阴影随工作空间移动，保留松绳阶段的长尾。
    const r=max(6,depth*.57)
    st.sun.position.copy(st.light).multiplyScalar(r+5)
    st.sun.lookAt(0,0,0);st.sun.updateMatrixWorld()
    Object.assign(st.sun,{left:-r,right:r,bottom:-r,top:r,near:1,far:2*r+10})
    st.sun.updateProjectionMatrix()
    st.uniforms.lightVP.value.multiplyMatrices(st.sun.projectionMatrix,st.sun.matrixWorldInverse)
    st.shadowsDirty=true
  }
}
function picture(st,frame){
  const s=st.sim,p=s.p
  p.set(frame.p)
  s.sweep.update()
  for(let i=0;i<s.n;i++){
    const b=3*i
    s.heat[i]=s.len[i]?hypot(p[b+3]-p[b],p[b+4]-p[b+1],p[b+5]-p[b+2])/s.len[i]-1:s.heat[i-1]
  }
  st.render(true)
}
class Graphics{
  constructor(canvas,quality=1){
    this.st=new FiberStudio(canvas,quality)
    this.lens=new Lens(this.st)
  }
  use(plan){
    const s=new FiberDynamics.Simulation(plan.model,{dress:false})
    // 回放与积分使用不同的浮点数组，倒退观察时不改求解器状态。
    this.st.use(plan.id,s)
    s.sweep=new TieSurface.Sweep(s)
    this.lens.use(plan)
    this.grips=new GripSet(s)
    // 雀头结的起始切线会在 1.23 秒左右掠过局部 z 轴。
    // 横杆方向在整个演示中都与起始切线接近垂直，避免绳面标架翻转。
    if(plan.id==='cow')this.st.fibers.lines[0].ref=[1,0,0]
    this.axes=this.st.fibers.lines.map(line=>line.ref.slice())
    this.inTrial=false
  }
  render(frame,mode,settings={}){
    this.lens.view(frame,mode,settings)
    const {lines,data}=this.st.fibers
    if(settings.trial){
      // 任意试拉时没有预设方向，每帧把上一帧的法线投到新的截面。
      for(const line of lines){
        const j=line.offset*16+4
        line.ref=[data[j],data[j+1],data[j+2]]
      }
    }else if(this.inTrial){
      lines.forEach((line,i)=>{line.ref=this.axes[i]})
    }
    this.inTrial=!!settings.trial
    picture(this.st,frame)
  }
  signals(frame,trial){
    if(trial)return trial.solver.grips
    const g=this.grips
    g.count=0
    this.lens.plan.controls(g,frame.step*STEP)
    return g
  }
}
function occluded(st,x,y,z,g,f){
  if(st.obstructed(x,y,z))return true
  const m=st.body.matrixWorld.elements,dirX=m[2],dirY=m[6],dirZ=m[10]
  const {p}=f,s=st.sim
  for(let i=0;i<s.n;i++){
    if(!s.len[i]||abs(i-g.i)<=2)continue
    const j=3*i,r=s.r[i]
    const ax=p[j]-x,ay=p[j+1]-y,az=p[j+2]-z
    const ex=p[j+3]-p[j],ey=p[j+4]-p[j+1],ez=p[j+5]-p[j+2]
    const dz=dirX*ex+dirY*ey+dirZ*ez,az0=dirX*ax+dirY*ay+dirZ*az
    if(az0+max(0,dz)<r)continue
    const k=clamp((az0*dz-ax*ex-ay*ey-az*ez)/max(.0000001,ex*ex+ey*ey+ez*ez-dz*dz))
    const d=az0+k*dz
    if(d>r&&(ax+k*ex)**2+(ay+k*ey)**2+(az+k*ez)**2-d*d<r*r*.936)return true
  }
  return false
}
root.TieCamera={Graphics,shots,occluded}
})(globalThis)
