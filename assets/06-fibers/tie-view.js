/* global THREE,TiePhysics,TiePlans,TieCamera,TieTrial,FiberBook */
(function(){
'use strict'
const $=id=>document.getElementById(id)
const {Tying,STEP,clamp}=TiePhysics
const {min,max,hypot,floor,round,abs,PI}=Math
const say=(id,t)=>{const n=$(id),s=String(t);if(n.textContent!==s)n.textContent=s}
const press=(id,v)=>$(id).setAttribute('aria-pressed',String(!!v))
const icon=(id,name,tip)=>{
  const el=$(id)
  el.querySelector('use').setAttribute('href','#ic-'+name)
  el.title=tip;el.setAttribute('aria-label',tip)
}
const asset=name=>window.FiberPocket?.files[name]??name
const thumb=id=>asset('thumbs/'+id+'.webp')
const param=new URLSearchParams(location.search),flag=k=>param.get(k)==='1'
const embed=flag('embed'),reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const autoplay=flag('play')||(!flag('paused')&&!flag('still')&&!reduced&&param.get('play')!=='0')
const ids=TiePlans.ids
const bar=document.querySelector('.bar'),timeline=document.querySelector('.timeline')
const ctx=$('guide').getContext('2d'),canvas=$('scene')
let graphics
try{
  graphics=new TieCamera.Graphics(canvas,.98)
}catch(e){
  $('failure').hidden=false
  $('fallback').href='atlas.html'+location.hash
  console.warn('WebGL2 无法启动',e)
  return
}
const {st,lens}=graphics
const article=document.querySelector('article')
const rear=$('rear'),tips=$('tips').getContext('2d')
let other=null,pair=flag('pair'),pairOffline=false
const paired=()=>pair&&!trial
let run,plan,item,extended=false
let cursor=0,goal=0,phase=-1,until=null,playing=false,rate=1,repeat=flag('playlist')?2:flag('loop')||embed&&param.get('loop')!=='0'?1:0
let trial=null,running=false,gravity=true,weighted=flag('weight')
let mode=flag('all')?'all':'auto',marks=flag('marks'),strain=flag('strain'),solo=false
let animation=0,last=0,carry=0,endTime=0,busy=0,dirty=true,ready=false,flip=null,hidden=!document.hasFocus()&&document.hidden
let film=false,open=null,scrub=false
const pointers=new Map()
const time=(step,detail=false)=>{
  const n=round(step*STEP*100)
  return floor(n/6000)+':'+String(floor(n/100)%60).padStart(2,'0')+(detail?'.'+String(n%100).padStart(2,'0'):'')
}
const percent=(n,d=2,sign=false)=>{
  const a=(abs(n)*100).toFixed(d)
  return (Number(a)?n<0?'−':sign?'+':'':'')+a+'%'
}
const method={
  grip:['分段夹持','从敞开的绳弯起步，夹住同一批材料点。圈心留开时把工作端绕回来，绳身由张力和接触带动。穿过以后松开中段，再向外拉。'],
  bight:['绳湾翻转','同时移动折弯两侧的持点。翻动时把两臂分开，让折弯穿过原有空隙。最后撤掉辅助导向，留住受拉的位置。'],
  ring:['闭环绕杆','首尾始终连在一起。持点把闭环翻过横杆，分三次把下环穿过上环。结束时保留支点，观察六道卷如何挤靠。'],
  feed:['导向送绳','沿预先安排的路径移动绳尾。导向点允许绳身滑过，绳长由另一侧逐渐送入。收口时撤去内部导向，靠端部牵拉和绳股之间的接触整理。']
}
const special={
  slip:'圈心接住的是折起的绳湾。收口时捏住绳湾，短尾仍在原侧。点「继续拉短尾」会从这个状态松开绳湾，再牵短尾把它抽回。',
  cow:'先让折弯绕过杆，再把两个绳尾一起送进折弯，向下整理。木杆位置固定，绳股可沿表面滑动。',
  butterfly:'绳子两头都留在外面。夹住中段的大绳湾，连续扭转两次，向后翻过两条长股，再从正面压进小孔。末段向三个方向拉开。',
  monkey:'三组卷沿互相垂直的方向盘绕。没有放入硬球，收口后仍保留部分导向来撑住空心结构。',
  'turks-head':'用导向点代替编结用的圆柱形模具。编完一圈后仍有部分导向维持环形，以便核对交叉。',
  bowline:'绳尾穿过小圈、兜住长端再原路返回。最后有持点撑住大环，使环根保持可见。',
  'figure-loop':'同一个绳尾先走八字，再逆向跟过旧股。整理时保留环端持点，避免长环塌下遮住结体。'
}
function details(){
  const how=method[plan.method]
  say('method',trial?'松手试验':how[0])
  say('helpName',item.name+' · '+how[0])
  const appendix=special[item.id]
  let intro=how[1]
  if(appendix){
    if(plan.method==='feed')intro=intro.slice(0,intro.indexOf('收口时'))
    else if(plan.method!=='grip')intro=''
    intro+=appendix
  }
  say('how',intro)
}
function knot(k){
  const o=FiberBook.find(k)
  return o&&ids.includes(o.id)?o.id:ids[0]
}
function fromURL(){
  let hash=''
  try{hash=decodeURIComponent(location.hash.slice(1))}catch(e){}
  return knot(hash||param.get('sample')||param.get('knot')||(flag('release')?'slip':''))
}
function swatches(){
  for(const id of ids){
    const m=FiberBook.find(id)
    const btn=document.createElement('button')
    btn.className='swatch';btn.dataset.id=id
    btn.innerHTML='<small>'+m.num+'</small><img alt="" src="'+thumb(id)+'"><span>'+m.name+'</span>'
    btn.onclick=()=>{$('picker').close();choose(id)}
    $('grid').append(btn)
  }
}
function clockList(){
  const list=$('stepList'),menu=$('menu'),segments=$('segments')
  list.replaceChildren();menu.replaceChildren();segments.replaceChildren()
  list.classList.toggle('dense',plan.phases.length>=7)
  plan.phases.forEach(({frame,label,detail},i)=>{
    const s=document.createElement('i')
    s.style.width=100*((plan.phases[i+1]?.frame??run.total)-frame)/run.total+'%'
    segments.append(s)
    for(const el of [menu,list]){
      const b=document.createElement('button')
      b.className='phase'
      b.innerHTML='<span class="num">'+(i+1)+'</span><b>'+label+'</b><time>'+time(frame,true)+'</time><span class="explain">'+detail+'</span>'
      b.onclick=()=>{if($('chapters').open)$('chapters').close();chapter(i)}
      el.append(b)
    }
  })
  $('seek').max=run.total
  say('duration','/ '+time(run.total,true))
  $('extract').hidden=plan.id!=='slip'||extended
  $('again').hidden=!extended
  list.scrollTop=0
  phase=-1
}
function phaseAt(n){
  const ps=plan.phases
  let i=ps.length-1
  while(i>0&&ps[i].frame>n)i--
  return i
}
function notice(i){
  const p=plan.phases[i]
  if(!p||phase===i)return
  phase=i
  say('order',(i+1)+' / '+plan.phases.length)
  say('label',p.label);say('detail',p.detail)
  say('stepTitle',(i+1)+'　'+p.label)
  for(const el of [$('stepList'),$('menu')]){
    Array.from(el.children).forEach((b,j)=>{
      b.setAttribute('aria-current',String(i===j))
      b.classList.toggle('past',j<i)
    })
  }
  keepInView()
}
function keepInView(){
  const list=$('stepList'),el=list.children[phase]
  if(!el||!list.clientHeight)return
  const a=el.offsetTop,b=a+el.offsetHeight
  if(a<list.scrollTop)list.scrollTop=a
  else if(b>list.scrollTop+list.clientHeight)list.scrollTop=min(a,b-list.clientHeight+4)
}
function layout(){
  const finished=$('finished')
  finished.classList.remove('hide')
  const el=$('choose'),eng=$('english')
  const range=document.createRange()
  range.selectNodeContents(eng)
  const x=max(el.getBoundingClientRect().right,range.getBoundingClientRect().right)
  if(x+10>finished.getBoundingClientRect().left)finished.classList.add('hide')
  keepInView()
}
function pairLayout(){
  const show=paired()
  if(show&&!other){
    try{other=new TieCamera.Graphics(rear,.97)}
    catch(e){pair=false;pairOffline=true;return pairLayout()}
  }
  if(show&&other.lens.plan!==plan)other.use(plan)
  $('opposite').hidden=!show
  $('duo').disabled=!!trial||pairOffline
  if(pairOffline)$('duo').title='此设备暂时无法开启第二个 WebGL 画面'
  press('duo',show)
  article.classList.toggle('paired',show)
  article.classList.toggle('labels',!solo&&!embed&&(marks||strain))
  const bare=solo||embed
  const ratio=(article.clientWidth-(bare?0:72))/max(50,article.clientHeight-(bare?0:105))
  const tall=['figure-loop','cow','prusik','clove','constrictor'].includes(plan.id)
  article.classList.toggle('stacked',show&&ratio<(tall?.73:1.36))
}
function pairToggle(){
  if(trial||pairOffline)return
  pair=!pair
  cancelDrag();flip=null
  lens.shift=[0,0];lens.zoom=1
  measure();wake(true)
}
function measure(){
  pairLayout()
  const w=$('space').clientWidth,h=$('space').clientHeight
  if(!(w&&h))return
  const d=min(2.1,window.devicePixelRatio||1)
  if(w!==st.w||h!==st.h||$('guide').width!==round(w*d)){
    st.resize(w,h,d)
    $('guide').width=round(w*d);$('guide').height=round(h*d)
    ctx.setTransform(d,0,0,d,0,0)
    dirty=true
  }
  if(paired()){
    const w=$('opposite').clientWidth,h=$('opposite').clientHeight
    if(w&&h&&(w!==other.st.w||h!==other.st.h||$('tips').width!==round(w*d))){
      other.st.resize(w,h,d)
      $('tips').width=round(w*d);$('tips').height=round(h*d)
      tips.setTransform(d,0,0,d,0,0)
      dirty=true
    }
  }
  layout();wake()
}
function paintRepeat(){
  const title=['播完停住','单结循环','二十结连播'][repeat]
  press('loop',repeat!==0)
  $('loop').title=title+'，点击切换为'+['单结循环','二十结连播','播完停住'][repeat]
  $('loop').setAttribute('aria-label',$('loop').title)
  $('loop').querySelector('small').textContent=['','1','20'][repeat]
}
function controls(){
  const end=goal===run.total
  icon('play',playing?'pause':end?'reset':'play',playing?'暂停　空格':end?'重新播放　空格':'播放　空格')
  icon('hold',running?'pause':'play',running?'暂停试验　空格':'继续试验　空格')
  $('prev').disabled=!goal
  $('next').disabled=end
  press('one',until!==null)
  $('one').title=until!==null?'继续播完　S':'只播这一步　S'
  press('autoCam',mode==='auto')
  press('fullCam',mode==='all')
  $('gripLegend').hidden=!marks
  $('scale').hidden=!strain
  press('gravity',gravity)
  press('weight',weighted)
  $('weight').hidden=!!trial
  const file=weighted?'自重数据.csv':'打结数据.csv'
  if($('checks').download!==file){
    $('checks').href=asset(file)
    $('checks').download=file
  }
  say('checks',weighted?'自重检查数据 ↓':'20 结检查数据 ↓')
  press('marks',marks);press('strain',strain)
  st.uniforms.heat.value=+strain
  $('lab').hidden=!trial
  document.body.classList.toggle('trial',!!trial)
  $('release').disabled=goal!==cursor
  pairLayout()
  paintRepeat()
}
function change(key,{play=autoplay,at=0,extract=false}={}){
  const id=knot(key)
  if(trial)back()
  cancelDrag()
  item=FiberBook.find(id)
  extended=id==='slip'&&extract
  plan=TiePlans.make(id)
  plan.weighted=weighted
  if(extended)TiePlans.slipTrial(plan)
  run=new Tying(plan)
  graphics.use(plan)
  cursor=0;busy=0;flip=null;until=null
  goal=min(run.total,max(0,round(at)||0))
  playing=play
  last=0;carry=0;endTime=0;dirty=true
  for(const b of $('grid').children)b.setAttribute('aria-current',String(b.dataset.id===item.id))
  document.title=item.name+'的打结过程 · 线的走法'
  say('name',item.name);say('english',item.en);say('number',item.num);say('type',item.type)
  if(!window.FiberPocket)document.querySelector('a.brand').href='start.html#'+id
  $('model').href='index.html#'+id
  for(const a of ['source','finished','atlas','fallback'])$(a).href='atlas.html#'+id
  $('finished').querySelector('img').src=thumb(id)
  clockList()
  notice(phaseAt(goal))
  controls();details();measure()
  wake()
}
function weightToggle(){
  if(trial)return
  const camera={zoom:lens.zoom,spin:lens.spin,shift:lens.shift.slice()},stop=until
  weighted=!weighted
  change(item.id,{play:playing,at:goal,extract:extended})
  Object.assign(lens,camera)
  until=stop
  controls();wake(true)
}
function updateHash(id,replace=false){
  if(location.hash==='#'+id)return
  try{
    if(replace)history.replaceState(null,'','#'+id)
    else history.pushState(null,'','#'+id)
  }catch(e){location.hash=id}
}
function choose(key,playlist=false){
  const id=knot(key)
  updateHash(id,playlist)
  change(id,{play:playlist||autoplay})
}
function adjacent(dir,playlist=false){
  choose(ids[(ids.indexOf(item.id)+ids.length+dir)%ids.length],playlist)
}
function extract(){
  if(extended||plan.id!=='slip')return
  if(trial)back()
  const next=run.total
  extended=true
  TiePlans.slipTrial(plan)
  run.total=round(plan.seconds/STEP)
  lens.keys=TieCamera.shots(plan)
  clockList()
  seek(next,true)
}
function seek(frame,resume=false,limit=null){
  if(trial)back()
  goal=min(run.total,max(0,round(frame)||0))
  playing=resume;until=limit
  last=0;carry=0;endTime=0;dirty=true
  if(goal<=run.sim.steps){cursor=goal;busy=0}
  else if(!busy)busy=performance.now()
  notice(phaseAt(goal))
  controls();wake()
}
function chapter(i){
  if(i<0)i=0
  seek(plan.phases[i]?.frame??run.total)
}
function single(){
  if(trial)return
  if(until!==null){until=null;controls();return}
  const i=goal===run.total?0:phaseAt(goal)
  seek(plan.phases[i].frame,true,plan.phases[i+1]?.frame??run.total)
}
function toggle(){
  if(trial)running=!running
  else if(!playing&&goal===run.total)return seek(0,true)
  else playing=!playing
  last=0;endTime=0;controls();wake()
}
function begin(retry=false){
  if(goal!==cursor)return
  const was=trial?.sim.material.friction,origin=trial?.camera
  cancelDrag();flip=null
  trial=new TieTrial.Trial(run,cursor)
  trial.factor=+gravity
  const mu=retry&&was!==undefined?was:trial.sim.material.friction
  $('friction').value=String(mu);friction()
  running=true;playing=false;until=null
  lens.lock=null
  if(origin)trial.camera=origin
  else{
    trial.camera={shift:lens.shift.slice(),zoom:lens.zoom,spin:lens.spin}
    lens.shift=[0,0];lens.zoom=1
  }
  last=0;carry=0;dirty=true
  controls();details();wake()
}
function back(){
  if(!trial)return
  cancelDrag();flip=null
  if(trial.camera)Object.assign(lens,trial.camera)
  lens.lock=null
  trial=null;running=false;last=0;carry=0
  dirty=true;controls();details();wake()
}
function friction(){
  const n=+$('friction').value
  say('mu',n.toFixed(2))
  if(trial)trial.sim.material.friction=n
}
function snapshot(){
  return trial?{...trial.solver.current,p:trial.sim.p}:run.frames[cursor]
}
function goldLabel(){
  if(trial)return trial.hold?'试拉位置':'深色为持点'
  if(item.id==='slip')return cursor>1440?'牵动短尾':'跟随绳湾'
  if(item.id==='cow')return '跟随双尾'
  if(item.id==='prusik')return '跟随闭环'
  if(item.id==='butterfly')return '跟随绳湾'
  return '跟随绳尾'
}
function markers(f,view,ctx){
  const {st,lens}=view
  ctx.clearRect(0,0,st.w,st.h)
  const gs=view.signals(f,trial)
  const points=[],v=new THREE.Vector3(),p=f.p
  for(let j=0;j<gs.count;j++){
    const g=gs.all[j]
    if(g.role!==3&&!marks&&!trial)continue
    const {a,u,role}=g
    const x=p[a]*u+p[a+3]*g.v,y=p[a+1]*u+p[a+4]*g.v,z=p[a+2]*u+p[a+5]*g.v
    const [px,py]=st.project(v.set(x,y,z))
    const rad=st.w<560?14:18
    const h0=st.h<365?43:st.w<570?53:76
    const x0=rad+3,x1=st.w-(st.w<650?65:min(st.w*.09+36,149)),y0=h0+rad*.47,y1=st.h-(st.h<370?35:51)
    const out=px<x0||px>x1||py<y0||py>y1
    if(!paired()&&out&&g.role===3&&!trial&&!lens.spin&&lens.zoom===1&&lens.shift.every(v=>!v)&&mode==='auto'){
      const cx=(x0+x1)*.5,cy=(y0+y1)*.5,dx=px-cx,dy=py-cy
      const t=min((x1-x0)*.5/(abs(dx)||.01),(y1-y0)*.5/(abs(dy)||.01))
      if(t<.97&&t>0&&(px<10||px>st.w-10||py<9||py>st.h-9||px>x1+rad)){
        points.push({px:cx+t*dx,py:cy+t*dy,role:3,arrow:Math.atan2(dy,dx),weight:1})
        continue
      }
    }
    if(px<-18||px>st.w+18||py<-18||py>st.h+18)continue
    if(points.some(pt=>pt.role===role&&hypot(px-pt.px,py-pt.py)<2.2))continue
    points.push({px,py,role,weight:g.weight,hidden:TieCamera.occluded(st,x,y,z,g,f)})
  }
  const small=st.w<540,k=small?.82:1
  const gold=points.some(p=>p.role===3)
  if(view===graphics){
    $('key').hidden=!gold&&!trial
    say('marker',points.some(x=>x.arrow!==undefined)?'工作端在画外':goldLabel())
    document.querySelector('#key i').style.background=gold?'#e89120':'#204d46'
  }
  for(const {px,py,role,weight,hidden,arrow} of points.sort((a,b)=>a.role-b.role)){
    const color=role===3?'#f5a32a':role===0?'#287b77':'#174740'
    const size=role===3?6.6:role?5:3.6
    ctx.save()
    ctx.translate(px,py);ctx.scale(k,k)
    ctx.globalAlpha=weight
    if(arrow!==undefined){
      ctx.rotate(arrow)
      ctx.beginPath()
      ctx.moveTo(10,0);ctx.lineTo(-8,-8);ctx.lineTo(-4,0);ctx.lineTo(-8,8);ctx.closePath()
      ctx.lineJoin='round';ctx.lineWidth=3.6;ctx.strokeStyle='#fffcf0';ctx.stroke()
      ctx.fillStyle='#e48a16';ctx.fill()
      ctx.restore()
      continue
    }
    ctx.beginPath()
    ctx.arc(0,0,size,0,2*PI)
    ctx.shadowColor='#2818024a';ctx.shadowBlur=3;ctx.shadowOffsetY=1.5
    if(!hidden&&role){
      ctx.fillStyle=color;ctx.fill()
      ctx.shadowColor='transparent'
      ctx.lineWidth=2.1;ctx.strokeStyle='#fffef3';ctx.stroke()
    }else{
      if(hidden)ctx.setLineDash(role===3?[4.32,2.59]:[2.08,1.52])
      ctx.lineWidth=role===3?3.9:2.85;ctx.strokeStyle='#fffdf1';ctx.stroke()
      ctx.shadowColor='transparent'
      ctx.lineWidth=role===3?2:1.3;ctx.strokeStyle=role===3?'#d97801':color;ctx.stroke()
    }
    if(role===3&&!hidden){
      ctx.lineWidth=1
      ctx.beginPath();ctx.arc(0,0,size+3.8,0,PI*2)
      ctx.strokeStyle='#e88b18cd';ctx.stroke()
    }
    ctx.restore()
  }
}
function hud(f){
  notice(phaseAt(goal))
  const ratio=goal/run.total
  timeline.style.setProperty('--p',ratio*100+'%')
  $('seek').value=goal
  const tm=time(goal,true)
  say('elapsed',tm)
  $('seek').setAttribute('aria-valuetext',plan.phases[phase].label+' '+tm)
  $('prev').disabled=goal===0;$('next').disabled=goal===run.total
  $('release').disabled=goal!==cursor
  say('length',percent(f.length/run.length-1,2,true))
  say('peak',percent(f.peak))
  if(strain)$('scale').querySelector('output').textContent='±'+percent(st.uniforms.magnitude.value,1)
  markers(f,graphics,ctx)
  if(paired())markers(f,other,tips)
}
function draw(){
  const f=snapshot(),bare=embed||solo||film
  const settings={bare:bare||paired(),reduced:reduced&&!flag('play'),trial}
  graphics.render(f,mode,settings)
  if(paired()){
    const b=other.lens
    b.zoom=lens.zoom;b.spin=lens.spin;b.keys=lens.keys
    b.shift=[-lens.shift[0],lens.shift[1]]
    other.st.uniforms.heat.value=st.uniforms.heat.value
    other.render(f,mode,{...settings,rear:true})
  }
  if(!bare)hud(f)
  dirty=false
  ready=goal===cursor
  return f
}
function wake(repaint=false){
  if(repaint)dirty=true
  if(!animation&&!hidden)animation=requestAnimationFrame(tick)
}
// 空闲时先算出后面的少量帧，保证在移动设备上仍然能边看边拖。
let warming=false
function ahead(){
  if(warming||trial||hidden||run.sim.steps===run.total||!window.requestIdleCallback)return
  warming=true
  requestIdleCallback(slot=>{
    warming=false
    if(trial||hidden||run.sim.steps>=run.total)return
    const stop=performance.now()+min(5,max(0,slot.timeRemaining()-1))
    while(run.sim.steps<run.total&&performance.now()<stop)run.step()
    ahead()
  },{timeout:360})
}
function tick(now){
  animation=0
  const dt=last?max(0,min(.115,(now-last)*.001)):0
  last=now
  if(flip){
    const v=clamp((now-flip.start)/520)
    lens.spin=[flip.yaw+PI*TiePhysics.smooth(v),flip.pitch]
    if(v===1)flip=null
    dirty=true
  }
  if(!open&&!scrub){
    if(trial){
      if(running||trial.hold){
        carry=min(16,carry+dt/STEP)
        const t=performance.now()
        while(carry>=1&&performance.now()-t<13){trial.step();carry--;dirty=true}
      }
    }else if(playing&&goal===cursor){
      if(until!==null&&cursor>=until){
        playing=false;until=null;controls()
      }else if(cursor===run.total){
        if(!repeat){playing=false;controls()}
        else if(!endTime)endTime=now
        else if(now-endTime>1350){
          if(repeat===2)adjacent(1,true)
          else seek(0,true)
        }
      }else{
        carry+=dt*rate/STEP
        const delta=round(carry)
        goal=min(until??run.total,cursor+delta)
        carry-=delta
      }
    }
  }
  if(!trial&&cursor!==goal){
    const start=performance.now(),shown=cursor
    if(!busy)busy=start
    const budget=goal-run.sim.steps>60?24:13
    while(run.sim.steps<goal&&performance.now()-start<budget)run.step()
    if(run.sim.steps>=goal||goal-cursor<38||playing&&goal-cursor<60)cursor=min(run.sim.steps,goal)
    if(cursor===goal)busy=0
    // 跳转远处时，只有进度变化。等目标帧算完再上传绳身和阴影。
    if(shown!==cursor)dirty=true
  }
  $('working').hidden=!busy||performance.now()-busy<180
  if(!$('working').hidden)say('working','计算到 '+time(goal,true)+'　'+round(100*run.sim.steps/goal)+'%')
  if(dirty)draw()
  ahead()
  if(flip||cursor!==goal||!open&&!scrub&&(playing||trial&&(running||trial.hold)))wake()
  else last=0
}
function reset(which=mode){
  mode=which;flip=null;lens.reset()
  controls();wake(true)
}
function turn(){
  if(reduced)lens.spin=[st.yaw+PI,st.pitch]
  else flip={start:performance.now(),yaw:st.yaw,pitch:st.pitch}
  wake(true)
}
function zoomBy(f,x=st.w*.5,y=st.h*.5,dx=0,dy=0){
  const before=lens.zoom,z=min(8,max(.28,before*f)),k=z/before
  const [a,b]=lens.shift
  lens.zoom=z
  lens.shift=[a*k+(x-st.w*.5)*(1-k)+dx,b*k+(y-st.h*.5)*(1-k)+dy]
  wake(true)
}
function only(){
  if(embed)return
  solo=!solo;document.body.classList.toggle('solo',solo)
  $('exit').hidden=!solo;measure();wake(true)
}
function cancelDrag(){
  trial?.drop();lens.lock=null
  for(const i of pointers.keys())for(const node of [canvas,rear])if(node.hasPointerCapture(i))node.releasePointerCapture(i)
  pointers.clear()
}
function position(e){
  const box=e.currentTarget.getBoundingClientRect()
  const u=(e.clientX-box.left)/box.width
  return [(e.currentTarget===rear?1-u:u)*st.w,(e.clientY-box.top)/box.height*st.h]
}
for(const node of [canvas,rear]){
node.onpointerdown=e=>{
  if(e.button!==0&&e.button!==1&&e.button!==2)return
  e.preventDefault()
  node.setPointerCapture(e.pointerId)
  const [x,y]=position(e)
  const p={x,y,pan:e.shiftKey||e.button!==0}
  pointers.set(e.pointerId,p)
  flip=null
  if(pointers.size>1){
    trial?.drop();lens.lock=null
    for(const p of pointers.values()){p.hold=null;p.pan=true}
  }else if(trial&&!p.pan){
    const h=st.pick(x,y,e.pointerType==='touch'?18:9)
    if(h&&trial.grab(h.i,h.origin)){
      p.hold=h;p.ox=h.x-x;p.oy=h.y-y
      lens.lock={center:lens.center.clone(),scale:lens.fit}
    }
  }
  wake(true)
}
node.onpointermove=e=>{
  const p=pointers.get(e.pointerId)
  if(!p)return
  const [x,y]=position(e),dx=x-p.x,dy=y-p.y
  if(pointers.size>1){
    const other=[...pointers.values()].find(n=>n!==p)
    const a=hypot(other.x-p.x,other.y-p.y),b=hypot(other.x-x,other.y-y)
    zoomBy(a>3&&b>3?b/a:1,(other.x+p.x)*.5,(other.y+p.y)*.5,.5*dx,.5*dy)
  }else if(p.hold&&trial){
    trial.grab(p.hold.i,st.unproject(x+p.ox,y+p.oy,p.hold.depth))
    wake()
  }else if(p.pan||e.shiftKey){
    lens.shift[0]+=dx;lens.shift[1]+=dy
  }else{
    const speed=(node===rear?-3.7:3.7)/min(st.w,st.h)
    const [yaw,pitch]=lens.spin||[st.yaw,st.pitch]
    lens.spin=[yaw+speed*dx,pitch+speed*dy]
  }
  p.x=x;p.y=y;wake(true)
}
node.onlostpointercapture=node.onpointercancel=node.onpointerup=e=>{
  const p=pointers.get(e.pointerId)
  if(!p)return
  pointers.delete(e.pointerId)
  if(trial&&p.hold){trial.drop();lens.lock=null;trial.solver.input(trial.sim.steps);wake(true)}
  if(node.hasPointerCapture(e.pointerId))node.releasePointerCapture(e.pointerId)
}
node.ondblclick=()=>reset()
node.oncontextmenu=e=>e.preventDefault()
node.addEventListener('wheel',e=>{
  e.preventDefault()
  zoomBy(Math.exp(-max(-240,min(240,e.deltaY*(e.deltaMode?16:1)))*.0013),...position(e))
},{passive:false})
}
function help(id){
  open=$(id)
  open.showModal()
  if(id==='picker')$('grid').querySelector('[aria-current=true]').scrollIntoView({block:'nearest'})
  if(id==='chapters')$('menu').children[phase].scrollIntoView({block:'nearest'})
  if(id==='help')open.scrollTop=0
}
document.querySelectorAll('dialog').forEach(d=>{
  d.querySelector('.modalTitle button').onclick=()=>d.close()
  d.onclick=e=>{
    if(e.target!==d)return
    const r=d.getBoundingClientRect()
    if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)d.close()
  }
  d.onclose=()=>{if(open===d)open=null;last=0;wake(true)}
})
window.FiberPocket?.bind(()=>{
  if(open)open.close()
  help('plates')
})
$('download').onclick=()=>{
  const r=run,name=item.num+'-'+item.name+(weighted?'-自重':''),phases=plan.phases.slice()
  $('download').disabled=true
  function save(){
    const start=performance.now()
    while(r.sim.steps<r.total&&performance.now()-start<22)r.step()
    if(r.sim.steps<r.total){
      say('download','计算中 '+round(100*r.sim.steps/r.total)+'%')
      return requestAnimationFrame(save)
    }
    const rows=['步,时间（秒）,动作,总长（场景单位）,总长变化（%）,段长最大绝对偏差（%）,最大单步位移（直径）,抓点数,向下加速度（场景单位每平方秒）']
    let i=0
    for(const f of r.frames){
      if(phases[i+1]?.frame<=f.step)i++
      rows.push([f.step,(f.step*STEP).toFixed(6),phases[i].label,f.length.toFixed(7),((f.length/r.length-1)*100).toFixed(7),(f.peak*100).toFixed(7),f.shift.toFixed(6),f.count,r.sim.gravity.toFixed(7)].join(','))
    }
    const link=document.createElement('a')
    const url=URL.createObjectURL(new Blob(['\uFEFF'+rows.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}))
    link.href=url;link.download=name+'-打结过程.csv';link.click()
    setTimeout(()=>URL.revokeObjectURL(url),30000)
    $('download').disabled=false;say('download','本次演示 CSV ↓')
  }
  save()
}
$('catalog').onclick=$('choose').onclick=()=>help('picker')
$('outline').onclick=()=>help('chapters')
$('about').onclick=$('meter').onclick=()=>help('help')
$('prior').onclick=()=>adjacent(-1)
$('nextKnot').onclick=()=>adjacent(1)
$('autoCam').onclick=()=>reset('auto')
$('fullCam').onclick=()=>reset('all')
$('reset').onclick=()=>reset()
$('reverse').onclick=turn
$('duo').onclick=pairToggle
$('weight').onclick=weightToggle
$('zoomIn').onclick=()=>zoomBy(1.25)
$('zoomOut').onclick=()=>zoomBy(.8)
$('marks').onclick=()=>{marks=!marks;controls();wake(true)}
$('strain').onclick=()=>{strain=!strain;controls();wake(true)}
$('solo').onclick=$('exit').onclick=only
$('prev').onclick=()=>chapter(phase-1)
$('next').onclick=()=>chapter(phase+1)
$('one').onclick=single
$('play').onclick=$('hold').onclick=toggle
$('loop').onclick=()=>{repeat=(repeat+1)%3;paintRepeat()}
$('start').onclick=()=>seek(0,true)
$('speed').onchange=()=>{rate=+$('speed').value}
$('release').onclick=()=>begin()
$('retry').onclick=()=>begin(true)
$('return').onclick=back
$('gravity').onclick=()=>{gravity=!gravity;if(trial)trial.factor=+gravity;controls()}
$('friction').oninput=friction
$('extract').onclick=extract
$('again').onclick=()=>change('slip',{play:true})
$('seek').onpointerdown=()=>{scrub=true}
$('seek').oninput=e=>seek(+e.target.value)
$('seek').onpointermove=e=>{
  const b=bar.getBoundingClientRect(),u=clamp((e.clientX-b.x)/b.width),k=round(run.total*u)
  const el=$('preview')
  el.hidden=false
  el.textContent=time(k,true)+'　'+plan.phases[phaseAt(k)].label
  el.style.left=min(innerWidth-b.x-el.offsetWidth-10,max(10-b.x,b.width*u-el.offsetWidth*.5))+'px'
}
$('seek').onpointerleave=()=>{$('preview').hidden=true}
function done(e){
  if(scrub){
    scrub=false;last=0;wake(true)
    if(e.pointerType==='touch')$('preview').hidden=true
  }
}
window.addEventListener('pointerup',done)
window.addEventListener('pointercancel',done)
function keydown(e){
  if(open||e.altKey||e.metaKey||e.ctrlKey)return
  if(e.target.matches('select, input:not(#seek)')||e.target.matches('a')&&e.key===' ')return
  const key=e.key.toLowerCase()
  if(key===' ')toggle()
  else if(key==='escape'&&solo)only()
  else if(key==='escape'&&trial)back()
  else if(key==='r')reset()
  else if(key==='f')turn()
  else if(key==='b')pairToggle()
  else if(key==='w')weightToggle()
  else if(key==='m')only()
  else if(key==='g')$('marks').click()
  else if(key==='h')$('strain').click()
  else if(key==='l')trial?back():begin()
  else if(key==='+'||key==='=')zoomBy(1.25)
  else if(key==='-')zoomBy(.8)
  else if(trial)return
  else if(key==='s')single()
  else if(key==='home')seek(0)
  else if(key==='end')seek(run.total)
  else if(key==='arrowleft'||key==='arrowright'){
    const d=key==='arrowleft'?-1:1
    if(e.shiftKey)seek(goal+d)
    else chapter(phase+d)
  }else return
  e.preventDefault()
}
document.addEventListener('keydown',keydown)
document.addEventListener('visibilitychange',()=>{
  hidden=document.hidden;last=0
  if(hidden)cancelDrag()
  else wake(true)
})
addEventListener('hashchange',()=>{
  const id=fromURL()
  if(id!==item.id)change(id,{extract:flag('release')})
})
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();$('failure').hidden=false})
canvas.addEventListener('webglcontextrestored',()=>{$('failure').hidden=true;wake(true)})
rear.addEventListener('webglcontextlost',e=>{
  e.preventDefault()
  pairOffline=true;pair=false;measure();wake(true)
})
rear.addEventListener('webglcontextrestored',()=>{
  pairOffline=false;$('duo').title='同时观察正反面　B'
  measure();wake(true)
})
new ResizeObserver(measure).observe($('space'))
addEventListener('resize',measure)
swatches()
if(param.has('speed')){
  const s=+param.get('speed')
  const opt=Array.from($('speed').options).find(o=>+o.value===s)
  if(opt){$('speed').value=opt.value;rate=s}
}
change(fromURL(),{at:param.has('t')?Number(param.get('t'))/STEP:flag('still')?Infinity:0,extract:flag('release'),play:autoplay})
// 可复现实验用整步读取与页面共用同一条缓存。截图不使用墙钟时间。
window.__tying={
  get ready(){return ready&&!dirty&&cursor===goal},
  get stage(){return phase},
  get frame(){return cursor},
  get goal(){return goal},
  get run(){return run},
  get plan(){return plan},
  get trial(){return trial},
  get playing(){return trial?running:playing},
  get graphics(){return graphics},
  get studio(){return st},
  get pair(){return paired()?other:null},
  get weighted(){return weighted},
  get mode(){return mode},
  get repeat(){return repeat},
  get rate(){return rate},
  get current(){return snapshot()},
  select:(k,opts={})=>change(k,{play:false,...opts}),
  seek:(step)=>{if(trial)back();run.seek(step);seek(step);return draw()},
  bare:v=>{film=!!v;wake(true)},
  draw,begin,back,toggle,extract,chapter,measure
}
document.documentElement.dataset.tying='1'
})()
