// 浏览器的合成画布。只用现场求解结果、当前相机和钩口侧剖，不读预渲染图。
module.exports = function prepareFilm({fps,rowsOnly=false}){
  const stage=document.createElement('canvas')
  const W=stage.width=1920,H=stage.height=1080
  const c=stage.getContext('2d',{alpha:false})
  const F=FiberFormation,v=window.__loom
  const {min,max,round,abs,PI}=Math
  const tw=n=>String(n).padStart(2,'0')
  const $=q=>document.getElementById(q)
  const ink='#203e38',muted='#756c5d',warm='#ac4529',paper='#f6f3ec',rib='#cbc4b7',gold='#ecaa22',sea='#1b685e'
  const title='"Source Han Serif SC","Noto Serif CJK SC","Songti SC",SimSun,serif'
  const song='"Microsoft YaHei","PingFang SC",sans-serif'
  const latin='Georgia,serif'
  const copies={
    cast:'线弯翻转以后，交叉留在哪里？',
    knit:'看右针怎样把纱线带到正面。',
    purl:'这一次，工作纱在织片前方。',
    yo:'没有旧圈，怎样多出一针？',
    k2tog:'两只旧圈，共用一个新圈。',
    bind:'先织的一圈越过后织的一圈。',
    needle:'针舌合上时，哪根线留在钩内？',
    hook1:'从钩柄上的一圈开始。',
    hook2:'看短针的最后一次引线。',
    hook3:'三个圈，一次引出。',
    draft:'看短束如何搭接，再相互缠绕。',
    'ply-two':'转盘转一周，线会绕几周？',
    'ply-three':'三根单纱的入口各相隔三分之一周。',
    course:'一根纱，三个相连的新圈。',
    miss:'中间一针没有接住新纱。',
    tuck:'中针接住新纱，也保留旧圈。'
  }
  function type(s,x,y,size,color=ink,f=song,weight='',align='left',limit=null){
    c.fillStyle=color
    c.textBaseline='middle';c.textAlign=align
    c.font=weight+' '+size+'px '+f
    const w=c.measureText(s).width
    if(limit&&w>limit*1.10)throw Error('文字太长 '+s+' '+w)
    if(limit)c.fillText(s,x,y,limit)
    else c.fillText(s,x,y)
    return w
  }
  function rule(a,b,x,y,col=rib,w=1.5){
    c.beginPath();c.moveTo(a,b);c.lineTo(x,y);c.strokeStyle=col;c.lineWidth=w;c.stroke()
  }
  function dot(x,y,r,col,border,d=2){
    c.beginPath();c.arc(x,y,r,0,2*PI)
    if(col){c.fillStyle=col;c.fill()}
    if(border){c.strokeStyle=border;c.lineWidth=d;c.stroke()}
  }
  function fill(){
    c.fillStyle=paper;c.fillRect(0,0,W,H)
  }
  function chapter(titleText,number,text){
    fill()
    type('线的走法',84,67,38,ink,title,'bold')
    rule(270,46,270,86)
    type(rowsOnly?'再织一行':'成圈与加捻',302,68,27,muted)
    type(titleText,960,68,29,ink,song,'','center')
    type(number,1635,67,35,warm,latin,'italic','right')
    type(text,1836,68,26,muted,song,'','right')
    rule(84,120,1836,120)
  }
  function spots(g,frame,cuts,dx,dy,s=1){
    for(const ring of cuts){
      for(const pt of ring){
        const [x,y]=g.st.project(new THREE.Vector3(pt.x,pt.y,pt.z))
        if(rowsOnly&&(x<15||x>g.st.w-15||y<15||y>g.st.h-15))throw Error('穿点过于靠近画框 '+[frame.step,x,y,g.st.w,g.st.h])
        dot(dx+x*s,dy+y*s,11*s,null,'#fff8df',6*s)
        dot(dx+x*s,dy+y*s,11*s,null,gold,3.6*s)
      }
    }
  }
  function key(x,y,lines){
    const list=lines.map(q=>[q.name,q.color])
    for(const [s,col] of list){
      dot(x+10,y,10,col)
      x+=type(s,x+31,y+1,25,muted)+64
    }
  }
  function spec(plan){
    const phases=plan.phases
    let at=0
    const schedule=phases.map(({frame,detail},i)=>{
      const start=at,to=phases[i+1]?.frame??v.total
      const note=detail.replace('点亮「穿点」，','').replace('隐藏钩针，','')
      at+=max(round(fps*1.88),round((to-frame)*fps/96),round(note.length*fps/9.7))
      return {start,stop:at,from:frame,to,note}
    })
    return {schedule,frames:at+round(fps*1.48),moving:at}
  }
  function elap({schedule,moving},j){
    const i=schedule.findLastIndex(q=>j>=q.start)
    const {start,stop,from,to,note}=schedule[i]
    return {i,step:round(from+(to-from)*min(1,(j-start)/(stop-start))),note,end:j>=moving}
  }
  let item,plan,script,cut
  function prepare(ch){
    if(ch.compare)return comparison(ch)
    v.select(ch.id,{play:false,view:'tool',edge:ch.edge,courses:ch.edge?2:1})
    v.g.reset()
    item=F.lesson(ch.id)
    plan=v.plan
    cut=!!(plan.bed||item.id==='needle'||item.id.startsWith('hook'))
    script=spec(plan)
    // 保持与交互页相同的投影。用约 1.3 倍像素采样，再在画布上缩小。
    v.options.tools=true
    return {...script,proof:script.schedule.map(q=>round(q.start+.63*(q.stop-q.start))).concat(script.frames-1)}
  }
  // 棒针柄会伸出镜头，边缘留一小段过渡。线圈与字幕分占独立区域。
  function drawModel(cv,x,y,w,h){
    c.drawImage(cv,x,y,w,h)
    const k=19
    for(const [a,b,dx,dy] of [[x,y,k,0],[x+w,y,-k,0],[x,y,0,k],[x,y+h,0,-k]]){
      const g=c.createLinearGradient(a,b,a+dx,b+dy)
      g.addColorStop(0,paper);g.addColorStop(1,paper+'00')
      c.fillStyle=g;c.fillRect(a,b,dx||w,dy||h)
    }
  }
  const left=598,top=195,wide=1248,tall=665
  function single(j){
    const {i,step,note,end}=elap(script,j)
    const g=v.g,phase=plan.phases[i],spin=!!plan.turns
    const hide=end&&!!plan.gateCount
    v.options.tools=!hide
    if(g.st.w!==wide||g.st.h!==tall)g.resize(wide,tall,1.32)
    v.at(step)
    const frame=v.frame
    const cuts=plan.cuts?plan.cuts(frame.p,frame.step):item.id==='bind'?[F.passages(frame.p,plan.model.lines[0],plan.model.lines[1])]:F.gates(plan,frame.p)
    if(plan.edge)chapter('中间这一针留下两层','01   /   03','同纱折返')
    else chapter(F.groups[item.group],tw(item.number)+'   /   '+tw(F.lessons.length),'局部动作')
    type(plan.edge?'一根纱织两行':item.name,83,229,64,ink,title,'bold','left',485)
    type(plan.edge?'One yarn, two courses':item.en,86,303,34,warm,latin,'italic','left',486)
    rule(86,353,522,353)
    const lines=plan.model.lines
    if(cut){
      type(plan.bed?'中针侧剖':'钩口侧剖',87,401,27,ink,song,'bold')
      type($('sectionTag').textContent,535,401,24,muted,song,'','right',265)
      const x=174,y=428
      c.drawImage($('sectionView'),x,y,270,333)
      type(plan.bed?$('caught').textContent:$('reading').textContent,312,812,30,sea,song,'bold','center')
    }else{
      type(copies[item.id],86,420,27,ink,song,'','left',500)
      let y=529
      for(const [k,p] of plan.phases.entries()){
        const active=k===i
        if(active)rule(88,y-14,88,y+12,warm,5)
        type(tw(k+1),112,y,28,active?warm:muted,latin,'italic')
        type(p.label,176,y,active?33:28,active?warm:muted,song,active?'bold':'')
        y+=65
      }
    }
    if(spin){
      // 右侧放大同一时刻的纱体。保留另一侧的整只转盘。
      const centerX=864
      c.save()
      c.beginPath();c.rect(601,top,544,tall);c.clip()
      drawModel(g.st.canvas,centerX-wide/2,top,wide,tall)
      c.restore()
      const zoom=2.6,boxW=622,boxH=562
      const x=1183,y=192
      const cv=g.st.canvas,dx=cv.width/wide
      c.save();c.beginPath();c.rect(x,y,boxW,boxH);c.clip()
      c.fillStyle='#ede8db';c.fillRect(x,y,boxW,boxH)
      c.drawImage(cv,(wide-boxW/zoom)*.5*dx,(tall*.46-boxH/zoom*.5)*dx,boxW/zoom*dx,boxH/zoom*dx,x,y,boxW,boxH)
      c.restore()
      type('局部放大',x+24,y+38,24,muted)
      type((plan.turns<0?'S':'Z')+' 捻',x+boxW-24,y+39,30,sea,song,'bold','right')
      type($('reading').textContent,x+boxW/2,812,29,sea,song,'bold','center')
    }else{
      drawModel(g.st.canvas,left,top,wide,tall)
      if(cuts.length)spots(g,frame,cuts,left,top)
    }
    const colors=plan.edge?[{name:'去程',color:plan.parts[3].color},{name:'片边回弯',color:plan.parts[5].color},
      {name:'返程',color:plan.parts[4].color}]:item.id==='draft'?[{name:'前束',color:'#d99c53'},{name:'后束',color:'#bc7942'}]:lines
    if(cuts.length)key(603,156,colors.concat({name:'穿点',color:gold}))
    else if(!spin)key(603,156,colors)
    if(!cut&&!spin)type($('reading').textContent,1836,157,26,muted,song,'','right')
    if(plan.edge&&!hide)type($('reading').textContent,1836,157,26,sea,song,'bold','right')
    if(hide)type('隐藏针具，保留受力结果',cut?1836:1600,157,23,warm,song,'','right')
    const x=84,b=1836,w=b-x,y=886
    const progress=min(1,j/script.moving)
    rule(x,y,b,y,rib,3)
    rule(x,y,x+progress*w,y,warm,4)
    for(const [k,p] of script.schedule.entries()){
      dot(x+p.start/script.moving*w,y,6,k<=i?warm:rib,paper,2)
    }
    dot(x+progress*w,y,8,warm,paper,2.5)
    type(tw(i+1)+'   /   '+tw(script.schedule.length),x,939,30,warm,latin,'italic')
    type(phase.label,243,939,37,ink,title,'bold')
    type('模拟时间',1620,939,24,muted,song,'','right')
    type((step/120).toFixed(2)+'  s',1836,939,34,sea,latin,'italic','right')
    type(note,x,1011,36,ink,song,'','left',1740)
    return {step,peak:frame.peak}
  }

  // 同步对照时各条材料从初态独立计算，共享时间和同组相机。
  const pool=[]
  let panels,compare
  function comparison(ch){
    compare=ch
    const count=ch.cases.length
    const width=count===3?544:844,height=576
    panels=ch.cases.map((o,i)=>{
      const plan=ch.edge?FiberCourses.make(o.id,{edge:true}):F.make(o.id,{direction:o.direction})
      const live=F.start(plan,{noNeedle:!!o.remove,cache:true})
      const g=pool[i]||new FormationGraphics(document.createElement('canvas'),1)
      pool[i]=g;g.use(plan);g.resize(width,height,1.3)
      return {x:W/2+(i-(count-1)/2)*(count===3?598:905)-width*.5,y:236,w:width,h:height,live,g,o,plan}
    })
    const frames=round(ch.seconds*fps)
    return {frames,proof:ch.edge?[0,.12,.29,.43,.61,.74,.81,.89,1].map(x=>round(x*(frames-1))):[0,round(.54*frames),round(.79*frames),frames-1]}
  }
  function side(j){
    const {name,note,seconds,hint,compare:letter}=compare
    if(compare.edge)chapter(letter==='E'?'只看中间一针':'第一行相同，第二行分开计算',tw(compare.number)+'   /   03','并排观察')
    else chapter(letter==='00'?'针织　·　钩编　·　纺纱':'同一时刻的对照',letter,letter==='00'?'十六个动作':'并排观察')
    type(name,960,182,46,ink,title,'bold','center')
    const t=min(1,j/((seconds-(letter==='00'?0:1.75))*fps))
    let peak=0
    const frames=panels.map(({live,o})=>{
      const a=o.from??0,b=o.to??1
      // 同纱篇在刚接住蓝线时放慢，始终取整步，不在两组物理状态间做形变。
      const timetable=letter==='E'?[[0,7.98],[.15,8.59],[.36,13.22],[.58,18.5],[.72,19.26],[.84,19.75],[1,21.85]]:
        [[0,12.92],[.12,13.33],[.48,18.46],[.79,19.81],[1,21.85]]
      const k=compare.edge?round(120*TiePhysics.motion(timetable,t)[0]):round(live.total*(a+(b-a)*t))
      const f=live.seek(k)
      peak=max(peak,f.peak)
      return f
    })
    for(const [i,u] of panels.entries()){
      const {g,x,y,w,h,plan,o}=u,frame=frames[i]
      const cuts=plan.cuts?plan.cuts(frame.p,frame.step):F.gates(plan,frame.p)
      const peer=letter==='B'||letter==='F'?frames[1-i]:null
      if(letter==='E'){
        const t=frame.step/120
        const [yaw,pitch,y]=TiePhysics.motion([[7.9,-.32,.53,-.5],[10,-.36,.49,-.63],[13.6,-.7,.47,.39],
          [16,-.79,.4,.89],[18.4,-.58,.47,.3],[19.53,-.45,.51,-.19],[21.85,-.39,.47,-.37]],t)
        g.focus=[0,y,.17];g.yaw=yaw;g.pitch=pitch
        g.zoom=1.07
      }
      const removed=!!o.remove&&(!plan.second||frame.step>=plan.secondStep)
      g.render(frame,{tools:compare.edge?t<1:t<1||!!plan.turns||!!plan.bed,peer,removed})
      drawModel(g.st.canvas,x,y,w,h)
      if(letter!=='00')spots(g,frame,cuts,x,y)
      if(i)rule((x+panels[i-1].x+w)/2,278,(x+panels[i-1].x+w)/2,797,rib,1)
      type(o.label,x+w/2,848,31,ink,song,'bold','center')
      if(letter!=='00'){
        let read='穿过 '+F.pairs(cuts)+' / '+cuts.length+' 圈'
        if(plan.second&&frame.step>=plan.secondStep){
          read='返程穿过 '+F.pairs(cuts)+' / '+cuts.length+' 个圈口'
        }else if(plan.bed){
          const k=F.contents(plan,frame.p,g.state)
          read=!k?'中钩打开':k[1]&&k[3]?'旧圈和新纱':k[1]?'只留旧圈':k[3]?'只留新纱':'中钩为空'
        }
        if(plan.turns)read='实绕 '+abs(F.angle(frame.p,...plan.model.lines)).toFixed(2)+' 圈'
        type(read,x+w/2,898,26,warm,song,'','center')
      }
    }
    const y=letter==='00'?907:938
    rule(84,y,1836,y,rib,2)
    if(letter!=='00')rule(84,y,84+t*1752,y,warm,3)
    const step=frames[0].step
    const words=letter==='E'?(step<1593?'成圈留下红圈，滑针留旧圈，集圈把旧圈和红色悬弧一起留下。':
      step<2220?'这次三枚针都要成圈。从右往左接着织，留意中间一针穿过哪几层。':
      step<2410?'滑针只穿过留下的旧圈，集圈要穿过两层。看蓝色线弯两侧的金环。':
      '三组各织出三个新圈。右边那组多穿过一个圈口。'):
      letter==='F'&&step>=2390?'左边的新线穿过四个圈口。右边的线弯没有穿过旧圈。':note
    type(words,960,letter==='00'?955:983,33,ink,song,'','center',1710)
    type(hint,960,letter==='00'?1018:1035,24,muted,song,'','center',1670)
    return {step:frames[0].step,peak}
  }
  window.newSegment=prepare
  window.take=(j,cmp)=>{
    const data=cmp?side(j):single(j)
    return {data,jpg:stage.toDataURL('image/jpeg',.973).split(',')[1]}
  }
}