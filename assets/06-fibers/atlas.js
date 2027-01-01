/* global FiberBook */
(function(){
'use strict'
const {items,groups,find}=FiberBook
const $=id=>document.getElementById(id)
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
const web=(url,label)=>'<a href="'+esc(url)+'" rel="noopener noreferrer" referrerpolicy="no-referrer" target="_blank">'+esc(label)+'</a>'
const seq=(it,dir)=>items[(it.n-1+dir+items.length)%items.length]
const padded=n=>String(n).padStart(2,'0')
const link=it=>'index.html#'+it.id
const file=(it,back=false)=>'views/'+it.id+(back?'-back':'-front')+'.webp'
const host='https://silveriverside.github.io/homepage/assets/06-fibers/'
const hosted=it=>host+'#'+it.id
const printing=new URLSearchParams(location.search).get('print')==='1'
const compact=matchMedia('(max-width: 920px)')
let item,slide=0,reverse=false,group=-1
function credit(p){
  return (p.url?web(p.url,p.name.replaceAll('_',' ')):esc(p.name))+' · '+esc(p.by)+' · '+
    (p.terms?web(p.terms,p.license):esc(p.license))
}
function imageInfo(it,k){
  if(k<2)return {src:file(it,k===1),description:'模型'+(k?'背面':'正面'),by:it.name+' · '+(k?'背面':'正面')+' · Three.js 模型渲染'}
  const p=it.photos[k-2]
  return {src:p.src,description:'参考图 '+(k-1),by:credit(p)}
}
function photo(it,k){
  const p=imageInfo(it,k)
  return '<button class="photo" data-img="'+k+'" aria-label="放大'+p.description+'"><img src="'+p.src+'" alt="'+esc(it.name+' · '+p.description)+'">'+
    (k>1&&it.photos.length>1?'<b>'+(k-1)+'</b>':'')+'<i>'+icon('zoom')+'</i></button>'
}
function plate(it){
  const rel=find(it.other),n=it.photos.length
  const refs=it.photos.map((_,j)=>photo(it,j+2)).join('')
  const sources=it.photos.map((p,j)=>'<li>'+(n>1?'<span>'+(j+1)+'</span>':'')+credit(p)+'</li>').join('')
  const tabs=it.links.map(l=>'<div>'+web(l.url,l.label)+icon('out')+'</div>').join('')
  const walk=(printing?host:'index.html')+'?walk=1#'+it.id
  const action=it.motion?'<a class="action" href="'+(printing?host:'')+'loom.html#'+it.motion+'" title="'+esc(it.focus)+'">局部动作　↗</a>':''
  const chart=it.n>=51&&it.n<=55?'<a href="'+(printing?host:'')+'swatch.html#'+it.id+'">小样织图　↗</a>':''
  const tying=it.n<=20?'<a class="tying" href="'+(printing?host:'')+'tie.html#'+it.id+'">打结过程　↗</a>':''
  const pull=it.n<=4||it.id==='slip'?'<a href="'+(printing?host:'')+'draw.html?play=1&amp;a='+(it.n<=4?it.id:'overhand')+'&amp;from='+it.id+'">牵引对照　↗</a>':''
  const arrangement=[3,5,14,19,21,26,30,38,42,51,52,53,54,55,57,58,59,60,66,67,68].includes(it.n)?'tall':'wide'
  return '<article class="plate" id="plate-'+it.id+'">'+
    '<div class="phead"><a href="#contents">线的走法　/　正反面对照图册</a>'+action+chart+tying+pull+'<a href="'+walk+'">沿线看　↗</a><a href="'+hosted(it)+'">打开在线三维模型　↗</a></div>'+
    '<div class="heading"><div><div class="meta"><strong>'+it.num+'</strong><i></i>'+groups[it.group]+'　·　'+it.type+'</div>'+
      '<h1>'+it.name+'</h1><p lang="en">'+esc(it.en)+'</p></div><p class="lede">'+esc(it.feature)+'</p></div>'+
    '<div class="stills">'+[0,1].map(k=>'<figure><figcaption><b>'+(k?'B':'A')+'</b>模型'+(k?'背面':'正面')+'</figcaption>'+photo(it,k)+'</figure>').join('')+
      '<figure><figcaption><b>C</b>参考图</figcaption><div class="refs n'+n+' '+arrangement+' '+([8,31].includes(it.n)?'portrait':'')+'">'+refs+'</div></figure></div>'+
    '<div class="details"><section><h2>走线顺序</h2><ol>'+it.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol></section>'+
    '<section><h2>看图对照</h2><p>'+esc(it.compare)+'</p><p>'+esc(it.watch)+'</p></section></div>'+
    '<div class="related"><button id="compare-'+it.id+'">'+icon('pair')+'与「'+rel.name+'」并排看</button><a href="#'+(printing?'plate-':'')+rel.id+'">翻到第 '+rel.num+' 页'+icon('next')+'</a><a href="'+walk+'">沿线看'+icon('out')+'</a>'+action+chart+tying+pull+'</div>'+
    '<footer><section><h2>参考图署名与许可</h2><ul>'+sources+'</ul></section><section><h2>延伸图解</h2>'+tabs+'</section></footer>'+
    '<div class="pfoot"><span>模型用于辨认结构，未标定材料或承载性能。</span><span>'+it.num+'　/　'+items.length+'</span></div>'+
    '</article>'
}
function title(){
  return '<section id="contents"><div class="phead"><span>线的走法　/　正反面对照图册</span><span>'+items.length+' 件三维样本</span></div>'+
    '<h1>线的走法</h1><p class="sub">盯住一根线，看它在哪里绕回，又从哪一股下面穿过。</p>'+
    '<div class="columns">'+[0,0,1,2,3,4,5].map((g,j)=>{
      const t=items.slice(j*10,j*10+10)
      return '<div><div class="platePic"><img src="'+file(find([2,12,22,38,48,56,67][j]))+'" alt=""></div><h2>'+(g===5?'钩编 · 纺纱':groups[g])+(g===0?(j===0?'　上':'　下'):'')+'</h2>'+
        t.map(o=>'<a href="#plate-'+o.id+'"><span>'+o.num+'</span>'+o.name+'</a>').join('')+'</div>'
    }).join('')+'</div><p class="pfoot">点目录跳至对应页。A、B 是同一模型的两个视角，C 为对照资料。每页可点选图源、许可和外站图解。</p></section>'
}
if(printing){
  document.body.className='printing'
  $('spread').innerHTML=title()+items.map(plate).join('')
  return
}
function displayList(reset=false){
  const input=$('search').value.trim().toLowerCase()
  const matches=items.filter(it=>(group<0||it.group===group)&&
    FiberBook.matches(it,input))
  $('jump').innerHTML=['全部',...groups].map((t,i)=>'<button data-g="'+(i-1)+'" aria-pressed="'+(group===i-1)+'">'+t+'</button>').join('')
  $('directory').innerHTML=groups.map((name,j)=>{
    const a=matches.filter(o=>o.group===j)
    return a.length?'<h2>'+name+'</h2>'+a.map(it=>'<a href="#'+it.id+'" aria-current="'+(item.id===it.id)+'">'+
      '<span>'+it.num+'</span><img src="thumbs/'+it.id+'.webp" alt="" loading="lazy">'+it.name+'</a>').join(''):''
  }).join('')||'<p>没有找到对应的样本。</p>'
  if(reset)$('directory').scrollTop=0
  else center()
}
function center(){
  const list=$('directory'),active=list.querySelector('[aria-current=true]')
  if(!active)return
  const top=active.offsetTop
  if(top<list.scrollTop||top+active.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=top-list.clientHeight*.38
}
function menu(on){
  $('openList').setAttribute('aria-expanded',on)
  document.body.classList.toggle('list',on)
  if(on){center();if(matchMedia('(pointer:fine)').matches)$('search').focus()}
}
function activePage(){
  item=find(location.hash.slice(1))||find(12)
  document.title=item.name+' · 正反面对照图册'
  $('page').textContent=item.num+' / '+items.length
  $('start').href=link(item)
  document.querySelector('.brand').href='start.html#'+item.id
  $('spread').innerHTML=plate(item)
  $('compare-'+item.id).onclick=compare
  $('spread').scrollTop=0;window.scrollTo(0,0)
  $('before').title='上一页　'+seq(item,-1).name+'　←'
  $('after').title='下一页　'+seq(item,1).name+'　→'
  if(group>=0&&group!==item.group)group=-1
  displayList()
  menu(false)
  document.querySelector('dialog[open]')?.close()
}
function step(n){location.hash=seq(item,n).id}
function showSlide(k){
  const count=item.photos.length+2
  slide=(k+count)%count
  const pic=imageInfo(item,slide)
  $('photo').innerHTML='<img src="'+pic.src+'" alt="'+pic.description+'">'
  $('counter').textContent=padded(slide+1)+' / '+padded(count)
  $('by').innerHTML=pic.by
  if(!$('big').open)$('big').showModal()
}
function updateCompare(){
  $('side').setAttribute('aria-pressed',reverse)
  $('side').textContent=reverse?'看正面':'看背面'
  for(const [id,key] of [['a','left'],['b','right']]){
    const it=find($(key).value)
    $(id).innerHTML='<img src="'+file(it,reverse)+'" alt="'+esc(it.name)+(reverse?'背面':'正面')+'"><p>'+esc(it.feature)+'</p><a href="#'+it.id+'">查看图解'+icon('next')+'</a>'
  }
}
function compare(){
  reverse=false
  const options=groups.map((name,i)=>'<optgroup label="'+name+'">'+items.filter(t=>t.group===i)
    .map(t=>'<option value="'+t.id+'">'+t.num+'　'+t.name+'</option>').join('')+'</optgroup>').join('')
  $('left').innerHTML=$('right').innerHTML=options
  $('left').value=item.id;$('right').value=find(item.other).id
  updateCompare()
  $('match').showModal()
}
$('left').onchange=$('right').onchange=updateCompare
$('side').onclick=()=>{reverse=!reverse;updateCompare()}
$('match').addEventListener('click',e=>{if(e.target.closest('a[href]'))$('match').close()})
$('openList').onclick=()=>menu(!document.body.classList.contains('list'))
$('veil').onclick=()=>menu(false)
$('directory').onclick=e=>{if(e.target.closest('a'))menu(false)}
$('jump').onclick=e=>{
  const btn=e.target.closest('button')
  if(!btn)return
  group=Number(btn.dataset.g);displayList(true)
}
$('search').oninput=()=>{group=-1;displayList(true)}
$('form').onsubmit=e=>{
  e.preventDefault()
  const a=$('directory').querySelector('a')
  if(a){a.click();$('search').blur()}
}
$('before').onclick=()=>step(-1);$('after').onclick=()=>step(1)
$('spread').onclick=e=>{
  const b=e.target.closest('[data-img]')
  if(b)showSlide(Number(b.dataset.img))
}
document.querySelector('#big .back').onclick=()=>showSlide(slide-1)
document.querySelector('#big .onward').onclick=()=>showSlide(slide+1)
document.querySelectorAll('dialog').forEach(d=>{
  d.querySelector('[data-close]').onclick=()=>d.close()
  d.addEventListener('click',e=>{
    const r=d.getBoundingClientRect()
    if(e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))d.close()
  })
})
window.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey)return
  if(e.key==='Escape'&&document.body.classList.contains('list'))menu(false)
  if(['SELECT','INPUT'].includes(e.target.tagName)||$('match').open)return
  const dir=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0
  if(dir){e.preventDefault();if($('big').open)showSlide(slide+dir);else step(dir)}
})
compact.addEventListener('change',()=>{menu(false);center()})
window.addEventListener('hashchange',activePage)
activePage()
})()
