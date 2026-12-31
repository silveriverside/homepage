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
 await p.waitForFunction(()=>window.__chainClocks?.ready||!document.querySelector('#err').hidden);
 assert.deepEqual(errors,[]);
 return p;
}
async function ready(p,wait=true){
 await p.waitForFunction(w=>window.__chainClocks.ready,wait);
 const a=await p.evaluate(()=>window.__chainClocks.state());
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
   const p=await page(b,false,'step=61');
   let a=await ready(p);assert.equal(a.chains[0].first,61);await shot(p,'n14');
   await p.locator('#scrub').press('End');a=await ready(p);
   assert.ok(Math.abs(a.chains[0].hit-.24488863)<1e-7&&Math.abs(a.chains[1].hit-.0237155)<1e-7);
   assert.ok(a.chains.every(c=>c.hit>=c.now&&c.eq===a.chains[0].eq));
   await shot(p,'n14end');
   await p.selectOption('#rule',{index:2});a=await ready(p);assert.equal(a.chains[1].reachable,24);assert.equal(a.chains[1].hit,0);
   await p.click('#tabs button:nth-child(2)');await p.click('#all');assert.equal(await p.locator('table').count(),3);await shot(p,'n14-table');
   await p.click('#close');await p.selectOption('#rule',{index:1});await p.click('#tabs button:nth-child(3)');
   a=await ready(p);assert.ok(a.chains[0].jump<a.chains[0].eq);assert.equal(a.metric,2);await shot(p,'n14jump');
   await p.selectOption('#rule',{index:3});await p.click('#seed');a=await ready(p);
   assert.equal(a.seed,17);assert.deepEqual(a.chains[0],a.chains[1]);
   await p.click('#tabs button:nth-child(1)');
   await p.click('#chart',{position:{x:72,y:35}});a=await ready(p);assert.ok(a.t>0&&a.t<120);
   await p.selectOption('#temp',{index:0});await p.selectOption('#start',{index:1});await p.selectOption('#preset',{index:1});a=await ready(p);
   assert.equal(a.k,1);assert.equal(a.s,1);assert.equal(a.ti,0);
   const q=await p.locator('#chain1').boundingBox();
   await p.mouse.move(q.x+q.width/2,q.y+q.height/2);await p.mouse.down();await p.mouse.move(q.x+q.width/2+100,q.y+q.height/2+10,{steps:5});await p.mouse.up();await p.mouse.wheel(0,-180);
   await p.waitForFunction(()=>window.__chainClocks.state().zoom>1.1);a=await ready(p);assert.ok(a.yaw>0);
   await p.click('#reset');await p.evaluate(()=>window.__chainClocks.jump(0));await p.click('#play');
   await p.waitForFunction(()=>window.__chainClocks.state().t>2);await p.click('#play');a=await ready(p);assert.equal(a.playing,false);assert.ok(a.t<240);
   await p.click('#next');assert.ok((await ready(p)).t>a.t);
   await p.close();
   const m=await page(b,true,'step=155');await shot(m,'n14-mobile');
   await m.tap('#tabs button:nth-child(3)');await shot(m,'n14-mjump');
   await m.tap('#how');assert.ok(await m.locator('dialog').isVisible());await m.tap('#close');
   const c=await m.context().newCDPSession(m);
   const points=async(x,release=false)=>c.send('Input.dispatchTouchEvent',{type:release?'touchEnd':x===27?'touchStart':'touchMove',touchPoints:release?[]:[{x:95-x,y:245,id:1},{x:95+x,y:245,id:2}]});
   await points(27);await points(46);await points(67);await points(0,true);
   assert.ok((await ready(m)).zoom>1.5);await m.tap('#reset');
   await m.setViewportSize({width:360,height:740});await m.selectOption('#rule',{index:2});await m.tap('#tabs button:nth-child(1)');await shot(m,'n14-narrow');
   await m.close();
   const e=await page(b,false,'embed=1&rule=2&step=3');a=await ready(e);assert.equal(a.t,3);assert.equal(a.rule,2);
   assert.ok(!await e.locator('header').isVisible()&&!await e.locator('#panel').isVisible());await shot(e,'n14-embed');
   await e.close();assert.deepEqual(errors,[]);console.log('与概率表相符，桌面、模拟触控、嵌入检查完成');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
