'use strict';
const FoldMotion=(()=>{
 const names=['petal','inner','outer','sync','later','freein','freeout','held','returning','matched','before','narrow','across','aa','ab','bb','ba','cc','cd','dd','dc','aw','bw','mc','md','mf','ma','mb','me','mn','ms','xa','xb','xc','xd','xe','xf','xg','xh','xi','xj','ya','yb','yc','yd','ye','yf','yg','yh','zp','zq','za','zb','zc','zd','ze','zf','zg','zh','zi'];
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
    const spin=raw.spin?{...raw.spin}:null;
    if(spin){
       if(spin.series.length!==3||spin.series.some(x=>x.length!==t.length))throw Error('波峰角序列不完整');
       spin.series=spin.series.map(v=>Float64Array.from(v,x=>x*1.e-5));
    }
    return {sample,n,t,meta,indices,rows,times,at,duration:t.at(-1),spin};
 }
 // 第二段的起点直接继承上段末态。脉冲只改变速度，接点动能取增速后的一侧。
 function join(head,tail){
    const a=head.duration,n=head.t.length-1;
    if(!head.spin||!tail.spin||head.n!==tail.n)throw Error('两次推动的网格不一致');
    const X=head.sample(a).X,Y=tail.sample(0).X;
    if(!X.every((x,j)=>x===Y[j]))throw Error('两次推动的接点不连续');
    const series=head.spin.series.map((x,j)=>{
       const shift=j===0?x[n]:0;
       const y=tail.spin.series[j];
       const s=new Float64Array(n+y.length);
       s.set(x);s.set(y.map(t=>t+shift),n);return s;
    });
    const spin={first:head.spin.first,series,at:a};
    const t=new Float64Array(n+tail.t.length);
    t.set(head.t);t.set(tail.t.map(u=>u+a),n);
    const sample=(x,dest)=>{
       if(x<a)return head.sample(x,dest);
       const z=tail.sample(x-a,dest);
       z.t+=a;z.r[0]+=a;z.lo+=n;z.hi+=n;return z;
    };
    return {...tail,t,duration:t.at(-1),sample,spin};
 }
 // 前半段保存了整段压折。材料方位只从再推的一刻开始读。
 function assemble(head,tail){
    const edge=head.duration,n=head.t.length-1;
    if(head.n!==tail.n||!tail.spin)throw Error('压折与初动的网格不符');
    const X=head.sample(edge).X,Y=tail.sample(0).X;
    if(!X.every((x,j)=>x===Y[j]))throw Error('压折到再推之间的位置不连续');
    if(head.rows[n].slice(1,13).some((q,i)=>q!==tail.rows[0][1+i]))throw Error('压折到再推之间的折角不连续');
    const t=new Float64Array(n+tail.t.length);
    t.set(head.t);t.set(tail.t.map(u=>u+edge),n);
    const work=head.rows[n].slice(13,19);
    const total=head.rows[n][24];
    function sample(x,dest){
       if(x<edge)return head.sample(x,dest);
       const z=tail.sample(x-edge,dest);
       z.t+=edge;z.r[0]+=edge;
       for(let i=0;i<6;i++)z.r[13+i]+=work[i];
       z.r[24]+=total;
       return z;
    }
    return {...tail,head,tail,t,duration:t.at(-1),sample};
 }
 function get(key){
   if(!cache.has(key)){
      const q=fetchLocal(key).then(decode).then(async p=>{
        const q={...p,key};
        if(/^z[a-i]$/.test(key))return assemble(await get(p.meta.n===96?'zq':'zp'),q);
        return ['xe','xf','xh'].includes(key)?join(await get('xb'),q):q;
      }).catch(e=>{cache.delete(key);throw e});
      cache.set(key,q);
   }
   return cache.get(key);
 }
 return {names,get,decode,find,join,assemble};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=FoldMotion;
