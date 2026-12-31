'use strict';
const {chromium}=require('playwright'),{join}=require('node:path'),{pathToFileURL}=require('node:url');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base=pathToFileURL(join(__dirname,'index.html')).href,shots=process.env.FOLD_SHOTS||join(__dirname,'../../shots/folding');
fs.mkdirSync(shots,{recursive:true});
const errors=[],network=[];
function near(a,b,tol=1e-6){assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)}
async function open(b,width,height,q,touch=false){
 const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text())});
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 p.setDefaultTimeout(100000);
 await p.goto(base+'?'+q);await p.waitForFunction(()=>window.__releasing?.ready);
 return p;
}
async function state(p,t=null){
 const f=await p.evaluate(t=>{if(t!==null)__releasing.frame(t);else __releasing.draw();return __releasing.state()},t);
 assert.equal(f.gl,0);assert(f.triangles>0);assert(Number.isFinite(f.paper));return f;
}
async function shot(p,id){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const h=await p.evaluate(()=>{const p=document.querySelector('#panel'),m=document.querySelector('main');return [m.scrollWidth-innerWidth,document.body.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth]});
 assert(Math.max(...h)<=1,'溢出 '+h);
 await p.screenshot({path:join(shots,'rel18'+id+'.jpg'),quality:94});
}
async function select(p,key,i){
 await p.selectOption('#'+key,{index:i});await p.waitForFunction(()=>document.getElementById('activity').hidden);return state(p);
}
async function drag(p,id,n){
 await p.locator('#'+id).evaluate((e,n)=>{e.value=n;e.dispatchEvent(new Event('input'))},n);
 return state(p);
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await open(b,1420,890,'t=1');
 assert(await p.locator('header').isVisible());
 const first=await state(p);near(first.paper,90);near(first.metal,90);await shot(p,'');
 let r=await state(p,2);near(r.edge,.32360946);near(r.R,-13.71724601);near(r.paper,0);near(r.metal,0);
 await p.click('#tabs button:nth-child(2)');r=await state(p,3);near(r.R,0);near(r.M,8.41413,.00001);await shot(p,'-mold');
 await p.click('#tabs button:last-child');r=await state(p,4);near(r.M,0);near(r.paper,21.18549,.00001);near(r.metal,100/3);await shot(p,'-k');
 await p.click('#tabs button:first-child');await state(p);await shot(p,'-release');
 const a=await select(p,'mode',1);near(r.other,a.paper);near(r.paper,a.other);near(r.metal,a.metal);
 const f=await drag(p,'pressure',10);near(f.pressure,.01);assert(f.paper<10);
 r=await drag(p,'time',5000);near(r.paper,0);near(r.metal,100/3);
 await state(p,2.114);await state(p,.4);assert.deepEqual(a,await state(p,4));
 await select(p,'yield',0);r=await state(p,3);near(r.metal,0);
 await select(p,'mode',0);r=await select(p,'friction',0);near(r.paper,0);near(r.metal,0);
 await select(p,'friction',4);await select(p,'yield',1);
 await select(p,'form',1);await select(p,'finish',4);r=await state(p,1);near(r.net,0);await shot(p,'-s');
 await p.click('#spread');r=await state(p);assert(r.map);near(r.paper,90);await shot(p,'-spread');
 await p.click('#spread');await state(p,4);r=await select(p,'form',2);near(r.net,-2.73937,.00002);
 await select(p,'count',3);await select(p,'friction',7);await select(p,'bend',4);
 const baseMetal=(await state(p)).metal;for(const i of [0,1,2,3,4,5]){r=await select(p,'finish',i);near(r.metal,baseMetal)}
 for(const t of [.02,.992,1.0003,1.161,2.054,3.0001,3.521,4,4.44,4.93,4.99999,5])await state(p,t);
 await p.click('#side');near((await state(p)).pitch,-1.527);
 await p.click('#reset');const z=await state(p);near(z.zoom,1);
 await p.hover('#paper');await p.mouse.wheel(0,-110);await p.waitForFunction(()=>__releasing.state().zoom>1.05);
 await p.mouse.down();await p.mouse.move(539,244,{steps:4});await p.mouse.up();assert(Math.abs((await state(p)).yaw-z.yaw)>.04);
 await p.click('#help');assert(await p.locator('dialog').isVisible());await p.keyboard.press('Escape');
 await state(p,.94);await p.click('#step');await p.waitForFunction(()=>!__releasing.state().playing&&__releasing.state().t===1);
 await p.click('#play');await p.waitForFunction(()=>__releasing.state().t>1.01);await p.click('#play');assert(!(await state(p)).playing);
 for(const i of [1,2,1]){
   await p.click('#counter');await p.waitForFunction(()=>document.getElementById('activity').hidden);
   const f=await state(p);assert.equal(f.bias,i);assert.equal(f.t,4);assert.equal(f.n,4);assert.equal(f.gamma,.3);
   assert.ok(i===1?f.paper>f.other+.25:f.paper<f.other-.14);
   if(i===2)await shot(p,'-bias');
 }
 await p.close();
 const m=await open(b,390,844,'t=4',true);await shot(m,'-mobile');
 await m.tap('#spread');assert((await state(m)).map);await m.tap('#markers button:nth-child(3)');near((await state(m)).t,2);
 await m.tap('#markers button:nth-child(2)');near((await state(m)).t,1);await m.tap('#side');await m.tap('#reset');
 for(const [width,height] of [[360,740],[320,654],[820,390],[420,920]]){await m.setViewportSize({width,height});await shot(m,'-w'+width)}
 await m.close();
 const e=await open(b,780,596,'t=1&spread&piece=2&mat=4&embed=1');
 assert(!await e.locator('header').isVisible());await shot(e,'-view');await e.close();
 const plain=await open(b,620,490,'embed=1&piece=1');
 assert(!await plain.locator('#panel').isVisible());await plain.waitForFunction(()=>__releasing.state().t>.04);
 await plain.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('两条卸载路径、三种弯法、金属与纸张极限、重放、触控、嵌入和本地资源检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1});
