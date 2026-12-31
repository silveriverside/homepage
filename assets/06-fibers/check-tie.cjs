// node check-tie.cjs [--hardware]。断网读取文件，检查浏览器回放与命令行积分、交互、嵌入与窄屏。
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),path=require('node:path')
const assert=require('node:assert/strict')
const {ids,make}=require('./tie-plans.js'),{Tying}=require('./tie-physics.js')
const hardware=process.argv.includes('--hardware')
const out=path.resolve(__dirname,'../../shots/fibers',hardware?'device':'software')
const file=pathToFileURL(path.resolve(__dirname,'tie.html')).href
const errors=[]
fs.mkdirSync(out,{recursive:true})
const ready=p=>p.waitForFunction(()=>window.__tying?.ready)
const shot=(p,name)=>p.screenshot({path:path.join(out,'tying-'+name+'.png')})
function listen(p){
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,420))})
  p.on('request',r=>{if(!/^(file:|blob:|data:)/.test(r.url()))errors.push(r.url())})
  p.on('requestfailed',r=>errors.push(r.url()+' '+r.failure().errorText))
  p.setDefaultTimeout(60000)
}
async function open(p,s='?paused=1'){
  await p.goto(file+s)
  await ready(p)
  await p.evaluate(()=>document.fonts.ready)
}
async function checkBook(p){
  await open(p)
  const renderer=await p.evaluate(()=>{
    const gl=__tying.studio.renderer.getContext()
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  })
  console.log(renderer)
  assert.equal(await p.locator('#grid button').count(),20)
  assert.equal(await p.locator('#grid img').evaluateAll(arr=>arr.every(e=>!!e.naturalWidth)),true)
  let n=0,maxPosition=0
  for(const id of ids){
    const r=new Tying(make(id)),end=r.seek(r.total)
    const q=await p.evaluate(id=>{
      const a=__tying
      a.select(id)
      const r=a.run,st=a.studio
      const c=document.createElement('canvas');c.width=167;c.height=111
      const g=c.getContext('2d',{willReadFrequently:true})
      const data=[]
      for(const k of [0,Math.round(.54*r.total),r.total]){
        const f=a.seek(k)
        g.clearRect(0,0,c.width,c.height);g.drawImage(st.canvas,0,0,c.width,c.height)
        const pixels=g.getImageData(0,0,c.width,c.height).data
        let color=0
        for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]>180&&pixels[i]+pixels[i+1]+pixels[i+2]<635)color++
        data.push({color,step:f.step})
      }
      const p=r.current.p.slice()
      a.seek(r.plan.phases[1].frame)
      const q=a.seek(r.total)
      return {id:r.plan.id,data,last:Array.from(q.p),steps:r.total,peak:q.peak,
        number:document.querySelector('#number').value,count:document.querySelectorAll('#stepList .phase').length,
        link:document.querySelector('#model').hash,art:document.querySelector('#atlas').hash,
        replay:q.p.every((x,i)=>x===p[i])&&q.p.every((x,i)=>x===st.sim.p[i])}
    },id)
    assert.equal(q.id,id);assert.equal(q.link,'#'+id);assert.equal(q.art,'#'+id)
    assert.equal(q.count,r.plan.phases.length)
    assert.equal(q.steps,r.total);assert.equal(q.number,String(ids.indexOf(id)+1).padStart(2,'0'))
    assert.ok(q.replay)
    assert.ok(q.data.every(row=>row.color>35),id+' 无绳 '+JSON.stringify(q.data))
    assert.ok(Math.abs(q.peak-end.peak)<1e-4,id+' 峰值')
    for(let j=0;j<end.p.length;j++)maxPosition=Math.max(maxPosition,Math.abs(q.last[j]-end.p[j]))
    assert.ok(maxPosition<.005,id+' 浏览器位置 '+maxPosition)
    if([1,7,8,12,16,18,19,20].includes(n+1))await shot(p,q.number+'-end')
    n++
  }
  console.log(n,'结起始、中段、成结均有画面。浏览器末步与 Node 最大位置差',maxPosition)
}
async function interaction(p){
  await p.setViewportSize({width:1160,height:770})
  await open(p)
  const now=()=>p.evaluate(()=>__tying.frame)
  const at=step=>p.waitForFunction(step=>__tying.ready&&__tying.frame===step,step)
  const mark=(key,n)=>p.keyboard.press(key).then(()=>at(n))
  await shot(p,'start')
  await p.click('#next');await at(336)
  await mark('Shift+ArrowRight',337)
  await mark('Shift+ArrowLeft',336)
  await p.locator('#stepList .phase').nth(2).click();await at(530)
  await mark('ArrowLeft',336)
  await mark('ArrowRight',530)
  await p.locator('#speed').selectOption('2')
  await p.click('#one')
  await p.waitForFunction(()=>!__tying.playing&&__tying.frame===804)
  await p.click('#prev');await at(530)
  await p.click('#play');await p.waitForFunction(()=>__tying.playing&&__tying.frame>530)
  await p.keyboard.press('Space')
  assert.equal(await p.evaluate(()=>__tying.playing),false)
  await mark('End',1440)
  await mark('Home',0)
  const bar=await p.locator('.bar').boundingBox()
  await p.mouse.move(bar.x+.28*bar.width,bar.y+.5*bar.height)
  await p.mouse.down();await p.mouse.move(bar.x+.44*bar.width,bar.y+.5*bar.height,{steps:4});await p.mouse.up()
  await p.waitForFunction(()=>__tying.ready&&Math.abs(__tying.frame-634)<7)
  await shot(p,'crossing')
  const area=await p.locator('#scene').boundingBox()
  const x=area.x+area.width*.5,y=area.y+area.height*.5
  await p.click('#fullCam')
  const yaw=await p.evaluate(()=>__tying.studio.yaw)
  await p.mouse.move(x,y);await p.mouse.down()
  await p.mouse.move(x+66,y-16,{steps:4});await p.mouse.up()
  await p.mouse.wheel(0,-180)
  await p.waitForFunction(y=>__tying.studio.yaw>y+.1&&__tying.graphics.lens.zoom>1.15,yaw)
  await p.keyboard.down('Shift')
  await p.mouse.move(x,y);await p.mouse.down()
  await p.mouse.move(x+26,y+11,{steps:3});await p.mouse.up()
  await p.keyboard.up('Shift')
  await p.click('#reset')
  await p.waitForFunction(()=>__tying.graphics.lens.zoom===1&&__tying.graphics.lens.shift[0]===0)
  await p.click('#reverse')
  await p.waitForFunction(k=>__tying.studio.yaw>=k+Math.PI-.0001,yaw)
  await p.click('#marks');await p.click('#strain')
  await ready(p)
  assert.ok(await p.locator('#gripLegend').isVisible()&&await p.locator('#scale').isVisible())
  await shot(p,'heat')
  await p.click('#autoCam');await p.click('#strain');await p.click('#marks')
  await p.click('#solo')
  await p.waitForFunction(()=>__tying.studio.w===innerWidth&&__tying.studio.h===innerHeight)
  await p.click('#exit')
  await p.click('#loop');assert.equal(await p.evaluate(()=>__tying.repeat),1)
  await p.click('#loop');assert.equal(await p.evaluate(()=>__tying.repeat),2)
  await p.click('#loop');assert.equal(await p.evaluate(()=>__tying.repeat),0)
  await p.click('#catalog');await shot(p,'picker')
  await p.locator('#grid [data-id=slip]').click();await at(0)
  assert.equal(await p.evaluate(()=>__tying.plan.id),'slip')
  await p.click('#extract')
  await p.waitForFunction(()=>__tying.frame>1440&&__tying.playing)
  await p.click('#play');await mark('End',3000)
  const ratio=await p.evaluate(()=>{
    const {p}=__tying.current
    return Math.hypot(...[0,1,2].map(i=>p[i]-p[p.length-3+i]))/__tying.run.length
  })
  assert.ok(ratio>.995)
  await p.click('#about')
  await shot(p,'help')
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
  const lines=fs.readFileSync(await download.path(),'utf8').trimEnd().split(/\r?\n/)
  assert.equal(lines.length,3002)
  assert.ok(lines[1441].includes('改拉短尾')&&lines.at(-1).startsWith('3000,25.000000'))
  await p.keyboard.press('Escape')
  await p.click('#again');await p.waitForFunction(()=>__tying.run.total===1440)
  await p.click('#nextKnot');await ready(p)
  assert.ok(p.url().endsWith('#butterfly'))
  await p.goBack();await p.waitForFunction(()=>__tying.plan.id==='slip')
  await p.click('#prior');await ready(p)
  assert.ok(p.url().endsWith('#figure-loop'))
  await mark('Home',0)
  assert.equal(await now(),0)
  console.log('时间轴、单步、镜头、抓点、活结续算和 CSV 通过')
}
async function release(p){
  await open(p,'?paused=1&t=6.87#overhand')
  const take=()=>p.evaluate(()=>[__tying.frame,Array.from(__tying.current.p),__tying.graphics.lens.zoom])
  const before=await take()
  await p.click('#release')
  await p.waitForFunction(()=>__tying.trial?.sim.steps>12)
  await p.click('#hold')
  const first=await p.evaluate(()=>__tying.trial.sim.steps)
  await p.click('#gravity')
  await p.locator('#friction').fill('.68')
  const [x,y]=await p.evaluate(()=>{
    const st=__tying.studio,s=st.sim,a=st.canvas.getBoundingClientRect()
    for(let i=s.n-2;i>1;i--){
      const [x,y]=st.project(new THREE.Vector3(...s.p.slice(3*i,3*i+3)))
      if(x>25&&x<st.w-85&&y>75&&y<st.h-75&&st.pick(x,y)?.i>1)return [x+a.x,y+a.y]
    }
    throw Error('未找到可拖动位置')
  })
  await p.mouse.move(x,y);await p.mouse.down()
  await p.waitForFunction(()=>__tying.trial.hold!=null)
  await p.mouse.move(x-47,y+42,{steps:6})
  await p.waitForFunction(j=>__tying.trial.sim.steps>=j+12,first)
  await p.mouse.up();await ready(p)
  const [down,mu,free,peak,active]=await p.evaluate(()=>{
    const a=__tying
    return [a.trial.factor,a.trial.sim.material.friction,!a.trial.hold,a.current.peak,a.playing]
  })
  assert.deepEqual([down,mu,free,active],[0,.68,true,false])
  assert.ok(peak<.13)
  await shot(p,'release')
  await p.click('#retry');await p.waitForFunction(()=>__tying.trial.sim.steps>2)
  await p.click('#return');await ready(p)
  assert.equal(await p.evaluate(()=>__tying.trial),null)
  assert.deepEqual(await take(),before)
  await p.keyboard.press('l');await p.waitForFunction(()=>__tying.trial.sim.steps>=2)
  await p.keyboard.press('Escape');await ready(p)
  assert.deepEqual(await take(),before)
  console.log('试拉、重力与摩擦、返回缓存通过')
}
async function touch(page){
  const b=page.context().browser()
  const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
    deviceScaleFactor:1.5,offline:true,reducedMotion:'reduce'})
  listen(p)
  const session=await p.context().newCDPSession(p)
  async function finger(type,pts=[]){
    await session.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))})
  }
  try{
    await open(p,'?paused=1&t=4.92#overhand')
    await p.tap('#duo')
    await p.tap('#weight')
    await p.waitForFunction(()=>__tying.ready&&__tying.weighted&&__tying.pair)
    const r=await p.locator('#rear').boundingBox(),x=r.x+r.width*.5,y=r.y+r.height*.5
    await finger('Start',[[x-23,y],[x+23,y]])
    for(let j=1;j<=5;j++)await finger('Move',[[x-23-6*j,y+2*j],[x+23+6*j,y+2*j]])
    await finger('End')
    await p.waitForFunction(()=>__tying.graphics.lens.zoom>1.8&&__tying.pair.lens.zoom===__tying.graphics.lens.zoom)
    await p.tap('#reset')
    await p.tap('#duo')
    await ready(p)
    const a=await p.locator('.bar').boundingBox()
    const pt=u=>[a.x+u*a.width,a.y+.5*a.height]
    await finger('Start',[pt(.42)])
    for(let j=1;j<=6;j++)await finger('Move',[pt(.42+j*.04)])
    await finger('End')
    await p.waitForFunction(()=>__tying.ready&&Math.abs(__tying.frame-950)<36)
    const orig=await p.evaluate(()=>__tying.frame)
    await p.tap('#release')
    await p.waitForFunction(()=>__tying.trial?.sim.steps>7)
    await p.tap('#hold');await p.tap('#gravity')
    const [tx,ty]=await p.evaluate(()=>{
      const st=__tying.studio,s=st.sim,box=st.canvas.getBoundingClientRect()
      for(let i=2;i<s.n-1;i++){
        const [x,y]=st.project(new THREE.Vector3(...s.p.slice(3*i,3*i+3)))
        if(x>52&&x<st.w-85&&y>98&&y<st.h-100&&st.pick(x,y,18)?.i>1)return [box.x+x,box.y+y]
      }
      throw Error('未找到持点外的可拖动位置')
    })
    await finger('Start',[[tx,ty]])
    await p.waitForFunction(()=>__tying.trial.hold!=null)
    for(let i=1;i<=8;i++)await finger('Move',[[tx+4*i,ty+3*i]])
    await finger('End')
    await p.waitForFunction(()=>!__tying.trial.hold)
    await shot(p,'touch-trial')
    await p.tap('#return')
    await p.waitForFunction(orig=>__tying.ready&&__tying.frame===orig,orig)
    await p.tap('#catalog')
    await p.tap('#grid button[data-id=slip]')
    await ready(p)
    await p.tap('#outline')
    await p.locator('#menu button').nth(2).tap()
    await p.waitForFunction(()=>__tying.ready&&__tying.frame===498)
    await shot(p,'touch-step')
    await p.tap('#one')
    await p.waitForFunction(()=>!__tying.playing&&__tying.frame===680)
    await p.tap('#extract')
    await p.waitForFunction(()=>__tying.frame>1440)
    await p.tap('#play')
    await p.setViewportSize({width:844,height:390})
    await p.tap('#duo')
    await p.waitForFunction(()=>__tying.ready&&__tying.pair&&__tying.studio.h<330)
    await shot(p,'touch-landscape')
    console.log('模拟触屏通过。双指缩放、时间条、拖绳、换结、单步、抽脱与横竖屏')
  }finally{await p.close()}
}
async function weight(p){
  await p.setViewportSize({width:1330,height:796})
  await open(p,'?weight=1&pair=1&paused=1&t=11.6#figure-eight')
  const state=()=>p.evaluate(()=>{
    const a=__tying
    return {frame:a.frame,g:a.run.sim.gravity,on:a.weighted,v:Array.from(a.current.p),pair:!!a.pair,
      pressed:document.querySelector('#weight').getAttribute('aria-pressed'),lens:a.graphics.lens.zoom,
      link:decodeURIComponent(document.querySelector('#checks').getAttribute('href'))}
  })
  const a=await state()
  assert.ok(a.g>0&&a.on&&a.pair&&a.pressed==='true'&&a.link==='自重数据.csv')
  await shot(p,'weight')
  await p.click('#weight')
  await ready(p)
  const b=await state()
  assert.ok(b.g===0&&!b.on&&b.pair&&b.frame===a.frame&&b.link==='打结数据.csv')
  const maxDelta=Math.max(...a.v.map((v,i)=>Math.abs(v-b.v[i])))
  assert.ok(maxDelta>.1)
  await p.keyboard.press('w');await ready(p)
  assert.deepEqual(await state(),a)
  await p.click('#release')
  await p.waitForFunction(()=>__tying.trial?.sim.steps>1)
  assert.equal(await p.locator('#weight').isVisible(),false)
  await p.click('#return');await ready(p)
  assert.deepEqual(await state(),a)
  await p.click('#duo')
  const check=await p.evaluate(()=>{
    __tying.select(7,{extract:true});__tying.seek(3000)
    const q=__tying
    return [q.weighted,q.frame,q.current.peak,q.run.sim.gravity]
  })
  assert.ok(check[0]&&check[1]===3000&&check[2]<.01&&check[3]>0)
  await p.click('#about')
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
  assert.ok(download.suggestedFilename().includes('自重'))
  const lines=fs.readFileSync(await download.path(),'utf8').trimEnd().split(/\r?\n/)
  assert.equal(lines.length,3002)
  assert.ok(lines.every((l,i)=>!i||Math.abs(+l.split(',').at(-1)-check[3])<.000001))
  await p.keyboard.press('Escape')
  await p.keyboard.press('w');await ready(p)
  await p.keyboard.press('w');await ready(p)
  assert.equal((await state()).frame,3000)
  let err=0
  for(const id of ids){
    const q=make(id)
    q.weighted=true
    const ref=new Tying(q),f=ref.seek(ref.total)
    const g=await p.evaluate(id=>{
      const t=__tying
      t.select(id)
      const a=t.seek(t.run.total)
      return {weighted:t.weighted,g:t.run.sim.gravity,p:Array.from(a.p)}
    },id)
    assert.ok(g.weighted&&g.g===ref.sim.gravity&&g.p.length===f.p.length)
    g.p.forEach((x,j)=>{err=Math.max(err,Math.abs(x-f.p[j]))})
    assert.ok(err<.005,id+' 自重位置 '+err)
  }
  console.log('20 个结加自重，浏览器和 Node 末帧最大差',err)
  console.log('重算、返回、松手、抽脱、CSV 通过。八字结切换时最大坐标差',maxDelta)
}
async function pair(p){
  await p.setViewportSize({width:1334,height:793})
  await open(p,'?pair=1&paused=1&t=5.1')
  const inspect=()=>p.evaluate(()=>{
    const a=__tying,f=a.current,A=a.studio,B=a.pair.st
    const v=new THREE.Vector3()
    let maxError=0,hidden=0
    for(let i=0;i<A.sim.n;i++){
      const x=f.p[3*i],y=f.p[3*i+1],z=f.p[3*i+2]
      v.set(x,y,z)
      const q=A.project(v.clone()),r=B.project(v.clone())
      const z0=v.clone().applyMatrix4(A.body.matrixWorld).z
      const z1=v.clone().applyMatrix4(B.body.matrixWorld).z
      maxError=Math.max(maxError,Math.abs(q[0]+r[0]-A.w),Math.abs(q[1]-r[1]),Math.abs(z0+z1))
      if(TieCamera.occluded(A,x,y,z,{i},f)!==TieCamera.occluded(B,x,y,z,{i},f))hidden++
    }
    return {maxError,hidden,same:f.p.every((v,i)=>v===A.sim.p[i]&&v===B.sim.p[i]),
      w:A.w,h:A.h,sameCamera:a.graphics.lens.keys===a.pair.lens.keys}
  })
  let maxError=0,hidden=0
  async function compare(){
    await ready(p)
    const q=await inspect()
    assert.ok(q.same&&q.sameCamera&&q.w>80&&q.h>65&&q.maxError<.005,JSON.stringify(q))
    maxError=Math.max(maxError,q.maxError);hidden+=q.hidden
  }
  await compare()
  await shot(p,'duo')
  const rear=await p.locator('#rear').boundingBox()
  const x=rear.x+.5*rear.width,y=rear.y+.5*rear.height
  const yaw=await p.evaluate(()=>__tying.studio.yaw)
  await p.mouse.move(x,y);await p.mouse.down()
  await p.mouse.move(x+48,y+20,{steps:4});await p.mouse.up()
  await p.mouse.wheel(0,-180)
  await p.waitForFunction(yaw=>__tying.studio.yaw>yaw+.1&&__tying.graphics.lens.zoom>1.15,yaw)
  await p.keyboard.down('Shift');await p.mouse.down()
  await p.mouse.move(x+18,y-13,{steps:3});await p.mouse.up()
  await p.keyboard.up('Shift')
  await p.waitForFunction(()=>__tying.graphics.lens.shift[0]>20)
  await compare()
  await p.click('#release')
  await p.waitForFunction(()=>__tying.trial?.sim.steps>3&&!__tying.pair)
  await p.click('#return')
  await p.waitForFunction(()=>__tying.ready&&__tying.pair&&__tying.frame===612)
  await compare()
  await p.click('#fullCam');await compare()
  await p.click('#autoCam')
  for(let j=0;j<ids.length;j++){
    if(j===4)await p.setViewportSize({width:390,height:844})
    if(j===14)await p.setViewportSize({width:844,height:390})
    if(j===18)await p.setViewportSize({width:320,height:568})
    await p.evaluate(id=>{__tying.select(id);__tying.seek(Math.round(__tying.run.total*.56))},ids[j])
    await compare()
    if([6,16,18].includes(j))await shot(p,'duo-'+ids[j])
    if(ids[j]==='slip'){
      await p.evaluate(()=>{__tying.extract();__tying.seek(2760)})
      await compare()
    }
  }
  assert.ok(hidden>40)
  await p.keyboard.press('b')
  await p.waitForFunction(()=>__tying.ready&&!__tying.pair)
  await p.setViewportSize({width:831,height:570})
  await open(p,'?paused=1&pair=1&embed=1&t=16.4#prusik')
  await compare()
  assert.equal(await p.locator('.hud:visible').count(),0)
  await shot(p,'duo-embed')
  console.log('双面 20 结、抽脱、拖动、试拉往返、嵌入通过。最大投影及深度误差',maxError,'遮挡不同节点数',hidden)
}
async function other(p){
  await p.setViewportSize({width:758,height:480})
  await open(p,'?embed=1&paused=1&t=11.45#monkey')
  assert.equal(await p.locator('.hud:visible').count(),0)
  assert.deepEqual(await p.evaluate(()=>[__tying.plan.id,__tying.frame,__tying.studio.w,__tying.studio.h]),['monkey',1374,758,480])
  await shot(p,'embed')
  await open(p,'?play=1&playlist=1&t=12.87#constrictor')
  await p.waitForFunction(()=>__tying.plan.id==='cow'&&__tying.frame>10)
  await p.keyboard.press('Space')
  await open(p,'?release=1&paused=1&t=18.49#slip')
  assert.equal(await p.evaluate(()=>__tying.run.total),3000)
  await open(p,'?paused=1&all=1&sample=11')
  assert.equal(await p.evaluate(()=>__tying.plan.id+' '+__tying.mode),'double-sheet all')
  for(const [width,height,k,t] of [[1366,768,6,1303],[1024,768,19,1280],[820,1120,15,722],
    [768,590,8,1582],[390,844,7,598],[360,740,20,1335],[375,667,6,1200],[320,568,16,897],[844,390,17,738],[667,375,18,1911]]){
    await p.setViewportSize({width,height})
    await p.evaluate(([k,t])=>{__tying.select(k);__tying.seek(t)},[k,t])
    await ready(p)
    await shot(p,'width-'+width)
    const sizes=await p.evaluate(()=>{
      const canvas=document.querySelector('#scene').getBoundingClientRect()
      const view=document.querySelector('.switch').getBoundingClientRect()
      const tools=document.querySelector('.toolset').getBoundingClientRect()
      return [document.body.scrollWidth,document.body.scrollHeight,canvas.width,canvas.height,tools.left-view.right,tools.right]
    })
    assert.ok(sizes[0]<=width+2&&sizes[1]<=height+2&&sizes[2]>150&&sizes[3]>100&&sizes[4]>=3&&sizes[5]<width,width+' 尺寸 '+sizes)
    await p.click('#release');await ready(p)
    await shot(p,'trial-'+width)
    const reach=await p.locator('#return').boundingBox()
    assert.ok(reach&&reach.x+reach.width<=width+1&&reach.y+reach.height<=height+1,width+' 返回按钮')
    await p.click('#return')
    if(width===390){
      await p.click('#outline')
      await p.locator('#menu button').nth(1).click()
      await p.waitForFunction(()=>__tying.ready&&__tying.stage===1)
    }
  }
  console.log('纯画面、连播、地址参数及 10 种窗口通过')
}
;(async()=>{
  const args=hardware?['--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']
  const b=await chromium.launch({args:[...args,'--enable-webgl','--ignore-gpu-blocklist']})
  try{
    const context=await b.newContext({offline:true,viewport:{width:974,height:653},acceptDownloads:true})
    const p=await context.newPage();listen(p)
    const parts=process.argv.filter(a=>!a.startsWith('--')).slice(2)
    const tests={book:checkBook,ui:interaction,trial:release,other,pair,weight,touch}
    for(const k of (parts.length?parts:Object.keys(tests)))await tests[k](p)
    assert.deepEqual(errors,[])
    console.log('离线通过，没有运行错误或联网请求')
  }finally{
    if(errors.length)console.log(errors.slice(0,5))
    await b.close()
  }
})().catch(e=>{console.error(e);process.exitCode=1})
