// 检查相邻输出步之间的线芯。用两端在两帧的位置组成的凸包包住一段的线性扫掠。
// 分隔轴只用来证明不相交，找不到时细分时间。这里不以材料表面的间隙代替线芯检查。
'use strict'
const {abs,min,max,sqrt,hypot}=Math
const point=(p,k)=>[p[3*k],p[3*k+1],p[3*k+2]]
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const avg=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function separated(a,b,gap,depth=0){
  // 只要存在一条投影轴能分开两组端点，就能分开它们的整个凸包。
  function split(n){
    const s=hypot(...n)
    if(s<1e-12)return false
    const l=a.map(p=>dot(n,p)),r=b.map(p=>dot(n,p))
    return min(...l)-max(...r)>gap*s||min(...r)-max(...l)>gap*s
  }
  const m=avg(a[0],a[2]),n=avg(a[1],a[3]),h=avg(b[0],b[2]),k=avg(b[1],b[3])
  const u=sub(n,m),v=sub(k,h),w=sub(avg(m,n),avg(h,k))
  if(split(w)||split(cross(u,v))||split(cross(cross(u,w),u))||split(cross(cross(v,w),v)))return true
  for(const p of [m,n])for(const q of [h,k]){
    const z=sub(p,q)
    if(split(z)||split(cross(cross(u,z),u))||split(cross(cross(v,z),v)))return true
  }
  if(depth===6)return false
  return separated([a[0],a[1],m,n],[b[0],b[1],h,k],gap,depth+1)
    &&separated([m,n,a[2],a[3]],[h,k,b[2],b[3]],gap,depth+1)
}
function hull(q,a,b,c,d){
  q.a=a;q.b=b;q.c=c;q.d=d
  q.x=min(a[0],b[0],c[0],d[0]);q.X=max(a[0],b[0],c[0],d[0])
  q.y=min(a[1],b[1],c[1],d[1]);q.Y=max(a[1],b[1],c[1],d[1])
  q.z=min(a[2],b[2],c[2],d[2]);q.Z=max(a[2],b[2],c[2],d[2])
}
function create(sim,margin=.06){
  const {segments,r}=sim,rods=[]
  const gap=margin*2*min(...r)
  const cells=Array.from(segments,i=>({i}))
  const count=cells.length
  const data={margin,pairs:0,withTool:0,narrow:0}
  function test(a,b,step){
    if(a.x>b.X+gap||b.x>a.X+gap||a.y>b.Y+gap||b.y>a.Y+gap||a.z>b.Z+gap||b.z>a.Z+gap)return
    data.narrow++
    if(!separated([a.a,a.b,a.c,a.d],[b.a,b.b,b.c,b.d],gap))
      throw Error('步间线芯分隔不足 '+step+' / '+a.i+' 与 '+b.i+' / 下界 '+gap)
  }
  function check(p,z,from,to,step){
    const a=Array.from({length:r.length},(_,i)=>point(p,i))
    const b=Array.from({length:r.length},(_,i)=>point(z,i))
    for(const q of cells){
      const i=q.i
      hull(q,a[i],a[i+1],b[i],b[i+1])
    }
    let n=0
    if(from.length!==to.length){
      // 撤针时，从这一时刻起只余托纱边。消失的工具不做跨帧位置插值。
      if(!to.every(v=>v.id==='rail'))throw Error('工具数量意外改变')
      from=from.filter(v=>v.id==='rail')
    }
    for(const [j,u] of to.entries()){
      if(u.solid===false||u.id==='disc')continue
      const v=from[j]
      if(!v||v.id!==u.id||v.points.length!==u.points.length)throw Error('针具次序改变')
      for(let k=1;k<u.points.length;k++){
        const q=rods[n]||(rods[n]={i:u.id+j+'.'+k})
        hull(q,v.points[k-1],v.points[k],u.points[k-1],u.points[k])
        n++
      }
    }
    let skipped=0
    for(let i=0;i<count;i++){
      const q=cells[i]
      let j=i+1
      if(j<count&&cells[j].i===q.i+1){j++;skipped++}
      for(;j<count;j++)test(q,cells[j],step)
      for(let t=0;t<n;t++)test(q,rods[t],step)
    }
    data.pairs+=count*(count-1)/2-skipped;data.withTool+=count*n
  }
  return {data,check}
}
module.exports={create,separated}