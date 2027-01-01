'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,acos,asin,log,tan,sign,mixed,mix,wrap,clip01,smooth,softer,I,step,turn,band,normProfile,magnitude,half,ray,pair,openHalf,pattern,prepared,boundary,material,stableEnd,precursor,blendBand,prepare,motion,nodes,weights,radialGrid,integra,bending,outlineArea,designs}=require('./paper.cjs');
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
const traces={"1":{"tip":[720,500],"ends":[[562,774]],"out":[[605,312],[631,362],[681,438],[722,498],[784,380],[789,376],[796,375],[827,375],[812,415],[840,458],[866,509],[881,558],[883,592],[876,635],[859,674],[836,706],[814,724],[784,734],[731,742],[723,730],[563,774],[520,595],[519,558],[529,517],[551,470],[587,411],[609,382],[617,362],[616,345]],"line":[[[811,415],[790,462],[770,527],[759,588],[749,671],[744,712],[738,724],[723,730]],[[721,498],[656,606],[599,702],[563,774]]]},"2":{"tip":[619,382],"ends":[],"out":[[540,762],[536,654],[534,539],[537,477],[534,388],[600,336],[627,326],[589,367],[593,378],[602,389],[614,395],[616,380],[621,380],[626,392],[656,396],[677,396],[705,388],[756,365],[792,355],[840,350],[876,350],[924,354],[927,425],[923,489],[913,613],[916,727],[837,716],[740,707],[701,703],[656,703],[623,708],[596,721]],"line":[[[538,477],[553,431],[569,397],[589,367]],[[569,397],[615,399]]]},"3":{"tip":[722,538],"ends":[],"out":[[336,513],[806,370],[922,478],[938,503],[1001,478],[1063,441],[1022,495],[786,716],[401,659],[401,557],[427,557],[421,539],[401,518],[379,511]],"line":[[[336,513],[500,470],[618,453],[679,450],[766,458],[826,477],[905,514]],[[401,557],[569,559],[683,553],[794,539],[875,523],[938,503]]]},"6":{"tip":[678,467],"ends":[[459,730]],"out":[[436,449],[469,448],[510,451],[650,463],[678,467],[736,502],[756,515],[767,531],[772,558],[773,587],[767,713],[710,705],[622,697],[589,696],[544,702],[508,715],[459,730],[483,621],[488,589],[488,558],[480,513],[464,473],[456,461]],"line":[]},"7":{"tip":[693,367],"ends":[[536,762],[891,722]],"out":[[493,357],[584,349],[658,343],[710,340],[788,339],[893,340],[885,437],[882,539],[883,638],[891,722],[836,717],[773,714],[718,715],[663,721],[614,732],[569,747],[536,762],[526,648],[514,546]],"line":[]},"8":{"tip":[683,459],"ends":[[754,592]],"out":[[561,628],[566,609],[576,594],[683,459],[764,436],[781,431],[796,430],[816,431],[848,440],[827,468],[799,517],[754,592],[761,618],[764,652],[747,636],[726,622],[700,611],[669,605],[640,603],[608,606],[581,614]],"line":[[[577,594],[596,585],[621,581],[650,580],[682,582],[719,587],[754,593]],[[762,436],[746,448],[734,463],[725,483],[722,508],[725,531],[736,558],[754,590]]]},"9":{"tip":[657,473],"ends":[[746,591]],"out":[[705,299],[763,345],[819,396],[875,453],[910,496],[973,580],[941,600],[899,628],[866,649],[840,660],[823,662],[837,649],[845,636],[851,621],[853,595],[798,596],[746,591],[714,638],[675,680],[634,719],[633,737],[627,743],[568,769],[498,560],[500,552],[514,539],[565,493],[596,463],[642,411],[669,379],[686,346]],"line":[[[498,556],[499,561],[510,565],[530,567],[564,566],[602,562],[634,718]],[[853,595],[884,593],[916,588]],[[884,454],[904,484],[917,517],[923,554],[920,583],[914,603],[895,630]]]},"41":{"tip":[766,412],"ends":[[929,557]],"out":[[661,692],[665,610],[670,551],[682,499],[703,450],[737,396],[771,349],[794,338],[818,330],[839,329],[860,333],[886,345],[930,374],[1062,469],[1016,510],[975,540],[955,550],[929,557],[950,578],[970,603],[983,628],[1000,674],[1012,716],[966,700],[925,689],[882,681],[843,678],[794,677],[741,681]],"line":[[[766,412],[815,458],[858,503],[929,557]]]},"44":{"tip":[437,467],"ends":[],"out":[[364,696],[355,624],[347,582],[336,532],[338,527],[429,470],[437,467],[558,454],[646,442],[678,441],[659,445],[648,455],[636,482],[630,508],[631,543],[640,605],[662,692],[580,705],[510,712],[476,713],[417,707]],"line":[[[337,527],[350,534],[375,558],[440,524],[502,489],[565,463],[611,451],[678,440]]]}};
// 另采样内外等距线拐点附近的小圆心。只有经独立距离检验的圆会进入最终证明。
function enrich(p,h,A,B){
 const D=sign(p.reduce((s,v,j)=>s+v[0]*p[(j+1)%p.length][1]-v[1]*p[(j+1)%p.length][0],0));
 const sides=p.map(([x,y],j)=>{
   let [u,v]=p[(j+1)%p.length],L=D*hypot(u-x,v-y),a=(y-v)/L,b=(u-x)/L;
   return [a,b,a*x+b*y];
 });
 const trial=(x,y)=>{
    const d=clearance(p,x,y);
    if(abs(d)>h+2e-6)(d>0?A:B).push([x,y,abs(d)-h])
 };
 for(let r of [h+1e-5,h+.01,h+.4,h+2,h+5,h+10,h+22,h+42])for(let t of [-r,r]){
   for(let i=0;i<sides.length;i++)for(let j=i+1;j<sides.length;j++){
      let [a,b,c]=sides[i],[u,v,w]=sides[j],det=a*v-u*b;
      if(abs(det)<.001)continue;
      let x=((c+t)*v-(w+t)*b)/det,y=((w+t)*a-(c+t)*u)/det;
      if(abs(abs(clearance(p,x,y))-r)<1e-6)trial(x,y)
   }
 }
}
function bounds(poly){
 const x=poly.map(a=>a[0]),y=poly.map(a=>a[1]);
 return [min(...x),min(...y),max(...x),max(...y)];
}
function clearance(p,x,y){
 let f=false,v=Infinity;
 for(let j=0;j<p.length;j++){
    const [a,b]=p[j],[c,d]=p[(j+1)%p.length],u=c-a,w=d-b;
    if((b>y)!=(d>y)&&x<(y-b)*u/w+a)f=!f;
    const t=limit(((x-a)*u+(y-b)*w)/(u*u+w*w),0,1);
    v=min(v,(x-a-t*u)**2+(y-b-t*w)**2);
 }
 return (f?1:-1)*sqrt(v);
}
function clouds(poly,h,stride=2){
 const [L,B,R,T]=bounds(poly);
 const inside=[],outside=[];
 for(let x=L-stride;x<R+stride;x+=stride)for(let y=B-stride;y<T+stride;y+=stride){
   const z=clearance(poly,x,y);
   if(abs(z)>h)(z>0?inside:outside).push([x,y,abs(z)-h])
 }
 function reduce(a){
    let b=[];
    a.sort((v,w)=>w[2]-v[2]);
    for(let [x,y,d] of a){
       if(b.every(([X,Y,D])=>(X-x)**2+(Y-y)**2>(D-d+.46*stride)**2))b.push([x,y,d]);
    }
    return b;
 }
 return [reduce(inside),reduce(outside)]
}
function witness(W,E,x,y){
 let best=0,A=null;
 for(let f of W){
    const u=f[0]-x,v=f[1]-y,d=u*u+v*v;
    if(d<f[2]*f[2])continue;
    const a=d-f[2]*f[2];
    for(let e of E){
       let px=e[0]-x,py=e[1]-y,b=px*u+py*v;
       if(b<=0)continue;
       const r=px*v-py*u;
       // max_t e[2]+t*f[2] - |(px,py)-t(u,v)|,  0<=t<=1
       const z=f[2]/sqrt(max(1e-10,a)),t=limit((b+abs(r)*z)/d,0,1);
       if(t===1)continue;
       let score=e[2]+t*f[2]-sqrt((px-t*u)**2+(py-t*v)**2);
       if(score>0&&score>(1-t)*best){
          best=score/(1-t);
          A=[f[0],f[1],e[0],e[1],t];
       }
    }
 }
 return [best,A]
}
function forbid(poly,h,stride=2,depth=12,region=null){
 const [L,B,R,T]=bounds(poly);
 const [W,E]=clouds(poly,h,stride);
 enrich(poly,h,W,E);let pivot=null,leaves=[],count=0;
 function run(l,b,r,t,i,code='p'){
   const x=.5*(l+r),y=.5*(b+t),s=.5*hypot(r-l,t-b);count++;
   if(clearance(poly,x,y)+s< -h){leaves.push([code,'外',...[0,0,0,0,0,0,0]]);return true}
   const [gap,result]=witness(W,E,x,y);
   if(gap>s+1e-6){let [u,v,p,q,t0]=result.map(a=>+a.toFixed(9));let r1=floor(1e7*(clearance(poly,u,v)-h))/1e7,r2=floor(1e7*(-clearance(poly,p,q)-h))/1e7;leaves.push([code,'截',u,v,r1,p,q,r2,t0]);return true}
   if(i===depth){pivot=[x,y];return false}
   return run(l,b,x,y,i+1,code+0)&&run(x,b,r,y,i+1,code+1)&&run(l,y,x,t,i+1,code+2)&&run(x,y,r,t,i+1,code+3);
 }
 let yes=run(...(region||[L-h,B-h,R+h,T+h]),0);
 return {yes,count,pivot,inside:W.length,outside:E.length,leaves}
}
const r7=traces[7];
function align(half){
 let q=prepare(half),b=openHalf(q,1);
 const u=r7.ends.map(([a,v])=>atan2(v-r7.tip[1],a-r7.tip[0]));
 let beta=q.beta*rad*.5,sweep=(u[0]-u[1])*.5;
 const view=asin(1/(tan(beta)*tan(sweep)));
 if(!Number.isFinite(view))return null;
 // 相机绕画面中心旋转，正确对齐两条斜线。X 正向是右下角。
 const cam=[0,view/rad,(u[1]+sweep-PI/2)/rad];
 const M=frame(...cam);
 return {q,b,cam,M};
}

function cornerPic(beta=143,w1=.86,w2=.22,n=56){
 const f={beta,bands:[[(1-w1)/2,(1+w1)/2],[(1-w2)/2,(1+w2)/2]],phi:0};
 const a=align(f),{b,cam,M}=a,v=traces[7],o=v.tip;
 function cast(p,j){
    let x=p[0]-o[0],y=p[1]-o[1],h=j===2?b.minus:b.plus,r=h.side;
    let angle=atan2(y,x),right=atan2(355,198),left=atan2(395,-157);
    if(j!==2&&angle>right+.00001)angle-=tau;
    if(j===2&&angle<right-.00001)angle+=tau;
    let lo=0,hi=PI;
    for(let i=0;i<44;i++){
       let s=(lo+hi)/2,z=ray(h,s).u,k=atan2(-dot(M[1],z),dot(M[0],z));
       if(j===2){if(k<right-.00001)k+=tau;if(k<angle)lo=s;else hi=s}
       else {if(k>right+.00001)k-=tau;if(k>angle)lo=s;else hi=s}
    }
    let s=(lo+hi)/2;
    if(s<1e-7)s=0;
    if(s>PI-1e-7)s=PI;
    let z=ray(h,s).u,R=hypot(x,y)/hypot(dot(M[0],z),dot(M[1],z));
    const err=hypot(x-R*dot(M[0],z),y+R*dot(M[1],z));
    if(err>1e-6)throw Error([err,p,j,s,angle]);
    return [R*cos(s),R*sin(s)*r];
 }
 let desired=[
  [[493,357],[664,340],[703,339],[893,340]],
  [[893,340],[882,467],[876,603],[891,722]],
  [[891,722],[747,704],[639,717],[536,762]],
  [[536,762],[522,634],[502,476],[493,357]]];
 let pts=desired.flatMap((c,j)=>arr(n,i=>{
    let v=i/n,u=1-v;
    let p=arr(2,k=>c[0][k]*u**3+3*u*u*v*c[1][k]+3*u*v*v*c[2][k]+v**3*c[3][k]);
    return cast(p,j);
 }));
 let l=pts[2*n][0]-pts[3*n][0];
 let cut=pts.map(v=>v.map(x=>+((x/l).toFixed(6))));
 return {id:'C'+beta,i:7,design:{...f,cam,cut,flip:true}};
}

function polar(n,T=0){
 const C=arr(n,i=>cos((i+T)*tau/n)),S=arr(n,i=>sin((i+T)*tau/n));
 function radii(poly,ox,oy){
    const g=new Float64Array(n);
    let [x,y]=poly.at(-1);x-=ox;y-=oy;
    let a=(atan2(y,x)*n/tau)-T;
    for(let [x1,y1] of poly){
       x1-=ox;y1-=oy;
       let b=atan2(y1,x1)*n/tau-T,d=x*y1-y*x1;
       if(abs(d)>1e-15){
          let c=b-a;
          if(c>n*.5)c-=n;else if(c< -n*.5)c+=n;
          let m=ceil(min(a,a+c)),M=floor(max(a,a+c));
          let X=y1-y,Y=x-x1;
          for(let i=m;i<=M;i++){
             let j=(i+2*n)%n;
             if(!Number.isInteger(j))continue;
             const u=d/(X*C[j]+Y*S[j]);
             if(u>g[j])g[j]=u;
          }
       }
       x=x1;y=y1;a=b;
    }
    return g;
 }
 return radii;
}

function projectEdge(g,n){
 const b=motion(g,1),cam=frame(...g.cam);
 const cast=u=>[dot(cam[0],u),-dot(cam[1],u)];
 const ends=[b.plus.U0,b.plus.U1].map((u,i)=>cast(scale(u,g.reach[i].R)));
 const path=[];
 for(let h of [b.plus,b.minus]){
    let knots=[...g.angles.filter(z=>z*h.side>0).map(abs),...h.segments.map(z=>z.a),...arr(n,i=>i*PI/n)];
    knots.sort((a,b)=>a-b);
    let out=knots.filter((a,i)=>a<PI-1e-11&&(!i||a-knots[i-1]>1e-10)).map(a=>cast(scale(ray(h,a).u,g.edge(h.side*a).R)));
    if(h.side<0)out.reverse();
    if(h.side<0)path.push(ends[1]);
    path.push(...out);
 }
 return {path,ends};
}
function aligned(g,r,n=1200){
 const {path,ends}=projectEdge(g,n),[x,y]=r.tip;
 const f=polar(n*24,.57232),p=f(r.out,x,y),q=f(path,0,0);
 let a=0,b=0;
 for(let i=0;i<q.length;i++){a+=p[i]*q[i];b+=q[i]*q[i]}
 const k=a/b,cast=([u,v])=>[x+k*u,y+k*v];
 let dev=[];
 for(let [u,v]of r.ends){
   const d=ends.map(([x1,y1])=>{
      let h=limit(((u-x)*x1+(v-y)*y1)/(k*(x1*x1+y1*y1)),0,1);
      const gap=hypot(u-x-h*k*x1,v-y-h*k*y1);
      return [gap,hypot(u-x-k*x1,v-y-k*y1)];
   });
   dev.push([min(d[0][0],d[1][0]),min(d[0][1],d[1][1])]);
 }
 return {path:path.map(cast),ends:ends.map(cast),k,dev};
}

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
function scanFit(r,image,n){
 const [l,b,u,d]=bounds([...r.out,...image.path]),L=d-b;
 const T=([x,y])=>[(x-l)/L,(y-b)/L-.5];
 const target=scanReference({path:r.out.map(T)},n);
 const list=arr(n,()=>[]);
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

 const scaleXY=v=>{const [x,y]=T(v);return [x,(y+.5)*n]};
 const P=image.path.map(scaleXY),O=scaleXY(r.tip);
 for(let j=0;j<P.length;j++)tri(O,P[j],P[(j+1)%P.length]);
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
 return {overlap:inBoth/(all+observedArea-inBoth),coverage:inBoth/observedArea,purity:inBoth/all,n};
}

// 外轮廓可能有凹入，一根射线上手描的纸可以有好几段。模型在一根射线上总是连续的。
function spokeFit(r,path,n){
 let [x,y]=r.tip,model=polar(n,.57232)(path,x,y);
 let body=0,modelArea=0,common=0;
 const Q=r.out.map(([u,v])=>[u-x,v-y]);
 for(let j=0;j<n;j++){
   let a=(j+.57232)*tau/n,u=cos(a),v=sin(a);
   let radius=model[j],t=radius*radius;
   let D=[];
   modelArea+=t;
   let [p,q]=Q.at(-1);
   for(let [b,d] of Q){
      let c=u*q-v*p,e=u*d-v*b;
      if((c>0)!==(e>0)){
         let z=(p*d-q*b)/(e-c);
         if(z>0)D.push(z*z);
      }
      p=b;q=d;
   }
   D.sort((x,y)=>y-x);
   for(let i=0;i<D.length;i+=2){
       const z=D[i+1]||0;
       body+=D[i]-z;common+=min(t,D[i])-min(t,z);
   }
 }
 return {overlap:common/(body+modelArea-common),coverage:common/body,purity:common/modelArea,n};
}

table('手描轮廓',['编号','序','横坐标','纵坐标'],Object.entries(traces).flatMap(([i,r])=>r.out.map((p,j)=>[i,j+1,...p])));
table('手描参照',['编号','类型','组','序','横坐标','纵坐标'],Object.entries(traces).flatMap(([i,r])=>
 [[i,'候选尖点',0,1,...r.tip],...r.ends.map((p,j)=>[i,'脊端',0,j+1,...p]),...r.line.flatMap((w,a)=>w.map((p,j)=>[i,'内线',a+1,j+1,...p]))]));
for(let [j,z]of [[0,[145,.97,.33]],[1,[138,.65,.17]]]){
 let v=cornerPic(...z);
 assert.deepEqual(designs[j].cut,v.design.cut);
}
let rows=[];
for(let g of designs.slice(0,8).map(prepare)){
 let r=traces[g.photo],prev=null;
 for(let n of [600,1200,2400]){
    let p=aligned(g,r,n),s=spokeFit(r,p.path,24*n);
    rows.push([g.photo,g.name,n,24*n,...[p.k,p.ends[0][0],p.ends[0][1],p.ends[1][0],p.ends[1][1],s.overlap,s.coverage,s.purity].map(x=>+x.toFixed(8)),
       ...(p.dev.length?p.dev.map(t=>+t[1].toFixed(4)):['']),...(p.dev.length<2?['']:[])]);
    if(prev&&n===2400){
        let scan=scanFit(r,aligned(g,r,540),1229);
        console.log(g.name,s.overlap.toFixed(6),'加密前后差',abs(s.overlap-prev.overlap).toFixed(7),'横线复核差',abs(scan.overlap-s.overlap).toFixed(7));
        assert.ok(abs(s.overlap-prev.overlap)<.00011&&abs(scan.overlap-s.overlap)<.00011);
    }
    prev=s;
 }
}
table('对齐与遮盖',['编号','纸样','半周取样','方位采样数','像素比例','A横','A纵','B横','B纵','交并比','包含手描比例','包含投影比例','端一距离','端二距离'],rows);

const ninth=traces[9],F=[860,637],t=.864,Q=ninth.tip.map((x,i)=>mix(x,F[i],t));
const e=clearance(ninth.out,...F),w=-clearance(ninth.out,...Q);
console.log('九号在短脊处',e,w,'转折点移动20像素的背景余量',w-20*(1-t));
assert.ok(e>13.3&&w>19);
let Y=forbid(ninth.out,5.41,4,16);
assert.equal(Y.yes,true);
table('九号排除',['位置','理由','纸内横','纸内纵','内半径','纸外横','纸外纵','外半径','比例'],Y.leaves);
console.log('总格数',Y.count,'最深层',max(...Y.leaves.map(x=>x[0].length-1)));
