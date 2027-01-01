'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,pattern,foot,point,fields,widthPhase,designs,landmarks,specimen,chord,widest,conePlanes,coneInterval,contact,mesh,extents}=require('./sheet.js');
const write=process.argv.includes('--write');
function table(name,header,rows){
 const file=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,[header,...rows].map(r=>r.join(',')).join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length+1);assert.equal(old[0],header.join(','));
  for(const [i,v] of rows.entries()){
    const c=old[i+1].split(',');assert.equal(v.length,c.length);
    for(let j=0;j<v.length;j++)if(String(v[j])!==c[j])assert.ok(c[j]!==''&&typeof v[j]==='number'&&abs(v[j]-Number(c[j]))<1e-7,[name,i+1,j,v[j],c[j]].join(' '));
  }
 }
 console.log(name,rows.length);
}

// 三角面与手读折线做正投影。两者只对齐包围框中心和高度。扫描线保留横向分段，避免填掉开口。
function scanReference({path,w},n){
 return arr(n,i=>{
    let y=(i+.5)/n-.5,cut=[];
    for(let j=0;j<path.length;j++){
       let [x0,y0]=path[j],[x1,y1]=path[(j+1)%path.length];
       if((y0>y)!==(y1>y))cut.push(x0+(x1-x0)*(y-y0)/(y1-y0));
    }
    cut.sort((a,b)=>a-b);
    invariant(cut.length%2===0,'轮廓未闭合');
    return cut;
 });
}
function areaScore(P,k,cam,target,nx){
 const n=target.length;
 const list=arr(n,()=>[]),e=extents(P,k,cam,max(24,nx*2)),h=e.span[1],r=cam[0],u=cam[1];
 const X=dot(e.center,r),Y=e.a[1];
 function project(x,y,side){
    let q=point(P,x,y,k,side);
    return [(dot(q,r)-X)/h,(dot(q,u)-Y)*n/h];
 }
 function tri(a,b,c){
    if(a[1]>b[1]){let t=a;a=b;b=t}
    if(b[1]>c[1]){let t=c;c=b;b=t}
    if(a[1]>b[1]){let t=a;a=b;b=t}
    const i0=max(0,ceil(a[1]-.5)),i1=min(n,ceil(c[1]-.5));
    if(i0>=i1)return;
    let d=(c[0]-a[0])/(c[1]-a[1]);
    for(let i=i0;i<i1;i++){
       let v=i+.5,t=a[0]+d*(v-a[1]);
       let z=v<b[1]?a[0]+(b[0]-a[0])*(v-a[1])/(b[1]-a[1]):b[0]+(c[0]-b[0])*(v-b[1])/(c[1]-b[1]);
       list[i].push([min(t,z),max(t,z)]);
    }
 }
 for(let {x0,x1,kind}of P.pieces){
   let nX=max(2,ceil(nx*(x1-x0)));
   for(let side of [0,1]){
      if((side&&kind<0)||(!side&&kind>0))continue;
      const ny=side?max(5,ceil(nx*.5)):1;
      let prev;
      for(let j=0;j<=nX;j++){
         let x=x0+(x1-x0)*j/nX,[lo,hi]=P.bounds(x),y=limit(P.f(x),lo,hi);
         const a=side?y:lo,b=side?hi:y;
         const ys=arr(ny+1,l=>project(x,a+(b-a)*l/ny,side));
         if(j)for(let l=0;l<ny;l++){
            tri(prev[l],ys[l],ys[l+1]);tri(prev[l],ys[l+1],prev[l+1]);
         }
         prev=ys;
      }
   }
 }
 let all=0,observedArea=0,inBoth=0;
 for(let j=0;j<n;j++){
    const row=list[j].sort((v,w)=>v[0]-w[0]),q=target[j];
    for(let i=0;i<q.length;i+=2)observedArea+=q[i+1]-q[i];
    let hi=-Infinity;
    for(let [a,b]of row){
       if(b<=hi)continue;
       a=max(a,hi);all+=b-a;hi=b;
       for(let i=0;i<q.length;i+=2)inBoth+=max(0,min(b,q[i+1])-max(a,q[i]));
    }
 }
 return {overlap:inBoth/(all+observedArea-inBoth),coverage:inBoth/observedArea,purity:inBoth/all,width:e.span[0]/h};
}
function match(d,j,n=120,nx=54){
 const P=specimen(d),q=contact(P),s=[];
 for(let c=0;c<(!j?2:1);c++){
   const t=landmarks(j,!!c),cam=c?(d.alt||[82,8,0]):d.cam;
   let y=areaScore(P,d.k,frame(...cam),scanReference(t,n),nx);
   s.push([d.name,c,y.overlap,y.coverage,y.purity,y.width,t.w,d.k/q.k].map(a=>typeof a==='number'?+a.toFixed(9):a));
 }
 return s;
}
// 独立检查显示网格。任意两片三角形之间取边穿面、顶点到面和边到边距离的最小值。
// 只比较原片上横向相隔至少 0.40 的两块三角形，排除相邻三角形共边造成的零。
const sqLen=x=>dot(x,x);
function edgePoint(p,a,b){
 const e=sub(b,a),l=dot(e,e);
 const v=sub(p,a);
 return sqLen(sub(v,scale(e,l>1e-20?limit(dot(e,v)/l,0,1):0)));
}
function pointFace(p,[a,b,c]){
 const u=sub(b,a),v=sub(c,a),d=sub(p,a);
 const N=cross(u,v),n2=sqLen(N);
 if(n2>1e-25){
    const s=dot(cross(d,v),N),t=dot(cross(u,d),N);
    if(s>=0&&t>=0&&s+t<=n2)return dot(d,N)**2/n2;
 }
 return min(edgePoint(p,a,b),edgePoint(p,b,c),edgePoint(p,c,a));
}
function edgePierce(p,q,[a,b,c]){
 const e=sub(q,p),u=sub(b,a),v=sub(c,a),h=cross(e,v);
 const det=dot(u,h);
 if(abs(det)<1e-23)return false;
 const t=sub(p,a),x=dot(t,h)/det;if(x<0||x>1)return false;
 const m=cross(t,u),y=dot(e,m)/det;if(y<0||x+y>1)return false;
 const z=dot(v,m)/det;return z>=0&&z<=1;
}
function edgesApart(a,b,c,d){
 // 两条直线最近点若落在端点外，顶点对面已经处理。
 const p=sub(b,a),q=sub(d,c),r=sub(c,a);
 const N=cross(p,q),n=sqLen(N);
 if(n<1e-27)return Infinity;
 const x=dot(cross(r,q),N)/n,y=dot(cross(r,p),N)/n;
 if(x<0||x>1||y<0||y>1)return Infinity;
 return sqLen(sub(sub(scale(p,x),scale(q,y)),r));
}
function triDistance2(a,b){
 let d=Infinity;
 for(let j=0;j<3;j++){
    let i=(j+1)%3;
    if(edgePierce(a[j],a[i],b)||edgePierce(b[j],b[i],a))return 0;
    d=min(d,pointFace(a[j],b),pointFace(b[j],a));
    for(let l=0;l<3;l++)d=min(d,edgesApart(a[j],a[i],b[l],b[(l+1)%3]));
 }
 return d;
}
function meshSeparation(P,k,nx=60,align=false){
 const {data,idx}=mesh(P,nx,false,align);
 const vertices=arr(data.length/5,i=>point(P,data[i*5],data[i*5+1],k,!!data[i*5+2]));
 const triangles=arr(idx.length/3,j=>{
    const h=j*3,a=idx[h],b=idx[h+1],c=idx[h+2];
    const x=[data[a*5],data[b*5],data[c*5]],V=[vertices[a],vertices[b],vertices[c]];
    const mid=scale(add(add(V[0],V[1]),V[2]),1/3);
    const lo=arr(3,i=>min(V[0][i],V[1][i],V[2][i])),hi=arr(3,i=>max(V[0][i],V[1][i],V[2][i]));
    return {V,mid,lo,hi,r:min(...x),l:max(...x)};
 });
 function branch(T){
   let lo=[2,2,2],hi=[-2,-2,-2],l=Infinity,r=-Infinity;
   for(let t of T){
      l=min(l,t.l);r=max(r,t.r);
      for(let v of t.V)for(let j=0;j<3;j++){
          lo[j]=min(lo[j],v[j]);hi[j]=max(hi[j],v[j]);
      }
   }
   let a0=[Infinity,Infinity,Infinity],a1=a0.map(x=>-x);
   for(let t of T)for(let j=0;j<3;j++){a0[j]=min(a0[j],t.mid[j]);a1[j]=max(a1[j],t.mid[j])}
   const w=sub(a1,a0),size=max(...w);
   if(T.length<=5)return {lo,hi,l,r,size,T};
   let axis=w.indexOf(size);
   T.sort((a,b)=>a.mid[axis]-b.mid[axis]);
   const m=T.length>>1;
   return {lo,hi,l,r,size,A:branch(T.slice(0,m)),B:branch(T.slice(m))};
 }
 const root=branch(triangles);
 let best=Infinity,tests=0;
 function bound(a,b){
    if(b.r-a.l<.40)return Infinity;
    let d=0;
    for(let j=0;j<3;j++)d+=max(0,a.lo[j]-b.hi[j],b.lo[j]-a.hi[j])**2;
    return d;
 }
 function visit(a,b,lower){
    if(lower>=best||lower>.025**2)return;
    if(a.T&&b.T){
       for(let t of a.T)for(let u of b.T){
           const d=bound(t,u);
           if(d>=best||d>.025**2)continue;
           best=min(best,triDistance2(t.V,u.V));tests++;
       }
       return;
    }
    const cut=!!(b.T||(!a.T&&a.size>=b.size)),u=cut?a.A:a,v=cut?a.B:a,p=cut?b:b.A,q=cut?b:b.B;
    const d0=bound(u,p),d1=bound(v,q);
    if(d0<d1){visit(u,p,d0);visit(v,q,d1)}else{visit(v,q,d1);visit(u,p,d0)}
 }
 visit(root,root,0);
 invariant(best<=.025**2,'窄带内没有候选，请扩大搜索');
 return {triangles:triangles.length,tests,distance:sqrt(best)};
}
const qa=[];
const compare=[];
const gapCheck=[];
const extentsCheck=[];
const drafts=[{"name":"翻领","en":"Movement","A":4.3,"m":-0.116,"b":0.32,"tilt":0,"k":6.05,"cam":[0,9,0]},{"name":"起角","en":"Opening","A":1.5,"m":0.54,"b":0.39,"tilt":0,"k":1.8,"cam":[8,21,0]},{"name":"回湾","en":"Change","A":3.5,"m":-0.06,"b":0.04,"tilt":-5,"k":2.36,"cam":[-25,46,86]},{"name":"内卷","en":"Inner Spiral","A":2.18,"m":0.11,"b":0.28,"tilt":29,"k":4.3,"cam":[-20,4,-34]},{"name":"潮壳","en":"Ocean","A":3.4,"m":0.1,"b":0.18,"tilt":40,"k":4.25,"cam":[115,28,-50]}];
for(let [i,d]of designs.entries()){
 const P=specimen(d),c=contact(P);
 assert.equal(P.arcs.length,1);
 assert.equal(P.roots.length,2);
 const gap=norm(sub(point(P,c.l,c.y,c.k),point(P,c.r,c.y,c.k)));
 const e=P.roots.map(v=>P.uv(v.x,v.y).map(z=>limit(z+.5,0,1))).flat();
 assert.ok(gap<1e-10&&d.k<c.k);
 assert.ok(max(...P.uv(c.l,c.y).map(abs),...P.uv(c.r,c.y).map(abs))<.50000001);
 const segment=c.side==='cone'?0:(c.end-c.start)/max(abs(P.c),abs(P.d));
 const mark=c.side==='cone'?'外翻面两点':segment>1e-8?'两段边':'卷面两点';
 const rho=c.side==='cone'?c.B/c.k:1/c.k;
 qa.push([d.name,d.en||'对照',d.A,d.m,d.b,d.tilt,...e,d.k,c.k,c.l,c.r,c.y,rho,mark,segment,widest(P).k,gap]);
 if(i<5)for(let [tag,shape]of [['初样',drafts[i]],['定样',d]]){
    const values=match(shape,i,2048,220);
    for(let [,alt,...m]of values){
       const [a,b,w]=alt?(shape.alt||[82,8,0]):shape.cam;
       compare.push([d.name,alt?'侧面':'正面',tag,shape.A,shape.m,shape.b,shape.tilt,shape.k,a,b,w,...m]);
    }
 }
 let metric=0,normalError=0,curvatureError=0,flat=0,crease=0,angleError=0;
 for(let j=1;j<=4500;j++){
   const [x,y]=P.xy(.5*sin(331.593*j),.5*cos(0.773*j));
   const k=sin(j*.81731)*c.k,h=1e-6,top=y>P.f(x);
   flat=max(flat,norm(sub(point(P,x,y,0),[x,y,0])));
   if(abs(y-P.f(x))>h*20){
      const {normal,U,W,curvature,axis}=fields(P,x,y,k,top);
      const step=(a,b)=>scale(sub(point(P,x+h*a,y+h*b,k),point(P,x-h*a,y-h*b,k)),.5/h);
      const ex=step(1,0),ey=step(0,1);
      normalError=max(normalError,norm(sub(U,ex)),norm(sub(W,ey)),norm(sub(cross(ex,ey),normal)));
      metric=max(metric,abs(dot(U,W)),abs(norm(U)-1),abs(norm(W)-1),norm(sub(cross(U,W),normal)));
      const n=sign=>fields(P,x+h*sign*axis[0],y+h*sign*axis[1],k).normal;
      curvatureError=max(curvatureError,abs(-dot(scale(sub(n(1),n(-1)),.5/h),step(...axis))-curvature));
   }
   let [a,b]=P.arcs[0],s=a+(b-a)*j/4500;
   crease=max(crease,norm(sub(point(P,s,P.f(s),k,true),point(P,s,P.f(s),k,false))));
   const u=fields(P,s,P.f(s),k,true),v=fields(P,s,P.f(s),k,false);
   angleError=max(angleError,abs(atan2(dot(cross(v.normal,u.normal),unit(v.T)),dot(v.normal,u.normal))-u.angle));
 }
 assert.ok(max(metric,flat,crease,angleError)<1e-10&&normalError<1e-7&&curvatureError<1e-6);
 extentsCheck.push([d.name,metric,normalError,curvatureError,flat,crease,angleError]);
 for(let nx of [36,72,144,216])for(let f of [.998,1,1.002]){
    const {triangles,tests,distance}=meshSeparation(P,c.k*f,nx);
    if(f<1)assert.ok(distance>1e-4);
    if(f===1&&nx>=144)assert.ok(distance<1e-4);
    const v=f===1?meshSeparation(P,c.k,nx,true):null;
    if(v)assert.ok(v.distance<1.5e-7);
    gapCheck.push([d.name,nx,triangles,f,distance,v?.triangles??'',v?.distance??'']);
 }
 console.log(d.name,c.k,extentsCheck.at(-1).slice(1).map(v=>v.toExponential(2)).join(' '),gapCheck.slice(-3).map(v=>v[4].toExponential(4)).join(' '));
}
table('弧线与首次接触',['样片','参考名','A','m','b','转角度','起点U','起点V','终点U','终点V','作品k','首触k','左x','右x','y','柱轴距离','首次相遇','每边接触长度','仅算圆柱的首触k','两点位置残差'],qa);
table('轮廓对照',['样片','朝向','版本','A','m','b','转角度','作品k','方位度','俯仰度','滚转度','交并比','参考轮廓覆盖比例','模型轮廓在内比例','模型宽高比','参考宽高比','作品k除以首触k'],compare);
table('几何核验',['样片','解析度量及法向残差','有限差分切向法向误差','主曲率差分误差','平展残差','弧线拼合残差','折角弧度误差'],extentsCheck);
table('网格相距',['样片','每边基准分段','三角面含退化','k除以首触k','横距至少四成宽的面片间距','补列后三角数','补列后面片间距'],gapCheck);
function checkContactRandom(iter=2500){
 let groups=[0,0],far=0,base=0,hi=0,overs=0,widestError=0,wHit=null;
 let seed=38712345,rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 for(let i=0;i<iter;i++){
   const P=pattern(.32+rand()*8,1.8*rand()-.9,1.12*rand()-.6,rand()*90-45);
   if(!P.arcs.length)continue;
   let e=contact(P),D=widest(P);
   let {k,l,r,y}=e;
   far=max(far,norm(sub(point(P,l,y,k),point(P,r,y,k))));
   base=max(base,...P.uv(l,y).map(abs),...P.uv(r,y).map(abs));
   hi=max(hi,e.j||0);
   groups[+(e.side==='cone')]++;
   for(let t=0;t<130;t++){
      const h=(2*rand()-1)*P.r;
      if(h>P.b)continue;
      const a=chord(P,h);if(!a)continue;
      if(widestError<a.width-D.width){widestError=a.width-D.width;wHit={A:P.A,m:P.m,b:P.b,tilt:P.tilt,h,a,D}}
   }
   if(P.r<=abs(P.m))continue;
   for(let j=1;PI*j<=(P.r-abs(P.m))*k;j++){
       const pol=conePlanes(P,j);
       for(let t=0;t<111;t++){
          let q=PI*j/k*(1+1e-5)+(P.r-abs(P.m)-PI*j/k)*rand();
          if(coneInterval(pol,q))overs++;
       }
   }
 }
 return {groups,far,base,overs,hi,widestError,wHit};
}
const randomTest=checkContactRandom(12000);
assert.equal(randomTest.overs,0);assert.deepEqual(randomTest.groups,[9205,822]);
assert.ok(randomTest.far<1e-10&&randomTest.base<.5000001&&randomTest.widestError<1e-10);
console.log('随机方片',randomTest.groups,randomTest.far,randomTest.base,randomTest.widestError);
