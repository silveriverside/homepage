/* 绳芯到护套。平滑和接触处的截面调整只用于三维绘制，不参与力学。
   一节分为四段，截面编号为 4 * 材料节点 + 分段号。 */
(function(root){
'use strict'
const {sqrt,max,min,abs}=Math
const clamp=t=>min(1,max(0,t))
// materials.js 的表面起伏不超过 0.009 + 0.008。浮丝不算实体。
const crest=1.017
const reserve=crest+.0002
function nearest(a,i,j){
  let dx=a[i]-a[j],dy=a[i+1]-a[j+1],dz=a[i+2]-a[j+2]
  const ux=a[i+3]-a[i],uy=a[i+4]-a[i+1],uz=a[i+5]-a[i+2]
  const vx=a[j+3]-a[j],vy=a[j+4]-a[j+1],vz=a[j+5]-a[j+2]
  const d=ux*ux+uy*uy+uz*uz,b=ux*vx+uy*vy+uz*vz,c=vx*vx+vy*vy+vz*vz
  const f=dx*ux+dy*uy+dz*uz,h=dx*vx+dy*vy+dz*vz
  const det=d*c-b*b
  let g=det>1e-13*d*c?clamp((b*h-c*f)/det):0
  let w=(b*g+h)/max(1e-16,c)
  if(w<0){w=0;g=clamp(-f/max(1e-16,d))}
  else if(w>1){w=1;g=clamp((b-f)/max(1e-16,d))}
  dx+=g*ux-w*vx;dy+=g*uy-w*vy;dz+=g*uz-w*vz
  return dx*dx+dy*dy+dz*dz
}
class Sweep{
  constructor(s){
    this.s=s
    this.pos=new Float32Array(12*s.n)
    this.tangent=new Float32Array(12*s.n)
    this.r=new Float32Array(4*s.n)
    this.factor=new Float32Array(4*s.n)
    this.center=new Float64Array(3*s.n)
    this.delta=new Float64Array(3*s.n)
    this.lower=new Float64Array(3*s.n)
    this.upper=new Float64Array(3*s.n)
    this.order=s.segments.slice()
  }
  update(){
    const {s,pos:q,tangent:a,center,delta,lower,upper,factor}=this
    const {r,p,model}=s
    factor.fill(1)
    for(const l of model.lines){
      // 用同一个权重圆整一处材料节点。直段不受影响。
      // 接近急转时过渡到均匀三次 B 样条，开放绳端用单侧切向。
      for(let i=l.start;i<l.stop;i++){
        const j=i*3
        const b=i===l.start?l.closed?3*(l.stop-2):j:j-3
        const c=i===l.stop-1?l.closed?3*(l.start+1):j:j+3
        const x=p[b]+p[c]-2*p[j],y=p[b+1]+p[c+1]-2*p[j+1],z=p[b+2]+p[c+2]-2*p[j+2]
        const open=b===j||c===j
        const u=clamp((sqrt(x*x+y*y+z*z)/r[i]-.49)/.37)
        const k=open?0:.082+(1/6-.082)*u*u*(3-2*u)
        center[j]=p[j]+k*x;center[j+1]=p[j+1]+k*y;center[j+2]=p[j+2]+k*z
        for(let h=0;h<3;h++)delta[j+h]=(p[c+h]-p[b+h])*(open?1:.5)
      }
      for(let i=l.start;i<l.stop-1;i++){
        const d=3*i,w=r[i]*reserve
        for(let h=0;h<3;h++){
          const j=d+h,P=center[j],D=center[j+3]-P,A=delta[j],B=delta[j+3]
          let lo=Infinity,hi=-Infinity
          for(let k=0;k<=4;k++){
            const t=k*.25,v=1-t,g=4*d+3*k+h
            q[g]=P+t*t*(3-2*t)*D+t*v*(v*A-t*B)
            a[g]=6*t*v*D+(v-2*t)*v*A+(t-2*v)*t*B
            lo=min(lo,q[g]);hi=max(hi,q[g])
          }
          lower[j]=lo-w;upper[j]=hi+w
        }
        for(const pole of model.poles){
          for(let k=4*i;k<4*i+4;k++){
            const j=3*k,y=q[j+1]-pole.y,z=q[j+2]-pole.z,dy=q[j+4]-q[j+1],dz=q[j+5]-q[j+2]
            const t=clamp(-(dy*y+dz*z)/(dy*dy+dz*dz+1e-18))
            const ratio=(sqrt((y+t*dy)**2+(z+t*dz)**2)-pole.r)/w
            factor[k]=min(factor[k],ratio)
            factor[k+1]=min(factor[k+1],ratio)
          }
        }
      }
    }
    this.contact()
    for(const l of model.lines){
      // 不向外增厚。把局部的截面变化沿弧长缓和到相邻截面，闭环跨缝再扫一遍。
      const start=l.start*4,end=(l.stop-1)*4
      for(let j=0;j<(l.closed?2:1);j++){
        if(l.closed)factor[start]=factor[end]=min(factor[start],factor[end])
        for(let i=start+1;i<=end;i++)factor[i]=min(factor[i],factor[i-1]+.0055)
        for(let i=end-1;i>=start;i--)factor[i]=min(factor[i],factor[i+1]+.0055)
      }
      if(l.closed)factor[start]=factor[end]=min(factor[start],factor[end])
      for(let k=start;k<=end;k++)this.r[k]=l.r*max(.89,factor[k])
    }
  }
  contact(){
    const {order,lower:L,upper:H,s,factor:f,pos}=this
    const {r,owner,arcs,model}=s
    const axis=s.axis
    for(let j=1;j<order.length;j++){
      const i=order[j],x=L[3*i+axis]
      let k=j
      while(k>0&&L[3*order[k-1]+axis]>x){order[k]=order[k-1];k--}
      order[k]=i
    }
    for(let j=0;j<order.length;j++){
      const i=order[j],a=i*3,stop=H[a+axis],l=model.lines[owner[i]]
      for(let k=j+1;k<order.length;k++){
        const h=order[k],b=h*3
        if(L[b+axis]>stop)break
        if(H[a]<L[b]||L[a]>H[b]||H[a+1]<L[b+1]||L[a+1]>H[b+1]||H[a+2]<L[b+2]||L[a+2]>H[b+2])continue
        if(owner[i]===owner[h]){
          const u=abs(arcs[i]-arcs[h])
          if(abs(i-h)<3||u<3.56*l.r||l.closed&&arcs[l.stop-1]-u<3.56*l.r)continue
        }
        const span=(r[i]+r[h])*reserve
        for(let m=i*4;m<i*4+4;m++)for(let n=h*4;n<h*4+4;n++){
          const d2=nearest(pos,3*m,3*n)
          if(d2>=span*span)continue
          const ratio=sqrt(d2)/span
          f[m]=min(f[m],ratio);f[m+1]=min(f[m+1],ratio)
          f[n]=min(f[n],ratio);f[n+1]=min(f[n+1],ratio)
        }
      }
    }
  }
}
const api={Sweep,crest}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.TieSurface=api
})(globalThis)
