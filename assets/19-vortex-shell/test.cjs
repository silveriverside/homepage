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
 await p.goto(base+'?'+q);await p.waitForFunction(()=>window.__vortexShell?.ready);
 return p;
}
async function state(p,t=null){
 const f=await p.evaluate(t=>{if(t!==null)__vortexShell.frame(t);else __vortexShell.draw();return __vortexShell.state()},t);
 assert.equal(f.gl,0);assert(f.triangles>0);assert(Number.isFinite(f.relief));return f;
}
async function shot(p,id){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const h=await p.evaluate(()=>{const p=document.querySelector('#panel'),m=document.querySelector('main');return [m.scrollWidth-innerWidth,document.body.scrollWidth-innerWidth,p.scrollWidth-p.clientWidth]});
 assert(Math.max(...h)<=1,'溢出 '+h);
 await p.screenshot({path:join(shots,'metal19'+id+'.jpg'),quality:94});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await open(b,1420,890,'end');
 const first=await state(p);
 near(first.relief,.837201,.00001);near(first.large,.00477677);near(first.peak,.151931,.00001);
 assert.equal(first.triangles,5343);assert(await p.locator('.hud').first().isVisible());
 await shot(p,'-released');
 await state(p,1);await shot(p,'-die');
 await p.click('#tabs button:nth-child(3)');await state(p,.9);await shot(p,'-angle');
 await p.selectOption('#finish',{index:4});await state(p,2);await shot(p,'-heat');
 await p.click('#locate');await state(p);await shot(p,'-local');
 await p.click('#reset');await p.selectOption('#compare',{index:1});await p.click('#heat');await state(p,2);await shot(p,'-swap');
 await p.selectOption('#compare',{index:0});
 for(const d of [0,1,2])for(const l of [0,1,2]){
   await p.selectOption('#die',{index:d});await p.selectOption('#law',{index:l});
   const z=await state(p,0);near(z.relief,0);near(z.peak,0);assert.equal(z.law,l);assert.equal(z.die,d);
   for(const t of [.45,1,1.51,2]){
      const f=await state(p,t);assert.ok(f.peak<.6);
      if(t===1)assert.ok(f.relief>.8&&f.relief<.94);
      if(t===2)assert.ok(l===0?f.relief<.001:f.relief>.74);
   }
 }
 await p.selectOption('#die',{index:0});
 for(const j of [0,1,2,3,4,5]){
   await p.selectOption('#finish',{index:j});near((await state(p,2)).relief,first.relief,1e-8);
 }
 for(const c of [1,2,3,4]){
   await p.selectOption('#compare',{index:c});const z=await state(p,2);assert.equal(z.compare,c);
   near(z.other,[0,.000046,.9068,1,first.relief][c],.0001);
 }
 const rail=await p.locator('#split').boundingBox();
 await p.mouse.move(rail.x+15,rail.y+rail.height*.5);await p.mouse.down();await p.mouse.move(rail.x+142,rail.y+rail.height*.5);await p.mouse.up();
 assert((await state(p)).split>.56);
 await p.selectOption('#compare',{index:0});await p.selectOption('#finish',{index:0});
 const rect=await p.locator('#model').boundingBox();
 await p.mouse.click(rect.width*.62,rect.y+rect.height*.45);
 const pick=await state(p);assert.equal(pick.graph,2);
 await p.mouse.move(rect.width*.5,rect.y+rect.height*.5);await p.mouse.down();await p.mouse.move(rect.width*.53,rect.y+rect.height*.63);await p.mouse.up();
 assert.ok(Math.abs((await state(p)).pitch-pick.pitch)>.08);
 await p.mouse.wheel(0,-142);await p.waitForFunction(()=>__vortexShell.state().zoom>1.08);
 await p.click('#reset');await p.click('#help');assert(await p.locator('#info').isVisible());await p.keyboard.press('Escape');
 await state(p,.991);await p.click('#step');await p.waitForFunction(()=>__vortexShell.state().t===1&&!__vortexShell.state().playing);
 await p.click('#play');await p.waitForFunction(()=>__vortexShell.state().t>1.025);await p.click('#play');
 await p.click('#locate');const locked=await state(p,1.7);assert(locked.selected>=0&&locked.map);await p.click('#locate');
 assert.equal((await state(p)).selected,-1);
 await p.close();
 const m=await open(b,390,844,'t=1&mat=3&tab=2',true);await shot(m,'-m');
 await m.tap('#heat');assert((await state(m)).map);await m.tap('#heat');
 await m.tap('#markers button:last-child');near((await state(m)).t,2);
 await m.tap('#reset');await m.setViewportSize({width:320,height:658});await shot(m,'-small');
 await m.setViewportSize({width:825,height:413});await shot(m,'-landscape');
 await m.close();
 const e=await open(b,732,692,'embed=1&end&mat=2&die=1');assert(!(await e.locator('header').isVisible()));await shot(e,'-embed');await e.close();
 const auto=await open(b,690,504,'embed=1&law=0&compare=4');await auto.waitForFunction(()=>__vortexShell.state().t>.018);
 await auto.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('九组几何、六种外观、折角追踪、局部定位、分界线、触控、嵌入和离线回放通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1});
