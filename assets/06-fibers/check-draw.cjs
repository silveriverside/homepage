// node check-draw.cjs [--hardware]。在断网浏览器检查独立的牵引实验页面。
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const {Draw}=require('./draw.js')
const hardware=process.argv.includes('--hardware')
const out=path.resolve(__dirname,'../../shots/fibers',hardware?'device':'software')
const file=pathToFileURL(path.resolve(__dirname,'draw.html')).href
const errors=[]
fs.mkdirSync(out,{recursive:true})
async function open(p,s=''){
  await p.goto(file+s)
  await p.waitForFunction(()=>window.__draw?.ready)
  await p.evaluate(()=>document.fonts.ready)
}
const snap=(p,f)=>p.screenshot({path:path.join(out,'draw-'+f+'.png')})
const values=p=>p.evaluate(()=>__draw.panels.map(a=>[a.id,a.mu,a.step,a.ratio.value,a.strain.value]))
function listen(p){
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,320))})
  p.on('request',r=>{if(!/^(file:|blob:|data:)/.test(r.url()))errors.push(r.url())})
  p.on('requestfailed',r=>errors.push(r.url()+' '+r.failure().errorText))
  p.setDefaultTimeout(30000)
}
async function match(p){
  const formats=await values(p)
  for(const [id,mu,k,r,peak] of formats){
    const data=new Draw(id,mu).at(k)
    const fmt=x=>(x*100).toFixed(2)+'%'
    assert.equal(r,fmt(data.ratio));assert.equal(peak,fmt(data.peak))
  }
  const coverage=await p.evaluate(()=>__draw.panels.map(a=>{
    const c=document.createElement('canvas');c.width=240;c.height=100
    const t=c.getContext('2d');t.drawImage(a.canvas,0,0,240,100)
    const pix=t.getImageData(0,0,240,100).data
    let n=0
    for(let i=0;i<pix.length;i+=4)if(pix[i]+pix[i+1]+pix[i+2]<540)n++
    return n
  }))
  assert.ok(coverage.every(d=>d>22&&d<19000),String(coverage))
}
async function table(p){
  await open(p)
  assert.equal((await values(p))[1][0],'slip')
  await match(p);await snap(p,'start')
  const clock=async frame=>p.waitForFunction(k=>__draw.panels.every(a=>a.step===k),frame)
  const slider=await p.locator('#timeline').boundingBox()
  const y=slider.y+slider.height*.5
  await p.mouse.move(slider.x+slider.width*.25,y);await p.mouse.down()
  await p.mouse.move(slider.x+slider.width*.5,y,{steps:3});await p.mouse.up()
  await p.waitForFunction(()=>Math.abs(__draw.panels[0].step-480)<4)
  await match(p);await snap(p,'pull')
  await p.evaluate(()=>__draw.seek(360));await clock(360)
  await p.keyboard.press('ArrowRight');await clock(372)
  await p.keyboard.press('Shift+ArrowLeft');await clock(371)
  const area=await p.locator('canvas').last().boundingBox()
  const x=area.x+.43*area.width,cy=area.y+.6*area.height
  await p.mouse.move(x,cy);await p.mouse.down()
  await p.mouse.move(x+82,cy+17,{steps:3});await p.mouse.up()
  await p.mouse.wheel(0,-150)
  await p.waitForFunction(()=>__draw.view.zoom>1.2&&__draw.panels.every(a=>a.studio.orbit.rotation.y>.6))
  await snap(p,'rotate')
  await p.click('#home')
  assert.deepEqual(await p.evaluate(()=>__draw.view),{yaw:0,pitch:0,zoom:1})
  await p.keyboard.press('End');await clock(960)
  await match(p);await snap(p,'finish')
  await p.click('#forces')
  await p.locator('.kind').first().selectOption('double-overhand')
  await clock(960)
  const both=await values(p)
  assert.deepEqual(both.map(t=>t.slice(0,2)),[['double-overhand',0],['double-overhand',.75]])
  assert.ok(parseFloat(both[0][3])-parseFloat(both[1][3])>10)
  await match(p);await snap(p,'mu')
  await p.locator('.kind').last().selectOption('stevedore')
  await clock(960);await match(p)
  await p.click('#kinds')
  await p.locator('.kind').first().selectOption('figure-eight')
  await p.locator('.surface button').last().click()
  await clock(960);await match(p)
  const now=await values(p)
  assert.deepEqual(now.map(t=>t.slice(0,2)),[['figure-eight',.75],['slip',.75]])
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#export')])
  const lines=fs.readFileSync(await download.path(),'utf8').trim().split(/\r?\n/)
  assert.equal(lines.length,962)
  const last=lines.at(-1).split(',')
  assert.equal(last.length,12)
  assert.equal(last[1],'8.000000')
  assert.ok(+last[5]<.61&&+last[10]>.999)
  await p.click('#start');await clock(0)
  await p.click('#run');await p.waitForFunction(()=>__draw.frame>10)
  await p.click('#about')
  assert.equal(await p.evaluate(()=>__draw.playing),false)
  await p.keyboard.press('Escape')
  await p.evaluate(()=>__draw.seek(944))
  await p.click('#run')
  await p.waitForFunction(()=>__draw.frame===960&&!__draw.playing)
  await p.reload();await p.waitForFunction(()=>window.__draw?.ready)
  assert.deepEqual((await values(p)).map(t=>t.slice(0,2)),now.map(t=>t.slice(0,2)))
}
async function links(p){
  const base=pathToFileURL(path.resolve(__dirname,'index.html')).href
  await p.goto(base+'#stevedore')
  await p.click('#sources')
  await p.click('#refBody a[href*="draw.html"]')
  await p.waitForFunction(()=>window.__draw?.ready)
  assert.equal((await values(p))[0][0],'stevedore')
  await p.click('#back')
  await p.waitForFunction(()=>window.__fibers?.id==='stevedore')
  await p.evaluate(()=>__fibers.select('french'))
  await p.click('#drawLink')
  await p.waitForFunction(()=>window.__draw?.ready)
  assert.equal(await p.getAttribute('#back','href'),'index.html#french')
  await p.goto(pathToFileURL(path.resolve(__dirname,'atlas.html')).href+'#slip')
  await p.click('.related a[href*="draw.html"]')
  await p.waitForFunction(()=>window.__draw?.ready)
  assert.equal((await values(p))[1][0],'slip')
}
async function touch(browser){
  const p=await browser.newPage({viewport:{width:390,height:844},offline:true,hasTouch:true,isMobile:true,deviceScaleFactor:2,reducedMotion:'reduce'})
  listen(p)
  await open(p,'?a=3&match=1&play=1&t=4')
  assert.equal(await p.evaluate(()=>__draw.playing),false)
  assert.deepEqual((await values(p)).map(a=>a.slice(0,3)),[['double-overhand',0,480],['double-overhand',.75,480]])
  await p.tap('#kinds')
  const c=await p.context().newCDPSession(p)
  async function move(type,pts){await c.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))})}
  const box=await p.locator('canvas').first().boundingBox()
  const y=box.y+box.height*.5
  await move('touchStart',[[115,y],[238,y]])
  await move('touchMove',[[75,y],[287,y]])
  await move('touchEnd',[])
  await p.waitForFunction(()=>__draw.view.zoom>1.35)
  await p.tap('#home')
  await p.tap('#start')
  const track=await p.locator('#timeline').boundingBox()
  await move('touchStart',[[track.x+19,track.y+25]])
  await move('touchMove',[[track.x+.71*track.width,track.y+25]])
  await move('touchEnd',[])
  await p.waitForFunction(()=>Math.abs(__draw.frame-682)<4)
  await match(p);await snap(p,'mobile')
  for(const [width,height] of [[375,667],[320,568],[568,320],[844,390]]){
    await p.setViewportSize({width,height})
    await p.waitForFunction(()=>__draw.panels.every(p=>p.studio.w===p.canvas.parentElement.clientWidth))
    const bounds=await p.evaluate(()=>[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight])
    assert.ok(bounds[2]===bounds[0]&&bounds[3]<=bounds[1]+1,bounds.join(' '))
  }
  await snap(p,'landscape')
  await p.close()
}
;(async()=>{
  const args=hardware?['--use-angle=d3d11']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  const browser=await chromium.launch({args:[...args,'--ignore-gpu-blocklist','--enable-webgl']})
  try{
    const p=await browser.newPage({viewport:{width:1200,height:722},offline:true})
    listen(p)
    await table(p)
    const result=await p.evaluate(()=>{
      const g=__draw.panels[0].studio.renderer.getContext()
      return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    })
    console.log(result)
    await links(p)
    await p.setViewportSize({width:712,height:456})
    await open(p,'?embed=1&paused=1&t=3.5')
    assert.ok(await p.locator('header').isHidden())
    assert.equal(await p.evaluate(()=>__draw.frame),420)
    await match(p);await snap(p,'embed')
    await p.close()
    await touch(browser)
  }finally{await browser.close();if(errors.length)console.error(errors.slice(0,3))}
  assert.equal(errors.length,0)
  console.log('牵引正常与嵌入、五种绳结、摩擦、拖轴、视角联动、触控模拟、重新加载、CSV 通过')
})().catch(e=>{console.error(e);process.exitCode=1})
