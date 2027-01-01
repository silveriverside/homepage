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
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__pleatedLeaf?.ready);
 return p;
}

async function status(p,t=null){
 const s=await p.evaluate(t=>{if(t!==null)__pleatedLeaf.frame(t);return __pleatedLeaf.state()},t);
 assert.equal(s.gl,0);return s;
}
async function shot(p,id,fullPage=false){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const dim=await p.evaluate(()=>{
   const panel=document.querySelector('#panel');
   return [panel.scrollWidth-panel.clientWidth,document.body.scrollWidth-innerWidth,panel.scrollHeight-panel.clientHeight]
 });
 assert.ok(Math.max(...dim.slice(0,2))<=1,id+' 横向溢出 '+dim);
 await p.screenshot({path:join(shots,'leaf23-'+id+'.jpg'),quality:93,fullPage});return dim;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{

 const p=await open(b,1440,900,'t=-.44');
 const select=async(k,j)=>p.selectOption('#'+k,{index:j}),click=async k=>p.click('#'+k);
 const btn=async(k,j)=>p.locator('#'+k+' button').nth(j).click();
 const f=await status(p);
 assert.deepEqual(f.masks,[255,85]);near(f.readings[0].area,f.readings[1].area,1e-10);
 near(f.readings[0].first,.6237338732);near(f.readings[1].first,.746679487);
 assert.equal(f.triangles,2344);
 assert.ok((await shot(p,'desk'))[2]<=2);
 const z=await status(p,0);near(z.readings[0].q,72);near(z.readings[1].u,0);await shot(p,'held');
 const markers=p.locator('.ticks button');
 for(let j=0;j<2;j++){await markers.nth(j+2).click();near((await status(p)).readings[j].area,.9)}
 await status(p,.523);await shot(p,'release');
 for(let j=1;j<5;j++)await select('graphs',j);
 await status(p,1.22);await shot(p,'balance');await select('graphs',0);
 const g=await p.locator('#chart').boundingBox();await p.mouse.click(g.x+g.width*.68,g.y+45);
 const t=(await status(p)).t;assert.ok(t>2&&t<2.6);
 await click('sheet');await shot(p,'sheet');
 const svg=await p.evaluate(()=>__pleatedLeaf.template());
 assert.equal(svg.trim(),fs.readFileSync(join(__dirname,'叶形纸-50-255-85.svg'),'utf8').trim().replaceAll('\r',''));
 const pending=p.waitForEvent('download');await click('download');const d=await pending;
 assert.equal(d.suggestedFilename(),'叶形纸-50-255-85.svg');
 assert.equal(fs.readFileSync(await d.path(),'utf8'),svg);
 await click('close');await status(p,0);await btn('views',1);
 near((await status(p)).rimGap,0,1e-12);await shot(p,'merge');
 await btn('scenes',3);const r=await status(p);
 assert.equal(r.alpha,0);near(r.rimGap,.1146753531953,1e-7);await shot(p,'diff');
 await btn('views',2);await shot(p,'side');
 await btn('views',3);const u=await status(p);await shot(p,'fix');
 for(const v of [-1,.25,.845,1.88,3.5]){
   const s=await status(p,v);near(s.unit,u.unit);
   for(let j=0;j<2;j++)for(let k=0;k<2;k++)near(s.stems[j][k],u.stems[j][k]);
 }
 await click('home');await btn('scenes',2);const e=await status(p);
 near(e.readings[0].first,.37791354);near(e.readings[1].first,1.16473419);assert.ok(e.readings[1].U>e.readings[0].U);
 await select('ratio',1);const control=await status(p);near(control.readings[0].U,control.readings[1].U);assert.ok(control.readings[1].first>control.readings[0].first);
 await btn('bRow',0);
 const same=await status(p,.3);near(same.readings[0].q,same.readings[1].q);
 await btn('aRow',7);assert.deepEqual((await status(p)).masks,[128,0]);
 await select('alpha',4);await select('damping',1);await select('material',1);await select('focus',1);
 await click('creases');await shot(p,'lines');assert.equal((await status(p)).pattern,1);
 const free=await status(p,3.45);assert.ok(free.readings.every(z=>z.loss===0&&z.maxError<3e-6));
 await click('creases');await click('home');await btn('scenes',0);
 await select('damping',2);await select('material',2);await status(p,1.5);await shot(p,'slow');
 await btn('scenes',0);await click('showMap');await shot(p,'atlas');
 await click('fastest');assert.equal(await p.inputValue('#code'),'192');
 await click('slowest');assert.equal(await p.inputValue('#code'),'1');await shot(p,'pair');
 await click('applyPair');assert.deepEqual((await status(p)).masks,[0,1]);
 await click('showMap');await select('which',7);await p.fill('#code','85');await click('applyA');
 assert.deepEqual((await status(p)).masks,[85,1]);
 const colors=await p.evaluate(()=>[__pleatedLeaf.duration(255),__pleatedLeaf.duration(192),__pleatedLeaf.duration(85),__pleatedLeaf.duration(1,50,0,.04)]);
 for(const [j,u] of [.62373387,.37469603,.74667949,1.21718291].entries())near(colors[j],u);
 await btn('scenes',1);await select('material',3);await select('focus',2);await shot(p,'ivory');
 const box=await p.locator('#leaf').boundingBox();
 await p.mouse.move(box.x+370,box.y+154);await p.mouse.down();await p.mouse.move(box.x+415,box.y+189);await p.mouse.up();
 await p.mouse.wheel(0,-140);await p.waitForFunction(()=>__pleatedLeaf.state().zoom>1);
 near((await status(p)).yaw,f.yaw+.405);
 await p.locator('h1').click();await p.keyboard.press('r');near((await status(p)).zoom,1);
 await p.keyboard.press('ArrowRight');near((await status(p)).t,.002);await click('forward');near((await status(p)).t,.004);
 await click('help');assert.ok(await p.isVisible('#guide'));await p.keyboard.press('Escape');
 await markers.nth(4).click();await click('play');await p.waitForFunction(()=>__pleatedLeaf.state().playing&&__pleatedLeaf.state().t>-.98);
 await click('play');assert.ok(!(await status(p)).playing);await p.close();
 const m=await open(b,390,844,'t=-.46&mat=1',true);
 await shot(m,'phone',true);await m.locator('#bRow button').last().tap();assert.equal((await status(m)).masks[1],213);
 await m.tap('#showMap');await shot(m,'map-mobile');
 await m.tap('#fastest');await m.tap('#applyB');assert.equal((await status(m)).masks[1],192);
 await m.setViewportSize({width:320,height:666});await m.evaluate(()=>window.scrollTo(0,0));await shot(m,'tiny',true);
 await m.tap('#showMap');await shot(m,'map-tiny');await m.tap('#return');
 await m.setViewportSize({width:768,height:1024});await shot(m,'tablet',true);await m.close();
 const em=await open(b,812,562,'t=-.4&embed=1');await shot(em,'wall');
 assert.ok(!(await em.isVisible('header')));await status(em,.53);await em.close();
 const q=await open(b,345,345,'embed=1&t=0&pair=3&view=1&labels',true);
 near((await status(q)).rimGap,.1146753531953,1e-7);await shot(q,'embed');await q.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('交互、定机位、投影、求解、折痕图、总览、触控与嵌入通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
