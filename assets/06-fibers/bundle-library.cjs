'use strict'
// 同一份脚本与素材只入包一次。入口选择、页面内的哈希和嵌入参数都保留在浏览器地址中。
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const pages=['start','index','tie','loom','swatch','draw','atlas']
const {items}=require('./catalog.js'),references=require('./references.js')
const location=path.resolve(__dirname,'../../shots/fibers/线的走法-70件交互版.html')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n')
const content={},files={}
const media={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.png':'image/png',
  '.webp':'image/webp','.svg':'image/svg+xml','.csv':'text/csv;charset=utf-8'}
function attach(name){
  const type=media[path.extname(name)]
  assert.ok(type,'未知格式 '+name)
  if(!files[name])files[name]=[type,fs.readFileSync(path.join(__dirname,name)).toString('base64')]
}
for(const {id,n} of items){
  for(const side of ['front','back'])attach('views/'+id+'-'+side+'.webp')
  attach('thumbs/'+id+'.webp')
  references[n-1].photos.forEach(p=>attach(p.src))
}
for(const name of ['打结数据.csv','自重数据.csv','牵引数据.csv'])attach(name)
assert.equal(Object.keys(files).filter(s=>s.startsWith('refs/')).length,120)
function change(s,from,to){
  assert.ok(s.includes(from),'找不到需要封装的引用 '+from)
  return s.replace(from,()=>to)
}
function addSource(name){
  if(content[name])return
  let s=read(name)
  if(name==='three.min.js')s='/*\n'+read('THREE-LICENSE.txt')+'\n*/\n'+s
  if(name==='references.js')s=change(s,'Object.assign(it, references[i])',
    'Object.assign(it,references[i],{photos:references[i].photos.map(p=>({...p,src:FiberBundle.file(p.src)}))})')
  if(name==='atlas.js'||name==='viewer.js')s=change(s,"thumbs/'+it.id+'.webp","'+FiberBundle.file('thumbs/'+it.id+'.webp')+'")
  if(name==='atlas.js'||name==='start.js'){
    const path="'views/'+it.id+(back?'-back':'-front')+'.webp'"
    s=change(s,path,'FiberBundle.file('+path+')')
  }
  if(name==='tie-view.js')s=change(s,'window.FiberPocket?.files[name]??name','FiberBundle.file(name)')
  assert.ok(!/<\/(script|style)\s*[>\/]/i.test(s),'脚本或样式含有结束标记 '+name)
  content[name]=s
}
for(const page of pages){
  const html=content[page+'.html']=read(page+'.html')
  for(const m of html.matchAll(/(?:<script src="([^"]+)"><\/script>|<link rel="stylesheet" href="([^"]+)">)/g))addSource(m[1]||m[2])
}
function openLibrary(){
  const {pages,content,files}=JSON.parse(document.getElementById('library').textContent)
  const name=new URLSearchParams(location.search).get('app')
  const current=pages.includes(name)?name:pages[0],urls=new Map()
  // 延迟解码当前页用到的图片。离开文档时浏览器自动回收其 blob URL。
  function file(name){
    if(!urls.has(name)){
      const [type,data]=files[name],str=atob(data),bytes=new Uint8Array(str.length)
      for(let i=0;i<str.length;i++)bytes[i]=str.charCodeAt(i)
      urls.set(name,URL.createObjectURL(new Blob([bytes],{type})))
    }
    return urls.get(name)
  }
  function rewrite(a){
    const href=a.getAttribute('href')
    if(!href)return
    const dest=/^([a-z]+)\.html(?:\?([^#]*))?(#.*)?$/.exec(href)
    if(dest&&pages.includes(dest[1])){
      a.setAttribute('href','?app='+dest[1]+(dest[2]?'&'+dest[2]:'')+(dest[3]||''))
    }else if(href.endsWith('.csv')&&Object.hasOwn(files,href)){
      a.setAttribute('download',href)
      a.setAttribute('href',file(href))
    }
  }
  function links(parent){
    if(parent.nodeType!==1)return
    if(parent.matches('a[href]'))rewrite(parent)
    else if(parent.childElementCount)parent.querySelectorAll('a[href]').forEach(rewrite)
  }
  const script=(s)=>'<script>\n'+s+'\n</scr'+'ipt>'
  const html=content[current+'.html']
    .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,f)=>'<style>\n'+content[f]+'\n</style>')
    .replace(/<script src="([^"]+)"><\/script>/g,(_,f)=>script(content[f]))
  document.open()
  window.FiberBundle={file,current}
  const observer=new MutationObserver(changes=>{
    for(const m of changes){
      if(m.type==='attributes'){if(m.target.matches('a'))rewrite(m.target)}
      else m.addedNodes.forEach(links)
    }
  })
  observer.observe(document,{childList:true,attributes:true,attributeFilter:['href'],subtree:true})
  document.write(html)
  document.close()
  links(document.documentElement)
}
const data=JSON.stringify({pages,content,files}).replaceAll('<','\\u003c')
const script='('+openLibrary.toString()+')'
assert.ok(!/<\/script\s*[>\/]/i.test(script))
const html='<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8">'+
  '<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">'+
  '<title>线的走法 · 七十件交互版</title></head><body style="color:#1b413a;background:#f6f3ec">'+
  '<p>正在展开图录……</p><noscript>请在允许 JavaScript 的浏览器中打开这个文件。</noscript>'+
  '<script type="application/json" id="library">'+data+'</script>\n'+
  '<script>window.addEventListener("load",'+script+',{once:true})</script></body></html>'
fs.mkdirSync(path.dirname(location),{recursive:true})
fs.writeFileSync(location,html)
console.log(location,fs.statSync(location).size+' 字节，'+pages.length+' 个页面，'+Object.keys(files).length+' 件图片与数据')