/* 钩编单元。所有针都按一根材料线的先后顺序排列。以起针链的背山为插入点。
   钩上各圈沿 y 展开，给交叠处留出观察空间。虚拟过圈平面仅供核验。 */
(function(root){
'use strict'
const {sin,cos,PI,hypot,abs,min,max}=Math
const ids=['chain-crochet','slip-crochet','single-crochet','half-double','double-crochet']
const names=['锁针','引拔针','短针','中长针','长针']
const palette=['#197275','#7d4157','#ac4029','#246a64','#215d7b']
const L=1.52,d=.134,r=.124
function crochet(model,line){
  const type=ids.indexOf(model.id)
  const n=type?5:7
  const height=[0,1.01,1.59,1.94,2.74][type]
  const info=model.crochet={type,height,n,gates:[],steps:[]}
  model.kind='crochet';model.stretch='x'
  model.pitch=type?.48:-.22
  // 没有针脚的连续锁针。沿前一圈穿入两条股，拉成下一针，尾股从背面转往下一处。
  function cap(p,x,h,end=false){
    const w=end?1.06:L
    const arm=(a,b,c)=>[x+a,h+b,c]
    const half=[[0,-.22,d],[0,.045,d],[.047,.282,.153],[.251,.36,.205],
      [.52,.232,.328],[w-.486,.075,.381],[w-.155,.013,.408],
      [w+.109,0,.377],[w+.312,0,.255],[w+.39,0,.12],[w+.403,0,0]]
    const a=half.map(([u,v,z])=>arm(u,v,-z))
    const b=half.slice(0,-1).reverse().map(([u,v,z])=>arm(u,v,z))
    p.push(...a,...b)
    return a.at(-1)
  }
  // 相邻两腿同过一个圈。钩针工作圈横向拉长，因此可以沿高度数同一次穿越的多个圈。
  function eye(p,x,h,rad=.363,back=false){
    for(let i=0;i<=18;i++){
      const t=.39+(2*PI-.78)*i/18
      p.push(back?[x-rad*cos(t),h,-rad*sin(t)]:[x-rad*sin(t),h,rad*cos(t)])
    }
  }
  const tx=type?(n-1)*L/2:n*L/2
  const ty=type?(height-.81)/2:0
  const convert=([x,y,z])=>[tx-x,y-ty,z]
  const width=type?n+1:n
  const x0=type?-L*.5:0
  const chain=[],loops=[]
  const bend=type?(q=>convert([q[0],-q[1]-.484,-q[2]])):p=>{
    const [x,y,z]=p
    return [x-tx,y*.345-.9386*z,y*.9386+.345*z]
  }
  chain.push([x0-.78,-.559,-.075],[x0-.212,-.497,-.13])
  for(let j=0;j<width;j++){
    const x=x0+j*L
    const top=cap(chain,x,0,!type&&j===width-1)
    loops.push({point:bend(top),j,label:(j===width-1?'末端工作圈':'第 '+(j+1)+' 个锁圈')})
    if(j)info.gates.push({m:0,j,kind:'chain',p:bend([x,0,0]),normal:type?[0,-1,0]:[0,.345,.9386]})
    if(j<width-1){
      chain.push([x+.152,-.415,.14],[x+.43,-.475,.065],[x+L*.5,-.484,0],
        [x+L-.425,-.475,-.061],[x+L-.15,-.414,-.14])
    }else chain.push([x+.118,-.466,.172],[x+.628,-.662,.215],[x+1.132,-.68,.18])
  }
  function strand(pts,color,name,events,radius){
    const m=line(pts,radius,color,{style:'wool',name,spacing:.119})
    const l=model.lines[m]
    let first=0
    l.cues=events.map(e=>{
      let i=first,best=Infinity
      for(let j=first;j<l.points.length;j++){
        const p=l.points[j],q=e.point,v=hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])
        if(v<best){best=v;i=j}
        if(v>.89&&best<.14)break
      }
      first=i+1
      return {i,j:e.j,label:e.label}
    })
    return l
  }
  strand(chain.map(bend),type?'#d3a360':palette[0],type?'起针链 · 背山':'锁针',loops,r)
  if(!type)return
  const p=[],events=[],h=height
  // 右端的工作圈在起点已拉出，左端保留在钩上的活圈。省去换线与收尾。
  p.push([-L-.569,h-.474,-.088],[-L-.148,h-.399,-.135])
  cap(p,-L,h)
  for(let j=0;j<n;j++){
    const x=j*L
    const gate=(y,kind,normal=[0,1,0])=>info.gates.push({m:1,j,p:convert([x,y,0]),kind,normal})
    const cue=(label,point=p.at(-1))=>events.push({j,label:(j+1)+' · '+label,point:convert(point)})
    const at=(u,v,w)=>[x+u,v,w]
    const via=(...q)=>p.push(...q.map(([x1,y1,z1])=>at(x1,y1,z1)))
    const dc=type===4,wrap=type>=3
    const low=dc?.711:wrap?h-.737:h-.387
    const mid=low+.358
    const close=dc?h-.39:low
    if(wrap){
      // 绕线由左侧进入，在插入底针前先绕工作轴。
      via(...(j===0?[[-L+.178,h-.442,.15]]:[[-L+.652,close-.317,.386],[-L+.823,mid-.063,.333]]),[-.647,mid+.021,-.02],[-.524,mid,-.297])
      for(let k=0;k<=19;k++){
        const a=.97+k*(2*PI-.615)/19
        p.push(at(-.396*sin(a),mid+.055*(.5-k/19),-.396*cos(a)))
      }
      cue('先绕线')
      gate(mid,'over')
      via([-.229,mid-.169,-.566],[-.204,low,-.642],[-.17,.34,-.47])
    }else{
      via(...(j===0?[[-L+.163,h-.395,.172]]:[]),[-.953,j&&type===1?.359:h-.742,-.298],[-.684,.363,-.325],[-.362,.267,-.318])
    }
    // 工作线的一个弯从背山下绕过，穿出时两腿并排。
    via([-d,.062,-.305],[-d,-.237,-.188],[-d,-.308,.01],[-d,-.237,.225],[-d,.022,.321])
    cue('穿过背山')
    gate(-.308,'base',[0,0,1])
    if(type===1){
      via([-.121,.251,.305],[-.085,.449,.03],[0,h-.391,-d])
      const q=cap(p,x,h,j===n-1)
      gate(h,'active')
      cue('一并引拔',q)
      via([.082,.463,.248],[.134,.244,.298])
    }else{
      via([-.152,.299,.35])
      eye(p,x,low,.38)
      cue('带出一圈')
      gate(low,'picked')
      via([.152,.299,.35])
    }
    via([d,.022,.321],[d,-.237,.225],[d,-.308,.01],[d,-.237,-.188],[d,.062,-.305])
    if(type===1)continue
    via([.16,.259,-.29],[.08,low-.345,-.185])
    if(dc){
      via([0,low-.092,-d],[0,mid+.134,-d],[-.104,mid+.391,-.142],[-.316,close-.278,-.138])
      eye(p,x,close,.37,true)
      cue('先穿两圈')
      gate(close,'intermediate')
      via([-.316,close-.278,.138],[-.13,mid+.404,.141],[0,mid+.13,d],[0,low-.116,d],[.192,low-.315,.052],
        [.46,low-.285,-.118],[.616,low-.011,-.257],[.65,mid+.191,-.238],[.483,close-.78,-.126],
        [.178,close-.364,-.179],[0,close-.246,-d])
    }
    via([0,close-.092,-d],[0,h-.305,-d])
    const q=cap(p,x,h,j===n-1)
    gate(h,'active')
    cue(type===2?'穿两圈':type===3?'一次穿三圈':'再穿两圈',q)
    via([0,h-.31,d],[0,close-.112,d],[.145,close-.322,.124],[.362,close-.399,.194])
  }
  const a=p.at(-1)
  p.push([a[0]+.42,a[1]-.16,a[2]-.14],[a[0]+1.18,a[1]-.153,a[2]-.19])
  strand(p.map(convert),palette[type],'工作线 · '+names[type],events,r)
  info.steps=type===4?[2,2]:[type]
}
const api={ids,crochet}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberCrochet=api
})(globalThis)
