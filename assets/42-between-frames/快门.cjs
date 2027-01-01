'use strict';

// 时间换成采样网格数，单位等于 0.1/N。
// 每段为二次多项式。起拍点和收光点同时滑动，积分里只剩首尾两格会变化。
const counts=[2,3,4,6,8,12,16,24,32,48,64,96,128],duties=[0,1,2,4];
function expose(raw,e,N){
  let n=raw.length-1-e,scale=e?2*e:1;
  const P=[],turns=[];
  let u=0;
  for(let i=0;i<e;i++)u+=raw[i]+raw[i+1];
  for(let j=0;j<n;j++){
    let t=j+e,d=raw[j+1]-raw[j],q=raw[t+1]-raw[t];
    const a=e?q-d:0,b=e?2*(raw[t]-raw[j]):d;
    P.push([a,b,e?u:raw[j]]);
    if(j) {
      const [l,r]=P[j-1];
      const f=Math.sign((2*l+r)||(-l)),g=Math.sign(b||a);
      if(f!==g)turns.push(j);
    }
    let z=a?-b/(2*a):0;
    if(z>0&&z<1)turns.push(j+z);
    if(e)u+=raw[t]+raw[t+1]-raw[j]-raw[j+1];
  }
  function value(x){
    let j=Math.min(n-1,Math.max(0,Math.floor(x))),r=x-j;
    const [a,b,c]=P[j];return ((a*r+b)*r+c)/scale
  }
  // 一个闭区间内的最小、最大读数，包括顶点和折点。
  function range(x,y){
    let l=value(x),h=l,j=x,k=x;
    for(let t of turns)if(x<t&&t<y){
      let v=value(t);if(v<l){l=v;j=t}if(v>h){h=v;k=t}
    }
    let v=value(y);if(v<l){l=v;j=y}if(v>h){h=v;k=y}
    return [l,h,j,k]
  }
  // 用单调段求严格大于门槛的各段。保留端点信息，后面另判只漏一个相位的情形。
  function above(T,end=N){
    if(end<=0)return [];
    const Tm=[0,...turns.filter(x=>x<end),end],out=[];
    for(let i=1;i<Tm.length;i++){
      const x=Tm[i-1],y=Tm[i],L=value(x)>T,H=value(y)>T;
      if(!L&&!H)continue;
      let a=x,b=y,r;
      if(L!==H){
        for(let j=0;j<56;j++){
          const m=(a+b)/2;
          if((value(m)>T)===L)a=m;else b=m;
        }
        r=(a+b)/2;
      }
      const u=L?x:r,v=H?y:r;
      if(out.length&&out.at(-1)[1]===u&&L)out.at(-1)[1]=v;
      else out.push([u,v])
    }
    return out
  }
  let first=raw.findIndex(x=>x>0),drop=raw.findIndex((x,i)=>i>first&&x<=0);
  let late=drop<=0?-1:raw.findIndex((x,i)=>i>drop&&x>0);
  // 从一个给定停顿的第一次正向起步，到下一次上穿前最后一个非正节点。
  let early=first===1?(late<0?N:Math.min(N,late-1-e)):0;
  return {raw,e,n,N,value,turns,range,above,early,drop,late}
}
function capture(C,m,threshold,initial=true){
  const D=C.N/m,segments=C.above(threshold,initial?C.early:C.N);
  let intervals=[];
  for(let [x,y] of segments){
    for(let j=Math.max(0,Math.floor(x/D));j<m&&j*D<y;j++){
      let a=Math.max(0,x-j*D),b=Math.min(D,y-j*D);
      if(b>a)intervals.push([a,b]);
    }
  }
  const arcs=[];
  for(let [l,h] of intervals.sort((x,y)=>x[0]-y[0])){
    if(arcs.length&&l<arcs.at(-1)[1])arcs.at(-1)[1]=Math.max(arcs.at(-1)[1],h);
    else arcs.push([l,h])
  }
  const wins=x=>{
    for(let j=0;j<m;j++){
      const t=x+D*j;
      if(initial&&t>C.early)break;
      if(C.value(t)>threshold)return true
    }
    return false
  };
  const part=arcs.reduce((s,[a,b])=>s+(b-a)/D,0);
  const all=arcs.length===1&&arcs[0][0]===0&&arcs[0][1]===D&&wins(0)&&wins(D);
  return {part,all,segments,arcs,wins}
}
function gap(a,b){return Math.max(a[0]-b[1],b[0]-a[1])}
function identify(A,B,m,tol){
  const D=A.N/m,w=[A,B].map(C=>Array.from({length:m},(_,i)=>C.range(D*i,D*(i+1))));
  const gaps=w[0].map((x,i)=>gap(x,w[1][i]));
  const single=gaps.findIndex(x=>x>tol)+1;
  let nodes=0,maxBox=0;
  function cost(x,y,k){
    let z=0;
    for(let j=0;j<k;j++)z=Math.max(z,Math.abs(A.value(j*D+x)-B.value(j*D+y)));
    return z
  }
  function resolve(k){
    const queue=[[0,D,0,D,0]];
    box:for(let i=0;i<queue.length;i++){
      const [x,X,y,Y,d]=queue[i];
      maxBox=Math.max(maxBox,d);nodes++;
      if(d>78||nodes>125000)throw Error('两种起拍时刻过于接近边界');
      for(let j=k-1;j>=0;j--){
        let a=A.range(j*D+x,j*D+X),b=B.range(j*D+y,j*D+Y);
        if(gap(a,b)>tol)continue box;
      }
      const u=(x+X)/2,v=(y+Y)/2;
      if(cost(u,v,k)<=tol)return [u,v];
      if(X-x>=Y-y)queue.push([x,u,y,Y,d+1],[u,X,y,Y,d+1]);
      else queue.push([x,X,y,v,d+1],[x,X,v,Y,d+1]);
    }
    return null
  }
  const witnesses=[[0,0]];
  let prefix=0;
  for(let k=1;k<=m;k++){
    if(single===k){prefix=k;break}
    const [x,y]=witnesses.at(-1);
    let witness=cost(x,y,k)<=tol?[x,y]:resolve(k);
    if(!witness){prefix=k;break}
    witnesses.push(witness)
  }
  return {w,gaps,single,prefix,witnesses,nodes,maxBox,D,cost}
}

function readSeries(row,probe,unit,angle=0){
  if(!unit)return row.map(x=>x[probe]-72000000000);
  if(unit===2)return row.map(x=>x[6]);
  if(!angle)return row.map(x=>x[3]);
  const a=angle*Math.PI/180;
  return row.map(x=>Math.round(x[3]*Math.cos(a)+x[4]*Math.sin(a)))
}
function trial(pool,i,m=12,f=2,unit=0,err=1,angle=0){
  const pair=pool[i],probe=pair[0].c.probe,N=(pair[0].run.length-1)*2/3,D=N/m,e=D*f/4;
  if(!Number.isInteger(e)||!Number.isInteger(D))throw Error('快门不在网格上');
  const T=err*(unit?25e6:5e7);
  const curves=pair.map(z=>expose(readSeries(z.run,probe,unit,angle),e,N));
  const [A,B]=curves;
  const caught=capture(A,m,2*T),strong=capture(A,m,4*T);
  const later=curves.map(z=>capture(z,m,2*T,false));
  const diff=identify(A,B,m,2*T);
  return {N,m,f,i,unit,e,D,T,curves,caught,strong,later,diff}
}

module.exports={counts,duties,expose,capture,gap,identify,readSeries,trial};
