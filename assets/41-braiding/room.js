(function(W,T){
'use strict'
const $=id=>document.getElementById(id)
const icons={
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9.3 9a2.7 2.7 0 1 1 4.2 2.3Q12 12.1 12 13.6M12 17v-.3',
  hand:'M7.5 12V5.9a1.4 1.4 0 0 1 2.8 0v5.2-7.4a1.46 1.46 0 0 1 2.92 0v7.35-6.2a1.44 1.44 0 0 1 2.88 0v7.45-4.4a1.5 1.5 0 0 1 3 0V15a7 7 0 0 1-12.2 4.3l-4.4-6.25c-1-1.8 1-3 2.3-1.8l2.7 2.8z',
  play:'M5 3.5v17L20 12z',pause:'M5 4h4v16H5zM15 4h4v16h-4z',
  orbit:'M7 8C0 9.8-.3 15 9 16.4c14 2.1 18-6.2 8-8.4M5 12.7 9 16.5 4 19M12 4v8',
  zoom:'M17.4 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15.5 15.6l5.5 5.5M10.4 7.4v6.2M7.3 10.5h6.2',
  eye:'M1.8 12Q6.4 4.9 12 4.9T22.2 12Q17.6 19.1 12 19.1T1.8 12M15.1 12a3.1 3.1 0 1 1-6.2 0 3.1 3.1 0 1 1 6.2 0',
  arrow:'M3 12h17M14 6l6 6-6 6',undo:'M9 4 3 10l6 6M3 10h11q7 0 7 8',
  reset:'M3.5 4.2v6h6M4 10a8.2 8.2 0 1 1 1 7',close:'M6 6l12 12M6 18 18 6',
  back:'M4 10V4h6M14 4h6v6M4 14v6h6M20 14v6h-6'
}
function icon(el,name){el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'}
document.querySelectorAll('[data-icon]').forEach(b=>icon(b,b.dataset.icon))
const {Hair,dt,order,clamp,ease,mix,dist}=W
const {abs,min,max,round,floor}=Math
const canvas=$('mirror')
if(!canvas.getContext('webgl2',{alpha:true,preserveDrawingBuffer:true,antialias:false,powerPreference:'high-performance'})){
  $('error').hidden=false;return
}
const ctx=W.setup(canvas),updateModel=W.model(ctx)
const params=new URLSearchParams(location.search)
const tabs=[...document.querySelectorAll('[data-mode]')]
let m,steps,at=0,moving=null,playing=false,paused=false,trace=false,focus=-1
let quiet=false,settle=0,dirty=true,delay=0,acc=0,clock=0,timer,request=0
let speed=1,side=0,tilt=.04,zoom=1,view={cx:.59,cy:-10,height:64,yaw:0,pitch:.04}
let Wd,Ht,mobile,drag=null,twist=null,compact=false
const fingers=new Map()
function recipe(m){
  const out=[]
  function add(stage,phase,label,msg,action,id=-1,kind='',sign=0){
    out.push({stage,phase,label,msg,action,id,kind,sign})
  }
  add(0,'起手','分成三束',m.add?'在头顶取一片头发，分成三束。两侧的散发先留下。':'点一下马尾，或向外轻拨。把头发分成左、中、右三束。','分开发束',1,'split')
  const sense=m.under?'下穿':'上压'
  for(let i=0;i<m.count;i++){
    const sign=i%2?-1:1,name=sign<0?'左':'右',key=order(i)[1+sign],feed=m.add&&i>=2&&i<8
    if(feed)add(i+1,'加发','取'+name+'侧发片','从'+name+'侧带进一绺散发，先与手里的'+name+'束合在一起。','并入'+name+'束',i+1,'feed',sign)
    const stage=i+1+(feed?.31:0)
    const note=feed?'把刚并好的'+name+'束':'把'+name+'束'
    add(stage,(m.add&&i<8?'贴头编':'交替编')+' · 第 '+(i+1)+' 手',name+'束'+sense,
      note+(m.under?'从中束下方穿过去。':'从中束上方跨过去。')+'原来的中束换到'+name+'手。',name+'束移入',key,'cross',sign)
  }
  add(1+m.count,'收尾','扎住发尾','把三束拢在一起，套上小发圈。留一小段发梢自然垂下。','套发圈',-1,'tie')
  if(!m.add){
    add(m.full,'低辫髻','绕着发根盘起','托起刚编好的辫子，从后颈向右绕一圈。也可以在这里停下。','盘起辫子',-1,'wrap')
    add(m.full+1,'低辫髻','收进发梢','把露在外面的短发梢折进辫圈下方，另一只手继续托住。','塞发尾',-1,'tuck')
    add(m.full+2,'低辫髻','别上发夹','让发夹穿过外圈，扣住靠近发根的几绺头发，再慢慢松手。','插入发夹',-1,'pin')
    add(m.last,'收好','低位辫髻','转到侧面看盘绕的层次。试着取下发夹，看看辫子怎么落下来。','取下发夹',-1,'done')
  }else add(m.full,'收好',m.under?'荷兰辫':'法式辫','轻拉发梢，或换一种编法，看看同样的侧发绕到了哪里。','重新开始',-1,'done')
  return out
}
function checkpoint(i){
  at=clamp(i,0,steps.length-1);moving=null;paused=false;delay=0;drag=null
  m.drag=null;m.grasp();m.restore=1;m.guide(steps[at].stage,true)
  // 跳步时仅让自由尾初始朝下，手动编、回退和示范都沿当前材料路径走。
  for(const l of m.all)if(l.gather!==1)for(let j=l.grip+1;j<l.n;j++){
    const a=l.p[j-1],b=l.p[j]
    b[0]=a[0];b[1]=a[1]-m.rest(l,j);b[2]=a[2]
    for(let k=0;k<3;k++)l.old[j][k]=b[k]
  }
  for(let j=0;j<5;j++)m.advance()
  arrived();seekView(true)
}
function choose(mode){
  const keep=m?.add&&mode!=='classic'
  playing=false;focus=-1;settle=0
  m=new Hair(mode);steps=recipe(m)
  if(!keep){side=0;tilt=.04;zoom=1}
  tabs.forEach(tab=>tab.setAttribute('aria-pressed',tab.dataset.mode===mode))
  $('seek').max=steps.length-1
  const marks=m.add?[[0,'分发'],[3,'加发'],[15,'续编'],[steps.length-1,'束尾']]:[[0,'分发'],[6,'编辫'],[m.full,'束尾'],[steps.length-1,'盘髻']]
  $('marks').replaceChildren(...marks.map(([i,name])=>{
    const b=document.createElement('button');b.textContent=name;b.dataset.i=i;b.onclick=()=>{playing=false;checkpoint(i)}
    return b
  }))
  checkpoint(keep?at:0)
}
function wake(n=0){
  dirty=true;settle=max(settle,n)
  if(!request)request=requestAnimationFrame(frame)
}
function note(text){
  clearTimeout(timer);$('status').textContent=text;$('status').hidden=false
  timer=setTimeout(()=>$('status').hidden=true,2200)
}
function refresh(){
  const last=at===steps.length-1,s=steps[at],slack=m.free&&!m.pin&&(!m.add||!last)
  const msg=slack?['已经松手',m.band?'发圈还在。可以轻拉发尾，或握住这条辫子再试。':'两手已经松开。轻拉发尾，或握住上一次换手的位置。','重新握住']:[s.label,s.msg,s.action]
  $('phase').textContent=slack?'停一停':s.phase.split(' · ')[0]
  $('count').textContent=s.kind==='cross'&&!slack?s.phase.split(' · ')[1]:String(min(steps.length-1,at+1)).padStart(2,'0')
  $('name').textContent=msg[0];$('tip').textContent=msg[1];$('verb').textContent=msg[2]
  $('undo').disabled=at===0&&!moving
  $('hold').disabled=!!moving||at===0||m.pin||m.add&&last
  $('hold').lastElementChild.textContent=slack?'握住':'松手'
  $('hold').setAttribute('aria-pressed',slack)
  $('playText').textContent=playing?'暂停':paused?'继续':last?'再看一遍':'看示范'
  icon($('playIcon'),playing?'pause':'play')
  $('color').setAttribute('aria-pressed',trace)
  $('side').lastElementChild.textContent=abs(side)>.12?'转正':'侧看'
  $('zoom').lastElementChild.textContent=zoom>1.15?'全景':'近看'
  $('side').setAttribute('aria-pressed',abs(side)>.12)
  $('zoom').setAttribute('aria-pressed',zoom>1.15)
  $('seek').value=at;$('seek').style.setProperty('--p',(at/(steps.length-1)*100)+'%')
  $('time').textContent=at+' / '+(steps.length-1)
  $('seek').setAttribute('aria-valuetext',at+' 步，'+msg[0])
  const marks=[...$('marks').children]
  marks.forEach((b,i)=>b.classList.toggle('here',at>=+b.dataset.i&&(!marks[i+1]||at<+marks[i+1].dataset.i)))
  document.body.dataset.mode=m.mode
  document.body.dataset.step=at
  document.body.dataset.hand=m.pin?'pinned':m.free?'free':moving?'moving':'held'
  wake()
}
function arrived(){
  moving=null;paused=false;focus=-1
  if(at===steps.length-1){m.release(true,!m.add);playing=false}
  delay=.44;refresh();wake(m.free?1.8:.63)
}
function travel(target,t){
  if(m.free)m.grasp()
  const from=m.stage,to=steps[target].stage
  moving={from,to,target,spent:0,duration:t||((to>m.full&&to<=m.full+1)?2.65:abs(to-from)<.5?.74:.9)}
  delay=0;paused=false;focus=-1
  refresh()
}
function grip(){
  if(!m.free)return
  m.grasp()
  if(m.stage>m.full||at===steps.length-1){at=m.full;m.stage=m.full}
  travel(at,.6)
}
function release(){
  playing=paused=false
  if(m.pin){
    m.unpin();at=m.full
    wake(6)
  }else if(m.free){grip();return}
  else{
    if(moving||at===0)return
    m.release(m.stage>=m.full);wake(3.5)
  }
  refresh()
}
function next(){
  playing=false
  if(moving){paused=false;refresh();return}
  if(m.pin){release();return}
  if(at===steps.length-1){checkpoint(0);return}
  if(m.free){grip();return}
  travel(at+1)
}
function back(){
  playing=false
  if(moving){travel(at,.48);return}
  if(!at)return
  if(m.pin)m.grasp()
  if(m.free&&m.stage>m.full){grip();return}
  travel(at-1)
}
function play(){
  if(playing){playing=false;paused=!!moving;refresh();return}
  if(at===steps.length-1)checkpoint(0)
  if(m.free)grip()
  playing=true;paused=false;delay=.12
  refresh()
}
function advance(){
  if(playing&&!moving&&(delay-=dt*speed)<=0&&at<steps.length-1)travel(at+1)
  if(moving&&!paused){
    const a=moving
    a.spent+=dt*(playing?speed:1)
    const t=clamp(a.spent/a.duration)
    m.advance(mix(a.from,a.to,ease(t)))
    if(t>=1){at=a.target;arrived()}
  }else if(!paused&&(settle>0||drag?.line||playing)){
    m.advance();settle-=dt
  }
}
function aim(){
  const k=m.free&&!m.pin&&m.stage>m.full?m.full:m.stage
  const add=m.add
  const pile=!add?ease((k-m.full)*1.5):0
  const lower=add?ease((k-6)/15):ease((k-1)/15)
  const h=add?mix(49,54,lower):mix(64.5,54,lower)
  let height=mix(h,mobile?38:35,pile)
  let y=mix(add?mix(.35,-5.8,lower):mix(-11,-6,lower),3.3,pile)
  if(m.free&&!m.pin&&m.stage>m.full){height=54;y=-8}
  const a=m.main[1],p=a.p[Math.min(a.n-1,Math.round(.38*a.edge+.62*a.grip))]
  const center=mix(p[1],1,pile)
  y=mix(y,center,ease((zoom-1)/.95)*.85)
  const ratio=Wd/Ht
  let cx=quiet?.5:mobile?mix(.48,.426,pile):clamp(.55+.051/ratio,.56,.63)
  // 绕起的中段辫尾会扫向右边，竖屏暂时退开，待盘好再靠近。
  const sweep=!add&&!m.free?ease((k-m.full)/.29)*(1-ease((k-m.full-.55)/.44)):0
  let drawn=max(height/zoom,(mobile?24:31)/ratio)
  if(sweep){
    cx=mix(cx,mobile?.285:.525,sweep)
    drawn=mix(drawn,max(drawn,41/ratio,39),sweep)
    y=mix(y,-5,sweep)
  }
  return {height:drawn,cx,cy:y,yaw:side,pitch:tilt}
}
function seekView(instant=false,elapsed=.03){
  const dest=aim()
  let active=false
  for(const key in dest){
    const d=dest[key]-view[key]
    const move=abs(d)>.001&&!instant
    if(move)active=true
    view[key]=move?mix(view[key],dest[key],1-Math.exp(-elapsed*9)):dest[key]
  }
  return active
}
function screen(p){
  const v=new T.Vector3(...p).project(ctx.camera)
  return [(1+v.x)*Wd*.5,(1-v.y)*Ht*.5]
}
function mark(){
  const s=steps[at],g=$('marker')
  g.style.display=(quiet||s.id<0||moving||m.free||drag?.line)?'none':''
  if(g.style.display==='none')return
  const L=m.all[s.id]
  const j=s.kind==='feed'?Math.min(L.j+7,L.n-1):L.grip+1
  const [x,y]=screen(L.p[min(j,L.n-2)])
  g.setAttribute('transform','translate('+x+' '+y+')')
  const w=clamp(Ht/view.height*4.2,39,89)
  if(!s.sign){
    $('hintPath').setAttribute('d','M-19 0H-'+w+'M19 0H'+w)
    $('hintArrow').setAttribute('d','M-'+(w-6)+' -5l-6 5 6 5M'+(w-6)+' -5l6 5-6 5')
  }else{
    const a=-s.sign*w
    $('hintPath').setAttribute('d','M'+(-s.sign*19)+' -3 Q'+(a*.65)+' -15 '+a+' 0')
    $('hintArrow').setAttribute('d','M'+(a+s.sign*3)+' -8 L'+a+' 0 l'+(s.sign*9)+' 2')
  }
}
function frame(now){
  request=0
  const elapsed=min(.16,clock?max(0,(now-clock)*.001):.02)
  clock=now;acc+=elapsed
  const live=!!(moving&&!paused||playing||drag?.line||settle>0&&!paused)
  while(acc>=dt){advance();acc-=dt}
  const camera=seekView(false,elapsed)
  if(dirty||camera||live||compact&&!drag){
    const low=(live||camera||drag)&&elapsed>.078
    if(low&&!compact){compact=true;ctx.size(Wd*.63,Ht*.63)}
    if(!live&&!camera&&!drag&&compact){compact=false;ctx.size(Wd,Ht)}
    if(dirty||live)updateModel(m,trace,focus)
    ctx.render(view);mark();dirty=false
  }
  if((live||camera||compact&&!drag)&&!request)request=requestAnimationFrame(frame)
  else if(!request)clock=0
}
function resize(){
  Wd=canvas.clientWidth;Ht=canvas.clientHeight
  mobile=matchMedia('(max-width:850px),(max-aspect-ratio:11/10)').matches&&!matchMedia('(max-height:590px) and (min-aspect-ratio:13/10)').matches
  ctx.size(Wd,Ht);compact=false
  if(m){seekView(true);wake()}
}
function hide(){
  quiet=!quiet
  document.body.classList.toggle('quiet',quiet)
  $('restore').hidden=!quiet
  resize()
}
function hit(x,y){
  let best=null,score=max(18,2*Ht/view.height)
  for(const l of m.all){
    const end=l.gather===1?l.j:l.n-1
    for(let j=3;j<=end;j+=2){
      const p=l.p[j],[u,v]=screen(p)
      let d=Math.hypot(x-u,y-v)
      if(steps[at].id===l.id)d-=5
      if(d<score){score=d;best={line:l,j}}
    }
  }
  return best
}
function down(e){
  if(e.button!==0)return
  const {clientX:x,clientY:y,pointerId:id}=e
  canvas.setPointerCapture(id);fingers.set(id,[x,y])
  if(fingers.size===2){
    const [p,q]=[...fingers.values()]
    twist={zoom,d:Math.hypot(p[0]-q[0],p[1]-q[1])||1}
    if(drag?.scrub)travel(at,.34)
    drag=null;m.drag=null;focus=-1;return
  }
  const s=steps[at],pick=moving||quiet||m.pin?null:hit(x,y)
  drag={id,x,y,side,tilt,...pick}
  if(!pick)return
  playing=false;focus=pick.line.id
  drag.p=pick.line.p[pick.j].slice()
  drag.match=!m.free&&(s.kind==='split'||s.id===focus||s.kind==='tie'&&pick.line.id<3)
  wake()
}
function move(e){
  const {clientX:x,clientY:y,pointerId:id}=e
  if(!fingers.has(id))return
  fingers.set(id,[x,y])
  if(twist&&fingers.size>1){
    const [p,q]=[...fingers.values()]
    zoom=clamp(twist.zoom*Math.hypot(p[0]-q[0],p[1]-q[1])/twist.d,.82,2.4)
    refresh();return
  }
  if(!drag||drag.id!==id)return
  const dx=x-drag.x,dy=y-drag.y,d=Math.hypot(dx,dy)
  if(d<4&&!drag.moved)return
  drag.moved=true
  if(!drag.line){
    side=clamp(drag.side-dx*.006,-1.07,1.07)
    tilt=clamp(drag.tilt+dy*.004,-.31,.47)
    refresh();return
  }
  const s=steps[at],dir=s.sign?-s.sign*dx:abs(dx),l=drag.line,unit=view.height/Ht
  if(drag.match&&(dir>5||drag.scrub)){
    const t=drag.scrub=clamp(dir/max(38,4.4/unit))
    m.drag=null
    m.advance(mix(s.stage,steps[at+1].stage,t))
  }else{
    const delta=[clamp(dx*unit,-6,6),clamp(-dy*unit,-3,3),.7*ease(d/30)]
    const j=max(l.lock+1,drag.j)
    if(j<l.n)m.drag={line:l,j,to:drag.p.map((v,k)=>v+delta[k]),grip:!m.free&&l.id<3?l.id:-1,delta}
  }
  wake(.8)
}
function up(e,cancel=false){
  fingers.delete(e.pointerId)
  if(fingers.size<2)twist=null
  if(!drag||e.pointerId!==drag.id)return
  const a=drag
  drag=null;m.drag=null;focus=-1
  if(a.line){
    if(a.match&&!cancel&&(!a.moved||a.scrub>.43))travel(at+1,a.moved?.33:undefined)
    else if(a.scrub||a.moved&&!m.free)travel(at,.42)
    else if(!a.moved&&!m.free&&!cancel)note(steps[at].id>=0?'先试试白点标出的那一束。':'点动作键继续，或拖动空白处转头。')
    wake(1.1)
  }else if(quiet&&!a.moved&&!cancel)hide()
  else wake()
}
canvas.addEventListener('pointerdown',down)
canvas.addEventListener('pointermove',move)
canvas.addEventListener('pointerup',e=>up(e))
canvas.addEventListener('pointercancel',e=>up(e,true))
canvas.addEventListener('wheel',e=>{
  e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0013),.82,2.4);refresh()
},{passive:false})
tabs.forEach(b=>b.onclick=()=>{if(m.mode!==b.dataset.mode)choose(b.dataset.mode)})
$('next').onclick=next;$('undo').onclick=back;$('play').onclick=play
$('hold').onclick=release
$('reset').onclick=()=>{playing=false;side=0;tilt=.04;zoom=1;checkpoint(0)}
$('color').onclick=()=>{trace=!trace;refresh()}
$('side').onclick=()=>{side=abs(side)>.12?0:.79;tilt=.04;refresh()}
$('zoom').onclick=()=>{zoom=zoom>1.15?1:1.83;refresh()}
$('speed').onclick=()=>{speed=speed===1?.5:speed===.5?.25:1;$('speed').textContent=speed+'×'}
$('seek').oninput=e=>{playing=false;checkpoint(+e.target.value)}
$('help').onclick=()=>{if(playing)play();$('about').showModal()}
$('close').onclick=()=>$('about').close()
$('photos').onclick=()=>$('gallery').showModal()
$('shut').onclick=()=>$('gallery').close()
$('clean').onclick=hide;$('restore').onclick=hide
addEventListener('keydown',e=>{
  if($('about').open||$('gallery').open||e.altKey||e.ctrlKey||e.metaKey)return
  if(e.key==='Escape'&&quiet)hide()
  else if(e.target.tagName==='INPUT')return
  else if(e.key==='ArrowRight')next()
  else if(e.key==='ArrowLeft')back()
  else if(e.code==='Space'){e.preventDefault();play()}
})
addEventListener('resize',resize)
resize()
choose(tabs.find(b=>b.dataset.mode===params.get('mode'))?.dataset.mode||'classic')
if(params.has('step'))checkpoint(clamp(parseInt(params.get('step'),10)||0,0,steps.length-1))
if(params.has('trace')){trace=true;refresh()}
if(params.has('play'))play()
})(Wan,THREE)
