/* 新圈的两脚、旧圈的圈头在同一高度配对。y 向上，z 向着正面。
   横列 r 的脚接在界面 r，圈头通常在 r+1。决定界面穿套方向的是新圈。 */
(function(root){
'use strict'
const {abs,min,max,hypot,cos,sin,PI}=Math
const ids=['stockinette','garter','rib','seed','tiles-knit','cable','slip-knit','tuck','pillar','tricot']
const colors=['#a64431','#b87527','#19736e','#356688','#8e4855','#276586','#3b7461','#b65332','#326079','#236b66']
const mix=(a,b,t)=>a+(b-a)*t
const blend=(a,b,t)=>a.map((x,j)=>mix(x,b[j],t))
function closest(pts,q,first=0){
  let at=first,best=Infinity
  for(let i=first;i<pts.length;i++){
    const p=pts[i],d=hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2])
    if(d<best){best=d;at=i}
    else if(i-at>50&&best<.09)break
  }
  return at
}
// 一行从左边数。反面往回织时，图表仍然表示从正面看见的针目。
function instruction(id,c,r){
  if(id==='garter')return r%2?'P':'K'
  if(id==='rib')return c%2?'P':'K'
  if(id==='seed')return (c+r)%2?'P':'K'
  if(id==='tiles-knit')return ((c>>1)+Math.floor(r/3))%2?'P':'K'
  if(id==='cable')return c>=2&&c<=5?'K':'P'
  if((id==='slip-knit'||id==='tuck')&&r%2&&r>0&&r<6&&c>0&&c<7&&(c+((r-1)>>1))%2===1)return id==='tuck'?'T':'M'
  return 'K'
}
const symbols={K:'下针',P:'上针',T:'集圈',M:'浮线',L:'前交叉',R:'后交叉'}
// 在旧圈头两边各留出一道空间。新圈的两脚先在圈根后面，钻到正面时再向上分开。
function loopParts(foot,head,W,depth=1){
  function piece(obj,side,top){
    const {x,y,z,s}=obj
    const pts=top?
      [[.276,-.209,.156],[.340,-.113,.082],[.373,.005,.006],[.357,.152,-.1],[.252,.284,-.210],[.119,.342,-.253],[0,.356,-.26]]:
      [[.5,-.356,-.26],[.37,-.338,-.24],[.242,-.279,-.197],[.155,-.17,-.118],[.125,-.02,.012],[.137,.116,.133],[.17,.204,.201]]
    return pts.map(([u,v,w])=>[x+side*u*W*(obj.tuck?.907:1),y+v*W,z+s*w*W*(obj.deep||depth)])
  }
  return (dir,t)=>{
    const low=piece(foot,t,false),high=piece(head,t,true)
    const stem=[...low]
    const p=low.at(-1),q=high[0],dist=q[1]-p[1]
    if(dist>W*.29){
      for(const u of [ .22,.5,.78 ]){
        const k=3*u*u-2*u*u*u
        const m=blend(p,q,u)
        if(foot.z!==head.z||foot.x!==head.x){
          m[0]=mix(foot.x,head.x,k)+t*W*mix(.17,.276,u)
          m[2]=mix(foot.z,head.z,k)+W*mix(.201*foot.s,.156*head.s,u)
        }
        m[2]+=sin(PI*u)*(head.lift||.077*W*(head.s+foot.s)/2)
        stem.push(m)
      }
    }
    stem.push(...high)
    return dir===1?stem:stem.reverse()
  }
}
function storeLine(model,line,path,r,color,events,props={}){
  const index=line(path,r,color,{style:'wool',spacing:r*1.225,name:'往返织线',...props})
  const l=model.lines[index],pts=l.points
  let first=0
  l.cues=events.map(e=>{
    const i=closest(pts,e.point,first);first=i+1
    const {point,...rest}=e
    return {...rest,i}
  })
  return l
}
function marks(st,l,left,right){
  const near=(arr,goal)=>arr.reduce((best,q)=>abs(q[1]-goal)<abs(best[1]-goal)?q:best)
  const aq=near(left,st.foot.y),bq=near(right,st.foot.y)
  const i=closest(l.points,left.at(-1))
  // 圈腿和圈头的材料标记不随受力状态移动到相邻股。
  st.legs=[closest(l.points,aq),closest(l.points,bq,i)]
  st.i=i
}
function knit(model,line,swatch=null){
  const {id}=model,warp=id==='pillar'||id==='tricot'
  if(warp)return warpKnit(model,line)
  const cable=id==='cable',special=id==='tuck'||id==='slip-knit'
  const W=1.085,cols=swatch?.cols||8,rows=swatch?.rows||(id==='tiles-knit'?9:7)
  const H=W*(cable?.841:special?.883:id==='garter'?.788:.832)
  const r=W*(id==='tuck'?.115:cable?.117:.133)
  const y0=(rows*H+(cable?.63:0))/2
  const x=c=>(c-(cols-1)/2)*W,y=j=>j*H+(cable&&j>=4?.63:0)-y0
  // 花样表按正面画。奇数行从右端起，偶数行反向。顶边未形成下一行，沿用最后一行的圈向。
  const tag=(c,j)=>swatch?swatch.cells[max(0,min(rows-1,j))*cols+max(0,min(cols-1,c))]:instruction(id,c,j)
  const sign=(c,j)=>tag(c,j)==='P'?-1:1
  const z=(c,j)=>{
    if(swatch){
      const s=sign(c,j)
      const side=(2-s*(sign(c-1,j)+sign(c+1,j)))/4
      const across=(2-s*(sign(c,j-1)+sign(c,j+1)))/4
      return s*(.205*side*(1-across)-.143*across*(1-side)+.028-.066*side*across)
    }
    if(id==='rib')return sign(c,j)*.32
    if(id==='garter')return sign(c,j)*-.165
    if(id==='tiles-knit')return sign(c,j)*.078
    if(id==='seed')return sign(c,j)*-.038
    if(cable)return c>=2&&c<=5?.12:-.17
    return 0
  }
  const yarn=[],events=[],anchors=[],chart=[],stitches=[]
  model.kind='knit';model.stretch='x'
  model.knit={cols,rows,W,H,chart,stitches,warp:false}
  function point(c,j,dz=0){return {x:x(c),y:y(j),z:z(c,j)+dz,s:sign(c,j)}}
  for(let j=0;j<rows;j++){
    const dir=(j%2?-1:1)*(swatch?-1:1)
    chart.push([])
    for(let i=0;i<cols;i++){
      const c=dir>0?i:cols-1-i
      let type=tag(c,j)
      if(cable&&j===3&&c>=2&&c<=5)type=c<4?'L':'R'
      chart[j][c]=type
      const slip=type==='M',tuck=type==='T',cross=type==='L'||type==='R'
      const skip=['T','M'].includes(tag(c,j+1))
      const join=tag(c,j-1)==='T'
      const hc=c+(cross?(c<4?2:-2):0),hr=j+1+(skip?1:0)
      const a=point(c,j),b=point(hc,hr)
      if(join)a.deep=1.65
      if(skip&&tag(c,j+1)==='T')b.z+=.155
      if(tuck){a.z-=.315;b.z-=.158;b.y-=.042;b.tuck=true}
      if(cross)b.lift=c<4?.63:-.82
      const parts=loopParts(a,b,W)
      const left=parts(1,-dir),right=parts(-1,dir)
      const entry=left[0],exit=right.at(-1)
      if(i===0){
        if(!j)yarn.push([entry[0]-dir*.72,entry[1]-.14,entry[2]-.09])
        else{
          const prev=yarn.at(-1),middle=blend(prev,entry,.5)
          yarn.push([prev[0]-dir*.226,prev[1]+.14,prev[2]], [middle[0]-dir*.288,middle[1],middle[2]],[entry[0]-dir*.196,entry[1]-.112,entry[2]])
          anchors.push(yarn.at(-2))
        }
        yarn.push(entry)
      }else{
        const p=yarn.at(-1)
        if(abs(p[2]-entry[2])>.13){
          p[2]=mix(p[2],entry[2],.5)
          const q=left[1]
          q[2]=mix(q[2],p[2],.15)
        }
      }
      let crown
      if(slip){
        crown=[x(c),y(j)-.208,-.51]
        yarn.push([x(c)-dir*.29,y(j)-.30,-.41],crown,[x(c)+dir*.29,y(j)-.30,-.41],exit)
      }else{
        crown=left.at(-1)
        yarn.push(...left.slice(1),...right.slice(1))
        stitches.push({c,j,hc,hr,type,dir,foot:a,head:b,left,right})
      }
      events.push({point:crown,c,j,type,label:'第 '+(j+1)+' 行 · 第 '+(i+1)+' 针 · '+symbols[type]})
    }
  }
  const end=yarn.at(-1),side=(rows%2?1:-1)*(swatch?-1:1)
  yarn.push([end[0]+side*.78,end[1]+.19,end[2]+.05])
  const l=storeLine(model,line,yarn,r,swatch?.color||colors[ids.indexOf(id)],events)
  l.pins.push(...anchors.map(p=>closest(l.points,p)))
  for(const u of stitches){marks(u,l,u.left,u.right);delete u.left;delete u.right}
}
// 开口垫纱。编链每次落在同一针，经平在两枚相邻针间交替。两侧保留裁开的花宽。
function warpKnit(model,line){
  const flat=model.id==='pillar',n=flat?5:7,rows=7,W=1.1,dx=flat?1.49:1.21,H=1.044
  const x=c=>(c-(n-(flat?1:0))/2)*dx,y=j=>(j-rows/2)*H
  const stitches=[]
  model.kind='warp';model.stretch='y'
  model.knit={cols:n+(flat?0:1),rows,W,H,stitches,chart:[],warp:true}
  for(let m=0;m<n;m++){
    const path=[],events=[]
    for(let j=0;j<rows;j++){
      const dir=j%2?-1:1,c=m+(flat?0:j%2)
      const a={x:x(c),y:y(j),z:0,s:1},b={...a,y:y(j+1)}
      const parts=loopParts(a,b,W)
      const left=parts(1,-dir).slice(1),right=parts(-1,dir).slice(0,-1)
      const entry=left[0],exit=right.at(-1)
      entry[0]=a.x-dir*(flat?.402:.419);exit[0]=a.x+dir*.397
      entry[1]=exit[1]=a.y-.324
      if(!flat){
        entry[2]=-.34
        left[1][2]=-.187
      }
      if(!j)path.push([entry[0]-.17,entry[1]-.46,entry[2]-.015])
      else{
        const prev=path.at(-1),middle=blend(prev,entry,.5)
        path.push([prev[0]-dir*.17,prev[1]+.17,-.405],[middle[0]-dir*(flat?.24:.07),middle[1],-.431],[entry[0]-dir*(flat?.16:-.069),entry[1]-(flat?.156:.177),flat?-.323:-.508])
      }
      path.push(...left,...right.slice(1))
      events.push({point:left.at(-1),j,c,type:'K',label:'第 '+(j+1)+' 横列 · 第 '+(c+1)+' 针位'})
      stitches.push({j,c,dir,foot:a,head:b,m,hc:c,hr:j+1,type:'K',left,right})
    }
    const last=path.at(-1)
    path.push([last[0]+.21,last[1]+.26,-.373],[last[0]+.16,last[1]+1.21,-.52])
    const color=flat?['#226485','#d09343'][m%2]:['#257570','#327a75','#26706e','#b74b2a','#2b716d','#317c76','#246b66'][m]
    const l=storeLine(model,line,path,.131,color,events,{name:'经纱 '+(m+1)})
    for(const u of stitches)if(u.m===m){marks(u,l,u.left,u.right);delete u.left;delete u.right}
  }
}
const api={ids,knit,instruction,closest,storeLine}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberKnitting=api
})(globalThis)
