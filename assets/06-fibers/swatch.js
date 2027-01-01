/* global Swatch, FiberStudio, FiberDynamics, THREE, SwatchExport */
(function(){
'use strict'
const S=Swatch,$=id=>document.getElementById(id),{min,max,round,floor,hypot,PI,cos,abs}=Math
const clamp=(x,a,b)=>min(b,max(a,x))
const args=new URLSearchParams(location.search),embed=args.get('embed')==='1'
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
const canvas=$('swatch'),grid=$('grid'),board=$('board'),stage=$('stage')
const set=(el,x)=>el.setAttribute('aria-pressed',String(!!x))
const symbol=(id,key)=>$(id).querySelector('use').setAttribute('href','#'+key)
const term=type=>type==='K'?'下针':'上针'
const buttons=[],rows=[],undo=[],redo=[]
let q=S.open(location.hash),row=0,focus=-1,displayed,materials,byCell=[],paint=null,fx=null,walk=null
let raf=0,last=0,changed=false,startUp=false,studio,dirtyFrame=false,flipView=false
try{
  studio=new FiberStudio(canvas,clamp(+args.get('quality')||.94,.6,1.25))
}catch(e){
  $('error').hidden=false
  $('error').textContent='无法启动 WebGL 2。请检查硬件加速，或打开 atlas.html 查看固定花样。'
  throw e
}
function control(title,kind,fn){
  const b=document.createElement('button')
  b.type='button';b.title=title;b.className=kind;b.setAttribute('aria-label',title)
  b.onclick=fn
  return b
}
for(const n of S.sizes)for(const key of ['cols','rows'])$(key).add(new Option(n+(key==='cols'?' 针':' 行'),String(n)))
for(const [id,name] of S.patterns)$('preset').add(new Option(name,id))
const custom=new Option('自画花样','custom');custom.disabled=true;$('preset').add(custom)
for(const [i,[label,color]] of S.dyes.entries()){
  const b=control(label,'dye',()=>apply({...q,dye:i}))
  b.style.backgroundColor=color
  $('dyes').appendChild(b)
}
function url(){
  const encoded=S.encode(q)
  if(location.hash==='#'+encoded)return
  try{history.replaceState(null,'','#'+encoded)}catch{}
}
function canUndo(){
  $('undoBtn').disabled=!undo.length
  $('redoBtn').disabled=!redo.length
}
function record(before){
  if(S.encode(before)===S.encode(q))return
  undo.push(before);if(undo.length>96)undo.shift()
  redo.length=0;canUndo();url()
}
function travel(from,to){
  if(!from.length)return
  endPaint();to.push(q)
  const prev=from.pop()
  apply(prev,false)
  url()
}
function apply(next,save=true){
  endPaint()
  if(!S.valid(next))return
  const prev=q
  const resize=q.cols!==next.cols||q.rows!==next.rows
  q=next
  row=min(row,q.rows-1)
  focus=-1
  if(resize)buildGrid()
  if(save)record(prev)
  refresh()
  rebuild()
}
function resizeBoard(){
  const area=$('draftArea')
  if(!area.clientHeight||!area.clientWidth)return
  const aspect=clamp(88*(q.cols+1.96)/(area.clientWidth*q.rows),.91,1.29)
  const dx=min(area.clientWidth/(q.cols+1.96),area.clientHeight/(q.rows*aspect))
  board.style.setProperty('--ratio',aspect)
  board.style.setProperty('--unit',dx+'px')
}
function buildGrid(){
  const cols=q.cols,h=q.rows
  board.style.setProperty('--cols',cols);board.style.setProperty('--rows',h)
  grid.replaceChildren();$('left').replaceChildren();$('right').replaceChildren()
  buttons.length=0;rows.length=0
  for(let j=h-1;j>=0;j--){
    const onLeft=j%2
    const link=control('查看第 '+(j+1)+' 行','row',()=>goRow(j,true))
    link.textContent=j+1;link.style.gridRow=h-j;rows[j]=link
    $(onLeft?'left':'right').append(link)
    for(let x=0;x<cols;x++){
      const i=j*cols+x
      const b=control('','cell',e=>{
        if(e.detail!==0)return
        const target=q.cells[i]==='K'?'P':'K'
        apply(S.put(q,x,j,target));choose(i)
      })
      b.dataset.x=x;b.dataset.y=j;b.dataset.index=i
      b.setAttribute('tabindex',x===cols-1&&!j?'0':'-1')
      buttons[i]=b;grid.append(b)
    }
  }
  resizeBoard()
}
function cell(i){
  const b=buttons[i],y=floor(i/q.cols),x=i%q.cols
  const title='正面图第 '+(y+1)+' 行，从右数第 '+(q.cols-x)+' 格 · '+term(q.cells[i])
  b.setAttribute('aria-label',title);b.title=title
  set(b,q.cells[i]==='P')
}
function head(){
  const label=S.label(q)
  $('title').textContent=label
  $('dimensions').textContent=q.cols+' 针 × '+q.rows+' 行'
  $('preset').value=S.patterns.find(p=>p[1]===label)?.[0]||'custom'
  $('cols').value=q.cols;$('rows').value=q.rows
  document.title=label+' · 小样织图 · 线的走法'
  document.body.style.setProperty('--tone',S.dyes[q.dye][1])
  document.body.style.setProperty('--symbol',q.dye>=5?'#203b35':'#fffced')
  Array.from($('dyes').children).forEach((el,i)=>set(el,i===q.dye))
}
function refresh(){
  head()
  buttons.forEach((_,i)=>cell(i));canUndo()
  materials=S.knitMap(q)
  markRow()
}
function markRow(){
  const v=S.pass(q,row)
  for(const [j,el] of rows.entries())set(el,j===row)
  $('which').textContent='第 '+(row+1)+' 行'
  $('dir').textContent=(v.face?'正面  ':'反面  ')+v.arrow
  $('earlier').disabled=!row
  $('later').disabled=row===q.rows-1
  $('work').textContent=(v.face?'从右向左':'从左向右，已互换上下针')+' · 实际针法'
  let start=0
  $('hands').replaceChildren(...v.groups.map(({work,count})=>{
    const el=document.createElement('span')
    el.textContent=count+(work==='K'?'下':'上')
    el.className=work==='P'?'p':'k'
    el.dataset.start=start;el.dataset.end=start+=count
    return el
  }))
  markFocus()
}
function markFocus(){
  if(!materials)return
  const a=focus===-1?null:materials.ordered[materials.positions[focus]]
  const at=a?a.order-1:-1
  for(const b of $('hands').children)b.classList.toggle('active',at>=+b.dataset.start&&at<+b.dataset.end)
  buttons.forEach((b,i)=>{
    b.classList.toggle('em',focus===i&&!!walk)
    b.classList.toggle('selected',i===focus&&!walk)
  })
  if(a){
    $('tip').textContent=paint?'松手后重建织片':'第 '+a.order+' 针 · '+term(a.work)
    $('action').href='loom.html#'+(a.work==='K'?'knit':'purl')
  }else{
    $('tip').textContent='拖纱线试拉，拖空白处旋转'
    $('action').href='loom.html#knit'
  }
  dirtyFrame=true;invalidate()
}
function choose(i){
  if(i>=0&&floor(i/q.cols)!==row){
    row=floor(i/q.cols);focus=i;markRow()
  }else{focus=i;markFocus()}
}
function goRow(j,follow=false){
  stopWalk()
  row=clamp(j,0,q.rows-1);focus=-1;markRow()
  if(follow)startWalk()
}
$('undoBtn').onclick=()=>travel(undo,redo)
$('redoBtn').onclick=()=>travel(redo,undo)
$('cols').onchange=$('rows').onchange=()=>apply(S.size(q,+$('cols').value,+$('rows').value))
for(const key of ['mirror','invert'])$(key).onclick=()=>apply(S.transform(q,key))
$('preset').onchange=()=>apply(S.preset($('preset').value,q.cols,q.rows,q.dye))
$('earlier').onclick=()=>goRow(row-1,true)
$('later').onclick=()=>goRow(row+1,true)
function locationInGrid(e){
  const r=grid.getBoundingClientRect()
  return {x:floor((e.clientX-r.x)*q.cols/r.width),y:q.rows-1-floor((e.clientY-r.y)*q.rows/r.height)}
}
function paintCell(x,y){
  if(x<0||x>=q.cols||y<0||y>=q.rows)return
  const q0=q
  q=S.put(q,x,y,paint.next)
  if(q0===q)return
  const i=y*q.cols+x
  cell(i)
  materials=S.knitMap(q)
  focus=i;row=y;markRow()
}
function endPaint(){
  if(!paint)return
  const prev=paint.prev
  paint=null
  record(prev);head()
  if(q!==prev)rebuild();else markFocus()
}
grid.addEventListener('pointerdown',e=>{
  if(e.button>0||paint)return
  e.preventDefault()
  const {x,y}=locationInGrid(e),i=y*q.cols+x
  if(x<0||x>=q.cols||y<0||y>=q.rows)return
  stopWalk()
  paint={pid:e.pointerId,prev:q,next:q.cells[i]==='P'?'K':'P',x,y}
  grid.setPointerCapture(e.pointerId)
  paintCell(x,y)
})
grid.addEventListener('pointermove',e=>{
  if(!paint||e.pointerId!==paint.pid)return
  const {x,y}=locationInGrid(e)
  if(x===paint.x&&y===paint.y)return
  const dx=x-paint.x,dy=y-paint.y,n=max(abs(dx),abs(dy))
  for(let k=1;k<=n;k++)paintCell(round(paint.x+dx*k/n),round(paint.y+dy*k/n))
  paint.x=x;paint.y=y
})
for(const name of ['pointerup','pointercancel','lostpointercapture'])grid.addEventListener(name,e=>{
  if(e.pointerId===paint?.pid)endPaint()
})
grid.addEventListener('keydown',e=>{
  if(!e.target.matches('.cell'))return
  let {x,y}=e.target.dataset
  x=+x;y=+y
  switch(e.code){
    case 'ArrowLeft':x--;break
    case 'ArrowRight':x++;break
    case 'ArrowDown':y--;break
    case 'ArrowUp':y++;break
    default:return
  }
  e.preventDefault()
  const i=clamp(y,0,q.rows-1)*q.cols+clamp(x,0,q.cols-1)
  e.target.tabIndex=-1;buttons[i].tabIndex=0;buttons[i].focus()
  stopWalk();choose(i)
})
function drawFocus(){
  if(embed)return
  const el=$('focus')
  if(focus<0||paint||!byCell[focus]){el.hidden=true;return}
  const st=byCell[focus],p=studio.sim.p
  const pt=i=>new THREE.Vector3().fromArray(p,3*i)
  const v=walk?studio.fibers.onPath(0,studio.uniforms.trace.value):pt(st.i).lerp(pt(st.legs[0]).lerp(pt(st.legs[1]),.5),.53)
  const [x,y]=studio.project(v)
  el.hidden=false
  el.style.left=x+'px';el.style.top=y+'px'
}
function fit(){
  const w=stage.clientWidth,h=stage.clientHeight
  if(!w||!h)return
  studio.fill=embed?.94:w<540?.8:.867
  studio.resize(w,h,min(devicePixelRatio||1,2,2112/max(w,h)))
  invalidate()
}
function rebuild(){
  stopWalk()
  endInteraction()
  const prior=startUp?{x:studio.yaw,y:studio.pitch,z:studio.zoom,pan:studio.pan.slice()}:null
  const sim=new FiberDynamics.Simulation(S.make(q))
  const heat=studio.uniforms.heat.value
  studio.use('swatch',sim)
  studio.uniforms.heat.value=heat
  if(prior){
    studio.yaw=prior.x;studio.pitch=prior.y
    studio.zoom=prior.z;studio.pan=prior.pan;studio.setView()
  }
  if(+$('pull').value)sim.setLoad(+$('pull').value/100,0)
  displayed=q
  byCell=[]
  for(const st of sim.model.knit.stitches)byCell[st.j*q.cols+st.c]=st
  if(!startUp)fit()
  startUp=true;changed=true;updateView();markFocus();invalidate()
}
function updateView(){
  set($('front'),!flipView)
  set($('back'),flipView)
}
function invalidate(){
  if(!raf&&!document.hidden)raf=requestAnimationFrame(tick)
}
function tick(now){
  raf=0
  if(!startUp||!stage.clientWidth||!stage.clientHeight)return
  const dt=last?clamp((now-last)*.001,0,.082):0
  last=now
  if(fx){
    const f=clamp((now-fx.at)/475,0,1),v=.5-.5*cos(f*PI)
    studio.yaw=fx.y+fx.delta*v;studio.pitch=fx.p*(1-v)
    studio.setView()
    if(f===1)fx=null
  }
  if(walk){
    // 新动画可能在当前帧的回调队列里创建，首帧的时间戳会早于点击。
    const f=clamp((now-walk.at)/(q.cols*455),0,1)
    const ix=min(q.cols-1,floor(f*q.cols))
    const pos=walk.ratios[ix],next=walk.ratios[ix+1]
    studio.uniforms.trace.value=pos+(next-pos)*(f*q.cols-ix)
    const i=materials.ordered[q.cols*row+ix].i
    if(i!==focus)choose(i)
    studio.dirty=true
    if(f>=1&&now-walk.at>=q.cols*455+470)stopWalk()
  }
  const moved=studio.sim.advance(dt)
  if(changed||studio.dirty||moved){
    studio.render(moved||changed)
    if(studio.uniforms.heat.value)$('peak').textContent='应变峰值 '+(studio.peak*100).toFixed(2)+'%'
    changed=false
  }
  drawFocus();dirtyFrame=false
  if(!studio.sim.sleeping||walk||fx)invalidate()
}
function setSide(back){
  fx=null
  const goal=back?PI:0
  const d=goal-studio.yaw,delta=Math.atan2(Math.sin(d),cos(d))
  flipView=back;updateView()
  if(reduce){studio.yaw=goal;studio.pitch=0;studio.setView()}
  else fx={at:performance.now(),delta,p:studio.pitch,y:studio.yaw}
  invalidate()
}
function stress(b){
  studio.uniforms.heat.value=b?1:0
  $('peak').hidden=!b;set($('stress'),b)
  studio.dirty=true;invalidate()
}
function home(){
  fx=null;endInteraction();stopWalk()
  flipView=false;updateView()
  studio.sim.reset();studio.resetCamera()
  $('pull').value=0;$('amount').textContent='0%'
  focus=-1;markFocus();stress(false)
  changed=true;invalidate()
}
function stopWalk(){
  if(!walk)return
  walk=null;studio.uniforms.strand.value=-1;studio.uniforms.trace.value=1
  studio.dirty=true;markFocus()
  $('walk').lastElementChild.textContent='走这一行'
  $('walk').title='按行走线';$('walk').setAttribute('aria-label','按行走线')
  symbol('walk','play');set($('walk'),false);invalidate()
}
function startWalk(){
  if(paint||q!==displayed)return
  stress(false)
  const {initialArc:a,total}=studio.fibers.lines[0]
  const list=studio.form.knit.stitches.slice(row*q.cols,(row+1)*q.cols)
  const ratios=list.map((p,i)=>i?(a[list[i-1].legs[1]]+a[p.legs[0]])/(2*total):a[max(0,p.legs[0]-4)]/total)
  ratios.push(a[min(a.length-1,list.at(-1).legs[1]+4)]/total)
  walk={at:performance.now(),ratios}
  studio.uniforms.strand.value=0;studio.uniforms.trace.value=ratios[0]
  symbol('walk','pause');$('walk').lastElementChild.textContent='停下走线';set($('walk'),true)
  $('walk').title='停止走线';$('walk').setAttribute('aria-label','停止走线')
  choose(materials.ordered[row*q.cols].i)
}
$('walk').onclick=()=>walk?stopWalk():startWalk()
$('pull').oninput=()=>{
  $('amount').textContent=$('pull').value+'%'
  studio.sim.setLoad(+$('pull').value/100,0)
  invalidate()
}
$('front').onclick=()=>setSide(false)
$('back').onclick=()=>setSide(true)
$('stress').onclick=()=>{stopWalk();stress(!studio.uniforms.heat.value)}
$('reset').onclick=home
const pointers=new Map()
let action=null
function endInteraction(){
  if(studio.sim?.grab)studio.sim.release()
  pointers.clear();action=null;invalidate()
}
function zoom(d){
  studio.zoom=clamp(studio.zoom*d,.56,5);studio.setView();invalidate()
}
$('closer').onclick=()=>zoom(1.23)
$('farther').onclick=()=>zoom(1/1.23)
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(-clamp(e.deltaY,-200,200)*.0016))},{passive:false})
canvas.oncontextmenu=e=>e.preventDefault()
function where(e){
  const r=canvas.getBoundingClientRect()
  return {x:e.clientX-r.left,y:e.clientY-r.top}
}
function pair(){
  const [a,b]=pointers.values()
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:max(1,hypot(a.x-b.x,a.y-b.y))}
}
function pan(x,y){
  studio.pan[0]+=x;studio.pan[1]+=y;studio.setView();invalidate()
}
canvas.addEventListener('pointerdown',e=>{
  if(pointers.size>=2||!studio.sim)return
  const {x,y}=where(e)
  canvas.setPointerCapture(e.pointerId)
  fx=null;pointers.set(e.pointerId,{x,y});stopWalk()
  if(pointers.size===2){
    if(studio.sim.grab)studio.sim.release()
    action={type:'pinch',moved:true}
    return
  }
  const shift=e.shiftKey||e.button!==0,hit=!shift&&studio.pick(x,y,e.pointerType==='touch'?8:4)
  action={type:shift?'pan':hit?'pull':'turn',x,y,hit,moved:false}
})
canvas.addEventListener('pointermove',e=>{
  const {x,y}=where(e),p=pointers.get(e.pointerId)
  if(!p){
    if(!action&&e.pointerType==='mouse')canvas.classList.toggle('near',!!studio.pick(x,y,4))
    return
  }
  const a=action,dx=x-p.x,dy=y-p.y
  if(!a||!a.moved&&hypot(x-a.x,y-a.y)<(e.pointerType==='touch'?5:2))return
  a.moved=true
  const before=pointers.size===2?pair():null
  p.x=x;p.y=y
  if(before){const now=pair();zoom(now.d/before.d);pan(now.x-before.x,now.y-before.y)}
  else if(a.type==='pan')pan(dx,dy)
  else if(a.type==='pull'){
    const h=a.hit
    studio.sim.pull(h.i,studio.unproject(x+h.x-a.x,y+h.y-a.y,h.depth))
    invalidate()
  }else if(a.type==='turn'){
    const speed=3.83/min(studio.w,studio.h)
    studio.yaw+=dx*speed;studio.pitch=clamp(studio.pitch+dy*speed,-1.54,1.54)
    studio.setView();flipView=cos(studio.yaw)<0;updateView();invalidate()
  }
})
function end(e){
  if(!pointers.has(e.pointerId))return
  pointers.delete(e.pointerId)
  if(pointers.size)return
  if(action&&!action.moved&&e.type==='pointerup'){
    if(action.hit){
      const i=action.hit.i
      const distance=s=>i<s.legs[0]?s.legs[0]-i:i>s.legs[1]?i-s.legs[1]:0
      const q=studio.form.knit.stitches.reduce((a,b)=>distance(a)<=distance(b)?a:b)
      choose(q.j*displayed.cols+q.c)
    }else choose(-1)
  }
  endInteraction()
}
for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,end)
function expand(mode){
  const on=!document.body.classList.contains(mode)
  document.body.classList.remove('editorOnly','viewOnly')
  if(on)document.body.classList.add(mode)
  const edit=on&&mode==='editorOnly',view=on&&mode==='viewOnly'
  symbol('expand',edit?'minus':'plus');set($('expand'),edit)
  symbol('expandView',view?'minus':'cube');set($('expandView'),view)
  $('expand').title=edit?'收起织图':'放大织图'
  $('expand').setAttribute('aria-label',$('expand').title)
  $('expandView').title=view?'收起试片区域':'放大试片区域'
  $('expandView').setAttribute('aria-label',$('expandView').title)
  resizeBoard();fit()
}
$('expand').onclick=()=>expand('editorOnly')
$('expandView').onclick=()=>expand('viewOnly')
$('help').onclick=()=>{
  endPaint()
  $('recipe').value=S.encode(q);$('status').textContent=''
  $('notes').showModal();$('notes').scrollTop=0
}
$('recipe').onclick=()=>$('recipe').select()
$('applyCode').onclick=()=>{
  const decoded=S.decode($('recipe').value.trim())
  if(!decoded){$('status').textContent='这个图样码无法读入。请核对针数、行数、颜色和末段字符。';return}
  apply(decoded);$('notes').close()
}
$('closeNotes').onclick=()=>$('notes').close()
$('notes').addEventListener('click',e=>{
  const r=$('notes').getBoundingClientRect()
  if(e.target===$('notes')&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))$('notes').close()
})
$('save').onclick=()=>{
  endPaint();stopWalk()
  const a=document.createElement('a')
  a.download='小样织图-'+S.label(q)+'-'+q.cols+'针'+q.rows+'行.png'
  try{
    a.href=SwatchExport.render(q).toDataURL('image/png')
    a.click()
  }catch(e){
    $('error').textContent='当前设备无法导出织图，请先从说明中复制图样码。'
    $('error').hidden=false
    setTimeout(()=>$('error').hidden=true,4500)
    throw e
  }
}
window.addEventListener('keydown',e=>{
  if($('notes').open||e.target.matches('input,select,textarea'))return
  if((e.ctrlKey||e.metaKey)&&['KeyZ','KeyY'].includes(e.code)){
    e.preventDefault()
    const redo=e.shiftKey||e.code==='KeyY'
    $(redo?'redoBtn':'undoBtn').click()
  }else if(!e.altKey&&!e.ctrlKey&&!e.metaKey){
    if(e.code==='KeyF')setSide(!flipView)
    if(e.code==='KeyR')home()
    if(e.code==='Escape'){
      if(document.body.classList.contains('viewOnly'))expand('viewOnly')
      else if(document.body.classList.contains('editorOnly'))expand('editorOnly')
      else {stopWalk();choose(-1)}
    }
  }
})
window.addEventListener('hashchange',()=>apply(S.open(location.hash)))
const portrait=matchMedia('(max-width:700px) and (orientation:portrait),(max-width:900px) and (orientation:portrait)')
portrait.addEventListener('change',()=>{
  if(document.body.classList.contains('editorOnly'))expand('editorOnly')
  if(document.body.classList.contains('viewOnly'))expand('viewOnly')
})
new ResizeObserver(resizeBoard).observe($('draftArea'))
new ResizeObserver(fit).observe(stage)
document.addEventListener('visibilitychange',()=>{last=0;if(!document.hidden)invalidate()})
window.addEventListener('resize',()=>{resizeBoard();fit()})
window.__swatch={
  get ready(){return startUp&&(!stage.clientWidth||!dirtyFrame&&!changed)},
  get sample(){return q},get code(){return S.encode(q)},get step(){return row},
  get focus(){return focus},get walk(){return !!walk},get rendered(){return displayed},
  get hand(){return S.pass(q,row)},studio,apply,goRow,home,choose
}
buildGrid();refresh();rebuild()
if(args.get('back')==='1')setSide(true)
if(+args.get('row')>0)goRow(+args.get('row')-1,args.get('trace')==='1')
})()