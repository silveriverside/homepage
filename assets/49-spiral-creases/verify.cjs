'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const base=path.resolve(process.argv[2]);
const code=(n,k)=>Function(fs.readFileSync(path.join(base,n+'.js'),'utf8')+'\nreturn '+k+';')();
const S=code('paper','ScrollSheet'),R=code('register','SpiralRegistration');
(async()=>{
 let peak=[0,0,0],count=0,total=0;
 for(const name of fs.readdirSync(base).filter(n=>/^(?:d\d\d|[nur]\d+_\d+)\.js$/.test(n))){
    const id=name.slice(0,-3);
    require(path.join(base,name));
    const data=globalThis['fold_'+id],s=await S.unpack(id,data);
    delete globalThis['fold_'+id];
    const same=R.fit(s,s.target);
    assert.ok(same.max<1.e-12);
    let difference=[0,0,0];
    for(let i=0;i<s.times.length;i++){
       const t=s.times[i],{X,metrics:m}=s.sample(t);
       const q=R.fit(s,X),M=q.M;
       const det=S.dot(S.cross(M.slice(0,3),M.slice(3,6)),M.slice(6));
       difference[0]=Math.max(difference[0],Math.abs(m[5]-q.rms));
       difference[1]=Math.max(difference[1],Math.abs(m[6]-q.max));
       difference[2]=Math.max(difference[2],Math.abs(det-1));
       total++;
    }
    count++;
    assert.ok(difference[0]<.000181&&difference[1]<.0008&&difference[2]<1.e-12,name+' '+difference);
    difference.forEach((v,i)=>peak[i]=Math.max(peak[i],v));
    console.log('配准',id,difference.map(v=>v.toExponential(4)).join(' '));
 }
 console.log('共',count,total,'上限',peak);
})().catch(e=>{console.error(e);process.exitCode=1});
