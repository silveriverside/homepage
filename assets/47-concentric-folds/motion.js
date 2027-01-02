'use strict';
const FoldMotion=(()=>{
 const names=['petal','inner','outer','sync','later','freein','freeout','held','returning','matched','before','narrow','across','aa','ab','bb','ba','cc','cd','dd','dc','aw','bw','mc','md','mf','ma','mb','me','mn','ms'];
 const cache=new Map();
 async function fetchLocal(key){
   if(!names.includes(key))throw Error('找不到这组试折');
   const label='pleat_'+key;
   if(!globalThis[label])await new Promise((resolve,reject)=>{
      const src=document.createElement('script');
      src.async=true;src.src=key+'.js';
      src.onerror=()=>{src.remove();reject(Error('请检查 '+key+'.js 文件'))};
      src.onload=()=>{src.remove();resolve()};
      document.head.append(src);
   });
   const raw=globalThis[label];delete globalThis[label];
   if(!raw)throw Error(key+' 文件不完整');
   return raw;
 }
 async function inflate(text){
    if(!globalThis.DecompressionStream)throw Error('这个浏览器缺少解压功能，请使用新版浏览器');
    const s=atob(text),bytes=new Uint8Array(s.length);
    for(let i=0;i<s.length;i++)bytes[i]=s.charCodeAt(i);
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
 }
 function find(time,v){
    if(v<=time[0])return [0,1,0];
    let a=0,b=time.length-1;
    while(b-a>1){
       const j=(a+b)>>1;
       if(time[j]<=v)a=j;else b=j;
    }
    const w=(v-time[a])/(time[b]-time[a]);
    return [a,b,Math.min(1,Math.max(0,w))];
 }
 async function decode(raw){
    const {n,scale,indices,ticks,meta}=raw;
    const t=Float64Array.from(ticks,k=>k/1e9);
    const times=Float64Array.from(indices,k=>t[k]);
    const [u,v]=await Promise.all([inflate(raw.x),inflate(raw.stats)]);
    const total=3*n*times.length,step=3*n,plane=n*times.length;
    if(u.length!==4*total||v.length!==t.length*24*4||t[0]||times[0]||times.at(-1)!==t.at(-1))throw Error('轨迹不完整');
    const coord=new Int32Array(total);
    for(let i=0;i<total;i++){
       const x=u[i]|(u[total+i]<<8)|(u[2*total+i]<<16)|(u[3*total+i]<<24);
       coord[(i%plane)*3+Math.floor(i/plane)]=(x>>>1)^-(x&1);
    }
    for(let k=3;k>0;k--)for(let i=k*step;i<total;i++)coord[i]+=coord[i-step];
    const rows=Array.from(t,x=>[x]);
    const reader=new DataView(v.buffer,v.byteOffset,v.byteLength);
    for(let c=0;c<24;c++){
       let s=0;
       for(let j=0;j<t.length;j++){
          s+=reader.getInt32((c*t.length+j)*4,true);
          rows[j][c+1]=s*1e-6;
       }
    }
    const X=new Float32Array(step);
    function at(i,out){
       const k=i*step;
       for(let j=0;j<step;j++)out[j]=coord[k+j]/scale;
       return out;
    }
    function sample(x,dest=X){
       const v=Math.min(t.at(-1),Math.max(0,x));
       const [lo,hi,mix]=find(t,v),[a,b,w]=find(times,v);
       for(let j=0;j<step;j++)dest[j]=((1.-w)*coord[a*step+j]+w*coord[b*step+j])/scale;
       return {X:dest,meta,t:v,lo,hi,mix,r:rows[lo].map((s,j)=>s+mix*(rows[hi][j]-s))};
    }
    return {sample,n,t,meta,indices,rows,times,at,duration:t.at(-1)};
 }
 function get(key){
   if(!cache.has(key)){
      const q=fetchLocal(key).then(decode).then(p=>({...p,key})).catch(e=>{cache.delete(key);throw e});
      cache.set(key,q);
   }
   return cache.get(key);
 }
 return {names,get,decode,find};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FoldMotion;
