/* 接织实验。针床相邻三针，先以原行程走完第一横列。
   蓝纱从初始时刻就在场外的待喂位置。整理织片时，夹持目标从上一横列的求解结果逐步移动。 */
(function(root) {
'use strict'
const node=typeof module!=='undefined'&&module.exports
const F=node?require('./formation.js'):root.FiberFormation
const T=node?require('./tie-physics.js'):root.TiePhysics
const {sin,cos,PI,max,min,hypot,round,abs}=Math
const {motion,times,span,at,mix,STEP}=T
// 由左至右的去程、片边的回弯和由右至左的返程合成一条材料链。
// parts 只用于夹持定位、截面读数与分色，模拟器只接收 model 内的整根线。
function sameYarn(model){
 const [left,middle,right,a,b]=model.lines
 const A=a.points.at(-1),B=b.points.at(-1)
 const dy=B[1]-A[1],dz=B[2]-A[2],radius=hypot(dy,dz)*.5
 const length=4.36,ext=(length-radius*PI)*.5,segments=round(length/.146)
 const bend=[]
 for(let i=1;i<segments;i++){
   const s=length*i/segments,angle=min(PI,max(0,(s-ext)/radius))
   const u=(1-cos(angle))*.5
   const x=min(ext,min(s,length-s))+radius*sin(angle)
   bend.push([A[0]+x,A[1]+dy*u,A[2]+dz*u])
 }
 const points=a.points.concat(bend,b.points.slice().reverse())
 const line={...a,points,radii:points.map(()=>a.r),name:'往返工作纱'}
 // 转弯与左右两段共用端点，两段材料坐标前后接续。
 a.start=left.points.length+middle.points.length+right.points.length
 a.stop=a.start+a.points.length
 b.start=a.stop+bend.length;b.stop=b.start+b.points.length
 const bridge={start:a.stop-1,stop:b.start+1,name:'折返',r:a.r,color:'#d29831'}
 return {edge:true,parts:[left,middle,right,a,b,bridge],model:{...model,lines:[left,middle,right,line]}}
}
function reverseBed(tools){
 // 不改变同一枚针的数组下标。返程把三枚针各自的行程左右对调。
 return tools.map(part=>{
   if(part.id==='rail')return part
   const set=tools.filter(o=>o.id===part.id)
   const opposite=set[set.length-1-set.indexOf(part)]
   return {...part,points:opposite.points.map(([x,y,z])=>[-x,y,z])}
 })
}
function make(id,{edge=false}={}){
 const original=F.make(id),other=F.make('course')
 if(!original.bed)throw Error('请选择三针动作')
 const missed=id==='miss',tuck=id==='tuck',held=missed||tuck
 const {model}=original,lines=model.lines,w=lines[3]
 const extra=other.model.lines[3]
 const parking=edge?[1.52,-1.40]:[1.54,-2.44]
 extra.name='第二行';extra.color='#2e5bad';extra.points=extra.points.map(([x,y,z])=>[x,...parking])
 w.name='第一行'
 lines[2].color='#b87834';lines.push(extra)
 const folded=edge?sameYarn(model):null
 const start=round(original.seconds/STEP)*STEP
 const delay=1.88,turn=2.18,pause=.64
 const t1=start+delay,t2=t1+turn,second=t2+pause
 const time=second+other.seconds,secondStep=round(second/STEP)
 const P=3.024
 const left=original.rig(start),L=left.X,base=other.rig(other.seconds),width=other.rig(0).X
 const D=missed?-2:tuck?-1.8:0
 // 沉降弧由织片侧的夹持代表。转片后，悬弧和旧圈有各自的交接高度。
 const travel=.91,offset=-.15
 function rig(t){
   const prep=span(t,start+.08,t1-.21),rotate=span(t,t1,t2)
   const reset=span(t,t2-.22,second+.3)
   const state=t<=start?original.rig(t):other.rig(max(0,t-second))
   let tools=edge&&t>=second?reverseBed(state.tools):state.tools
   // 中针回到两侧针的高度。托纱边先退出，转片后再回来。
   if(t>=start&&t<second){
     let j=-1
     tools=left.tools.map((q,i)=>{
       if(q.id==='hook')j++
       const k=q.id==='rail'
       const dy=k?0:(j===1?D*prep:0)+2*rotate
       const dz=k?-3.05*(span(t,t1-.97,t1-.12)-span(t,t2-.11,second)):0
       return {...q,points:q.points.map(([x,y,z])=>[x,y+dy,z+dz])}
     })
   }
   return {state,prep,rotate,reset,tools}
 }
 let fabric,ends,grip
 function handover(p){
   // 取下拉后的实际材料位置。只取三处针位的少数点作整理时的夹持目标。
   fabric=Array.from({length:w.stop-w.start},(_,k)=>at(p,w.start+k))
   const mark=X=>fabric.reduce((a,p,k)=>abs(p[0]-X)<abs(fabric[a][0]-X)?k:a,0)
   ends=[0,mark(-P/2),mark(P/2),fabric.length-1]
   grip=new Set()
   for(let j=0;j<3;j++){
     const i=ends[j],k=ends[j+1]
     for(const s of [0,.18,.32,.49,.68,.82,1]){
       if(j===1&&missed&&s!==0&&s!==1)continue
       grip.add(round(mix(i,k,s)))
     }
   }
 }
 function controls(g,t,{state,prep,rotate,reset}){
   function feed(X,Y,Z){
     if(edge){
       // 去程随右侧夹点向针床送入，转片后把余量分到两侧。返程右端位于回弯，左端为受控线尾。
       X-=.21*(span(t,second+4.68,second+6.53)-span(t,second+6.91,second+8.42))
       const take=t<=start?width-state.X:t<=t1?width-mix(L,base.X,prep):t<=second?width-base.X:max(0,X-base.X)
       const offset=mix(.84,.095,span(t,second+.2,second+3.55))*take
       g.add(extra.start,[X-offset,Y,Z],.27)
       g.add(extra.stop-1,[-X-offset,Y,Z],.27)
     }else{
       g.add(extra.start,[-X,Y,Z],.27);g.add(extra.stop-1,[X,Y,Z],.27)
     }
   }
   if(t<=start){
     original.controls(g,t,state)
     feed(-extra.points[0][0],...parking)
     return
   }
   const r=state.retreat
   const rr=travel*r,up=2*rotate
   const alpha=rotate*PI*.5,A=cos(alpha),B=sin(alpha)
   const cy=-1.80
   const uz=offset*rotate-rr
   const uy=up-.19*rotate
   const flip=([x,y,z])=>[x,cy+uy+(y-cy)*A-z*B,(y-cy)*B+z*A+uz]
   for(let j=0;j<3;j++){
     const l=lines[j],m=(l.points.length-1)/2
     for(const k of [0,round(.42*m),round(.61*m),round(.79*m),m,round(1.21*m),round(1.39*m),round(1.58*m),m*2]){
       const [x,y,z]=l.points[k]
       const hold=j===1&&held
       const target=hold?[x,y+(tuck?-.48:0)+D*prep+up,z-(tuck?.07:0)-r]:flip([x,y,z-.995])
       // 集圈转片时两层同挂。逐渐放软旧圈顶端的夹持，避免在针舌上积聚拉力。
       const crown=.8+(hold&&tuck?1.85*rotate:0)
       g.add(l.start+k,target,k===m?crown:.36,1,1)
     }
   }
   if(t<=t1){
     const x=L+(base.X-L)*prep
     g.add(w.start,[-x,left.Y,left.Z],.27);g.add(w.stop-1,[x,left.Y,left.Z],.27)
   }else{
     if(!fabric)handover(g.sim.p)
     for(const k of grip){
       const a=fabric[k],p=flip(a)
       g.add(w.start+k,p,2.4,span(t,t1,t1+.09),1)
     }
   }
   // 给第二行预留更多弧长，余量在针钩回落时从两端送进。
   const extraDraw=.34*span(t,second+4.55,second+7.47)
   feed(state.X-extraDraw,mix(parking[0],state.Y,reset),mix(parking[1],state.Z,reset))
 }
 function chart(p,strip=true){
   const before=lines.slice(0,3).map(l=>F.passages(p,l,w))
   const after=[],keep=F.passages(p,lines[1],extra,strip)
   if(ends)for(let i=0;i<3;i++){
     const l={start:w.start+ends[i],stop:w.start+ends[i+1]+1}
     after.push(F.passages(p,l,extra,strip))
   }
   return {before,after,keep,ends}
 }
 function cuts(p,step,strip=true){
   const {before,after,keep}=chart(p,strip)
   if(step<secondStep)return before
   if(missed)return [after[0],keep,after[2]]
   return tuck?[after[0],after[1],keep,after[2]]:after
 }
 const firstPhases=original.phases.map(q=>({...q}))
 const phases=firstPhases.concat(times([
   [start,'放平三针',missed?'中针只带旧圈下降。红纱从中针上方跨过。':tuck?'中针带着旧圈和红色悬弧一起下降，仍然挂住两层。':'三针在低位停住。托纱边退出，准备整理刚织好的一行。'],
   [t1,'整理织片','夹住刚织过的纱，转片并移回起织高度。蓝纱在旁边等候。'],
   [second,'再次升针',tuck?'三针重新升起。中针这次要把两层都退到针舌下方。':'中针和两侧一样升起。看红纱跟着哪几枚针退圈。'],
   [second+2.47,'喂入蓝纱','第二行用蓝纱。只有两端送纱，等待各枚针回落。'],
   [second+3.72,'闭合针舌','蓝线进入钩内。针舌把它和上一行挂住的线隔开。'],
   [second+5.52,'再穿一行',tuck?'中针把蓝纱带过红色悬弧和保留的旧圈。看两对金环。':missed?'蓝纱从保留的旧圈穿出。第一行的浮线仍留在圈外。':'蓝纱依次穿过第一行的三个红圈。两行首尾都能单独追踪。'],
   [second+7.36,'看接合处',tuck?'蓝纱穿过四个圈口，形成三个新圈。隐藏针具，看中间一针的两层。':'第二行也织出了三个新圈。隐藏针具，检查新纱穿过了哪几层。']
 ]))
 if(edge){
   const note=(i,label,detail)=>Object.assign(phases[i],{label,detail})
   note(0,'一根工作纱','红、金、蓝是同一根线的三段。从左边的红线尾沿右侧金色回弯，找回左边的蓝线尾。')
   note(2,'垫入红段','红段横过针床。右边的回弯跟着送线，蓝段还在后方。')
   note(7,'片边折返','几处夹持点整理首行。看金色回弯拉开，蓝段移到垫纱位置。')
   note(9,'喂入蓝段','第二行从右往左。蓝段在片边和红段相连，蓝段中间没有夹点。')
   note(10,'从右闭口','右针先合拢，随后是中针、左针。留意同一根线怎样回到上一行。')
   if(!held)note(11,'向左接织','蓝段先穿最右的红圈，再过中圈和左圈。沿着金色回弯看，两行之间没有断头。')
   if(!tuck)note(12,'看接合处','第二行也形成了三个新圈。隐藏针具，从红段沿金色回弯追到蓝段。')
 }
 const shot=t=>t<=start?original.shot(t):motion([
   [start,...original.shot(start)],[t1,-.35,.24,0,-.47,0,10.17,5.73],
   [t2,-.816,.49,0,.42,.27,11.8,6.5],[second+1.94,-.91,.418,0,1,.31,12.45,6.8],
   [second+4.2,-.71,.447,0,.57,.36,10.21,5.5],[second+6.44,-.48,.57,0,-.15,.43,10.1,5.45],
   [time,-.27,.295,0,-.32,.34,9.8,5.65]
 ],t)
 return {...original,gateCount:3,model,...folded,rig,controls,phases,shot,seconds:time,second,secondStep,t1,t2,start,chart,cuts}

}
const api={make}
if(node)module.exports=api
else root.FiberCourses=api
})(globalThis)