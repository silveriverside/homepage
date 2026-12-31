/* node export-tie.cjs --proof  只生成审片帧
   node export-tie.cjs [样本编号...]  逐结输出视频，需要 playwright 和环境变量 FFMPEG
   node export-tie.cjs --join  合并片段并写章节时间
   node export-tie.cjs --small  从合成文件输出 720p、30 帧每秒版本
   画面和时间取自本地打结仿真。导出不会连接网络，默认写入 shots/fibers。 */
'use strict'
const fs=require('node:fs'),path=require('node:path')
const {once}=require('node:events')
const {spawn,spawnSync}=require('node:child_process')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const catalog=require('./catalog.js'),{make,ids,slipTrial}=require('./tie-plans.js')
const {STEP}=require('./tie-physics.js')
const target=path.resolve(__dirname,'../../shots/fibers')
const folder=path.join(target,'打结片段')
const preview=path.join(target,'tying-frames')
const fps=60,head=60,tail=132
const ffmpeg=process.env.FFMPEG||'ffmpeg'
const proof=process.argv.includes('--proof')
const segments=ids.map(id=>{
  const p=make(id)
  if(id==='slip')slipTrial(p)
  const item=catalog.find(id)
  const count=Math.ceil(Math.round(p.seconds/STEP)*STEP*fps)
  const extra=id==='slip'?72:0
  const frames=head+count+tail+extra
  const file=item.num+'-'+item.name+'.mp4'
  return {id,name:item.name,num:item.num,frames,file,count,extra,sections:p.phases}
})
function setup({fps,head,tail}){
  const panel=document.createElement('canvas')
  panel.width=1920;panel.height=1080
  const ctx=panel.getContext('2d',{alpha:false})
  const {min,max,round,floor,PI,cos,sin,hypot}=Math
  const {smooth,clamp,STEP}=TiePhysics
  const main=window.__tying.graphics
  const small=new TieCamera.Graphics(document.createElement('canvas'),.83)
  const accent='#af4528',green='#20534c',ink='#203835',soft='#6d695f',rule='#d8d1c2',base='#f7f4ed'
  const sans='"Microsoft YaHei UI","Microsoft YaHei",sans-serif',serif='"Noto Serif CJK SC","Source Han Serif SC",SimSun,serif'
  const roman='Georgia,serif'
  let segment,item,run,plan,guides
  const number=n=>String(n).padStart(2,'0')
  function text(label,x,y,size,color=ink,family=sans,weight='',align='left'){
    ctx.font=(weight?weight+' ':'')+size+'px '+family
    ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='alphabetic'
    ctx.fillText(label,x,y)
  }
  function paragraph(label,x,y,size,width,gap){
    ctx.font=size+'px '+sans
    const result=[]
    let line=''
    for(const glyph of label){
      if(ctx.measureText(line+glyph).width>width&&!/[。，！？、”]/.test(glyph)){
        result.push(line);line=''
      }
      line+=glyph
    }
    result.push(line)
    if(result.length>1&&result.at(-1).length<4){
      const i=result.length-2,p=result[i]
      let n=4-result.at(-1).length
      if(/[。，“]/.test(p.at(-n)))n++
      result[i]=p.slice(0,-n);result[i+1]=p.slice(-n)+result[i+1]
    }
    result.forEach((l,i)=>text(l,x,y+i*gap,size,soft))
  }
  function line(x,y,u,v,col=rule,w=1.5){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v)
    ctx.strokeStyle=col;ctx.lineWidth=w;ctx.stroke()
  }
  function dot(x,y,r,col){
    ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fillStyle=col;ctx.fill()
  }
  function logo(x,y){
    ctx.save();ctx.translate(x,y);ctx.scale(.86,.86)
    ctx.strokeStyle=green;ctx.lineWidth=3.3;ctx.lineCap='round'
    ctx.stroke(new Path2D('M7 34C-8 18 15 5 27 18L39 30C50 41 35 54 24 43L10 29 M47 16C62 32 39 45 27 32L15 20C4 9 19 -4 30 7L44 21'))
    const p=new Path2D('M17 13l-6 6c-6 6 1 14 7 8l15-15c9-9 19 2 9 12L26 40')
    ctx.strokeStyle=base;ctx.lineWidth=8;ctx.stroke(p)
    ctx.strokeStyle=accent;ctx.lineWidth=3.3;ctx.stroke(p)
    ctx.restore()
  }
  function illustration(graphics,f,x,y,w,h,mini=false){
    const st=graphics.st
    graphics.render(f,mini?'all':'auto',{bare:true})
    ctx.save()
    ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
    ctx.drawImage(st.canvas,x,y,w,h)
    const p=f.p,v=new THREE.Vector3()
    const seen=[]
    for(let j=0;j<guides.count;j++){
      const g=guides.all[j]
      if(g.role!==3)continue
      const {a,u}=g
      const xx=p[a]*u+p[a+3]*g.v,yy=p[a+1]*u+p[a+4]*g.v,zz=p[a+2]*u+p[a+5]*g.v
      const [sx,sy]=st.project(v.set(xx,yy,zz))
      const dx=sx*w/st.w,dy=sy*h/st.h
      if(seen.some(q=>hypot(q[0]-dx,q[1]-dy)<4))continue
      seen.push([dx,dy])
      const hidden=!mini&&TieCamera.occluded(st,xx,yy,zz,g,f)
      const off=dx<8||dy<8||dx>w-8||dy>h-8
      const r=mini?5.2:10.2,gold='#f49c1d'
      ctx.save()
      ctx.translate(x+min(w-24,max(24,dx)),y+min(h-24,max(24,dy)))
      if(!mini&&off){
        ctx.rotate(Math.atan2(dy-h*.5,dx-w*.5))
        const arrow=new Path2D('M14 0L-11 -10L-6 0L-11 10Z')
        ctx.strokeStyle='#fffaf3';ctx.lineWidth=5;ctx.stroke(arrow)
        ctx.fillStyle=gold;ctx.fill(arrow)
      }else{
        ctx.translate(dx-min(w-24,max(24,dx)),dy-min(h-24,max(24,dy)))
        if(hidden){
          ctx.setLineDash([6.05,4.64])
          ctx.beginPath();ctx.arc(0,0,r,0,2*PI)
          ctx.strokeStyle='#fffdf8';ctx.lineWidth=6;ctx.stroke()
          ctx.strokeStyle='#d77c14';ctx.lineWidth=3;ctx.stroke()
        }else{
          ctx.shadowColor='#40220766';ctx.shadowBlur=4;ctx.shadowOffsetY=1
          dot(0,0,r+(mini?2.2:3.1),'#fffdf7')
          ctx.shadowColor='transparent'
          dot(0,0,r,gold)
          if(!mini){
            ctx.beginPath();ctx.arc(0,0,r+7,0,2*PI);ctx.strokeStyle='#e89927bf';ctx.lineWidth=1.4;ctx.stroke()
          }
        }
      }
      ctx.restore()
    }
    ctx.restore()
  }
  function progress(phase,step){
    const ps=plan.phases,n=ps.length
    const stepGap=1776/n,y=957
    for(let i=0;i<n;i++){
      const left=72+stepGap*i,w=stepGap-7
      const t=clamp((step-ps[i].frame)/((ps[i+1]?.frame??run.total)-ps[i].frame))
      line(left,y,left+w,y,'#dbd6ca',5)
      if(t>0)line(left,y,left+t*w,y,i<phase?green:accent,5)
      if(i===phase)dot(left+t*w,y,8,accent)
      text(ps[i].label,left,y+63,i===phase?28:25,i===phase?accent:i<phase?green:soft,sans,i===phase?'600':'')
    }
  }
  window.prepare=part=>{
    segment=part
    item=FiberBook.find(part.id)
    window.__tying.select(part.id,{extract:!!part.extra})
    run=window.__tying.run;plan=run.plan
    main.st.quality=1.05
    main.st.resize(1362,820,1)
    small.use(plan);small.st.resize(428,197,1)
    run.seek(run.total)
    return [item.name,run.total,plan.phases.length]
  }
  window.capture=frame=>{
    const {count,frames,extra}=segment
    const when=frame-head
    const playTime=when-(extra?min(extra,max(0,when-12*fps)):0)
    const step=max(0,min(run.total,round(playTime/(fps*STEP))))
    const f=run.seek(step),ps=plan.phases
    let phase=0
    const rest=extra&&when>=12*fps&&when<12*fps+extra
    while(phase<ps.length-1&&ps[phase+1].frame<=(rest?step-1:step))phase++
    const current=ps[phase]
    guides=main.signals(f)
    ctx.fillStyle=base;ctx.fillRect(0,0,1920,1080)
    const shade=ctx.createRadialGradient(1220,505,25,1220,505,787)
    shade.addColorStop(0,'#fefdf8');shade.addColorStop(1,'#f7f4ed')
    ctx.fillStyle=shade;ctx.fillRect(542,110,1378,820)
    logo(72,35)
    text('线的走法',135,69,33,ink,serif,'bold')
    line(303,35,303,73,'#c8c1b1')
    text('打结过程',336,66,26,soft)
    text(({feed:'导向送绳',grip:'分段夹持',bight:'绳湾翻转',ring:'闭环绕杆'})[plan.method],1408,67,24,green)
    line(1532,40,1532,72,'#c8c1b1')
    text('物理仿真　·　仅供观察结构',1848,67,23,soft,sans,'','right')
    line(72,108,1848,108)
    text(item.num,72,197,34,accent,roman,'italic')
    text('/ 20',123,196,27,soft,roman,'italic')
    line(207,186,258,186,'#bcb3a2',1.6)
    text(item.type,283,195,25,soft)
    text(item.name,70,304,77,ink,serif,'bold')
    text(item.en,74,362,31,'#87634c',roman,'italic')
    line(74,407,484,407)
    text(number(phase+1),73,491,38,accent,roman,'italic')
    text(current.label,146,492,37,accent,sans,'600')
    paragraph(current.detail,75,557,29,413,48)
    text('全绳',74,701,22,green,sans,'600')
    text((step*STEP).toFixed(2)+' s',484,701,24,soft,roman,'italic','right')
    line(155,694,343,694)
    illustration(small,f,66,718,428,197,true)
    illustration(main,f,558,110,1362,820)
    line(542,154,542,884,'#e0d9ca')
    progress(phase,step)
    return [panel.toDataURL('image/jpeg',.977).split(',')[1],step,phase]
  }
}
function compile(){
  const metadata=[';FFMETADATA1','title=线的走法 · 二十种绳结的打结过程','comment=120 Hz 绳芯仿真，辅助抓点与导向送绳，仅供观察结构。']
  const concat=[]
  let clock=0
  for(const q of segments){
    if(!fs.existsSync(path.join(folder,q.file)))throw Error('缺少 '+q.file)
    concat.push("file '"+q.file+"'","duration "+(q.frames/fps).toFixed(8))
    metadata.push('[CHAPTER]','TIMEBASE=1/'+fps,'START='+clock,'END='+(clock+q.frames),'title='+q.num+' '+q.name+(q.extra?'与抽脱':''))
    clock+=q.frames
  }
  fs.writeFileSync(path.join(folder,'order.txt'),concat.join('\n')+'\n')
  fs.writeFileSync(path.join(folder,'titles.ffmeta'),metadata.join('\n')+'\n')
  const output=path.resolve(target,'二十种绳结-打结过程.mp4')
  const temp=path.resolve(target,'1080p.rendering.mp4')
  const q=spawnSync(ffmpeg,['-loglevel','error','-f','concat','-safe','0','-i','order.txt','-f','ffmetadata','-i','titles.ffmeta','-map','0:v','-map_metadata','1','-map_chapters','1','-c','copy','-movflags','+faststart','-y',temp],{cwd:folder,stdio:'inherit',windowsHide:true})
  if(q.status!==0)throw Error('合并失败')
  fs.renameSync(temp,output)
  console.log(segments.length+' 章　'+clock+' 帧　'+(clock/fps).toFixed(3)+' 秒　'+fs.statSync(output).size+' 字节')
}
async function render(p,q,errors){
  const file=path.join(folder,q.file)
  if(!proof&&process.argv.includes('--resume')&&fs.existsSync(file)){
    console.log('保留已完成的片段',q.file)
    return
  }
  const [name,total,stages]=await p.evaluate(q=>prepare(q),q)
  const stills=new Set([0,q.frames-1])
  for(let i=0;i<stages;i++){
    const phase=q.sections[i]
    const center=(phase.frame+(q.sections[i+1]?.frame??total))*.5
    stills.add(head+Math.round(center*STEP*fps)+(phase.t>=12?q.extra:0))
  }
  if(q.extra)stills.add(head+12*fps+10)
  const temp=path.join(folder,q.num+'.rendering.mp4')
  let encoder,done,final=0
  if(!proof){
    const args=['-hide_banner','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
      '-an','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-preset','medium','-crf','15.5','-threads','5','-g',String(fps*2),
      '-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-video_track_timescale','60000',
      '-metadata','title='+q.num+' '+q.name+' · 线的走法','-movflags','+faststart','-y',temp]
    encoder=spawn(ffmpeg,args,{stdio:['pipe','ignore','inherit'],windowsHide:true})
    encoder.stdin.on('error',e=>errors.push(e.message))
    done=once(encoder,'close')
  }
  try{
    let previous=null,frameData=null
    for(let j=0;j<q.frames;j++){
      if(proof&&!stills.has(j))continue
      const freeze=j<=head?0:j>=head+q.count+q.extra?total:q.extra&&j>=head+12*fps&&j<head+12*fps+q.extra?12*fps+2:undefined
      if(freeze===undefined||previous!==freeze){
        const [data,step]=await p.evaluate(i=>capture(i),j)
        if(step<final||!proof&&step-final>2)throw Error('仿真帧不连续 '+step+' '+final)
        final=step;previous=freeze
        frameData=Buffer.from(data,'base64')
      }
      if(errors.length)throw Error(errors[0].slice(0,620))
      if(stills.has(j))fs.writeFileSync(path.join(preview,q.num+'-'+String(j).padStart(4,'0')+'.jpg'),frameData)
      if(!proof&&!encoder.stdin.write(frameData))await once(encoder.stdin,'drain')
    }
    if(final!==total)throw Error('末帧未到达')
    if(!proof){
      encoder.stdin.end()
      const [code]=await done
      if(code!==0)throw Error('视频编码失败 '+code)
      fs.renameSync(temp,file)
    }
    console.log(q.num,name,stages+' 步',q.frames+' 帧',proof?stills.size+' 张审片':fs.statSync(file).size+' 字节',new Date().toISOString())
  }finally{
    if(encoder&&encoder.exitCode===null)encoder.kill()
  }
}
function small(){
  const source=path.resolve(target,'二十种绳结-打结过程.mp4')
  const output=path.resolve(target,'二十种绳结-打结过程-720p.mp4')
  const vf='framestep=2,scale=1280:720:flags=lanczos+accurate_rnd,setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709'
  if(!fs.existsSync(source))throw Error('请先合成原片')
  const temp=path.resolve(target,'720p.rendering.mp4')
  const q=spawnSync(ffmpeg,['-hide_banner','-loglevel','error','-xerror','-threads','3','-filter_threads','2','-i',source,
    '-map','0:v:0','-map_chapters','0','-map_metadata','0','-vf',vf,'-an','-c:v','libx264','-preset','medium',
    '-threads','3','-g','60','-crf','19.5','-pix_fmt','yuv420p','-movflags','+faststart','-y',temp],{stdio:'inherit',windowsHide:true})
  if(q.status!==0)throw Error('小片编码失败')
  fs.renameSync(temp,output)
  console.log('720p 30 帧每秒，保留章节　'+fs.statSync(output).size+' 字节')
}
async function run(){
  if(process.argv.includes('--join')){compile();return}
  if(process.argv.includes('--small')){small();return}
  fs.mkdirSync(folder,{recursive:true});fs.mkdirSync(preview,{recursive:true})
  const software=process.argv.includes('--software')
  const b=await chromium.launch({args:['--enable-webgl','--ignore-gpu-blocklist',...(software?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--use-angle=d3d11'])]})
  try{
    const p=await b.newPage({viewport:{width:1362,height:820},offline:true})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.stack||e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    p.on('requestfailed',r=>errors.push(r.url()))
    await p.goto(pathToFileURL(path.join(__dirname,'tie.html')).href+'?embed=1&paused=1')
    await p.waitForFunction(()=>window.__tying?.ready)
    await p.evaluate(setup,{fps,head,tail})
    const only=process.argv.filter(v=>/^\d+$/.test(v)).map(Number)
    for(const ch of segments)if(!only.length||only.includes(+ch.num))await render(p,ch,errors)
    if(!only.length&&!proof)compile()
  }finally{await b.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
