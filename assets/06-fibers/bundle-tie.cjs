/* node bundle-tie.cjs
   导出能单独复制的 HTML，保留二十个结的照片、参照图与署名。
   不用网络，也不把成片和设备的帧率变成回放依赖。 */
'use strict'
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const {ids}=require('./tie-plans.js'),book=require('./catalog.js'),source=require('./references.js')
const observation=require('./comparison.js')
const out=path.resolve(__dirname,'../../shots/fibers/二十种绳结-可交互.html')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n')
const mime={jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',png:'image/png',csv:'text/csv;charset=utf-8'}
const content={}
function add(name){
  const type=mime[name.split('.').at(-1)]
  assert.ok(type)
  const b=fs.readFileSync(path.join(__dirname,name))
  content[name]='data:'+type+';base64,'+b.toString('base64')
}
const cards=ids.map((id,n)=>{
  const item=book.find(id),ref=source[n]
  assert.equal(n+1,item.n)
  const front='views/'+id+'-front.webp',back='views/'+id+'-back.webp'
  for(const file of [front,back,'thumbs/'+id+'.webp',...ref.photos.map(f=>f.src)])add(file)
  const pics=[...ref.photos.map((p,i)=>({...p,label:'参考 '+(i+1)})),
    {src:front,label:'模型正面'},{src:back,label:'模型背面'}]
  return {id,title:item.num+'　'+item.name,sub:item.en,text:observation[n],pics,links:ref.links}
})
for(const csv of ['打结数据.csv','自重数据.csv'])add(csv)
const popup=`
<dialog id="plates" aria-label="参考图与模型对照">
  <div class="modalTitle">
    <div class="plateHead"><h2 id="plateTitle"></h2><small id="plateSub"></small></div>
    <select id="plateSelect" hidden aria-label="选择绳结"></select>
    <button aria-label="关闭图册"><svg><use href="#ic-close"/></svg></button>
  </div>
  <div class="plateBody">
    <div class="plateLeft">
      <div class="plateImage">
        <button id="platePrev" title="前一张　←" aria-label="前一张"><svg viewBox="0 0 24 24"><path d="m14 5-7 7 7 7"/></svg></button>
        <button id="plateZoom" title="切换大图"><img id="heroPhoto" alt=""></button>
        <button id="plateNext" title="后一张　→" aria-label="后一张"><svg viewBox="0 0 24 24"><path d="m10 5 7 7-7 7"/></svg></button>
      </div>
      <div id="plateCredit" aria-live="polite"></div>
    </div>
    <div class="plateSide">
      <span class="plateHint">点选图片对照</span>
      <div id="plateStrip"></div>
      <p id="plateNote"></p>
      <div id="plateLinks"></div>
    </div>
  </div>
</dialog>`
const style=`
#plates{width:min(94vw,1140px);max-height:93dvh}
#plates .modalTitle{gap:14px}
#plates .plateHead{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 19px}
#plates .plateHead small{font:italic 17px var(--roman);color:#886c5c}
#plateSelect{max-width:68vw;font-weight:600}
.plateBody{display:grid;grid-template-columns:minmax(0,1fr) 316px;gap:30px;padding:28px 34px 31px}
.plateLeft,.plateSide{min-width:0}
.plateImage{display:flex;align-items:center;position:relative;background:#fffdf9;border-radius:12px}
.plateImage #platePrev,.plateImage #plateNext{position:absolute;top:calc(50% - 20px);width:38px;height:40px;border-radius:50%;color:var(--deep);background:#fffdf8d9;border:1px solid #c8c5b866;box-shadow:0 4px 18px #412b1112}
#platePrev{left:9px}#plateNext{right:9px}
#plateZoom{cursor:zoom-in;width:100%;height:clamp(260px,54dvh,580px);padding:1px;border-radius:12px;overflow:hidden}
#heroPhoto{width:100%;height:100%;display:block;object-fit:contain}
#plateCredit{font-size:13px;line-height:1.9;margin-top:14px;color:var(--sub);overflow-wrap:anywhere}
#plateCredit b{color:var(--deep);font-weight:600;margin-right:14px}
#plateCredit a,#plateLinks a{color:var(--rust);text-underline-offset:4px}
#plateCredit a:hover,#plateLinks a:hover{text-decoration:underline}
.plateHint{font-size:13px;color:var(--sub)}
#plateStrip{display:grid;grid-template-columns:repeat(3,1fr);gap:12px 7px;margin:12px 0 22px}
#plateStrip button{display:flex;flex-direction:column;gap:4px;font-size:12px;color:var(--sub)}
#plateStrip img{display:block;width:100%;height:64px;object-fit:contain;border-radius:9px;border:1.5px solid transparent;background:#fffdf7;padding:3px}
#plateStrip [aria-pressed=true] img{border-color:var(--rust)}
#plateStrip [aria-pressed=true]{color:var(--rust);font-weight:600}
#plateNote{font-size:15px;line-height:1.9;padding:16px 0 11px;border-top:1px solid var(--rule)}
#plateLinks{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;font-size:13px}
#plates.wide{width:97vw;max-height:98dvh}
#plates.wide .plateBody{grid-template-columns:1fr;padding:15px}
#plates.wide .plateSide{display:none}
#plates.wide #plateZoom{cursor:zoom-out;height:calc(95dvh - 160px)}
@media(max-width:840px){
  .plateBody{display:block;padding:14px 18px 20px}
  #plateZoom{height:min(37dvh,56vw)}
  #plates .plateHead{display:block;min-width:0}
  #plateTitle{font-size:21px}
  #plates .plateHead small{font-size:14px}
  .plateHint{display:none}
  #plateCredit{font-size:12px;margin-top:9px}
  #plateStrip{display:flex;justify-content:flex-start;gap:6px;margin:15px 0 12px}
  #plateStrip button{min-width:0;width:20%;font-size:11px}
  #plateStrip img{height:clamp(40px,12vw,79px)}
  #plateNote{font-size:14px;padding:10px 0 2px}
  #plates .modalTitle{padding:12px 18px}
  .plateImage #platePrev,.plateImage #plateNext{width:31px;height:32px;top:calc(50% - 16px)}
  #platePrev{left:1px}#plateNext{right:1px}
}
@media(max-height:500px) and (orientation:landscape){
  #plates .modalTitle{padding:4px 20px}
  #plateZoom{height:62dvh}
  #plates .plateHead{display:flex;align-items:baseline}
  #plates.wide #plateZoom{height:73dvh}
}
`
// 只在单文件里加载，用户点击图片出处或延伸阅读时才会访问外站。
function install({files,cards}){
  const $=id=>document.getElementById(id)
  const el=$('plates'),photo=$('heroPhoto'),row=$('plateStrip')
  let card,k=0,launch=null
  const link=(label,url)=>{
    const a=document.createElement('a')
    a.rel='noopener noreferrer';a.target='_blank';a.href=url;a.textContent=label+' ↗'
    return a
  }
  function turn(index){
    k=(index+card.pics.length)%card.pics.length
    const shot=card.pics[k],label=card.title+'　'+shot.label
    photo.src=files[shot.src];photo.alt=label
    const cap=$('plateCredit'),title=document.createElement('b')
    title.textContent=shot.label+'　'+(k+1)+' / '+card.pics.length
    cap.replaceChildren(title)
    if(shot.url){
      cap.append(shot.by+'　',link(shot.license,shot.terms),'　',link(shot.name,shot.url))
    }else cap.append('三维操作台的成品结构图，取自本项目代码渲染。')
    Array.from(row.children).forEach((b,n)=>b.setAttribute('aria-pressed',String(n===k)))
  }
  function choose(id){
    card=cards.find(c=>c.id===id)||cards[0]
    $('plateTitle').textContent=card.title
    $('plateSub').textContent=card.sub
    $('plateNote').textContent=card.text
    $('plateSelect').value=card.id
    row.replaceChildren()
    card.pics.forEach((shot,i)=>{
      const b=document.createElement('button'),img=document.createElement('img')
      img.alt='';img.src=files[shot.src]
      b.append(img,shot.label);b.onclick=()=>turn(i)
      row.append(b)
    })
    $('plateLinks').replaceChildren(...card.links.map(q=>link(q.label,q.url)))
    el.classList.remove('wide')
    turn(0)
    el.scrollTop=0
  }
  for(const item of cards)$('plateSelect').add(new Option(item.title,item.id))
  $('plateSelect').onchange=e=>choose(e.target.value)
  $('platePrev').onclick=()=>turn(k-1)
  $('plateNext').onclick=()=>turn(k+1)
  $('plateZoom').onclick=()=>{el.classList.toggle('wide');el.scrollTop=0}
  el.querySelector('.modalTitle button').onclick=()=>el.close()
  el.addEventListener('keydown',e=>{
    if(e.target===$('plateSelect'))return
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault()
      e.stopPropagation()
      turn(k+(e.key==='ArrowLeft'?-1:1))
    }else if(e.key==='Escape'&&el.classList.contains('wide')){
      e.preventDefault();el.classList.remove('wide')
    }
  })
  function show(e){
    e.preventDefault()
    choose(window.__tying?.plan.id||location.hash.slice(1))
    if(!launch){
      $('plateSelect').hidden=false
      el.querySelector('.plateHead').hidden=true
      el.showModal()
    }else launch()
  }
  for(const id of ['model','source','atlas','finished','fallback']){
    const a=$(id)
    a.onclick=show
    a.title='查看本文件内的参考图与成品对照'
  }
  $('model').querySelector('span').textContent='对照图'
  $('source').textContent='图解与出处'
  window.FiberPocket={files,bind(callback){launch=callback}}
}
function script(text){
  assert.ok(!/<\/script\s*[>\/]/i.test(text),'内联脚本中有结束标签')
  return '<script>\n'+text+'\n</script>'
}
const data=JSON.stringify({files:content,cards}).replaceAll('<','\\u003c')
const license='/*\n'+read('THREE-LICENSE.txt')+'\n*/\n'
let html=read('tie.html').replace('<link rel="stylesheet" href="tie.css">',()=>'<style>\n'+read('tie.css')+style+'</style>')
html=html.replace('<a class="brand" href="index.html">','<a class="brand" href="#overhand">')
html=html.replace('<script src="three.min.js">',()=>popup+'\n<script src="three.min.js">')
html=html.replace(/<script src="([a-z.\-]+\.js)"><\/script>/g,(_,name)=>{
  const before=name==='tie-view.js'?script('('+install.toString()+')('+data+')')+'\n':''
  return before+script((name==='three.min.js'?license:'')+read(name))
})
assert.ok(!html.includes('<script src=')&&!html.includes('<link rel="stylesheet"'))
assert.ok(html.includes('window.FiberPocket=')&&html.includes('FiberPocket?.bind'))
assert.equal(cards.length,20)
fs.mkdirSync(path.dirname(out),{recursive:true})
fs.writeFileSync(out,html)
console.log(path.basename(out),fs.statSync(out).size,'字节，'+cards.length+' 个结，'+cards.reduce((s,c)=>s+c.pics.length-2,0)+' 张参考图')
