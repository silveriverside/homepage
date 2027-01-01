// node check-loom.cjs [--hardware] [--layout]。用 file: 离线测试，光栅图与求解状态独立检查。
'use strict'
const {chromium}=require('playwright')
const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs')
const assert=require('node:assert/strict')
const F=require('./formation.js')
const {items}=require('./catalog.js')
const hw=process.argv.includes('--hardware'),layout=process.argv.includes('--layout')
const out=path.resolve(__dirname,'../../shots/fibers',hw?'fitting':'fitting-sw')
const base=pathToFileURL(path.resolve(__dirname,'loom.html')).href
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
const ready=p=>p.waitForFunction(()=>window.__loom?.ready)
async function load(p,query){
  await p.goto(base+query);await ready(p)
}
async function testLayout(p){
  const sizes=[[320,568],[360,640],[375,667],[390,844],[412,873],[480,770],[600,895],[768,1024],[959,721],
    [1024,768],[1152,784],[1376,854],[1536,830],[1920,1080],[568,320],[667,375],[844,390],[960,480]]
  const violations=[]
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height})
    const v=await p.evaluate(()=>{
      const bad=[]
      const list=FiberFormation.lessons
      for(const [j,lesson] of [...list,...list.slice(-3),...list.slice(-3)].entries()){
        __loom.select(lesson.id,{view:'both',courses:j>=list.length?2:1,edge:j>=list.length+3})
        for(const selector of ['body','header','main','#top','#middle','.settings','.caption','footer','.timeline','#chapters','.transport','#layers']){
          const el=document.querySelector(selector)
          if(el.scrollWidth>el.clientWidth+2)bad.push([lesson.id,selector,el.scrollWidth-el.clientWidth])
        }
        const canvas=document.querySelector('#view')
        if(canvas.clientHeight<119||!canvas.width||canvas.clientWidth<205)bad.push([lesson.id,'画布',canvas.clientWidth,canvas.clientHeight])
        for(const el of document.querySelectorAll('header a,#top button,#middle button,.settings button,footer button,footer input,footer select,.vertical button')){
          if(!el.offsetWidth)continue
          const r=el.getBoundingClientRect(),q=document.elementFromPoint(r.x+r.width*.5,r.y+r.height*.5)
          if(r.x<-.25||r.right>innerWidth+.25||r.y<-.25||r.bottom>innerHeight+.25||!el.contains(q))
            bad.push([lesson.id,(el.id||el.innerText),Math.round(r.x),Math.round(r.y),q?.id])
        }
      }
      return bad
    })
    if(v.length)violations.push([width,height,v.length,v.slice(0,3)])
  }
  console.log('布局',sizes.length*(F.lessons.length+6),'项',JSON.stringify(violations))
  assert.deepEqual(violations,[])
}
async function samples(p,embed){
  await load(p,embed?'?embed=1&paused=1#cast':'?paused=1#cast')
  assert.equal(await p.locator('header').isVisible(),!embed)
  const size=await p.evaluate(()=>[view.clientWidth,view.clientHeight,innerWidth,innerHeight])
  if(embed)assert.deepEqual(size.slice(0,2),size.slice(2))
  for(const l of F.lessons){
    const result=await p.evaluate(id=>{
      const a=window.__loom
      a.select(id,{view:!document.documentElement.classList.contains('embed')?'both':'tool'})
      a.at(a.total)
      const data=c=>{
        const el=document.createElement('canvas'),cx=el.getContext('2d')
        el.width=216;el.height=132;cx.drawImage(c,0,0,216,132)
        const px=cx.getImageData(0,0,216,132).data
        let painted=0
        for(let i=0;i<px.length;i+=4)if(px[i+3]>135&&px[i]+px[i+1]+px[i+2]<593)painted++
        return painted
      }
      const plan=a.plan
      return {id:a.id,total:a.total,step:a.step,main:data(document.querySelector('#view')),
        alt:a.mode==='both'?data(document.querySelector('#second')):null,sub:plan.gateCount-(plan.hold?1:0),
        pairs:FiberFormation.pairs(FiberFormation.gates(plan,a.frame.p)),
        other:a.mode==='both'?FiberFormation.pairs(FiberFormation.gates(plan,a.remove.frames[a.step].p)):null,
        count:a.g.st.renderer.info.memory.geometries,
        source:document.querySelector('#evidence').href,
        sample:document.querySelector('#model').getAttribute('href')}
    },l.id)
    console.log(embed?'嵌入':'普通',l.id,result.main,result.alt,result.pairs,result.other,result.count)
    assert.equal(result.id,l.id)
    assert.equal(result.total,result.step)
    assert.equal(result.pairs,result.sub)
    assert.equal(result.sample,'index.html#'+items[l.sample-1].id)
    assert.ok(result.main>=80)
    assert.match(result.source,/^https:\/\//)
    if(!embed&&result.sub>0){assert.equal(result.other,0);assert.ok(result.alt>=80)}
    if(!embed)await snap(p,l.id)
    if(errors.length)throw Error(errors.join('\n'))
  }
}
async function control(p){
  await load(p,'?t=4.63&measure=1#knit')
  await p.click('[data-view=both]');await ready(p)
  assert.deepEqual(await p.evaluate(()=>[__loom.step,__loom.mode,document.querySelectorAll('.pass').length]),[556,'both',2])
  await snap(p,'duo')
  await p.click('#tools');await ready(p)
  assert.equal(await p.evaluate(()=>FiberFormation.pairs(FiberFormation.gates(__loom.plan,__loom.frame.p))),1)
  await p.click('[data-view=remove]');await ready(p)
  assert.deepEqual(await p.evaluate(()=>[__loom.step,__loom.mode,document.querySelectorAll('.pass').length]),[556,'remove',0])
  await p.click('[data-view=tool]');await p.click('#tools')
  await p.click('#grips');await p.click('#strain');await ready(p)
  assert.equal(await p.locator('.spots i:not(.pass)').count(),9)
  assert.match(await p.locator('#reading').innerText(),/应变峰值/)
  await p.click('#how');await p.locator('#sequence button').nth(2).click();await ready(p)
  assert.equal(await p.evaluate(()=>__loom.step),260)
  await p.click('#next');await ready(p)
  assert.equal(await p.evaluate(()=>__loom.step),380)
  await p.focus('#cursor');await p.keyboard.press('ArrowLeft');await ready(p)
  assert.equal(await p.evaluate(()=>__loom.step),379)
  await p.selectOption('#rate','.5')
  await p.click('#playback')
  await p.waitForFunction(()=>__loom.step>414)
  await p.click('#playback');await ready(p)
  assert.equal(await p.evaluate(()=>__loom.playing),false)
  await p.focus('#view');await p.keyboard.press('End');await ready(p)
  await p.click('#repeatOn');await p.click('#playback')
  await p.waitForFunction(()=>__loom.playing&&__loom.step<360)
  await p.click('#playback')
  await p.click('#strain');await p.click('#grips')
  await p.click('#choices [data-lesson=ply-three]')
  await p.evaluate(()=>__loom.at(__loom.total))
  await p.click('[data-dir="1"]');await ready(p)
  await p.selectOption('#turns','3');await ready(p)
  const turns=await p.evaluate(()=>[
    __loom.step,__loom.plan.turns,FiberFormation.angle(__loom.frame.p,...__loom.plan.model.lines)
  ])
  assert.equal(turns[0],960);assert.equal(turns[1],3);assert.ok(Math.abs(turns[2]-3)<.04)
  await p.click('#closer')
  await p.click('#back')
  const before=await p.evaluate(()=>[__loom.g.zoom,__loom.g.yaw])
  assert.ok(before[0]>1&&Math.abs(before[1])>2)
  await p.click('#reset')
  assert.deepEqual(await p.evaluate(()=>[__loom.g.zoom,__loom.g.yaw]),[1,null])
  await p.click('#choices [data-lesson=hook3]')
  await p.click('#about');await snap(p,'guide')
  await p.keyboard.press('Escape')
  await p.click('#choices [data-lesson=course]')
  await p.evaluate(()=>__loom.at(1015))
  for(const [key,msg] of [['course','中钩 · 新纱'],['miss','中钩 · 旧圈'],['tuck','中钩 · 旧圈和新纱']]){
    await p.click('[data-mid='+key+']');await ready(p)
    assert.equal(await p.locator('#caught').innerText(),msg)
    assert.equal(await p.evaluate(()=>__loom.step),1015)
    if(await p.locator('#sectionToggle').isVisible())await p.click('#sectionToggle')
    await ready(p)
    assert.ok(await p.locator('#sectionView').isVisible())
    assert.equal(await p.locator('#sectionTag').innerText(),key==='tuck'?'钩内 2 段纱':'钩内 1 段纱')
    await snap(p,key+'-front')
  }
  console.log('图层、撤针、进退、键盘、慢放、转数、相机与三针联动通过。')
}
async function cutLayout(p){
  await load(p,'?paused=1&cut=1&measure=1&courses=2&edge=1#tuck')
  await p.evaluate(()=>__loom.at(__loom.total))
  const sizes=[[320,568],[360,640],[375,667],[390,844],[412,873],[480,770],[600,895],[768,1024],[959,721],[1024,768],[1152,784],[1376,854],[1536,830],[1920,1080],[568,320],[667,375],[844,390],[960,480]]
  const errors=[]
  for(const [width,height] of sizes){
    await p.setViewportSize({width,height});await ready(p)
    const bad=await p.evaluate(()=>{
       const rect=sel=>document.querySelector(sel).getBoundingClientRect()
       const canvas=rect('#a')
       const out=[]
       for(const sel of ['#sectionBox','.vertical']){
         const v=rect(sel)
         if(v.width===0||v.height===0||v.top<0||v.left<0||v.right>innerWidth||v.bottom>innerHeight||
            (v.left<canvas.right-.5&&v.right>canvas.left+.5&&v.top<canvas.bottom-.5&&v.bottom>canvas.top+.5))out.push(sel)
       }
       for(const sel of ['#middle','#sectionBox','#chapters','footer']){
          const el=document.querySelector(sel)
          if(el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)out.push([sel,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight])
       }
       if(canvas.height<115||canvas.width<200)out.push([canvas.width,canvas.height])
       return out
    })
    if(bad.length)errors.push([width,height,...bad])
    if([320,390,844].includes(width))await snap(p,'side-'+width)
  }
  console.log('接织第二行剖面',sizes.length,JSON.stringify(errors))
  assert.deepEqual(errors,[])
}
async function secondRow(p){
  await load(p,'?paused=1&cut=1&measure=1#tuck')
  await p.click('#continueKnit')
  await p.waitForFunction(()=>__loom.plan.second&&__loom.step>=1029)
  await p.evaluate(()=>__loom.at(1029))
  assert.ok(p.url().includes('courses=2'))
  assert.equal(await p.locator('#sectionTag').innerText(),'钩内 2 段纱')
  await p.evaluate(()=>__loom.at(__loom.total))
  assert.equal(await p.locator('#sectionTag').innerText(),'钩内 1 段纱')
  assert.equal(await p.locator('#caught').innerText(),'中钩 · 蓝纱')
  assert.equal(await p.locator('#reading').innerText(),'蓝纱 4 / 4 圈')
  assert.equal(await p.locator('#a .pass').count(),8)
  await snap(p,'two-tuck')
  await p.click('[data-view=both]');await ready(p)
  assert.equal(await p.locator('#b .pass').count(),0)
  assert.equal(await p.locator('#a .pass').count(),8)
  await snap(p,'two-compare')
  await p.click('#grips')
  await p.evaluate(()=>__loom.at(1260))
  assert.equal(await p.locator('#b .pass').count(),4)
  assert.equal(await p.locator('#a .pass').count(),4)
  await p.click('[data-view=tool]')
  await p.click('#grips')
  await p.evaluate(()=>__loom.at(__loom.total))
  for(const id of ['miss','course']){
    await p.click('[data-mid='+id+']')
    await ready(p)
    const status=await p.evaluate(()=>{
      const a=__loom,q=a.plan.chart(a.frame.p)
      return [a.step,a.total,FiberFormation.pairs(q.before),FiberFormation.pairs(q.after),FiberFormation.pairs([q.keep])]
    })
    assert.deepEqual(status,id==='miss'?[2622,2622,2,2,1]:[2622,2622,3,3,0])
    await snap(p,'two-'+id)
  }
  await p.click('#continueKnit');await ready(p)
  assert.equal(await p.evaluate(()=>__loom.total),1029)
  assert.ok(!p.url().includes('courses=2'))
  await load(p,'?embed=1&courses=2&paused=1&t=21.85#tuck')
  assert.deepEqual(await p.evaluate(()=>[__loom.step,__loom.total,document.querySelector('#middle').clientWidth]),[2622,2622,0])
  console.log('两行接织、保留第一行的撤针实验和嵌入通过。')
}
async function returnCourse(p){
  await load(p,'?paused=1&courses=2&measure=1&t=21.85#tuck')
  await p.click('#returnYarn')
  await ready(p)
  assert.ok(p.url().includes('edge=1'))
  assert.equal(await p.locator('#returnYarn').getAttribute('aria-pressed'),'true')
  for(const id of ['tuck','course','miss']){
    await p.click('[data-mid='+id+']');await ready(p)
    const data=await p.evaluate(()=>{
      const a=__loom,{plan,g,frame}=a,mesh=g.st.fibers.mesh
      const {position,tint}=mesh.geometry.attributes
      const {offset,cnt,sub}=g.st.fibers.lines.at(-1)
      const colors=new Set()
      let first=Infinity,last=0
      for(let i=0;i<position.count;i++){
        const x=position.getX(i)
        if(x<offset)continue
        const v=[tint.getX(i),tint.getY(i),tint.getZ(i)]
        colors.add(v.map(x=>Math.round(x*255).toString(16).padStart(2,'0')).join(''))
        if(position.getZ(i)!==0){first=Math.min(first,x);last=Math.max(last,x)}
      }
      const cuts=plan.cuts(frame.p,frame.step)
      return [a.id,a.step,plan.model.lines.length,g.st.fibers.lines.length,FiberFormation.pairs(cuts),
        colors.size,first===offset&&last===offset+cnt-1,sub>0,plan.parts[3].stop<plan.parts[4].start]
    })
    assert.deepEqual(data,[id,2622,4,4,id==='tuck'?4:3,3,true,true,true])
    await snap(p,'return-'+id)
  }
  await p.click('[data-mid=tuck]');await ready(p)
  await p.click('[data-view=both]');await ready(p)
  assert.equal(await p.locator('#a .pass').count(),8)
  assert.equal(await p.locator('#b .pass').count(),0)
  await snap(p,'return-compare')
  await p.click('#returnYarn');await ready(p)
  assert.ok(!p.url().includes('edge=1'))
  assert.equal(await p.evaluate(()=>__loom.plan.model.lines.length),5)
  await load(p,'?edge=1&embed=1&t=21.85#tuck')
  assert.deepEqual(await p.evaluate(()=>[__loom.step,__loom.plan.edge,__loom.plan.model.lines.length,document.querySelector('#middle').clientWidth]),[2622,true,4,0])
  await load(p,'?paused=1#miss')
  await p.click('#returnYarn')
  await p.waitForFunction(()=>__loom.plan.edge)
  await p.evaluate(()=>__loom.at(__loom.total))
  assert.equal(await p.locator('#reading').innerText(),'返程 3 / 3 圈')
  await p.click('#continueKnit');await ready(p)
  assert.ok(!p.url().includes('edge=1')&&!p.url().includes('courses=2'))
  console.log('同一根纱折返，三个针程、分段染色、两只线尾、撤针与嵌入通过。')
}
async function mobile(browser){
  const p=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',offline:true})
  watch(p)
  await load(p,'?paused=1#yo')
  await p.tap('#showList');await p.tap('#miniList [data-lesson=hook3]')
  await p.tap('[data-view=both]');await p.tap('#measure')
  await p.evaluate(()=>__loom.seek(530));await ready(p)
  assert.equal(await p.locator('.pass').count(),6)
  const c=await p.context().newCDPSession(p)
  const touch=(x,y)=>({x,y,radiusX:4,radiusY:4,force:.6})
  const event=(type,x)=>c.send('Input.dispatchTouchEvent',{type,touchPoints:x})
  await event('touchStart',[touch(140,204),touch(200,214)])
  await event('touchMove',[touch(114,201),touch(238,221)])
  await event('touchEnd',[])
  const zoom=await p.evaluate(()=>__loom.g.zoom)
  assert.ok(zoom>1.5)
  await p.tap('#reset');await ready(p)
  await snap(p,'mobile')
  await p.setViewportSize({width:844,height:390})
  await ready(p)
  await snap(p,'landscape')
  await p.setViewportSize({width:390,height:844})
  await load(p,'?paused=1#miss')
  await p.tap('#continueKnit');await p.waitForFunction(()=>__loom.plan.second)
  await p.evaluate(()=>__loom.at(__loom.total))
  await p.tap('[data-mid=tuck]');await ready(p)
  assert.equal(await p.locator('#reading').innerText(),'蓝纱 4 / 4 圈')
  await snap(p,'two-touch')
  await p.tap('#returnYarn');await ready(p)
  assert.equal(await p.locator('#reading').innerText(),'返程 4 / 4 圈')
  await snap(p,'return-touch')
  await p.close()
  console.log('触摸模拟与横屏通过。')
}
async function main(){
  const b=await chromium.launch({args:hw?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']})
  try{
    const p=await b.newPage({viewport:{width:hw?1392:1024,height:hw?864:700},reducedMotion:'reduce',offline:true})
    watch(p)
    await load(p,'?paused=1#knit')
    console.log(await p.evaluate(()=>{
      const gl=__loom.g.st.renderer.getContext()
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }))
    assert.equal(await p.evaluate(()=>document.querySelectorAll('[id]').length===new Set([...document.querySelectorAll('[id]')].map(b=>b.id)).size),true)
    assert.equal(F.lessons.length,16)
    for(const it of items.slice(50))assert.equal(F.lesson(it.motion).id,it.motion)
    if(layout){await testLayout(p);await cutLayout(p)}
    else{
      await control(p)
      await samples(p,false)
      await samples(p,true)
      await secondRow(p)
      await returnCourse(p)
      await p.close()
      await mobile(b)
    }
    assert.deepEqual(errors,[])
    console.log('通过。浏览器警告',Array.from(warnings))
  }finally{await b.close()}
}
main().catch(e=>{console.error(e,errors);process.exitCode=1})