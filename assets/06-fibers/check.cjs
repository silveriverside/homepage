// NODE_PATH 与 PLAYWRIGHT_BROWSERS_PATH 同仓库 tools/check-asset.js。
// node check.cjs [--full] [--hardware]。只开 file:// ，任何外部请求都算作错误。
const {chromium}=require('playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {items}=require('./catalog.js')
const references=require('./references.js')
const full=process.argv.includes('--full'),hardware=process.argv.includes('--hardware')
const out=path.resolve(__dirname,'../../shots/fibers',hardware?'device':'software')
const start=pathToFileURL(path.resolve(__dirname,'index.html')).href
const errors=[],warn=new Set()
fs.mkdirSync(out,{recursive:true})
function listen(page) {
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error')errors.push(m.text().slice(0,950))
    if(m.type()==='warning'&&!/ReadPixels|READ pixels/i.test(m.text()))warn.add(m.text().slice(0,340))
  })
  page.on('request',r=>{if(!/^(file:|data:|blob:)/.test(r.url()))errors.push('外部请求 '+r.url())})
  page.on('requestfailed',r=>errors.push('请求失败 '+r.url()))
  page.setDefaultTimeout(24000)
}
async function load(p,suffix=''){
  await p.goto(start+suffix)
  await p.waitForFunction(()=>window.__fibers?.ready)
  await p.evaluate(()=>document.fonts.ready)
}
async function snap(p,n){
  await p.screenshot({path:path.join(out,n+'.png')})
}
async function pixels(p){
  return p.evaluate(()=>{
    const el=document.querySelector('canvas'),test=document.createElement('canvas')
    const c=test.getContext('2d')
    test.width=160;test.height=136
    c.drawImage(el,0,0,test.width,test.height)
    const v=c.getImageData(0,0,test.width,test.height).data
    let shown=0,dark=0
    for(let i=0;i<v.length;i+=4){
      if(v[i+3]>64)shown++
      if(v[i]+v[i+1]+v[i+2]<608)dark++
    }
    return [shown,dark]
  })
}
async function verifyAll(p,embed){
  const ids=full?items:[12,24,38,42,48,51,56,57,58,60,61,64,65,66,68,69,70].map(i=>items[i-1])
  let loaded=0,small=1e6
  for(const it of ids){
    const info=await p.evaluate(async({id,embed})=>{
      const run=window.__fibers
      run.select(id)
      const a=run.studio
      if(!embed){
        document.querySelector('#sources').click()
        const link=document.querySelector('#tieLink'),id=run.id,n=FiberBook.find(id).n
        const loom=document.querySelector('#loomLink'),q=FiberBook.find(id)
        if(loom.hidden!==(n<51)||n>=51&&(!q.motion||loom.hash!=='#'+q.motion))throw Error('动作分解入口 '+id)
        const chart=document.querySelector('#chartLink'),edit=n>=51&&n<=55
        if(chart.hidden===edit||edit&&(chart.hash!=='#'+id||!document.querySelector('#refBody a[href="swatch.html#'+id+'"]'))||document.querySelector('#drawLink').hidden!==edit)throw Error('小样织图入口 '+id)
        if(link.hidden!==(n>20)||n<=20&&link.hash!=='#'+id)throw Error('打结入口 '+id)
        if(n<=20&&!document.querySelector('#refBody a[href="tie.html#'+id+'"]'))throw Error('图解入口 '+id)
        const imgs=Array.from(document.querySelectorAll('#refBody img'))
        await Promise.all(imgs.map(x=>x.decode()))
        document.querySelector('#drawer').close()
        return [run.id,imgs.length,a.sim.n,a.renderer.info.memory.geometries]
      }
      return [run.id,0,a.sim.n,a.renderer.info.memory.geometries]
    },{id:it.id,embed})
    assert.equal(info[0],it.id)
    assert.equal(info[1],embed?0:references[it.n-1].photos.length)
    assert.ok(info[2]>8&&info[3]<51,it.id+' 几何体数量异常 '+info[3])
    loaded+=info[1]
    const [alpha,dark]=await pixels(p)
    small=Math.min(small,dark)
    assert.ok(alpha>512&&dark>91&&dark<21000,it.id+' 画布异常 '+[alpha,dark])
    if(errors.length)throw Error(errors.slice(0,4).join('\n'))
  }
  console.log(embed?'嵌入':'普通',ids.length+' 个样本，'+loaded+' 张参考图，最少可辨像素 '+small)
}
async function gallery(p){
  await p.click('#all')
  const cards=p.locator('#tiles .tile')
  assert.equal(await cards.count(),items.length)
  await p.evaluate(()=>Promise.all(Array.from(document.querySelectorAll('#tiles img')).map(e=>{
    e.loading='eager'
    return e.decode()
  })))
  await snap(p,'gallery')
  for(const [word,n] of [['棒针',8],['钩针',5],['经编',2],['针织',10],['纺纱',5],['纺织',30],['C4B',1]]){
    await p.fill('#query',word)
    assert.equal(await cards.count(),n,word)
  }
  await p.fill('#query','Carrick')
  assert.equal(await cards.count(),1)
  await cards.first().click()
  await p.click('#sources')
  await p.locator('#refBody img').first().evaluate(e=>e.decode())
  await snap(p,'references')
  await p.locator('[data-photo]').first().click()
  await p.locator('#bigRef').evaluate(e=>e.decode())
  await p.keyboard.press('Escape')
  assert.ok(await p.locator('#drawer').isVisible())
  await p.click('#refBody [data-id]')
  assert.equal(await p.evaluate(()=>__fibers.id),items[items[11].other-1].id)
  await p.click('#all')
  await p.fill('#query','十字绣')
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(()=>__fibers.id),'cross')
  await p.click('#previous')
  assert.equal(await p.evaluate(()=>__fibers.id),items[45].id)
  await p.click('#following')
  await p.click('#help')
  assert.ok(await p.locator('#instructions').isVisible())
  await p.keyboard.press('Escape')
}
async function pickPoint(p){
  return p.evaluate(()=>{
    const a=__fibers.studio,b=a.canvas.getBoundingClientRect()
    for(const k of [.24,.48,.72,.13,.32]){
      const [x,y]=a.project(a.fibers.onPath(0,k))
      if(a.pick(x,y))return [b.x+x,b.y+y]
    }
    throw Error('未拾取到线材')
  })
}
async function manipulate(p){
  await p.evaluate(()=>__fibers.select(12))
  const f=p.locator('#fiber')
  const r=await f.boundingBox()
  const y0=await p.evaluate(()=>__fibers.studio.yaw)
  await p.mouse.move(r.x+29,r.y+26)
  await p.mouse.down()
  await p.mouse.move(r.x+115,r.y+92,{steps:3})
  await p.mouse.up()
  assert.ok(Math.abs(await p.evaluate(()=>__fibers.studio.yaw)-y0)>.1)
  await p.mouse.wheel(0,-190)
  await p.waitForFunction(()=>__fibers.studio.zoom>1.1)
  await p.click('#reset')
  const [x,y]=await pickPoint(p)
  await p.mouse.move(x,y);await p.mouse.down()
  await p.mouse.move(x+26,y+37,{steps:3})
  await p.waitForFunction(()=>__fibers.stats().displacement>.012&&__fibers.studio.sim.grab!==null)
  await snap(p,'pull')
  await p.mouse.up()
  assert.equal(await p.evaluate(()=>__fibers.studio.sim.grab),null)
  await p.click('#reset')
  await p.click('#reverse')
  await p.waitForFunction(y0=>__fibers.studio.yaw>y0+3.13,y0)
  await p.click('#reset')
  await p.click('#follow')
  await p.selectOption('#strand','1')
  await p.locator('#progress').evaluate(e=>{e.value=571;e.dispatchEvent(new Event('input'))})
  assert.equal(await p.locator('#percent').innerText(),'57%')
  assert.ok(await p.locator('#probe').isVisible())
  await snap(p,'route')
  await p.click('#cueNext')
  assert.equal(await p.locator('#cueNo').innerText(),'5 / 8')
  await p.click('#cuePrev')
  assert.equal(await p.locator('#cueNo').innerText(),'4 / 8')
  assert.equal(await p.evaluate(()=>__fibers.position),await p.evaluate(()=>__fibers.events[1][3].t))
  await p.click('#cueNext')
  await p.click('#run')
  await p.waitForFunction(()=>__fibers.position>__fibers.events[1][4].t+.004)
  await p.click('[data-look="heat"]')
  assert.equal(await p.evaluate(()=>__fibers.tracing),false)
  await p.click('#gravity')
  await p.locator('#load').evaluate(e=>{e.value=82;e.dispatchEvent(new Event('input'))})
  await p.waitForFunction(()=>__fibers.studio.sim.tension>.6)
  await p.click('#pluck');await p.click('#freeze')
  const a=await p.evaluate(()=>__fibers.stats())
  await p.waitForFunction(()=>__fibers.studio.peak>0&&document.getElementById('peak').textContent.includes('%'))
  assert.ok(await p.evaluate(()=>__fibers.studio.uniforms.magnitude.value>=__fibers.studio.peak))
  await snap(p,'strain')
  assert.ok(a.displacement>.01)
  assert.equal(await p.evaluate(()=>__fibers.stats().steps),a.steps)
  await p.click('[data-look="strand"]')
  const [file]=await Promise.all([p.waitForEvent('download'),p.click('#photo')])
  const src=await file.path()
  assert.ok(file.suggestedFilename().endsWith('.png')&&fs.statSync(src).size>4096)
  await p.click('#reset')
  assert.equal(await p.evaluate(()=>__fibers.stats().displacement),0)
}

async function needle(p){
  await p.evaluate(()=>__fibers.select(47))
  assert.equal(await p.locator('[data-look="strand"]').innerText(),'分段')
  await p.click('[data-look="strand"]')
  await p.click('#follow')
  await p.locator('#progress').evaluate(e=>{e.value=0;e.dispatchEvent(new Event('input'))})
  await p.click('#cueNext')
  await p.waitForFunction(()=>document.getElementById('probe').classList.contains('behind'))
  assert.equal(await p.locator('#cueLabel').innerText(),'从后续针脚下穿')
  await p.click('#cueNext')
  assert.equal(await p.locator('#cueLabel').innerText(),'入针，转到布背')
  await p.locator('#progress').evaluate(e=>{
    const [a,b]=__fibers.events[0].slice(2,4)
    e.value=(a.t+b.t)*500
    e.dispatchEvent(new Event('input'))
  })
  await p.waitForFunction(()=>document.getElementById('probe').classList.contains('behind'))
  await snap(p,'cross-face')
  await p.click('#trim')
  assert.equal(await p.evaluate(()=>__fibers.studio.uniforms.trimAfter.value),1)
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  await snap(p,'cross-draw')
  // 检查临时截断确实移除了右侧针脚的交互区域，求解器仍有整条线。
  const visible=()=>p.evaluate(()=>{
    const a=__fibers.studio,s=a.sim
    let count=0
    for(let i=0;i<s.n;i++){
      if(s.p[i*3+2]<.06||s.p[i*3]<.5)continue
      const [x,y]=a.project(new THREE.Vector3().fromArray(s.p,i*3))
      if(a.pick(x,y,0))count++
    }
    return [count,s.n]
  })
  const before=await visible()
  assert.equal(before[0],0)
  await p.keyboard.press('v')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  const after=await visible()
  assert.ok(after[0]>6&&after[1]===before[1])
  await p.click('#ground')
  assert.equal(await p.evaluate(()=>__fibers.studio.ground.visible),false)
  await snap(p,'cross-inside')
  await p.keyboard.press('b')
  assert.equal(await p.evaluate(()=>__fibers.studio.ground.visible),true)
  await p.click('#reset')
  await p.click('#reverse')
  await p.waitForFunction(()=>__fibers.studio.yaw>3.13)
  await snap(p,'cross-back')
  await p.evaluate(()=>__fibers.select(23))
  assert.equal(await p.locator('#ground').isVisible(),false)
}
// 只取不透明的头发像素，比较毛发表皮和拾取范围。横向发片远宽于线芯。
async function hair(p){
  const result=await p.evaluate(()=>{
    const a=__fibers.studio
    const c=document.createElement('canvas')
    c.width=a.w;c.height=a.h
    const ctx=c.getContext('2d',{willReadFrequently:true})
    const scores=[]
    a.post.uniforms.isolated.value=true
    try{
      for(const n of [22,23,26,27]){
        a.use(FiberBook.find(n).id)
        for(const yaw of [0,.62,-1.02]){
          a.yaw=yaw;a.setView();a.render()
          ctx.clearRect(0,0,a.w,a.h);ctx.drawImage(a.canvas,0,0,a.w,a.h)
          const d=ctx.getImageData(0,0,a.w,a.h).data
          let miss=0,count=0
          for(let y=4;y<a.h;y+=13)for(let x=6;x<a.w;x+=13){
            if(d[(x+y*a.w)*4+3]<=220)continue
            count++
            if(!a.pick(x,y,5))miss++
          }
          scores.push({n,yaw,miss,count})
        }
      }
    }finally{
      a.post.uniforms.isolated.value=false
      __fibers.select(12)
    }
    return scores
  })
  for(const r of result)assert.ok(r.count>95&&r.miss/r.count<.05,JSON.stringify(r))
  console.log('四种宽发片，十二视角，抽样未命中率最大 '+(100*Math.max(...result.map(r=>r.miss/r.count))).toFixed(2)+'%')
}
async function experiment(p){
  await p.evaluate(()=>__fibers.select(12))
  await p.click('#labToggle')
  assert.ok(await p.locator('#lab').isVisible())
  await p.click('#pins')
  assert.equal(await p.locator('#supports path').evaluate(e=>e.getAttribute('d').split('M').length-1),2)
  await p.locator('#bend').evaluate(e=>{e.value=135;e.dispatchEvent(new Event('input'))})
  await p.locator('#friction').evaluate(e=>{e.value=77;e.dispatchEvent(new Event('input'))})
  await p.locator('#memory').evaluate(e=>{e.value=55;e.dispatchEvent(new Event('input'))})
  assert.deepEqual(await p.evaluate(()=>__fibers.studio.sim.material),{memory:.55,friction:.77,bend:1.35})
  await p.click('#cycle')
  await p.waitForFunction(()=>__fibers.lab.session.mode==='done',null,{timeout:100000})
  const pulse=await p.evaluate(()=>{const a=__fibers.lab.session;return [a.history.length,a.sim.steps,a.sim.strength,a.sim.paused,Math.max(...a.history.map(e=>e.drive))]})
  assert.deepEqual(pulse,[181,360,0,true,.7])
  await snap(p,'cycle')
  const [csv]=await Promise.all([p.waitForEvent('download'),p.click('#csv')])
  const rows=fs.readFileSync(await csv.path(),'utf8').trim().split(/\r?\n/)
  assert.equal(rows.length,182)
  assert.equal(rows[1].split(',')[2],'0.000000')
  assert.equal(rows.at(-1).split(',')[2],'3.000000')
  await p.click('#tick')
  assert.equal(await p.evaluate(()=>__fibers.studio.sim.steps),361)
  await p.click('#original')
  assert.equal(await p.evaluate(()=>__fibers.studio.sim.material.memory),1)
  await p.click('#labHelp')
  assert.ok(await p.locator('#labHelpTitle').isVisible())
  await p.keyboard.press('Escape')
  await p.keyboard.press('l')
  assert.ok(await p.locator('.shelf').isVisible())
  await p.click('#sources')
  assert.equal(await p.getAttribute('#refBody a.paired','href'),'atlas.html#carrick')
  await p.keyboard.press('Escape')
}
async function walk(p){
  const seek=async v=>{
    await p.locator('#progress').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input'))},v)
    await p.waitForFunction(()=>!__fibers.studio.dirty)
  }
  // 动画独立于动力学暂停。让默认播放走出第一段，再测试低动态偏好和按步前进。
  await load(p,'?walk=1&paused=1#carrick')
  await p.waitForFunction(()=>__fibers.position>.012)
  assert.ok(await p.evaluate(()=>__fibers.studio.uniforms.together.value&&__fibers.studio.sim.steps===0))
  await load(p,'?walk=1&still=1#french')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  assert.equal(await p.locator('#strand').inputValue(),'-1')
  assert.equal(await p.evaluate(()=>__fibers.position),.48)
  await snap(p,'walk')
  const verifyHeads=()=>p.evaluate(()=>{
    const a=__fibers.studio,u=a.uniforms,at=__fibers.position
    const values=u.advances.value
    const ok=a.fibers.lines.every((_,m)=>{
      const t=a.schedule.progress(m,at),q=a.fibers.onPath(m,t)
      return [...q.toArray(),t].every((f,j)=>Math.abs(f-values[4*m+j])<1e-5)
    })
    return [ok,u.trimAfter.value,a.bands.every((b,k)=>b.pieces.every(([obj])=>obj.visible===(at>=a.schedule.bands[k])))]
  })
  assert.deepEqual(await verifyHeads(),[true,1,true])
  await seek(0)
  const count=await p.evaluate(()=>{
    const a=__fibers.studio
    return a.fibers.lines.filter((_,m)=>a.pick(...a.project(a.fibers.onPath(m,.4)),2)).length
  })
  assert.equal(count,0)
  const empty=await pixels(p)
  await p.click('#cueNext')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  assert.equal(await p.locator('#cueNo').innerText(),'1 / 10')
  assert.match(await p.locator('#cueLabel').innerText(),/左加发1.*第3束/)
  assert.ok(await p.locator('#probe').isVisible())
  assert.deepEqual(await verifyHeads(),[true,1,true])
  await p.selectOption('#strand','0')
  assert.ok(await p.evaluate(()=>!__fibers.studio.schedule&&!__fibers.studio.uniforms.together.value))
  await p.selectOption('#strand','-1')
  await seek(970)
  assert.deepEqual(await verifyHeads(),[true,1,true])
  const late=await pixels(p)
  assert.ok(late[1]>empty[1]+100)
  // 换到多股布样。只显示经线时，芯线仍在模拟，拾取结果不得来自尚未画出的纬线。
  await p.evaluate(()=>{__fibers.select(43);document.querySelector('#follow').click();document.querySelector('#trim').click()})
  await seek(128)
  const state=()=>p.evaluate(()=>{
    const a=__fibers.studio,n=a.sim.model.weave.nx
    const b=a.uniforms.advances.value,v=a.fibers.lines[n]
    let hit=0
    for(let i=0;i<100;i++){
      const p=a.pick(...a.project(a.fibers.onPath(n,i/100)),0)
      if(p&&a.sim.owner[p.i]===n)hit++
    }
    return [b[3],b[4*n+3],hit,v.cnt,a.sim.n]
  })
  const before=await state()
  assert.deepEqual(before.slice(0,3),[1,0,0])
  await p.click('#cueNext')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  assert.equal(await p.locator('#cueLabel').innerText(),'第 1 纬到右边')
  await seek(624)
  assert.equal(await p.locator('#cueLabel').innerText(),'第 7 纬向右走')
  await snap(p,'walk-weave')
  const after=await state()
  assert.ok(after[1]>.5&&after[2]>4)
  assert.deepEqual(before.slice(3),after.slice(3))
  await p.click('#traceEnd')
  assert.ok(await p.evaluate(()=>!__fibers.studio.schedule&&!__fibers.studio.uniforms.trimAfter.value))
  await load(p,'?embed=1&walk=1&still=1#net')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  assert.equal(await p.locator('#traceBar').isVisible(),false)
  assert.deepEqual(await verifyHeads(),[true,1,true])
  assert.ok((await pixels(p))[1]>120)
  await snap(p,'walk-embed')
  console.log('多股进度、显隐、拾取和发圈检查通过')
}
async function mobile(browser){
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2})
  listen(p)
  // 慢速光栅化时截图可能比走线过程耗时更久。把触控起点固定住，自动播放另在 walk 中检查。
  await load(p,'?sample=22&paused=1&still=1')
  await snap(p,'mobile')
  const c=await p.context().newCDPSession(p)
  async function touch(type,points){
    await c.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id,radiusX:5,radiusY:5}))})
  }
  const [x,y]=await pickPoint(p)
  await touch('touchStart',[[x,y]])
  await touch('touchMove',[[x-19,y-30]])
  await p.waitForFunction(()=>__fibers.stats().displacement>0)
  await touch('touchEnd',[])
  await touch('touchStart',[[100,421],[212,430]])
  await touch('touchMove',[[66,401],[265,430]])
  await touch('touchEnd',[])
  await p.waitForFunction(()=>__fibers.studio.zoom>1.25&&!__fibers.studio.sim.grab)
  await p.tap('#reset')
  await p.tap('#all')
  await p.fill('#query','卡里克')
  await p.tap('#tiles .tile')
  await p.tap('#sources')
  await snap(p,'mobile-guide')
  await p.tap('#drawer [data-close]')
  await p.tap('#follow')
  await snap(p,'mobile-route')
  assert.ok(await p.locator('#traceBar').isVisible())
  await p.tap('#trim')
  assert.equal(await p.evaluate(()=>__fibers.position),0)
  await p.tap('#cueNext')
  assert.ok(await p.evaluate(()=>__fibers.position>0&&__fibers.position<1))
  await snap(p,'mobile-cut')
  await p.tap('#traceEnd')
  await p.tap('#labToggle')
  await p.tap('#pins')
  await p.tap('#tick')
  await snap(p,'mobile-lab')
  await p.tap('#labClose')
  await p.setViewportSize({width:844,height:390})
  await p.tap('[data-group="3"]')
  await snap(p,'landscape')
  assert.equal(await p.evaluate(()=>__fibers.id),'plain')
  await p.setViewportSize({width:320,height:568})
  await load(p,'?walk=1&still=1#dutch')
  await p.waitForFunction(()=>!__fibers.studio.dirty)
  assert.ok(await p.locator('#traceBar').isVisible())
  await p.tap('#cueNext')
  await snap(p,'mobile-walk')
  assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth))
  await p.close()
}
;(async()=>{
  const args=hardware?['--use-angle=d3d11']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  const b=await chromium.launch({args:[...args,'--ignore-gpu-blocklist','--enable-webgl']})
  try{
    const p=await b.newPage({viewport:{width:1440,height:900}})
    listen(p)
    await load(p)
    console.log(await p.evaluate(()=>{
      const g=__fibers.studio.renderer.getContext()
      return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }))
    assert.equal(await p.evaluate(()=>__fibers.id),'carrick')
    await snap(p,'cover')
    await gallery(p)
    await p.setViewportSize({width:1040,height:690})
    await manipulate(p)
    await needle(p)
    await experiment(p)
    await p.setViewportSize({width:902,height:610})
    await verifyAll(p,false)
    await p.setViewportSize({width:670,height:480})
    await load(p,'?embed=1&paused=1#chain')
    assert.ok(await p.locator('.hud').first().isHidden())
    assert.equal(await p.evaluate(()=>__fibers.id),'chain')
    await snap(p,'embed')
    await verifyAll(p,true)
    if(full)await hair(p)
    await p.setViewportSize({width:1010,height:694})
    await walk(p)
    await p.close()
    await mobile(b)
  }finally{
    await b.close()
    if(warn.size)console.warn([...warn].join('\n'))
    if(errors.length)console.error(errors.slice(0,5))
  }
  assert.equal(errors.length,0)
  console.log('离线、检索、图解、走线、PNG、相机、受力、触控模拟均通过')
})().catch(e=>{console.error(e);process.exitCode=1})