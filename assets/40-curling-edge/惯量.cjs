'use strict';
// 本目录运行 node 惯量.cjs。将整张纸的积分压成三个一元表。见 NOTES.md。
const {designs,prepare,folded,conic,planeTurn,stripSlices,area,next,
       v:{add,sub,scale,dot,norm,cross,cp,dp2,dm,ln,xy,PI}}=require('./fold.cjs');
const {min,max,sqrt,abs,cos,sin,log,atan2}=Math;
const times=(n,f)=>Array.from({length:n},(_,j)=>f(j));
function gauss(n){
  const out=[];
  for(let j=0;j<n;j++){
    let u=cos(PI*(j+.75)/(n+.5)),p;
    for(let it=0;it<9;it++){
      let a=0,b=1;
      for(let k=1;k<=n;k++)[a,b]=[b,((2*k-1)*u*b-(k-1)*a)/k];
      p=n*(a-u*b)/(1-u*u);
      u-=b/p;
    }
    out.push([.5*(1+u),1/((1-u*u)*p*p)]);
  }
  return out;
}
function innerRule(K,d,Q,A){
  const C=K.inner,points=[],k=[0,0,0],small=.015*sqrt(A);
  const rays=[0,d.a,PI-d.b,PI,PI+d.b,2*PI-d.a].map(s=>[cos(s),sin(s)]);
  for(let i=0;i<C.length;i++){
    const a=C[i],b=next(C,i),v=dm(b,a);
    let cuts=[0,1];
    for(let e of rays){
      const f=cp(a,e)/cp(e,v);
      if(f>1e-10&&f<1-1e-10&&dp2(xy(a,b,f),e)>0)cuts.push(f)
    }
    const nearest=xy(a,b,max(0,min(1,-dp2(a,v)/dp2(v,v))));
    if(ln(nearest)<=small)throw Error('尖点截断半径太大');
    cuts.sort((x,y)=>x-y);
    for(let j=1;j<cuts.length;j++){
      const x=cuts[j-1],l=cuts[j]-x;
      const turns=2;
      for(let u=0;u<turns;u++)for(let [t,z] of Q){
        let r=xy(a,b,x+l*(u+t)/turns),rr=dp2(r,r);
        let w=cp(a,v)*z*l/turns,s=atan2(abs(r[1]),r[0]);
        // 极径先积掉，速度线性随径长变化。弯曲能从截断半径开始。
        points.push({s,i:r[1]<0?1:0,w:w*rr/(4*A*A)});
        if(s<d.a)k[0]+=w/rr*log(sqrt(rr)/small)/(d.a*d.a);
        if(s>PI-d.b)k[1]+=w/rr*log(sqrt(rr)/small)/(d.b*d.b);
      }
    }
  }
  k[2]=1.3*K.shape[0][0]/sqrt(A);
  return {points,k};
}
function outerRule(arm,Q,A){
  const {p,chart}=arm;
  const pts=[];
  let k=0;
  for(let {a,b,la,lb,ra,rb} of stripSlices(chart,[p.arc])){
    for(let [t,z] of Q){
      const v=a+(b-a)*t,l=la+(lb-la)*t,r=ra+(rb-ra)*t;
      const w=(r-l)*(b-a)*z;
      if(v<p.arc)k+=w/(p.radius*p.radius);
      if(w===0)continue;
      const m=.5*(l+r),e=.5*(r-l)/sqrt(3);
      for(let u of [m-e,m+e])pts.push({v,base:[p.orig[0]+u*p.t[0],p.orig[1]+u*p.t[1]],w:w/(2*A*A)});
    }
  }
  return {p,pts,k}
}
function buildSamples(d,order=10,dh=.00035){
  const {K}=prepare(d),A=area(K.shape),Q=gauss(order);
  const inner=innerRule(K,d,Q,A),outer=K.sides.map(c=>outerRule(c,Q,A));
  const stiffness=inner.k.concat(outer.map(c=>c.k));
  function deriv(a,b,c,d){
    return scale(sub(scale(sub(c,b),8),sub(d,a)),1/(12*dh))
  }
  const u=[-2,-1,1,2];
  function center(x){
    const f=folded(K,d,[x,0,0]),hs=u.map(t=>folded(K,d,[x+dh*t,0,0]).H);
    const axes=H=>[H.o.A,scale(H.o.Z,-1),cross(H.o.Z,H.o.A)];
    const base=axes(f.H),frames=hs.map(axes);
    let W=[0,0,0],C=0;
    for(let i=0;i<3;i++)W=add(W,scale(cross(deriv(...frames.map(r=>r[i])),base[i]),.5));
    for(let {s,i,w} of inner.points){
      const v=deriv(...hs.map(H=>conic(H,s,i).u));
      C+=w*dot(v,v);
    }
    return [C,...W,d.g*x,f.H.o.h,f.alpha]
  }
  function leaf(i,x){
    const {p,pts}=outer[i];
    let out=Array(10).fill(0);
    for(let {v,base,w} of pts){
      const get=s=>{
        const [a,b]=planeTurn(p,v,s);
        return [base[0]+a*p.m[0],base[1]+a*p.m[1],b]
      };
      const P=get(x),V=deriv(...u.map(j=>get(x+j*dh))),S=dot(P,P),D=cross(P,V);
      for(let j=0;j<3;j++){
        out[j]+=w*(S-P[j]*P[j]);
        out[3+j]-=w*P[(j+1)%3]*P[(j+2)%3];
        out[6+j]+=w*D[j];
      }
      out[9]+=w*dot(V,V);
    }
    return out
  }
  return {stiffness,center,leaf}
}
function series(f,n){
  const a=times(n,i=>PI*(i+.5)/n),q=a.map(t=>f(.5*(1+cos(t))));
  return times(q[0].length,k=>times(n,j=>q.reduce((u,r,i)=>u+r[k]*cos(a[i]*j),0)*(j?2:1)/n))
}
function tables(d,n=14,order=10,dh=.00035){
  const {center,leaf,stiffness}=buildSamples(d,order,dh);
  return {K:stiffness,C:series(center,n),L:series(x=>leaf(0,x),n),R:series(x=>leaf(1,x),n)}
}
module.exports={gauss,tables,buildSamples};
if(require.main===module){
  const t=designs.map(d=>tables(d));
  process.stdout.write(JSON.stringify(t)+'\n');
}
