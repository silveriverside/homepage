'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {min,max,abs,round,floor,ceil}=Math;
const {frames,decode,applyRef,fit,rotate,rms,steps,spans,ranges,threshold,valid,windows,intervals,count1,support,mergeBits,sameBits,classify,optimistic,infer,standardPlan,planKey,experiments,sumBy,binaryStudy,study,pooled,reason,patterns,combinedPatterns}=require('./phase.js');
const write=process.argv.includes('--write');
const row=(...v)=>v.map(x=>x==null?'':typeof x==='number'?+x.toPrecision(13):x).join(',');
const ns=x=>x==null||x<0?'':x/10;
function store(name,table){
 const file=path.join(__dirname,name+'.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,table.join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').replaceAll('\r','').trim().split('\n');
  assert.equal(old.length,table.length);
  for(let i=0;i<old.length;i++){
    if(old[i]===table[i])continue;
    const a=old[i].split(','),b=table[i].split(',');
    assert.equal(a.length,b.length);
    for(let j=0;j<a.length;j++)if(a[j]!==b[j])assert.ok(a[j]&&b[j]&&abs(+a[j]-b[j])<1e-10,name+' 第'+(i+1)+'行 第'+(j+1)+'列');
  }
 }
 console.log(name,table.length-1);
}

const table=['帧数,窗宽格,步距格,全部点串,不同窗口串,能确定全部密集窗,能确定段数,单独可行却不能全取,窗口数最大差,段数最大差'];
let total=0,passed=0,non=0,first;
for(let n=2;n<=16;n++)for(let L=1;L<n;L++)for(let h=1;h<=L;h++){
 if(L%h!==0)continue;
 const k=n-L,masks=Array.from({length:k},(_,j)=>{
   let mask=0;
   for(let i=0;i<=L;i+=h)mask|=1<<(i+j);
   return mask;
 });
 const all=new Map();
 const one=(1<<(L+1))-1;
 for(let x=0;x<1<<n;x++){
    let F=0,W=0,I=0,D=0;
    for(let j=0;j<k;j++){
       if((x&masks[j])===masks[j])F|=1<<j;
       if((x>>j&one)===one){I|=1<<j;W++;if(!j||!(x>>(j-1)&1))D++}
    }
    if(!all.has(F))all.set(F,{a:W,b:W,c:D,d:D,u:I,v:I,patterns:new Map()});
    const y=all.get(F);
    y.a=min(y.a,W);y.b=max(y.b,W);y.c=min(y.c,D);y.d=max(y.d,D);
    y.u&=I;y.v|=I;y.patterns.set(I,W*100+D);
 }
 let same=0,count=0,miss=0,worst=0,blur=0;
 for(let [M,y] of all.entries()){
    const bits=m=>Uint8Array.from({length:k},(_,j)=>m>>j&1);
    const s=infer(bits(M),L,h);
    assert.deepEqual([s.wmin,s.wmax,s.dmin,s.dmax],[y.a,y.b,y.c,y.d],[n,L,h,M].join(' '));
    assert.ok(sameBits(bits(y.u),s.must)&&sameBits(bits(y.v),s.may));
    const hist=new Map();for(let k of y.patterns.values())hist.set(k,(hist.get(k)||0)+1);
    const dp=patterns(s,true);
    assert.equal(dp.count,BigInt(y.patterns.size));assert.equal(dp.count,patterns(s));assert.equal(dp.rows.length,hist.size);
    const unseen=new Set(y.patterns.keys());
    for(let r of dp.rows){
      assert.equal(Number(r.count),hist.get(r.w*100+r.d));
      for(let i=0n;i<r.count;i++){
         const G=windows(dp.example(r.w,r.d,i),L,1);
         assert.ok(unseen.delete(G.reduce((m,v,i)=>m+(v<<i),0)));
      }
    }
    assert.equal(unseen.size,0);
    same+=+(y.u===y.v);count+=+(y.c===y.d);
    if(s.one>s.wmax){miss++;if(!first)first={n,L,h,M,y,one:s.one,samples:s.examples.map(q=>q.join(''))}}
    worst=max(worst,y.b-y.a);blur=max(blur,y.d-y.c);
 }
 total+=1<<n;passed+=all.size;non+=miss;
 table.push(row(n,L,h,1<<n,all.size,same,count,miss,worst,blur));
}
store('短串穷举',table);
console.log({total,passed,non,first});
