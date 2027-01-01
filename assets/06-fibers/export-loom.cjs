// 离线导出成圈与加捻。node export-loom.cjs [--rows] [--proof] [--resume] [--software]
// 需要 Playwright 与 Chromium。导出影片还需要支持 libx264 的 ffmpeg，可用 FFMPEG 环境变量指定。
// 先逐段生成短片，最后无损合并并写入可跳转章节。--resume 只用于续做同一版本。
'use strict'
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url')
const {once}=require('node:events'),{spawn,spawnSync}=require('node:child_process')
const {chromium}=require('playwright')
const F=require('./formation.js'),layout=require('./loom-video.cjs')
const rowsOnly=process.argv.includes('--rows')
const fps=30,temp=path.resolve(__dirname,'../../shots/fibers',rowsOnly?'rows-film':'loom-film')
const proof=process.argv.includes('--proof'),resume=process.argv.includes('--resume')
const limit=process.argv.find(x=>x.startsWith('--only='))?.split('=')[1].split(',')
const ffmpeg=process.env.FFMPEG||'ffmpeg'
const banner=rowsOnly?'线的走法 · 一根纱织两行':'线的走法 · 成圈与加捻'
function outline(){
  if(rowsOnly)return [
    {id:'tuck',edge:true,name:'一根纱织两行',number:1},
    {id:'returns',edge:true,compare:'E',name:'同一针位的三种走法',seconds:19,number:2,
      note:'看中间这一针。右边先开始接织，蓝线最后才到左边。',
      hint:'三幅都在同一时刻观察，夹持和针具行程给定，线圈之间的接触逐步计算。',
      cases:[{id:'course',label:'首行成圈'},{id:'miss',label:'首行滑针'},{id:'tuck',label:'首行集圈'}]},
    {id:'pull-away',edge:true,compare:'F',name:'接着织，还是在这里撤针？',seconds:14,number:3,
      note:'右侧在第二次升针前撤去三枚针。夹点和托纱边的行程不变。',
      hint:'金环标出穿过虚拟截面的位置。这里只算三针、两行，省略了其余织片与机头。',
      cases:[{id:'tuck',label:'三针继续成圈'},{id:'tuck',label:'只在第二行撤针',remove:true}]}
  ]
  const script=[
    {id:'open',compare:'00',name:banner,seconds:6,
      note:'从一根线的弯曲，到一排相连的线圈。',
      hint:'针具和夹点的运动给定，纱线按长度、弯曲、接触和摩擦逐步求解。',
      cases:[{id:'k2tog',label:'棒针',from:.26,to:.84},{id:'hook3',label:'钩针',from:.16,to:.94},{id:'ply-three',label:'合捻',from:.25,to:.98}]}
  ]
  for(const {id,name,number} of F.lessons){
    script.push({id,name,number})
    if(id==='purl')script.push({id:'two-faces',compare:'A',name:'同一个旧圈，两个穿向',seconds:9.7,
      note:'下针把新圈带回正面，上针把它带到背面。',
      hint:'金色标记是纱线穿过圈口的位置。片尾隐藏针具，保留线圈。',
      cases:[{id:'knit',label:'下针'},{id:'purl',label:'上针'}]})
    if(id==='k2tog')script.push({id:'without',compare:'B',name:'同样送线，撤掉针会怎样？',seconds:10.8,
      note:'右边从第一步就撤掉两根针。只靠送线，新纱没有穿过旧圈。',
      hint:'两次计算沿用相同的夹点轨迹。最后一刻左边隐藏针具。',
      cases:[{id:'k2tog',label:'有针'},{id:'k2tog',label:'从头撤针',remove:true}]})
    if(id==='ply-three')script.push({id:'sz',compare:'C',name:'改变转盘方向',seconds:10.8,
      note:'看正面的斜线，分别和字母 S、Z 的中段同向。',
      hint:'两边各转两圈半。实绕读取两股线芯相对位置的累积角度。',
      cases:[{id:'ply-two',label:'S 捻',direction:-1},{id:'ply-two',label:'Z 捻',direction:1}]})
    if(id==='tuck')script.push({id:'bed',compare:'D',name:'只看中间这一针',seconds:13,
      note:'成圈换入新圈，滑针留下旧圈，集圈把旧圈和新纱一起挂住。',
      hint:'三组的两侧针按相同行程运动，送纱量随各针行程调整。这里只看这一横列。',
      cases:[{id:'course',label:'成圈'},{id:'miss',label:'滑针'},{id:'tuck',label:'集圈'}]})
  }
  return script
}
function run(args){
  const r=spawnSync(ffmpeg,['-hide_banner','-loglevel','error',...args],{cwd:temp,windowsHide:true,stdio:'inherit'})
  if(r.status!==0)throw r.error||Error('编码失败 '+r.status)
}
function video(file){
  const proc=spawn(ffmpeg,['-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),
    '-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv',
    '-c:v','libx264','-preset','medium','-crf','16','-threads','6','-pix_fmt','yuv420p',
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale','30000',
    '-y',file],{cwd:temp,stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(proc,'close')
  let fail
  proc.stdin.on('error',e=>{fail=e})
  return {
    async push(buffer){
      if(fail)throw fail
      if(!proc.stdin.write(buffer))await once(proc.stdin,'drain')
    },
    async finish(){
      proc.stdin.end()
      const [code]=await done
      if(code!==0||fail)throw fail||Error('编码失败 '+code)
    }
  }
}
function join(rows){
  const list=[],meta=[';FFMETADATA1','title='+banner,'comment=Three.js · 120 Hz · 局部线材仿真']
  let k=0
  for(const {out,name,frames} of rows){
    list.push("file '"+out+"'")
    meta.push('[CHAPTER]','TIMEBASE=1/'+fps,'START='+k,'END='+(k+frames),'title='+name)
    k+=frames
  }
  fs.writeFileSync(path.join(temp,'clips.ffconcat'),list.join('\n')+'\n')
  fs.writeFileSync(path.join(temp,'time.ffmeta'),meta.join('\n')+'\n')
  const output=path.join(temp,rowsOnly?'../一根纱织两行.mp4':'../成圈与加捻.mp4')
  run(['-f','concat','-safe','0','-i','clips.ffconcat','-f','ffmetadata','-i','time.ffmeta',
    '-map','0:v','-map_metadata','1','-map_chapters','1','-an','-c:v','copy','-movflags','+faststart','-y',output])
  console.log(output,k,(k/fps).toFixed(3),fs.statSync(output).size)
}
async function main(){
  fs.mkdirSync(temp,{recursive:true})
  const hardware=!process.argv.includes('--software')
  const browser=await chromium.launch({args:hardware?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--use-angle=swiftshader','--enable-webgl','--enable-unsafe-swiftshader']})
  const errors=[]
  try{
    const p=await browser.newPage({offline:true,viewport:{width:1720,height:1060},deviceScaleFactor:1.32,reducedMotion:'reduce'})
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    p.on('requestfailed',r=>errors.push(r.url()))
    await p.goto(pathToFileURL(path.join(__dirname,'loom.html')).href+'?paused=1&cut=1#knit')
    await p.waitForFunction(()=>window.__loom?.ready)
    await p.addStyleTag({content:'#a{position:fixed!important;width:1248px!important;height:665px!important;left:0;top:0}'})
    await p.evaluate(layout,{fps,rowsOnly})
    const rows=[]
    for(const [i,ch] of outline().entries()){
      if(limit&&!limit.includes(ch.id))continue
      const slug=String(i).padStart(2,'0')+'-'+ch.id,out=slug+'.mp4'
      const info=await p.evaluate(ch=>newSegment(ch),ch)
      const {frames}=info,record=path.join(temp,slug+'.json')
      const row={...ch,out,frames}
      rows.push(row)
      if(resume&&!proof&&fs.existsSync(path.join(temp,out))&&fs.existsSync(record)&&
        JSON.parse(fs.readFileSync(record,'utf8')).frames===frames)continue
      const stills=new Set(info.proof.concat(0))
      const clip=proof?null:video(slug+'.part.mp4')
      let peak=0
      for(let j=0;j<frames;j++){
        if(proof&&!stills.has(j))continue
        const {data,jpg}=await p.evaluate(([j,compare])=>take(j,compare),[j,ch.compare])
        if(errors.length)throw Error(errors[0])
        peak=Math.max(peak,data.peak)
        const buf=Buffer.from(jpg,'base64')
        if(buf.length<30000||!Number.isFinite(peak))throw Error('空画面或非数值 '+slug+' '+j)
        if(stills.has(j))fs.writeFileSync(path.join(temp,slug+'-'+String(j).padStart(4,'0')+'.jpg'),buf)
        if(clip)await clip.push(buf)
      }
      if(clip){
        await clip.finish()
        fs.renameSync(path.join(temp,slug+'.part.mp4'),path.join(temp,out))
        fs.writeFileSync(record,JSON.stringify({...row,peak}))
      }
      console.log(slug,frames,peak.toFixed(5),new Date().toISOString())
    }
    fs.writeFileSync(path.join(temp,proof?'proof.json':'segments.json'),JSON.stringify(rows,null,2))
    if(!proof&&!limit)join(rows)
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exit(1)})