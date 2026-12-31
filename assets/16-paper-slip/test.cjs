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
 await p.goto(base+'?'+q);await p.waitForFunction(()=>window.__paperSlip?.ready);
 return p;
}
async function state(p,t=null){
 const f=await p.evaluate(t=>{if(t!==null)__paperSlip.frame(t);else __paperSlip.draw();return __paperSlip.state()},t);
 assert.equal(f.gl,0);assert(f.triangles>0);assert(f.strain<.05);return f;
}
async function shot(p,id){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const h=await p.evaluate(()=>{const p=document.querySelector('#panel'),m=document.querySelector('main');return [m.scrollWidth-innerWidth,document.body.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth]});
 assert(Math.max(...h)<=1,'溢出 '+h);
 await p.screenshot({path:join(shots,'slip16'+id+'.jpg'),quality:94});
}
async function select(p,key,i){
 await p.selectOption('#'+key,{index:i});return state(p);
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
 const first=await state(p);near(first.edge,1.05*Math.PI/2);near(first.inside,first.edge/2);near(first.strain,0);await shot(p,'');
 await p.click('#spread');let r=await state(p);assert(r.map);near(r.R,first.R);near(r.edge,first.edge);
 await p.click('#spread');r=await select(p,'rule',2);near(r.R/first.R,64);near(r.edge,0);near(r.strain,.525*Math.PI/120);
 r=await select(p,'rule',3);near(r.R,64*first.R);near(r.inside,0);
 r=await select(p,'form',1);near(r.R,first.R);near(r.edge,0);near(r.inside,first.inside);
 await select(p,'finish',1);await shot(p,'-s');
 r=await select(p,'rule',1);near(r.edge,-.23441331);near(r.inside,.55198113);
 await p.click('#tabs button:last-child');await shot(p,'-friction');
 r=await select(p,'form',0);near(r.edge,1.07613718);
 const back=await drag(p,'time',2000);near(back.edge,.32360946);near(back.a,0);assert(back.friction>0);await shot(p,'-back');
 await state(p,.74);const repeat=await state(p,2);assert.deepEqual(repeat,back);
 const f=await state(p,4);near(f.friction,54.98570599);
 r=await select(p,'form',2);await state(p,1);await select(p,'rule',0);
 r=await select(p,'probe',1);near(r.edge,0);near(r.inside,0);assert(r.peak>.4);
 r=await select(p,'probe',0);near(r.inside,first.edge/4);
 await select(p,'count',3);await select(p,'thick',2);r=await drag(p,'bend',145);assert(r.peak>1.35);
 for(const i of [0,1,2,3]){r=await select(p,'finish',i);near(r.edge,0)}
 await select(p,'rule',1);
 for(const g of [1,5,16]){
   r=await drag(p,'friction',g);assert.equal(r.gamma,g);assert(r.friction>0);
   for(const t of [.02,.992,1.0003,1.161,2.054,3.0001,3.521,4])await state(p,t);
 }
 await p.click('#side');near((await state(p)).pitch,-1.52);
 await p.click('#reset');const z=await state(p);near(z.zoom,1);
 await p.hover('#paper');await p.mouse.wheel(0,-110);await p.waitForFunction(()=>__paperSlip.state().zoom>1.05);
 await p.mouse.down();await p.mouse.move(539,244,{steps:4});await p.mouse.up();assert(Math.abs((await state(p)).yaw-z.yaw)>.04);
 await p.click('#help');assert(await p.locator('dialog').isVisible());await p.keyboard.press('Escape');
 await state(p,.94);await p.click('#step');await p.waitForFunction(()=>!__paperSlip.state().playing&&__paperSlip.state().t===1);
 await p.click('#play');await p.waitForFunction(()=>__paperSlip.state().t>1.01);await p.click('#play');assert(!(await state(p)).playing);
 await p.close();
 const m=await open(b,390,844,'t=1&piece=1',true);await shot(m,'-m');
 await m.tap('#spread');assert((await state(m)).map);await m.tap('#markers button:nth-child(3)');near((await state(m)).t,2);
 await m.tap('#markers button:nth-child(2)');near((await state(m)).t,1);await m.tap('#side');await m.tap('#reset');
 for(const [width,height] of [[360,740],[320,654],[820,390],[420,920]]){await m.setViewportSize({width,height});await shot(m,'-w'+width)}
 await m.close();
 const e=await open(b,780,596,'t=1&spread&piece=2&lens&embed=1');
 assert(!await e.locator('header').isVisible());assert(await e.locator('#loupe').isVisible());await shot(e,'-view');await e.close();
 const plain=await open(b,620,490,'embed=1&piece=1');
 assert(!await plain.locator('#loupe').isVisible());await plain.waitForFunction(()=>__paperSlip.state().t>.04);
 await plain.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('四种层间约束、三种弯法、回程重放、极端参数、触控、嵌入、本地资源检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1});
