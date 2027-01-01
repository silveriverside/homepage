/* global FiberBook, FiberFormation, FormationGraphics, FiberCourses, THREE, TiePhysics */
(function(){
'use strict'
const F=FiberFormation,{STEP}=TiePhysics
const {abs,hypot,min,max,round,PI}=Math
const $=q=>document.getElementById(q),all=s=>Array.from(document.querySelectorAll(s))
const args=new URLSearchParams(location.search),embed=args.get('embed')==='1'
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const auto=args.get('play')==='1'||!(args.has('t')||args.has('still')||args.has('paused')||reduced.matches)
const two=x=>String(x).padStart(2,'0')
const pressed=(el,t)=>el.setAttribute('aria-pressed',String(!!t))
const current=(el,t)=>el.setAttribute('aria-current',String(!!t))
const clamp=(x,a,b)=>min(b,max(a,x))
const goTo=key=>F.lesson(String(key||'').replace(/^#/,''))
const timeLabel=step=>(step*STEP).toFixed(2)
const flag=(name,defaultOn=false)=>args.has(name)?args.get(name)!=='0':defaultOn
const canvas=$('view'),second=$('second'),stage=$('stage'),cursor=$('cursor'),bar=$('elapsed')
let g
try{
  g=new FormationGraphics(canvas,clamp(+args.get('quality')||.93,.56,1.22))
}catch(e){
  $('error').hidden=false
  $('error').textContent='当前浏览器未能启动 WebGL 2。请检查硬件加速，或打开同目录的 atlas.html 看正反面图册。'
  throw e
}
const ctx=second.getContext('2d',{alpha:true})
const options={tools:flag('tools',true),grips:flag('grips'),measure:flag('measure'),strain:flag('strain'),repeatOn:flag('loop',embed)}
const lang={tool:'有针',remove:'撤针',both:'并排看'}
let lesson,plan,tool,remove,mode='tool',k=0,goal=0,phase=-1
let playing=false,dirty=false,raf=0,last=0,fraction=0,busySince=0,didDraw=false
let selectedSpeed=1,settings={},listButtons=[],shotCount=0,guideResume=false
function button(label,name,fn){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.className=name;b.onclick=fn
  return b
}
function choices(where){
  const wrap=$(where)
  F.groups.forEach((group,i)=>{
    const box=document.createElement('div'),title=document.createElement('h3')
    box.className='group';title.textContent=group;box.append(title)
    for(const q of F.lessons.filter(l=>l.group===i)){
      const b=button(q.name,'item',()=>{
        if($('list').open){guideResume=false;$('list').close()}
        if(q===lesson){seek(0);play(true);return}
        if(plan.bed&&q.group===4)changeMiddle(q)
        else load(q,{view:mode,play:!reduced.matches||playing})
      })
      const it=document.createElement('i')
      it.textContent=two(q.number)
      b.prepend(it);b.dataset.lesson=q.id;b.title=q.en
      box.append(b);listButtons.push(b)
    }
    wrap.append(box)
  })
}
choices('choices');choices('miniList')
function buildGuide(){
  const sample=FiberBook.find(lesson.sample)
  const {name,evidence,notes}=lesson
  $('guideTitle').textContent=name
  $('paper').hidden=!plan.bed
  $('intro').textContent=plan.second?
    (plan.hold?lesson.id==='miss'?'第一行的中针没有接红纱。蓝纱要穿的是更早留下的旧圈。':'中针的红色悬弧先和旧圈一起挂住。第二行，蓝纱的同一个线弯要穿过这两层。':'第一行的三个红圈都没有离开求解器。第二行把蓝纱从这三个圈里带出来。')+
    (plan.edge?' 红、金、蓝是同一根工作纱，金色标出了右侧的片边。第二行从右往左织。两处夹点让回弯保持松弛，便于看清走线。':
      ' 两行分别用一段连续的纱，蓝纱从开头就在等候。点「同纱折返」改用一根线往返。')+
    '第一行完成后用柔性夹点整理织片，短铜杆近似托纱边。动作经过放大，织片转位和牵拉从简。':notes
  $('evidence').textContent=evidence[0]+' ↗';$('evidence').href=evidence[1]
  $('pair').textContent='对照 '+sample.num+' · '+sample.name
  $('chart').href=$('chartGuide').href='swatch.html'+(sample.n>=51&&sample.n<=55?'#'+sample.id:'')
  document.querySelector('a.brand').href='start.html#'+sample.id
  $('model').href='index.html#'+sample.id
  $('atlas').href=$('pair').href='atlas.html#'+sample.id
  $('sequence').replaceChildren(...plan.phases.map((q,i)=>{
    const li=document.createElement('li'),b=button(q.detail,'',()=>{guideResume=false;$('guide').close();jump(i)})
    const label=document.createElement('b')
    label.textContent=q.label;b.prepend(label);li.append(b);return li
  }))
  $('explain').textContent=plan.second?
    '中间一针的三个选项控制第一行。第二行的三枚针都成圈。换行前数红纱穿过的旧圈，换行后数蓝纱穿过的圈口。集圈时穿过四个圈口，只产生三个新圈。「撤针」保留第一行，从第二行升针前撤去全部三枚针。两边的送纱、夹持和托纱边相同。':
    plan.bed?
    '任一时刻切换中间一针，比较三种行程。两侧针按同一轨迹运动，端点送纱量按三针的行程计算。穿点统计穿去又穿回的一对交点。「中钩」在针舌闭合时，测量有哪些线段穿过钩口。撤去三枚针后仍保留托纱边界，按原端点轨迹复算。':
    plan.gateCount?
    '「针具」只管可见性。「撤针」从第一帧移走针具，仍按同一组夹点轨迹送线。「并排看」在同一时刻和视角显示两次计算。程序用一条虚线把截开的旧圈闭合，数工作纱从圈口穿去又穿回的成对交点。金圈标出交点。这是局部判据，不能保证整个织片的结构。':
    lesson.id==='draft'?'搭接量取四对纤维束内端沿竖轴的平均交叠距离，以展示单位计。转数指转盘转过的角度。':
    plan.turns?'转数取转盘的角度。实绕读取两根纱同一进度处的相对方位，沿纱线累加。从上向下读，正面的斜线与字母 S 或 Z 的中段同向。':
    lesson.id==='bind'?'在本动作中，青圈张成的面被红圈两条腿分别穿过。金圈标出两个穿点，观察它们怎样留在下方。':
    '读数显示正在施力的夹点数。起针时，针尖插入以后，转圈用的夹点会松开。绕加针的线只在两端受到牵引。'
}
function buildTrack(){
  $('chapters').replaceChildren()
  $('ticks').replaceChildren()
  cursor.max=tool.total
  for(const [i,q] of plan.phases.entries()){
    const b=button(q.label,'',()=>jump(i));b.title=timeLabel(q.frame)+' 秒 · '+q.detail
    $('chapters').append(b)
    if(i){
      const dot=document.createElement('i')
      dot.style.left=100*q.frame/tool.total+'%'
      $('ticks').append(dot)
    }
  }
}
function load(it,opts={}){
  const change=it!==lesson
  lesson=it
  if(change)settings={}
  const {direction=0,turns=0}=opts
  if(direction)settings.direction=direction
  if(turns)settings.turns=turns
  const prior=!change||plan?.bed&&it.group===4?[g.yaw,g.pitch,g.zoom,g.pan]:null
  const follow=lesson.group===4&&(opts.edge||(+opts.courses===2)||(opts.courses===undefined&&!!plan?.second))
  const edge=follow&&(opts.edge??(opts.courses===undefined&&!!plan?.edge))
  plan=follow?FiberCourses.make(lesson.id,{edge}):F.make(lesson.id,settings)
  tool=F.start(plan)
  remove=plan.gateCount?F.start(plan,{noNeedle:true}):null
  g.use(plan)
  if(prior)[g.yaw,g.pitch,g.zoom,g.pan]=prior
  const title=F.groups[it.group]+' · '+it.name
  document.title=title+' · 线的走法'
  $('seq').textContent=two(it.number)
  $('name').textContent=it.name
  $('en').textContent=it.en
  $('compare').hidden=!plan.gateCount
  $('middle').hidden=!plan.bed
  $('returnYarn').hidden=!plan.bed
  pressed($('returnYarn'),!!edge)
  $('returnYarn').title=edge?'换回两段独立工作纱':'用一根工作纱沿右边折返，再从右向左接织'
  $('continueKnit').textContent=follow?'回到单行':'另纱接织'
  $('continueKnit').title=follow?'只看第一行':'保留已形成的线圈，由蓝纱再织一行'
  $('middle').querySelector('span').textContent=follow?'首行中针':'中间一针'
  document.querySelector('[data-view="remove"]').title=follow?'仅在第二行撤去针具，从头复算':'去掉针具，保留夹持与送线行程，从头复算'
  document.querySelector('main').classList.toggle('continuing',follow)
  document.querySelector('main').classList.toggle('withBed',!!plan.bed)
  all('[data-mid]').forEach(el=>pressed(el,it.id===el.dataset.mid))
  $('spin').hidden=!plan.turns
  $('tools').lastElementChild.textContent=plan.turns?'转盘':'针具'
  $('turns').hidden=it.id==='draft'
  if(plan.turns){
    $('turns').value=abs(plan.turns)
    all('[data-dir]').forEach(el=>pressed(el,+el.dataset.dir===Math.sign(plan.turns)))
  }
  $('measure').hidden=!(plan.gateCount||it.id==='bind')
  const el=listButtons.find(b=>b.dataset.lesson===it.id)
  for(const b of listButtons)current(b,b.dataset.lesson===it.id)
  if(el)el.scrollIntoView({block:'nearest'})
  buildGuide();buildTrack();legend()
  k=0;phase=-1;didDraw=false;fraction=0
  goal=clamp(round((opts.t||0)/STEP),0,tool.total)
  mode='tool';view(opts.view||'tool',false)
  play(!!opts.play)
  if(change&&location.hash!=='#'+it.id)address()
  update(0)
  render()
}
function address(){
  const params=new URLSearchParams(location.search)
  params.delete('t');params.delete('compare');params.delete('direction');params.delete('turns')
  if(plan.second)params.set('courses','2')
  else params.delete('courses')
  if(plan.edge)params.set('edge','1')
  else params.delete('edge')
  if(mode!=='tool')params.set('compare',mode)
  if(plan.turns){
    params.set('direction',Math.sign(plan.turns))
    if(lesson.id!=='draft')params.set('turns',abs(plan.turns))
  }
  const dest=location.pathname+(params.size?'?'+params:'')+'#'+lesson.id
  try{history.replaceState(null,'',dest)}catch{}
}
function view(next,remember=true){
  mode=remove&&Object.hasOwn(lang,next)?next:'tool'
  all('[data-view]').forEach(b=>pressed(b,b.dataset.view===mode))
  stage.dataset.split=String(mode==='both')
  stage.classList.toggle('removed',mode==='remove')
  $('b').hidden=mode!=='both'
  $('tools').disabled=mode==='remove'&&!plan.bed
  $('a').querySelector('.badge').hidden=mode==='tool'
  phase=-1;sectionLayout()
  if(remember)address()
  fit();drawLater()
}
function fit(){
  const el=$('a'),w=el.clientWidth,h=el.clientHeight
  if(!w||!h||!plan)return
  const dpr=min(devicePixelRatio||1,2,2100/max(w,h))
  if(g.st.w===w&&g.st.h===h&&canvas.width===round(dpr*w))return
  g.resize(w,h,dpr)
  second.width=canvas.width;second.height=canvas.height
  drawLater()
}
function drawLater(){dirty=true;schedule()}
function schedule(){if(!raf&&!document.hidden)raf=requestAnimationFrame(tick)}
function play(v){
  if(v&&k===tool.total&&goal===k){goal=0;fraction=0}
  playing=v;last=0
  const replay=!v&&k===tool.total&&goal===k
  const el=$('playback')
  el.querySelector('use').setAttribute('href',v?'#pause':replay?'#ic-reset':'#play')
  el.title=v?'暂停':replay?'重放':'播放';el.setAttribute('aria-label',el.title)
  drawLater()
}
function seek(j,pause=true){
  goal=clamp(round(j)||0,0,tool.total);fraction=0
  if(pause)play(false)
  cursor.value=goal;drawLater()
}
function currentPhase(t){
  let i=0
  while(i+1<plan.phases.length&&plan.phases[i+1].frame<=t)i++
  return i
}
function jump(i){seek(i>=plan.phases.length?tool.total:plan.phases[max(0,i)].frame)}
function update(j){
  const ix=currentPhase(j)
  if(phase!==ix){
    phase=ix
    const q=plan.phases[ix]
    $('chapter').textContent=two(ix+1)+' / '+two(plan.phases.length)
    $('stepName').textContent=q.label
    const off=mode==='remove'&&(!plan.secondStep||j>=plan.secondStep)
    $('detail').textContent=off?'已撤去针具，送线与持点维持原行程。观察工作纱能否独自穿过旧圈。':q.detail
    for(const [i,el] of Array.from($('chapters').children).entries()){
      if(plan.second)el.hidden=(i>=6)!==(ix>=6)
      current(el,i===ix)
    }
  }
  $('prev').disabled=j===0
  $('next').disabled=j===tool.total
  $('time').textContent=timeLabel(j)+' / '+timeLabel(tool.total)+' s'
  bar.style.width=j*100/tool.total+'%'
  cursor.value=goal
  cursor.setAttribute('aria-valuetext',timeLabel(j)+' 秒，'+plan.phases[phase].label)
}
// 取穿过钩头对称面的线段，直接按交点绘制截面。色圆的半径取线芯半径，斜穿时不画椭圆。
function sectionLayout(){
  const ok=!embed&&mode==='tool'&&(plan.bed||lesson.id==='needle'||lesson.id.startsWith('hook'))
  const open=ok&&(showSection??(plan.bed&&innerWidth>1100&&innerHeight>629))
  $('sectionToggle').hidden=!ok||open
  $('sectionBox').hidden=!open
  stage.classList.toggle('showCut',!!open)
  $('sectionTitle').textContent=plan.bed?'中针侧剖':'钩口侧剖'
}
let showSection=args.has('cut')?flag('cut'):null
function showCross(value){showSection=value;sectionLayout();fit();drawLater()}
$('sectionToggle').onclick=()=>showCross(true)
$('hideSection').onclick=()=>showCross(false)
function section(frame){
  if($('sectionBox').hidden)return
  const {p}=frame,state=g.state,surface=$('sectionView'),pen=surface.getContext('2d')
  const bars=state.tools.filter(q=>['hook','latch','pivot'].includes(q.id)&&abs(q.points[0][0])<.25)
  const hook=bars.find(q=>q.id==='hook'),hasLatch=bars.some(q=>q.id==='latch')
  const top=max(...hook.points.map(p=>p[1])),scale=hasLatch?132:147
  const cx=surface.width*.535,cy=61
  const X=z=>cx+scale*z,Y=y=>cy+scale*(top-y)
  const h=surface.height
  pen.clearRect(0,0,surface.width,h)
  pen.lineCap='round';pen.lineJoin='round'
  function circle(x,y,r,color,edge){
    pen.beginPath();pen.arc(x,y,r,0,PI*2);pen.fillStyle=color;pen.fill()
    if(edge){pen.lineWidth=2.2;pen.strokeStyle=edge;pen.stroke()}
  }
  for(const part of bars){
    if(part.id==='pivot'){
      circle(X(part.points[0][2]),Y(part.points[0][1]),part.r*scale,'#684427','#efc791')
      continue
    }
    pen.beginPath()
    part.points.forEach((p,i)=>pen[i?'lineTo':'moveTo'](X(p[2]),Y(p[1])))
    pen.lineWidth=2*scale*part.r
    pen.strokeStyle=part.color;pen.stroke()
  }
  const names=[]
  for(const row of plan.parts||plan.model.lines){
    for(let i=row.start*3;i<3*(row.stop-1);i+=3){
      if((p[i]<0)===(p[i+3]<0))continue
      const t=-p[i]/(p[i+3]-p[i])
      const z=p[i+2]+t*(p[i+5]-p[i+2]),y=p[i+1]+t*(p[i+4]-p[i+1])
      const x=X(z),v=Y(y)
      if(x<0||v<0||x>surface.width||v>h)continue
      const r=row.r*scale
      circle(x,v,r,row.color,'#fffdf9')
      circle(x-r*.23,v-r*.25,r*.32,'#ffffff55')
      names.push(row.name)
    }
  }
  const held=hasLatch?F.contents(plan,p,state,plan.bed?1:0):null
  $('sectionTag').textContent=held?'钩内 '+held.reduce((a,b)=>a+b,0)+' 段纱':hasLatch?'针舌打开':names.length?'剖面可见 '+names.length+' 段纱':'线在框外'
}
function intersect(frame){
  if(plan.cuts)return plan.cuts(frame.p,frame.step)
  return lesson.id==='bind'?[F.passages(frame.p,plan.model.lines[0],plan.model.lines[1])]:F.gates(plan,frame.p)
}
function marks(el,frame,cuts){
  const wrap=el.querySelector('.spots')
  let used=0
  function put(x,y,z,kind){
    const [u,v]=g.st.project(new THREE.Vector3(x,y,z))
    const d=wrap.children[used]||document.createElement('i')
    d.className=kind;d.style.left=u+'px';d.style.top=v+'px'
    if(!d.isConnected)wrap.append(d)
    used++
  }
  if(!embed&&options.grips){
    const p=frame.p
    plan.controls({sim:{model:plan.model},add(i,target,alpha,w=1,role=0){
      if(w<.0001)return
      const a=Math.floor(i),r=i-a,b=a*3
      const x=c=>r?p[b+c]*(1-r)+p[b+c+3]*r:p[b+c]
      put(x(0),x(1),x(2),role?'hold':'drive')
    }},frame.step*STEP,g.state)
  }
  if(!embed&&options.measure)for(const row of cuts)for(const q of row)put(q.x,q.y,q.z,'pass')
  while(wrap.children.length>used)wrap.lastElementChild.remove()
}
function legend(){
  const sample=plan.model.lines
  const list=options.strain?[['#287caa','缩短'],['#bc452c','伸长']]:
    options.grips?[['#204d46','持点'],['#ad482c','工作端 / 辅助']]:
    lesson.id==='draft'?[['#d99c53','前束'],['#bc7942','后束']]:
    plan.edge?[['#b44930','去程'],['#d29831','折返'],['#2e5bad','返程']]:sample.map(l=>[l.color,l.name])
  if(options.measure&&!$('measure').hidden)list.push(['#e3af31','穿点'])
  $('colors').replaceChildren(...list.map(([color,name])=>{
    const el=document.createElement('span'),i=document.createElement('i')
    i.style.backgroundColor=color;el.textContent=name;el.prepend(i);return el
  }))
  for(const id in options)pressed($(id),options[id])
}
function reading(frame,cuts,other){
  const {p,step,count}=frame,lines=plan.model.lines
  const turns=plan.turns?abs(g.state.angle/(2*PI)).toFixed(2):''
  if(options.strain)return '应变峰值 '+(frame.peak*100).toFixed(2)+'%'+(other?' / '+(other.peak*100).toFixed(2)+'%':'')
  if(lesson.id==='draft')return '搭接 '+F.overlap(plan,p).toFixed(2)+' · 转盘 '+turns
  if(plan.turns)return '转盘 '+turns+' · 实绕 '+abs(F.angle(p,lines[0],lines[1])).toFixed(2)
  if(plan.second)return (frame.step>=plan.secondStep?(plan.edge?'返程 ':'蓝纱 '):(plan.edge?'去程 ':'红纱 '))+F.pairs(cuts)+' / '+cuts.length+' 圈'
  if(mode==='both')return frame.step===0?'相同送线路径':'同一时刻 · 各自求解'
  if(cuts.length)return '穿过 '+F.pairs(cuts)+' / '+cuts.length+' 圈'
  return '夹持 '+count+' 处'
}
function render(){
  const a=mode==='remove'?remove:tool,b=mode==='both'?remove:null
  const frame=a.frames[k],other=b?.frames[k]
  if(!frame||b&&!other)return
  const cuts=intersect(frame)
  const paint=(el,f,removed,test,peer)=>{
    const wait=removed&&plan.secondStep&&f.step<plan.secondStep
    g.render(f,{tools:options.tools,heat:options.strain,full:!!b,peer,removed:removed&&!wait})
    if(!embed)marks(el,f,test)
    if(mode!=='tool')el.querySelector('.badge').textContent=(wait?'下一行撤针':removed?'撤针':'有针')+' · 穿过 '+F.pairs(test)+' / '+test.length+' 圈'
  }
  if(other){
    paint($('b'),other,true,intersect(other),frame)
    ctx.clearRect(0,0,second.width,second.height);ctx.drawImage(canvas,0,0)
  }
  paint($('a'),frame,a.noNeedle,cuts,other)
  section(frame)
  $('reading').textContent=reading(frame,cuts,other)
  if(plan.bed){
    const inHook=F.contents(plan,frame.p,g.state)
    const off=mode==='remove'&&(!plan.secondStep||k>=plan.secondStep)
    $('caught').textContent=off?'撤针后无钩口':!inHook?'中钩打开':
      plan.second?(inHook[4]?'中钩 · 蓝纱':inHook[1]&&inHook[3]?'中钩 · 旧圈和红纱':inHook[1]?'中钩 · 旧圈':inHook[3]?'中钩 · 红纱':'中钩 · 空'):
      inHook[1]&&inHook[3]?'中钩 · 旧圈和新纱':inHook[1]?'中钩 · 旧圈':inHook[3]?'中钩 · 新纱':'中钩 · 空'
  }
  update(k)
  dirty=false;didDraw=true;shotCount++
}
function tick(now){
  raf=0
  const dt=last?clamp((now-last)*.001,0,.085):0
  last=now
  if(playing&&k===goal){
    if(k===tool.total){
      if(options.repeatOn)goal=0
      else play(false)
    }else{
      fraction+=dt*selectedSpeed/STEP
      const n=Math.floor(fraction)
      fraction-=n
      goal=min(tool.total,goal+n)
    }
  }
  const runs=mode==='tool'?[tool]:mode==='both'?[tool,remove]:[remove]
  const prev=k
  const count=()=>runs.length===2?min(tool.sim.steps,remove.sim.steps):runs[0].sim.steps
  const start=performance.now()
  const budget=playing?13:17
  let n=count()
  // 逐步求到目标。为响应长距离跳转，每帧都把控制权交回浏览器。
  if(n<goal)do{
    for(const run of runs)if(run.sim.steps===n)run.step()
    n=count()
  }while(n<goal&&performance.now()-start<budget)
  if(n>=goal)k=goal
  else if(prev<=n&&playing&&goal-prev<=20)k=n
  if(n<goal&&(!playing||prev>n||goal-prev>20)){
    if(!busySince)busySince=now
    if(now-busySince>125){
      $('working').hidden=false
      $('working').textContent='正在复算 '+round(n*100/max(1,goal))+'%'
    }
  }else{
    busySince=0;$('working').hidden=true
  }
  if(k===tool.total&&k===goal&&!options.repeatOn&&playing)play(false)
  if(prev!==k||dirty){
    if(n>=k)render()
    else if(mode==='both'){
      // 切换到双画面时保留请求时刻，避免两幅画面读到不同时间。
      second.style.visibility='hidden'
    }
  }
  if(n>=k&&second.style.visibility)second.style.visibility=''
  $('computed').style.width=n/tool.total*100+'%'
  if(playing||k!==goal||n<goal||dirty)schedule()
}
function openModal(el){
  guideResume=playing
  play(false)
  el.showModal()
  el.scrollTop=0
  if(el===$('list'))el.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
}
for(const el of all('dialog')){
  el.addEventListener('close',()=>{if(guideResume)play(true);guideResume=false})
  el.querySelector('[data-close]').onclick=()=>el.close()
  el.addEventListener('click',e=>{
    if(e.target!==el)return
    const r=el.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)el.close()
  })
}
$('showList').onclick=()=>openModal($('list'))
$('about').onclick=$('how').onclick=$('reading').onclick=()=>openModal($('guide'))
$('prev').onclick=()=>{
  const j=currentPhase(k)
  jump(k-plan.phases[j].frame>12?j:j-1)
}
$('next').onclick=()=>jump(currentPhase(k)+1)
$('playback').onclick=()=>play(!playing)
cursor.oninput=()=>seek(+cursor.value)
$('rate').onchange=()=>{selectedSpeed=+$('rate').value}
for(const id in options)$(id).onclick=()=>{
  options[id]=!options[id];legend();drawLater()
}
for(const el of all('[data-view]'))el.onclick=()=>view(el.dataset.view)
function changeMiddle(q){
  if(q!==lesson)load(q,{t:goal*STEP,view:mode,play:playing})
}
for(const el of all('[data-mid]'))el.onclick=()=>changeMiddle(F.lesson(el.dataset.mid))
$('returnYarn').onclick=()=>{
  load(lesson,{courses:2,edge:!plan.edge,t:goal*STEP,view:mode,play:!plan.second||playing})
  address()
}
$('continueKnit').onclick=()=>{
  const back=!!plan.second
  const t=back?min(plan.start,goal*STEP):tool.total*STEP
  load(lesson,{courses:back?1:2,view:'tool',t,play:!back})
  address()
}
function respin(opts){
  const t=goal*STEP
  load(lesson,{...opts,t,play:playing})
  address()
}
for(const el of all('[data-dir]'))el.onclick=()=>{if(+el.dataset.dir!==Math.sign(plan.turns))respin({direction:+el.dataset.dir})}
$('turns').onchange=()=>respin({turns:+$('turns').value})
function zoom(x){
  g.zoom=clamp(g.zoom*x,.45,5.6);drawLater()
}
function rotate(x,y){
  g.yaw=(g.yaw??g.shot[0])+x;g.pitch=(g.pitch??g.shot[1])+y;drawLater()
}
$('closer').onclick=()=>zoom(1.28)
$('farther').onclick=()=>zoom(1/1.28)
$('reset').onclick=()=>{g.reset();drawLater()}
$('back').onclick=()=>{
  g.yaw=(g.yaw??g.shot[0])+PI
  g.pitch=-(g.pitch??g.shot[1])
  drawLater()
}
const points=new Map()
function point(){
  const [a,b]=points.values()
  if(!b)return a
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,r:hypot(a.x-b.x,a.y-b.y)}
}
for(const el of [canvas,second]){
  el.addEventListener('pointerdown',e=>{
    el.setPointerCapture(e.pointerId)
    points.set(e.pointerId,{x:e.clientX,y:e.clientY})
  })
  el.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId)||!g.shot)return
    const before=point()
    points.set(e.pointerId,{x:e.clientX,y:e.clientY})
    const after=point(),x=after.x-before.x,y=after.y-before.y
    if(points.size>1||e.shiftKey||e.buttons>1){
      if(before.r>2&&after.r>2)zoom(after.r/before.r)
      g.pan[0]+=x;g.pan[1]+=y;drawLater()
    }else rotate(x*.009,y*.009)
  })
  for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,e=>points.delete(e.pointerId))
  el.oncontextmenu=e=>e.preventDefault()
  el.ondblclick=$('reset').onclick
  el.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-250,250)*.0014))},{passive:false})
}
window.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat&&e.code==='Space'||document.querySelector('dialog[open]'))return
  if(e.target.matches('input,select,textarea')||e.target.closest('button,a')&&['Space','Enter'].includes(e.code))return
  switch(e.code){
    case 'Space':play(!playing);break
    case 'ArrowLeft':seek(goal-(e.shiftKey?1:12));break
    case 'ArrowRight':seek(goal+(e.shiftKey?1:12));break
    case 'Home':seek(0);break
    case 'End':seek(tool.total);break
    case 'KeyR':$('reset').click();break
    case 'KeyF':$('back').click();break
    default:return
  }
  e.preventDefault()
})
window.addEventListener('hashchange',()=>{
  const it=goTo(location.hash)
  if(lesson!==it)load(it,{view:mode,play:auto})
})
document.addEventListener('visibilitychange',()=>{
  last=0
  if(!document.hidden)drawLater()
})
window.addEventListener('resize',()=>{sectionLayout();fit();drawLater()})
new ResizeObserver(fit).observe($('a'))
window.__loom={
  get ready(){return didDraw&&(!tool||k===goal||playing)&&!dirty},
  get id(){return lesson.id},get plan(){return plan},get tool(){return tool},get remove(){return remove},
  get total(){return tool.total},get step(){return k},get playing(){return playing},
  get frame(){return (mode==='remove'?remove:tool).frames[k]},get draws(){return shotCount},
  get mode(){return mode},options,seek,play,view,g,
  select(id,options={}){load(goTo(id),options)},
  // 录制和回归测试时按模拟时间同步渲染，仍走同一个求解器。
  at(j){
    play(false)
    goal=k=clamp(round(j),0,tool.total)
    if(mode!=='remove')tool.seek(k)
    if(mode!=='tool')remove.seek(k)
    render()
  }
}
const rate=args.get('speed')
if(rate&&Array.from($('rate').options).some(o=>+o.value===+rate)){
  const sel=Array.from($('rate').options).find(o=>+o.value===+rate)
  $('rate').value=sel.value;selectedSpeed=+sel.value
}
load(goTo(location.hash),{view:args.get('compare'),t:+args.get('t'),play:auto,
  direction:+args.get('direction'),turns:+args.get('turns'),courses:+args.get('courses'),edge:flag('edge')})
})()