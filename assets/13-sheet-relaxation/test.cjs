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
 await p.waitForFunction(()=>window.__sheetRelax?.ready||!document.querySelector('#err').hidden);
 assert.deepEqual(errors,[]);
 return p;
}
async function ready(p,wait=true){
 await p.waitForFunction(w=>window.__sheetRelax.ready&&(!w||window.__sheetRelax.state().computed===96),wait);
 const a=await p.evaluate(()=>window.__sheetRelax.state());
 assert.equal(a.gl,0);assert.deepEqual(errors,[]);
 return a;
}
async function shot(p,name){
 const rect=await p.evaluate(()=>{
   const panel=document.querySelector('#panel'),body=document.body;
   return [body.scrollWidth-innerWidth,body.scrollHeight-innerHeight,panel.scrollWidth-panel.clientWidth,panel.scrollHeight-panel.clientHeight];
 });
 assert.ok(rect.every(x=>x<=2),JSON.stringify(rect));
 await p.screenshot({path:join(folder,name+'.jpg'),quality:92});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
   const p=await page(b,false,'end');
   let a=await ready(p);
   console.log('黑铁旋方',a.large,a.peak,a.hitSteps);
   assert.ok(a.large<.001&&a.hitSteps===0&&a.pass===96&&a.map);
   await shot(p,'m13');
   await p.click('#mat');await shot(p,'m13-metal');
   const s=await p.locator('#stage').boundingBox(),bar=await p.locator('#split').boundingBox();
   await p.mouse.move(bar.x+13,bar.y+bar.height*.55);await p.mouse.down();await p.mouse.move(s.x+s.width*.1,s.y+300,{steps:4});await p.mouse.up();
   a=await ready(p);assert.ok(a.split<.12&&!a.map);
   await p.mouse.move(s.x+s.width*.71,s.y+300);await p.mouse.down();await p.mouse.move(s.x+s.width*.60,s.y+246,{steps:3});await p.mouse.up();
   await p.mouse.wheel(0,-160);await p.waitForFunction(()=>window.__sheetRelax.state().zoom>1);
   a=await ready(p);assert.ok(Math.abs(a.yaw-.18)>.2);
   await p.click('#reset');await p.click('#heat');await p.click('#case');
   a=await ready(p);assert.ok(a.pass===3&&a.hits===2&&a.focus&&a.bend===0);await shot(p,'m13-hit');
   await p.click('#case');a=await ready(p);assert.ok(a.pass===3&&a.hits===0&&a.focus&&a.zoom===18&&a.bend===1);await shot(p,'m13-repaired');
   await p.click('#case');a=await ready(p);assert.equal(a.hits,2);
   await p.click('#reset');await p.locator('#scrub').focus();await p.keyboard.press('End');
   a=await ready(p);assert.equal(a.hits,17);assert.equal(a.hitSteps,95);
   await p.click('#play');await p.waitForFunction(()=>window.__sheetRelax.state().pass>2&&window.__sheetRelax.state().pass<50);
   await p.click('#play');a=await ready(p);assert.equal(a.playing,false);assert.ok(a.pass<96);
   await p.click('#info');assert.ok(await p.locator('dialog').isVisible());await p.keyboard.press('Escape');
   await p.selectOption('#sample','3');a=await ready(p);assert.equal(a.hitSteps,76);assert.equal(a.hits,0);
   await p.evaluate(()=>window.__sheetRelax.jump(28));a=await ready(p);assert.equal(a.hits,72);
   await shot(p,'m13-transient');
   await p.click('#case');a=await ready(p);assert.equal(a.hitSteps,0);assert.equal(a.pass,28);
   for(const id of [1,2,4,5]){
     await p.selectOption('#sample',String(id));
     const a=await ready(p);assert.equal(a.hitSteps,0);assert.equal(a.piece,id+1);assert.equal(a.pass,96);
     console.log('样本',id+1,a.large,a.shift);
     await shot(p,'m13-'+id);
   }
   await p.click('#case');a=await ready(p);assert.ok(a.bend===2&&a.peak>.04);
   await p.click('#case');a=await ready(p);assert.ok(a.bend===0&&a.peak<1e-5);
   await p.close();
   const m=await page(b,true,'piece=4&bend=0&step=28');
   a=await ready(m);assert.equal(a.hits,72);await shot(m,'m13-mobile');
   await m.tap('#mat');await m.tap('#mobileInfo');await m.tap('#close');
   assert.equal((await ready(m)).map,false);
   const c=await m.context().newCDPSession(m);
   const points=async(x,release=false)=>c.send('Input.dispatchTouchEvent',{type:release?'touchEnd':x===35?'touchStart':'touchMove',touchPoints:release?[]:[{x:190-x,y:320,id:1},{x:190+x,y:320,id:2}]});
   await points(35);await points(64);await points(83);await points(0,true);
   assert.ok((await ready(m)).zoom>1.5);
   await m.tap('#reset');await m.setViewportSize({width:360,height:740});await shot(m,'m13-narrow');
   await m.close();
   const e=await page(b,false,'embed=1&piece=2&material&end');
   assert.ok(!await e.locator('header').isVisible()&&!await e.locator('#panel').isVisible());
   a=await ready(e);assert.equal(a.split,0);assert.ok(!a.map&&a.piece===2&&a.hitSteps===0);
   await shot(e,'m13-embed');await e.close();
   assert.deepEqual(errors,[]);console.log('桌面、触控模拟和嵌入模式通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
