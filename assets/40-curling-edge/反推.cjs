'use strict';
// 按画廊点击放大后的第九张作品，位置以视口左上角为原点，向下为正。
// 所有点为手描或对遮挡处的补线，轴线与材料形状是估计。
const {designs,sector,basis,v:{dp,dm,dp2,un,ds,rot,arr,add,scale,dot,unit,cross,ln,norm,sub,toP,of2,dir,cp,xy,flipSide,PI,rad,clamp}}=require('./fold.cjs');
const {abs,cos,sin,min,max,atan2,asin}=Math;
function invariant(ok,label){if(!ok)throw Error(label)}
const outline=[[705,299],[763,345],[819,396],[875,453],[910,496],[973,580],[941,600],[899,628],[866,649],[840,660],[823,662],[837,649],[845,636],[851,621],[853,595],[798,596],[746,591],[714,638],[675,680],[634,719],[633,737],[627,743],[568,769],[498,560],[500,552],[514,539],[565,493],[596,463],[642,411],[669,379],[686,346]];
const internal=[[[498,556],[499,561],[510,565],[530,567],[564,566],[602,562],[634,718]],[[853,595],[884,593],[916,588]],[[884,454],[904,484],[917,517],[923,554],[920,583],[914,603],[895,630]]];
const opt=[{"a":0.29,"b":0.37,"g":0.66,"tilt":0.48,"twist":-0.81,"d0":[63,36]},{"a":0.29,"b":0.37,"g":1.23,"tilt":-0.28,"twist":0,"d0":[68,55]},{"a":0.29,"b":0.37,"g":1.23,"tilt":-0.28,"twist":0,"d0":[68,36]}];
function measure(mode){
 // 左片两端相同。右片允许在上方或下方轮廓处与视线相切。
 const rv=mode===1?[[-159,83],[-89,296],[316,107],[236,156]]:[[-159,83],[-89,296],[218,-20],[316,107]];
const railA=[rv[0],rv[2]],railB=[rv[1],rv[3]];
const xu=railB.map((x,i)=>un(dm(x,railA[i]))),yn=xu.map((v,i)=>ds(rot(v),i===0?-1:1));
for(let i=0;i<2;i++)if(dp2(railA[i],yn[i])>0)yn[i]=ds(yn[i],-1);
const zbase=yn.map((v,i)=>-dp2(railA[i],v));
const span=(i,v)=>dp2(v,yn[i])+zbase[i];

const O9=[657,473];
const sample9=(...P)=>P.map(v=>dm(v,O9));
const war=[[...sample9([746,591],[739,604],[722,627],[704,649],[677,679],[650,704],[628,724],[597,750],[568,769])],
sample9([498,556],[500,551],[521,532],[565,493],[598,460],[643,410],[670,378],[686,346],[705,299]),
sample9([705,299],[763,345],[819,396],[875,453]),
sample9([973,580],[957,582],[935,586],[916,588],[888,592],[856,595],[821,596],[797,596],[768,593],[746,591])];
const outer=[
  sample9([568,769],[588,760],[620,746],[628,742],[633,739],[634,733],[634,717],[629,685],[619,640],[611,603],[602,562],[576,565],[542,567],[519,567],[506,564],[500,561],[498,556]),
  sample9([875,453],[887,467],[901,489],[917,521],[923,551],[920,581],[918,587],[897,589],[871,591],[853,592],[852,613],[849,625],[843,638],[835,651],[823,662],[839,660],[850,657],[867,648],[894,630],[919,613],[952,592],[973,580])];

if(mode===1){
 war[2]=sample9([705,299],[763,345],[819,396],[875,453],[909,495],[943,539],[959,560],[973,580]);
 war[3]=sample9([893,629],[906,613],[912,601],[916,588],[888,592],[856,595],[821,596],[797,596],[768,593],[746,591]);
 outer[1]=  sample9([973,580],[955,559],[930,531],[910,511],[894,500],[878,495],[866,497],[859,504],[854,523],[851,545],[853,576],[853,595],[852,613],[849,625],[843,638],[835,651],[823,662],[839,660],[850,657],[867,648],[893,629]);
}
function planeParam(H,i,d0){
 const {X,Y,N}=H.planes[i],w=xu[i],n=yn[i];
 const l=[w[0],w[1],-dp2(N,w)/N[2]],T=unit(l);
 const S=[-n[0],-n[1],0];
 let K=cross(T,S);if(K[2]<0)K=scale(K,-1);
 const angle=atan2(-dot(S,N),dot(K,N)),sign=i===0||mode===2?1:-1;
 const M=toP(S,K,cos(angle),sin(angle)),Z=toP(K,S,cos(angle),-sin(angle));
 const t=[dot(T,X),dot(T,Y)],m=[dot(M,X),dot(M,Y)];
 const radius=d0/(1-sign*sin(angle));
 const orig=ds(m,(zbase[i]-d0)/cos(angle)),base=of2(orig,X,Y);
 const tg=dp2(T,w),kg=dp2(K,w);
 return {i,w,n,T,M,S,K,Z,sign,angle,t,m,radius,d0,orig,base,tg,kg};
}
function lift(p,v,back=false){
 const {i,angle,d0,radius:r,sign,w,n,t,m,base,orig}=p;
 const d=max(0,span(i,v)),c=1-min(d/r,1);
 const ang=back?PI-asin(c):asin(c);
 let l=back?max(d-r,0):0;
 let a=sign*ang;
 if(!back&&d>r)a=sign*asin(clamp(1-d/r,-1,1));
 const u=r*(sign*(a-angle))+l;
 const z=r*sign*(cos(angle)-cos(a));
 const h=(dp2(w,v)-dp2(w,base)-z*p.kg)/p.tg;
 return dp(dp(orig,ds(t,h)),ds(m,u));
}
function spine(d){
 const H=basis(d.a,d.b,d.g,d.tilt,d.twist||0,d.flip||1);
 H.plan=[0,1].map(i=>planeParam(H,i,d.d0[i]));
 return H;
}

function divide(P,scalar){
 const U=[P[0]],V=[],h=scalar(P[0]);
 let b=false;
 for(let j=1;j<P.length;j++){
   let v=scalar(P[j]),u=scalar(P[j-1]);
   if(u*v<0||u*v===0&&abs(v)<1e-12){
     let x=xy(P[j-1],P[j],u/(u-v));U.push(x);V.push(x);b=true;
   }
   if(abs(v)>1e-12)(b?V:U).push(P[j]);
 }
 invariant(V.length,'没有经过连接线');
 return [U,V];
}
function polarAt(v,H,j){
 const {a,b,g,h}=H.o,{X,Y,rays}=H.planes[j];
 const d=(x,y)=>cp(x,y)*(j?-1:1);

 if(d(rays[1],v)>=-1e-9&&d(v,rays[2])>=-1e-9){
    let k=cp(X,Y);
    return [cp(v,Y)/k,cp(X,v)/k]
 }

 let l=0,r=PI,p;
 const evalAt=s=>s<a?H.planes[j].F(sector(a,s,(s-a)*g/a).L1):s>PI-b?H.planes[j].F(sector(PI-b,s,(s+b-PI)*h/b).L1):of2(dir(s),X,Y);
 for(let i=0;i<53;i++){
    let s=(l+r)/2;
    p=evalAt(s);
    if(d(p,v)>0)l=s;else r=s;
 }
 p=evalAt(l);
 return ds(dir(l),dp2(v,p)/dp2(p,p));
}
function flipSide(x,i){return [x[0],i?-x[1]:x[1]]}
function makeCut(d,edges={war,outer}){
 const H=spine(d),sides=[];
 for(let i=0;i<2;i++){
   let p=H.plan[i];
   let [x,u]=divide(edges.war[2*i],v=>span(i,v)-p.d0),[v,y]=divide(edges.war[2*i+1],v=>span(i,v)-p.d0);
   const unfold=P=>{const j=cp(H.U,P)>=-1e-9?0:1; return flipSide(polarAt(P,H,j),j)};const big=X=>flipSide(X,i);
   const first=x.map(P=>unfold(P)),last=y.map(P=>unfold(P));
   const mid=[...u.slice(0,-1).map(P=>lift(p,P)),...edges.outer[i].map(P=>lift(p,P,true)),...v.slice(1).map(P=>lift(p,P))];
   const chart=mid.map(x=>[dp2(dm(x,p.orig),p.t),dp2(dm(x,p.orig),p.m)]);
   const ext=mid.map(big);
   const s0=norm(sub([...first.at(-1),0],[...ext[0],0])),s1=ln(dm(last[0],ext.at(-1)));
   invariant(max(s0,s1)<1e-6,'交线未在相切面内 '+[s0,s1]);
   sides.push({first,ext,last,chart,p,mid,stops:[u.length-1,u.length+edges.outer[i].length-2]});
 }
 const inner=sides.flatMap(S=>[...S.first,...S.last.slice(0,-1)]);
 const shape=sides.flatMap(S=>[...S.first,...S.ext.slice(1,-1),...S.last.slice(0,-1)]);
 return {H,sides,inner,shape};
}

function monotone(values,gap=0){
 let bins=[];
 for(let j=0;j<values.length;j++){
   let g={s:j,t:j,m:values[j]-j*gap,n:1};
   while(bins.length&&g.m<bins.at(-1).m){let a=bins.pop();g={s:a.s,t:g.t,m:(a.n*a.m+g.n*g.m)/(a.n+g.n),n:a.n+g.n}}
   bins.push(g);
 }
 return bins.flatMap(r=>arr(r.n,i=>r.m+gap*(r.s+i)))
}
function fixArms(K,eps=.10*rad,hid=true){
 for(let i=0;i<2;i++){
   const c=K.sides[i],p=c.p;
   if(hid&&i===1){
      const omit=8;
      c.ext.splice(c.stops[0]+1,omit);
      c.stops[1]-=omit;
   }
   const ang=c.ext.map(x=>atan2(x[1],x[0]));
   let theta=monotone(ang,eps);
   c.change=[];
   c.ext=c.ext.map((v,j)=>{
      let x=ds(dir(theta[j]),ln(v));
      c.change.push(ln(dm(x,v)));return x
   });
   c.mid=c.ext.map(x=>flipSide(x,i));
   c.chart=c.mid.map(x=>[dp2(dm(x,p.orig),p.t),dp2(dm(x,p.orig),p.m)]);
 }
 K.shape=K.sides.flatMap(S=>[...S.first,...S.ext.slice(1,-1),...S.last.slice(0,-1)]);
 return K;
}

function freeze(K,d,name,from=''){
 const round=x=>+x.toFixed(6),side=K.sides,ans=[];
 for(let s=0;s<2;s++){
    let x=side[s],p=x.p;
    ans.push({join:K.shape.indexOf(x.first.at(-1)),end:K.shape.indexOf(x.last[0]),
       radius:round(p.radius),direction:p.sign,stop:round(p.arc??p.radius*(PI-p.angle*p.sign))})
 }
 return {name,from,axis:d.axis||[89,118],a:d.a,b:d.b,g:d.g,tilt:d.tilt,twist:d.twist||0,flip:d.flip||1,
    points:K.shape.map(x=>x.map(round)),arms:ans};
}
const d=opt[mode];let K=makeCut(d);
if(mode===0)K=fixArms(K,.05*rad);
return freeze(K,d,designs[mode].name,'9');
}

function uncut({x=160,L=440,top=360,bottom=340,a=.29,b=.37,g=.66,tilt=.48,twist=-.81,axis=[89,118],offset=[165,185],slope=[.18,.1],radius=[90,105],direction=[1,-1],cap=[136,134],name='整纸'}={}){
 const decimal=x=>+x.toFixed(6);
 const seam=(i,q)=>decimal((i?-1:1)*(offset[i]+slope[i]*q));
 const points=[[x,0],[x,seam(0,x)],[x,top],[x-L,top],[x-L,seam(0,x-L)],[x-L,seam(1,x-L)],[x-L,-bottom],[x,-bottom],[x,seam(1,x)]];
 const arms=arr(2,i=>({join:i*4+1,end:i*4+4,radius:radius[i],direction:direction[i],stop:decimal(cap[i]*rad*radius[i])}));
 return {name,from:'',axis,a,b,g,tilt,twist,flip:1,points,arms};
}
const rects=[{},{"x":220,"top":220,"bottom":220,"offset":[126,113],"slope":[0.03,0.03],"radius":[38,44],"cap":[146,153],"g":0.94,"tilt":-0.36,"twist":0.3},{"x":216,"top":220,"bottom":220,"offset":[136,127],"slope":[0.145,-0.15],"radius":[34,34],"cap":[158,149],"g":0.98,"tilt":-0.85,"twist":0.25,"axis":[0,1]},{"x":220,"top":220,"bottom":220,"offset":[141,125],"slope":[0.21,0.018],"radius":[42,40],"direction":[1,1],"cap":[171,168],"g":1.12,"tilt":0.72,"twist":-0.24,"axis":[0,1]},{"x":215,"top":220,"bottom":220,"offset":[129,125],"slope":[-0.2,0.04],"radius":[37,52],"direction":[1,-1],"cap":[165,130],"g":0.78,"tilt":-0.43,"twist":-0.88,"axis":[1,2]},{"x":210,"top":220,"bottom":220,"offset":[139,132],"slope":[0.16,-0.18],"radius":[30,34],"direction":[1,-1],"cap":[168,158],"g":1.12,"tilt":-1.07,"twist":-0.55,"axis":[1,2]},{"x":74,"L":440,"top":420,"bottom":430,"offset":[122,174],"slope":[-0.3,-0.02],"radius":[94,92],"direction":[1,-1],"cap":[158,150],"g":1.02,"tilt":0.66,"twist":-0.47,"axis":[0,1]},{"x":368,"L":440,"top":330,"bottom":356,"offset":[113,124],"slope":[0.17,0.23],"radius":[83,76],"direction":[-1,-1],"cap":[159,156],"g":0.9,"tilt":-0.71,"twist":0.16,"axis":[0,1]},{"x":150,"L":370,"top":340,"bottom":600,"offset":[132,163],"slope":[0.05,0.22],"radius":[81,117],"direction":[-1,1],"cap":[151,167],"g":1.24,"tilt":-0.37,"twist":0.13,"axis":[0,1]}];
if(require.main===module){
 const assert=require('node:assert/strict');
 for(let j=0;j<3+rects.length;j++){
    const d=j<3?measure(j):uncut({...rects[j-3],name:designs[j].name});
    for(let k of Object.keys(d))assert.deepStrictEqual(d[k],designs[j][k],d.name+' · '+k);
    console.log(d.name,d.points.length,'个纸边点与定稿一致');
 }
}
module.exports={outline,internal,measure,uncut};
