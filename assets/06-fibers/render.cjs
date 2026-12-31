// 从同一份程序化几何生成卡片和正反面对照图，无需本地服务器。
// node render.cjs [--views] [--hardware] [样本编号 ...]。指定 --views 仅更新 views/，默认只更新 thumbs/。
const {chromium}=require('playwright')
const path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url')
const {items}=require('./catalog.js')
const views=process.argv.includes('--views')
const hardware=process.argv.includes('--hardware')
const ids=process.argv.slice(2).filter(s=>/^\d+$/.test(s)).map(Number)
const dir=path.resolve(__dirname,views?'views':'thumbs')
;(async()=>{
  const args=hardware?['--use-angle=d3d11']:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
  const b=await chromium.launch({args:[...args,'--ignore-gpu-blocklist','--enable-webgl']})
  const p=await b.newPage({viewport:{width:344,height:225},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await p.goto(pathToFileURL(path.resolve(__dirname,'index.html')).href+'?embed=1&paused=1')
  await p.waitForFunction(()=>window.__fibers?.ready)
  fs.mkdirSync(dir,{recursive:true})
  await p.evaluate(views=>{
    const a=window.printStudio=new FiberStudio(document.createElement('canvas'),views?1.08:1.22)
    a.fill=views?.862:.91
    a.resize(344,225,1)
    if(!views)a.post.uniforms.paper.value.set(1,1,1)
  },views)
  for(const it of items){
    if(ids.length&&!ids.includes(it.n))continue
    const list=await p.evaluate(({id,n,views})=>{
      const a=window.printStudio
      a.use(id)
      function print(quality){
        a.shadowsDirty=true
        a.render()
        return a.canvas.toDataURL('image/webp',quality).split(',')[1]
      }
      const bounds=()=>a.bounds(a.body.matrixWorld).getSize(new THREE.Vector3())
      if(views){
        const size=bounds(),aspect=Math.min(1.82,Math.max(.565,size.x/size.y))
        a.resize(Math.round(1024*Math.min(1,aspect)),Math.round(1024*Math.min(1,1/aspect)),1)
        const front=print(.924)
        a.yaw+=Math.PI
        a.setView()
        return [front,print(.924)]
      }
      if(n>=21&&n<=40&&![22,23,26,27,38,39].includes(n)){
        a.orbit.rotation.z=-.92
        a.orbit.updateMatrixWorld(true)
        const size=bounds(),s=Math.min(a.w/size.x,a.h/size.y)*.91
        const w=a.w/(2*s),h=a.h/(2*s)
        const c=a.bounds(a.body.matrixWorld).getCenter(new THREE.Vector3())
        Object.assign(a.camera,{left:c.x-w,right:c.x+w,top:c.y+h,bottom:c.y-h})
        a.camera.updateProjectionMatrix()
      }
      return [print(.91)]
    },{id:it.id,n:it.n,views})
    if(errors.length)throw Error(errors[0].slice(0,620))
    for(const [k,data] of list.entries()){
      const dest=path.join(dir,it.id+(views?['-front','-back'][k]:'')+'.webp')
      const bytes=Buffer.from(data,'base64')
      if(bytes.slice(8,12).toString()!=='WEBP'||bytes.length<1050)throw Error(it.id+' 输出格式或尺寸异常')
      fs.writeFileSync(dest,bytes)
    }
    console.log(it.num,it.name)
  }
  await b.close()
})().catch(e=>{console.error(e);process.exit(1)})
