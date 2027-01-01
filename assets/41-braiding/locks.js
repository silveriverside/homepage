/* 绾。坐标从后脑看，+z 向观者。一个节点是同一绺上的同一材料点。 */
(function(space){
'use strict'
const {sin,cos,PI,hypot,sqrt,abs,max,min,floor,round}=Math
const clamp=(x,a=0,b=1)=>max(a,min(x,b)),mix=(a,b,t)=>a+(b-a)*t
const ease=x=>(x=clamp(x),x*x*(3-2*x)),range=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const blend=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const dist=(a,b)=>hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
const span=.32, dt=1/90
function set(p,q){p[0]=q[0];p[1]=q[1];p[2]=q[2]}
function pull(p,q,w){for(let k=0;k<3;k++)p[k]+=(q[k]-p[k])*w}
function along(p,q,d){return blend(p,q,d/(dist(p,q)||1))}
// 逐段寻找下一颗珠子所在的球面与导线的交点，避免把较长的外圈等分成相同数量的点。
function thread(path,d=span){
  const out=[path[0]]
  let a=path[0]
  for(let i=1;i<path.length;i++){
    const b=path[i]
    let c=out.at(-1)
    while(dist(c,b)>=d){
      const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],h=x*x+y*y+z*z
      if(h<1e-14)break
      const dot=x*(c[0]-a[0])+y*(c[1]-a[1])+z*(c[2]-a[2])
      const t=(dot+sqrt(max(0,dot*dot+h*(d*d-dist(a,c)**2))))/h
      a=blend(a,b,clamp(t)); out.push(a); c=a
    }
    a=b
  }
  return out
}
function line(id,root,n){
  const p=range(n,j=>[root[0],root[1]-j*span,root[2]])
  return {id,p,old:p.map(v=>v.slice()),n,root,r:span,edge:0,grip:0,lock:0}
}
function project(a,b,r,w,wa=.5){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=sqrt(x*x+y*y+z*z)
  if(d<1e-8)return
  const f=(1-r/d)*w,l=f*wa,h=f-l
  a[0]+=l*x;a[1]+=l*y;a[2]+=l*z;b[0]-=h*x;b[1]-=h*y;b[2]-=h*z
}
function order(k){
  const ids=[0,1,2]
  for(let j=0;j<k;j++){const a=2-2*(j%2);[ids[1],ids[a]]=[ids[a],ids[1]]}
  return ids
}
// 从根起积分切线，已经盘起的部分继续使用原辫的三个截面坐标。末梢在第二个动作里向下层折入。
function coil(w,tuck,h){
  const out=[],ds=.08
  let x=0,y=0,z=h
  for(let i=0;i<=460;i++){
    const s=i*ds
    const angle=w*(s/3.96+.77*sin(s/4.95)*Math.exp(-s/12))
    const rise=w*(.72*Math.exp(-s/4.8)-.12*ease((s-12)/7))-tuck*.42*ease((s-24)/2)
    const l=sqrt(1-rise*rise),c=cos(angle),a=sin(angle)
    out.push([x,y,z,c,a,rise,l])
    x+=ds*a*l;y-=ds*c*l;z+=ds*rise
  }
  return (depth,u,v)=>{
    const s=clamp(depth/ds,0,out.length-1.01),j=floor(s),a=out[j],b=out[j+1],f=s-j
    const [x,y,z,c,n,r,l]=a.map((v,i)=>mix(v,b[i],f))
    return [x+c*u-n*r*v,y+n*u+c*r*v,z+l*v]
  }
}
class Hair {
  constructor(mode='classic'){
    this.mode=mode;this.add=mode!=='classic';this.under=mode==='dutch'
    this.count=this.add?20:14
    this.pitch=1.63;this.height=this.add?13.04:0
    this.full=this.count+2;this.last=this.full+(this.add?0:3)
    this.k=0;this.stage=0;this.free=false;this.pin=false;this.band=false
    this.drag=null;this.links=[];this.fixed=[];this.restore=1
    this.main=range(3,i=>{
      const L=line(i,this.start(i),1)
      const arc=this.pattern(i,this.count,null)
      const n=thread(arc).length
      const m=line(i,L.root,n+19)
      m.tape=n+4
      m.finish=n-1
      return m
    })
    this.feeds=this.add?range(6,i=>{
      const before=i+2, side=i%2?-1:1, slot=side+1, key=order(before)[slot],M=this.main[key]
      const target=thread(this.pattern(key,before-.22,null)).length-1
      const P=thread(this.pattern(key,before,null))[target]
      const root=[side*(6.15+.27*sin(i)),13.1-3.08*floor(i/2)-.8*(i%2),5.14+.36*i]
      const route=this.sweep(root,P),d=route.slice(1).reduce((s,v,k)=>s+dist(v,route[k]),0)
      const j=round(d/span),L=line(3+i,root,j+M.n-target)
      Object.assign(L,{before,side,key,target,j,gather:0,route})
      L.r=d/j
      return L
    }):[]
    this.all=[...this.main,...this.feeds]
    this.guide(0,true)
    for(const l of this.all)for(let j=l.grip+1;j<l.n;j++){
      const a=l.p[j-1],p=l.p[j]
      set(p,[a[0],a[1]-this.rest(l,j),a[2]])
      set(l.old[j],p)
    }
  }
  rest(l,j){return l.j && j<=l.j?l.r:span}
  start(i){return [(i-1)*(this.add?.94:.74),this.height+.68,this.add?8.95:10.28]}
  // 相邻交叉相隔 π/3。镜像 z 使上压变成下穿，根和束号不交换。
  point(i,k,turn){
    const a=(i-1)*2*PI/3+k*PI/3
    const size=(this.add?.73+.27*ease((k-1)/7):1)-.115*ease((k-8)/(this.count-8))
    const u=1.76*size*sin(a),v=(this.under?1:-1)*.88*size*sin(2*a)
    const y=this.height-k*this.pitch-1.05
    if(turn)return turn(-y,u,v)
    const z=this.add?11.27+.42*sin(k*PI/8)-1.2*(1-ease(k/2.7))+(this.under?.43:0):10.95
    return [u,y,z+v]
  }
  pattern(i,k,turn){
    const path=[this.start(i)]
    for(let j=0;j<k*12;j++)path.push(this.point(i,j/12,turn))
    path.push(this.point(i,k,turn))
    return path
  }
  sweep(a,b){
    return range(27,j=>{
      const u=j/26,p=blend(a,b,u)
      p[1]+=.75*sin(u*PI);p[2]+=1.16*sin(u*PI)
      return p
    })
  }
  // guide 只在持发、拢发和绕髻时运行。沿新路线按原静长取样，超出手指的部分留给求解器。
  guide(stage,init=false){
    this.stage=stage
    const split=ease(stage),raw=clamp(stage-1,0,this.count),tie=ease(stage-this.count-1)
    const n=floor(raw)
    const k=this.add&&n>=2&&n<8?n+clamp((raw-n-.31)/.69):raw
    const w=ease(stage-this.full),tuck=ease(stage-this.full-1)
    this.k=k;this.tie=tie;this.wrap=w;this.tuck=tuck
    const turn=w?coil(w,tuck,10.95):null
    const phase=k-floor(k)
    for(const L of this.main){
      const i=L.id,path=this.pattern(i,k,turn),c=path.at(-1)
      const at=thread(path),top=at.length-1
      L.edge=min(L.n-1,top)
      const a=(i-1)*2*PI/3+k*PI/3
      const x=sin(a)/.8660254
      const zSign=(this.under?1:-1)*sin(2*a)
      const f=clamp((L.n-1-top)*span/10,.51,1)
      const d=1.05+k*this.pitch
      const end=(dy,xx,zz)=>turn?turn(d+dy,xx,zz):[xx,c[1]-dy,this.add?11.52+zz:10.95+zz]
      const b=end(1.49,.37*x,.37*zSign)
      const g=[x*(2.15+3.65*f),c[1]-5.3*f,c[2]+.64*zSign+.35+1.18*sin(phase*PI)]
      if(!this.add&&this.drag?.grip===i&&!tie)for(let j=0;j<3;j++)g[j]+=this.drag.delta[j]
      if(!split||split<1){
        const r=L.root
        for(let h=1;h<path.length;h++)path[h]=blend([r[0]*(1+.22*h),path[h][1],10.58],path[h],split)
      }
      for(let h=1;h<=20;h++){
        const t=h/20,open=blend(path[1+Math.ceil(k*12)],g,t)
        open[0]+=.92*x*sin(t*PI);open[2]+=.14*sin(t*PI)
        if(split<1){
          open[0]=mix((i-1)*(1.24+.56*t),open[0],split)
          open[2]=mix(10.6+.39*t,open[2],split)
        }
        path.push(blend(open,blend(c,b,t),tie))
      }
      if(tie>.001)for(let h=1;h<=50;h++){
        const u=h/50,p=end(1.49+u*7,x*(.37+.8*u),zSign*(.37+.26*u))
        if(turn){
          const t=tuck*ease(u*1.4)
          p[0]-=.9*t;p[1]+=.8*t
        }
        path.push(p)
      }
      const q=thread(path)
      const wanted=top+round(mix((dist(c,g)+.15)/span,5+15*w,tie))
      L.grip=min(L.n-1,q.length-1,wanted)
      this.hold(L,q,L.grip,init)
    }
    for(const L of this.feeds){
      const {before,side,root,j,key,target}=L,M=this.main[key]
      const a=L.gather=ease((raw-before)/.309)
      const loose=[side*(7.08-.51*floor(L.id/2)),root[1]-8,9.02+.11*L.id]
      const path=this.sweep(root,blend(loose,L.route.at(-1),a))
      const q=thread(path,L.r)
      L.grip=min(j,q.length-1);L.edge=0
      if(a>=1){
        if(q.length<=j)q.push(L.route.at(-1))
        L.grip=j
      }
      this.hold(L,q,L.grip,init)
      if(a===1)this.merge(L)
      else if(a>0){
        for(let h=L.j+1;h<L.n;h++){
          const dest=M.p[h-L.j+target],p=L.p[h]
          pull(p,dest,ease(a)*.39);set(L.old[h],p)
        }
      }
    }
  }
  hold(l,q,end,init){
    const P=l.p[end],dx=q[end][0]-P[0],dy=q[end][1]-P[1],dz=q[end][2]-P[2]
    if(!init&&this.restore>=1)for(let j=end+1;j<l.n;j++){
      const a=.88/(1+.012*(j-end))
      for(const p of [l.p[j],l.old[j]]){p[0]+=dx*a;p[1]+=dy*a;p[2]+=dz*a}
    }
    for(let j=0;j<=end;j++){
      const p=l.p[j]
      if(init||this.restore>=1)set(p,q[j])
      else pull(p,q[j],.09+.4*this.restore)
      set(l.old[j],p)
    }
  }
  merge(l){
    const M=this.main[l.key]
    for(let j=l.j;j<l.n;j++){
      const p=l.p[j];set(p,M.p[j-l.j+l.target]);set(l.old[j],p)
    }
  }
  grasp(){
    this.free=false;this.pin=false;this.restore=0
    this.fixed=[];this.links=[]
  }
  // 局部间距记录当前交叉的夹持与摩擦近似。没有世界坐标目标，只有发夹连接头面。
  release(band=false,pin=false){
    this.free=true;this.pin=pin;this.band=band;this.drag=null
    this.links=[];this.fixed=[]
    const join=(a,b,w)=>this.links.push([a,b,dist(a,b),w])
    const M=this.main
    for(let i=0;i<3;i++){
      const A=M[i],B=M[(i+1)%3]
      const stop=band?A.tape:max(0,A.edge-2)
      const stopB=band?B.tape:max(0,B.edge-2)
      for(let j=2;j<=stop;j+=2){
        const m=round(j*stopB/stop)
        join(A.p[j],B.p[m],.63)
        if(m>2)join(A.p[j],B.p[m-2],.32)
        if(j>4)join(A.p[j],A.p[j-4],.74)
        if(j>8)join(A.p[j],A.p[j-8],.57)
        if(j>14&&!pin)join(A.p[j],A.p[j-14],.36)
      }
      if(band)for(let j=-1;j<=1;j++)join(A.p[A.tape+j],B.p[B.tape+j],.99)
      if(pin){
        for(let j=A.tape+4;j<A.n;j+=4)this.fixed.push([A.p[j],A.p[j].slice()])
        for(const rate of [.18,.46,.78,1]){
          const j=round(rate*A.tape)
          this.fixed.push([A.p[j],A.p[j].slice()])
        }
      }
    }
    for(const l of this.feeds)if(l.gather===1){
      const P=this.main[l.key].p[l.target]
      this.links.push([l.p[l.j],P,0,1])
    }
  }
  unpin(){this.pin=false;this.fixed=[]}
  advance(stage=this.stage){
    if(!this.free){
      this.restore=min(1,this.restore+dt*2.25)
      this.guide(stage)
    }
    const awake=this.free
    for(const l of this.all){
      const {p,old}=l
      l.lock=awake?0:l.grip
      l.end=l.gather===1?l.j:l.n-1
      for(let j=l.lock+1;j<=l.end;j++){
        const a=p[j],b=old[j]
        for(let k=0;k<3;k++){
          const v=clamp((a[k]-b[k])*(awake&&j<=l.edge?.84:.86),-.18,.18)
          b[k]=a[k];a[k]+=v
        }
        a[1]-=(awake&&j<=l.edge?60:170)*dt*dt
      }
    }
    for(let it=0;it<(awake?14:4);it++){
      for(const l of this.all){
        const {p,end,lock}=l
        if(it===0)for(let j=lock+2;j<=end;j++){
          project(p[j-2],p[j],2*this.rest(l,j),awake&&j<=l.edge?.018:.25,j===lock+2?0:.5)
        }
        for(let j=end;j>lock;j--)project(p[j-1],p[j],this.rest(l,j),1,j===lock+1?0:.5)
        for(let j=lock+1;j<=end;j++)project(p[j-1],p[j],this.rest(l,j),1,j===lock+1?0:.5)
        if(this.drag?.line===l&&this.drag.j>lock)pull(p[this.drag.j],this.drag.to,.31)
        if(it%2===0)this.body(l)
      }
      if(!this.pin&&it%3===0)this.separate()
      if(awake){
        for(const [a,b,d,w] of this.links)project(a,b,d,w)
        for(const [a,b] of this.fixed)pull(a,b,.84)
        for(const l of this.all)set(l.p[0],l.root)
      }
    }
    for(const l of this.all){
      // 受力向下游传递。投影位移随父节点一起带走，避免把调长产生的速度再次积分。
      const start=this.pin?l.end:awake?max(0,(this.band?l.tape:l.edge)||0):l.lock
      const p=l.p
      if(awake)for(let j=1;j<=min(start,l.end);j++){
        const a=p[j],x=a[0],y=a[1],z=a[2]
        project(p[j-1],a,this.rest(l,j),1,0)
        const o=l.old[j]
        o[0]+=a[0]-x;o[1]+=a[1]-y;o[2]+=a[2]-z
      }
      if(l.gather===1)continue
      let cx=0,cy=0,cz=0
      for(let j=start+1;j<=l.end;j++){
        const a=p[j-1],b=p[j],o=l.old[j],r=this.rest(l,j)
        const x=b[0],y=b[1],z=b[2]
        // 父段修正时同步搬运下游材料，不能把累计的多余长度全挤进最后几段。
        const loose=!awake&&!this.wrap&&this.drag?.line!==l
        if(loose){b[0]+=cx;b[1]+=cy;b[2]+=cz}
        if(this.drag?.line!==l||this.drag.j<j){
          // 剩余发长造成下拉，相邻切线间弯曲阻力抑制高频回折。
          const d=min(.046,.002*(l.end-j+1))
          b[1]-=d
          if(j>start+1){
            const q=p[j-2]
            for(let k=0;k<3;k++)b[k]=mix(b[k],2*a[k]-q[k],.53)
          }
        }
        project(a,b,r,1,0)
        if(loose){cx=(b[0]-x)*.89;cy=(b[1]-y)*.99;cz=(b[2]-z)*.89}
        o[0]+=(b[0]-x)*.92;o[1]+=(b[1]-y)*.92;o[2]+=(b[2]-z)*.92
      }
    }
    for(const l of this.feeds)if(l.gather===1){
      this.merge(l)
      if(awake){
        // 两端分别固定于头面和主束，交替自根、向根求解发片。
        for(let n=0;n<26;n++){
          for(let j=l.j;j>1;j--)project(l.p[j-1],l.p[j],l.r,1,1)
          for(let j=1;j<l.j;j++)project(l.p[j-1],l.p[j],l.r,1,0)
          if(abs(dist(l.p[l.j-1],l.p[l.j])-l.r)<.0001)break
        }
        // 两端间距一时过大时，让整绺均摊剩余伸长，避免在汇入点形成断层。
        const q=along(l.p[l.j-1],l.p[l.j],l.r),end=l.p[l.j]
        for(let j=1;j<l.j;j++)for(let k=0;k<3;k++)l.p[j][k]+=(end[k]-q[k])*j/l.j
      }
    }
  }
  body(l){
    for(let j=l.lock+1;j<=l.end;j++){
      const p=l.p[j],x=p[0],y=p[1]
      const skull=1-(x/9.1)**2-((y-8.3)/10.1)**2
      const back=5.4+3.6*ease((-y-6)/13)-.008*x*x
      const z=max(skull>0?10.42*sqrt(skull):0,back)
      if(p[2]<z)p[2]=z
    }
  }
  separate(){
    // 自由垂下的三束做邻域接触。已编区的前后由交叉约束决定。
    for(let i=0;i<3;i++)for(let h=i+1;h<3;h++){
      const a=this.main[i],b=this.main[h]
      for(let j=max(a.lock,a.edge)+1;j<a.n;j+=2){
        const p=a.p[j]
        const m=j-a.edge+b.edge
        for(let k=max(b.lock+1,b.edge+1,m-7);k<=min(b.n-1,m+7);k+=2){
          const q=b.p[k],d=(p[0]-q[0])**2+(p[1]-q[1])**2+(p[2]-q[2])**2
          const r=min(1.52,(a.n-j)*.11,(b.n-k)*.11,.4+.12*(j-a.edge))
          if(d<r*r)project(p,q,r,.28)
        }
      }
    }
  }
}
const api={Hair,dt,order,clamp,range,ease,mix,blend,dist,span,thread}
if(typeof module==='object')module.exports=api
else space.Wan=api
})(globalThis)
