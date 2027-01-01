// node check-atlas.cjs [--book] ，验证离线图册和图像。另存 PDF 时使用同一份 HTML 的排印样式。
const {chromium}=require('playwright')
const {items}=require('./catalog.js')
const references=require('./references.js')
const comparison=require('./comparison.js')
const path=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs')
const assert=require('node:assert/strict')
const out=path.resolve(__dirname,'../../shots/fibers/atlas')
const base=pathToFileURL(path.resolve(__dirname,'atlas.html')).href
fs.mkdirSync(out,{recursive:true})
async function check(){
  const b=await chromium.launch()
  const p=await b.newPage({viewport:{width:1440,height:960}})
  p.setDefaultTimeout(24000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('requestfailed',r=>errors.push(r.url()))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push(r.url())})
  const snap=async name=>{
    await p.evaluate(()=>document.fonts.ready)
    await p.screenshot({path:path.join(out,name+'.png'),fullPage:true})
  }
  const turn=async it=>{
    await p.evaluate(id=>{location.hash=id},it.id)
    await p.waitForSelector('#plate-'+it.id)
    const v=await p.evaluate(async()=>{
      const imgs=[...document.querySelectorAll('.plate img')]
      await Promise.all(imgs.map(e=>e.decode()))
      return [imgs.length,document.documentElement.scrollWidth-innerWidth,document.querySelector('#start').getAttribute('href')]
    })
    assert.deepEqual(v,[2+references[it.n-1].photos.length,0,'index.html#'+it.id])
    const links=await p.locator('.related .tying').evaluateAll(a=>a.map(el=>el.getAttribute('href')))
    assert.deepEqual(links,it.n<=20?['tie.html#'+it.id]:[])
    const local=await p.locator('.related .action').evaluateAll(a=>a.map(el=>el.getAttribute('href')))
    assert.deepEqual(local,it.motion?['loom.html#'+it.motion]:[])
    const edit=await p.locator('.related a[href^="swatch.html"]').evaluateAll(a=>a.map(el=>el.getAttribute('href')))
    assert.deepEqual(edit,it.n>=51&&it.n<=55?['swatch.html#'+it.id]:[])
  }
  try{
    assert.equal(comparison.length,items.length)
    await p.goto(base+'#carrick')
    assert.equal(await p.locator('#directory a').count(),items.length)
    let count=0
    for(const it of items){
      await turn(it)
      count+=references[it.n-1].photos.length+2
      if([1,8,12,22,33,48,51,56,58,60,64,65,66,68,69,70].includes(it.n))await snap('desktop-'+it.num)
    }
    console.log(items.length+' 项图册、'+count+' 张大图')
    await p.click('#after')
    await p.waitForSelector('#plate-overhand')
    await p.keyboard.press('ArrowLeft')
    await p.waitForSelector('#plate-'+items.at(-1).id)
    await p.click('[data-g="3"]')
    assert.equal(await p.locator('#directory a').count(),10)
    await p.fill('#search','鱼骨辫')
    await p.press('#search','Enter')
    await p.waitForSelector('#plate-fishtail')
    await p.click('[data-img="2"]')
    await p.click('.onward')
    await p.locator('#photo img').evaluate(el=>el.decode())
    assert.match(await p.locator('#by').innerText(),/Fishtail/i)
    await snap('big')
    await p.keyboard.press('Escape')
    await p.click('.related button')
    await p.selectOption('#right','french')
    await p.click('#side')
    await p.locator('#b img').evaluate(el=>el.decode())
    assert.equal(await p.getAttribute('#b img','src'),'views/french-back.webp')
    await snap('pair')
    await p.click('#b a')
    await p.waitForSelector('#plate-french')
    assert.ok(await p.locator('#match').isHidden())
    for(const [width,height] of [[390,844],[320,568],[820,1024],[973,610]]){
      await p.setViewportSize({width,height})
      if(width<921){
        await p.click('#openList')
        await p.fill('#search','')
        await p.locator('[data-g="0"]').click()
        await p.locator('#directory a').first().click()
        assert.ok(await p.locator('#catalog').isHidden())
      }
      for(const n of [6,12,22,33,38,39,43,50,51,56,58,59,60,63,65,66,68,69,70]){
        await turn(items[n-1])
        if([12,22,43,56,64,68,69].includes(n))await snap(width+'-'+n)
      }
    }
    await p.setViewportSize({width:1230,height:820})
    await p.goto(base+'?print=1')
    await p.emulateMedia({media:'print'})
    const targets=await p.locator('.phead .tying').evaluateAll(a=>a.map(el=>el.href))
    const host='https://silveriverside.github.io/homepage/assets/06-fibers/'
    assert.deepEqual(targets,items.slice(0,20).map(it=>host+'tie.html#'+it.id))
    const actions=await p.locator('.phead .action').evaluateAll(a=>a.map(el=>el.href))
    assert.deepEqual(actions,items.slice(50).map(it=>host+'loom.html#'+it.motion))
    const swatches=await p.locator('.phead a[href*="/swatch.html#"]').evaluateAll(a=>a.map(el=>el.href))
    assert.deepEqual(swatches,items.slice(50,55).map(it=>host+'swatch.html#'+it.id))
    const a=await p.evaluate(async()=>{
      await document.fonts.ready
      await Promise.all(Array.from(document.querySelectorAll('main img')).map(im=>im.decode()))
      const issues=[]
      for(const sheet of document.querySelectorAll('.plate,#contents')){
        const box=sheet.getBoundingClientRect()
        const foot=sheet.querySelector('.pfoot').getBoundingClientRect()
        const rect=sheet.querySelector('footer,.columns').getBoundingClientRect()
        if(rect.bottom>=foot.top-2||sheet.scrollWidth>Math.ceil(box.width)||sheet.scrollHeight>Math.ceil(box.height))issues.push([sheet.id,foot.top-rect.bottom])
      }
      return {issues,plates:document.querySelectorAll('.plate').length}
    })
    console.log('印刷版',a)
    if(process.argv.includes('--book')){
      // 将自有模型渲染按原尺寸编码成可直接嵌入 PDF 的 JPEG，保留参考图原件。
      for(const it of items){
        const images=['front','back'].map(side=>{
          const src='views/'+it.id+'-'+side+'.webp'
          return [src,'data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,src)).toString('base64')]
        })
        await p.evaluate(async list=>{
          for(const [src,url] of list){
            const im=new Image();im.src=url;await im.decode()
            const c=document.createElement('canvas')
            c.width=im.naturalWidth;c.height=im.naturalHeight
            c.getContext('2d').drawImage(im,0,0)
            const jpeg=c.toDataURL('image/jpeg',.92)
            const all=Array.from(document.querySelectorAll('img[src="'+src+'"]'))
            await Promise.all(all.map(e=>{e.src=jpeg;return e.decode()}))
          }
        },images)
      }
      await p.pdf({path:path.join(out,'线的走法-正反面对照图册.pdf'),preferCSSPageSize:true,printBackground:true,tagged:true,outline:true})
    }
    assert.equal(a.plates,items.length)
    assert.deepEqual(a.issues,[])
    assert.deepEqual(errors,[])
  } finally {
    if(errors.length)console.log(errors.slice(0,4))
    await b.close()
  }
}
check().catch(e=>{console.error(e);process.exitCode=1})