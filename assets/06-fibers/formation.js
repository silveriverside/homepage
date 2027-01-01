/* 局部成圈与加捻。每根线从第零帧起保有完整材料坐标和静长。
   驱动件和夹持行程按示教需要指定，夹持之间由同一套线芯方程求解。 */
(function(root){
'use strict'
const node=typeof module!=='undefined'&&module.exports
const {Tying,Path,scene,motion,times,span,STEP,at,lerp,clamp,distance,smooth,mix}=node?require('./tie-physics.js'):root.TiePhysics
const {sin,cos,sqrt,max,min,abs,PI,hypot,round,ceil,atan2,acos}=Math
const TAU=PI*2
const copper='#b44930',sea='#216b68',straw='#d29945',blue='#27628a',umber='#985538'
const seq=(n,f)=>Array.from({length:n+1},(_,k)=>f(k/n))
const row=(pts,r,color,name,style='wool',twist=-1)=>({points:pts,r,color,name,style,twist})
function textile(id,lines,angle){
  const m=scene(id,lines,[],...angle)
  m.kind='textile'
  m.lines.forEach((l,i)=>Object.assign(l,{style:lines[i].style,twist:lines[i].twist}))
  return m
}
function rod(id,points,r,color,style=6){return {id,points,r,color,style}}
function roundBar(name,a,b,r,color,style){
  if(!['holder','left','right'].includes(name))return rod(name,[a,b],r,color,style)
  const taper=min(.665,2.76*r),tip=.22*r
  const bar=rod(name,[a,lerp(b,a,taper/distance(a,b)),b],r,color,style)
  bar.radii=[r,r,tip]
  return bar
}
// 运动针具用一串胶囊表述。每个子步都检测针与完整线段的最近点，不依靠采样点的端点距离。
class Tooling{
  constructor(){this.caps=[];this.count=0}
  update(bars){
    this.bars=bars
    this.count=0
    for(const bar of bars)if(bar.solid!==false){
      for(let k=1;k<bar.points.length;k++){
        const a=bar.points[k-1],b=bar.points[k],id=this.count++
        const c=this.caps[id]||(this.caps[id]={})
        c.x=a[0];c.y=a[1];c.z=a[2];c.vx=b[0]-c.x;c.vy=b[1]-c.y;c.vz=b[2]-c.z
        c.vv=c.vx*c.vx+c.vy*c.vy+c.vz*c.vz+1e-17
        c.r=bar.r;c.bar=bar.id
        c.dr=bar.radii?bar.radii[k]-bar.radii[k-1]:0
        c.loX=min(a[0],b[0])-c.r;c.loY=min(a[1],b[1])-c.r;c.loZ=min(a[2],b[2])-c.r
        c.hiX=max(a[0],b[0])+c.r;c.hiY=max(a[1],b[1])+c.r;c.hiZ=max(a[2],b[2])+c.r
      }
    }
  }
  project(sim,report=null){
    const {p,r,w,segments}=sim,caps=this.caps
    for(let k=0;k<this.count;k++){
      const {x,y,z,vx,vy,vz,vv:vv0,dr,r:h,loX,loY,loZ,hiX,hiY,hiZ}=caps[k]
      for(let q=0;q<segments.length;q++){
        const i=segments[q],a=i*3,R=max(r[i],r[i+1])
        if(max(p[a],p[a+3])+R<loX||min(p[a],p[a+3])-R>hiX||
           max(p[a+1],p[a+4])+R<loY||min(p[a+1],p[a+4])-R>hiY||
           max(p[a+2],p[a+5])+R<loZ||min(p[a+2],p[a+5])-R>hiZ)continue
        const ux=p[a+3]-p[a],uy=p[a+4]-p[a+1],uz=p[a+5]-p[a+2]
        const dx=p[a]-x,dy=p[a+1]-y,dz=p[a+2]-z
        const uu=ux*ux+uy*uy+uz*uz+1e-17,uv=ux*vx+uy*vy+uz*vz
        // 针尖的半径沿轴变化。最小化轴距平方减去合计半径的平方。
        const vv=vv0-dr*dr
        const du=dx*ux+dy*uy+dz*uz,dv=dx*vx+dy*vy+dz*vz+dr*(h+r[i]),det=uu*vv-uv*uv
        let s=det>1e-14*uu*vv?clamp((uv*dv-vv*du)/det):0,t=(s*uv+dv)/vv
        if(t<=0){t=0;s=clamp(-du/uu)}
        else if(t>=1){t=1;s=clamp((uv-du)/uu)}
        const nx=dx+s*ux-t*vx,ny=dy+s*uy-t*vy,nz=dz+s*uz-t*vz
        const d2=nx*nx+ny*ny+nz*nz,D=h+t*dr+(1-s)*r[i]+s*r[i+1]
        if(d2>=D*D)continue
        const d=sqrt(d2)+1e-14
        if(report){
          if(d/D<report.ratio){report.ratio=d/D;report.tool=caps[k].bar;report.at=i}
          continue
        }
        const b=w[i]*(1-s),c=w[i+1]*s,scale=(D-d)/(d*(b*(1-s)+c*s+1e-12))
        p[a]+=nx*b*scale;p[a+1]+=ny*b*scale;p[a+2]+=nz*b*scale
        p[a+3]+=nx*c*scale;p[a+4]+=ny*c*scale;p[a+5]+=nz*c*scale
      }
    }
  }
}
function start(plan,settings={}){
  const tools=new Tooling()
  const controls=(g,t)=>{
    const state=plan.rig(t)
    tools.state=state
    // 接织对照保留第一行，从第二行开始撤去针具。两次求解都保留托纱边。
    const remove=settings.noNeedle&&plan.gateCount&&(!plan.secondStep||round(t/STEP)>=plan.secondStep)
    tools.update(remove?state.tools.filter(q=>q.id==='rail'):state.tools)
    plan.controls(g,t,state)
  }
  const run=new Tying({...plan,controls},settings)
  run.tools=tools
  run.noNeedle=!!settings.noNeedle&&!!plan.gateCount
  if(tools.count||plan.guide)run.sim.obstacles=()=>{
    if(plan.guide)plan.guide(run.sim,tools.state)
    if(tools.count)tools.project(run.sim)
  }
  return run
}
// 舌针。+Y 为升针方向，针钩朝 −Z。局部包含一只旧圈和一段尚未成圈的工作纱。
// 旧圈首尾留在被夹持的织片一侧。新纱仅两端受控，中央由移动针钩兜住。
function needle(opts={}){
  const seconds=7.5,r=.129,R=1.045
  const gate=new Path([[-R,0,2.7],[-R,0,1.8],...seq(18,u=>[-R*cos(PI*u),0,R-.103-R*sin(PI*u)]),[R,0,1.8],[R,0,2.7]],.024).nodes(.13,true)
  const b=4.22
  const supply=seq(68,u=>[b*(2*u-1),2.09,-1.72])
  const model=textile('knit-loop',[row(gate,r,sea,'旧圈'),row(supply,r,copper,'工作纱')],[.77,.46])
  const phases=times([
    [0,'旧圈在钩内','青色旧圈套着钩头。砖红色工作纱还在钩外。'],
    [1.82,'退圈','针升起，针舌打开。旧圈退到针舌下面。'],
    [2.55,'垫纱','两端喂入工作纱，把它送到敞开的针钩下。'],
    [3.75,'闭口','针钩带着新纱回落。针舌合上，把两根线分开。'],
    [5.08,'脱圈','旧圈从闭合的针头滑过。新线在针钩中继续下行。'],
    [6.12,'弯纱成圈','新线从旧圈中带出。两边仍在送纱，中间只靠针钩牵引。']
  ])
  function rig(t){
    const [H,A,retreat]=motion([
      [0,.47,.662,0],[.23,.47,.662,0],[.85,1.38,2.764,.004],[1.57,2.66,2.936,.144],
      [2.06,3.16,2.936,.48],[2.51,3.16,2.936,.995],[3.51,3.16,2.936,.995],
      [4.10,2.27,2.43,.995],[4.57,1.39,1.56,.995],[5.19,.77,.662,.995],
      [5.98,-.22,.662,.995],[7.24,-1.53,.662,.995],[seconds,-1.53,.662,.995]],t)
    const upper=seq(12,u=>[0,H-.39+.39*sin(PI*u),.39*cos(PI*u)])
    const hinge=[0,H-1.44,.339]
    const tip=[0,hinge[1]+1.171*cos(A),hinge[2]-1.171*sin(A)]
    const tools=[
      rod('hook',[[0,H-6.85,.39],...upper,[0,H-.551,-.39]],.116,'#5e8188'),
      roundBar('latch',hinge,tip,.071,'#bc8432'),
      roundBar('pivot',[-.128,hinge[1],.361],[.128,hinge[1],.361],.068,'#855526')
    ]
    const [Y,Z]=motion([[0,2.09,-1.72],[2.42,2.09,-1.72],[3.27,2.14,.004],[3.57,2.36,0],[3.9,2.39,0]],t)
    const D=max(0,.35-H+.252),draw=hypot(.93,D)-.93
    const X=b-.992*draw
    return {H,A,retreat,X,Y:t<3.52?Y:max(.35,min(Y,H-.31)),Z,tools}
  }
  function controls(g,t,{X,Y,Z,retreat}){
    const n=(gate.length-1)/2
    for(const k of [0,round(.42*n),round(.61*n),round(.79*n),n,round(1.21*n),round(1.39*n),round(1.58*n),n*2]){
      const p=gate[k]
      g.add(k,[p[0],p[1],p[2]-retreat],k===n?.8:.36,1,1)
    }
    g.add(gate.length,[-X,Y,Z],.27)
    g.add(gate.length+supply.length-1,[X,Y,Z],.27)
  }
  return {model,seconds,rig,controls,phases,iterations:9,bend:.59,drag:.949,mu:.24}
}
// 三枚针共用一根纬纱。两根铜杆只近似沉降片承托纱线的边界，撤针时仍保留。
function knitBed({tuck=false,miss=false}={}){
  const n=3,P=3.024,gap=.536,seconds=7.5+gap*(n-1)
  const basic=needle(),gate=basic.model.lines[0].points,colors=['#186560','#87913c','#276588']
  const b=P+5.75,r=.129
  const xs=[-P,0,P]
  const offset=(p,x)=>[p[0]+x,p[1],p[2]]
  const rows=xs.map((x,i)=>row(gate.map(p=>offset(p,x)),r,colors[i],'旧圈 '+(i+1)))
  const supply=seq(round(2*b/.146),u=>[b*(2*u-1),.838,-1.72])
  rows.push(row(supply,r,copper,'工作纱'))
  const model=textile('weft-row',rows,[.18,.58])
  const phases=times([
    [0,'三只旧圈','三枚针各带一只旧圈。留意横过整排的砖红色工作纱。'],
    [.65,'升针',miss?'只有两侧升针。中针留在低位，旧圈留在针钩内。':tuck?'中针只升到集圈位置。中间这只旧圈没有退到针舌下方。':'针舌打开，三只旧圈都退到各自的针杆上。'],
    [2.47,'垫纱',miss?'工作纱横过中针上方，只进入两侧针钩。':'同一根纱进入三个钩口。工作纱中段没有夹点。'],
    [3.72,'闭口',tuck?'中针和两侧一样接住新纱，却没有放掉旧圈。':'观察第一枚针的针舌转动，再看相邻针的时间差。'],
    [5.52,'脱圈',miss||tuck?'两侧带出新圈。看中针，它没有将新纱穿过旧圈。':'三枚针依次下降。点亮「穿点」，看三对交点出现的次序。'],
    [7.09,miss?'一段浮线':tuck?'两层同挂':'看沉降弧',miss?'中针只留旧圈。红线跨过这一针，在两侧成圈。':tuck?'中针同时留住旧圈和新增的悬弧。下一次成圈要一同穿过两层。':'看两个托纱点之间的弯弧。三个新圈横向相连，共用一根线。']
  ])
  function rig(t){
    const tools=[]
    const {Y,Z,retreat}=basic.rig(t)
    let take=0
    for(let j=0;j<n;j++){
      const tau=t-j*gap*span(t,3.51,3.51+gap*(n-1)+.37)
      const bar=basic.rig(miss&&j===1?0:tau),x=xs[j]
      // 滑针不升针。集圈只升到旧圈留在针舌上的高度。两侧退圈后回到垫纱高度。
      let dy=0
      if(tuck&&j===1)dy=min(1.41,max(bar.H,.27))-bar.H
      else if(!(miss&&j===1))dy=min(0,1.888-bar.H)*span(t,1.97,2.53)
      for(const part of bar.tools)tools.push({...part,points:part.points.map(([a,b,c])=>[x+a,b+dy,c])})
      if(j<n-1){
        const u=x+P*.5
        tools.push(roundBar('rail',[u,.035,-1.953],[u,.035,1.4],.16,'#a26238'))
      }
      // 按钩头行程估计需要送入的余量。两个端点之间没有对新纱的牵引或位置替换。
      const D=max(0,.35-(bar.H+dy)+.252)
      if(!miss||j!==1)take+=hypot(1,D)-1
    }
    return {tools,X:b-1.094*take,Y:min(max(Y,.77*(1-span(t,4.7,5.61))),.838),Z:Z+.11*span(t,2.45,3.31),retreat}
  }
  function controls(g,t,{X,Y,Z,retreat}){
    for(let j=0;j<n;j++){
      const l=model.lines[j],m=(l.points.length-1)/2
      const yy=tuck&&j===1?-.48*span(t,5.21,6.45):0
      const dz=j===1&&tuck?min(retreat,.07):miss&&j===1?0:retreat
      for(const k of [0,round(.42*m),round(.61*m),round(.79*m),m,round(1.21*m),round(1.39*m),round(1.58*m),m*2]){
        const p=l.points[k]
        g.add(l.start+k,[p[0],p[1]+yy,p[2]-dz],k===m?.8:.36,1,1)
      }
    }
    const w=model.lines[n]
    g.add(w.start,[-X,Y,Z],.27)
    g.add(w.stop-1,[X,Y,Z],.27)
  }
  const shot=t=>motion([[0,-.87,.487,0,0,.1,10.45,5.55],[2,-.767,.328,0,.97,.22,11.86,6.76],
    [4.852,-.67,.449,0,.49,.13,10.084,5.5],[6.23,-.33,.687,0,-.31,.03,10.073,5.5],[seconds,-.18,.38,0,-.52,.13,9.33,5.16]],t)
  return {model,seconds,phases,controls,rig,shot,bed:true,hold:miss||tuck,iterations:13,bend:.59,mu:.18,drag:.983}
}
// 针舌已经闭合时，用针钩、针杆和针舌的实际中心线围出钩口，逐根求交。
// 跨过针头上方的浮线与留在针钩内的悬弧，可以据此区分。
function contents(plan,p,state,j=1){
  const hook=state.tools.filter(a=>a.id==='hook')[j],latch=state.tools.filter(a=>a.id==='latch')[j]
  if(!hook||!latch||distance(latch.points[1],hook.points.at(-1))>.2)return null
  const x=hook.points[0][0]
  const poly=[...hook.points.slice(1),latch.points[1],latch.points[0]]
  function inside(y,z){
    let ok=false
    for(let i=0;i<poly.length;i++){
      const [,a,b]=poly[i],[,c,d]=poly[(i+1)%poly.length]
      if((b<z)!==(d<z)&&a+(c-a)*(z-b)/(d-b)>y)ok=!ok
    }
    return ok
  }
  return (plan.parts||plan.model.lines).map(line=>{
    let count=0
    for(let i=line.start*3;i<3*(line.stop-1);i+=3){
      if((p[i]<x)===(p[i+3]<x))continue
      const t=(x-p[i])/(p[i+3]-p[i])
      if(inside(mix(p[i+1],p[i+4],t),mix(p[i+2],p[i+5],t)))count++
    }
    return count
  })
}
// 钩编局部。将钩上若干圈在视野外分段、分色，比较同一次引线穿过几个圈。
// 每个圈仍由一段可弯曲的实体材料组成，钩头上不挂新纱的控制点。
function hooking(opt={}){
  const n=opt.n||2,s=.59,top=s*(n-1)/2,R=.996,r=.124,seconds=5.35
  const names=['第一圈','第二圈','第三圈']
  const colors=[sea,straw,blue]
  const rows=[]
  for(let j=0;j<n;j++){
    const y=top-j*s
    const line=new Path([[-R,y,1.99],[-R,y,1.15],...seq(18,u=>[-R*cos(PI*u),y,.142-R*sin(PI*u)]),[R,y,1.15],[R,y,1.99]],.032).nodes(.129,true)
    rows.push(row(line,r,colors[j],names[j]))
  }
  const b=4.66
  const supply=seq(78,u=>[b*(1-2*u),top+.857,-1.585])
  rows.push(row(supply,r,copper,'工作纱'))
  const model=textile('hook-'+n,rows,[-.78,.557])
  const phases=times([
    [0,'数钩上的圈',['','钩上留一个活圈，再带出一圈就会多一节锁针。','钩上已有两圈。这里从短针收束之前开始。','钩上三圈。这里看中长针收束时的一次穿三圈。'][n]],
    [1.09,'绕线','工作纱从钩头下方进入凹口。旧圈留在钩柄上。'],
    [2.07,'钩住','钩头回撤。两边开始送纱，中间的砖红线搭住钩内侧。'],
    [3.0,'引出','让线弯随钩头穿过'+['','青色的活圈','青、金两圈','青、金、蓝三圈'][n]+'。'],
    [4.59,'保留活圈','钩上最后仍留一圈。隐藏钩针，沿着刚刚带出的线弯往回看。']
  ])
  const xp=top+1.746,xq=-top-1.315
  function rig(t){
    const [H]=motion([[0,xp],[1.88,xp],[2.55,top+.58],[3.22,top-.08],[4.4,-top-.73],[5.1,xq],[seconds,xq]],t)
    const [Y,Z]=motion([[0,top+.857,-1.585],[.38,top+.857,-1.585],[1.36,top+.89,.05],[1.86,top+1.128,.052],[2.17,top+1.043,.04]],t)
    const D=max(0,top+.343-H+.264),X=b-(hypot(.892,D)-.892)
    const upper=seq(12,u=>[0,H-.369+.369*sin(PI*u),.369*cos(PI*u)])
    const tools=[
      rod('hook',[[0,H-7.996,.369],...upper,[0,H-.506,-.313]],.123,'#9b6932',5)
    ]
    return {tools,H,Y:t<1.84?Y:max(top+.343,min(Y,H-.316)),Z,X}
  }
  function controls(g,t,{X,Y,Z}){
    for(const l of model.lines.slice(0,n)){
      const end=l.stop-l.start-1
      for(const u of [0,.236,.348,.5,.652,.764,1]){
        const i=round(u*end)
        g.add(l.start+i,l.points[i],.294,1,1)
      }
    }
    const line=model.lines[n]
    g.add(line.start,[X,Y,Z],.218);g.add(line.stop-1,[-X,Y,Z],.218)
  }
  const shot=t=>motion([
    [0,-.899,.61,0,.41,.05,7.21,5.56],
    [2,-.948,.51,0,.51,.06,6.41,5.17],
    [3.06,-.856,.55,0,.36,.12,5.94,4.82],
    [5.3,-.614,.62,0,-.44,.2,5.92,4.92]],t)
  return {model,seconds,phases,rig,controls,shot,n,mu:.244,iterations:9,bend:.544,drag:.955}
}
// 合捻。转盘在下端转动；入口的夹点移向轴心。中间的两根或三根单纱没有内插轨迹。
function plying(opt={}){
  const N=opt.n||2,sz=N===2?.209:.178,rt=sz/sin(PI/N),seconds=8
  const len=8,begin=3.99
  const turns=opt.turns??-2.5
  const start=1.19
  const inputs=[copper,straw,blue]
  const phases=times([
    [0,'分开单纱','在上端分别夹住单纱。下端各有一个固定在转盘上的入口。'],
    [1.34,'并拢','上端的夹子向内靠拢。中间仍是自由线段。'],
    [2.78,'传捻','下端转过的角度逐渐沿纱线传递。观察第一处交叠向上移动。'],
    [5.08,'合股','看一根单纱怎样转到另一根背后，又绕回前面。两端保持轻微张力。'],
    [7.35,'停转','下端停止旋转，余下的波动在阻尼下逐渐减小。']
  ])
  const axes=Array.from({length:N},(_,j)=>.19+TAU*j/N)
  const track=(a,y,r)=>[r*cos(a),y,r*sin(a)]
  const top=1.24
  const model=textile('ply-'+N,axes.map((a,k)=>{
    const points=seq(60,t=>track(a,begin-len*t,mix(top,rt*1.3,t)))
    return row(points,sz,inputs[k],'单纱 '+(k+1),'cotton',turns<0?-1.12:1.12)
  }),[.18,.098])
  function rig(t){
    const f=span(t,.28,1.83),angle=TAU*turns*span(t,start,7.25)
    const R=mix(top,rt*1.72,f)
    const lift=len-sqrt(max(0,len*len-(rt*angle)**2))-(opt.comp??.012)*f
    const y=begin-len+lift
    const ends=axes.map(a=>[track(a,begin,R),track(a+angle,y,rt*1.3)])
    const tools=[
      roundBar('disc',[0,y-.32,0],[0,y-.38,0],.155,'#ad6a38',5)
    ]
    return {f,angle,y,ends,tools}
  }
  function controls(g,t,{ends}){
    for(const [j,l] of g.sim.model.lines.entries()){
      g.add(l.start,ends[j][0],.048,1,1)
      g.add(l.stop-1,ends[j][1],.048)
    }
  }
  return {model,seconds,phases,controls,rig,turns,drag:opt.drag??.993,iterations:opt.iterations??11,mu:opt.mu??.044,bend:opt.bend??1.45}
}
// 牵伸时两边的束端错开滑移。握持区下游只抓住四束纤维的两端；另外四束的下端留空。
function drafting(opt={}){
  const seconds=8,turns=opt.turns??1.4
  const cols=4,r=.158,spread=.485
  const tones=['#b67940','#da9955','#ecc18c','#c49668','#d8af7d','#90552c','#e3bd90','#bb8358']
  const info=[],lines=[],Y=-2.96,draw=1.4
  const v=(a,y,R)=>[R*cos(a),y,R*sin(a)]
  for(let j=0;j<8;j++){
    const a=j*PI/4+.145,lower=j%2>0,i=j>>1
    const top=lower?1.74+.124*(i*3%4):3.47+.105*i
    const end=lower?Y:-1.56-.127*(i*3%4)
    const f=y=>lower?spread- .182*span(-y,2.05,3):spread+.858*span(y,.89,3.86)
    const pts=new Path(seq(84,u=>v(a,mix(top,end,u),f(mix(top,end,u)))),0).nodes(.146)
    const n=pts.length-1,edge=round(n*(top-.485)/(top-end))
    info.push({a,lower,top,end,edge,n})
    lines.push(row(pts,r,tones[j],(lower?'前束 ':'后束 ')+(i+1),'roving',.25))
  }
  const model=textile('draft-loop',lines,[.265,.096])
  model.lines.forEach((l,m)=>{
    const {lower,n}=info[m]
    l.radii=l.radii.map((r,i)=>r*(.28+.72*span(lower?i:n-i,0,3.6)))
  })
  const phases=times([
    [0,'看束端','深浅两组短束相互搭接。每束都有自己的两个端点。'],
    [1.03,'牵伸','上端保持不动，下端带着前束向下走。留意两组束端之间的距离。'],
    [2.74,'握持','牵伸停住，夹持点将要加捻的区段与上方的松散纤维隔开。'],
    [3.36,'加捻','下端转动。观察捻回怎样传到交叠处，后束的尖端仍可以滑动。'],
    [7.39,'停转','转盘停下，看看各束的弯曲、贴合和露在外面的断头。']
  ])
  function rig(t){
    const f=span(t,.65,2.83),angle=TAU*turns*span(t,3.02,7.30)
    const twist=(opt.D??.305)*angle
    const H=4.76
    const lift=H-sqrt(max(1,H*H-twist*twist))
    const y=Y-draw*f+lift
    const tools=[roundBar('disc',[0,y-.24,0],[0,y-.52,0],.146,'#ad6a38',5)]
    return {tools,f,angle,y,lift}
  }
  function controls(g,t,{angle,f,y,lift}){
    for(const [m,l] of model.lines.entries()){
      const {a,lower,top,edge,n}=info[m]
      if(lower){
        g.add(l.start,v(a,top-draw*f,spread),.128,1,1)
        g.add(l.start+n,v(a+angle,y,.303-.008*f),.086)
      }else{
        g.add(l.start,l.points[0],.072,1,1)
        g.add(l.start+edge,l.points[edge],.115,1,1)
      }
    }
  }
  // 束口为无摩擦的收拢边界。只约束径向外移，允许材料沿轴和切向滑动。
  function guide(s,{f,angle}){
    const m=span(f,.01,.95)
    if(m<=0)return
    const p=s.p
    for(let j=0;j<s.n;j++){
      const a=3*j,y=p[a+1]
      if(y>.44||y< -4.15)continue
      const R=.472-.186*span(-y,1.67,2.38)+.074*span(-y,3.08,3.45)
      const x=p[a],z=p[a+2],d=x*x+z*z
      if(d<R*R)continue
      const k=1-(1-R/sqrt(d))*.37*m
      p[a]*=k;p[a+2]*=k
    }
  }
  return {model,seconds,rig,controls,info,guide,turns,phases,iterations:9,bend:opt.bend??1.14,mu:opt.mu??.12,drag:opt.drag??.983}
}
// 放大的棒针局部。左针从 −Z 指向 +Z，右针由下向上。
// 右针尖越过一只或两只旧圈，在工作纱另一侧抬起，再把一弯新纱带回。
function hand(opt={}){
  const n=opt.n===2?2:1,purl=opt.purl?1:0
  const r=.119,R=1.169,b=4.32,S=purl?-1:1
  const rows=[]
  for(let j=0;j<n;j++){
    const z=(j-.5*(n-1))*.65
    const curve=[[-R,-2.09,z],[-R,-.75,z],...seq(16,u=>[-R*cos(PI*u),.38+R*sin(PI*u),z]),[R,-.75,z],[R,-2.09,z]]
    rows.push(row(new Path(curve,.024).nodes(.127,true),r,j?straw:sea,n===1?'旧圈':j?'第二圈':'第一圈'))
  }
  rows.push(row(seq(76,u=>[(2*u-1)*b,.625,-1.365*S]),r,copper,'工作纱'))
  const model=textile('hand-'+(purl?'p':n),rows,[.911,-.403])
  const seconds=7.72
  const phases=times([
    [0,'留住旧圈',n>1?'左针上有两只相邻的旧圈。留意右针会穿几只圈。':'旧圈先挂在左针上，工作纱放在织片'+(purl?'前方。':'后方。')],
    [.56,'插针',n>1?'让右针一次穿入两只旧圈。':purl?'右针从后向前，出现在工作纱前面。':'从前向后穿过旧圈，右针尖到达工作纱的后方。'],
    [2.17,'绕线','把新线压到右针尖以下，让右针带住新纱。'],
    [3.17,'带出新圈',n>1?'只带出一只新圈，它穿过两只旧圈。':purl?'右针把线弯带回织片背面。':'右针将线弯带回正面。放慢看两条圈柱穿过旧圈。'],
    [5.68,'退下旧圈',n>1?'两只旧圈一起离开左针，右针只多一个新圈。':'左针退开，旧圈放下，新圈留在右针上。']
  ])
  function rig(t){
    const [z,ay,ayarn]=motion([
      [0,1.87,.168,.625],[.44,1.87,.168,.625],
      [1.83,-1.842,.103,.657],[2.18,-1.842,.177,.557],[2.91,-1.842,.47,-.24],
      [3.23,-1.842,.47,-.26],[4.13,-.236,.47,-.265],[5.44,1.571,.476,-.27],
      [5.83,1.571,.476,-.27],[7.33,1.29,1.241,.166],[seconds,1.29,1.241,.166]],t)
    const release=span(t,5.61,6.57),take=span(t,6.33,7.34)
    const leftTip=1.14-2.55*release
    const y=1.167
    const from=-1.365+.323*span(t,3.23,5.32)
    const X=t<3.23?b:b-(hypot(.965,max(0,z+.336-from))-.965)*.995
    const tools=[
      roundBar('left',[0,y,leftTip-6.17],[0,y,leftTip],.215,'#ce9150',5),
      roundBar('right',[0,ay-6.1,z*S],[0,ay,z*S],.198,'#815133',5)
    ]
    return {z:z*S,ay,release,take,tools,X,Y:ayarn,Z:from*S}
  }
  function controls(g,t,{X,Y,Z,take}){
    for(let j=0;j<n;j++){
      const l=model.lines[j]
      for(const u of [0,.239,.38,.5,.62,.761,1]){
        const k=round((l.points.length-1)*u),p=l.points[k]
        g.add(l.start+k,[p[0],p[1]-.824*take,p[2]],.235,1,1)
      }
    }
    const l=model.lines[n]
    g.add(l.start,[-X,Y,Z],.166);g.add(l.stop-1,[X,Y,Z],.166)
  }
  const shot=t=>motion([[0,.89,-.37,0,0,0,6.35,5.06],[2,1.06,-.41,0,.03,0,6.22,4.91],[3.62,.95,-.345,0,.0,.0,6,5],[5.02,.621,-.263,0,-.12,0,6.36,4.84],[5.78,.511,.233,0,-.12,0,6.12,4.9],[seconds,.432,.696,0,-.36,.17,6.52,5.8]],t)
  return {model,rig,controls,phases,seconds,n,purl,shot,roll:.38,bend:.638,iterations:10,drag:.953,mu:.24}
}
// 扭圈起针。两个自由尾之间的线弯转过半圈，交叉点分列轴线两侧。
// 握点沿等弧长间隔选取。针进入后松掉弯顶的辅助握持，只牵两端。
function cast(opt={}){
  const r=.122,A=.795,L=2.136,seconds=6.25
  const radial=u=>A-(A-.237)*sin(PI*u)**2
  const beta=u=>span(u,.079,.921)
  function leg(h,t){
    return seq(32,u=>{const a=t*beta(u),s=radial(u);return [-s*cos(a),-h*(1-u),s*sin(a)]})
  }
  const edge=new Path(leg(L,0),0).length
  function gripPath(angle){
    let l=.42,h=L
    for(let i=0;i<13;i++){
      const m=(l+h)/2
      if(new Path(leg(m,angle),0).length>edge)h=m
      else l=m
    }
    const s=leg((l+h)/2,angle)
    const arc=seq(32,u=>[-A*cos(PI*u)*cos(angle),A*sin(PI*u),A*cos(PI*u)*sin(angle)])
    return new Path([...s,...arc.slice(1,-1),...s.map(([x,y,z])=>[-x,y,-z]).reverse()],0)
  }
  const init=gripPath(0),pts=init.nodes(.12,true)
  const model=textile('backwards-loop',[row(pts,r,sea,'起针线')],[.978,-.29])
  const phases=times([
    [0,'留一弯线','从已经捏起的线弯开始。左边接已有的针目，右边通向线团。'],
    [.55,'扭半圈','将线弯转过半圈，下面两条腿交换前后位置。'],
    [2.86,'穿入针尖','保留这一处交叉，把针尖送到线圈里。'],
    [4.14,'松掉上方夹持','让弯顶离开捏线的手，保留下边两处牵引。'],
    [5.1,'拉到针身','轻轻牵住两头，使新圈落在针身上。用在行边可添一针。']
  ])
  function rig(t){
    const angle=PI*span(t,.455,2.83),tip=-1.74+3.49*span(t,2.75,4.37)
    const release=span(t,4.36,5.02),pull=span(t,4.57,6.09)
    const tools=[roundBar('holder',[0,0,tip-7.2],[0,0,tip],.316,'#bd7842',5)]
    return {tools,angle,tip,release,pull}
  }
  const end=gripPath(PI)
  function controls(g,t,{angle,release,pull}){
    const rail=angle===PI?end:angle===0?init:gripPath(angle)
    const n=pts.length-1
    for(let j=1;j<16;j++)g.add(n*j/16,rail.get(rail.length*j/16),.228,1-release,1)
    for(const k of [0,n]){
      const p=rail.get(k?rail.length:0)
      const q=[p[0],mix(p[1],-2.764,pull),p[2]]
      g.add(k,q,.18)
    }
  }
  const shot=t=>motion([[0,.4,-.24,0,-.62,0,5.19,4.19],[1.62,1.568,-.225,0,-.51,0,5.31,4.23],
    [2.89,2.486,-.221,0,-.492,0,5.19,4.24],[4.44,2.235,-.317,0,-.49,0,5.36,4.02],
    [seconds,2.498,-.039,0,-1.08,0,5.39,4.75]],t)
  return {model,phases,seconds,controls,rig,shot,roll:.24,iterations:11,bend:.53,drag:.942,mu:.28}
}
// 收针。把先织的一圈从后织的一圈和右针尖上提过去。
// 用离散握点代替挑圈的左针，放松时不改动线芯的材料长度。
function bind(opt={}){
  const r=.13,R=1.004,h=2.12,y0=-1.72,z0=-.753,seconds=6.6
  function bent(R,y,h,z){
    return new Path([[-R,y,z],[-R,y+h*.55,z],...seq(20,u=>[-R*cos(PI*u),y+h+R*sin(PI*u),z]),[R,y+h*.55,z],[R,y,z]],.023).nodes(.145,true)
  }
  const a=bent(R,y0,h,z0),b=bent(.488,-2.48,2.555,.472)
  const model=textile('cast-off',[row(a.map(([x,y])=>[x,y0+cos(-.196)*(y-y0),z0+sin(-.196)*(y-y0)]),r,sea,'先织的圈'),row(b,r,copper,'后织的圈')],[1.095,-.188])
  const phases=times([
    [0,'先织两针','两圈都在右针上。先织的青圈已经撑开，后织的红圈靠近针尖。'],
    [.69,'挑起第一圈','用夹点代表挑圈的左针，向上提起靠里的青圈。'],
    [1.77,'跨过第二圈','青圈越过红圈顶部，红圈仍在右针上。'],
    [2.705,'越过针尖','青圈滑出针尖，红圈穿在它里面。'],
    [4.7,'收掉一针','青圈落到红圈根部。下一针织好后可以重复这个动作。']
  ])
  function rig(t){
    const [angle,z]=motion([[0,-.196,z0],[.41,-.196,z0],[1.39,.024,z0],[2.31,.474,z0],[3.39,1.054,z0],
      [4.58,1.554,z0],[4.86,1.57,z0],[6.35,1.57,-2.155],[seconds,1.57,-2.155]],t)
    const release=span(t,4.48,5.195)
    const tools=[roundBar('holder',[0,0,-5.28],[0,0,1.274],.216,'#be7c37',5)]
    return {angle,release,z,tools}
  }
  function controls(g,t,{angle,z,release}){
    for(const u of [0,.2,.363,.50,.637,.8,1]){
      const j=round((b.length-1)*u)
      g.add(a.length+j,b[j],.185,1,1)
    }
    for(let j=0;j<=12;j++){
      const end=j===0||j===12
      const i=round((a.length-1)*j/12),p=a[i],d=p[1]-y0
      g.add(i,[p[0],y0+cos(angle)*d,z+sin(angle)*d],.254,end?1:1-release,end?1:0)
    }
  }
  const shot=t=>motion([[0,1.08,.27,0,-.34,.08,5.36,5.16],[2.15,.973,.324,0,-.36,.06,5.68,5.38],[4.01,1.04,.61,0,-.71,.43,5.84,5.21],[seconds,.61,.49,0,-.85,0,5.76,5.01]],t)
  return {model,seconds,rig,controls,phases,shot,roll:.15,bend:.435,iterations:10,drag:.94,mu:.22}
}
// 绕加针。在圆柱切点外分配余纱长度，只有两端跟随牵引，中央自由贴到针面。
function yarnOver(){
  const r=.125,R=.403,L=1.91,D=3.03,seconds=5.89
  const a=[-R,-L,-.38]
  const pts=seq(44,u=>lerp(a,[-R,D,.38],u))
  const model=textile('yarn-over',[row(pts,r,copper,'工作纱')],[2.3,-.24])
  const phases=times([
    [0,'留出工作纱','这段线从上一针引出。先看它在针身的哪一边。'],
    [.59,'从针前带起','牵住工作端，从针身一侧绕向上方。'],
    [2.43,'绕到针背','线弯沿着针身外侧走，不必穿过旧圈。'],
    [4.62,'挂住一圈','接着织下一针，这一弯会形成一针。下一行正常织过它，下面会留出孔眼。']
  ])
  function rig(t){
    const angle=PI*span(t,.4,5.39)
    const d=D-R*angle
    const end=[-R*cos(angle)+d*sin(angle),R*sin(angle)+d*cos(angle),.38]
    return {end,angle,tools:[roundBar('holder',[0,0,-5.47],[0,0,1.45],.278,'#ac6932',5)]}
  }
  function controls(g,t,{end}){
    g.add(0,a,.108,1,1)
    g.add(pts.length-1,end,.12)
  }
  const shot=t=>motion([[0,2.286,-.16,0,.5,0,5.95,5.77],[3,2.74,-.257,0,-.09,.09,5.95,5.126],[5.76,2.32,-.18,0,-.576,0,5.38,4.33]],t)
  return {model,phases,rig,controls,seconds,shot,roll:.14,bend:.626,drag:.932,iterations:10,mu:.221}
}
// 这些是局部动作，成品编号仍保持 01 至 70。
const groups=['棒针','舌针','钩针','纺纱','三针联动']
const lessons=[]
function add(id,name,en,group,sample,make,notes,evidence,opts={}){
  lessons.push({id,name,en,group,sample,make,notes,evidence,opts,number:lessons.length+1})
}
const basics=['棒针分步图解','https://craftyarncouncil.com/knit_diagrams.html']
const plySource=['单纱与合捻方向','https://spinoffmagazine.com/plying-yarn-resources/']
add('cast','扭圈起针','Backwards loop cast-on',0,51,cast,
  '从捏起的一弯线开始。多个夹点把圈顶转过半圈，针尖穿入后撤去中间夹点。收紧时只牵两头。这是行边添一针的局部，省略了先在针上打的活套。',
  ['单环起针与添针','https://www.purlsoho.com/create/make-1-backwards-loop/'])
add('knit','下针','Knit stitch',0,51,hand,
  '工作纱在织片后方。深色右针先穿进旧圈，线从针尖上方绕过，再由针身带出。新线的中间没有夹点，接触位置可以沿针移动。为露出交叉，旧圈被撑开，抽针时再下移。',basics)
add('purl','上针','Purl stitch',0,52,hand,
  '工作纱放到织片前方，右针从另一面带线。对比下针，线弯穿过旧圈的方向相反。两针间距、进针角度为放大示意，未模拟手指。',basics,{purl:true})
add('yo','绕加针','Yarn over · yo',0,51,yarnOver,
  '在两针之间把工作纱绕过针身。两端沿圆柱切线方向送线，中央靠接触弯成新圈。这里观察绕线这一刻，未接着织出下一行或完整孔眼。',
  ['绕加针与孔眼','https://www.purlsoho.com/create/yarn-over-yo/'])
add('k2tog','两针并一针','Knit two together · k2tog',0,51,hand,
  '两只旧圈在同一根针上，右针一次穿过两只。两只旧圈各自下移，只有一只新圈留在右针。分色用于看穿套关系，两旧圈以外的连接截断。',
  ['两针并一针的手法','https://www.purlsoho.com/create/knit-two-together-k2tog/'],{n:2})
add('bind','套收针','Pass-over bind-off',0,51,bind,
  '先织两针，挑起较早的一圈，从另一圈和针尖上方套过去。夹点代替挑圈的左针。两圈在视野外截开，末尾留一针继续织，未演示剪线穿尾。',basics)
add('needle','舌针成圈','Latch needle cycle',1,51,needle,
  '放大一枚针的退圈、垫纱、闭口和脱圈。针舌角度和针高依次给定，旧圈由夹点代表织片支承。新纱只从两端送入，靠针钩接触弯成线圈。未求整床凸轮运动或针舌的转动惯量。',
  ['舌针成圈循环 · 图解','https://ksrct.ac.in/assets/images/textile/extras/KNITTING%20-%20NS.pdf#page=23'])
add('hook1','锁针过一圈','Chain · ch',2,61,hooking,
  '观察一圈换成一圈。钩柄上已有活圈，工作纱从它里面穿过。这里把局部截开分色。完整锁针是一根连贯的纱。',
  ['锁针分步图','https://www.craftyarncouncil.com/node/118'],{n:1})
add('hook2','短针过两圈','Single crochet · sc',2,63,hooking,
  '从钩上已有两圈的地方开始，观察一次收束。旧圈展开、截断、分色，工作纱只由两端送入。完整动作还有插入底链和钩出一圈，可沿成品走线查看。',
  ['美式短针','https://www.lionbrand.com/pages/learn-glossary-sc'],{n:2})
add('hook3','中长针过三圈','Half double crochet · hdc',2,64,hooking,
  '这里演示中长针最后一次引线。先绕线，再入底链带出一圈，钩上共有三圈。三个局部圈口截断分色，供核对一次穿三圈的方向。长针在同样数量下先过两圈，再过两圈。',
  ['美式中长针和长针','https://www.lionbrand.com/community/blog/learn-crochet-half-double-double/'],{n:3})
add('draft','牵伸加捻','Draft and twist',3,66,drafting,
  '将材料放大为两组各四束。两组束端沿轴滑动，虚拟束口限制径向散开。深浅线束错开交接，其中四个内端自由。可改变捻向重算。转盘行程给定，未标定真实纤维间的抱合力。',
  ['手锭纺纱','https://spinoffmagazine.com/about-drop-spindle-spinning/'],{turns:1.4})
add('ply-two','双股合捻','Two-ply yarn',3,67,plying,
  '只引导两头。上端并拢，下端随木盘旋转，同时让出合捻所需的长度。中段如何卷绕由弯曲、长度、接触和摩擦共同决定。改变捻向或转数会重算，比较转盘圈数与纱线实际绕过的圈数。',plySource,{n:2,turns:-2.5})
add('ply-three','三股合捻','Three-ply yarn',3,68,plying,
  '三根单纱的下端相差三分之一周。换成端视角，检查三股有没有保持环绕次序。驱动转数按转盘计算，线芯卷数会因夹持柔度、松紧和接触略有差异。',
  ['三股及以上','https://spinoffmagazine.com/3-ply/'],{n:3,turns:-2.5})
const basicsMachine=['舌针、集圈与浮线','https://cottonworks.com/learning-hub/knitting/knit-basics/']
add('course','三针连续成圈','Three adjacent stitches',4,51,knitBed,
  '一段完整的工作纱跨过三个针位。三枚舌针先升起，随后依次带线穿过三只旧圈。针与针之间的短铜杆代表沉降片的托纱边。旧圈各截取一段，邻接织物由夹持行程代替。切换同组三种动作可停在相同时刻比较。',
  ['针床与沉降片','https://cottonworks.com/learning-hub/knitting/knit-machinery/'])
add('miss','中针滑针','Miss · float stitch',4,57,knitBed,
  '把中针留在低位。旧圈继续挂在钩内，工作纱横跨这个针位，仅在两侧成圈。对照集圈，看看中间的红线在钩头上面还是钩内。托纱边界相同，送纱量随各针下降行程调整。',basicsMachine,{miss:true})
add('tuck','中针集圈','Tuck stitch',4,58,knitBed,
  '中针升起一部分，旧圈没有完全退出针舌。中针接到新纱，回落时仍保留旧圈和悬弧。这里只演示第一轮。打开成品的「沿线看」，可以再追下一横列如何一起穿过两层。',basicsMachine,{tuck:true})
function lesson(key){return lessons.find(q=>q.id===key||q.number===Number(key))||lessons[1]}
function make(key,settings={}){
  const it=lesson(key)
  const opt={...it.opts}
  if(opt.turns){
    const sign=Number(settings.direction)===-1?-1:Number(settings.direction)===1?1:Math.sign(opt.turns)
    opt.turns=sign*(it.id==='draft'?1.4:[1.5,2.5,3].includes(+settings.turns)?+settings.turns:2.5)
  }
  const plan=it.make(opt)
  plan.gateCount=plan.bed||['knit','purl','k2tog','needle','hook1','hook2','hook3'].includes(it.id)?plan.model.lines.length-1:0
  plan.lesson=it
  return plan
}
// 将截开的旧圈两端暂时以直线闭合，以质心作扇形三角剖分。圈口仅用于读数，不向材料施力。
function passages(p,gate,thread,strip=false){
  const cuts=[]
  function triangle(x,y,z,a,b){
    const ax=p[a]-x,ay=p[a+1]-y,az=p[a+2]-z
    const bx=p[b]-x,by=p[b+1]-y,bz=p[b+2]-z
    const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
    const aa=ax*ax+ay*ay+az*az,ab=ax*bx+ay*by+az*bz,bb=bx*bx+by*by+bz*bz
    const den=aa*bb-ab*ab
    if(den<1e-13)return
    let k=thread.start*3,last=(p[k]-x)*nx+(p[k+1]-y)*ny+(p[k+2]-z)*nz
    for(;k<3*(thread.stop-1);k+=3){
      const d=(p[k+3]-x)*nx+(p[k+4]-y)*ny+(p[k+5]-z)*nz
      const prior=last
      last=d
      if((prior<0)===(d<0))continue
      const t=prior/(prior-d),s=1-t
      const dx=p[k]*s+p[k+3]*t-x,dy=p[k+1]*s+p[k+4]*t-y,dz=p[k+2]*s+p[k+5]*t-z
      const ua=dx*ax+dy*ay+dz*az,ub=dx*bx+dy*by+dz*bz
      const u=(bb*ua-ab*ub)/den,v=(aa*ub-ab*ua)/den
      if(u>=-1e-7&&v>=-1e-7&&u+v<=1+1e-7)cuts.push({at:k/3+t,dir:Math.sign(d-prior),x:x+dx,y:y+dy,z:z+dz})
    }
  }
  if(strip){
    // 对折的圈口从圈根向圈顶逐级连接两侧材料点，避免一个扇心聚集很多窄三角形。
    for(let l=3*gate.start,h=3*(gate.stop-1);l+3<h;l+=3,h-=3){
      triangle(p[l],p[l+1],p[l+2],l+3,h)
      if(l+6<h)triangle(p[h],p[h+1],p[h+2],l+3,h-3)
    }
  }else{
    let x=0,y=0,z=0
    const n=gate.stop-gate.start
    for(let i=gate.start;i<gate.stop;i++){x+=p[3*i]/n;y+=p[3*i+1]/n;z+=p[3*i+2]/n}
    for(let i=gate.start;i<gate.stop;i++)triangle(x,y,z,i*3,(i===gate.stop-1?gate.start:i+1)*3)
  }
  return cuts.sort((a,b)=>a.at-b.at).filter((q,j,l)=>!j||q.at-l[j-1].at>.001)
}
function gates(plan,p){
  const lines=plan.model.lines
  return lines.slice(0,plan.gateCount).map(gate=>passages(p,gate,lines.at(-1)))
}
function angle(p,l,m=null){
  // 相位相对纱轴累加。测双、三股时，取两条单纱同一材料序号的相对向量。
  let phase=0,last=0
  for(let i=l.start;i<l.stop;i++){
    const j=m?3*(m.start+i-l.start):0
    const u=atan2(p[i*3+2]-(m?p[j+2]:0),p[i*3]-(m?p[j]:0))
    if(i>l.start)phase+=atan2(sin(u-last),cos(u-last))
    last=u
  }
  return phase/TAU
}
function overlap(plan,p){
  const l=plan.model.lines
  let sum=0
  for(let k=0;k<l.length;k+=2)sum+=p[3*l[k+1].start+1]-p[3*(l[k].stop-1)+1]
  return sum*2/l.length
}
function pairs(cuts){
  return cuts.filter(set=>set.length===2&&set[0].dir===-set[1].dir).length
}
function around(p,l){
  let prev=0,phi=0
  for(let i=l.start;i<l.stop;i++){
    const a=atan2(p[i*3+1],p[i*3])
    if(i>l.start)phi+=atan2(sin(a-prev),cos(a-prev))
    prev=a
  }
  return phi/TAU
}
const api={contents,knitBed,around,pairs,passages,gates,angle,overlap,groups,lessons,lesson,make,start,Tooling,needle,plying,drafting,hooking,hand,cast,bind,yarnOver}
if(node)module.exports=api
else root.FiberFormation=api
})(globalThis)
