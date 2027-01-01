'use strict';
const {designs,prepare,folded,v:{xy,sub,add,dot,unit,scale,norm,cross}}=require('./fold.cjs');

// 两个标记始终跟随纸上的同一对材料点，坐标系固定在松手瞬间。
function locate(arm){
  const {chart,p}=arm,d=p.arc;
  const low=Math.min(chart[0][0],chart.at(-1)[0]),high=Math.max(chart[0][0],chart.at(-1)[0]);
  let open=[[low,high]];
  for(let j=1;j<chart.length;j++){
    let [a,b]=[chart[j-1],chart[j]].sort((u,v)=>u[1]-v[1]);
    if(a[1]>=d*.95)continue;
    if(b[1]>d*.95)b=xy(a,b,(d*.95-a[1])/(b[1]-a[1]));
    const l=Math.min(a[0],b[0]),r=Math.max(a[0],b[0]);
    open=open.flatMap(([x,y])=>[[x,Math.min(y,l)],[Math.max(x,r),y]]).filter(([x,y])=>x<y);
  }
  if(!open.length)throw Error('找不到贯穿弯段的材料点');
  const [l,r]=open.sort(([a,b],[c,e])=>(e-c)-(b-a))[0],u=(l+r)/2;
  return [[u,.05*d],[u,.95*d]];
}
const probes=[2,1,0,1],rest=[.72,.72,.72],px=2000;
function gauge(id){
  const probe=probes[id],g=prepare(designs[id]),{K,d,scaleFactor}=g;
  const build=q=>folded(K,d,q),initial=build(rest);
  const coords=probe?locate(K.sides[probe-1]):[[0,0],[-198,0]];
  function pair(b){
    if(probe)return coords.map(u=>b.arms[probe-1].point(...u));
    return coords.map(([x,y])=>({xy:[x,y],p:scale(b.H.B,-x),n:b.H.W}))
  }
  const Z=pair(initial),D=sub(Z[1].p,Z[0].p),m=scaleFactor*px;
  const T=probe?scale(unit(D),-1):unit(sub(build([.720001,.72,.72]).H.B,build([.719999,.72,.72]).H.B));
  const W=probe?unit(add(Z[0].n,Z[1].n)):initial.H.W;
  const Y=unit(cross(W,T));
  const X=unit(cross(T,Y));
  function read(b){
    const [c,e]=pair(b),f=sub(e.p,c.p);
    const v=scale(sub(f,D),m);
    return [b.drives[probe]-.72,dot(T,v),dot(X,v),dot(Y,v),m*(norm(D)-norm(f))];
  }
  const axis=a=>add(scale(T,Math.cos(a)),scale(X,Math.sin(a)));
  const lens=(a,r=0)=>add(scale(add(scale(X,Math.cos(a)),scale(T,-Math.sin(a))),Math.cos(r)),scale(Y,Math.sin(r)));
  return {g,probe,build,pair,read,coords,Z,D,T,X,Y,axis,lens,m}
}

module.exports={gauge,locate,rest,probes,px};
