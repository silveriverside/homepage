/* 绣底是一块静止的平纹布。经纬交替起伏，截面为压扁的椭圆。
   只在建模时把靠近出入针点的底纱拨开。仿真时针孔与整块底布一起保持固定。 */
/* global THREE */
(function(root){
'use strict'
const {sin,cos,PI,hypot,abs,min,max}=Math
function linenGeometry(cloth,threadRadius){
  const {w,h,thickness,holes}=cloth
  const nx=84,ny=38,sides=8,sub=3
  const rows=(sub*ny+1)*nx+(sub*nx+1)*ny
  const p=new Float32Array(rows*(sides+1)*3),normal=new Float32Array(p.length)
  const tex=new Float32Array(rows*(sides+1)*2),shade=new Float32Array(rows*(sides+1))
  const idx=new Uint32Array(nx*ny*2*sub*sides*6)
  let k=0,f=0
  const table=Array.from({length:sides+1},(_,j)=>[cos(j*PI*2/sides),sin(j*PI*2/sides)])
  for(const warp of [true,false]){
    const lanes=warp?nx:ny,length=warp?h:w,cells=warp?ny:nx
    const step=(warp?w:h)/lanes,pitch=length/cells
    const samples=sub*cells
    for(let i=0;i<lanes;i++){
      const seed=(warp?45.1:1.81)+i*5.79
      const offset=(i+.5-lanes*.5)*step
      const nearby=holes.filter(q=>abs(q[warp?0:1]-offset)<.29)
      const points=[]
      for(let j=0;j<=samples;j++){
        const q=j/sub
        // 布边各根纱有细小的参差，中心保留平纹节距。
        const base=(q-cells*.5)*pitch+(j===0||j===samples?.046*sin(seed*11.72+j*.72):0)
        let lane=offset+.0049*sin(seed*1.9+q*.63)+.0016*sin(q*2.97+seed),comp=0
        for(const hole of nearby){
          const d=base-hole[warp?1:0]
          if(abs(d)>.32)continue
          const e=offset-hole[warp?0:1],r=hypot(d*.76,e)
          const t=max(0,1-r/.251)
          // 在每根底纱所在的一侧让位，避免在穿刺点上反复左右跳变。
          const shift=(e<0?-1:1)*(threadRadius*.76+.038)*t*t*(3-2*t)
          lane+=shift
          comp=max(comp,t)
        }
        const z=(warp?1:-1)*cos(PI*(i+q-.5))*thickness*.5*(1-.17*comp)
        points.push([warp?lane:base,warp?base:lane,z,comp])
      }
      for(let j=0;j<=samples;j++){
        const a=points[max(0,j-1)],b=points[min(samples,j+1)],[x,y,z,comp]=points[j]
        const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
        const m=1/(hypot(dx,dy)+1e-15),vx=dy*m,vy=-dx*m
        const inv=1/(hypot(dx,dy,dz)+1e-15)
        const hx=-dx*m*dz*inv,hy=-dy*m*dz*inv,hz=inv/m
        const rw=step*(.51+.009*sin(seed+j*.56))*(1-comp*.23),rh=thickness*.494
        const brightness=(.995+(warp?.023:-.023)+.036*sin(84.96*seed)+.018*sin(j*.35+seed))*(1-.27*comp)
        for(let q=0;q<=sides;q++){
          const [c,s]=table[q],r=c*rw,u=s*rh,cn=c/rw,sn=s/rh
          const n=1/Math.sqrt(cn*cn+sn*sn)
          p[k*3]=x+r*vx+u*hx
          p[k*3+1]=y+r*vy+u*hy
          p[k*3+2]=z+u*hz
          normal[k*3]=(vx*cn+hx*sn)*n
          normal[k*3+1]=(vy*cn+hy*sn)*n
          normal[k*3+2]=hz*sn*n
          tex[k*2]=j/sub+seed
          tex[k*2+1]=q/sides
          shade[k]=brightness
          if(j<samples&&q<sides){
            const b=k+sides+1
            idx[f++]=k;idx[f++]=b;idx[f++]=k+1
            idx[f++]=k+1;idx[f++]=b;idx[f++]=b+1
          }
          k++
        }
      }
    }
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.BufferAttribute(p,3))
  geo.setAttribute('normal',new THREE.BufferAttribute(normal,3))
  geo.setAttribute('uv',new THREE.BufferAttribute(tex,2))
  geo.setAttribute('naturalShade',new THREE.BufferAttribute(shade,1))
  geo.setIndex(new THREE.BufferAttribute(idx,1))
  return geo
}
root.FiberGround={linenGeometry}
})(globalThis)
