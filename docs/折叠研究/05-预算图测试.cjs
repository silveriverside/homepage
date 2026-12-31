'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const shots=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding');fs.mkdirSync(shots,{recursive:true});
const name='05-预算图.html',src=path.join(__dirname,name),live=process.argv.includes('--live');
const link=live?'https://silveriverside.github.io/homepage/docs/折叠研究/'+name:pathToFileURL(src).href;
const errors=[];
const expected=fs.readFileSync(path.join(__dirname,'05-硬预算.csv'),'utf8').trim().split('\n').slice(1).map(t=>t.split(','));
(async()=>{
 const b=await chromium.launch();
 try{
 const p=await b.newPage({viewport:{width:1276,height:810},hasTouch:true});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!live&&/^https?:/.test(r.url()))errors.push(r.url())});
 const response=await p.goto(link+'?v='+Date.now());if(live){
   assert.equal(response.status(),200);
   assert.ok((await response.text()).replaceAll('\r','')===fs.readFileSync(src,'utf8').replaceAll('\r',''));
 }
 await p.waitForFunction(()=>window.__hardBudget?.ready);
 const shot=async f=>{await p.waitForFunction(()=>document.body.scrollWidth<=innerWidth+1);await p.screenshot({path:path.join(shots,'hard-'+f+'.jpg'),quality:93,fullPage:true})};
 const read=()=>p.evaluate(()=>__hardBudget.state());
 const near=(a,b)=>assert(Math.abs(a-b)<2e-6,a+' 与 '+b);
 near((await read()).values[2],90.825452);await shot('full');
 await p.click('#swap');near((await read()).values[2],8.9997168);
 await p.click('#first');let s=await read();assert.equal(s.B,18);assert(s.values[2]>s.values[0]);await shot('small');
 await p.click('#first');s=await read();assert.equal(s.account,2);assert(s.values[2]<s.values[0]);
 await p.click('#full');await p.click('#curve',{position:{x:200,y:160}});
 assert((await read()).B<300);
 const results=await p.evaluate(()=>{
   const out=[];
   for(let s=0;s<2;s++)for(let t=0;t<4;t++)for(let k=0;k<2;k++)for(let m=0;m<3;m++){
     __hardBudget.preset(s,k,t,m,320,false);
     out.push([s,t,k,m,__hardBudget.state().values]);
   }return out;
 });
 for(const [s,t,k,m,a] of results)for(let j=0;j<4;j++){
   const row=expected[s*32+t*8+2*j+k];near(a[j],+row[[9,10,6][m]]);
 }
 await p.setViewportSize({width:360,height:756});await p.tap('#first');await shot('phone');
 await p.goto(link+'?piece=1&temp=0&mode=0&b=18&zoom&embed=1');
 await p.waitForFunction(()=>window.__hardBudget?.ready);assert.equal((await read()).B,18);
 assert.deepEqual(errors,[]);console.log('192 个读数、换起点、预算反例、点击与窄屏通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1});
