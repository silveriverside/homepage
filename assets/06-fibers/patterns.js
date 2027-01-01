/* 编排用纸面坐标，x 向右、y 向下、z 朝向观察者。最终统一翻转 y。
   所有点均为绳芯位置。这里保留每一种绕法，后续按弧长采样并分离接触。 */
(function (root) {
'use strict'
const { PI, cos, sin, abs, sqrt, exp, floor, max, min, hypot } = Math, TAU = 2 * PI
const mix = (a,b,t) => a+(b-a)*t
const length = (a,b) => hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2])
const lerp = (a,b,t) => [mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const seq = (n,fn) => Array.from({length:n+1}, (_,i) => fn(i/n,i))
const clamp = t => max(0,min(1,t))
const smooth = t => { t=clamp(t); return t*t*(3-2*t) }
const turn = ([x,y,z],a) => [x*cos(a)-y*sin(a), x*sin(a)+y*cos(a), z]
const axial = ([x,y,z],a) => [x*cos(a)-z*sin(a), y, x*sin(a)+z*cos(a)]
const flip = P => P.map(([x,y,z])=>[-x,y,-z])
const mirror = P => P.map(([x,y,z])=>[-x,-y,z])
const S = { red:'#b74329', rust:'#be5830', blue:'#1b6273', navy:'#224763', green:'#286753', gold:'#ce8b37', straw:'#e2bb79', cream:'#ecd7ae', plum:'#85465b', olive:'#77814d', grape:'#654469' }
const knit = [S.blue,S.red,S.gold,S.green,S.plum,S.navy,S.straw,S.olive]
const hairPalettes = {
  chestnut: ['#542e20','#683d29','#5b3322','#6b412b','#482619','#613727'],
  honey: ['#a1724a','#ba8859','#9b6d47','#b37e50','#956344','#a77651'],
  espresso: ['#332125','#4a302a','#392723','#543527','#372425','#4a3028'],
  copper: ['#773920','#894527','#713924','#894628','#592b1c','#7b4124'],
  ash: ['#655043','#755b48','#694f3d','#7f6149','#634936','#805e44']
}

// 向心 Catmull–Rom，沿弧长再采样。拐弯短边不会被长的出线段拉成尖角。
function sample(P, spacing, polyline=false) {
  const q = [], dist = [], arc = []
  for (const p of P) {
    if (p.length===2) p.push(0)
    if (!q.length || length(q[q.length-1],p)>1e-6) q.push(p)
  }
  const pts = [q[0]]
  let total=0
  dist.push(0)
  for(let j=1;j<q.length;j++){
    const b=q[j-1], c=q[j], a=q[j-2]||lerp(b,c,-1), d=q[j+1]||lerp(c,b,-1)
    const dt=sqrt(length(b,c)), h=sqrt(length(a,b)), k=sqrt(length(c,d))
    const n=polyline?1:max(6,Math.ceil(dt*dt/spacing)*3)
    const m0=[], m1=[]
    for(let u=0;u<3;u++){
      m0[u]=(b[u]-a[u])*dt*dt/h/(h+dt)+(c[u]-b[u])*h/(h+dt)
      m1[u]=(c[u]-b[u])*k/(k+dt)+(d[u]-c[u])*dt*dt/k/(k+dt)
    }
    for(let m=1;m<=n;m++){
      const t=m/n, x=t*t, y=x*t, p=[]
      for(let u=0;u<3;u++) p[u]=b[u]+(c[u]-b[u])*(3*x-2*y)+m0[u]*(y-2*x+t)+m1[u]*(y-x)
      total+=length(pts[pts.length-1],p); pts.push(p); dist.push(total)
    }
  }
  let j=1
  const N=max(3,Math.round(total/spacing))
  for(let i=0;i<=N;i++){
    const s=total*i/N
    while(j+1<pts.length && s>dist[j]) j++
    arc.push(lerp(pts[j-1],pts[j],(s-dist[j-1])/(dist[j]-dist[j-1])))
  }
  return arc
}

function create(id,options=null) {
  const model = {id,lines:[],poles:[],ties:[],joins:[],yaw:0,pitch:0,kind:'knot',stretch:'x'}
  const L=model.lines
  const hairColors=hairPalettes[({french:'honey',dutch:'espresso',lace:'copper',twist:'espresso',waterfall:'honey',fishtail:'ash','four-hair':'ash','five-hair':'copper',bubble:'espresso'})[id]||'chestnut']
  function line(path,r,color=S.red,opts={}) {
    const style=opts.style||'sheath'
    const points=sample(path,opts.spacing||r*(style==='hair'?.88:style==='silk'?.86:.92),opts.polyline)
    const radii=points.map((p,i)=>r*(opts.width?opts.width(i/(points.length-1),p,i):1))
    const pins=[]
    if(opts.start!==false) pins.push(0)
    if(opts.end!==false) pins.push(points.length-1)
    if(opts.pin) points.forEach((p,i)=>{if(opts.pin(p,i,points)) pins.push(i)})
    L.push({points,radii,r,color,style,pins:[...new Set(pins)],name:opts.name||('第 '+(L.length+1)+' 股'),twist:opts.twist||1,
      closed:!!opts.closed,tip:opts.tip||'',flat:opts.flat||1})
    return L.length-1
  }
  function pole(y,r,span,material='wood') {
    model.poles.push({y,z:0,r,span,material})
  }
  function tie(y,r,width,color='#966e38',x=0,z=0) {
    model.ties.push({y,r,width,color,x,z})
  }
  function nearest(a,p){
    let j=0
    for(let k=1;k<L[a].points.length;k++) if(length(p,L[a].points[k])<length(p,L[a].points[j]))j=k
    return j
  }
  function join(a,b,p,q=p) { model.joins.push([a,nearest(a,p),b,nearest(b,q)]) }
  // 三次 / 五次相交的绞段加一个完整的回湾。上下分量用同一相位的正余弦。
  function overhand(count) {
    const h=count===1?1.73:2.48, turns=2*count
    const wave=side=>seq(turns*8,t=>{
      const a=t*PI*turns
      return [mix(-h,h,t),-.67+side*.58*sin(a),side*.47*cos(a)]
    })
    return [[-5.5,-.73,.12],[-h-1,-1.17,.04],...wave(1),[h+.45,.36,.05],[h-.04,1.42,-.04],[.1,1.92,.08],[-h+.12,1.53,.12],[-h-.5,.48,.02],...wave(-1),[h+.87,-1.28,-.12],[5.52,-1.05,.03]]
  }
  // 交叉序列与八字图的水平入绳、下方折返和上方出绳相对应。
  const eight=[[-5.98,-.4,-.1],[-4.21,-.39,.07],[-2.36,-.39,.5],[-.92,-.41,-.06],[.3,-.37,-.5],[1.48,-.35,.02],[2.58,-.24,.5],[3.62,.5,.19],[3.75,1.41,-.27],[3.09,2.06,-.22],[1.98,1.86,.08],[1.08,.9,-.48],[.36,-.42,.5],[-.35,-1.53,.29],[-1.52,-1.67,-.09],[-2.31,-.56,-.51],[-2.29,.79,-.2],[-1.56,1.64,.24],[-.23,1.67,.26],[1.09,.89,.51],[2.56,-.39,-.51],[3.7,-1.05,-.19],[5.7,-1.4,.11]]
  function knot(){
    switch(id){
    case 'overhand':
      line(overhand(1),.432)
      break
    case 'figure-eight':
      line(eight,.403,S.blue)
      break
    case 'double-overhand':
      line(overhand(2),.397,S.olive)
      break
    case 'stevedore': {
      const a=[[-6,-.44,-.16],[-4.93,-.45,-.06],[-3.35,-.43,.47],[-1.94,-.44,.08],[-.95,-.42,-.46],[.32,-.38,.46],[1.43,-.4,-.47],[2.72,-.36,.42],[3.78,.38,.16],[3.97,1.32,-.11],[3.33,2,-.11],[2.45,1.74,.04],[1.79,.88,-.6],[1.36,-.4,.47],[.78,-1.05,0],[.33,-.36,-.46],[-.38,.39,0],[-.93,-.43,.47],[-1.57,-1.62,.08],[-2.53,-1.74,-.27],[-3.31,-.49,-.44],[-3.28,.69,-.12],[-2.46,1.51,.21],[-.45,1.78,.21],[1.8,.96,.49],[2.79,-.39,-.46],[3.72,-1.18,-.12],[5.97,-1.38,.06]]
      line(a,.375,S.gold)
      break
    }
    case 'bowline': {
      // 小圈的颈部围住两条回绳。长端从左进入，大环在右。
      const a=[[-5.6,.23,.07],[-4.17,.31,.12],[-3.06,.76,.44],[-1.97,1.29,-.44],[-.89,1.32,-.44],[-.15,.49,.49],[-.31,-.97,.49],[-1.21,-1.64,.19],[-1.93,-1.04,-.52],[-1.96,.14,-.47],[-1.87,1.28,.46],[-.34,2.58,.27],[1.91,3.22,.08],[4.28,2.51,.08],[5.21,.56,-.01],[4.62,-1.55,-.08],[2.31,-2.41,-.12],[.85,-2.01,-.27],[-.43,-1.22,-.46],[-2.02,-1.09,.43],[-3.3,-.88,.16],[-3.74,-.12,-.02],[-3.26,.9,-.47],[-2.63,1.27,.06],[-1.89,1.04,1.19],[-.83,.23,.29],[-.15,-.15,-.44],[1.53,-.74,-.11],[2.98,-.92,.06]]
      line(a,.357,S.red,{end:false})
      break
    }
    case 'figure-loop': {
      model.stretch='y'
      const base=sample(eight,.21)
      const offset=side=>base.map(([x,y,z],i)=>{
        const a=base[max(0,i-2)], b=base[min(i+2,base.length-1)], dx=b[0]-a[0],dy=b[1]-a[1],l=hypot(dx,dy)
        return [-y+dx*.33*side/l,x-1.26+dy*.33*side/l,z*1.59]
      })
      const A=offset(1),B=offset(-1)
      const a=A.slice(0,-6), b=B.slice(0,-6)
      const c=a[a.length-1],d=b[b.length-1]
      a.push([c[0]+.39,c[1]+.71,.12],[2.73,4.93,.18],[2.76,5.94,.15],[2.25,6.74,.12],
        [1.18,7.12,.03],[.11,6.77,-.02],[-.45,5.86,-.06],[-.29,4.91,-.06],[d[0]-.39,d[1]+.83,-.035],...b.reverse())
      for(let k=0;k<13;k++){
        const t=smooth(1-k/13)
        a[a.length-1-k][0]-=.41*t
        a[a.length-1-k][1]+=.45*t
      }
      line(a,.275,S.rust)
      break
    }
    case 'slip':{
      line([[-5,.22,-.1],[-3,.24,.08],[-1.47,.23,.5],[-.01,.45,-.3],[.42,1.34,.05],[-.56,1.86,.08],[-1.88,1.28,-.18],[-2.15,.22,-.52],[-1.61,-1.3,.08],[-.62,-1.73,.05],[.01,-.9,-.19],[-.29,.58,.6],[.59,1.11,.38],[2.79,1.76,.21],[4.65,1.18,0],[5.19,-.17,-.14],[4.64,-1.78,-.19],[2.96,-2.1,.04],[.8,-1.1,.4],[-.94,-.66,.42],[-1.8,-.44,-.28],[-3.75,-1.43,-.1]],.346,S.green,{end:false})
      break
    }
    case 'butterfly': {
      // 连续扭两次，外湾绕过两条长端，从前面穿进中孔。先画左端至圈顶的半程。
      const a=[[-5.7,-1.25,0],[-3.63,-1.42,.13],[-2.14,-1.34,.49],[-.77,-1.22,-.13],[0,-1.04,.51],[1.12,-.56,.63],[1.45,.17,.42],[1.11,.84,-.13],[0,1.22,-.43],[-1.51,1.27,-.06],[-2.38,.59,.03],[-2.53,-.44,-.04],[-2.28,-1.48,-.49],[-1.61,-2.08,-.17],[-.89,-1.86,.49],[-.58,-1.06,1.11],[-.53,-.22,.11],[-.55,.83,-1.11],[-.73,1.71,-.77],[-1.43,2.97,-.31],[-1.29,4.19,.21],[-.62,4.86,.1],[0,4.94,.01]]
      const b=a.slice(0,-1).map(([x,y,z],i)=>[-x,y,(i===4||i===5||i===7||i===8)?-z:z]).reverse()
      line(a.concat(b),.307,S.blue)
      break
    }
    case 'reef':{
      const a=[[-5.61,-.82,.08],[-3.65,-.72,.15],[-1.96,-.72,.48],[-.84,-.82,.12],[.02,-1.32,-.49],[1.05,-1.83,-.12],[1.93,-1.51,.35],[2.13,-.72,.48],[2.15,.07,.19],[2.12,.79,.47],[1.92,1.52,.32],[1.04,1.84,-.07],[.01,1.31,-.48],[-.85,.85,.11],[-1.98,.79,.48],[-3.55,.78,.07],[-4.65,.91,.05]]
      const b=mirror(a).map(([x,y,z])=>[x,y,-z])
      line(a,.363,S.red,{end:false})
      line(b,.363,S.navy,{end:false})
      break
    }
    case 'sheet':
    case 'double-sheet': {
      const dbl=id==='double-sheet'
      line([[-5.69,-1.29,.05],[-3.94,-1.31,-.1],[-1.93,-1.04,.1],[.57,-.95,-.07],[2.63,-1.01,.34],[3.31,-.34,.16],[3.06,.77,.06],[1.78,1.11,-.01],[-1.08,.86,.02],[-3.01,.43,.1],[-3.91,.24,.05]],.412,S.blue,{end:false,name:'绳湾'})
      const b=[[5.68,-.09,0],[4.17,.05,-.3],[3.31,-.02,-.78],[2.38,-.17,-.35],[1.94,-.08,.36],
        [1.52,.13,1.07],[.79,.42,1.25]]
      if(dbl) {
        b.push([.11,1.11,1.26],[-.76,1.36,1.04],[-1.57,1.44,.79],[-2.12,1.31,.03],[-2.04,.54,-.79],
          [-1.94,-1.1,-.8],[-1.55,-1.93,-.08],[-1.18,-1.68,.7],[-1.13,-.93,.84],[-1.09,.28,.86],
          [-1.07,1.11,.29],[-.91,1.44,-.21],[-.89,.73,-.84],[-.86,-1.07,-.74],[-.48,-1.83,-.18],[.31,-1.6,.51])
      } else b.push([-.14,.992,.962],[-.83,1.26,.771],[-1.32,1.55,.469],[-1.59,1.58,-.17],
        [-1.64,1.1,-.66],[-1.56,.47,-.797],[-1.39,-1.03,-.807],[-.89,-1.86,-.14],[-.32,-1.65,.697])
      b.push([.64,-.94,.85],[.85,-.24,.493],[.84,.34,.49],[.82,1.08,.77],[.83,1.9,.72],[.76,3.11,.24])
      line(b,.315,S.rust,{end:false,name:'工作绳'})
      break
    }
    case 'carrick': {
      // 两个方向相反的开环。每一股经过八次交叉，含一次自交的两个分支。
      const a=[[-6.35,2.68,.04],[-4.8,1.89,.18],[-3.09,1.02,-.44],[-1.49,-.08,.46],[-.07,-1.07,-.46],[1.58,-1.78,.12],[2.86,-1.31,.45],[3.31,-.39,.26],[3.08,.86,-.46],[2.18,1.52,-.03],[.72,1.21,.47],[-.39,.56,.11],[-1.51,-.13,-.46],[-2.79,-1.13,.49],[-4.92,-2.02,.16]]
      const b=[[6.35,-1.34,.06],[4.89,-1.39,-.03],[2.91,-1.31,-.48],[1.51,-.16,.46],[.68,1.22,-.46],[-.94,1.8,.05],[-2.23,1.63,.18],[-3.09,.94,.47],[-3.38,-.19,.02],[-2.81,-1.12,-.45],[-1.56,-1.8,.03],[-.02,-1.06,.48],[1.5,-.17,-.47],[3.1,.9,.49],[4.82,2.25,.06]]
      line(a,.377,S.red,{end:false,name:'左绳'})
      line(b,.377,S.blue,{end:false,name:'右绳'})
      break
    }
    case 'fisherman': {
      // 绳端在前侧穿入两圈之间。每一侧有两个绕柱的卷圈和夹在斜压股下的出入段。
      const a=[[-5.63,-.46,-.03],[-3.57,-.312,-.35],[-2.13,-.074,-.42],[-1.086,.015,-.396],
        [-.497,-.081,-.354],[0,-.357,.021],[.49,-.31,.369],[.97,-.344,.484],[1.49,.01,.9]]
      const arc=x=>seq(20,t=>{
        const v=PI*(.252+1.51*t)
        return [x,1.04*sin(v),1.038*cos(v)]
      })
      a.push(...arc(1.684),[1.43,-.462,1.116],[1.04,.025,1.386],[.65,.51,1.145],
        ...arc(.433),[.56,-.02,.932],[.9,.356,.562],[1.41,.391,.374],[2.1,.38,.34],[2.97,.83,.18],[4.36,1.33,.035])
      for(const p of a)if(abs(p[0])<2.3)p[0]*=.79
      line(a,.32,S.red,{end:false,name:'右结 · 赤绳'})
      line(mirror(a),.32,S.navy,{end:false,name:'左结 · 靛绳'})
      model.pitch=-.063
      break
    }
    case 'zeppelin':{
      const a=[[-5.88,.34,.19],[-3.41,.13,.04],[-2.21,-.56,-.45],[-1.02,-.91,.24],[.25,-1.02,.57],[1.14,-.43,.47],[1.26,.63,.1],[.74,1.19,.04],[-.45,1.41,.34],[-1.94,1.17,.45],[-2.49,.41,.15],[-2.18,-.57,.51],[-1.51,-1.52,.11],[-.55,-1.2,-.53],[-.32,-.14,-.66],[-.4,.68,.17],[-.44,1.42,1.13],[-.2,3.26,.35]]
      line(a,.33,S.blue,{end:false})
      line(mirror(a).map(([x,y,z])=>[x,y,-z]),.33,S.red,{end:false})
      break
    }
    case 'clove':
    case 'constrictor': {
      pole(0,1.21,9.6)
      // 在横杆展开面上安排穿压。两种绕法都从过桥段下面穿出，束紧结多从第一圈下方回穿一次。
      const tight=id==='constrictor',R=1.564,a=[]
      const cyl=(x,v,rho=R)=>[x,rho*sin(v),rho*cos(v)]
      if(tight) a.push([.42,3.83,1.14],[.1,2.29,1.51],cyl(-.38,.72,1.69),cyl(-.82,.27),
        cyl(-.92,-.09,1.78),cyl(-.81,-.42,2.30),cyl(-.85,-.74,2.14),cyl(-1.12,-1.11))
      else a.push([-.73,3.8,1.09],[-.48,2.29,1.47],cyl(-.44,.66,1.78),cyl(-.51,.11),cyl(-.75,-.45),cyl(-1.03,-1.11))
      a.push(...seq(20,t=>cyl(-1.11-.16*t,-1.19-t*(TAU-2.19))))
      a.push(cyl(-1.28,.71,1.64),cyl(-1.13,.49,2.04),cyl(-.71,.327,2.28),cyl(-.03,.015,2.29),
        cyl(.68,-.32,2.29),cyl(1.187,-.58,2.03),cyl(1.29,-.79,1.66))
      a.push(...seq(20,t=>cyl(1.28-.16*t,-1.0-t*(TAU-2.19))))
      if(tight) a.push(cyl(1.04,.82),cyl(.87,.28),cyl(.59,-.153),cyl(.01,-.452),cyl(-.72,-.56),
        cyl(-1.38,-.55),[-1.84,-1.34,1.25],[-1.73,-2.32,1.51],[-1.3,-3.93,1.31])
      else a.push(cyl(.97,.55),cyl(.58,.086),cyl(.45,-.35),cyl(.46,-.81,1.97),[.59,-2.29,1.36],[.845,-3.96,1.1])
      model.stretch='y';model.yaw=tight?.28:-.12;model.pitch=tight?-.36:-.22
      for(const v of a)v[0]*=tight?.755:.677
      line(a,.342,tight?S.plum:S.red)
      break
    }
    case 'cow':
    case 'prusik': {
      const thin=id==='prusik', r=thin?.209:.342, R=thin?.99:1.51, n=thin?3:1
      pole(0,R-r,thin?9.1:9.73,thin?'rope':'wood')
      const half=[[-(thin?.45:1.37),thin?3.14:4.91,.85],[-.52,2.47,R-.11],[-.52,1.06,R],[-r*1.2,.12,R+.06]]
      half.push(...seq(22*n,t=>{
        const v=-.17-(TAU*n-1.08)*t
        return [-r*(1.27+2.24*n*t),R*sin(v),R*cos(v)]
      }))
      half.push([-(n*2.2+.67)*r,.46*R,R+.22],[-1.62*r,.86*R,R+r*1.88],[0,.87*R,R+r*2.1])
      const a=half.concat(half.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z]))
      if(thin){
        a.push([.52,4.14,.67],[.34,4.6,.61],[0,4.79,.58],[-.39,4.59,.6],[-.52,4.09,.71],
          [-.462,3.46,.812],half[0])
        model.stretch='y'
      }
      line(a,r,thin?S.gold:S.green,{closed:thin})
      model.pitch=-.17;model.yaw=.09
      break
    }
    case 'monkey': {
      // 每组三圈在外侧面上平行。在内侧被下一组覆盖的一段换道。
      // 在相邻两个面共有的角落换轴。三组始终是一根连续曲线。
      const r=.309, a=[[2.54,3.93,-.23],[2.39,2.85,-.35],[2.06,1.54,-.53]]
      const pack=[]
      for(let i=-1;i<=1;i++){
        const z=.667*i, x=1.932-.088*i*i, h=1.134-.012*i*i
        pack.push([x-.201,.759,z],[x-.036,.347,z],[x,-.063,z],[x-.105,-.585,z],[x-.362,-.926,z],
          [.96,-h,z],[.22,-h-.028,z],[-.633,-h,z],[-1.24,-h+.092,z],[-x+.145,-.68,z],
          [-x,-.12,z],[-x+.062,.458,z],[-x+.247,.819,z],[-1.17,h-.09,z])
        if(i!==1)pack.push([-.683,h,z+.058],[.034,h+.018,z+.333],[.67,h,z+.604],[1.235,h-.105,z+.667])
        else pack.push([-.84,h+.172,z+.133])
      }
      for(let k=0;k<3;k++)for(const [x,y,z] of pack)a.push(k===0?[x,y,z]:k===1?[z,x,y]:[y,z,x])
      a.push([1.472,1.136,-.765],[1.48,1.862,-1.04],[1.662,2.749,-1.098],[1.63,3.38,-.877])
      line(a,r,S.rust)
      model.yaw=.633;model.pitch=-.407
      break
    }
    case 'turks-head': {
      // 三周中每条经向截线遇到三股，五个波峰。十次换层构成过一压一。
      const a=seq(228,t=>{
        const u=TAU*t*.991, v=3*u+.42, phase=5*u, R=2.95+.32*sin(2*phase)
        return [R*sin(v),1.06*cos(phase),R*cos(v)]
      })
      line(a,.254,S.blue)
      model.yaw=-.22;model.pitch=.77
      break
    }
    default:throw Error('未知绳结 '+id)
    }
  }

  function hairStyle(c,i,width,props={}) {
    return {style:'hair',name:'发束 '+(i+1),width,end:false,flat:.9,tip:'hair',...props}
  }
  // 编在一起的发束在发圈中共用截面约束，发梢仍可单独摆动。
  function bindEnds(indices,y,r,w=.23,color='#89603b',x=0,z=0) {
    tie(y,r,w,color,x,z)
    const band=model.ties[model.ties.length-1]
    band.members=[]
    for(const i of indices){
      const a=L[i]
      const end=a.points.reduce((k,p,j)=>abs(p[1]-y)<abs(a.points[k][1]-y)?j:k,0)
      if(!a.pins.includes(end))a.pins.push(end)
      band.members.push([i,end])
    }
  }
  function plait(hair,method) {
    const french=method==='french', dutch=method==='dutch', lace=method==='lace'
    const feed=french||dutch||lace
    const r=hair?.398:.343, A=hair?.857:.77, h=hair?9.3:8.93, N=2, shift=dutch?1:-1
    const width=t=>feed?.71+.31*smooth(t*1.86):1-.095*t
    const pt=(i,t)=>{
      const a=t*N*TAU+i*TAU/3, u=width(t)
      const scalp=feed?.35*sin(PI*min(1,t*1.4)):0
      return [A*sin(a)*u+(lace?.52*(1-t):.13)*sin(t*PI),-h/2+t*h,scalp+(dutch?.38:0)+r*1.22*shift*sin(2*a)*u]
    }
    const ids=[]
    for(let i=0;i<3;i++){
      const p=seq(116,t=>pt(i,t))
      const [x,y,z]=p[0],e=p[p.length-1]
      if(feed)p.unshift([x*.91,-h/2-.16,-1.81],[x*.93,-h/2-1.04,-1.48],
        [x*1.17,-h/2-1.28+.15*abs(x),-.84],[x*1.12,-h/2-.72,z*.74-.21])
      else p.unshift([x*.77,-h/2-.72,z*.48],[x*.94,-h/2-.27,z*.82])
      if(hair) {
        p.push([e[0]*.45,e[1]+.39,e[2]*.52],[e[0]*.48,e[1]+.81,e[2]*.58],
          [e[0]*.58+.054*sin(i*2.5),e[1]+1.24,e[2]*.55],[e[0]*.62+.14*cos(1.7*i),e[1]+1.83+.12*i,e[2]*.47])
        ids.push(line(p,r,hairColors[i],hairStyle(null,i,(t,q)=>{
          const b=clamp((q[1]+h/2)/h)
          return width(b)*(.98+.12*sin(PI*b))*(1-.42*smooth((q[1]-4.3)/.67))*(1-.82*smooth((q[1]-5.75)/.93))*(feed?.68+.32*smooth(t/.13):1)
        })))
      } else {
        p.push([e[0]*1.02,h/2+.3,e[2]*.8],[e[0]*1.32,h/2+.95,e[2]*.55])
        line(p,r,[S.blue,S.cream,S.red][i],{style:'cotton'})
      }
    }
    if (hair)bindEnds(ids,5.18,.625,.198,'#835736')
    if (feed) {
      // 发片沿后脑的弧面从两侧向中央聚拢。发束到达外槽时并入，随后越过或穿过中束。
      const bySide=[[],[]]
      for(let j=0;j<9;j++){
        const t=(j+.5)/12, side=j%2?1:-1
        if(lace&&side<0)continue
        let i=0
        for(let k=1;k<3;k++) if(pt(k,t)[0]*side>pt(i,t)[0]*side)i=k
        const b=pt(i,t+.03)
        const row=floor(j/2), rel=row/(side===1?3:4), s=sin(PI*rel)
        const w=lace?2.96+.24*s:1.61+1.33*s
        const y=b[1]-(lace?1.62:.94-.26*rel)
        const depth=lace?1.33:1.47+1.03*s
        const root=-5.24+6.21*rel
        const surf=-4.68+5.36*rel
        const end=[b[0]+side*.07,b[1]+.049,b[2]+(dutch?-.21:.19)]
        const points=lace?[
          [side*(w-.68),y-.53,-depth-.37],
          [side*(w-.41),y-.6,-depth-.17],
          [side*w,y-.5,-depth*.47],
          [side*w*.93,y-.19,-depth*.14],
          [side*(w*.74),y+.18,b[2]-.04],
          [side*(abs(b[0])*.63+.37*w),b[1]-.54,b[2]+.2],end]:
          [[side*.24,root*.93,-depth+.11],
          [side*.25,root,-depth-.43],
          [side*w*.58,root+.09*(1-rel*2),-depth-.24],
          [side*w*.91,surf-.18*(1-rel*2),-depth*.78],
          [side*w,surf,-depth*.47],
          [side*w*.91,mix(surf,y,.67),-depth*.12],
          [side*(.72*w+.09),y+.2,b[2]-.15+(dutch?-.37:.15)],
          [side*(abs(b[0])*.65+.35*w),b[1]-.31,b[2]+(dutch?-.2:.18)],end]
        const l=line(points,.292,hairColors[(j+1)%6],hairStyle(null,3+j,t=>.58+.42*smooth(t/.16)-.84*smooth((t-.79)/.21),
          {tip:'feeder',name:(side<0?'左':'右')+'加发 '+(floor(j/2)+1)+' → '+(i+1),spacing:.19}))
        join(l,i,end,b)
        L[l].fan={side,target:i,at:nearest(i,b),lace}
        bySide[side<0?0:1].push(l)
      }
      for(const group of bySide)group.forEach((k,u)=>{
        L[k].fan.before=group[u-1]
        L[k].fan.after=group[u+1]
      })
    }
  }
  // 每个动作给出相邻两道的左下标，以及从左边经过的股在上还是在下。
  function crossings(n,ops,repeats,r,step,hair) {
    const pitch=r*2.14, order=Array.from({length:n},(_,i)=>i)
    const lane=i=>(i-(n-1)/2)*pitch, h=ops.length*repeats*step
    const paths=order.map(i=>[[lane(i)*1.04,-h/2-.63,0],[lane(i),-h/2,0]])
    for(let j=0;j<repeats*ops.length;j++) {
      const [a,top] = ops[j%ops.length]
      for(let m=0;m<n;m++){
        const k=order[m],x=lane(m)
        const dir=m===a?1:m===a+1?-1:0
        paths[k].push([x+dir*pitch/2,-h/2+(j+.5)*step,dir*top*r*1.21],[x+dir*pitch,-h/2+(j+1)*step,0])
      }
      ;[order[a],order[a+1]]=[order[a+1],order[a]]
    }
    // 把连续的换道接成斜线，保留交叉处的高度。
    for(let i=0;i<n;i++){
      const p=paths[i],a=p.map(q=>q.slice())
      for(let j=1;j<p.length-1;j++){
        p[j][0]=.40*a[j][0]+.30*(a[j-1][0]+a[j+1][0])
        if(!a[j][2])p[j][2]=.34*(a[j-1][2]+a[j+1][2])
      }
      const x=lane(order.indexOf(i))
      if(hair) {
        for(const q of p) q[0]*=1-.17*smooth(q[1]*2/h)
        p.push([x*.42,h/2+.56,.12*sin(i*3)],[x*.4,h/2+.86,.15*cos(i*3)],[x*.56+.11,h/2+1.5+.18*cos(i*2),.14*sin(i)])
        line(p,r,hairColors[i],hairStyle(null,i,(t,q)=>(1-.13*t)*(1-.57*smooth((q[1]-h/2+.12)/.69))*(1-.95*smooth((q[1]-h/2-.83)/.64))))
      } else {
        p.push([x*1.06,h/2+.83,0])
        line(p,r,[S.red,S.straw,S.green,S.cream,S.navy][i],{style:'cotton'})
      }
    }
    if(hair)bindEnds(order,h/2+.71,pitch*(n-1)*.21+.124)
  }
  function five(asHair) {
    const h=9.56
    for(let j=0;j<5;j++){
      const p=seq(172,t=>{
        const w=asHair?1.04-.25*t:1,phase=TAU*(1.48*t+j/5)
        return [1.29*w*sin(phase),h*(t-.5),-.447*w*sin((asHair?4:2)*phase)]
      })
      const [x,y,z]=p[0],q=p[p.length-1]
      p.unshift([x*.92,y-.54,z*.85])
      if(asHair){
        p.push([q[0]*.42,q[1]+.61,q[2]*.59],[q[0]*.48,q[1]+.87,q[2]*.6],[q[0]*.7,q[1]+1.98+.28*cos(j*2),q[2]*.47])
        line(p,.294,hairColors[j],hairStyle(null,j,(t,q)=>(1.07-.22*t)*(1-.42*smooth((q[1]-h/2+.1)/.63))*(1-.96*smooth((q[1]-h/2-.88)/1.13))))
      }else{
        p.push([q[0]*1.13,q[1]+.76,q[2]*.6])
        line(p,.284,[S.red,S.straw,S.green,S.cream,S.navy][j],{style:'cotton'})
      }
    }
    if(asHair)bindEnds([0,1,2,3,4],h/2+.67,.632)
  }
  function hair(){
    model.kind='hair';model.stretch='y'
    switch(id){
    case 'plait':case 'french':case 'dutch':case 'lace':
      plait(true,id);break
    case 'twist':
      for(let i=0;i<2;i++){
        const p=seq(135,t=>{
          const a=t*TAU*2.85+i*PI+.51, w=(.615-.19*t)*(1-.43*smooth((t-.85)/.09))
          return [w*cos(a),-5.67+10.49*t,w*sin(a)]
        })
        const last=p[p.length-1]
        p.push([last[0]*1.4,5.32,last[2]*1.15],[last[0]*1.49-.16,6.13+.21*i,last[2]+.08])
        line(p,.591,hairColors[i],hairStyle(null,i,t=>(1-.34*t)*(1-.27*smooth((t-.84)/.08))*(1-.96*smooth((t-.93)/.07)),{twist:4.7}))
      }
      bindEnds([0,1],4.76,.574)
      break
    case 'fishtail':{
      // 同一小缕轮流到两边的外缘。相邻换手落下一拍，九拍后同一缕从另一侧重新出发。
      // 前面横越己侧的发片，背面随补入的头发逐步向外移，形成连续回程。
      const count=9, height=9.38, beats=22.65
      const cross=[
        [1.04, .016],[.847,.445],[.391,.612],[.002,.382],[-.1,-.201],
        [-.254,-.502],[-.521,-.584],[-.799,-.525],[-.984,-.313]
      ]
      function ring(i) {
        const j=((i%count)+count)%count,p=cross[j]
        return [(Math.floor(i/count)%2===0?1:-1)*p[0],p[1]]
      }
      function field(a) {
        const n=floor(a),t=a-n
        const A=ring(n-1),B=ring(n),C=ring(n+1),D=ring(n+2)
        return B.map((v,i)=>v+(C[i]-v)*t*t*(3-2*t)+.5*t*(1-t)*((1-t)*(C[i]-A[i])-t*(D[i]-v)))
      }
      for(let j=0;j<count;j++){
        const dir=j%2?-1:1
        const p=seq(186,t=>{
          const [x,z]=field(t*beats+.39-j), w=1.12-.27*t+.033*sin(PI*t)
          return [dir*x*w*1.12+.068*sin(3*t),height*(t-.5),z*w]
        })
        const [x,y,z]=p[0],[u,v,h]=p[p.length-1]
        p.unshift([x*1.06,y-.84+.14*sin(2.41*j),z*.72],[x*1.035,y-.39,z*.77])
        p.push([u*.63,v+.46,h*.71],[u*.41,v+.84,h*.61],[u*.49,v+1.23,h*.64],
          [u*.69-.1*sin(j*1.37),v+2.13+.29*cos(j*1.48),h*.71-.05])
        line(p,.198,hairColors[j%6],hairStyle(null,j,(t,q)=>{
          const d=clamp((q[1]+height*.5)/height)
          return (1.14-.268*d)*(1-.29*smooth((q[1]-4.56)/.86))*(1-.85*smooth((q[1]-5.91)/1.05))
        },{tip:'fish',spacing:.152}))
      }
      bindEnds(L.map((_,i)=>i),5.5,.588,.215,'#704029')
      break
    }
    case 'waterfall': {
      model.stretch='x'
      const h=4.96,N=7
      for(let j=0;j<2;j++){
        const p=seq(145,t=>{
          const a=t*PI*N+j*PI
          return [h*(2*t-1),-1.26+.46*cos(a)+.34*sin(PI*t),.42*sin(a)]
        })
        line(p,.358,hairColors[j],hairStyle(null,j,()=>1,{end:true,tip:'root'}))
      }
      for(let j=0;j<N;j++){
        const t=(j+.5)/N,x=h*(2*t-1),y=-1.26+.34*sin(PI*t)
        const p=[[x-.78,y-2.15,-.69],[x-.28,y-1.09,-.21],[x,y,.03],[x+.17,y+.92,.14],[x+.22+.27*cos(j),y+2.11,.13*cos(j)],[x-.12+.26*sin(j*5),y+3.69+.36*cos(j),.09],[x+.25+.2*cos(j),y+5.2+.44*sin(j*4),-.25]]
        line(p,.322,hairColors[(j+2)%6],hairStyle(null,j+2,t=>(1-.1*t)*(1-.957*smooth((t-.72)/.28)),{tip:'fall',flat:.76}))
      }
      break
    }
    case 'four-hair':
      crossings(4,[[2,1],[1,-1],[0,1],[1,1]],6,.341,.398,true)
      break
    case 'five-hair':
      five(true)
      break
    case 'bubble': {
      for(let j=0;j<10;j++){
        const a=TAU*j/10, top=-5.72
        const p=seq(162,t=>{
          const phase=t*4%1, R=(.488+.784*Math.pow(Math.max(0,sin(phase*PI)),1.28))*(1-.25*t)
          return [R*cos(a+.27*t),top+t*10.17,R*sin(a+.27*t)]
        })
        p.push([.413*cos(a+.27),4.83,.414*sin(a+.27)],[.59*cos(a+.32),5.66+.29*sin(j*4),.51*sin(a+.32)])
        line(p,.236,hairColors[j%5],hairStyle(null,j,(t,q)=>{
          const qy=clamp((q[1]-top)/10.17)
          return (.611+.94*Math.pow(abs(sin(qy*4*PI)),1.16))*(1-.22*t)*(1-.95*smooth((q[1]-4.79)/.98))
        },{flat:.96}))
      }
      for(let j=0;j<=4;j++)bindEnds(L.map((_,i)=>i),-5.72+j*10.17/4,.699*(1-j*.058),.217)
      break
    }
    }
  }

  function cord() {
    model.kind='cord';model.stretch='y'
    const cotton={style:'cotton'}
    switch(id){
    case 'cordage':
      for(let j=0;j<2;j++)line(seq(154,t=>{
        const a=TAU*4.5*t+PI*j, R=.423+.111*abs(2*t-1)**12
        return [R*cos(a),10*(t-.5),R*sin(a)]
      }),.412,[S.straw,S.green][j],{...cotton,twist:1.04})
      break
    case 'three-cord':
      plait(false,id);break
    case 'five-flat':
      five(false);break
    case 'four-round':
    case 'kumihimo':{
      // 两列反向绕行的线，将穿越相位错开半拍。圆编每次相遇都互换内外层。
      const k=id==='kumihimo',n=k?8:4,r=k?.217:.324,R=r*(k?2.72:2.02), turns=k?2.06:2.28
      const coral='#d74725',indigo='#182d42'
      const palette=k?[coral,indigo,coral,indigo,coral,indigo,coral,indigo]:[S.green,S.straw,S.red,S.navy]
      for(let j=0;j<n;j++){
        const side=j%2?1:-1
        line(seq(176,t=>{
          const u=TAU*t*turns,a=TAU*j/n+side*u, rad=R+side*r*1.046*sin(u*n/2)
          return [rad*cos(a),(k?8.85:9.3)*(t-.5),rad*sin(a)]
        }),r,palette[j],cotton)
      }
      model.pitch=.1
      break
    }
    case 'cobra':case 'spiral':case 'net':{
      const grid=id==='net',spiral=id==='spiral',count=grid?16:4, r=grid?.124:.195
      const step=grid?3.68:spiral?3.88:3.85
      const rows=grid?5:1, levels=grid?2:12, span=grid?13.85:step*levels
      const pitch=grid?3.87:2.51
      const lane=i=>(i-(count-1)/2)*pitch
      const paths=Array.from({length:count},(_,i)=>[[lane(i),-rows*span/2-5,0]])
      for(let row=0;row<rows;row++) {
        const y0=(row-rows/2)*span,offset=row%2*2
        if(offset) for(const i of [0,1,count-2,count-1]) paths[i].push([lane(i),y0+span*.5,0])
        for(let j=offset;j+3<count;j+=4) {
          const center=(lane(j)+lane(j+3))/2, start=y0+(span-levels*step)/2
          const P=paths.slice(j,j+4)
          for(let n=0;n<levels;n++){
            const y=start+step*(n+.5),d=n%2?-1:1
            const left=n%2?3:0,right=3-left
            const front=spiral?left:0, back=spiral?right:3,sign=spiral?1:d
            const add=(which,arr)=>arr.forEach(([x,t,z])=>{
              const working=which===0||which===3
              P[which].push([center+(working?sign:1)*x,y+t*step/4.38,z])
            })
            add(1,[[-1.04,-1.83,0],[-1.04,1.83,0]])
            add(2,[[1.04,-1.83,0],[1.04,1.83,0]])
            add(front,[[-3.36,-1.93,0],[-4.01,-1.0,-.67],[-3.83,.42,-1.11],[-2.84,.9,.32],[-1.83,.167,1.99],[0,.01,2.078],[1.83,-.167,1.99],[2.84,-.9,.32],[3.83,-.42,-1.11],[4.01,1,-.67],[3.36,1.93,0]])
            add(back,[[3.36,-1.93,0],[3.16,-.12,1.41],[2.67,1.05,.01],[1.68,.181,-1.98],[0,0,-2.078],[-1.68,-.181,-1.98],[-2.67,-1.05,.01],[-3.16,.12,1.41],[-3.36,1.93,0]])
          }
        }
      }
      for(let i=0;i<count;i++){
        paths[i].push([lane(i),rows*span/2+5,.08])
        const p=paths[i].map(([x,y,z])=>axial([x*r,y*r,z*r],spiral?y*.146:0))
        const c=grid?[S.green,S.straw,S.straw,S.green][i%4]:[S.red,S.cream,S.cream,spiral?S.straw:S.navy][i]
        line(p,r*.947,c,{...cotton,name:grid?'编线 '+(i+1):['左工作绳','左芯','右芯','右工作绳'][i]})
      }
      break
    }
    case 'hitch-row':{
      // 将竖轴上的双半结转为斜轴，首尾仍然竖垂。
      const slope=.417,r=.147,dx=1.16
      line([turn([-5.425,0,0],slope),turn([5.425,0,0],slope)],.183,S.navy,{...cotton,name:'轴线'})
      for(let j=0;j<8;j++){
        const x=dx*(j-3.5)
        const h=turn([x,0,0],slope)
        // 每条工作绳是一个围绕斜轴的双套结。柱面角连续多转两周，两脚从斜股底下出来。
        const cyl=(u,v,R=.351)=>turn([x+u,R*sin(v),R*cos(v)],slope)
        const b=[[h[0]-.19,-3.84,.05], [h[0]-.155,h[1]-.94,.21],
          cyl(-.162,-.823,.439),cyl(-.135,-.154),cyl(-.191,.32),cyl(-.313,.925)]
        b.push(...seq(15,t=>cyl(-.345-.056*t,1.16+t*(TAU-2.11))))
        b.push(cyl(-.394,-.64,.437),cyl(-.314,-.4,.603),cyl(.012,0,.676),
          cyl(.32,.42,.598),cyl(.405,.732,.399))
        b.push(...seq(15,t=>cyl(.397-.081*t,1.015+t*(TAU-2.18))))
        b.push(cyl(.272,-.725),cyl(.135,-.065),cyl(.105,.448,.39),cyl(.119,.95,.462))
        b.push([h[0]+.22,h[1]+.96,.13],[h[0]+.33,3.99,0])
        line(b.map(([x,y,z])=>[x,y,-z]),r,[S.red,S.gold,S.cream,S.green][j%4],{...cotton,name:'绕线 '+(j+1)})
      }
      break
    }
    case 'box':{
      const r=.244, step=1.02
      const basis=[[-1,-1],[1,1],[1,-1],[-1,1]]
      for(let i=0;i<4;i++){
        const [sx,sz]=basis[i],p=[]
        for(let j=0;j<10;j++){
          const side=j%2?-1:1,y=(j-5)*step
          const f=i<2?[sx*side,sz]:[sx,sz*side]
          const path=[[-1,0,.274],[-1,.27,.274],[-.73,.47,.274],[.73,.53,.274],[1,.73,.274],[1,1,.274]]
          for(const [a,b,c] of path){
            const u=-a*.612*(i<2?f[0]:f[1]),v=c*(i<2?f[1]:f[0])
            p.push(i<2?[u,y+b*step,v]:[v,y+b*step+.5*step,u])
          }
        }
        line(p,r,[S.navy,S.blue,S.red,S.gold][i],cotton)
      }
      model.yaw=-.55;model.pitch=.23
      break
    }
    }
  }

  function weave(){
    model.kind='weave';model.stretch='xy'
    const satin=id==='satin-weave', nx=satin?15:16, ny=satin?10:12, delta=.563, r=.172
    const x=i=>(i-(nx-1)/2)*delta, y=j=>(j-(ny-1)/2)*delta
    function warp(i,j){
      if(id==='plain')return (i+j)%2===0
      if(id==='basket')return (floor(i/2)+floor(j/2))%2===0
      if(id==='twill')return (i-j+4*ny)%4<2
      return (i-2*j+5*ny)%5!==0
    }
    const z=(i,j)=>warp(i,j)?.195:-.195
    model.weave={nx,ny,delta,warp}
    const col=satin?['#20766f','#eab96d']:id==='twill'?['#224d6b','#f0dcb2']:id==='basket'?[S.rust,'#267574']:['#b74632','#eacfa1']
    for(let i=0;i<nx;i++){
      const p=[[x(i)+.04*cos(i),y(0)-.88-.21*cos(i*4),0]]
      for(let j=0;j<ny;j++) p.push([x(i),y(j),z(i,j)])
      p.push([x(i)+.05*sin(i),y(ny-1)+.81+.11*sin(i*1.9),0])
      line(p,r,col[0],{name:'经线 '+(i+1),style:satin?'silk':'yarn',spacing:.177})
    }
    const p=[]
    for(let j=0;j<ny;j++){
      const rev=j%2, d=rev?-1:1
      if(!j)p.push([x(0)-1.04,y(j),0])
      for(let i=0;i<nx;i++) {
        const k=rev?nx-1-i:i
        p.push([x(k),y(j),-z(k,j)])
      }
      if(j===ny-1)p.push([x(rev?0:nx-1)+d*.98,y(j),0])
      else {
        const k=rev?0:nx-1,b=x(k)
        p.push([b+d*.51,y(j),-z(k,j)*.55],[b+d*.77,y(j)+delta/2,0],[b+d*.51,y(j+1),-z(k,j+1)*.55])
      }
    }
    line(p,r,col[1],{name:'往返纬线',style:'yarn',spacing:.177})
  }
  function needle(){
    model.kind='stitch';model.stretch='x'
    const cloth=model.cloth={w:10.9,h:4.98,thickness:.054,holes:[]}
    const steps=[],r=id==='satin-stitch'?.098:id==='back'?.103:.117, h=cloth.thickness+r+.02
    // 正反两面沿一条线连续穿行。落针附近局部悬空，背面的换位也占实际长度。
    const put=(x,y,z)=>steps.push([x,y,z])
    function hole(x,y){
      put(x,y,0)
      cloth.holes.push([x,y])
    }
    function segment(x,y,u,v,sign=1,zExtra=0) {
      const D=hypot(u-x,v-y), dx=(u-x)/D,dy=(v-y)/D, turn=min(.175,D*.26)
      put(x+turn*dx,y+turn*dy,sign*h)
      put((x+u)/2,(y+v)/2,sign*(h+.023+zExtra))
      put(u-turn*dx,v-turn*dy,sign*h)
      hole(u,v)
    }
    let color=S.red
    switch(id){
    case 'running':{
      hole(-4.55,0)
      for(let j=0;j<11;j++) segment(-4.55+j*.827,0,-4.55+(j+1)*.827,0,j%2?-1:1)
      break
    }
    case 'back':{
      hole(-3.62,0)
      for(let j=0;j<9;j++){
        const x=-4.5+j
        segment(x+.88,0,x+.12,0)
        if(j<8) {
          const v=j%2?.181:-.181
          put(x+.145,v,-h)
          put(x+.53,v*1.19,-h-.06)
          put(x+1.54,v*1.28,-h-.07)
          put(x+1.85,v,-h)
          hole(x+1.88,0)
        }
      }
      color=S.blue
      break
    }
    case 'cross':{
      // 先排斜针再回绣。相邻两次从相同的格边穿过，回程在底下再叠一层。
      const count=6,step=1.49,c=-count*step/2
      const x=j=>c+j*step,lo=.713,hi=.914
      hole(x(0),lo)
      for(let j=0;j<count;j++){
        segment(x(j),lo,x(j+1),-lo,1)
        segment(x(j+1),-lo,x(j+1),j===count-1?hi:lo,-1)
      }
      for(let j=count-1;j>=0;j--){
        segment(x(j+1),hi,x(j),-hi,1,.262)
        if(j>0){
          put(x(j),-.813,-.31);put(x(j),-.55,-.465)
          put(x(j),0,-.477);put(x(j),.55,-.465)
          put(x(j),.813,-.31);hole(x(j),hi)
        }
      }
      color='#b03442'
      break
    }
    case 'chain':{
      const c=-4.58,d=1.173
      for(let j=0;j<7;j++){
        const x=c+j*d
        if(!j)hole(x,-.16)
        put(x+.21,-.28,j?h+.24:h);put(x+.58,-.53,h+.1)
        put(x+1.14,-.59,h);put(x+1.52,-.36,h)
        put(x+1.61,0,h);put(x+1.51,.36,h)
        put(x+1.15,.6,h);put(x+.66,.56,h+.12);put(x+.18,.27,j?h+.23:h)
        hole(x,.16)
        segment(x,.16,x+d,-.16,-1)
      }
      segment(c+7*d,-.16,c+7*d+.87,.08,1,.301)
      color=S.green
      break
    }
    case 'satin-stitch':{
      const n=40,d=.207,c=-.5*(n-1)*d
      let previous
      for(let j=0;j<n;j++){
        const x=c+j*d, t=(j+.5)/n, reach=1.58*sin(PI*t)**.75+.14, center=.29*sin(TAU*t)
        const a=[x,center-reach],b=[x+.16,center+reach]
        if(!j)hole(...a)
        else segment(...previous,...a,-1,.02)
        segment(...a,...b,1,.12*sin(PI*t))
        previous=b
      }
      color='#ae3b46'
      break
    }
    case 'herringbone':{
      const d=.94,step=.514
      let x=-4.5,y=.921
      hole(x,y)
      for(let j=0;j<9;j++){
        const u=x+d+step
        // 新针起始处压住上一长针，到达另一侧时再从下一长针的下方经过。
        const lift=j?.261:0
        put(x+.086*(u-x),y*.828,h+lift*.55)
        put(x+.178*(u-x),y*.644,h+lift)
        put(x+.43*(u-x),y*.14,h+.066)
        put(u-.17*(u-x),-y*.66,h)
        put(u-.08*(u-x),-y*.84,h)
        hole(u,-y)
        if(j<8)segment(u,-y,u-step,-y,-1)
        x=u-step;y=-y
      }
      color=S.plum
      break
    }
    }
    line(steps,r,color,{style:'silk',name:'绣线',spacing:r*.78,tip:id==='satin-stitch'?'satin':'',
      width:(t,p)=>id==='cross'?.62+.38*smooth(abs(p[2])/.188):1,pin:(p,i,ps)=>abs(p[2])<=.052||(i>0&&ps[i-1][2]*p[2]<0)})
  }
  const needles=typeof module!=='undefined'&&module.exports?require('./knitting.js'):root.FiberKnitting
  const spindle=typeof module!=='undefined'&&module.exports?require('./spinning.js'):root.FiberSpin
  const hook=typeof module!=='undefined'&&module.exports?require('./crochet.js'):root.FiberCrochet
  if(hook?.ids.includes(id)){
    hook.crochet(model,line)
    return model
  }
  if(spindle?.ids.includes(id)){
    spindle.spin(model,line)
    return model
  }
  if(id==='swatch'){
    needles.knit(model,line,options)
    return model
  }
  if(needles?.ids.includes(id)){
    needles.knit(model,line)
    return model
  }
  if(['plait','french','dutch','lace','twist','fishtail','four-hair','five-hair','bubble','waterfall'].includes(id))hair()
  else if(['cordage','three-cord','four-round','five-flat','kumihimo','cobra','spiral','net','hitch-row','box'].includes(id))cord()
  else if(['plain','basket','twill','satin-weave'].includes(id))weave()
  else if(['running','back','cross','chain','satin-stitch','herringbone'].includes(id))needle()
  else knot()
  for(const l of L) for(const p of l.points) p[1]*=-1
  for(const b of [...model.ties,...model.poles]) b.y*=-1
  if(model.cloth) for(const p of model.cloth.holes) p[1]*=-1
  return model
}
const api={create,sample}
if(typeof module!=='undefined' && module.exports)module.exports=api
else root.FiberPatterns=api
})(globalThis)
