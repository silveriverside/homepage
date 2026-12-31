'use strict';
const {chromium}=require('playwright'),assert=require('node:assert/strict');
const {join}=require('node:path'),{pathToFileURL}=require('node:url');
const fs=require('node:fs');
const folder=join(__dirname,'../../shots/folding');
fs.mkdirSync(folder,{recursive:true});
const url=pathToFileURL(join(__dirname,'index.html')).href;
const errors=[];
async function page(b,mobile,query){
 const p=await b.newPage({hasTouch:mobile,isMobile:mobile,viewport:mobile?{width:390,height:844}:{width:1392,height:862},deviceScaleFactor:1});
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,240))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('外部请求')});
 await p.goto(url+'?'+query);
 await p.waitForFunction(()=>window.__metalMemory?.ready||!document.querySelector('#err').hidden);
 assert.deepEqual(errors,[]);
 return p;
}
async function ready(p,wait=true){
 await p.waitForFunction(w=>window.__metalMemory.ready,wait);
 const a=await p.evaluate(()=>window.__metalMemory.state());
 assert.equal(a.gl,0);assert.deepEqual(errors,[]);
 return a;
}
async function shot(p,name){
 const rect=await p.evaluate(()=>{
   const panel=document.querySelector('#panel'),body=document.body;
   return [body.scrollWidth-innerWidth,body.scrollHeight-innerHeight,panel.scrollWidth-panel.clientWidth,panel.scrollHeight-panel.clientHeight];
 });
 assert.ok(rect.every(x=>x<=2),name+JSON.stringify(rect));
 await p.screenshot({path:join(folder,name+'.jpg'),quality:92});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
   const p=await page(b,false,'t=1');
   let a=await ready(p);
   const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-7,x+' / '+y);
   const sample=async(p,t)=>{await p.evaluate(v=>__metalMemory.frame(v),t);return ready(p)};
   near(a.samples[0].angles[0],90);near(a.samples[1].angles[0],-90);
   await shot(p,'b15');
   await p.click('#stress');await p.click('#tabs button:last-child');
   await p.locator('#markers button').nth(2).click();a=await ready(p);
   near(a.samples[0].angles[0],0);near(a.samples[1].angles[0],0);
   near(a.samples[0].moments[0],-10/9);near(a.samples[1].moments[0],10/9);
   near(a.samples[0].stress[0],1);assert.ok(a.map);
   await shot(p,'b15-flat');
   await p.click('#step');await p.waitForFunction(()=>!__metalMemory.state().playing&&__metalMemory.state().t===3);
   a=await ready(p);
   near(a.samples[0].angles[0],100/3);near(a.samples[1].angles[0],-100/3);
   near(a.samples[0].moments[0],0);near(a.samples[1].moments[0],0);near(a.samples[0].stress[0],-1/9);
   await shot(p,'b15-result');await p.click('#stress');
   const ref=a.samples;
   for(let i=0;i<6;i++){
     await p.selectOption('#finish',{index:i});assert.deepEqual((await ready(p)).samples,ref);
   }
   await p.selectOption('#law',{index:0});a=await ready(p);
   near(a.samples[0].angles[0],0);near(a.samples[0].D,0);
   await p.selectOption('#law',{index:1});await p.selectOption('#pair',{index:1});
   await p.selectOption('#route',{index:0});a=await ready(p);
   near(a.samples[0].angles[0],140/3);near(a.samples[1].angles[0],0);
   await p.selectOption('#specimen',{index:1});await p.click('#tabs button:first-child');
   await p.locator('#bend').press('End');a=await ready(p);near(a.angle,145);near(a.t,1);
   await p.selectOption('#pair',{index:2});await p.selectOption('#finish',{index:4});
   await p.selectOption('#form',{index:2});await p.selectOption('#zone',{index:1});
   a=await sample(p,1);assert.equal(a.zone,1);assert.equal(a.samples.length,1);near(a.samples[0].angles[1],-145);
   await shot(p,'b15-wave');
   await p.selectOption('#form',{index:3});await p.selectOption('#finish',{index:1});a=await sample(p,1);
   await shot(p,'b15-silver');
   await p.click('#help');assert.ok(await p.locator('#info').isVisible());await p.keyboard.press('Escape');
   await p.mouse.move(364,331);await p.mouse.down();await p.mouse.move(498,381,{steps:4});await p.mouse.up();await p.mouse.wheel(0,-180);
   await p.waitForFunction(()=>__metalMemory.state().zoom>1);a=await ready(p);assert.ok(a.yaw>.8);
   await p.click('#reset');near((await ready(p)).zoom,1);
   await p.click('#play');await p.waitForFunction(()=>__metalMemory.state().t>1.07);await p.click('#play');
   a=await ready(p);assert.ok(!a.playing);await p.close();
   const m=await page(b,true,'angle=120&t=1');await shot(m,'b15-mobile');
   await m.tap('#stress');await m.tap('#tabs button:nth-child(2)');await m.selectOption('#specimen',{index:1});
   a=await ready(m);near(a.samples[1].angles[0],-120);assert.ok(a.chosen===1&&a.map&&a.plot===1);
   const c=await m.context().newCDPSession(m);
   const points=async(x,release=false)=>c.send('Input.dispatchTouchEvent',{type:release?'touchEnd':x===35?'touchStart':'touchMove',touchPoints:release?[]:[{x:190-x,y:240,id:1},{x:190+x,y:240,id:2}]});
   await points(35);await points(64);await points(83);await points(0,true);
   assert.ok((await ready(m)).zoom>1.5);
   await m.tap('#reset');await m.setViewportSize({width:360,height:740});await sample(m,2);
   await shot(m,'b15-narrow');await m.close();
   const e=await page(b,false,'embed=1&piece=2&mat=3&pair=2&t=1');
   a=await ready(e);assert.ok(a.form===1&&a.mat===3&&a.pair===2);
   assert.ok(!await e.locator('header').isVisible()&&!await e.locator('#panel').isVisible());
   await shot(e,'b15-embed');await e.close();
   assert.deepEqual(errors,[]);console.log('压平、卸载、反向与纯弹性、外观解耦、交互、模拟触控、嵌入均通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
