'use strict';
const ScrollSheet=(()=>{
const check=(ok,s='折面数据不完整')=>{if(!ok)throw new Error(s)};
const {cos,sin,min,max,hypot,sqrt,atan2,acos,PI}=Math;
const rad=PI/180;
const clamp=(x,a=0,b=1)=>min(b,max(a,x));
const dot=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2];
const add=(x,y)=>[x[0]+y[0],x[1]+y[1],x[2]+y[2]];
const mul=(x,k)=>[x[0]*k,x[1]*k,x[2]*k];
const sub=(x,y)=>[x[0]-y[0],x[1]-y[1],x[2]-y[2]];
const scale=(x,y,k)=>[x[0]+y[0]*k,x[1]+y[1]*k,x[2]+y[2]*k];
const cross=(x,y)=>[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]];
const unit=v=>mul(v,1/(sqrt(dot(v,v))||1));
const v3=(a,i)=>[a[i*3],a[3*i+1],a[3*i+2]];
function bounds(X){
 const lo=[Infinity,Infinity,Infinity],hi=lo.map(x=>-x);
 for(let i=0;i<X.length;i+=3){
    for(let a=0;a<3;a++){lo[a]=min(lo[a],X[i+a]);hi[a]=max(hi[a],X[i+a])}
 }
 const center=mul(add(lo,hi),.5);
 let r=0;
 for(let i=0;i<X.length;i+=3)r=max(r,(X[i]-center[0])**2+(X[i+1]-center[1])**2+(X[i+2]-center[2])**2);
 return {lo,hi,center,r:sqrt(r)};
}
function search(times,t){
 let a=0,b=times.length-1;
 while(b-a>1){let k=(a+b)>>1;if(times[k]>t)b=k;else a=k}
 return [a,clamp((t-times[a])/(times[b]-times[a]))];
}
async function unzip(b64,type=Uint8Array){
 check(typeof DecompressionStream!=='undefined','浏览器需要支持 DecompressionStream');
 const bytes=atob(b64),array=new Uint8Array(bytes.length);
 for(let k=0;k<bytes.length;k++)array[k]=bytes.charCodeAt(k);
 const stream=new Blob([array]).stream().pipeThrough(new DecompressionStream('deflate'));
 return new type(await new Response(stream).arrayBuffer());
}
async function sequence(z,count,stride,steps,divisor){
 const a=await unzip(z);
 const m=count*stride;
 check(a.length===4*m);
 const p=new Int32Array(m);
 for(let j=0;j<m;j++){
    const n=a[j]+(a[m+j]<<8)+(a[m*2+j]<<16)+(a[m*3+j]<<24);
    p[j]=(n>>>1)^-(n&1);
 }
 for(let u=0;u<steps;u++)for(let i=stride;i<m;i++)p[i]+=p[i-stride];
 return Float64Array.from(p,v=>v/divisor);
}
function edges(sheet){
 const {faces:F,tri:T,flat:U,crease:C,rim:boundary}=sheet;
 const key=(i,j)=>min(i,j)*65536+max(i,j);
 const ids=new Int32Array(3*F);for(let k=0;k<ids.length;k++)ids[k]=k;
 function root(i){while(ids[i]!==i){ids[i]=ids[ids[i]];i=ids[i]}return i}
 function join(a,b){ids[root(a)]=root(b)}
 const flags=new Map(),lookup=new Map(),other=new Int32Array(T.length).fill(-1);
 for(let j=0;j<C.length;j+=2)flags.set(key(C[j],C[j+1]),j/2);
 const creases=new Int32Array(C.length/2).fill(-1);
 const line=new Int32Array(T.length).fill(-1);
 const next=k=>k-k%3+(k+1)%3,prev=k=>k-k%3+(k+2)%3;
 for(let a=0;a<T.length;a++){
    let b=next(a),id=key(T[a],T[b]);
    const u=lookup.get(id);
    if(u===undefined){lookup.set(id,a);continue}
    lookup.delete(id);
    check(T[a]===T[next(u)]&&T[b]===T[u]);
    other[u]=a;other[a]=u;
    if(flags.has(id)){
       let v=flags.get(id);
       creases[v]=T[a]===C[v*2]?a:u;
       line[u]=line[a]=v;
    }else{join(a,next(u));join(b,u)}
 }
 check(lookup.size*2===boundary.length&&creases.every(k=>k>=0));
 const rim=[];
 for(let j=0;j<boundary.length;j+=2){
    const k=lookup.get(key(boundary[j],boundary[j+1]));
    check(k!==undefined&&T[k]===boundary[j]);rim.push(k);
 }
 for(let i=0;i<ids.length;i++)ids[i]=root(i);
 const weights=new Float64Array(sheet.vertices);
 const areas=new Float64Array(F);
 for(let k=0;k<T.length;k+=3){
    const v=v3(U,T[k]),a=sub(v3(U,T[k+1]),v),b=sub(v3(U,T[k+2]),v);
    const s=(a[0]*b[1]-a[1]*b[0])/2;
    check(s>0);areas[k/3]=s;
    for(let j=0;j<3;j++)weights[T[k+j]]+=s/3;
 }
 return {other,creases,line,ids,areas,weights,rim,next,prev};
}
function dihedrals(sheet,X){
 const {tri:T,topology:{other,creases,next,prev}}=sheet;
 return Float64Array.from(creases,k=>{
   const x=v3(X,T[k]),dir=unit(sub(v3(X,T[next(k)]),x));
   const a=cross(dir,sub(v3(X,T[prev(k)]),x)),b=cross(sub(v3(X,T[prev(other[k])]),x),dir);
   return atan2(dot(dir,cross(b,a)),dot(a,b));
 });
}
function blend(a,base,n,w,out=new Float64Array(n)){
 if(w===0){out.set(a.subarray(base,base+n));return out}
 if(w===1){out.set(a.subarray(base+n,base+n+n));return out}
 for(let i=0;i<n;i++)out[i]=(1-w)*a[base+i]+w*a[base+n+i];
 return out;
}
async function unpack(code,data){
 const s={code,meta:data.meta,vertices:data.vertices,faces:data.faces};
 const {vertices:n,faces:l}=s;
 const [xyz,T]=await Promise.all([unzip(data.loci,Int32Array),unzip(data.edges,Uint16Array)]);
 check(xyz.length===5*n&&T.length===3*l+2*(data.crease+data.rim));
 s.flat=new Float64Array(3*n);s.target=new Float64Array(3*n);
 for(let a=0;a<5;a++){
    const X=a<2?s.flat:s.target;
    let last=0;
    for(let i=0;i<n;i++){last+=xyz[n*a+i];X[i*3+(a<2?a:a-2)]=last/data.scale}
 }
 s.tri=T.slice(0,3*l);
 s.rim=T.slice(3*l,3*l+2*data.rim);
 s.crease=T.slice(3*l+2*data.rim);
 s.topology=edges(s);
 s.frame=bounds(s.target);
 s.blank=bounds(s.flat);
 s.goal=dihedrals(s,s.target);
 if(data.frames){
   const n3=3*n;
   const [X,values,goal]=await Promise.all([sequence(data.motion,data.frames.length,n3,data.order,data.mscale),
        unzip(data.table,Float64Array),unzip(data.goal,Float64Array)]);
   const times=Float64Array.from(data.times);
   const knots=Float64Array.from(data.frames,k=>times[k]);
   check(values.length===times.length*16&&goal.length===data.crease&&s.goal.length===goal.length);
   s.goal=goal;
   Object.assign(s,{X,times,values,knots,end:times.at(-1)});
   s.sample=(t,out)=>{
      const [k,w]=search(knots,t),[j,u]=search(times,t);
      return {X:blend(X,k*n3,n3,w,out),metrics:blend(values,j*16,16,u),t:clamp(t,0,s.end),step:j+(u>.5?1:0)};
   };
 }
 return s;
}
const records=new Map();
const fetchLocal=code=>new Promise((resolve,reject)=>{
 check(/^[a-z0-9_]+$/.test(code));
 const el=document.createElement('script');
 el.onload=()=>{
   el.remove();
   const data=globalThis['fold_'+code];delete globalThis['fold_'+code];
   if(data)resolve(data);
   else reject(Error('没有找到折面 '+code));
 };
 el.onerror=()=>{el.remove();reject(Error('没有读到同目录的 '+code+'.js'))};
 el.src=code+'.js';document.head.append(el);
});
function load(code){
 if(!records.has(code)){
   if(records.size>9)records.delete(records.keys().next().value);
   const ready=fetchLocal(code).then(data=>unpack(code,data));
   records.set(code,ready);
   ready.catch(()=>records.delete(code));
 }
 return records.get(code);
}
return {check,rad,clamp,dot,add,sub,mul,scale,cross,unit,v3,bounds,search,dihedrals,unpack,load};
})();
