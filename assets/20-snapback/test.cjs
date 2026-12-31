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
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__snapback?.ready);
 return p;
}
async function state(p,t=null){
 const f=await p.evaluate(t=>{if(t!==null)__snapback.frame(t);else __snapback.draw();return __snapback.state()},t);
 assert.equal(f.gl,0);assert(f.triangles>0);assert(Number.isFinite(f.relief));return f;
}
async function shot(p,id){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const h=await p.evaluate(()=>{const p=document.querySelector('#panel'),m=document.querySelector('main');return [m.scrollWidth-innerWidth,document.body.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth]});
 assert(Math.max(...h)<=1,'溢出 '+h);
 await p.screenshot({path:join(shots,'dyn20'+id+'.jpg'),quality:94});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await open(b,1440,900,'t=0');
 const z=await state(p);near(z.relief,.54564,.00005);near(z.edgeAngle,35.66,.03);
 assert.equal(z.triangles,5343);
 await shot(p,'-rest');
 await p.click('#cross');const cross=await state(p);
 near(cross.relief,0,.000001);near(cross.extra,.708,.012);
 assert(cross.K>.696);await shot(p,'-zero');
 await p.click('#heat');await shot(p,'-sign');
 await p.click('#low');const m=await state(p);
 near(m.relief,-.11444,.001);await shot(p,'-low');await p.click('#heat');
 await p.click('#fast');near((await state(p)).K,.71577,.0001);
 await p.selectOption('#finish',{index:4});await state(p,1.03);await shot(p,'-heat');
 for(const j of [0,1,2,3,4,5]){
   await p.selectOption('#finish',{index:j});near((await state(p,0)).relief,z.relief);
 }
 for(const j of [0,1,2,3,4]){
   await p.selectOption('#case',{index:j});
   for(const t of [0,.61,1.26,2.45,2.73,4]){
     const f=await state(p,t);assert.equal(f.mode,j);
     near(f.gap+f.K+f.U+f.damping,1,2e-10);
     if(!t)near(f.relief,z.relief);
     if(t===4)near(f.relief,[-.00688,.00628,.14229,.4858,-.01786][j],.0001);
     if(j===0&&t===4)assert(Math.abs(f.gap)<.0002);
     if(j===4&&t===4)assert(f.gap>.2);
   }
   assert.equal(await p.locator('#cross').isDisabled(),j===2||j===3);
 }
 await p.selectOption('#case',{index:0});
 for(const c of [1,2,3,4,5,6]){
   await p.selectOption('#compare',{index:c});const q=await state(p,4);assert.equal(q.compare,c);
   near(q.other,[0,-.00688,.00628,.14229,.4858,-.01786,0][c],.0001);
 }
 await p.selectOption('#case',{index:3});await p.click('#locate');const a=await state(p,3.075);
 near(a.edgeAngle,0,.22);near(a.otherAngle,-29.7,.05);assert(a.tracking);
 await shot(p,'-locate');await p.click('#locate');
 await p.selectOption('#case',{index:0});await p.selectOption('#compare',{index:3});
 await p.selectOption('#finish',{index:1});await state(p,1.76);await shot(p,'-swap');
 const split0=(await state(p)).split;near(split0,.48);
 const rail=await p.locator('#split').boundingBox();
 await p.mouse.move(rail.x+15,rail.y+rail.height*.5);await p.mouse.down();await p.mouse.move(rail.x+142,rail.y+rail.height*.5);await p.mouse.up();
 assert((await state(p)).split>split0+.09);
 await p.selectOption('#compare',{index:0});await p.selectOption('#finish',{index:0});
 await p.click("#tabs button:first-child");
 const rect=await p.locator('#model').boundingBox();
 await p.mouse.click(rect.width*.62,rect.y+rect.height*.45);
 const pick=await state(p);assert.equal(pick.graph,2);assert.notEqual(pick.pin,z.pin);
 await p.mouse.move(rect.width*.5,rect.y+rect.height*.5);await p.mouse.down();await p.mouse.move(rect.width*.53,rect.y+rect.height*.63);await p.mouse.up();
 assert.ok(Math.abs((await state(p)).pitch-pick.pitch)>.08);
 await p.mouse.wheel(0,-142);await p.waitForFunction(()=>__snapback.state().zoom>1.08);
 await p.click('#reset');await p.click('#help');assert(await p.locator('#info').isVisible());await p.keyboard.press('Escape');

 await state(p,.991);await p.click('#step');near((await state(p)).t,1);
 await p.keyboard.press('ArrowRight');near((await state(p)).t,1.025);
 await p.selectOption('#rate',{index:3});await p.click('#play');
 await p.waitForFunction(()=>__snapback.state().t>1.05);
 await p.click('#play');assert(!(await state(p)).playing);
 await p.click('#markers button:last-child');near((await state(p)).t,4);
 await p.click('#long');let long=await state(p);
 assert(long.long&&long.mode===1&&long.compare===1);near(long.t,0);
 await p.click('#cross');long=await state(p);
 near(long.edgeAngle,0,.002);assert(long.relief>.42&&long.t>5&&long.t<16);
 await shot(p,'-wait');
 for(const j of [0,1,2]){
   await p.selectOption('#case',{index:j});
   await p.click('#cross');const r=await state(p);
   near(r.edgeAngle,0,.002);
   assert(r.cross>4&&r.cross<20);
   near((await state(p,40)).edgeAngle,-29.7,2);
 }
 await p.selectOption('#compare',{index:4});
 const last=await state(p,40);assert(last.compare===6);near(last.otherAngle,-29.7,.05);await shot(p,'-wait-end');
 await p.click('#short');assert(!(await state(p)).long);
 await p.close();
 const phone=await open(b,390,844,'case=1&compare=1&mat=3&low&heat',true);await shot(phone,'-mobile');
 await phone.tap('#heat');assert(!(await state(phone)).map);
 await phone.tap('#locate');assert((await state(phone)).tracking);
 await phone.tap('#reset');await phone.tap('#fast');near((await state(phone)).K,.38848,.0001);
 await phone.tap('#long');await phone.tap('#cross');await shot(phone,'-wait-mobile');
 await phone.setViewportSize({width:320,height:660});await shot(phone,'-tiny');
 await phone.setViewportSize({width:842,height:413});await shot(phone,'-landscape');await phone.close();
 const e=await open(b,760,617,'embed=1&side&cross');assert(!(await e.locator('header').isVisible()));near((await state(e)).relief,0,.000001);await shot(e,'-embed');await e.close();
 const d=await open(b,740,512,'embed=1&case=0');await d.waitForFunction(()=>__snapback.state().t>.025);await d.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('自由回弹、两种阻尼、残余模具、向后欧拉，六种外观，过零与动能定位、分界线、折角、模拟触控、离线和嵌入通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
