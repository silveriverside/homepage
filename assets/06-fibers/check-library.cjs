'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright'),assert=require('node:assert/strict')
const folder=path.resolve(__dirname,'../../shots/fibers')
const file=pathToFileURL(path.join(folder,'线的走法-70件交互版.html')).href
const hw=!process.argv.includes('--software')
const errors=[]
function watch(p){
  p.setDefaultTimeout(120000)
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,360))})
  p.on('pageerror',e=>errors.push(e.stack))
  p.on('request',r=>{
    const u=r.url()
    if(!/^(blob:|data:)/.test(u)&&u.split(/[?#]/)[0]!==file)errors.push('读取了文件之外的素材 '+u.slice(0,180))
  })
  p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))errors.push('请求失败 '+r.url().slice(0,180))})
}
async function ready(p,app){
  await p.waitForFunction(app=>window.FiberBundle?.current===app&&(
    app==='atlas'?document.querySelectorAll('#spread img').length>1:
      window[{start:'__desk',index:'__fibers',draw:'__draw',loom:'__loom',swatch:'__swatch',tie:'__tying'}[app]]?.ready),app)
  const external=await p.evaluate(()=>Array.from(document.querySelectorAll('a[href]')).map(a=>a.getAttribute('href'))
     .filter(t=>!/^(?:https?:|blob:|data:|\?app=|#)/.test(t)))
  assert.deepEqual(external,[])
}
async function go(p,url,app){
  await p.goto(file+url)
  await ready(p,app)
}
async function click(p,id,app){
  await p.click(id,{timeout:20000});await ready(p,app)
}
async function csv(p,id,name){
  const [event]=await Promise.all([p.waitForEvent('download'),p.click(id)])
  assert.equal(event.suggestedFilename(),name)
  assert.ok(fs.readFileSync(await event.path()).equals(fs.readFileSync(path.join(__dirname,name))))
}
async function test(p){
  watch(p)
  await go(p,'#stockinette','start')
  assert.ok(await p.evaluate(()=>!!__desk.studio))
  await click(p,'#open','index')
  assert.equal(await p.evaluate(()=>__fibers.id),'stockinette')
  await p.click('#sources')
  const sizes=await p.evaluate(async()=>{
    const list=Array.from(document.querySelectorAll('#refBody img'))
    await Promise.all(list.map(i=>i.decode()))
    document.querySelector('#drawer').close()
    return list.map(i=>i.naturalWidth)
  })
  assert.ok(sizes.length===2&&sizes.every(w=>w>140))
  await click(p,'#chartLink','swatch')
  await p.selectOption('#preset','heart')
  await p.waitForFunction(()=>__swatch.ready)
  const code=await p.evaluate(()=>__swatch.code)
  await p.reload();await ready(p,'swatch')
  assert.equal(await p.evaluate(()=>__swatch.code),code)
  const [save]=await Promise.all([p.waitForEvent('download'),p.click('#save')])
  const png=fs.readFileSync(await save.path())
  assert.ok(png.readUInt32BE(16)===2100&&png.readUInt32BE(20)===2020)
  console.log('从总览进操作台，参考图、织图重载及导出通过')
  await click(p,'a.brand','start')
  await p.evaluate(()=>__desk.select('tuck'))
  await click(p,'#loom','loom')
  await p.evaluate(()=>__loom.at(__loom.total))
  assert.deepEqual(await p.evaluate(()=>[__loom.id,__loom.step,document.querySelector('#reading').textContent]),['tuck',2622,'返程 4 / 4 圈'])
  await p.click('[data-mid=miss]');await ready(p,'loom')
  assert.ok(p.url().includes('app=loom')&&p.url().includes('courses=2')&&p.url().includes('edge=1'))
  await click(p,'#model','index')
  assert.equal(await p.evaluate(()=>__fibers.id),'slip-knit')
  await click(p,'a.brand','start')
  assert.equal(await p.evaluate(()=>__desk.item.id),'slip-knit')
  await p.evaluate(()=>__desk.select('carrick'))
  await click(p,'#tie','tie')
  assert.equal(await p.evaluate(()=>__tying.plan.id),'carrick')
  await p.click('#about')
  await csv(p,'#checks','打结数据.csv')
  await p.keyboard.press('Escape')
  await p.click('#weight')
  await p.waitForFunction(()=>__tying.weighted&&__tying.ready)
  await p.click('#about');await csv(p,'#checks','自重数据.csv')
  await click(p,'#source','atlas')
  assert.ok(p.url().endsWith('#carrick'))
  // 搜索、按类跳转及打印版共用这些本地图片。逐一解码并检查缩略图。
  const images=await p.evaluate(async()=>{
    const all=FiberBook.items.flatMap(it=>['thumbs/'+it.id+'.webp','views/'+it.id+'-front.webp','views/'+it.id+'-back.webp',
      ...it.photos.map(pic=>pic.src)])
    for(const name of all){
      const i=new Image()
      i.src=name.startsWith('blob:')?name:FiberBundle.file(name)
      await i.decode()
      if(i.naturalWidth<16||!i.src.startsWith('blob:'))throw Error(name)
    }
    return all.length
  })
  assert.equal(images,330)
  await p.click('#spread button.photo')
  assert.ok(await p.evaluate(()=>document.querySelector('#photo img').src.startsWith('blob:')))
  await p.keyboard.press('Escape')
  await click(p,'a.brand','start')
  await click(p,'#draw','draw')
  await p.click('#about')
  await csv(p,'a[download]','牵引数据.csv')
  await p.keyboard.press('Escape')
  console.log('两行接织、关联样本、打结、图册和牵引对照通过，核对 330 张图及 3 张数据表')
  for(const app of ['start','index','swatch','loom','tie','draw']){
    const suffix=app==='loom'?'&courses=2&edge=1&cut=1&measure=1&t=21.85#tuck':''
    await go(p,'?app='+app+'&embed=1&paused=1'+suffix,app)
    assert.ok(await p.evaluate(()=>Array.from(document.querySelectorAll('canvas')).some(c=>c.clientWidth>100&&c.clientHeight>130)))
    if(app==='loom')assert.equal(await p.evaluate(()=>__loom.step),2622)
  }
  console.log('六个交互页均可断网嵌入')
}
async function main(){
  const b=await chromium.launch({args:hw?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    await test(await b.newPage({offline:true,viewport:{width:hw?1366:1100,height:hw?830:710},reducedMotion:'reduce'}))
    const phone=await b.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true})
    watch(phone)
    await phone.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
    await go(phone,'#wrapped-yarn','start')
    await phone.tap('#flip')
    await phone.waitForFunction(()=>document.querySelector('#flat').naturalWidth>0)
    await click(phone,'#open','atlas')
    await phone.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('#spread img'),im=>im.decode())))
    assert.equal(await phone.locator('#page').textContent(),'70 / 70')
    console.log('关闭 WebGL 后触屏预览和图册通过')
  }finally{
    await b.close()
    if(errors.length)console.error(errors.slice(0,4))
  }
  assert.deepEqual(errors,[])
}
main().catch(e=>{console.error(e);process.exitCode=1})