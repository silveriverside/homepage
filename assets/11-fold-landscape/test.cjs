'use strict';
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(join(__dirname,'index.html')).href;
async function test(){
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
 const errors=[];
 try{
 for(const [width,height,params] of [[1380,810,'?paused=1&step=61'],[390,844,'?paused=1&piece=2&step=18'],[640,420,'?embed=1&paused=1&start=line']]){
   const p=await b.newPage({viewport:{width,height},hasTouch:true});
   p.setDefaultTimeout(12000);
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text())});
   p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
   await p.goto(url+params);await p.waitForFunction(()=>window.__foldLandscape?.ready);
   const get=()=>p.evaluate(()=>__foldLandscape.state());
   const input=(name,value)=>p.locator(name).evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input'))},value);
   assert.equal(await p.isVisible('.hud'),width!==640);
   assert.equal((await get()).total,64661);
   if(width===1380){
     const a=await get();
     assert.equal(a.first,61);assert.equal(a.index,61);assert.equal(a.score,4);
     assert.equal(a.hist.reduce((s,x)=>s+x,0),61);
     assert.ok(Math.abs(a.prob.at(-1)-.26137494153)<1e-8);
     await p.click('#lock');assert.equal((await get()).lock,true);
     await p.click('#numbers');assert.equal((await get()).numbers,true);
     await p.click('#ground');assert.equal((await get()).inspect,0);
     await p.click('#ground');assert.equal((await get()).inspect,1);
     await p.click('#fast');assert.equal((await get()).extra,10000);
     await p.click('#fast');assert.equal((await get()).index,61);assert.equal((await get()).extra,0);
     await p.click('#cold');await p.click('#play');
     assert.equal((await get()).T,0);assert.equal((await get()).first,-1);
     await input('#timeline',240);
     assert.deepEqual((await get()).hist,[0,0,240,0,0]);
     await p.click('#cold');await p.waitForFunction(()=>__foldLandscape.state().index>0);await p.click('#play');
     assert.equal((await get()).T,.42);
     await p.click('#scan');await input('#scanSelect',20);
     assert.match(await p.textContent('#readout'),/2.56%/);
     await p.selectOption('#origin',{index:1});await p.selectOption('#horizon',{index:2});
     assert.match(await p.textContent('#readout'),/56.02%/);
     await p.click('#try');assert.equal((await get()).init,0);assert.equal((await get()).T,.2);
     await input('#temp',38);assert.equal((await get()).T,.38);assert.equal((await get()).index,0);
     await p.click('#next');assert.ok((await get()).index>0);await p.click('#stepback');assert.equal((await get()).index,0);
     for(let i=0;i<4;i++){
       await p.selectOption('#preset',{index:i});
       const v=await get();assert.equal(v.classes,[4,38,2054,8453][i]);
       assert.equal(v.g.reduce((s,n)=>s+n,0),64661);
       assert.ok(Math.abs(v.prob.reduce((s,n)=>s+n,0)-1)<1e-10);
       assert.equal(v.gl,0);
     }
     await p.click('#new');await p.click('#play');assert.equal((await get()).seed,17);
     await p.mouse.move(444,319);await p.mouse.down();await p.mouse.move(576,398,{steps:3});await p.mouse.up();
     const yaw=(await get()).yaw;await p.click('#home');assert.ok(Math.abs((await get()).yaw-yaw)>.4);
   }else if(width===390){
     assert.equal((await get()).id,1);
     await p.tap('#compact');assert.ok(await p.isVisible('#stats'));await p.tap('#ground');
     assert.ok((await get()).inspect===0);await p.tap('#compact');await p.tap('#modal .close');
     await p.tap('#quick');assert.equal((await get()).T,0);await p.tap('#play');
     await p.tap('#help');assert.ok(await p.isVisible('#info'));await p.tap('#info .close');
     const cd=await p.context().newCDPSession(p);
     for(const [type,d] of [['touchStart',32],['touchMove',65],['touchEnd',0]])await cd.send('Input.dispatchTouchEvent',
       {type,touchPoints:d?[{x:190-d,y:306,id:1},{x:190+d,y:306,id:2}]:[]});
     assert.ok((await get()).zoom>1.5);
   }else{
     await p.touchscreen.tap(116,145);await p.waitForFunction(()=>__foldLandscape.state().index>1);
     await p.touchscreen.tap(116,145);assert.equal((await get()).playing,false);
   }
   assert.equal((await get()).gl,0);
   await p.close();
 }
 assert.deepEqual(errors,[]);console.log('格点链的温度、首达对照、轨迹、触控、分布和嵌入检查通过');
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
