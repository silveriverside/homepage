// 合看用一根时间轴安排多个线芯的显现顺序。坐标是装配时的归一化弧长。
// 所有采样点依然由原仿真更新。合看不替换几何，也不模拟手、发梳和织机。
(function(root){
'use strict'
const {materialArcs}=typeof module!=='undefined'&&module.exports?require('./routes.js'):root.FiberRoutes
const {min,max,abs}=Math
const clamp=t=>min(1,max(0,t))
function plan(s,routes){
  const {id,kind,lines,weave,ties}=s.model
  if(lines.length<2)return null
  const n=lines.length,events=[],bands=[],arcs=materialArcs(s)
  const track=lines.map(l=>[[0,0],[1,1]])
  const speak=(t,label,focus=-1,moving)=>events.push({t,label,focus,moving})
  const y=i=>s.rest[i*3+1],x=i=>s.rest[i*3]
  function u(m,i){
    const l=lines[m],k=Math.floor(i),f=i-k
    return (arcs[k]+f*s.len[k])/arcs[l.stop-1]
  }
  // 里程和合看时间均单调。有短促回绕的地方保留少量行程时间。
  function key(m,list){
    const a=track[m]=[]
    for(const p of list){
      const prev=a.at(-1)
      if(prev&&(p[0]<=prev[0]||p[1]<=prev[1]))continue
      a.push(p)
    }
  }
  function interp(path,v,d){
    let i=0,j=path.length-1
    const lo=path[0],hi=path[j],r=1-d
    if(v<=lo[d])return lo[r]
    if(v>=hi[d])return hi[r]
    while(j-i>1){
      const k=(i+j)>>1
      if(path[k][d]>v)j=k;else i=k
    }
    const a=path[i],b=path[j]
    return a[r]+(b[r]-a[r])*(v-a[d])/(b[d]-a[d])
  }
  const progress=(m,t)=>interp(track[m],t,0)
  const time=(m,v)=>interp(track[m],v,1)
  function vertical(m,share=.44){
    const l=lines[m],lo=l.start,hi=l.stop-1
    const out=[[0,0]]
    let along=0
    for(let k=lo+1;k<hi;k++){
      const arc=u(m,k)
      along=max(along,clamp((y(lo)-y(k))/(y(lo)-y(hi))))
      out.push([along*share+arc*(1-share),arc])
    }
    out.push([1,1])
    key(m,out)
  }
  // 先按离顶部的距离和静长估计节奏，再把同一交点的两股锁到同一个时刻。
  // 在相邻投影交点很近时，给每一处留出可停格观察的时间。
  function align(list){
    list.sort((a,b)=>a.t-b.t)
    if(!list.length)return
    const start=list[0].t,end=list.at(-1).t
    const knots=lines.map(()=>[[0,0]])
    list.forEach((e,j)=>{
      const uniform=start+(end-start)*j/max(1,list.length-1)
      e.t=.46*e.t+.54*uniform
      for(const [m,v] of e.members)knots[m].push([e.t,v])
    })
    for(const [m,points] of knots.entries())if(points.length>1)key(m,[...points,[1,1]])
  }
  function braid(){
    const list=[]
    for(let m=0;m<n;m++)for(const e of routes[m]){
      if(e.kind!=='cross'||!e.label.startsWith('上跨')||m===e.other)continue
      const t=(time(m,e.t)+time(e.other,e.otherT))*.5
      list.push({t,members:[[m,e.t],[e.other,e.otherT]]})
    }
    align(list)
    return list
  }
  function level(m,edge,around){
    // 由目标高度线性插值。若同一高度有三个分支，取离行末预计里程最近者。
    const l=lines[m]
    let best=0,loss=Infinity
    for(let i=l.start;i<l.stop-1;i++){
      const a=y(i)-edge,b=y(i+1)-edge
      if(a*b>0||a===b)continue
      const f=clamp(a/(a-b)),pos=u(m,i+f),score=abs(pos-around)
      if(score<loss){loss=score;best=pos}
    }
    return best
  }
  let duration=10
  if(kind==='warp'){
    // 对齐每一横列实际的圈头。经平换针时，显现过的斜线保留在布背。
    const {rows}=s.model.knit
    for(const [m,l] of lines.entries()){
      const points=l.cues.map(c=>[(c.j+.735)/rows,u(m,l.start+c.i)])
      key(m,[[0,0],...points,[1,1]])
    }
    for(let j=0;j<rows;j++)speak((j+.735)/rows,'第 '+(j+1)+' 横列 · '+(id==='tricot'?(j%2?'右针':'左针'):'原针'))
    duration=rows*1.82
  }else if(kind==='crochet'){
    const split=.24
    key(0,[[0,0],[split,1]])
    key(1,[[split,0],[1,1]])
    speak(split,'备好起针链',0,'起针链')
    for(const e of lines[1].cues)speak(time(1,u(1,lines[1].start+e.i)),e.label,1)
    duration=6+lines[1].cues.length*.76
  }else if(kind==='spin'){
    // 纤维尖端错开。短束只在各自区间内展开，连续股线按轴向进度和弧长共同参数化。
    for(const [m,l] of lines.entries()){
      vertical(m,.87)
      const [a,b]=l.span||[0,1]
      track[m].forEach(q=>q[0]=a+(b-a)*q[0])
    }
    for(const l of lines)for(const e of l.cues){
      if(e.label!=='纤维束中段'&&e.label!=='芯纱沿中轴直行')speak(e.f,e.label)
    }
    duration=id==='wrapped-yarn'?16:11
  }else if(weave){
    const {nx,ny}=weave
    // 先显现整架经线，往返纬线在每次过完最外侧经线后标记换向。
    const start=.128, crossings=routes[nx].filter(r=>r.other>=0&&r.other<nx)
    for(let m=0;m<nx;m++)key(m,[[0,0],[start,1]])
    key(nx,[[start,0],[1,1]])
    speak(start,'排好 '+nx+' 根经线',-1,'正在排经线')
    for(let j=0;j<ny;j++){
      const q=crossings[(j+1)*nx-1],next=crossings[(j+1)*nx]
      const t=next?time(nx,(q.t+next.t)*.5):1
      const name='第 '+(j+1)+' 纬',side=j%2?'左':'右'
      speak(t,name+'到'+side+'边',nx,name+'向'+side+'走')
    }
    duration=2+1.3*ny
  }else if(kind==='knot'){
    // 接绳结按绳股逐一展开，同一股自交也可停下来查看。
    const border=id==='sheet'||id==='double-sheet'?.28:.47
    for(let m=0;m<2;m++){
      const list=routes[m].filter(e=>e.kind!=='mid'&&(m||e.other!==1)&&!(e.other===m&&e.otherT>e.t))
      const begin=m?border:0,end=m?1:border
      const points=[[begin,0]]
      for(const [j,e] of list.entries()){
        const t=begin+(end-begin)*(.58*e.t+.42*(j+1)/(list.length+1))
        points.push([t,e.t])
        speak(t,e.label,m)
      }
      key(m,[...points,[end,1]])
      speak(end,m?'两股交织完成':'第一股已展开',m,m?'展开第二股末段':'展开第一股末段')
    }
    duration=max(13,events.length*.68)
  }else if(id==='waterfall'){
    // 每片垂发先后经过两条横向绞线，按两个实际交叉同步，第二处标记夹入。
    const main=[[[0,0]],[[0,0]]]
    for(let m=2;m<n;m++){
      const cross=routes[m].filter(e=>e.other===0||e.other===1)
      const f=(m-1.5)/(n-2)
      const points=[[max(0,f-.057),0]]
      for(const [k,e] of cross.entries()){
        const t=f+(k-.5)*.015
        main[e.other].push([t,e.otherT])
        points.push([t,e.t])
      }
      key(m,[...points,[min(1,f+.101),1]])
      speak(points.at(-1)[0],'夹入第 '+(m-1)+' 片垂发',m)
    }
    for(const [m,points] of main.entries())key(m,[...points,[1,1]])
    duration=11
  }else if(id==='hitch-row'){
    key(0,[[0,0],[.115,1]])
    speak(.115,'放好斜轴',0)
    for(let m=1;m<n;m++){
      const end=.115+.885*m/(n-1)
      key(m,[[end-.885/(n-1),0],[end,1]])
      speak(end,'第 '+m+' 股绕好两圈',m)
    }
    duration=14
  }else if(id==='cobra'||id==='spiral'){
    key(1,[[0,0],[.1,1]]);key(2,[[0,0],[.1,1]])
    key(0,[[.1,0],[1,1]]);key(3,[[.1,0],[1,1]])
    speak(.1,'放好两根芯绳')
    // 每个半结在工作绳上占一整次往返宽度。按每层结束的高度在两条线上同步。
    const span=id==='cobra'?3.85:3.88
    const stages=[0,3].map(()=>[[.1,0]])
    for(let j=1;j<=12;j++){
      const t=.1+.9*(j-.46)/12
      const edge=(6-j)*span*.195
      for(const [k,m] of [0,3].entries())stages[k].push([t,level(m,edge,j/12)])
      const msg=id==='spiral'?'同向半结 '+j:(j%2?'第 '+((j+1)/2)+' 组起结':'第 '+(j/2)+' 个平结')
      speak(t,msg,id==='spiral'&&j%2===0?3:0)
    }
    for(const [k,m] of [0,3].entries())key(m,[...stages[k],[1,1]])
    duration=14
  }else if(id==='net'){
    // 五行交替平结。芯绳的弧长比工作绳短很多，按行间的实际通道对齐。
    const rows=[.195,.38,.565,.75,.93]
    for(let m=0;m<n;m++){
      const out=[[0,0]]
      for(let j=0;j<5;j++){
        const edge=(1.5-j)*13.85*.124
        out.push([rows[j],level(m,edge,rows[j])])
      }
      key(m,[...out,[1,1]])
    }
    rows.forEach((t,k)=>speak(t,'第 '+(k+1)+' 行 · '+(k%2?'三':'四')+'个平结'))
    duration=12
  }else{
    for(let m=0;m<n;m++)if(!lines[m].fan)vertical(m)
    if(['french','dutch','lace'].includes(id)){
      braid()
      for(const [m,l] of lines.entries())if(l.fan){
        const {target,at}=l.fan
        const arrival=time(target,u(target,lines[target].start+at))
        const begin=max(.012,arrival-.073)
        key(m,[[begin,0],[arrival,1]])
        const name=l.name.split(' → ')[0].replaceAll(' ','')
        speak(arrival,name+' 并入第'+(target+1)+'束',m)
      }
      duration=12
    }else if(id==='four-round'||id==='kumihimo'){
      // 正、反两列的角速度相反，首次相遇在半个角间距处。
      const cycles=(id==='kumihimo'?2.06:2.28)*n
      for(let i=0;i+.5<cycles;i++)speak((i+.5)/cycles,'第 '+(i+1)+' 层交织')
      duration=id==='kumihimo'?14:10
    }else if(id==='box'){
      for(let i=0;i<10;i++)speak((i+1)/10,'方柱第 '+(i+1)+' 层')
    }else if(id==='fishtail'){
      // 标出发缕横过中心的换边，省去背后各缕逐渐向外移动的过程。
      const list=[]
      for(let m=0;m<n;m++)vertical(m,.81)
      for(const [m,l] of lines.entries())for(let i=l.start;i<l.stop-1;i++){
        if(x(i)*x(i+1)>=0||abs(y(i))>4.7)continue
        const f=x(i)/(x(i)-x(i+1))
        const v=u(m,i+f)
        list.push({t:time(m,v),members:[[m,v]],m,label:'第 '+(m+1)+' 缕向'+(x(i)>0?'左':'右')+'换边'})
      }
      align(list)
      for(const e of list)speak(e.t,e.label,e.m)
      duration=15
    }else if(id!=='bubble'){
      const unit=s.hair?'束':'股'
      for(const {t,members:[[m],[other]]} of braid()){
        speak(t,'第'+(m+1)+unit+'压过第'+(other+1)+unit,m)
      }
      duration=min(16,6+.37*events.length)
    }
    for(let k=0;k<ties.length;k++){
      const t=max(...ties[k].members.map(([m,index])=>time(m,u(m,lines[m].start+index))))
      bands.push(t)
      speak(t,id==='bubble'?'第 '+(k+1)+' 道发圈':'发圈收束')
    }
  }
  events.sort((a,b)=>a.t-b.t)
  const cues=events.filter((e,j,a)=>!j||e.t>a[j-1].t+.00002)
  return {track,bands,cues,duration,progress,time,
    // 只有一股在伸展时跟随它，其余时段以多处同步高光表示。
    focus(t){
      let count=0,last=-1
      for(const [m,a] of track.entries())if(t>=a[0][0]&&t<=a.at(-1)[0]){count++;last=m}
      if(count===1)return last
      let e=cues.find(c=>abs(c.t-t)<.00001)
      if(e)return e.focus
      if(id==='waterfall')return last>=2?last:-1
      if(lines[last]?.fan)return last
      return -1
    }
  }
}
const api={plan}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberAssembly=api
})(globalThis)
