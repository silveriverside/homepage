(function(root){
'use strict'
// 从采样后的三维折线重新求交。以沿线出现的次序命名每一交叉点，大写表示靠近观察者。
function projection(s) {
  const p=s.p, crossings=s.model.lines.map(()=>[])
  const records=[]
  // 对较长的织片先用包围盒筛选，仍按照绳段编号对交点命名。
  const id=s.segments, n=id.length,box=new Float64Array(p.length*4/3)
  for(const i of id){
    const a=i*3,b=i*4
    box[b]=Math.min(p[a],p[a+3]);box[b+1]=Math.max(p[a],p[a+3])
    box[b+2]=Math.min(p[a+1],p[a+4]);box[b+3]=Math.max(p[a+1],p[a+4])
  }
  const order=id.slice().sort((i,j)=>box[i*4]-box[j*4]),pairs=[]
  for(let r=0;r<n;r++){
    const i=order[r],a=i*4
    for(let k=r+1;k<n;k++){
      const j=order[k],b=j*4
      if(box[b]>box[a+1])break
      if(box[b+2]>box[a+3]||box[b+3]<box[a+2])continue
      pairs.push(i<j?[i,j]:[j,i])
    }
  }
  pairs.sort(([a,b],[c,d])=>a-c||b-d)
  for(const [i,j] of pairs) {
    if(j<=i+1)continue
    const a=i*3,b=j*3,u=p[a+3]-p[a],v=p[a+4]-p[a+1],w=p[b+3]-p[b],t=p[b+4]-p[b+1]
    const x=p[b]-p[a],y=p[b+1]-p[a+1],det=u*t-v*w
    if(Math.abs(det)<1e-8)continue
    const q=(x*t-y*w)/det,r=(x*v-y*u)/det
    if(q<0||q>=1||r<0||r>=1)continue
    const z=p[a+2]+(p[a+5]-p[a+2])*q-p[b+2]-(p[b+5]-p[b+2])*r
    const name=String.fromCharCode(65+records.length)
    const m=s.owner[i],n=s.owner[j]
    crossings[m].push([i+q,name,z>0,records.length])
    crossings[n].push([j+r,name,z<0,records.length])
    records.push({i,j,m,n,q,r,z,x:p[a]+u*q,y:p[a+1]+v*q})
  }
  const code=crossings.map(a=>a.sort((a,b)=>a[0]-b[0]).map(([,c,over])=>over?c:c.toLowerCase()).join(''))
  return {code,records,crossings}
}
// 求解器的 arcs 用于装配前的邻域剔除。显示里程和交叉两侧都要使用装配后的静长。
function materialArcs(s){
  const arcs=new Float64Array(s.n)
  for(const l of s.model.lines){
    for(let i=l.start+1;i<l.stop;i++)arcs[i]=arcs[i-1]+s.len[i-1]
  }
  return arcs
}
// 在装配后的标准视角识别交叉，用静长把事件固定在材料上。移动相机或拨动时不重新编号。
function routes(s){
  const {lines,cloth,weave,poles,id,yaw,pitch}=s.model
  // 纱路沿每针的真实材料索引标记。重合的圈头、浮线和底层延展线会出现多余的投影交点。
  if(lines.every(l=>l.cues)){
    const arcs=materialArcs(s)
    return lines.map(l=>l.cues.map(({i,label})=>({t:arcs[l.start+i]/arcs[l.stop-1],label,kind:'needle',other:-1})))
  }
  const rest=s.rest,view=rest.slice(),arcs=materialArcs(s)
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch)
  for(let b=0;b<rest.length;b+=3){
    const x=rest[b],y=rest[b+1],z=rest[b+2],d=cy*z-sy*x
    view[b]=cy*x+sy*z;view[b+1]=cp*y-sp*d;view[b+2]=sp*y+cp*d
  }
  const {records,crossings}=projection({...s,p:view})
  const sample=(index,k=2)=>{
    const i=Math.floor(index),u=index-i,a=3*i+k
    return u?rest[a]*(1-u)+rest[a+3]*u:rest[a]
  }
  function name(j){
    return lines[j].name.split(' → ')[0].split(' · ').at(-1).replaceAll(' ','')
  }
  return lines.map((l,m)=>{
    const path=[],total=arcs[l.stop-1]
    function add(index,label,kind='cross',other=-1,second){
      const i=Math.floor(index)
      const t=(arcs[i]+(index-i)*s.len[i])/total
      const e={t,label,kind,other}
      if(second!==undefined){
        const j=Math.floor(second)
        e.otherT=(arcs[j]+(second-j)*s.len[j])/arcs[lines[other].stop-1]
      }
      path.push(e)
    }
    const end=l.stop-1
    if(id==='bubble'){
      const pins=l.pins.slice().sort((a,b)=>a-b)
      pins.forEach((i,k)=>add(l.start+i,'第 '+(k+1)+' 道发圈','tie'))
      return path
    }
    if(cloth){
      // 端点在针孔中间。连续过零会把同一孔算两次，故只在符号改变时添加。
      add(l.start,'起针，穿出布面','out')
      let side=1
      for(let i=l.start+1;i<end;i++){
        const b=sample(i),a=sample(i-1)
        if(b*side>=0)continue
        side=-side
        add(i-1+a/(a-b),side>0?'出针，回到正面':'入针，转到布背',side>0?'out':'in')
      }
      add(end,'收针，转到布背','in')
    }
    if(l.fan)add(end,'并入'+name(l.fan.target),'feed',l.fan.target)
    for(const [n,o] of lines.entries())if(o.fan?.target===m){
      add(l.start+o.fan.at,'接入'+name(n),'feed',n)
    }
    for(const pole of poles){
      for(let i=l.start;i<end;i++){
        const a=sample(i)-pole.z,b=sample(i+1)-pole.z
        if((a>=0)===(b>=0))continue
        const u=i+a/(a-b)
        if(Math.abs(sample(u,1)-pole.y)>pole.r+l.r*4.5)continue
        const obj=pole.material==='wood'?'横杆':'主绳'
        add(u,(a>=0?'绕到':'绕回')+obj+(a>=0?'后':'前'),'turn')
      }
    }
    for(const [index,,above,j] of crossings[m]){
      const e=records[j],other=e.m===m?e.n:e.m
      const second=Math.abs(index-(e.i+e.q))<1e-6?e.j+e.r:e.i+e.q
      if(m===other&&l.closed&&Math.abs(second-index)>end-l.start-3)continue
      if(l.fan||lines[other].fan||(s.hair&&m===other))continue
      const z=sample(index),w=sample(second)
      if(cloth){
        if(z<.13||w<.13)continue
        add(index,above?'压过前一针':'从后续针脚下穿','cross',other)
        continue
      }
      // 绕杆时，处于圆柱两侧的绳段会在照片里重合，实际没有相互穿压。
      if(poles.some(o=>(z-o.z)*(w-o.z)<0&&Math.abs(z-w)>2.2*l.r))continue
      let obj=other===m?'自身':name(other)
      if(weave&&other===lines.length-1)obj='第'+(1+Math.round(-e.y/weave.delta+(weave.ny-1)/2))+'纬'
      const remote=Math.abs(e.z)>(l.r+lines[other].r)*1.96
      if(remote&&['monkey','turks-head','kumihimo','spiral','fishtail'].includes(id))continue
      const text=remote?('在'+obj+(above?'前方':'后方')):(above?'上跨'+obj:'从'+obj+'下穿')
      add(index,text,remote?'overlap':'cross',other,second)
    }
    if(!path.length)add((l.start+end)/2,'到达中段','mid')
    // 极浅的切入会在相邻线段上产生两个几乎重合的同义标注。
    return path.sort((a,b)=>a.t-b.t).filter((e,i,a)=>!i||e.label!==a[i-1].label||(e.t-a[i-1].t)*total>.15*l.r)
  })
}
const api={projection,routes,materialArcs}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.FiberRoutes=api
})(globalThis)
