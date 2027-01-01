/* global FiberBook, FiberStudio */
;(()=>{
'use strict'
const $=id=>document.getElementById(id)
const {items,groups,find}=FiberBook
const picks=['carrick','french','five-flat','twill','stockinette','single-crochet','ply-three']
const canvas=$('canvas'),frame=$('stage'),deck=$('families')
let it,studio,back=false,pointer=null,request=0
const picture=()=>{ $('flat').src='views/'+it.id+(back?'-back':'-front')+'.webp';$('flat').alt=it.name+(back?'反面':'正面') }
const show=()=>{
  request=0
  studio.setView()
  studio.render()
}
function queue(){
  if(!request)request=requestAnimationFrame(show)
}
function resize(){
  if(!studio)return
  const w=frame.clientWidth,h=frame.clientHeight
  if(w<1||h<1)return
  if(request)cancelAnimationFrame(request)
  studio.resize(w,h,Math.min(devicePixelRatio,2));show()
}
function turn(flip){
  if(!it)return
  back=flip
  $('flip').setAttribute('aria-pressed',String(back))
  if(!studio)return picture()
  studio.resetCamera()
  if(back)studio.yaw+=Math.PI
  queue()
}
function select(item,write=true){
  it=item
  const {id,n,num,name,group,type}=it
  picks[group]=id
  for(const el of deck.children)el.setAttribute('aria-pressed',String(+el.dataset.group===group))
  $('num').textContent=num
  $('kind').textContent=groups[group]+'　/　'+type
  $('name').textContent=name
  $('en').textContent=it.en
  $('atlas').href='atlas.html#'+id
  $('play').href='index.html#'+id
  $('open').href=$('item').href=(studio?'index':'atlas')+'.html#'+id
  $('swatch').href='swatch.html#'+(n>=51&&n<=55?id:'diamond')
  $('tie').href='tie.html#'+(n<=20?id:'overhand')
  $('draw').href='draw.html?play=1'+(n<=4?'&a='+id:'')
  $('loom').href=(it.motion&&it.motion!=='tuck'&&it.motion!=='miss')?'loom.html#'+it.motion:
    'loom.html?courses=2&edge=1&measure=1#'+(it.motion||'tuck')
  $('loom').querySelector('small').textContent=it.motion==='tuck'||it.motion==='miss'?'同一根线折返，接织两行':
    group===6?'改一改捻向，观察线股怎样抱合':group===5?'看钩上的线弯怎样穿过旧圈':'看针尖带线穿圈，也能撤针重算'
  if(write&&location.hash!=='#'+id)history.replaceState(null,'','#'+id)
  if(studio)studio.use(id)
  turn(false)
}
function cycle(step){select(items[(it.n-1+step+items.length)%items.length])}
for(const [g,name] of groups.entries()){
  const b=document.createElement('button'),count=items.filter(i=>i.group===g).length
  b.dataset.group=g
  b.innerHTML=name+'<sup>'+count+'</sup>'
  b.setAttribute('aria-label',name+'，'+count+' 件')
  b.onclick=()=>select(find(picks[g]))
  deck.append(b)
}
$('prev').onclick=()=>cycle(-1)
$('next').onclick=()=>cycle(1)
$('flip').onclick=()=>turn(!back)
addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.key.toLowerCase()
  if(k==='arrowright'||k==='arrowleft')cycle(k==='arrowright'?1:-1)
  else if(k==='f')turn(!back)
  else if(k==='r')turn(false)
  else if(/^[1-7]$/.test(k))select(find(picks[+k-1]))
  else return
  e.preventDefault()
})
addEventListener('hashchange',()=>{const item=find(location.hash.slice(1));if(item)select(item,false)})
function fallback(){
  studio=null
  canvas.hidden=true;$('flat').hidden=false
  $('tip').textContent='图册预览 · 可翻面'
  $('open').firstChild.nodeValue='看图册'
}
if(canvas.getContext('webgl2',{alpha:true,preserveDrawingBuffer:true,powerPreference:'high-performance'})){
  try{
    studio=new FiberStudio(canvas)
    studio.fill=.92
  }catch{fallback()}
}else fallback()
canvas.onpointerdown=e=>{
  if(pointer||e.button!==0||!studio)return
  pointer={id:e.pointerId,x:e.clientX,y:e.clientY,a:studio.yaw,b:studio.pitch}
  canvas.setPointerCapture(e.pointerId)
}
canvas.onpointermove=e=>{
  if(pointer?.id!==e.pointerId)return
  const q=4.6/Math.max(260,Math.min(frame.clientWidth,frame.clientHeight))
  studio.yaw=pointer.a+(e.clientX-pointer.x)*q
  studio.pitch=Math.max(-1.5,Math.min(1.5,pointer.b+(e.clientY-pointer.y)*q))
  queue()
}
canvas.onlostpointercapture=e=>{if(pointer?.id===e.pointerId)pointer=null}
canvas.ondblclick=()=>turn(false)
select(find(location.hash.slice(1))||find('stockinette'),false)
if(studio){
  resize()
  new ResizeObserver(resize).observe(frame)
}
window.__desk={ready:true,select:key=>select(find(key)),get item(){return it},get studio(){return studio},get back(){return back}}
})()