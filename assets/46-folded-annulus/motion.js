'use strict';
const RingMotion=(()=>{
 const cache=new Map();
 const names=['ring','closed','cut','push','pull','fast','middle','slow','four'];
 async function source(key){
    if(!names.includes(key))throw Error('没有这组试验');
    const id='annulus_'+key;
    if(!globalThis[id])await new Promise((resolve,reject)=>{
       const e=document.createElement('script');
       e.async=true;
       e.onload=()=>{e.remove();resolve()};
       e.onerror=()=>{e.remove();reject(Error('未读到 '+key+'.js'))};
       e.src=key+'.js';document.head.append(e);
    });
    return globalThis[id];
 }
 async function decode(doc){
    const {n,meta,scale,rate,rows,touch}=doc;
    if(!globalThis.DecompressionStream)throw Error('浏览器缺少解压功能，请更新后重新打开');
    const text=atob(doc.x),bytes=new Uint8Array(text.length);
    for(let i=0;i<text.length;i++)bytes[i]=text.charCodeAt(i);
    const inflator=new DecompressionStream('deflate');
    const stream=new Blob([bytes]).stream().pipeThrough(inflator);
    const u=new Uint8Array(await new Response(stream).arrayBuffer());
    const plane=n*rows.length,total=plane*3;
    if(u.length!==total*4||rows[0][0]!==0)throw Error('轨迹不完整');
    const a=new Int32Array(total);
    for(let i=0;i<total;i++){
      const x=u[i]|(u[total+i]<<8)|(u[total*2+i]<<16)|(u[total*3+i]<<24);
      a[(i%plane)*3+Math.floor(i/plane)]=(x>>>1)^-(x&1);
    }
    const stride=3*n;
    for(let pass=3;pass>=1;pass--){
       for(let k=pass*stride;k<total;k++)a[k]+=a[k-stride];
    }
    let duration=rows[rows.length-1][0]/rate;
    const buffer=new Float32Array(stride);
    const contact=new Map(touch.map(q=>[q[0],q]));
    function sample(t,dest=buffer){
        const j=Math.min(duration,Math.max(0,t))*rate;
        let l=0,h=rows.length-1;
        while(h-l>1){
            const k=(l+h)>>1;
            if(rows[k][0]<=j)l=k;else h=k;
        }
        const q=(j-rows[l][0])/(rows[h][0]-rows[l][0]);
        const r=rows[l].map((v,i)=>(1-q)*v+q*rows[h][i]);
        if(touch.length){
           const f=contact.get(Math.floor(j+1e-8));
           r[20]=f?f[1]:0;r[21]=f?f[2]:0;
        }
        for(let i=0;i<stride;i++)dest[i]=((1-q)*a[l*stride+i]+q*a[h*stride+i])/scale;
        return {X:dest,meta,r,lo:l,hi:h,q,rate,t:j/rate};
    }
    return {n,meta,scale,rate,rows,touch,a,duration,sample};
 }
 function get(key){
    if(!cache.has(key)){
       const pending=source(key).then(decode).then(q=>({...q,key})).catch(e=>{cache.delete(key);throw e});
       cache.set(key,pending);
    }
    return cache.get(key);
 }
 return {get,names,decode};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RingMotion;
