'use strict';
const lipArchive = (() => {
 const waiting=new Map(), local=new Map(), wide=new Map();
 function pull(id,filename){
    if(globalThis[id])return Promise.resolve(globalThis[id]);
    if(waiting.has(id))return waiting.get(id);
    const job=new Promise((resolve,reject)=>{
       const el=document.createElement('script');
       el.async=true;el.src=filename+'.js';
       el.onerror=()=>reject(Error('缺少 '+filename+'.js'));
       el.onload=()=>{el.remove();if(!globalThis[id])reject(Error('缺少 '+id));else resolve(globalThis[id])};
       document.head.append(el);
    });
    waiting.set(id,job);
    return job;
 }
 async function unpack(encoded,n,steps){
    if(!globalThis.DecompressionStream)throw Error('需要浏览器内置的解压功能');
    const raw=atob(encoded),data=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)data[i]=raw.charCodeAt(i);
    const bs=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate'));
    const u=new Uint8Array(await new Response(bs).arrayBuffer());
    let plane=n*steps,count=3*plane;
    if(u.length!==4*count)throw Error('轨迹不完整');
    const pos=new Int32Array(count);
    for(let a=0;a<3;a++)for(let k=0;k<plane;k++){
       const j=a*plane+k,m=u[j]|u[j+count]<<8|u[j+2*count]<<16|u[j+3*count]<<24;
       pos[3*k+a]=(m>>>1)^(-(m&1));
    }
    for(let degree=2;degree>=0;degree--)for(let j=(degree+1)*3*n;j<count;j++)pos[j]+=pos[j-3*n];
    return pos;
 }
 function memo(map,id,job){
    if(!map.has(id)){
      map.set(id,job().catch(error=>{map.delete(id);throw error}));
      if(map.size>10)map.delete(map.keys().next().value);
    }
    return map.get(id);
 }
 const baseline=r=>'linear-26-26-'+r+'-2';
 async function info(r){return await pull('lipPatch'+r,'patch'+r)}
 function patch(r,key){
    return memo(local,key,async()=>{
       const source=(await info(r))[key];
       if(!source)throw Error('没有这条轨迹 '+key);
       const {x,...record}=source;
       const topo=lipMesh.nets[source.m],n=topo.v.length;
       let a=await unpack(x,n,72*source.sub+1);
       return {...record,topo,positions:a,n,scale:lipMesh.scale};
    })
 }
 async function occlusion(r,key,n,step){
    const lights=await pull('lipLight'+r,'light'+r);
    const raw=atob(lights[key]),u=new Uint8Array(raw.length);
    for(let j=0;j<raw.length;j++)u[j]=raw.charCodeAt(j);
    const stream=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate'));
    const z=new Uint8Array(await new Response(stream).arrayBuffer());
    if(z.length!==n*step*2)throw Error('遮光数据不完整');
    for(let j=n*2;j<z.length;j++)z[j]+=z[j-2*n];
    return z;
 }
 function vessel(r,key){
    return memo(wide,key,async()=>{
       const [book,detail]=await Promise.all([pull('lipWide'+r,'vessel'+r),patch(r,key)]);
       const cells=book.t,n=book.count,step=book.n;
       const [a,ao]=await Promise.all([unpack(book[key],n,step),occlusion(r,key,n,step)]);
       if(key!==baseline(r)){
          const root=await vessel(r,baseline(r)),base=root.positions;
          for(let j=0;j<ao.length;j++)ao[j]+=root.ao[j];
          for(let j=0;j<a.length;j++)a[j]+=base[j];
       }
       return {positions:a,n,detail,ao,t:cells,rim:book.rim,scale:lipMesh.large,sub:2};
    });
 }
 function sample(a,t,out){
    const f=Math.min(72,Math.max(0,t))*a.sub;
    const first=Math.floor(f),second=Math.ceil(f),l=f-first,d=a.n*3;
    const h=a.positions;
    out=out||new Float32Array(d);
    for(let j=0,k=first*d,u=second*d;j<d;j++)out[j]=(h[k+j]+l*(h[u+j]-h[k+j]))/a.scale;
    if(a.detail){
       const b=a.detail,z=sample(b,t);
       for(let i=0;i<z.length;i+=3){
          const k=b.topo.v[i/3]*3;
          out[k]=z[i];out[k+1]=z[i+1];out[k+2]=z[i+2];
       }
    }
    return out;
 }
 return {patch,vessel,info,baseline,sample,unpack};
})();
