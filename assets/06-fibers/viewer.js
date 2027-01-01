/* global FiberBook, FiberStudio, FiberRoutes, FiberAssembly, FiberLab, THREE */
(function(){
'use strict'
const $=id=>document.getElementById(id), all=selector=>Array.from(document.querySelectorAll(selector))
const params=new URLSearchParams(location.search)
const embed=params.get('embed')==='1', reduce=matchMedia('(prefers-reduced-motion: reduce)').matches||params.get('still')==='1'
const firstPause=params.get('paused')==='1'
const {groups,items,find}=FiberBook, canvas=$('fiber'), stage=$('stage'),strip=$('strip')
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b))
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const gallery=$('gallery'),drawer=$('drawer'),help=$('instructions'),lightbox=$('lightbox')
const startItem=()=>find(location.hash.slice(1))||find(params.get('sample'))||find(params.get('id'))||find(12)
const preferred=[12,21,32,41,51,61,66]
let item,studio,lab,raf=0,prevTime=0,paused=firstPause,play=false,trace=false,position=0,active=0,look='normal',viewTween=null
let events=null,lastCue='',lastScale=''
let lastMsg,held=null,pinch=null,dragged=false,captureKind=null,previousTap=null
const pointers=new Map()
function message(s) {
  if(embed)return
  const el=$('notice')
  el.textContent=s;el.hidden=false;clearTimeout(lastMsg)
  lastMsg=setTimeout(()=>{el.hidden=true},2100)
}
function fillRange(el){el.style.setProperty('--fill',(el.value*100/el.max)+'%')}
// 交叉事件以静长为坐标。只在打开走线功能时计算一次。
function currentCues(){return active<0?studio.schedule.cues:events[active]}
function cue(t){
  const a=currentCues(),n=a.length,eps=1e-5
  let i=a.findLastIndex(e=>e.t<=t+eps)
  // 多股行进时预告下一处，正好停在交点时读当前标注。这样换向后不会仍提示上行终点。
  const between=active<0&&t>eps&&t<1-eps&&(i<0||t>a[i].t+eps)
  const key=active+' '+i+' '+(t===1)+' '+(t<=eps)+' '+between
  if(key===lastCue)return
  lastCue=key
  const ahead=between?a[i+1]:null
  $('cueNo').textContent=Math.min(n,i+(ahead?2:1))+' / '+n
  let label=i<0?'起点':t===1&&a[i].t<1?'走到末端':a[i].label
  if(between)label=ahead?(ahead.moving||'→ '+ahead.label):'走向末端'
  $('cueLabel').textContent=label
  $('cuePrev').disabled=t<=eps
  $('cueNext').disabled=t>=1-eps
}
function nextCue(dir){
  setPlay(false)
  const a=currentCues()
  const next=dir>0?a.find(e=>e.t>position+1e-5):a.findLast(e=>e.t<position-1e-5)
  setProgress(next?next.t:(dir>0?1:0))
  invalidate()
}
function setGround(value){
  const btn=$('ground')
  btn.hidden=!studio.ground
  if(!studio.ground)return
  studio.ground.visible=value
  studio.shadowsDirty=true
  btn.setAttribute('aria-pressed',!value)
  const label=value?'隐藏底布':'显示底布'
  btn.setAttribute('aria-label',label);btn.title=label+'　B'
  mark()
}
function updateScale(){
  const limit=+(100*studio.uniforms.magnitude.value).toFixed(3)+'%'
  const peak=(100*studio.peak).toFixed(studio.peak>=.1?1:2)+'%'
  if(lastScale===limit+peak)return
  lastScale=limit+peak
  $('low').textContent='−'+limit
  $('high').textContent='+'+limit
  $('peak').textContent='峰值 '+peak
}
function traceScreen(){
  if(!trace)return
  const m=studio.schedule?studio.schedule.focus(position):active
  const dot=$('probe')
  if(m<0){dot.hidden=true;return}
  const at=studio.schedule?studio.schedule.progress(m,position):position
  const v=studio.fibers.onPath(m,at),block=studio.obstructed(v.x,v.y,v.z),[x,y]=studio.project(v)
  const hit=studio.pick(x,y,0)
  const blocked=block||
    (hit&&(v.z-hit.depth)*(studio.camera.far-studio.camera.near)>.95*studio.unit)
  dot.classList.toggle('behind',!!blocked)
  dot.hidden=embed||x<0||y<0||x>studio.w||y>studio.h
  dot.style.left=x+'px';dot.style.top=y+'px'
}
function animate(now) {
  raf=0
  const dt=Math.min(.1,Math.max(0,(now-(prevTime||now-16))*.001))
  prevTime=now
  if(viewTween){
    const t=clamp((now-viewTween.start)/440,0,1),p=.5-.5*Math.cos(t*Math.PI)
    studio.yaw=viewTween.from+p*(viewTween.to-viewTween.from)
    studio.setView()
    if(t>=1)viewTween=null
  }
  if(play) {
    const duration=studio.schedule?.duration??clamp(studio.fibers.lines[active].total/studio.unit*.057,3.6,28)
    setProgress(Math.min(1,position+dt/duration))
    if(position>=1)setPlay(false)
  }
  const moved=lab.advance(dt)
  if(moved||studio.dirty){studio.render(moved);traceScreen();lab.refresh();if(look==='heat')updateScale()}
  if((!paused&&!studio.sim.sleeping)||play||viewTween)invalidate()
}
function invalidate(){
  if(!raf)raf=requestAnimationFrame(animate)
}
function mark(){studio.dirty=true;invalidate()}
function setPlay(on){
  play=on
  $('run').innerHTML=icon(on?'pause':'play')
  $('run').setAttribute('aria-label',on?'暂停走线':'播放走线')
  if(on) {if(position>=1)setProgress(0);invalidate()}
}
function setProgress(t){
  position=t
  if(trace)cue(t)
  $('progress').value=Math.round(t*1000)
  $('percent').textContent=Math.round(t*100)+'%'
  fillRange($('progress'))
  studio.uniforms.trace.value=t;studio.dirty=true
}
function trimAfter(on){
  const u=studio.uniforms.trimAfter
  if(Boolean(u.value)!==on)studio.shadowsDirty=true
  u.value=on?1:0
  $('trim').setAttribute('aria-pressed',on)
  if(on&&position>=1){setProgress(0);setPlay(!reduce)}
  mark()
}
function setTrace(on,auto=false) {
  if(on&&lab.open)lab.toggle(false)
  trace=on;stage.classList.toggle('tracing',on)
  $('follow').setAttribute('aria-pressed',on);$('traceBar').hidden=!on
  $('probe').hidden=!on
  if(on){
    if(look!=='normal')setLook('normal')
    studio.uniforms.strand.value=active
    if(!events)events=FiberRoutes.routes(studio.sim)
    studio.schedule=active<0?FiberAssembly.plan(studio.sim,events):null
    studio.uniforms.together.value=!!studio.schedule
    lastCue='';setProgress(auto?0:1)
    if(studio.schedule&&auto&&!reduce)trimAfter(true)
    setPlay(auto&&!reduce)
  } else {
    studio.schedule=null;studio.uniforms.together.value=false
    trimAfter(false);studio.uniforms.strand.value=-1;setPlay(false)
  }
  mark()
}
function setLook(mode) {
  if(mode!=='normal'&&trace)setTrace(false)
  look=mode
  studio.uniforms.heat.value=mode==='heat'?1:0
  studio.uniforms.diagram.value=mode==='strand'?1:0
  $('scale').hidden=mode!=='heat'
  all('[data-look]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.look===mode))
  mark()
}
function freeze(value) {
  if(!value&&lab.session?.mode==='done')lab.cancel()
  paused=!!value;studio.sim.paused=paused
  $('freeze').innerHTML=icon(paused?'play':'pause')
  const action=paused?'继续仿真':'暂停仿真'
  $('freeze').title=action+'　空格'
  $('freeze').setAttribute('aria-label',action)
  invalidate()
}
function applyLoad(force=false) {
  if(force)lab.cancel()
  const g=$('gravity').getAttribute('aria-checked')==='true'
  const v=Number($('load').value)
  $('power').textContent=v+'%';fillRange($('load'))
  if(force||g||v)studio.sim.setLoad(v*.01,g?1:0)
  if(force)freeze(false)
  invalidate()
}
function pluck() {
  lab.cancel()
  const dir=new THREE.Vector3(.28,.79,.61).applyQuaternion(studio.orbit.quaternion.clone().invert())
  studio.sim.pluck(-1,dir.toArray());freeze(false)
}
function reverse(){
  const from=studio.yaw,to=from+Math.PI
  if(reduce){studio.yaw=to;studio.setView()}
  else viewTween={from,to,start:performance.now()}
  invalidate()
}
function resetCamera(){
  viewTween=null;studio.resetCamera();invalidate()
}
function reset(){
  clearPointers()
  studio.sim.tune(studio.sim.defaults)
  studio.sim.reset();studio.fibers.update();lab.use()
  $('load').value=0;$('gravity').setAttribute('aria-checked','false')
  applyLoad();freeze(firstPause)
  setGround(true);setTrace(false);setLook('normal')
  resetCamera()
}
function zoomBy(factor,x=studio.w*.5,y=studio.h*.5){
  const z=studio.zoom
  studio.zoom=clamp(z*factor,.5,4.8)
  const q=studio.zoom/z
  if(studio.reserve){x+=.18*studio.reserve[0];y+=.185*studio.reserve[1]}
  studio.pan=[(studio.pan[0]-x+studio.w/2)*q+x-studio.w/2,(studio.pan[1]-y+studio.h/2)*q+y-studio.h/2]
  limitPan()
  studio.setView();invalidate()
}
function limitPan(){
  studio.pan=studio.pan.map((s,i)=>{
    const d=(i?studio.h:studio.w)*Math.max(.25,studio.zoom*.56)
    return clamp(s,-d,d)
  })
}
function resize(){
  const w=Math.round(stage.clientWidth),h=Math.round(stage.clientHeight)
  if(!w||!h)return
  const stacked=!embed&&stage.offsetLeft===0
  studio.fill=embed?.88:.823
  studio.reserve=stacked?[Math.min(84,w*.22),Math.min(90,h*.27)]:null
  studio.resize(w,h,clamp(window.devicePixelRatio,1,2))
  centerTile(false)
  invalidate()
}
function select(it,changeUrl=true){
  if(!it)return
  $('notice').hidden=true;clearTimeout(lastMsg)
  clearPointers()
  const newGroup=!item||it.group!==item.group
  item=it;preferred[it.group]=it.n
  if(changeUrl&&location.hash.slice(1)!==it.id)history.replaceState(null,'','#'+it.id)
  document.querySelector('a.brand').href='start.html#'+it.id
  $('openAtlas').href=$('fallbackLink').href='atlas.html#'+it.id
  $('loomLink').hidden=!it.motion
  $('loomLink').href=$('loomHelp').href='loom.html#'+(it.motion||'knit')
  $('loomLink').title='局部动作 · '+(it.focus||'成圈与加捻')
  $('tieLink').hidden=it.n>20
  $('tieHelp').href=$('tieLink').href='tie.html#'+(it.n<=20?it.id:'overhand')
  const canChart=it.n>=51&&it.n<=55
  $('drawLink').hidden=canChart
  $('chartLink').hidden=!canChart
  $('chartLink').href=$('chartHelp').href='swatch.html'+(canChart?'#'+it.id:'')
  $('drawLink').href='draw.html?play=1&a='+(it.n<=4?it.id:'overhand')+'&from='+it.id
  document.title=it.name+' · 线的走法'
  viewTween=null;active=0;events=null
  studio.use(it.id);lab.use()
  const form=studio.form
  $('itemName').textContent=it.name;$('en').textContent=it.en
  $('type').textContent=it.type
  $('serial').textContent=it.num+'  /  '+items.length
  setGround(true)
  const split=document.querySelector('[data-look="strand"]')
  split.textContent=form.lines.length>1?'分股':'分段'
  split.title=form.lines.length>1?'逐股分色，超过六股时循环使用颜色':'沿弧长分成六段着色'
  $('feature').textContent=it.feature
  $('loadName').textContent=form.cloth?'收线':'牵拉'
  const together=form.lines.length>1
  if(together&&form.kind!=='knot')active=-1
  $('strand').innerHTML=(together?'<option value="-1">多股合看</option>':'')+
    form.lines.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join('')
  $('strand').value=active
  canvas.setAttribute('aria-label',it.name+'三维模型。拖线牵拉，拖空白处旋转。')
  all('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',i===it.group))
  if(!embed) {
    if(newGroup) strip.innerHTML=items.filter(t=>t.group===it.group).map(card).join('')
    all('.tile').forEach(b=>b.setAttribute('aria-current',b.dataset.id===it.id))
    centerTile(!newGroup&&!reduce)
  }
  $('load').value=0
  $('gravity').setAttribute('aria-checked','false')
  applyLoad();freeze(firstPause)
  setTrace(false);setLook('normal')
  studio.render()
  if(drawer.open)populateDrawer()
}
function card(it){
  return '<button class="tile" data-id="'+it.id+'" aria-current="'+(item.id===it.id)+'"><b>'+it.num+
    '</b><img src="thumbs/'+it.id+'.webp" alt="" loading="lazy" draggable="false"><span>'+it.name+'</span></button>'
}
function centerTile(smooth){
  const el=strip.querySelector('[aria-current=true]')
  if(el)strip.scrollTo({left:el.offsetLeft+(el.offsetWidth-strip.clientWidth)*.5,behavior:smooth?'smooth':'instant'})
}
function shift(dir) {
  const opts=items.filter(it=>it.group===item.group)
  select(opts[(item.order-1+dir+opts.length)%opts.length])
}
function showTiles(){
  const q=$('query').value.toLowerCase().trim()
  const list=items.filter(it=>FiberBook.matches(it,q))
  $('tiles').innerHTML=groups.map((g,i)=>{
    const matches=list.filter(r=>r.group===i)
    return matches.length?'<h3>'+g+'</h3><div class="grid">'+matches.map(card).join('')+'</div>':''
  }).join('')||'<p>没有匹配的样本，试试中文名、英文名或编号。</p>'
}
function openGallery(){
  $('query').value='';showTiles()
  gallery.showModal()
  const el=$('tiles').querySelector('[aria-current=true]')
  if(el)el.scrollIntoView({block:'center'})
  if(matchMedia('(pointer:fine)').matches)$('query').focus({preventScroll:true})
}
function link(url,label){return '<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">'+label+'</a>'}
function credit(p){
  return p.url ? link(p.url,esc(p.name.replaceAll('_',' ')))+' · '+esc(p.by)+' · '+link(p.terms,p.license) : p.by+' · '+p.license
}
function populateDrawer(){
  const it=item,related=find(it.other)
  $('refTitle').textContent=it.name
  const imgs=it.photos.map((p,k)=>'<figure><button data-photo="'+k+'" title="放大参考图"><img src="'+p.src+'" alt="'+esc(it.name+' '+p.name)+'"></button><figcaption>'+credit(p)+'</figcaption></figure>')
  const action=it.motion?'<a class="paired" href="loom.html#'+it.motion+'">局部动作　'+esc(it.focus)+icon('play')+'</a>':''
  const chart=it.n>=51&&it.n<=55?'<a class="paired" href="swatch.html#'+it.id+'">画一片自己的「'+esc(it.name)+'」'+icon('ic-chart')+'</a>':''
  const tying=it.n<=20?'<a class="paired" href="tie.html#'+it.id+'">从松绳看打结过程'+icon('play')+'</a>':''
  const pull=it.n<=4||it.id==='slip'?'<a class="paired" href="'+esc($('drawLink').getAttribute('href'))+'">对照收紧与抽脱'+icon('span')+'</a>':''
  const other='<button class="paired" data-id="'+related.id+'">对照看　'+related.name+icon('forward')+'</button>'
  const links=it.links.map(l=>link(l.url,l.label+icon('link'))).join('')
  $('refBody').innerHTML='<h3>走线要点</h3><ol>'+it.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol><p class="watch">'+esc(it.watch)+'</p>'+
    '<a class="paired" href="atlas.html#'+it.id+'">正反面与参考图并排看'+icon('book')+'</a>'+
    action+chart+tying+pull+other+'<h3>参考图</h3><p class="detail">'+esc(it.compare)+'</p>'+imgs.join('')+'<h3>延伸图解</h3><div class="referenceLinks">'+links+'</div>'+
    '<p class="caption">外部资料会在新标签页打开。图片中的方向、圈数和收尾可能与本样本不同。此处只演示结构，不能用于承重判断。</p>'
  $('refBody').scrollTop=0
}
function openDrawer(){
  populateDrawer();drawer.showModal()
}
function showBig(index) {
  const p=item.photos[index]
  $('bigRef').src=p.src;$('bigRef').alt=item.name+' '+p.name
  $('byline').innerHTML=credit(p);lightbox.showModal()
}
function saveImage(){
  studio.render()
  const a=document.createElement('a')
  a.download=item.num+'-'+item.name+'.png';a.href=canvas.toDataURL('image/png');a.click()
  message('已生成当前视角的图片')
}
function bindControls() {
  $('categories').innerHTML=groups.map((g,i)=>'<button data-group="'+i+'">'+g+'<small>'+items.filter(t=>t.group===i).length+'</small></button>').join('')
  $('categories').onclick=e=>{
    const el=e.target.closest('[data-group]');if(el)select(find(preferred[+el.dataset.group]))
  }
  for(const target of [strip,$('tiles'),$('refBody')])target.addEventListener('click',e=>{
    const el=e.target.closest('[data-id], [data-photo]')
    if(!el)return
    if(el.dataset.photo!==undefined){showBig(+el.dataset.photo);return}
    if(gallery.open)gallery.close()
    if(drawer.open)drawer.close()
    select(find(el.dataset.id))
  })
  strip.addEventListener('wheel',e=>{
    if(Math.abs(e.deltaY)>Math.abs(e.deltaX)){strip.scrollLeft+=e.deltaY;e.preventDefault()}
  },{passive:false})
  $('previous').onclick=()=>shift(-1)
  $('following').onclick=()=>shift(1)
  $('query').oninput=showTiles
  $('query').onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('tiles').querySelector('.tile')?.click()}
  }
  $('all').onclick=openGallery
  $('help').onclick=()=>{help.showModal();help.querySelector('.dialogBody').scrollTop=0}
  $('sources').onclick=openDrawer
  $('follow').onclick=()=>setTrace(!trace,true)
  $('traceEnd').onclick=()=>setTrace(false)
  $('cuePrev').onclick=()=>nextCue(-1);$('cueNext').onclick=()=>nextCue(1)
  $('ground').onclick=()=>setGround(!studio.ground?.visible)
  $('run').onclick=()=>setPlay(!play)
  $('trim').onclick=()=>trimAfter(!studio.uniforms.trimAfter.value)
  $('strand').onchange=e=>{active=+e.target.value;setTrace(true,true)}
  $('progress').oninput=e=>{setPlay(false);setProgress(+e.target.value/1000);invalidate()}
  all('[data-look]').forEach(b=>b.onclick=()=>setLook(b.dataset.look))
  $('zoomIn').onclick=()=>zoomBy(1.25);$('zoomOut').onclick=()=>zoomBy(.8)
  $('reverse').onclick=reverse;$('reset').onclick=reset;$('photo').onclick=saveImage
  $('pluck').onclick=pluck
  $('load').oninput=()=>applyLoad(true)
  $('gravity').onclick=e=>{const b=e.currentTarget;b.setAttribute('aria-checked',b.getAttribute('aria-checked')!=='true');applyLoad(true)}
  $('freeze').onclick=()=>freeze(!paused)
  all('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
  all('dialog').forEach(d=>d.onclick=e=>{
    if(e.target!==d)return
    const r=d.getBoundingClientRect()
    if(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom)d.close()
  })
  window.addEventListener('hashchange',()=>select(startItem(),false))
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||['INPUT','SELECT'].includes(e.target.tagName))return
    if(e.key===' '&&e.target.tagName==='BUTTON')return
    switch(e.key.toLowerCase()){
      case 'arrowleft':trace?nextCue(-1):shift(-1);break
      case 'arrowright':trace?nextCue(1):shift(1);break
      case 'l':if(!embed)lab.toggle(!lab.open);break
      case 'v':if(trace)trimAfter(!studio.uniforms.trimAfter.value);break
      case 'b':if(studio.ground)setGround(!studio.ground.visible);break
      case '+':case '=':zoomBy(1.22);break
      case '-':zoomBy(.82);break
      case '1':case '2':case '3':case '4':case '5':case '6':case '7':select(find(preferred[+e.key-1]));break
      case 'f':reverse();break
      case 'r':reset();break
      case ' ':if(trace)setPlay(!play);else freeze(!paused);break
      case 'p':pluck();break
      case 'escape':if(lab.open)lab.toggle(false);else setTrace(false);break
      case '?':if(!embed)help.showModal();break
      default:return
    }
    e.preventDefault()
  })
}

function releaseHeld(){
  if(studio.sim?.grab) {studio.sim.release();invalidate()}
  $('grip').hidden=true
  held=null
  canvas.classList.remove('pulling')
}
function clearPointers(){
  releaseHeld()
  for(const key of pointers.keys())if(canvas.hasPointerCapture(key))canvas.releasePointerCapture(key)
  pointers.clear();pinch=captureKind=previousTap=null;dragged=false
}
function bindPointers(){
  function where(e){
    const r=canvas.getBoundingClientRect()
    return {x:e.clientX-r.left,y:e.clientY-r.top}
  }
  function pair(){
    const [a,b]=pointers.values()
    return {x:.5*(a.x+b.x),y:.5*(a.y+b.y),d:Math.max(10,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  function pan(dx,dy){
    studio.pan[0]+=dx;studio.pan[1]+=dy;limitPan()
    studio.setView();invalidate()
  }
  canvas.addEventListener('pointerdown',e=>{
    if(pointers.size>=2||e.button>2)return
    const v=where(e)
    viewTween=null
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId,{...v,sx:v.x,sy:v.y})
    if(pointers.size===2){
      releaseHeld();dragged=true;pinch=pair();captureKind='pinch';previousTap=null;return
    }
    dragged=false
    const move=e.shiftKey||e.button!==0
    held=move?null:studio.pick(v.x,v.y,e.pointerType==='touch'?11:5)
    captureKind=move?'pan':held?'strand':'turn'
    canvas.classList.add('pulling')
  })
  canvas.addEventListener('pointermove',e=>{
    const {x,y}=where(e)
    const a=pointers.get(e.pointerId)
    if(!a){
      if(!pointers.size&&e.pointerType==='mouse')canvas.classList.toggle('near',!!studio.pick(x,y,4))
      return
    }
    const dx=x-a.x,dy=y-a.y
    if(!dragged&&Math.hypot(x-a.sx,y-a.sy)<(e.pointerType==='touch'?5:2))return
    a.x=x;a.y=y;dragged=true
    if(pinch&&pointers.size===2){
      const next=pair()
      zoomBy(next.d/pinch.d,pinch.x,pinch.y)
      pan(next.x-pinch.x,next.y-pinch.y);pinch=next
    }else if(captureKind==='pan')pan(dx,dy)
    else if(captureKind==='strand'&&held){
      const grip=$('grip')
      grip.hidden=embed;grip.style.left=x+'px';grip.style.top=y+'px'
      lab.cancel()
      studio.sim.pull(held.i,studio.unproject(x+held.x-a.sx,y+held.y-a.sy,held.depth))
      if(paused)freeze(false)
      invalidate()
    }else if(captureKind==='turn'){
      const speed=3.9/Math.min(studio.w,studio.h)
      studio.yaw+=dx*speed
      studio.pitch=clamp(studio.pitch+dy*speed,-1.562,1.562)
      studio.setView();invalidate()
    }
  })
  function end(e){
    if(!pointers.has(e.pointerId))return
    pointers.delete(e.pointerId)
    if(!dragged&&e.type==='pointerup'){
      const {x,y}=where(e),t=performance.now()
      if(held){
        if(trace){
          active=studio.sim.owner[held.i];$('strand').value=active
          setTrace(true,true)
        }else {
          const dir=new THREE.Vector3(.3,.67,.68).applyQuaternion(studio.orbit.quaternion.clone().invert())
          lab.cancel()
          studio.sim.pluck(held.i,dir.toArray());freeze(false)
        }
        previousTap=null
      }else if(previousTap&&t-previousTap.t<365&&Math.hypot(previousTap.x-x,previousTap.y-y)<24){
        resetCamera();previousTap=null
      }else previousTap={x,y,t}
    }
    releaseHeld();captureKind=null;pinch=null
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,end)
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(pointers.size)return
    const {x,y}=where(e)
    zoomBy(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-240,240)*.00185),x,y)
  },{passive:false})
  window.addEventListener('blur',clearPointers)
}
try{
  $('fallbackLink').href='atlas.html#'+startItem().id
  studio=new FiberStudio(canvas)
  lab=new FiberLab({studio,resize,mark,invalidate,setTrace,tracing:()=>trace,freeze,reset,clearPointers})
  bindControls();bindPointers()
  resize();select(startItem(),false)
  if(params.get('walk')==='1'){
    if(studio.form.lines.length>1){active=-1;$('strand').value=active}
    setTrace(true,true)
    trimAfter(true)
    if(reduce)setProgress(.48)
  }
  const observer=new ResizeObserver(resize)
  observer.observe(stage)
  window.addEventListener('resize',resize)
  window.__fibers={
    ready:true,lab,get studio(){return studio},get id(){return item.id},get tracing(){return trace},
    select(key){const it=find(key);if(!it)throw Error('找不到该样本');select(it,false)},
    get events(){return events},get position(){return position},stats:()=>studio.sim.capture(),reset,freeze,pluck,reverse,setLook,setTrace
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('fallback').hidden=false})
  canvas.addEventListener('webglcontextrestored',()=>{studio.shadowsDirty=true;mark();$('fallback').hidden=true})
}catch(e){
  $('fallback').hidden=false;console.error(e)
}
})()
