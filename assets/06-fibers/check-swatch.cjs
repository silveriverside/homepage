'use strict'
const {chromium}=require('playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs')
const assert=require('node:assert/strict')
const S=require('./swatch-core.js')
const hw=process.argv.includes('--hardware'),layout=process.argv.includes('--layout')
const out=path.resolve(__dirname,'../../shots/fibers',hw?'swatches':'swatches-sw')
const base=pathToFileURL(path.resolve(__dirname,'swatch.html')).href
const errors=[],warnings=new Set()
fs.mkdirSync(out,{recursive:true})
function watch(p){
  p.on('pageerror',e=>errors.push(e.stack))
  p.on('console',m=>{
    if(m.type()==='error')errors.push(m.text().slice(0,520))
    if(m.type()==='warning'&&!/ReadPixels|READ pixels/i.test(m.text()))warnings.add(m.text().slice(0,300))
  })
  p.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))errors.push('外部请求 '+r.url())})
  p.on('requestfailed',r=>errors.push('请求失败 '+r.url()))
  p.setDefaultTimeout(88000)
}
async function snap(p,name){
  await p.screenshot({path:path.join(out,name+'.jpg'),quality:95})
}
const ready=p=>p.waitForFunction(()=>window.__swatch?.ready)
async function load(p,query){
  await p.goto(base+query);await ready(p)
}
async function sizes(p){
 const errors=[]
 let n=0
 const dims=[[320,568],[360,640],[375,667],[390,844],[412,916],[500,735],[660,856],
   [768,1024],[890,1024],[1024,767],[1366,768],[1536,864],[1920,1080],[1024,541],[959,613],
   [568,320],[667,375],[844,390],[896,414],[932,430],[740,360],[640,420]]
 for(const [width,height] of dims){
   await p.setViewportSize({width,height})
   const r=await p.evaluate(()=>{
     const a=window.__swatch,bad=[]
     const modes=document.querySelector('#expand').offsetWidth?['','expand','expandView']:['']
     for(const mode of modes){
     if(mode)document.getElementById(mode).click()
     for(const [cols,rows] of [[6,12],[12,6],[12,12]]){
       a.apply(Swatch.preset('rib',cols,rows,2))
       for(const sel of ['body','header','main','.editor','#shop','.tools','.commands','.reader','.key','.top']){
         const el=document.querySelector(sel)
         if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)bad.push([sel,cols,rows,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
       }
       for(const sel of ['#grid','#swatch']){
          const rect=document.querySelector(sel).getBoundingClientRect()
          if((sel==='#grid'&&mode==='expandView')||(sel==='#swatch'&&mode==='expand'))continue
          if(rect.height<85||rect.width<70||rect.right>innerWidth||rect.bottom>innerHeight)bad.push([sel,cols,rows,rect.width,rect.height])
       }
       for(const el of document.querySelectorAll('header a,header button,select,main button,main input')){
         if(!el.offsetWidth)continue
         const r=el.getBoundingClientRect(),o=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)
         if(r.x<-.5||r.right>innerWidth+.5||r.y<-.5||r.bottom>innerHeight+.5||!el.contains(o))bad.push([el.id||el.className,cols,rows,Math.round(r.x),Math.round(r.y),o?.className])
       }
     }
     if(mode)document.getElementById(mode).click()
     }
     return {bad,n:modes.length*3}
   })
   n+=r.n
   if(r.bad.length)errors.push([width,height,r.bad.length,r.bad.slice(0,12)])
 }
 console.log('画面尺寸',n,JSON.stringify(errors))
 assert.equal(errors.length,0)
}
async function shape(p){
 return p.evaluate(()=>{
   const a=__swatch,s=a.studio
   const img=document.createElement('canvas'),pen=img.getContext('2d')
   img.width=200;img.height=140
   pen.drawImage(s.canvas,0,0,img.width,img.height)
   const data=pen.getImageData(0,0,img.width,img.height).data
   let n=0
   for(let i=0;i<data.length;i+=4)if(data[i+3]>130&&data[i]+data[i+1]+data[i+2]<640)n++
   return [a.code,a.step,a.sample.cols,a.sample.rows,s.sim.model.lines.length,s.sim.model.knit.stitches.length,n]
 })
}
async function edit(p){
 const code=(await shape(p))[0]
 assert.equal(code,S.encode(S.preset()))
 await snap(p,'start')
 await p.selectOption('#preset','stockinette');await ready(p)
 const start=await shape(p)
 assert.equal(start[0],S.encode(S.preset('stockinette')))
 assert.ok(start[6]>1000)
 const rect=await p.locator('#grid').boundingBox()
 const point=(c,r)=>[rect.x+rect.width*(c+.5)/9,rect.y+rect.height*(8.5-r)/9]
 await p.mouse.move(...point(1,2));await p.mouse.down()
 await p.mouse.move(...point(7,2),{steps:3})
 await p.mouse.up();await ready(p)
 let cells=await p.evaluate(()=>__swatch.sample.cells)
 assert.equal(cells.slice(18,27),'KPPPPPPPK')
 assert.equal((await shape(p))[1],2)
 await p.click('#undoBtn');await ready(p)
 assert.equal((await shape(p))[0],start[0])
 await p.click('#redoBtn');await ready(p)
 assert.equal((await shape(p))[0],S.encode({...S.preset(),cells}))
 await p.click('#grid [data-index="0"]');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.focus),0)
 await p.click('#mirror');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.sample.cells[8]),'P')
 await p.click('#invert');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.sample.cells[8]),'K')
 await p.press('#grid [data-index="8"]','ArrowUp')
 await p.keyboard.press('Space');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.focus),17)
 assert.ok(await p.locator('#dir').innerText().then(x=>x.includes('反面')))
 await p.selectOption('#cols','12');await p.selectOption('#rows','12');await ready(p)
 assert.deepEqual((await shape(p)).slice(2,6),[12,12,1,144])
 await p.click('#dyes button:nth-child(6)');await ready(p)
 const id=(await shape(p))[0]
 assert.equal(S.decode(id).dye,5)
 await p.reload();await ready(p)
 assert.equal((await shape(p))[0],id)
 await p.click('#help');await p.fill('#recipe','999.2!');await p.click('#applyCode')
 assert.match(await p.innerText('#status'),/无法/)
 await p.fill('#recipe',code);await p.click('#applyCode');await ready(p)
 assert.equal((await shape(p))[0],code)
 // 最底行测试首帧回退越界，反面行检测错误地跟到上一行的情况。
 await p.click('#walk')
 await p.waitForFunction(()=>__swatch.walk&&__swatch.focus>=0)
 assert.equal(await p.evaluate(()=>__swatch.step),0)
 await p.click('#left .row:visible')
 await p.waitForFunction(()=>__swatch.walk&&__swatch.focus>=0)
 assert.equal(await p.evaluate(()=>__swatch.step),7)
 await snap(p,'trace')
 await p.evaluate(()=>{if(__swatch.walk)document.querySelector('#walk').click()})
 await p.click('#back');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.studio.yaw),Math.PI)
 await p.click('#front');await ready(p)
 await p.evaluate(()=>{const el=document.querySelector('#pull');el.value=82;el.dispatchEvent(new Event('input'))})
 await p.waitForFunction(()=>__swatch.studio.sim.steps>5)
 await p.click('#stress');await snap(p,'stress')
 await p.click('#reset');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.studio.sim.tension),0)
 const [x,y]=await p.evaluate(()=>{
   const s=__swatch.studio,r=s.canvas.getBoundingClientRect()
   for(let x=s.w/2;x<s.w*.68;x+=5)for(let y=s.h/2;y<s.h*.7;y+=5)if(s.pick(x,y,0))return [x+r.x,y+r.y]
   return []
 })
 assert.ok(x&&y)
 await p.mouse.click(x,y);await ready(p)
 assert.ok(await p.evaluate(()=>__swatch.focus>=0))
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+26,y+18,{steps:3})
 await p.waitForFunction(()=>__swatch.studio.sim.grab&&__swatch.studio.sim.capture().displacement>.01)
 await p.mouse.up()
 assert.equal(await p.evaluate(()=>__swatch.studio.sim.grab),null)
 await p.click('#reset')
 for(const [j,k] of S.patterns.entries()){
   await p.selectOption('#preset',k[0])
   await p.click('#dyes button:nth-child('+(j+1)+')');await ready(p)
   assert.equal((await shape(p))[0],S.encode(S.preset(k[0],9,9,j)))
   assert.ok((await shape(p))[6]>300)
 }
 const [f]=await Promise.all([p.waitForEvent('download'),p.click('#save')])
 await f.saveAs(path.join(out,'export.png'))
 const file=fs.readFileSync(path.join(out,'export.png'))
 assert.deepEqual([file.readUInt32BE(16),file.readUInt32BE(20)],[2100,2020])
 assert.ok(file.length>110000)
 console.log('绘制、撤销、图样码、翻片、选针、导出、八种花样和受力均通过。')
}
async function mobile(b){
 const p=await b.newPage({offline:true,viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,reducedMotion:'reduce'})
 watch(p)
 await load(p,'#stockinette')
 await p.tap('#grid [data-index="4"]');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.sample.cells[4]),'P')
 await p.tap('#expand');await p.waitForFunction(()=>!document.querySelector('#stage').clientWidth)
 await p.tap('#undoBtn');await snap(p,'grid-phone')
 assert.equal(await p.evaluate(()=>__swatch.sample.cells[4]),'K')
 await p.tap('#expand');await ready(p)
 await p.tap('#expandView');await ready(p)
 await p.tap('#back');await ready(p)
 assert.equal(await p.evaluate(()=>__swatch.studio.yaw),Math.PI)
 await snap(p,'back-phone')
 await p.tap('#expandView')
 await p.selectOption('#preset','heart')
 await p.tap('#dyes button:nth-child(2)')
 await ready(p);await snap(p,'phone')
 await p.setViewportSize({width:844,height:390});await ready(p);await snap(p,'flat-phone')
 await p.close()
 console.log('模拟触摸、放大、切换和转屏通过。')
}
async function main(){
 const b=await chromium.launch({args:hw?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']})
 try{
   const p=await b.newPage({viewport:{width:hw?1392:1024,height:hw?864:675},reducedMotion:'reduce',offline:true})
   watch(p)
   await load(p,'')
   console.log(await p.evaluate(()=>{const gl=__swatch.studio.renderer.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}))
   assert.equal(await p.evaluate(()=>document.querySelectorAll('[id]').length===new Set([...document.querySelectorAll('[id]')].map(b=>b.id)).size),true)
   if(layout)await sizes(p)
   else{
     await edit(p)
     await load(p,'?embed=1&back=1#rib')
     assert.equal(await p.locator('header').isVisible(),false)
     assert.equal(await p.evaluate(()=>__swatch.studio.canvas.clientHeight),p.viewportSize().height)
     assert.ok((await shape(p))[6]>350)
     assert.equal((await shape(p))[0],S.encode(S.open('rib')))
     await snap(p,'embed')
     await p.close()
     await mobile(b)
   }
   assert.deepEqual(errors,[])
   console.log('浏览器警告',Array.from(warnings))
 }finally{await b.close()}
}
main().catch(e=>{console.error(e,errors);process.exitCode=1})