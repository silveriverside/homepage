/* 从上端向下读，正面朝 +z。φ 随放出长度增大时，正面可见的螺线向右上倾斜（Z 捻）。
   布置的是各股线芯与纤维束。单股表面的微纤维由材质绘制。 */
(function(root){
'use strict'
const {PI,cos,sin,hypot,min,max}=Math
const TAU=2*PI
const ids=['draft','ply-two','ply-three','cabled-yarn','wrapped-yarn']
const step=(a,b,t)=>{const z=min(1,max(0,(t-a)/(b-a)));return z*z*(3-2*z)}
const seq=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n))
const colors=['#a63c27','#eabf78','#276872','#568068','#ac5a34','#e5be84','#9d7041']
const rads=(t,t0,blend=.1)=>{
  // 积分一个由 0 上升到 1 的角速度，进捻点前后保持切线。
  const u=min(blend,max(0,t-t0))
  return (.5*u*u/blend+max(0,t-t0-blend))/(1-t0-blend*.5)
}
function spin(model,line){
  const {id}=model
  model.kind='spin';model.stretch='y'
  const parts=model.spin={turns:0,start:0,names:[]}
  function strand(points,r,color,name,twist=-1.12,props={}){
    const m=line(points,r,color,{name,style:'cotton',twist,spacing:r*.93,...props})
    parts.names.push(name)
    return model.lines[m]
  }
  if(id==='draft'){
    // 七个通道在不同位置换接。短束的内端自由，不把相邻束的末端缝在一起。
    parts.turns=2.35;parts.start=.39;parts.pinch=.28
    const palette=['#bd9763','#deab79','#f0cf9c','#c69260','#dbab76','#edd4a7','#cfa26e']
    const graph=(k,t)=>{
      const a=(k-1)/6*TAU+.2,r=k?.409:0
      const spread=1-step(.02,.447,t)
      const phi=a+parts.turns*TAU*rads(t,.34)
      return [(r+spread*(k?1.58:0))*cos(phi)+spread*(.117*cos(19*t+k)-.04*t),
        9.8*(.5-t),(r+spread*(k?.69:0))*sin(phi)+spread*.079*sin(15*t+k)]
    }
    for(let k=0;k<7;k++){
      const end=.387+((k*5)%7)*.0608
      for(let j=0;j<2;j++){
        const a=j?end+.001:.014*(k*3%5), b=j?1-.005*(k*2%4):end-.001
        const name='第 '+(k+1)+' 路 · '+(j?'下段':'上段')
        const l=strand(seq(164,t=>graph(k,a+(b-a)*t)),.177,palette[k],name,-.32,{
          style:'roving',spacing:.132,start:!j,end:!!j,width:(t,p)=>{
            const fade=1-step(0,.4,.5-p[1]/9.8)
            return (.38+.62*step(0,.077,min(t,1-t)))*(1+fade*.119)
          }})
        l.span=[a,b];l.lane=k
      }
    }
  }else if(id==='wrapped-yarn'){
    parts.turns=17;parts.start=.265
    const y=t=>4.65-9.3*t
    strand(seq(82,t=>[0,y(t),0]),.52,'#226468','芯纱',-1.14,{spacing:.21})
    const p=seq(628,t=>{
      const a=TAU*parts.turns*rads(t,parts.start-.036,.072)+.21
      const r=.713+1.77*(1-step(.018,.269,t))
      return [r*cos(a),y(t),r*sin(a)]
    })
    strand(p,.164,'#e3a041','包缠纱',.65,{spacing:.124})
  }else if(id==='cabled-yarn'){
    parts.turns=1.79;parts.start=.363;parts.inner=-5.44
    // 先分两对反捻，再在倾斜的截面中布置每对的两支单纱。
    for(let pair=0;pair<2;pair++)for(let k=0;k<2;k++){
      const orbit=t=>{
        const phi=PI*pair+TAU*parts.turns*rads(t,parts.start-.063,.126)
        const R=.39+1.465*(1-step(.04,.395,t))
        return [R*cos(phi),5-10*t,R*sin(phi),phi]
      }
      const track=seq(426,t=>{
        const [x,y,z,phi]=orbit(t)
        const a=orbit(t-.0001),b=orbit(t+.0001),dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
        const m=1/hypot(dx,dy,dz)
        const comp=(dx*cos(phi)+dz*sin(phi))*m*m
        let u=[cos(phi)-dx*comp,-dy*comp,sin(phi)-dz*comp]
        const h=hypot(...u)
        u=u.map(a=>a/h)
        const v=[dy*u[2]-dz*u[1],dz*u[0]-dx*u[2],dx*u[1]-dy*u[0]].map(a=>a*m)
        const theta=PI*k+TAU*parts.inner*rads(t,.123)-phi+PI*pair*1.5
        const radius=.226+.482*(1-step(0,.15,t))
        return [x,y,z].map((a,j)=>a+radius*(cos(theta)*u[j]+sin(theta)*v[j]))
      })
      const m=pair*2+k
      strand(track,.218,colors[m],'第 '+(pair+1)+' 对 · 单纱 '+(k+1),-1.06,{spacing:.132})
    }
  }else{
    const n=id==='ply-two'?2:3
    const turns=parts.turns=n===2?-3.55:-3.17
    parts.start=.29
    for(let k=0;k<n;k++){
      const track=seq(257,t=>{
        const a=TAU*(k/n+turns*rads(t,.235,.11))+(n===2?0:.49)
        const R=n===2?.376:.411
        const gap=1-step(.0,.309,t)
        return [(R+1.55*gap)*cos(a),9.68*(.5-t),(R+.535*gap)*sin(a)]
      })
      strand(track,n===2?.352:.31,colors[k],'单纱 '+(k+1),-1.12,{spacing:.151})
    }
  }
  // 以各线芯的初始纵向位置安排示范中的多股同步。相邻里程严格递增。
  for(const [m,l] of model.lines.entries()){
    const pts=l.points
    const [a,b]=l.span||[0,1]
    const cues=[{f:parts.start,label:id==='draft'?'捻回传入纤维束':id==='wrapped-yarn'?'从芯纱外开始包缠':id==='cabled-yarn'?'两对股线开始复捻':'合拢单纱'}]
    if(id==='draft')cues.unshift({f:.15,label:'分散的纤维束'},{f:.28,label:'牵伸区'})
    if(id==='cabled-yarn')cues.unshift({f:.16,label:'先捻成两对'})
    for(let k=1;k<=Math.floor(Math.abs(parts.turns));k++){
      cues.push({f:parts.start+k/Math.abs(parts.turns)*(1-parts.start),label:'第 '+k+' 转 · '+(parts.turns>0?'Z':'S')+' 捻'})
    }
    if(id==='wrapped-yarn'&&!m)cues.splice(1,cues.length-1,{f:.6,label:'芯纱沿中轴直行'})
    const y0=pts[0][1],y1=pts.at(-1)[1]
    l.cues=[]
    for(const e of cues){
      if(e.f<=a||e.f>b+1e-7)continue
      const target=y0+(y1-y0)*(e.f-a)/(b-a)
      let i=0
      while(i+1<pts.length&&pts[i][1]>target)i++
      if(!l.cues.length||i>l.cues.at(-1).i)l.cues.push({i,label:e.label,f:e.f})
    }
    if(!l.cues.length)l.cues.push({i:Math.round(pts.length/2),label:'纤维束中段',f:(a+b)/2})
  }
}
const api={ids,spin}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberSpin=api
})(globalThis)
