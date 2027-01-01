// 在 file: 上逐次走交互，不起服务。输出位于 shots/wan。
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const dir=path.resolve(__dirname,'../../shots/wan')
fs.mkdirSync(dir,{recursive:true})
const src=pathToFileURL(path.resolve(__dirname,'index.html')).href
const errors=[]
async function exercise(browser,mobile){
  const viewport=mobile?{width:390,height:844}:{width:1280,height:800}
  const page=await browser.newPage({viewport,hasTouch:mobile})
  const suffix=mobile?'touch':'desk'
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',c=>{if(c.type()==='error')errors.push(c.text())})
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
  await page.goto(src+(mobile?'?embed=1':''))
  const wait=async(n,state='held')=>{
    await page.waitForFunction(([i,v])=>document.body.dataset.step==i&&document.body.dataset.hand===v,[n,state],{timeout:30000})
  }
  const click=async id=>mobile?page.tap(id):page.click(id)
  const shot=async name=>{
    await page.waitForTimeout(1300)
    await page.screenshot({path:path.join(dir,name+'-'+suffix+'.png')})
  }
  const move=async n=>{
    await page.locator('#seek').evaluate((el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))},n)
  }
  const marker=async()=>{
    const b=await page.locator('#marker circle').first().boundingBox()
    assert(b)
    const p=[b.x+b.width/2,b.y+b.height/2]
    assert(p[0]>0&&p[0]<viewport.width&&p[1]>0&&p[1]<viewport.height)
    return p
  }
  const tap=async()=>{
    const p=await marker()
    if(mobile)await page.touchscreen.tap(...p)
    else await page.mouse.click(...p)
  }
  const touch=mobile?await page.context().newCDPSession(page):null
  async function drag([x,y],dx,dy){
    if(mobile){
      const send=(type,t)=>touch.send('Input.dispatchTouchEvent',{type,touchPoints:t<0?[]:[{x:x+dx*t,y:y+dy*t}]})
      await send('touchStart',0)
      for(let j=1;j<=5;j++)await send('touchMove',j/5)
      await send('touchEnd',-1)
    }else{
      await page.mouse.move(x,y);await page.mouse.down()
      await page.mouse.move(x+dx,y+dy,{steps:5});await page.mouse.up()
    }
  }
  await wait(0)
  assert(await page.locator('#mirror').evaluate(c=>!!c.getContext('webgl2')))
  await shot('start')
  if(!mobile){
    await click('#help');await click('#photos')
    assert.equal(await page.locator('#gallery img').evaluateAll(img=>img.filter(i=>i.naturalWidth>100).length),4)
    await shot('gallery')
    await click('#shut');await click('#close')
  }
  await tap();await wait(1);await page.waitForTimeout(350)
  await drag(await marker(),-56,-9);await wait(2)
  await click('#color');await tap();await wait(3)
  await click('#undo');await wait(2)
  await click('#hold');await wait(2,'free');await shot('loose')
  await click('#hold');await wait(2)
  await click('#side');await click('#zoom');await shot('side')
  await click('#clean');assert(!(await page.locator('main').isVisible()))
  await click('#restore');await click('#zoom');await click('#side')
  await click('#reset');await wait(0)
  await click('#speed');assert.equal(await page.textContent('#speed'),'0.5×')
  await click('#play');await wait(1)
  await click('#play');const before=await page.getAttribute('body','data-step')
  await page.waitForTimeout(520)
  assert.equal(await page.getAttribute('body','data-step'),before)
  await click('#reset');await click('#color')
  console.log(suffix,'分束、拖交、换手、退回、松手再握、转面、近看、净景和慢放暂停通过')
  await click('[data-mode=french]');await move(3);await wait(3);await page.waitForTimeout(420)
  await tap();await wait(4);await tap();await wait(5)
  await move(15);await wait(15);await shot('french')
  await click('[data-mode=dutch]');await wait(15);await shot('dutch')
  await move(28);await wait(28,'free');await shot('dutch-end')
  await click('[data-mode=classic]');await wait(0)
  await move(15);await wait(15);await click('#next');await wait(16)
  await shot('bound')
  await click('#next')
  if(mobile){await page.waitForTimeout(1110);await page.screenshot({path:path.join(dir,'wind.png')})}
  await wait(17);await click('#next');await wait(18)
  await click('#next');await wait(19,'pinned');await shot('bun')
  await click('#next');await wait(16,'free');await page.waitForTimeout(3100);await shot('drop')
  await click('#next');await wait(16)
  if(!mobile){
    await page.goto(src+'?play=1')
    await wait(1)
    await page.waitForFunction(()=>document.body.dataset.hand==='pinned',null,{timeout:180000})
    await shot('autoplay')
  }
  console.log(suffix,'加发、上压下穿同手对照、发圈、绕髻、塞尾、上夹、撤夹和再握通过')
  await page.close()
}
;(async()=>{
  const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
  try{
    const mode=process.argv[2]
    if(mode!=='touch')await exercise(browser,false)
    if(mode!=='desk')await exercise(browser,true)
    assert.deepEqual(errors,[])
    console.log('离线，无外部请求、页面错误或控制台错误')
  }finally{if(errors.length)console.log(errors);await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
