/* global THREE, FiberShaders, FiberDynamics, FiberPatterns, FiberGround */
(function(root){
'use strict'
const T=THREE, Sh=FiberShaders, V=T.Vector3
const {sin,cos,PI,abs,min,max,hypot}=Math
function rgb(hex) {
  const c=parseInt(hex.slice(1),16)
  return new V((c>>16)/255,((c>>8)&255)/255,(c&255)/255)
}
function geometry(points,tints,properties,indices) {
  const g=new T.BufferGeometry()
  for(const [k,a,n] of [['position',points,3],['tint',tints,3],['spec',properties,4]]) g.setAttribute(k,new T.Float32BufferAttribute(a,n))
  if(indices)g.setIndex(indices)
  return g
}
const styleNo={sheath:0,hair:1,cotton:2,roving:2.5,yarn:3,wool:3.25,silk:4}
// 只向 GPU 发送每一圈的截面标架，网格索引、周向采样以及浮丝在拖拽时复用。
class Fibers {
  constructor(sim,group,uniforms) {
    this.sim=sim
    let rows=0
    const pos=[],tints=[],props=[],index=[],fx=[],fc=[],fp=[]
    this.lines=[]
    for(const [id,l] of sim.model.lines.entries()){
      const style=styleNo[l.style],fine=style>2
      const sides=fine?14:style===0?36:style===1?28:24
      const sub=style===0?4:(sim.n>650?2:3)
      const cnt=(l.stop-l.start-1)*sub+1
      const tint=rgb(l.color).toArray()
      const softRoot=style===1&&!l.fan&&l.tip!=='root'&&!['french','dutch','lace','bubble'].includes(sim.model.id)
      const klass=l.tip==='feeder'?-1:l.tip==='fish'?-2:l.tip==='fall'?-3:l.closed?-4:l.tip==='satin'?-5:softRoot?-6:0
      const base=pos.length/3
      const strand={l,sub,cnt,offset:rows,ref:null,initialArc:[]}
      this.lines.push(strand)
      let total=0
      const rest=sim.rest
      for(let b=l.start;b<l.stop;b++){
        strand.initialArc.push(total)
        total+=sim.len[b]
      }
      strand.total=total
      const add=(i,j,k=0)=>{
        pos.push(rows+i,j/sides,k); tints.push(...tint);props.push(style,l.twist,id,klass)
      }
      for(let i=0;i<cnt;i++)for(let j=0;j<=sides;j++) {
        add(i,j)
        if(i<cnt-1&&j<sides){
          const a=base+i*(sides+1)+j,b=a+sides+1
          index.push(a,a+1,b,a+1,b+1,b)
        }
      }
      if(!l.closed)for(const e of [0,1]){
        const u=e*(cnt-1),mid=pos.length/3
        add(u,0,e?1:-1)
        for(let j=0;j<sides;j++){
          const a=base+u*(sides+1)+j
          if(e)index.push(mid,a,a+1);else index.push(mid,a+1,a)
        }
      }
      // 浮丝的根部随受力后的线芯移动，不增加碰撞线的条数。
      if(style===2.5||style===3.25){
        const loose=style===2.5,n=loose?97:12
        for(let k=0;k<n;k++){
          const f=(k*.7569821+.17*id)%1
          const theta=k*.61803399%1
          for(let i=0;i<cnt-1;i++){
            if(!loose&&sin(i*.69+f*91.)+.57*cos(i*.193+f*21.)<.68)continue
            for(const j of [i,i+1]){
              fx.push(rows+j,theta,loose?7:6)
              fc.push(...tint);fp.push(style,l.twist,id,.01+.98*f)
            }
          }
        }
      }
      const fuzz=style===1?(sim.n>900?22:65):style===2?6:style===0?8:0
      for(let k=0;k<fuzz;k++){
        const f=(k*.6180339887+.284*id)%1+.013
        const theta=k/fuzz
        for(let i=0;i<cnt-1;i++){
          if(style!==1&&sin(i*.097+f*67.)<.39)continue
          for(const j of [i,i+1]){
            fx.push(rows+j,theta+.006*sin(j*.137+f*37.),0)
            fc.push(...tint);fp.push(style,l.twist,id,klass?klass-f*.38:f)
          }
        }
      }
      // 一束中的细发共用受力后的标架，发圈下方各自散开，长度和偏转由固定序列确定。
      if(style===1&&l.tip!=='feeder'&&l.tip!=='root'){
        const tail=max(0,...l.pins)*sub
        const begin=tail?Math.min(cnt-2,tail+1):Math.floor(cnt*.67)
        const hairs=l.tip==='fall'?116:sim.model.lines.length>6?85:187
        for(let j=0;j<hairs;j++){
          const seed=(j*.61803398875+id*.1447)%1
          const theta=(j*.141895497+id*.40981)%1
          for(let k=begin;k<cnt-1;k++)for(let m=k;m<=k+1;m++){
            const u=(m-begin)/(cnt-1-begin)
            fx.push(rows+m,theta,2+u)
            fc.push(...tint);fp.push(style,l.twist,id,.006+.969*seed)
          }
        }
      }
      // 取样边界处的发丝长短错开，根部沿每束的起始切向自然收拢。
      if(softRoot){
        const count=l.tip==='fall'?335:sim.model.lines.length<5?348:149
        for(let j=0;j<count;j++){
          const seed=(j*.754877666+id*.1863)%1
          const theta=(j*.3911131+id*.45)%1
          for(let k=0;k<5;k++)for(let m=k;m<=k+1;m++){
            fx.push(rows,theta,4+m/5)
            fc.push(...tint);fp.push(style,l.twist,id,.009+.98*seed)
          }
        }
      }
      rows+=cnt
    }
    // 发片和束口使用同一块扩展数据。发片存左右边缘的偏移，主束存附近的发圈。
    const extra=sim.hair?Math.ceil(rows/4):0
    uniforms.fanStart={value:rows*4}
    this.data=new Float32Array(Math.ceil((rows+extra)/256)*4096)
    this.texture=new T.DataTexture(this.data,1024,this.data.length/4096,T.RGBAFormat,T.FloatType)
    this.texture.minFilter=this.texture.magFilter=T.NearestFilter
    this.texture.generateMipmaps=false
    uniforms.frames={value:this.texture}
    const mesh=this.mesh=new T.Mesh(geometry(pos,tints,props,index),new T.ShaderMaterial({
      vertexShader:Sh.vertex,fragmentShader:Sh.fragment,side:T.DoubleSide,uniforms
    }))
    mesh.frustumCulled=false;group.add(mesh)
    if(fx.length){
      this.fluff=new T.LineSegments(geometry(fx,fc,fp), new T.ShaderMaterial({
        vertexShader:Sh.vertex,fragmentShader:Sh.fuzz,uniforms,transparent:true,depthWrite:false
      }))
      this.fluff.frustumCulled=false
      group.add(this.fluff)
    }
    this.rows=rows
    this.bands=sim.model.ties.map(tie=>{
      const slots=[],indices=[]
      for(const [id,k] of tie.members){
        const l=this.lines[id]
        indices.push(l.l.start+k)
        const gap=Math.ceil(.95*l.sub/(l.total/(l.l.stop-l.l.start-1)))
        for(let j=max(0,k*l.sub-gap);j<=min(l.cnt-1,k*l.sub+gap);j++){
          slots.push(rows*16+(l.offset+j)*4)
        }
      }
      return {tie,slots,indices,center:new V(),pieces:[]}
    })
    this.update()
  }
  update(){
    const {p,r,heat,sweep}=this.sim,data=this.data
    for(const strand of this.lines){
      const {l,sub,cnt,offset,initialArc,total}=strand
      let ex=0,ey=0,ez=0
      for(let i=0;i<cnt;i++){
        const j=min(l.stop-l.start-2,Math.floor(i/sub)),i1=j+l.start
        const b=3*i1,c=b+3
        const a=l.closed&&i1===l.start?3*(l.stop-2):max(l.start*3,b-3)
        const d=l.closed&&i1===l.stop-2?3*(l.start+1):min(3*(l.stop-1),b+6)
        const u=i/sub-j,u2=u*u,u3=u2*u
        const t=3*u2-2*u3, h=.5*(u-2*u2+u3),k=.5*(u3-u2)
        const f=(i+offset)*16
        const station=l.start*sub+i
        if(sweep){
          for(let m=0;m<3;m++){
            data[f+m]=sweep.pos[station*3+m]
            data[f+12+m]=sweep.tangent[station*3+m]
          }
        }else for(let m=0;m<3;m++){
          const p0=p[a+m],p1=p[b+m],p2=p[c+m],p3=p[d+m]
          data[f+m]=p1+t*(p2-p1)+h*(p2-p0)+k*(p3-p1)
          data[f+12+m]=6*(u-u2)*(p2-p1)+.5*(1-4*u+3*u2)*(p2-p0)+.5*(3*u2-2*u)*(p3-p1)
        }
        const v=1/(hypot(data[f+12],data[f+13],data[f+14])+1e-12)
        const tx=data[f+12]*=v,ty=data[f+13]*=v,tz=data[f+14]*=v
        if(i===0){
          if(!strand.ref)strand.ref=abs(tz)<.82?[0,0,1]:[0,1,0]
          ;[ex,ey,ez]=strand.ref
        }
        // 将上一圈的法向绕相邻两切线的最短转角传到这一圈。
        const dot=tx*ex+ty*ey+tz*ez
        if(i===0){ex-=dot*tx;ey-=dot*ty;ez-=dot*tz}
        else{
          const ax=data[f-4],ay=data[f-3],az=data[f-2]
          const u=dot/max(.000001,1+ax*tx+ay*ty+az*tz)
          ex-=u*(tx+ax);ey-=u*(ty+ay);ez-=u*(tz+az)
        }
        const m=1/(hypot(ex,ey,ez)+1e-14);ex*=m;ey*=m;ez*=m
        data[f+3]=sweep?sweep.r[station]:r[i1]*(1-u)+r[i1+1]*u
        data[f+4]=ex;data[f+5]=ey;data[f+6]=ez
        data[f+7]=heat[i1]*(1-u)+heat[i1+1]*u
        data[f+8]=ty*ez-tz*ey;data[f+9]=tz*ex-tx*ez;data[f+10]=tx*ey-ty*ex
        const s=initialArc[j]+u*(initialArc[j+1]-initialArc[j])
        data[f+11]=s/l.r;data[f+15]=s/total
      }
      if(l.closed){
        // 沿闭环分摊平行移动累积的转角，让最后一圈与起点共用切线、法线和纹理相位。
        const start=16*offset, end=start+16*(cnt-1)
        const dot=k=>data[start+4]*data[end+k]+data[start+5]*data[end+k+1]+data[start+6]*data[end+k+2]
        const twist=Math.atan2(dot(8),dot(4)),spans=Math.round(.983*total/l.r)/.983
        for(let i=start;i<=end;i+=16){
          const t=data[i+15],u=twist*t,c=cos(u),s=sin(u)
          for(let k=i+4;k<i+7;k++){
            const a=data[k],b=data[k+4]
            data[k]=c*a+s*b;data[k+4]=c*b-s*a
          }
          data[i+11]=spans*t
        }
      }
    }
    if(this.sim.hair)this.shapeFans()
    for(const {tie,center,indices,slots} of this.bands){
      center.set(0,0,0)
      for(const i of indices){
        center.x+=p[3*i]
        center.y+=p[3*i+1]-this.sim.rest[3*i+1]
        center.z+=p[3*i+2]
      }
      center.multiplyScalar(1/indices.length)
      center.y+=tie.y
      for(const f of slots){center.toArray(data,f);data[f+3]=tie.r}
    }
    this.texture.needsUpdate=true
  }
  // 每片侧发按弧长在相邻两片之间取横向导数。先完成整组的平滑，再提取标架，
  // 避免后一片读到前一片已加工过的位置。平滑只影响片状外皮。
  shapeFans(){
    const d=this.data,c=new V(),s=new V(),t=new V(),n=new V(),p=new V(),w=new V(),q=new V()
    const point=(a,u,to)=>{
      const k=min(1,max(0,u))*(a.cnt-1),i=Math.floor(k)
      return to.fromArray(d,(a.offset+i)*16).lerp(w.fromArray(d,(a.offset+min(i+1,a.cnt-1))*16),k-i)
    }
    const ease=x=>{x=min(1,max(0,x));return x*x*(3-2*x)}
    for(const a of this.lines){
      const fan=a.l.fan
      if(!fan)continue
      const g=a.samples||(a.samples=new Float32Array(a.cnt*3))
      const goal=this.lines[fan.target]
      const b=goal.offset+goal.sub*fan.at
      p.fromArray(d,b*16)
      for(let j=0;j<a.cnt;j++){
        const u=j/(a.cnt-1)
        point(a,u,c)
        const h= Math.min(.091,.64/a.total)*(.7+.42*ease((u-.44)/.3))
        c.multiplyScalar(.28)
        for(const dir of [-1,1]){
          c.addScaledVector(point(a,u+dir*h*.5,q),.238)
          c.addScaledVector(point(a,u+dir*h,q),.097)
          c.addScaledVector(point(a,u+dir*h*1.52,q),.025)
        }
        const k=ease((u-.81)/.19)
        c.lerp(p,k*.86)
        c.toArray(g,3*j)
      }
    }
    for(const a of this.lines)if(a.l.fan){
      for(let j=0;j<a.cnt;j++)c.fromArray(a.samples,j*3).toArray(d,(j+a.offset)*16)
    }
    for(const a of this.lines){
      const fan=a.l.fan
      if(!fan)continue
      const before=this.lines[fan.before],after=this.lines[fan.after]
      for(let j=0;j<a.cnt;j++){
        const f=(a.offset+j)*16,u=j/(a.cnt-1)
        c.fromArray(d,f)
        point(a,u+.045,t).sub(point(a,u-.045,p)).normalize()
        t.toArray(d,f+12)
        if(before)point(before,u,p)
        else p.copy(c)
        if(after)point(after,u,s)
        else s.copy(c)
        // 上下边缘分别贴近相邻片。外侧没有下一片时，沿原弧面作短外推。
        if(!before)p.copy(c).lerp(s,-.69)
        if(!after)s.copy(c).lerp(p,-.68)
        const width=(1-.75*ease((u-.914)/.086))*(.67+.33*ease(u/.12))
        const factor=(.29-.044*ease((u-.4)/.25)+.05*ease((u-.73)/.205))*width/max(.036,d[f+3])
        q.copy(s).add(p).addScaledVector(c,-2).multiplyScalar(factor)
        q.toArray(d,this.rows*16+(a.offset+j)*4)
        s.sub(p)
        n.crossVectors(t,s).normalize().multiplyScalar(fan.side)
        n.toArray(d,f+4)
        s.multiplyScalar(-factor*fan.side).toArray(d,f+8)
      }
    }
  }
  onPath(id,ratio){
    // 每个截面的 w 分量储存静止时的弧长比例，同一标记随材料移动。
    const s=this.lines[id],d=this.data
    let lo=s.offset,hi=s.offset+s.cnt-1
    while(hi-lo>1){
      const mid=(hi+lo)>>1
      if(d[mid*16+15]<=ratio)lo=mid
      else hi=mid
    }
    const a=lo*16,b=hi*16,u=(ratio-d[a+15])/(d[b+15]-d[a+15])
    return new V().fromArray(d,a).lerp(new V().fromArray(d,b),min(1,max(0,u)))
  }
}
function renderTarget(depth=false) {
  const rt=new T.WebGLRenderTarget(4,4,{depthBuffer:depth,stencilBuffer:false})
  if(depth){
    rt.depthTexture=new T.DepthTexture(4,4,T.UnsignedIntType)
    rt.depthTexture.minFilter=rt.depthTexture.magFilter=T.NearestFilter
  }
  return rt
}
class Studio {
  constructor(canvas,quality=1) {
    this.canvas=canvas
    this.renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true})
    this.renderer.setClearColor(0,0);this.renderer.autoClear=true
    this.renderer.info.autoReset=false
    this.scene=new T.Scene()
    this.camera=new T.OrthographicCamera(-1,1,1,-1,1,81)
    this.camera.position.z=36
    this.orbit=new T.Group();this.scene.add(this.orbit)
    this.body=new T.Group();this.orbit.add(this.body)
    this.sun=new T.OrthographicCamera(-9,9,9,-9,1,61)
    this.target=renderTarget(true);this.shadow=renderTarget(true)
    this.first=renderTarget();this.second=renderTarget()
    this.light=new V(-.47,.59,.88).normalize()
    this.sun.position.copy(this.light).multiplyScalar(28)
    this.sun.lookAt(0,0,0)
    this.sun.updateMatrixWorld()
    this.uniforms={
      pass:{value:0},sceneUnit:{value:1},trace:{value:1},strand:{value:-1},diagram:{value:0},heat:{value:0},time:{value:0},
      together:{value:false},advances:{value:new Float32Array(24*4)},
      trimAfter:{value:0},lead:{value:new V()},magnitude:{value:.001},lineCount:{value:1},shadowStep:{value:1/1024},lightDir:{value:this.light},lightVP:{value:new T.Matrix4()},
      shadowMapLocal:{value:null}
    }
    this.blur=new T.ShaderMaterial({vertexShader:Sh.quad,fragmentShader:Sh.blur,depthTest:false,depthWrite:false,
      uniforms:{source:{value:null},delta:{value:new T.Vector2()},horizontal:{value:true}}})
    this.post=new T.ShaderMaterial({vertexShader:Sh.quad,fragmentShader:Sh.composite,depthTest:false,depthWrite:false,
      uniforms:{beauty:{value:this.target.texture},depthTex:{value:this.target.depthTexture},blurTex:{value:this.second.texture},
        aoPass:{value:1},swatch:{value:false},texel:{value:new T.Vector2()},scale:{value:1},unitPX:{value:10},paper:{value:rgb('#f6f3ec')},isolated:{value:false}}})
    this.quad=new T.Mesh(new T.PlaneGeometry(2,2),this.post)
    this.quad.frustumCulled=false
    this.screen=new T.Scene();this.screen.add(this.quad)
    this.quality=quality
    this.yaw=0;this.pitch=0;this.zoom=1;this.pan=[0,0];this.fit=1
    this.w=100;this.h=100
    this.shadowsDirty=true
  }
  clear(){
    for(const node of this.body.children) { node.geometry.dispose();node.material.dispose() }
    this.body.clear();this.fibers?.texture.dispose()
  }
  helper(g,style,color,params={}){
    const uniforms={...this.uniforms,tint:{value:rgb(color)},style:{value:style},...params}
    const material=new T.ShaderMaterial({uniforms,vertexShader:Sh.basicVertex,fragmentShader:style===9?Sh.linen:Sh.fragment,side:T.DoubleSide})
    const mesh=new T.Mesh(g,material);this.body.add(mesh)
    return mesh
  }
  use(id,prepared=null) {
    this.clear()
    const form=this.form=prepared?.model||FiberPatterns.create(id)
    this.sim=prepared||new FiberDynamics.Simulation(form)
    this.unit=this.sim.unit
    this.uniforms.sceneUnit.value=this.unit
    this.uniforms.lineCount.value=form.lines.length
    this.uniforms.strand.value=-1;this.uniforms.trace.value=1;this.uniforms.trimAfter.value=0
    this.schedule=null;this.uniforms.together.value=false
    this.fibers=new Fibers(this.sim,this.body,this.uniforms)
    for(const pole of form.poles){
      const {r,y,z,span,material}=pole
      const m=this.helper(new T.CylinderGeometry(r,r,span,72),material==='wood'?5:6,material==='wood'?'#c89764':'#3a6373')
      m.rotation.z=PI*.5;m.position.set(0,y,z)
    }
    this.bands=this.fibers.bands
    for(const {tie,pieces} of this.bands){
      const {r,width,color}=tie
      const m=this.helper(new T.CylinderGeometry(r,r,width,48,1,true),7,color)
      pieces.push([m,0])
      for(const side of [-1,1]){
        const lip=this.helper(new T.TorusGeometry(r*.985,width*.189,10,44),7,color)
        lip.rotation.x=PI*.5
        pieces.push([lip,width*.418*side])
      }
    }
    this.ground=form.cloth?this.helper(FiberGround.linenGeometry(form.cloth,form.lines[0].r),9,'#efdfc6'):null
    this.body.position.set(0,0,0)
    const box=this.bounds(new T.Matrix4())
    const center=box.getCenter(new V())
    this.body.position.copy(center).negate()
    const span=box.getSize(new V()).length()*.61
    Object.assign(this.sun,{left:-span,right:span,top:span,bottom:-span})
    this.sun.updateProjectionMatrix()
    this.uniforms.lightVP.value.multiplyMatrices(this.sun.projectionMatrix,this.sun.matrixWorldInverse)
    this.resetCamera()
    this.dirty=true
  }
  bounds(matrix,p=this.sim.rest){
    const box=new T.Box3()
    const v=new V()
    function accept(x,y,z,r){
      v.set(x,y,z).applyMatrix4(matrix)
      v.addScalar(-r);box.expandByPoint(v);v.addScalar(r*2);box.expandByPoint(v)
    }
    for(let i=0;i<this.sim.n;i++) accept(p[3*i],p[3*i+1],p[3*i+2],this.sim.r[i]*1.07)
    for(const o of this.form.poles)for(const side of [-1,1]){
      for(let i=0;i<12;i++)accept(side*o.span/2,o.y+o.r*cos(i*PI/6),o.z+o.r*sin(i*PI/6),.01)
    }
    if(this.form.cloth){
      const {w,h}=this.form.cloth
      for(const a of [-1,1])for(const b of [-1,1])accept(w*a/2,h*b/2,0,.04)
    }
    return box
  }
  resize(w,h,dpr){
    this.w=w;this.h=h
    const q=this.quality,scale=min(dpr||window.devicePixelRatio||1,2.1)
    const width=Math.round(w*scale),height=Math.round(h*scale)
    this.renderer.setSize(width,height,false)
    const ss=max(1,min(1.65,1.5/scale))*q
    this.width=max(8,Math.round(width*ss));this.height=max(8,Math.round(height*ss))
    this.target.setSize(this.width,this.height)
    this.first.setSize(max(4,this.width>>1),max(4,this.height>>1))
    this.second.setSize(max(4,this.width>>1),max(4,this.height>>1))
    const shadowSize=q<.8?768:max(this.width,this.height)>1000?1536:1024
    this.shadow.setSize(shadowSize,shadowSize)
    this.uniforms.shadowStep.value=1/shadowSize
    this.post.uniforms.texel.value.set(1/this.width,1/this.height)
    if(this.sim)this.setView()
    this.shadowsDirty=true;this.dirty=true
  }
  resetCamera(){
    this.yaw=this.form.yaw;this.pitch=this.form.pitch;this.zoom=1;this.pan=[0,0]
    this.setView()
  }
  setView(updating=false){
    this.orbit.rotation.set(this.pitch,this.yaw,0,'XYZ')
    this.orbit.updateMatrixWorld(true)
    const box=this.bounds(this.body.matrixWorld)
    // 取消回形辅助后，随重力下垂的线股可能比结体长很多。初始倍率下同时容纳锚点和线尾。
    if(this.sim.material.memory<.75)box.union(this.bounds(this.body.matrixWorld,this.sim.p))
    const dim=box.getSize(new V())
    const c=box.getCenter(new V())
    const ratio=this.fill||.84
    const [mx,my]=this.reserve||[0,0]
    this.fit=this.reserve ? min((this.w-mx)/dim.x,(this.h-my)/dim.y) : ratio*min(this.w/dim.x,this.h/dim.y)
    const pp=this.fit*this.zoom
    this.pp=pp
    const hw=this.w/(2*pp),hh=this.h/(2*pp)
    const dx=c.x-(this.pan[0]-.18*mx)/pp,dy=c.y+(this.pan[1]-.185*my)/pp
    Object.assign(this.camera,{left:-hw+dx,right:hw+dx,top:hh+dy,bottom:-hh+dy})
    this.camera.updateProjectionMatrix();this.camera.updateMatrixWorld(true)
    this.sim.down=new V(0,-1,0).applyQuaternion(this.orbit.quaternion.clone().invert()).toArray()
    if(this.sim.gravity&&!updating)this.sim.wake()
    this.shadowsDirty=true
    this.dirty=true
  }
  // 正交相机朝向在模型局部坐标中的分量。拾取时跳过底布和横杆遮住的线段。
  obstructed(x,y,z){
    const a=this.body.matrixWorld.elements,dx=a[2],dy=a[6],dz=a[10]
    const cloth=this.form.cloth
    if(this.ground?.visible&&z*dz<-.006){
      const t=-z/dz
      if(Math.abs(x+t*dx)<cloth.w/2&&Math.abs(y+t*dy)<cloth.h/2)return true
    }
    for(const pole of this.form.poles){
      const py=y-pole.y,pz=z-pole.z,h=pole.span*.5
      let near=0,far=Infinity
      if(Math.abs(dx)<1e-7){if(Math.abs(x)>h)continue}
      else{
        const t=(-h-x)/dx,u=(h-x)/dx
        near=max(0,min(t,u));far=max(t,u)
        if(far<near)continue
      }
      const t=min(far,max(near,-(py*dy+pz*dz)/(dy*dy+dz*dz+1e-14)))
      if((py+t*dy)**2+(pz+t*dz)**2<pole.r*pole.r)return true
    }
    return false
  }
  // 屏幕空间拾取考虑线径和遮挡。返回截面中心，方便保留触点深度。
  pick(x,y,margin=8) {
    const m=new T.Matrix4().multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse).multiply(this.body.matrixWorld)
    const p=this.sim.p,r=this.sim.r
    const v=new V()
    let best=null,score=Infinity
    const fibers=this.fibers,frames=fibers.data,screen=m.elements
    const u=this.uniforms,trim=u.trimAfter.value
    const hair=this.sim.hair,temp=new V()
    for(let i=0;i<this.sim.n;i++){
      if(trim){
        const m=this.sim.owner[i],part=fibers.lines[m]
        const limit=u.together.value?u.advances.value[4*m+3]:m===u.strand.value?u.trace.value:1
        if(limit<=0||part.initialArc[i-part.l.start]>limit*part.total+.000001)continue
      }
      v.fromArray(p,i*3).applyMatrix4(m)
      const dx=(v.x+1)*this.w*.5-x,dy=(1-v.y)*this.h*.5-y
      const d=hypot(dx,dy)
      let gap=d-r[i]*this.pp,near=d,z=v.z
      if(hair){
        // 宽发片的线芯只占很小一部分。用与着色器相同的横截面，沿两侧分别取样。
        const strand=fibers.lines[this.sim.owner[i]],l=strand.l
        const row=strand.offset+(i-l.start)*strand.sub,a=row*16
        if(l.fan){
          const k=fibers.rows*16+4*row,unit=frames[a+3]
          const t=min(1,max(0,(frames[a+15]-.05)/.48))
          const size=unit*1.045*(.81+.32*t*t*(3-2*t))
          let side=Infinity
          gap=Infinity
          for(let j=-5;j<=5;j++){
            const e=j/5
            temp.set(frames[a]+size*e*(frames[a+8]+e*frames[k]),
              frames[a+1]+size*e*(frames[a+9]+e*frames[k+1]),
              frames[a+2]+size*e*(frames[a+10]+e*frames[k+2])).applyMatrix4(m)
            const dist=hypot((temp.x+1)*this.w*.5-x,(1-temp.y)*this.h*.5-y)
            const radius=max(.095,size*Math.sqrt(1-e*e))*this.pp
            const score=max(0,dist-radius)+dist*.12+temp.z*this.pp*24
            if(score<side){side=score;gap=dist-radius;near=dist;z=temp.z}
          }
        }else{
          const tx=frames[a+12],ty=frames[a+13]
          const lateral=max(.0001,hypot(tx,ty))
          const sx=(-ty*screen[0]+tx*screen[4])*this.w*.5/this.pp
          const sy=(ty*screen[1]-tx*screen[5])*this.h*.5/this.pp
          const along=(sx*dx+sy*dy)/(lateral*d+.0001)
          const w=l.tip==='fall'?.91-.48*sin(frames[a+15]*PI):l.tip==='fish'?.435:.145
          gap=d-r[i]*1.045*this.pp*Math.sqrt(1+w*(2+w)*along*along)
        }
      }
      if(gap>margin||this.obstructed(p[i*3],p[i*3+1],p[i*3+2]))continue
      const cost=max(0,gap)+near*.12+z*this.pp*24
      if(cost<score){score=cost;best={i,depth:v.z,origin:[p[3*i],p[3*i+1],p[3*i+2]],x:x+dx,y:y+dy}}
    }
    return best
  }
  unproject(x,y,depth) {
    const v=new V(x*2/this.w-1,1-y*2/this.h,depth).unproject(this.camera)
    return this.body.worldToLocal(v).toArray()
  }
  project(v){
    v.applyMatrix4(this.body.matrixWorld).project(this.camera)
    return [(v.x+1)*.5*this.w,(1-v.y)*.5*this.h]
  }
  render(update=false){
    const gl=this.renderer,u=this.uniforms
    if(update) {
      this.fibers.update();this.shadowsDirty=true
      if(this.sim.material.memory<.75&&!this.sim.grab&&this.zoom===1&&this.pan[0]===0&&this.pan[1]===0)this.setView(true)
    }
    if(this.schedule){
      const a=u.advances.value
      for(let m=0;m<this.fibers.lines.length;m++){
        const t=this.schedule.progress(m,u.trace.value)
        this.fibers.onPath(m,t).toArray(a,4*m)
        a[4*m+3]=t
      }
      if(u.trimAfter.value)this.shadowsDirty=true
    }else if(u.trimAfter.value&&u.strand.value>=0){
      u.lead.value.copy(this.fibers.onPath(u.strand.value,u.trace.value))
      this.shadowsDirty=true
    }
    if(u.heat.value){
      this.peak=0
      for(const v of this.sim.heat)this.peak=max(this.peak,Math.abs(v))
      const ranges=[.001,.002,.005,.01,.02,.05,.1,.2,.5,1,2,5]
      u.magnitude.value=ranges.find(v=>v>=this.peak)||this.peak
    }
    for(const [k,{center,pieces}] of this.bands.entries()){
      const show=!this.schedule||!u.trimAfter.value||u.trace.value+.00001>=this.schedule.bands[k]
      for(const [obj,dy] of pieces){
        if(obj.visible!==show)this.shadowsDirty=true
        obj.visible=show;obj.position.copy(center);obj.position.y+=dy
      }
    }
    gl.info.reset()
    if(this.shadowsDirty){
      u.pass.value=1;u.shadowMapLocal.value=null
      gl.setRenderTarget(this.shadow);gl.render(this.scene,this.sun)
      this.shadowsDirty=false
    }
    u.pass.value=0;u.shadowMapLocal.value=this.shadow.depthTexture
    gl.setRenderTarget(this.target);gl.render(this.scene,this.camera)
    const unitPX=this.unit*this.pp*this.width/this.w
    this.quad.material=this.blur
    const b=this.blur.uniforms
    const bl=min(26,max(4,this.form.kind==='stitch'?1.62*unitPX:unitPX*.82))
    b.source.value=this.target.texture;b.delta.value.set(bl/(3*this.width),0);b.horizontal.value=true
    gl.setRenderTarget(this.first);gl.render(this.screen,this.camera)
    b.source.value=this.first.texture;b.delta.value.set(0,bl/(3*this.height));b.horizontal.value=false
    gl.setRenderTarget(this.second);gl.render(this.screen,this.camera)
    this.quad.material=this.post
    this.post.uniforms.scale.value=(this.camera.far-this.camera.near)*this.pp*this.width/this.w
    this.post.uniforms.unitPX.value=unitPX
    this.post.uniforms.swatch.value=!!this.ground?.visible
    gl.setRenderTarget(null);gl.render(this.screen,this.camera)
    this.dirty=false
  }
}
root.FiberStudio=Studio
})(globalThis)
