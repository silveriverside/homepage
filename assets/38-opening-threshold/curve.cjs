'use strict';
const {shape,nominal,specimen,makeGeometry,stateMachine,firstPath,signBreaks,firstBarrier,surplus,estimate,trajectory,point,fields,foot,slopeK,pattern,arcMetric,quadrature,frame,invariant,limit,mixRecord}=require('./model.cjs');
const {abs,max,min,log,round,floor,ceil,sqrt,hypot}=Math;
const fs=require('node:fs'),path=require('node:path');
const main={...nominal,steps:8192,spot:28,massN:1024};
const fine={...nominal,steps:16384,spot:40,massN:2048};
const {certify}=require('./certify.cjs');
function csv(name,rows,keys=Object.keys(rows[0])){
 const content=[keys.join(','),...rows.map(t=>keys.map(k=>{
    const v=t[k];
    if(v==null)return '';
    if(typeof v==='number')invariant(Number.isFinite(v),k+' 数值异常');
    const w=String(v);
    return /[,"\r\n]/.test(w)?'"'+w.replaceAll('"','""')+'"':w;
 }).join(','))].join('\n')+'\n';
 const location=path.join(__dirname,name+'.csv');
 if(process.argv.includes('--write')){
    fs.writeFileSync(location,content);
 }else{
    const old=fs.readFileSync(location,'utf8').trimEnd().split(/\r?\n/);
    const fresh=content.trimEnd().split('\n');
    invariant(old.length===fresh.length,name+' 行数变化');
    for(let i=0;i<old.length;i++){
       if(old[i]===fresh[i])continue;
       const A=old[i].split(','),B=fresh[i].split(',');
       invariant(A.length===B.length&&A.every((v,j)=>v===B[j]||v&&B[j]&&abs(Number(v)-Number(B[j]))<2e-8),name+' 第 '+(i+1)+' 行差异过大');
    }
 }
 console.log(name,rows.length);
 return content;
}
const fmt=v=>v==null?'':Number(v.toPrecision(11));
const clean=a=>Object.fromEntries(Object.entries(a).map(([k,v])=>[k,typeof v==='number'?fmt(v):v]));
function profile(M,opt){
 const tab=firstPath(M,opt),s=signBreaks(tab),g=firstBarrier(s),cold=signBreaks(tab,'frozen');
 let work=0,frozen=0,err=0,errFix=0,
 areaPlus=0,areaMinus=0;
 for(let j=1;j<s.rows.length;j++){
    const v=s.rows[j],u=s.rows[j-1],h=v.x-u.x;
    const a=.5*h*(u.F+v.F);
    work+=a;frozen+=.5*h*(u.frozen+v.frozen);
    if(g&&j<=g.i)areaPlus+=a;
    if(g&&j>g.i&&j<=g.j)areaMinus-=a;
    err=max(err,abs(v.U+v.diss+work-s.rows[0].U));
    errFix=max(errFix,abs(v.Uf+frozen-s.rows[0].Uf));
 }
 const cut=g&&estimate(g);
 return {g,s,tab,cold,err,errFix,areaPlus,areaMinus,cut};
}
function base(){
 const M=makeGeometry(main.spot,main.massN);
 const {g,s,tab,cold,err,errFix,areaPlus,areaMinus,cut}=profile(M,main);
 const rounded=x=>(round(x*1e12)/1e12).toFixed(12);
 const fixed=s.rows.slice(0,g.j+1).map(({x,F},j)=>({j,x:rounded(x),F:rounded(F),omega:rounded(tab.omega)}));
 // 精确判别总用发出的文件，而非尚未取整的浮点数组。
 csv('首段力表',fixed);
 const result=certify();
 console.table(result);csv('两端验算',result);
 const keys=new Set(s.roots.map(t=>t.j));
 let n=0;
 csv('定向回程',s.rows.flatMap(({k,x,F,U,pr,diss,face,line,cone,rod,yielding,frozen,Uf},j)=>{
    if(!keys.has(j)&&n++%16!==0)return [];
    return [clean({j,k,x,F,U,pr,diss,face,line,cone,rod,yielding:j?yielding:0,frozen,Uf,root:keys.has(j)?1:0})];
 }));
 console.log({omega:tab.omega,z0:tab.z0,area0:tab.area0,cold:cold.roots.map(v=>v.k),zeros:s.roots.map(v=>v.k),err,errFix,areaPlus,areaMinus,cut});
 console.table([1.12,1.152,cut,1.153,1.18].map(drag=>({drag,...surplus(g,drag)})));
}
if(require.main===module)base();
module.exports={csv,clean,fmt,profile,main,fine};
