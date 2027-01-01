/* 同一张曲面分别给出截面方向与发流。模拟只喂中心线，不挪用成品网格。 */
(function(W,T){
'use strict'
const {clamp,mix,ease,range,dist}=W
const {PI,cos,sin,min,max,sqrt,floor,abs}=Math,TAU=2*PI,V=T.Vector3
let seed=42
function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function samples(rows,t){
  const n=rows.length-1,x=clamp(t)*n,i=min(n-1,floor(x)),s=x-i
  const a=rows[max(i-1,0)],b=rows[i],c=rows[i+1],d=rows[min(n,i+2)]
  return b.map((v,j)=>v+.5*s*(c[j]-a[j]+s*(2*a[j]-5*v+4*c[j]-d[j]+s*(3*(v-c[j])+d[j]-a[j]))))
}
function surface(group,mat,I,J,closed=true){
  const geo=new T.BufferGeometry(),stride=I+1,n=stride*(J+1)
  function attr(name,d){
    const v=new T.BufferAttribute(new Float32Array(d*n),d)
    geo.setAttribute(name,v);return v
  }
  const pos=attr('position',3),flow=attr('flow',3),uv=attr('uv',2),index=[]
  for(let j=0;j<=J;j++)for(let i=0;i<=I;i++){
    const a=j*stride+i
    uv.setXY(a,i/I,j/J)
    if(i<I&&j<J)index.push(a,a+1,a+stride,a+1,a+stride+1,a+stride)
  }
  geo.setIndex(index)
  const mesh=new T.Mesh(geo,mat)
  mesh.frustumCulled=false;group.add(mesh)
  function update(fn){
    for(let j=0;j<=J;j++)for(let i=0;i<=I;i++){
      const p=fn(i/I,j/J,j,i)
      pos.setXYZ(j*stride+i,p.x,p.y,p.z)
    }
    pos.needsUpdate=true
    const b=new V(),c=new V()
    for(let j=0;j<=J;j++)for(let i=0;i<=I;i++){
      const a=j*stride+i
      b.fromBufferAttribute(pos,j===J?a:a+stride)
      c.fromBufferAttribute(pos,j===0?a:a-stride)
      b.sub(c).normalize();flow.setXYZ(a,b.x,b.y,b.z)
    }
    flow.needsUpdate=true;geo.computeVertexNormals()
    if(closed){
      const nor=geo.attributes.normal
      for(let j=0;j<=J;j++){
        const a=j*stride
        b.fromBufferAttribute(nor,a).add(c.fromBufferAttribute(nor,a+I)).normalize()
        nor.setXYZ(a,b.x,b.y,b.z);nor.setXYZ(a+I,b.x,b.y,b.z)
      }
    }
  }
  return {mesh,update}
}
// 细丝合到同一个缓冲区，根梢的宽度逐渐消失。
function wisps(group,mat,n,steps,thick=.018){
  const geo=new T.BufferGeometry(),len=n*(steps+1)*2,ids=[]
  const pos=new T.BufferAttribute(new Float32Array(len*3),3),flow=new T.BufferAttribute(new Float32Array(len*3),3)
  const uv=new T.BufferAttribute(new Float32Array(len*2),2)
  geo.setAttribute('position',pos);geo.setAttribute('flow',flow);geo.setAttribute('uv',uv)
  for(let k=0;k<n;k++)for(let i=0;i<=steps;i++){
    const a=2*(k*(steps+1)+i)
    uv.setXY(a,k/n,i/steps);uv.setXY(a+1,(k+.5)/n,i/steps)
    if(i<steps)ids.push(a,a+1,a+2,a+1,a+2,a+3)
  }
  geo.setIndex(ids)
  const m=new T.Mesh(geo,mat);m.frustumCulled=false;group.add(m)
  const axis=new V(.32,0,1),tmp=new V(),t=new V()
  const P=range(steps+1,()=>new V())
  return fn=>{
    for(let k=0;k<n;k++){
      for(let j=0;j<=steps;j++)P[j].copy(fn(k,j/steps))
      for(let j=0;j<=steps;j++){
        const a=(k*(steps+1)+j)*2,p=P[j]
        t.subVectors(P[min(j+1,steps)],P[max(j-1,0)]).normalize()
        tmp.crossVectors(axis,t).normalize().multiplyScalar(thick*(.18+.82*sin(PI*j/steps)))
        pos.setXYZ(a,p.x-tmp.x,p.y-tmp.y,p.z-tmp.z)
        pos.setXYZ(a+1,p.x+tmp.x,p.y+tmp.y,p.z+tmp.z)
        flow.setXYZ(a,t.x,t.y,t.z);flow.setXYZ(a+1,t.x,t.y,t.z)
      }
    }
    pos.needsUpdate=flow.needsUpdate=true;geo.computeVertexNormals()
  }
}
function pipe(group,mat,points,r,ring=false){
  const c=new T.CatmullRomCurve3(points,ring)
  const obj=new T.Mesh(new T.TubeGeometry(c,max(20,points.length*3),r,7,ring),mat)
  group.add(obj);return obj
}
function oval(group,mat,p,r){
  const mesh=new T.Mesh(new T.SphereGeometry(1,40,28),mat)
  mesh.position.set(...p);mesh.scale.set(...r);group.add(mesh)
  return mesh
}
const chestnut=[.427,.265,.202],gold=[.87,.655,.356],china=[.95,.87,.69]
function bust(ctx){
  const {scene,material}=ctx
  const skin=material(2,[.93,.695,.544]),rim=material(2,[.86,.546,.398]),brass=material(4,gold),pearl=material(5,china)
  const linen=material(3,[.168,.317,.304]),edge=material(3,[.244,.432,.389]),stitch=material(4,[.72,.538,.31])
  const neck=[[6.2,5,5.6,-1.1],[1.6,4.43,4.9,-.5],[-2.3,4.25,4.57,.04],[-5.8,4.71,4.73,.13],[-8,5.6,4.97,.16],[-9.5,6,5.2,.16]]
  surface(scene,skin,84,28).update((u,v)=>{
    const [y,w,r,z]=samples(neck,v),a=u*TAU
    return new V(w*sin(a),y,z+r*cos(a))
  })
  oval(scene,skin,[0,7.45,-1.53],[7.67,10.18,8.68])
  for(const s of [-1,1]){
    const ear=oval(scene,skin,[s*7.79,4.13,.31],[.95,2.62,1.22]);ear.rotation.z=-s*.22
    oval(scene,rim,[s*8.37,4.42,.76],[.33,1.6,.71]).rotation.z=-s*.23
    pipe(scene,skin,range(20,i=>{const a=i*TAU/20;return new V(s*(8.21+.51*sin(a)+.32*cos(a)),4.53+1.8*cos(a),.98+.15*sin(a))}),.2,true)
    const ring=pipe(scene,brass,range(30,i=>{const a=i*TAU/30;return new V(s*(7.95+.56*sin(a)),1.64+.97*cos(a),.94+.26*sin(a))}),.082,true)
    ring.rotation.z=s*.006
    oval(scene,brass,[s*7.86,2.51,1.14],[.24,.25,.25])
    oval(scene,pearl,[s*7.95,.46,.96],[.36,.54,.36])
  }
  const shoulders=[[-5.28,4.94,5.21],[-5.71,5.22,5.35],[-7.56,6.52,5.91],[-9.04,10,6.63],[-10.36,15.1,7.54],[-11.96,18.06,8.28],[-14.48,19.7,8.78],[-21,20.63,9.12],[-30,19.9,8.92],[-41,19.51,8.9],[-53,21.13,9.4]]
  function cloth(u,v){
    const [y,w,r]=samples(shoulders,v),a=u*TAU
    const fold=sin(11*a+5*v)+sin(22*a-3*v)*.46+cos(31*a+v*2)*.28
    const bump=fold*ease(v*2)*.44
    return new V((w+bump)*sin(a),y-.52*cos(a)*ease(1-v*3)-.65*sin(a)**2,(r+bump)*cos(a)+.13)
  }
  surface(scene,linen,150,86).update(cloth)
  for(const [v,r,m] of [[0,.19,edge],[.038,.039,stitch],[.166,.12,edge],[.181,.039,stitch]]){
    pipe(scene,m,range(120,i=>cloth(i/120,v).add(new V(0,0,.028))),r,true)
  }
  for(const s of [-1,1]){
    pipe(scene,edge,range(40,i=>cloth(s*.182,.41+i/76)),.07)
    pipe(scene,stitch,range(40,i=>cloth(s*.179,.41+i/76)),.025)
  }
  const silk=material(0,chestnut,914),fine=material(1,[.43,.265,.16],860)
  // 从前额到束口的一圈闭合截面。上层有起伏与不同分缕，不把发流画成横向纹理。
  const hair=[
    [6.72,8.9,7.66,-7.63,-.76],[8.09,8.88,9.28,-4.35,-.2],
    [8.68,8.8,9.84,-.91,.38],[8.74,7.97,9.79,2.11,1.85],
    [8.16,6.61,8.58,4.56,3.06],[7.17,5.17,6.68,6.26,3.14],
    [5.87,3.21,4.32,7.8,2.22],[3.83,1.76,2.1,8.86,1.63],
    [2.1,.76,.57,9.94,1.39],[1.67,.15,.22,10.4,1.25]]
  function crown(u,v,loft=0){
    const [w,y,h,z,d]=samples(hair,v)
    let a=u*TAU
    a+=.056*sin(4*v+2*a)+.028*sin(9*v+3*a)+.11*(1-v)
    const q=cos(a),s=sin(a),k=sin(12*a+2*v)+.42*sin(21*a-2*v)+.23*sin(52*a+2*v)+.12*sin(117*a)
    const b=loft+(.095+.039*sin(6*v))*k
    return new V((w+b)*s+.3*sin(6*v)*q,y+(h+b*cos(1.9*v))*q+.28*s*sin(4*v),z+(d+b*sin(1.9*v))*q)
  }
  surface(scene,silk,244,69).update((u,v)=>crown(u,v))
  const hairs=range(470,i=>[rand(),rand()*.71,.13+rand()*.25,(i%6===0?.49:.135)*rand(),TAU*rand()])
  wisps(scene,fine,hairs.length,18,.012)((i,t)=>{
    const [u,v,d,h,a]=hairs[i]
    return crown(u+sin(t*3+a)*(.0022+.013*h),v+d*t,h*sin(PI*t)+.042*cos(a+8*t))
  })
  for(const sign of [-1,1]){
    const paths=range(10,()=>[.235+rand()*.07,.51+rand()*.15,1.2+rand()*2.84,rand(),rand()])
    wisps(scene,fine,paths.length,33,.023)((i,t)=>{
      const [u,v,d,f,q]=paths[i],p=crown(sign*u,v+.24*t,.07)
      p.x+=sign*(t*(1.3+f*1.25)+.52*sin(q+7*t)*t)
      p.y-=d*t*t;p.z+=t*2*q
      return p
    })
  }
  return {brass,pearl}
}
function decoration(ctx,metals){
  const {scene,material}=ctx,{brass,pearl}=metals
  const wrap=material(3,[.34,.166,.104])
  function cuff(r){
    const g=new T.Group();scene.add(g)
    for(const [z,d,m] of [[0,.258,wrap],[-.258,.118,brass],[.266,.108,brass]]){
      const o=new T.Mesh(new T.TorusGeometry(r,d,14,80),m);o.position.z=z;g.add(o)
    }
    return g
  }
  const root=cuff(1.74),end=cuff(.983)
  root.position.set(0,.39,10.35);root.rotation.x=PI/2;root.scale.y=.79
  const clip=new T.Group();scene.add(clip)
  for(const s of [-1,1]){
    pipe(clip,brass,[[-2.25,.28*s,-2.31],[-.92,.27*s,-1.42],[1.4,.39*s,-.19],[3,.4*s,0],[3.46,.22*s,0],[3.54,0,0]].map(p=>new V(...p)),.104)
  }
  for(let k=0;k<5;k++){
    const a=TAU*k/5
    oval(clip,pearl,[2.83+.51*cos(a),.51*sin(a),.21],[.55,.28,.22]).rotation.z=a
  }
  oval(clip,brass,[2.83,0,.45],[.32,.32,.34])
  return m=>{
    root.visible=!m.add
    end.visible=m.tie>.4
    if(end.visible){
      const center=j=>m.main.reduce((p,l)=>p.add(new V(...l.p[l.tape+j])),new V()).multiplyScalar(1/3)
      end.position.copy(center(0))
      end.quaternion.setFromUnitVectors(new V(0,0,1),center(2).sub(center(-2)).normalize())
      const size=max(...m.main.map(l=>new V(...l.p[l.tape]).distanceTo(end.position)))+.43
      end.scale.set(size,size,1)
    }
    const k=m.free?(m.pin?1:0):ease(m.stage-m.full-2)
    clip.visible=k>0;clip.position.set(1.32+7*(1-k),1.34+3*(1-k),15.13);clip.rotation.z=.52
  }
}
const swatches=[[.58,.26,.158],[.535,.366,.17],[.206,.334,.321]]
function tress(ctx,L){
  const group=new T.Group()
  ctx.scene.add(group)
  const side=L.id>2,id=side?L.key:L.id
  const mat=ctx.material(0,chestnut,side?146:176),fil=ctx.material(1,chestnut,113)
  const steps=(L.n-1)*2
  const mass=surface(group,mat,side?16:28,steps)
  const strands=range(side?45:126,i=>[TAU*rand(),rand(),rand()*.7,.13+rand()*.3,TAU*rand(),i%6===0])
  const fly=wisps(group,fil,strands.length,26,.014)
  const frames=range(steps+1,()=>({p:new V(),x:new V(),z:new V(),t:new V()}))
  const tmp=new V(),ortho=new V()
  const seams=range(steps+1,()=>range(2,()=>({normal:new V(),s:0})))
  function update(m,trace,focus){
    const f=side?L.gather:0
    const pigment=trace?swatches[id]:chestnut.map((a,k)=>a*(1+.05*(id-1))*(side?.96:1))
    for(const M of [mat,fil]){
      M.uniforms.pigment.value.set(...pigment)
      M.uniforms.accent.value=focus===L.id?1:0
    }
    const n=L.n-1
    for(let i=0;i<=steps;i++){
      const F=frames[i],t=i/steps*n
      F.p.set(...samples(L.p,t/(L.n-1)))
      // 手指附近的发片会摊开。显示时在握点两侧取平均，不改变材料点。
      const smooth=(1-ease((abs(t-L.grip)-1)/10))*(side?1-f:1-m.tie)
      if(smooth>0&&t>6&&t<n-6){
        const b=new V()
        for(let j=-6;j<=6;j++)b.add(new V(...samples(L.p,(t+j)/n)))
        F.p.lerp(b.multiplyScalar(1/13),smooth)
      }
      const u=t/(L.n-1),h=max(0,t-L.edge)
      const bound=side?0:m.tie*ease((6-abs(t-L.tape))/5)
      const gathered=side?ease(t/L.j)*f:0
      const tip=side&&f===1?1:1-ease((u-.84)/.179)*.992
      let radius=1.26*(m.add?.71+.29*ease(t/54):1)*mix(.77,1,ease(t/6))*(1-.12*u)
      if(!side){
        if(m.add){
          const e=1-ease(t/9)
          F.p.z-=4.95*e;F.p.y+=2.86*e;F.p.x+=.44*(id-1)*e
          radius*=1+.43*e
        }
        const fan=ease(h/14)
        const d=fan*ease((t-L.grip)/15)
        F.p.x+=d*(.29*sin(t*.106+id*4)+.46*sin(t*.062+id*4))
        F.p.z+=d*.26*sin(t*.071+id*4)
        radius*=1+fan*.08
        F.r=radius*tip*mix(1,.45,bound)
        F.b=.76*tip*mix(1,.59,bound)*mix(.8,1,ease(t/6))
        F.r*=mix(.67,1,ease(m.stage))+.21*(1-ease(m.stage))*ease(t/17)
      }else{
        const fade=1-f*ease((t-L.j+2)/6)
        F.r=mix(1.75,.61,gathered)*tip*fade*mix(.2,1,ease(t/6))
        F.b=mix(.51,.35,gathered)*tip*fade
        const z=1-clamp(t/(L.j*.94))
        F.p.z-=2.5*z**5
        const h=clamp(t/L.j)
        const breadth=1-.18*ease((L.root[1]-9)/5)-.09*ease((8-L.root[1])/4)
        const width=breadth*(7.39+1.02*sin(PI*h))
        const taper=1-ease(h)
        F.p.x=mix(F.p.x,L.side*mix(abs(L.route.at(-1)[0]),width,taper),f*(1-ease((h-.48)/.5)))
        F.p.y+=z*.66*f;F.p.z+=.51*sin(h*PI)*f
        F.r*=1+.09*f*sin(PI*h)
      }
    }
    let last
    for(let i=0;i<=steps;i++){
      const F=frames[i],t=F.t.subVectors(frames[min(i+2,steps)].p,frames[max(i-2,0)].p).normalize()
      // 发片沿头面汇入，辫身截面优先面向后方。连续选取符号，避免在弯折处翻面。
      ortho.set(0,0,1)
      F.x.crossVectors(ortho,t)
      if(side&&f>.01){
        const across=new V(0,-L.side,0).addScaledVector(t,L.side*t.y).normalize()
        F.x.lerp(across,f*(1-ease(i/(2*L.j))))
      }
      if(F.x.lengthSq()<.02)F.x.copy(last||new V(1,0,0))
      F.x.normalize()
      if(last&&F.x.dot(last)<0)F.x.negate()
      if(last&&abs(t.z)>.56)F.x.lerp(last,.58).normalize()
      F.z.crossVectors(t,F.x).normalize()
      F.x.crossVectors(F.z,t)
      last=F.x
    }
    // 每个截面朝相邻主束的一侧近似压扁。只在显示层挤压软发片，中心线的位置不变。
    if(!side){
      for(let k=0;k<=steps;k++){
        const F=frames[k]
        for(let h=0;h<2;h++){
          const seam=seams[k][h],o=m.main[(L.id+h+1)%3]
          seam.s=0
          if(k<13||k>2*L.edge+5||k>2*L.tape-3)continue
          const j=Math.round(o.edge*k/(L.edge*2||1))
          let d=2.72
          for(let b=max(1,j-10);b<=min(o.n-1,j+10);b++){
            const u=tmp.set(...o.p[b]).sub(F.p),l=u.length()
            if(l<d){d=l;seam.normal.copy(u)}
          }
          if(d>=2.72||d<.1)continue
          const normal=seam.normal.normalize()
          normal.addScaledVector(F.t,-normal.dot(F.t)).normalize()
          const width=Math.hypot(normal.dot(F.x)*F.r,normal.dot(F.z)*F.b)
          seam.s=clamp(1-(d*.5+.035)/width,0,.45)*ease((2*L.edge+5-k)/9)
        }
      }
    }
    function point(j,a,loft,tip=0){
      const F=frames[j]
      tmp.copy(F.x).multiplyScalar(cos(a)*(F.r+loft)).addScaledVector(F.z,sin(a)*(F.b+loft))
      if(!side)for(const seam of seams[j])if(seam.s){
        const k=tmp.dot(seam.normal)
        if(k>0)tmp.addScaledVector(seam.normal,-k*seam.s)
      }
      return tmp.add(F.p).addScaledVector(F.t,tip)
    }
    mass.update((u,v,j)=>{
      const a=TAU*u+.052*sin(11*v+id)+.04*sin(v*24+5*u)
      const b=(.039*sin(a*7+v*3)+.024*sin(a*14+v*5)+.026*sin(a*3-v*18))*min(1,frames[j].r)
      return point(j,a,b)
    })
    fly((i,t)=>{
      const [a,r,start,d,ang,loose]=strands[i]
      const tip=i%3===0&&n===L.n-1
      const v=tip?.76+.24*t:min(1,start+d*t)
      const j=Math.round(steps*v)
      const b=sin(t*PI)*(loose?.23:.083)*r+(tip?t*t*.26*r:0)
      if(side&&f===1&&j>L.j*2+3)return frames[j].p
      return point(j,a+.11*sin(4*t+ang)+.043*sin(11*t+id),b,tip?t*t*r*1.25:0)
    })
  }
  return {update,dispose(){group.traverse(o=>o.geometry?.dispose());group.removeFromParent();mat.dispose();fil.dispose()}}
}
function model(ctx){
  const trim=decoration(ctx,bust(ctx))
  let hair=[],last
  return (m,trace,focus)=>{
    if(m!==last){hair.forEach(l=>l.dispose());hair=m.all.map(l=>tress(ctx,l));last=m}
    trim(m);hair.forEach(o=>o.update(m,trace,focus))
  }
}
Object.assign(W,{model})
})(Wan,THREE)
