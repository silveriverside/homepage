'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {content,sheet,conditions,first,peak,decode,startLoad,nextLoad,loadAt,heights,amplitude}=require('./solve.cjs');
const {read}=require('./batch.cjs');
const {sweep}=require('./sweep.cjs');
const {abs,min,max,sqrt,hypot,PI}=Math,bound=(x,a,b)=>max(a,min(x,b));
// 表内保存的是求解轨迹。基向量仅用来压缩坐标，不参与动力学方程。
const measures=['edge','relief','extra','K','Uf','Ub','Ut','damping','work','workSheet','gap'];
function compose(base,Q,coef,offset,n,out=base.slice()){
 out.set(base);
 for(let j=0;j<n;j++){
   const a=coef[offset+j];if(a===0)continue;
   const v=Q[j];
   for(let k=0;k<base.length;k++)out[k]+=v[k]*a;
 }
 return out;
}
function sampleAt(route,t){
 const pos=bound(t/route.dt,0,route.n),i=Math.floor(pos),a=pos-i,j=min(i+1,route.n);
 const out={t};
 for(let v=0;v<measures.length;v++){
   const x=route.measured[i*measures.length+v],y=route.measured[j*measures.length+v];
   out[measures[v]]=x+(y-x)*a;
 }
 return out;
}
function shapeAt(route,t,Q,base){
 const f=bound(t/(route.dt*route.stride),0,route.n/route.stride),i=Math.floor(f),j=min(i+1,route.n/route.stride),a=f-i;
 const weights=new Float64Array(route.rank);
 for(let k=0;k<weights.length;k++){
   const x=route.coords[i*route.rank+k],y=route.coords[j*route.rank+k];
   weights[k]=x+(y-x)*a;
 }
 return compose(base,Q,weights,0,route.rank);
}
function bytes(s){
 const a=atob(s),out=new Uint8Array(a.length);
 for(let i=0;i<a.length;i++)out[i]=a.charCodeAt(i);
 return out;
}
function readBasis(b){
 return b.map(([k,s])=>k?Float32Array.from(new Int16Array(bytes(s).buffer),x=>x*k):new Float32Array(bytes(s).buffer));
}
// 二阶差分按列编码，零串共用一个计数。轨迹角度、能量等另读原量值。
function readNumbers(o){
 const [scale,n,cols,line]=o;
 const raw=bytes(line),out=new Float64Array(n*cols);
 let i=0;
 function get(){
   let w=1,v=0,j=0;
   do{
     if(i>=raw.length)throw Error('轨迹尾部不全');
     j=raw[i++];v+=(j&127)*w;w*=128;
   }while(j>=128);
   return v;
 }
 let zeros=0;
 for(let c=0;c<cols;c++){
   let value=0,slope=0;
   for(let j=c;j<out.length;j+=cols){
     if(!zeros){
       const z=get();
       if(z===0)zeros=get();
       else slope+=(z%2?1+z:-z)/2;
     }
     if(zeros)zeros--;
     value+=slope;
     out[j]=value*scale;
   }
 }
 if(i!==raw.length||zeros)throw Error('轨迹长度不一致');
 return out;
}
function openRecord(t){
 return {...t,coords:readNumbers(t.coords),measured:new Float32Array(bytes(t.measured).buffer)};
}
function saveDir(v){
 if(Q.length<8)return [0,toFloat(v)];
 let top=0;
 for(const a of v)top=max(top,abs(a));
 const k=top/32760;
 return [k,toFloat(Int16Array.from(v,x=>Math.round(x/k)))];
}
function encode(data,cols,scale){
 const x=[];
 const put=z=>{
   assert.ok(Number.isSafeInteger(z)&&z>=0);
   while(z>=128){x.push((z%128)|128);z=Math.floor(z/128)}
   x.push(z);
 };
 let zeros=0;
 const flush=()=>{if(zeros){put(0);put(zeros);zeros=0}};
 for(let c=0;c<cols;c++){
   let y=0,d=0;
   for(let i=c;i<data.length;i+=cols){
     const q=Math.round(data[i]/scale),v=q-y,j=v-d;
     if(j===0)zeros++;
     else{flush();put(j<0?-2*j:2*j-1)}
     y=q;d=v;
   }
 }
 flush();
 return [scale,data.length/cols,cols,Buffer.from(x).toString('base64')];
}
const {c}=content(),b=sheet(c),{mesh}=b,base=c.initial,n=base.length,L=b.L;
const target=heights(mesh,c.y);
const argv=process.argv.slice(2),opt=(q,d)=>argv.find(s=>s.startsWith('--'+q+'='))?.slice(q.length+3)??d;
const dir=opt('cache'),output=opt('out'),subset=opt('ids')?.split(',').map(Number)||conditions.map(q=>q.id);
const onlyStudy=argv.includes('--study'),gapLimit=+opt('max',.000036),rmsLimit=+opt('rms',.000006),edgeLimit=+opt('angle',.022);
const write=argv.includes('--write');
const leaves=Array.from(new Set(b.hinges[5808].nodes.flatMap(j=>[3*j,3*j+1,3*j+2])));
const toFloat=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength).toString('base64');
function csv(...a){return a.map(x=>typeof x==='number'?+x.toPrecision(11):x).join(',')}
const savedQ=[],Q=[],tracks=[],table=['路径,回放区间数,当次基数,最大单点差除以边长,最大面积加权均方根差除以边长,缓存点的原纹投影最大差,缓存点的折角最大差(度),缓存点的势能最大差,首个过零之差τ,顶点与面,边对,点与对边,时间二分,未分离,插值折角与计算步最大差(度),插值原纹投影与计算步最大差,存表标量最大差'];
function signedEdge(x){
 const {a,b:B,c,d}=b.hinges[5808],u=x[B]-x[a],v=x[B+1]-x[a+1],w=x[B+2]-x[a+2],l=hypot(u,v,w);
 const p=x[c]-x[a],q=x[c+1]-x[a+1],r=x[c+2]-x[a+2];
 const f=x[d]-x[a],g=x[d+1]-x[a+1],i=x[d+2]-x[a+2];
 const X=v*r-w*q,Y=w*p-u*r,Z=u*q-v*p;
 return 180/PI*Math.atan2(l*(X*f+Y*g+Z*i),X*(g*w-i*v)+Y*(i*u-f*w)+Z*(f*v-g*u));
}
function error(r){
 let edge=0,s=0,w=0;
 for(let j=0;j<n;j+=3){
   const t=r[j]*r[j]+r[j+1]*r[j+1]+r[j+2]*r[j+2];
   s+=mesh.mass[j/3]*t;w=max(w,t);
 }
 return [sqrt(w)/L,sqrt(s)/mesh.total];
}
function dot(x,y){let a=0;for(let j=0;j<n;j++)a+=x[j]*y[j];return a}
function residual(v,B,w){
 for(let i=0;i<B.length;i++){
   const q=B[i],t=dot(v,q);w[i]=(w[i]||0)+t;
   for(let j=0;j<n;j++)v[j]-=t*q[j];
 }
}
function add(x,row,work,spot){
 const weights=[];
 for(let j=0;j<n;j++)work[j]=x[j]-base[j];
 residual(work,Q,weights);
 const [worst,av]=error(work);
 for(const i of leaves)spot[i]=x[i]-work[i];
 if(worst>gapLimit||av>rmsLimit||abs(signedEdge(spot)-row.edge)>edgeLimit){
   // 第二次正交化稳定新增方向。用实际保存的单精度基求余量。
   residual(work,Q,weights);
   const m=sqrt(dot(work,work));
   if(m>1e-14*L){
     const vector=new Float32Array(n);
     for(let j=0;j<n;j++)vector[j]=work[j]/m;
     const saved=saveDir(vector);
     savedQ.push(saved);
     Q.push(readBasis([saved])[0]);weights.push(m);
   }
 }
 return weights;
}
function atCache(o,fn){
 const x=base.slice();
 for(let j=0;j<o.cache.length;j++){
   const f=o.cache[j],k=f.data[0];
   assert.equal(f.i,j*o.stride);
   if(k){
     const buf=Buffer.from(f.data[1],'base64'),q=new Int16Array(buf.buffer,buf.byteOffset,buf.byteLength/2);
     assert.equal(q.length,n);
     for(let i=0;i<n;i++)x[i]+=k*q[i];
   }
   fn(x,o.records[f.i],j);
 }
}
function pack(o){
 const work=base.slice(),spot=base.slice(),points=[];
 atCache(o,(x,row)=>points.push(add(x,row,work,spot)));
 const rank=Q.length,coords=new Float64Array(rank*points.length);
 points.forEach((p,i)=>coords.set(p,rank*i));
 const a=peak(o.records),measured=new Float32Array(o.records.length*measures.length);
 let fieldError=0;
 for(const r of o.records)for(const [i,k] of measures.entries()){
   const j=r.i*measures.length+i;
   measured[j]=r[k];fieldError=max(fieldError,abs(measured[j]-r[k]));
 }
 const q=o.cond;
 return {id:q.id,T:q.T,c:q.c,shape:q.shape,dt:o.dt,n:o.records.length-1,stride:o.stride,
   zero:first(o.records),maximum:a.K,maxT:a.tau,initialE:o.initialE,initialTool:o.initialTool,initialSheet:o.initialSheet,
   rank,coords,measured,fieldError};
}
function verify(o,r){
 const S=onlyStudy?null:sweep(c.tri,c.base),prev=base.slice(),x=base.slice(),g=base.slice(),dev=base.slice();
 let gap=0,rms=0,rel=0,angle=0,energy=0,firstZero=null,pa=0,tween=0,relTween=0;
 const threshold=r.stride*r.dt;
 atCache(o,(v,row,j)=>{
   compose(base,Q,r.coords,j*r.rank,r.rank,x);
   for(let l=0;l<n;l++)dev[l]=x[l]-v[l];
   const e=error(dev),a=signedEdge(x);
   gap=max(gap,e[0]);rms=max(rms,e[1]);angle=max(angle,abs(a-row.edge));
   if(j&&pa>=0&&a<0&&firstZero==null){
     let left=0,right=1;
     for(let m=0;m<35;m++){
       const t=.5*(left+right);
       for(const k of leaves)g[k]=prev[k]+t*(x[k]-prev[k]);
       if(signedEdge(g)>=0)left=t;else right=t;
     }
     firstZero=(j-1+.5*(left+right))*threshold;
   }
   pa=a;
   if(!onlyStudy){
     if(j)S.interval(prev,x);
     b.die(1,row.hold);
     const E=b.evaluate(x,g,true)/mesh.total;
     assert.ok(Number.isFinite(E));
     energy=max(energy,abs(E/o.initialE-row.U));
     const measure=amplitude(mesh,heights(mesh,x),target);
     rel=max(rel,abs(measure.relief-row.relief));
     if(j)for(let i=1;i<r.stride;i++){
       const ratio=i/r.stride,rr=o.records[row.i-r.stride+i];
       for(let k=0;k<n;k++)g[k]=prev[k]+ratio*(x[k]-prev[k]);
       tween=max(tween,abs(signedEdge(g)-rr.edge));
       relTween=max(relTween,abs(amplitude(mesh,heights(mesh,g),target).relief-rr.relief));
     }
   }
   prev.set(x);
 });
 const z=firstZero==null||r.zero==null?null:firstZero-r.zero;
 const ccd=S?.stat||{};
 console.log('路径',r.id,'方向数',Q.length,'单点',gap.toPrecision(4),'均方根',rms.toPrecision(4),'选边',angle.toPrecision(4),'插值',tween.toPrecision(4),'相位差',z,'势能',energy.toPrecision(4),'未分离',ccd.unresolved);
 assert.equal(firstZero==null,r.zero==null);
 if(!onlyStudy){
   assert.equal(ccd.unresolved,0);
   assert.equal(ccd.intervals,o.cache.length-1);
 }
 table.push(csv(r.id,o.cache.length-1,Q.length,gap,rms,rel,angle,energy,z,ccd.vf,ccd.ee,ccd.ve,ccd.subdivisions,ccd.unresolved,tween,relTween,r.fieldError));
}
function processOne(id){
 const o=read(dir,id,1),r=pack(o);
 const stored={...r,coords:encode(r.coords,r.rank,L*(+opt('quant',4.2e-7))),measured:toFloat(r.measured)};
 const q=openRecord(stored);
 assert.equal(q.coords.length,r.coords.length);
 for(let i=0;i<q.coords.length;i++)assert.ok(abs(q.coords[i]-r.coords[i])<.50001*stored.coords[0]);
 verify(o,q);tracks.push(stored);
}
function processAll(){
 if(!dir)throw Error('指定 --cache=目录');
 if(write&&(subset.length!==conditions.length||subset.some((id,i)=>id!==i+1)||onlyStudy))throw Error('完整重建才可写入复查表');
 for(const id of subset)processOne(id);
 console.log("方向",JSON.stringify(savedQ).length,"运动",tracks.map(t=>t.coords[3].length));
 const payload=JSON.stringify({basis:savedQ,routes:tracks});
 console.log('基数',Q.length,'数据大小',payload.length,'字节，缓存间隔 0.05');
 if(write)fs.writeFileSync(path.join(__dirname,'回放复核.csv'),table.join('\n')+'\n');
 if(output)fs.writeFileSync(output,payload);
 if(!write&&!onlyStudy&&!output&&subset.length===21){
   const old=content().tracks;
   assert.equal(old.routes.length,tracks.length);
   assert.equal(old.basis.length,Q.length);
   let largest=0;
   for(const [i,t]of old.routes.entries()){
     const next=tracks[i];assert.equal(next.rank,t.rank);
     for(const key of ['zero','maximum','maxT'])largest=max(largest,abs(next[key]-t[key]));
   }
   assert.ok(largest<1e-6);
   console.log('与页面的过零和动能极值最大差',largest);
 }
}
module.exports={pack,verify,compose,sampleAt,shapeAt,measures,atCache,signedEdge,Q};
if(require.main===module)processAll();
