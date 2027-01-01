'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {min,max,abs,round,floor,ceil}=Math;
const {frames,decode,applyRef,fit,rotate,rms,steps,spans,ranges,threshold,valid,windows,intervals,count1,support,mergeBits,sameBits,classify,optimistic,infer,standardPlan,planKey,experiments,sumBy,binaryStudy,study,pooled,reason,patterns,combinedPatterns,queries,certify,parts,certSearch}=require('./phase.js');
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

const table=['长度,窗宽格,步距格,串数,点串与候选查询子集的组合总数,只给指定通过点后再查越界总数,最少复核帧总数,严格节省例数'];
let total=0,full=0,reduction=0;
for(let n=2;n<=10;n++)for(let L=1;L<n;L++)for(let h=1;h<=L;h++){
 if(L%h!==0)continue;
 const z=1<<n,all=new Map(),pop=new Uint8Array(z);
 const masks=Array.from({length:n-L},(_,i)=>{
    let a=0;for(let j=i;j<=i+L;j+=h)a|=(1<<j);return a
 });
 const dense=(1<<(L+1))-1;
 for(let a=0;a<z;a++){
    pop[a]=pop[a>>1]+(a&1);
    let F=0,G=0;
    for(let k=0;k<n-L;k++){
       if((a&masks[k])===masks[k])F|=1<<k;
       if(((a>>k)&dense)===dense)G|=1<<k;
    }
    if(!all.has(F))all.set(F,[]);
    all.get(F).push([a,G]);
 }
 let more=0,optimal=0,cuts=0;
 const sets=Array.from({length:z},(_,i)=>i).sort((a,b)=>pop[a]-pop[b]);
 for(let group of all.values())for(let [a,G]of group){
    const q=binaryStudy(Uint8Array.from({length:n},(_,i)=>a>>i&1),L,h);
    const c=certSearch(q,true);
    const diff=group.filter(x=>x[1]!==G).map(x=>x[0]^a);
    let size=-1;
    for(let r of sets){
      if(!diff.some(d=>(d&r)===0)){size=pop[r];break}
    }
    assert.equal(size,c.extra.length,[n,L,h,a].join(' '));
    total++;full+=z;optimal+=size;more+=c.necessary.length+c.simple.length;
    cuts+=+(c.necessary.length+c.simple.length>size);
 }
 reduction+=cuts;
 table.push(row(n,L,h,z,z*z,more,optimal,cuts));
}
store('小规模再查',table);
console.log({total,full,reduction});
