'use strict'
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url')
const fs=require('node:fs'),assert=require('node:assert/strict')
const repo=path.resolve(__dirname,'../../shots/fibers')
const base=pathToFileURL(path.resolve(__dirname,'start.html')).href,hw=process.argv.includes('--hardware')
const folder=path.join(repo,hw?'start':'start-sw')
const bad=[]
function watch(p){
  p.on('pageerror',e=>bad.push(e.stack))
  p.on('console',msg=>{if(msg.type()==='error')bad.push(msg.text().slice(0,260))})
  p.on('request',r=>{if(!/^(file:|blob:|data:)/.test(r.url()))bad.push(r.url())})
  p.on('requestfailed',r=>{if(!r.failure()?.errorText.includes('ABORTED'))bad.push(r.url().slice(0,180))})
  p.setDefaultTimeout(95000)
}
async function snap(p,id){
  await p.screenshot({path:path.join(folder,id+'.jpg'),quality:95})
}
async function atlasMode(b){
  const p=await b.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  watch(p)
  await p.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null})
  await p.goto(base+'#58')
  await p.waitForFunction(()=>window.__desk?.ready&&flat.naturalWidth>0)
  assert.equal(await p.locator('#open').getAttribute('href'),'atlas.html#tuck')
  await p.tap('#flip')
  await p.waitForFunction(()=>flat.src.endsWith('tuck-back.webp')&&flat.naturalWidth>0)
  await snap(p,'no-gl')
  const sizes=[[320,568],[360,735],[390,844],[412,915],[568,320],[621,768],[680,720],[768,1024],[844,390],[851,580],[960,620],[970,760],[1024,768],[1152,864],[1366,768],[1600,900],[1920,1080]]
  // 避免反复建立渲染器。所有名称、按钮和链接均用实际字宽计算。
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    const errors=await p.evaluate(()=>{
      const errors=[]
      for(const {id,n} of FiberBook.items){
        __desk.select(id)
        const had=(q)=>document.querySelector(q),r=q=>had(q).getBoundingClientRect()
        if(document.documentElement.scrollWidth>innerWidth||r('#item').right>r('.actions').left||r('#item').top<r('.view').bottom-1)errors.push(id+' 布局')
        if(had('#item').scrollWidth>had('#item').clientWidth+2||r('#item').right<r('#item').left+60)errors.push(id+' 名称')
        if(had('#atlas').hash!=='#'+id||had('#play').hash!=='#'+id)errors.push(id+' 关联')
        if(n<=20&&had('#tie').hash!=='#'+id)errors.push(id+' 打结')
        if(n>=51&&had('#loom').hash!=='#'+__desk.item.motion)errors.push(id+' 动作')
        if(n>=51&&n<=55&&had('#swatch').hash!=='#'+id)errors.push(id+' 织图')
      }
      return errors
    })
    assert.deepEqual(errors,[],width+' 像素 '+errors.join(' '))
  }
  console.log(sizes.length+' 种视口 × 70 个样本，图册回退、切换和链接通过')
  await p.close()
}
async function run(){
  fs.mkdirSync(folder,{recursive:true})
  const b=await chromium.launch({args:hw?['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  try{
    const p=await b.newPage({viewport:{width:hw?1392:1024,height:hw?864:675},offline:true})
    watch(p)
    await p.goto(base)
    await p.waitForFunction(()=>window.__desk?.ready)
    assert.equal(await p.evaluate(()=>__desk.studio&&__desk.item.id),'stockinette')
    await snap(p,'first')
    const rect=await p.locator('#canvas').boundingBox(),x=rect.x+rect.width/2,y=rect.y+rect.height/2
    const angle=()=>p.evaluate(()=>__desk.studio.yaw)
    const before=await angle()
    await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+78,y+15,{steps:3});await p.mouse.up()
    assert.ok(Math.abs((await angle())-before)>.3)
    await p.mouse.dblclick(x,y)
    assert.equal(before,await angle())
    await p.click('#flip')
    assert.ok(Math.abs((await angle())-before-Math.PI)<1e-5)
    await p.keyboard.press('ArrowRight')
    assert.equal(await p.evaluate(()=>__desk.item.id),'garter')
    await p.keyboard.press('ArrowLeft')
    await p.click('#families button')
    assert.equal(await p.evaluate(()=>__desk.item.id),'carrick')
    if(hw||process.argv.includes('--full')){
      for(let k=1;k<=7;k++){
        await p.keyboard.press(String(k))
        await p.waitForFunction(k=>__desk.item.group===k-1,k)
        await snap(p,'g'+k)
      }
    }
    await p.goto(base+'?embed=1#single-crochet')
    await p.waitForFunction(()=>window.__desk?.ready)
    assert.ok(await p.evaluate(()=>__desk.item.id==='single-crochet'&&canvas.clientWidth===innerWidth&&!document.querySelector('#open').offsetWidth&&canvas.clientHeight===innerHeight))
    await snap(p,'embed')
    await p.close()
    const mobile=await b.newPage({offline:true,viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1.4})
    watch(mobile)
    await mobile.goto(base+'#tuck')
    await mobile.waitForFunction(()=>window.__desk?.ready)
    await mobile.tap('#flip')
    await mobile.tap('#next')
    assert.equal(await mobile.evaluate(()=>__desk.item.id),'pillar')
    await snap(mobile,'touch')
    await mobile.close()
    await atlasMode(b)
    assert.deepEqual(bad,[])
    console.log(hw?'硬件':'软件','总览普通、嵌入、模拟触屏与无 WebGL 图册已核对')
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})