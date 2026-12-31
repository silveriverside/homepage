/* 先运行 node bundle-tie.cjs。独立文件只许读自身，检查所有参考图、离线数据、两种视角和无 WebGL 回退。 */
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const {ids}=require('./tie-plans.js')
const folder=path.resolve(__dirname,'../../shots/fibers')
const file=pathToFileURL(path.join(folder,'二十种绳结-可交互.html')).href
const errors=[]
const shot=(p,n)=>p.screenshot({path:path.join(folder,'pocket-'+n+'.jpg'),quality:94})
const ready=p=>p.waitForFunction(()=>window.__tying?.ready)
async function open(b,hash,fallback=false){
  const p=await b.newPage({offline:true,acceptDownloads:true,viewport:{width:1256,height:830}})
  p.setDefaultTimeout(68000)
  p.on('request',r=>{
    if(!r.url().startsWith(file)&&!r.url().startsWith('data:')&&!r.url().startsWith('blob:'))errors.push(r.url())
  })
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error'&&!fallback)errors.push(m.text().slice(0,256))})
  await p.goto(file+hash)
  if(!fallback)await ready(p)
  return p
}
async function test(b){
  const p=await open(b,'?paused=1&t=4.95')
  assert.equal(await p.evaluate(()=>document.querySelectorAll('script[src],link[rel=stylesheet]').length),0)
  assert.equal(await p.locator('#grid img').evaluateAll(async a=>{
    await Promise.all(a.map(x=>x.decode()))
    return a.filter(x=>x.src.startsWith('data:')&&x.naturalWidth>0).length
  }),20)
  await p.click('#model')
  await p.waitForSelector('#plates:visible')
  await shot(p,'plate')
  await p.keyboard.press('ArrowRight')
  assert.match(await p.locator('#heroPhoto').getAttribute('alt'),/模型正面/)
  await p.click('#plateZoom')
  await p.keyboard.press('Escape')
  assert.ok(await p.locator('#plates').isVisible())
  await p.keyboard.press('Escape')
  await p.waitForFunction(()=>!document.querySelector('#plates').open)
  assert.equal(await p.evaluate(()=>__tying.frame),594)
  let pics=0
  for(const id of ids){
    const data=await p.evaluate(async id=>{
      const q=__tying
      q.select(id)
      q.seek(Math.floor(q.run.total*.41))
      document.querySelector('#finished').click()
      const buttons=document.querySelectorAll('#plateStrip button')
      const current=q.frame,r=[]
      for(const e of buttons){
        e.click()
        const pic=document.getElementById('heroPhoto')
        await pic.decode()
        r.push(pic.naturalWidth>0&&pic.src.startsWith('data:')&&pic.alt.includes(FiberBook.find(id).name)&&
          (!pic.alt.includes('参考')||document.querySelectorAll('#plateCredit a').length===2))
      }
      document.getElementById('plates').close()
      return [q.frame===current,r]
    },id)
    assert.ok(data[0]&&data[1].length>=3&&data[1].every(Boolean),id)
    pics+=data[1].length
  }
  assert.equal(pics,73)
  await p.evaluate(()=>__tying.select(8))
  await p.click('#duo');await p.click('#weight')
  await p.evaluate(()=>__tying.seek(1593));await ready(p)
  await shot(p,'bight')
  await p.click('#release');await p.waitForFunction(()=>__tying.trial?.sim.steps>=4)
  await p.click('#return');await ready(p)
  await p.click('#about')
  const [data]=await Promise.all([p.waitForEvent('download'),p.click('#checks')])
  assert.equal(data.suggestedFilename(),'自重数据.csv')
  assert.deepEqual(fs.readFileSync(await data.path()),fs.readFileSync(path.join(__dirname,'自重数据.csv')))
  await p.click('#source');await p.waitForSelector('#plates:visible')
  await p.click('#plateNext')
  await shot(p,'back')
  await p.setViewportSize({width:390,height:844})
  await shot(p,'phone')
  await p.setViewportSize({width:320,height:568})
  await shot(p,'tiny')
  await p.click('#plates .modalTitle button')
  await p.waitForFunction(()=>!document.querySelector('dialog[open]'))
  await p.goto(file+'?embed=1&play=1&pair=1&weight=1&t=14#prusik')
  await p.waitForFunction(()=>window.__tying?.frame>1681&&__tying.pair)
  assert.equal(await p.locator('.hud:visible').count(),0)
  await p.keyboard.press('Space');await shot(p,'embed')
  console.log('独立文件离线运行，20 结、'+pics+' 张大图、CSV、双面、自重、松手与嵌入正常')
}
async function fallback(b){
  const p=await open(b,'#monkey',true)
  await p.waitForSelector('#fallback:visible')
  await p.click('#fallback')
  await p.waitForSelector('#plateSelect:visible')
  assert.equal(await p.locator('#plateSelect').inputValue(),'monkey')
  await p.selectOption('#plateSelect','sheet')
  await p.locator('#heroPhoto').evaluate(img=>img.decode())
  assert.match(await p.locator('#heroPhoto').getAttribute('alt'),/接绳结/)
  await shot(p,'fallback')
  console.log('关闭 WebGL 时仍可翻看二十组图')
}
;(async()=>{
  const args=process.argv.includes('--software')?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--use-angle=d3d11']
  const b=await chromium.launch({args:[...args,'--enable-webgl','--ignore-gpu-blocklist']})
  try{await test(b)}finally{await b.close()}
  const off=await chromium.launch({args:['--disable-webgl']})
  try{await fallback(off)}finally{await off.close()}
  assert.deepEqual(errors,[])
})().catch(e=>{console.error(e,errors.slice(0,4));process.exitCode=1})
