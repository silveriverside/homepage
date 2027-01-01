/* global THREE,FiberStudio,FiberBook,FiberDraw */
(function(){
'use strict'
const {Draw,ids,friction,duration,csv}=FiberDraw
const {min,max,abs,hypot,round}=Math
const params=new URLSearchParams(location.search)
const $=id=>document.getElementById(id)
const embed=params.get('embed')==='1'
const reduced=params.get('still')==='1'||matchMedia('(prefers-reduced-motion:reduce)').matches
const paused=params.get('paused')==='1'
const state=()=>new URLSearchParams(location.hash.slice(1))
const get=k=>state().get(k)??params.get(k)
const choose=(key,fallback)=>{
  const id=FiberBook.find(get(key))?.id
  return ids.includes(id)?id:fallback
}
const mu=key=>get(key)!==null&&friction.includes(+get(key))?+get(key):.3
const limit=(x,l,h)=>min(h,max(l,x))
const fmt=x=>(x*100).toFixed(2)+'%'
const letters=['A','B']
let frame=0,playing=false,yaw=0,pitch=0,zoom=1,last=0,request=0,linked=get('match')==='1'
const panels=[]
const V=THREE.Vector3
class Panel{
  constructor(i){
    const el=this.el=$('pane').content.firstElementChild.cloneNode(true)
    $('pair').appendChild(el)
    this.index=i;this.letter=letters[i]
    const q=selector=>el.querySelector(selector)
    this.canvas=q('canvas')
    this.label=q('.kind')
    this.link=q('.model')
    this.dots=el.querySelectorAll('.endpoint')
    this.ratio=q('.distance output');this.strain=q('.strain output')
    q('.letter').textContent=this.letter
    this.label.setAttribute('aria-label',this.letter+' 选择绳结')
    for(const id of ids)this.label.add(new Option(FiberBook.find(id).name,id))
    this.label.onchange=()=>{
      const id=this.label.value,prior=this.id
      this.use(id,this.mu)
      const other=panels[1-i]
      if(linked)other.use(id,other.mu)
      else if(other.id===id)other.use(prior,other.mu)
      changed()
    }
    this.choices=friction.map(f=>{
      const opt=document.createElement('button')
      opt.textContent=f?f.toFixed(2):'0'
      opt.setAttribute('aria-label',this.letter+' 摩擦 '+opt.textContent)
      opt.onclick=()=>{
        if(linked)this.use(this.id,f)
        else for(const side of panels)side.use(side.id,f)
        changed()
      }
      q('.surface .choice').appendChild(opt)
      return opt
    })
    this.studio=new FiberStudio(this.canvas,.93)
    this.traces=document.querySelectorAll('.series.'+(i?'b':'a'))
    this.point=document.querySelector('.dot.'+(i?'b':'a'))
    bind(this.canvas)
  }
  use(id,f){
    if(id===this.id&&f===this.mu)return
    const same=id===this.id
    const d=this.data=new Draw(id,f)
    d.at(duration)
    this.id=id;this.mu=f
    if(!same)this.studio.use(id)
    this.label.value=id
    const it=FiberBook.find(id)
    this.label.style.width='calc('+it.name.length*1.1+'em + 24px)'
    this.link.href='index.html#'+id;this.link.title='回到 '+it.name
    this.link.setAttribute('aria-label',this.link.title)
    this.canvas.setAttribute('aria-label',this.letter+' '+it.name+'，摩擦 '+f+'。拖动以同步转动两件样本。')
    this.choices.forEach((el,k)=>el.setAttribute('aria-pressed',friction[k]===f))
    let path=''
    for(let k=0;k<=duration;k+=2)path+=(k?'L':'M')+k+' '+(100-d.frames[k].ratio*100).toFixed(4)
    for(const node of this.traces)node.setAttribute('d',path)
    this.step=-1
  }
  resize(){
    const el=this.canvas.parentElement
    this.studio.resize(max(1,el.clientWidth),max(1,el.clientHeight),min(devicePixelRatio,2))
  }
  // 两画面各按初长归一化，共用同一个倍率。每一侧以当前包围盒中心取景。
  prepare(k){
    const a=this.studio,data=this.data,f=data.frames[k]
    if(this.step!==k){
      this.step=k
      a.sim.p.set(f.p);a.fibers.update()
      const center=a.bounds(new THREE.Matrix4(),f.p).getCenter(new V())
      a.body.position.copy(center).negate()
      this.ratio.value=fmt(f.ratio);this.strain.value=fmt(f.peak)
      this.point.style.left=k*100/duration+'%';this.point.style.top=(1-f.ratio)*100+'%'
    }
    a.orbit.rotation.set(pitch,yaw,0,'XYZ');a.orbit.updateMatrixWorld(true)
    const box=a.bounds(a.body.matrixWorld,f.p),dim=box.getSize(new V())
    this.mid=box.getCenter(new V())
    const span=max(dim.length()*.62,.21*data.length)
    Object.assign(a.sun,{left:-span,right:span,top:span,bottom:-span})
    a.sun.updateProjectionMatrix()
    a.uniforms.lightVP.value.multiplyMatrices(a.sun.projectionMatrix,a.sun.matrixWorldInverse)
    return min(a.w/dim.x,a.h/dim.y)*data.length
  }
  draw(scale){
    const a=this.studio,mid=this.mid
    a.pp=scale/this.data.length
    const x=a.w/(2*a.pp),y=a.h/(2*a.pp)
    Object.assign(a.camera,{left:mid.x-x,right:mid.x+x,bottom:mid.y-y,top:mid.y+y})
    a.camera.updateProjectionMatrix();a.camera.updateMatrixWorld(true)
    a.shadowsDirty=true
    a.render()
    if(!embed){
      for(const [k,el] of this.dots.entries()){
        const [u,v]=a.project(new V().fromArray(a.sim.p,k?this.data.tail:0))
        el.style.left=u+'px';el.style.top=v+'px'
      }
    }
  }
}
function render(){
  const k=limit(round(frame),0,duration)
  const fit=min(...panels.map(p=>p.prepare(k)))
  for(const p of panels)p.draw(fit*.865*zoom)
  $('timeline').value=k
  $('timeline').setAttribute('aria-valuetext',(k/120).toFixed(2)+' 秒')
  $('elapsed').value=(k/120).toFixed(2)
  $('limit').setAttribute('width',k)
  $('cursor').setAttribute('d','M'+k+' -4V104')
}
function play(on){
  playing=on;last=0
  if(on&&frame>=duration)frame=0
  const title=on?'暂停牵引':frame>=duration?'再拉一次':frame>0?'继续牵引':'开始牵引'
  $('run').querySelector('span').textContent=title
  $('run').setAttribute('aria-label',title)
  $('run').querySelector('use').setAttribute('href',on?'#pause':'#play')
  if(on)invalidate()
}
function tick(now){
  request=0
  if(playing){
    if(last)frame=min(duration,frame+limit(now-last,0,100)*.12*Number($('speed').value))
    last=now
    if(frame>=duration)play(false)
  }
  render()
  if(playing)invalidate()
}
function invalidate(){if(!request)request=requestAnimationFrame(tick)}
function seek(t){frame=limit(round(t),0,duration);play(false);invalidate()}
function home(){pitch=yaw=0;zoom=1;invalidate()}
function resize(){panels.forEach(p=>p.resize());invalidate()}
function changed(save=true){
  if(save)play(false)
  $('forces').setAttribute('aria-pressed',linked)
  $('kinds').setAttribute('aria-pressed',!linked)
  const [a,b]=panels
  document.querySelector('a.brand').href='start.html#'+(FiberBook.find(params.get('from'))?.id||a.id)
  $('back').href='index.html#'+(FiberBook.find(params.get('from'))?.id||a.id)
  if(save){
    const hash=new URLSearchParams({a:a.id,b:b.id,ma:a.mu,mb:b.mu,match:linked?1:0})
    history.replaceState(null,'','#'+hash)
  }
  invalidate()
}
function preset(lock){
  linked=lock
  const [a,b]=panels
  if(lock){
    a.use(a.id,0);b.use(a.id,.75)
  }else{
    a.use(a.id,.3);b.use(a.id==='slip'?'overhand':'slip',.3)
  }
  changed()
}
function bind(canvas){
  const hands=new Map()
  const distance=()=>{
    const [[x,y],[a,b]]=hands.values()
    return max(1,hypot(a-x,b-y))
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0)return
    canvas.setPointerCapture(e.pointerId)
    hands.set(e.pointerId,[e.clientX,e.clientY])
  })
  canvas.addEventListener('pointermove',e=>{
    const key=e.pointerId
    if(!hands.has(key))return
    const [x,y]=hands.get(key)
    if(hands.size===1){
      yaw+=(e.clientX-x)*.009
      pitch=limit(pitch+(e.clientY-y)*.009,-1.55,1.55)
      hands.set(key,[e.clientX,e.clientY])
    }else{
      const d=distance()
      hands.set(key,[e.clientX,e.clientY])
      zoom=limit(zoom*distance()/d,.58,4.5)
    }
    invalidate()
  })
  for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>hands.delete(e.pointerId))
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    zoom=limit(zoom*Math.exp(-.0018*limit(e.deltaY*(e.deltaMode?15:1),-240,240)),.58,4.5)
    invalidate()
  },{passive:false})
  canvas.addEventListener('dblclick',home)
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();play(false);$('fallback').hidden=false})
  canvas.addEventListener('webglcontextrestored',()=>{$('fallback').hidden=true;invalidate()})
}
function controls(){
  $('kinds').onclick=()=>preset(false)
  $('forces').onclick=()=>preset(true)
  $('home').onclick=home
  $('run').onclick=()=>play(!playing)
  $('start').onclick=()=>seek(0)
  $('about').onclick=()=>{play(false);$('info').showModal()}
  $('dismiss').onclick=()=>$('info').close()
  $('export').onclick=()=>{
    const link=document.createElement('a')
    const src=URL.createObjectURL(new Blob([csv(...panels.map(p=>p.data))],{type:'text/csv;charset=utf-8'}))
    link.href=src;link.download='两端牵引-'+panels.map(p=>FiberBook.find(p.id).name+'-'+p.mu).join('_')+'.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(src),30000)
  }
  const slider=$('timeline')
  slider.oninput=()=>seek(+slider.value)
  // 触屏的原生滑块另按拇指宽度缩窄了行程，会在 pointermove 后又发一次 input。
  // 只保留整条绘图区的坐标换算。键盘和读屏仍可使用原生 range。
  for(const name of ['touchstart','touchmove'])slider.addEventListener(name,e=>e.preventDefault(),{passive:false})
  const scrub=e=>{
    const b=slider.getBoundingClientRect()
    seek(duration*(e.clientX-b.left)/max(1,b.width))
  }
  slider.onpointerdown=e=>{
    if(e.button!==0)return
    e.preventDefault()
    slider.focus({preventScroll:true})
    slider.setPointerCapture(e.pointerId);scrub(e)
  }
  slider.onpointermove=e=>{if(slider.hasPointerCapture(e.pointerId))scrub(e)}
  document.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||$('info').open||e.target.tagName==='SELECT')return
    if(e.key===' '){
      if(e.target.closest('button,a'))return
      play(!playing)
    }else if(e.key==='Home')seek(0)
    else if(e.key==='End')seek(duration)
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')seek(frame+(e.key==='ArrowRight'?1:-1)*(e.shiftKey?1:12))
    else if(e.key.toLowerCase()==='r')home()
    else return
    e.preventDefault()
  })
  document.addEventListener('visibilitychange',()=>{last=0})
}
try{
  const a=choose('a','overhand'),b=choose('b','slip')
  panels.push(new Panel(0),new Panel(1))
  const left=linked&&get('ma')===null?0:mu('ma')
  const right=linked?(get('mb')===null ? .75 : mu('mb')):left
  panels[0].use(a,left)
  panels[1].use(linked?a:b===a?(a==='slip'?'overhand':'slip'):b,right)
  controls();resize();changed(false)
  const time=+get('t')
  if(Number.isFinite(time))frame=round(limit(time*120,0,duration))
  play(!paused&&!reduced&&(embed||params.get('play')==='1')&&frame<duration)
  render()
  const size=new ResizeObserver(resize)
  for(const p of panels)size.observe(p.canvas.parentElement)
  window.__draw={ready:true,panels,get frame(){return round(frame)},get playing(){return playing},
    get view(){return {yaw,pitch,zoom}},seek,play,render,home}
}catch(e){
  $('fallback').hidden=false;console.error(e)
}
})()
