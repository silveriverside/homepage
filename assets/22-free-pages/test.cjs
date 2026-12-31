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
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__freePages?.ready);
 return p;
}

async function status(p,t=null){
 const s=await p.evaluate(t=>{if(t!==null)__freePages.frame(t);return __freePages.state()},t);
 assert.equal(s.gl,0);return s;
}
async function shot(p,id,fullPage=false){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const dim=await p.evaluate(()=>{
   const panel=document.querySelector('#panel');
   return [panel.scrollWidth-panel.clientWidth,document.body.scrollWidth-innerWidth,panel.scrollHeight-panel.clientHeight]
 });
 assert.ok(Math.max(...dim.slice(0,2))<=1,id+' 横向溢出 '+dim);
 await p.screenshot({path:join(shots,'page22-'+id+'.jpg'),quality:93,fullPage});return dim;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{

 const p=await open(b,1440,900,'t=1');
 const select=async(k,j)=>p.selectOption('#'+k,{index:j}),click=async k=>p.click('#'+k);
 const choose=async(k,v)=>p.selectOption('#'+k,String(v));
 const btn=async(k,j)=>p.locator('#'+k+' button').nth(j).click();
 const inspect=async x=>{
   const s=await status(p);near(s.pos,x);near(s.left,s.min+x*s.range);
   near(s.micro[0].start,s.left);near(s.micro[1].start,s.right);near(s.micro[0].scale,s.micro[1].scale);
   assert.ok(s.drift<1e-10);return s;
 };
 const ini=await inspect(.5);near(ini.range,.1542145867644);
 near(ini.left,-ini.right);near(ini.deg,135);assert.ok((await shot(p,'top'))[2]<=2);
 await p.focus('#position');await p.keyboard.press('Home');const left=await inspect(0);
 near(left.left,.0827322934);near(left.right,-.2369468801);
 await p.keyboard.press('End');const right=await inspect(1);
 near(right.left,.2369468801);near(right.right,-.0827322934);
 near(left.U,right.U);near(left.D,right.D);await click('equal');await inspect(.5);
 await btn('experiments',1);const plus=await inspect(.5);near(plus.range,0);
 assert.ok(await p.isDisabled('#position'));assert.ok(plus.left<left.left+.001);
 await choose('balance',-.001);const minus=await inspect(.5);near(minus.left,-plus.right);
 await btn('experiments',2);const back=await inspect(.5);assert.ok(back.back===.01);near(back.range,0);
 assert.ok(back.left>left.left+.01&&back.left<right.left-.01);
 await choose('balance',0);await choose('back',0);
 for(const gap of [0,.125,.25,.5,.75]){
   await choose('gap',gap);
   near((await inspect(.5)).range,.15*gap*(.75*Math.PI-.3));
 }
 await choose('gamma',3);near((await inspect(.5)).range,0);
 await choose('angle',45);await choose('gamma',.1);near((await inspect(.5)).range,.15*.75*(.25*Math.PI-.1));
 await choose('angle',135);await choose('gamma',.3);await btn('experiments',0);
 await status(p,.44);await shot(p,'bend');await click('spread');assert.ok((await status(p)).map);await shot(p,'layers');
 await click('press');assert.ok((await status(p)).showPressure);await shot(p,'pressure');
 await select('finish',1);await select('finish',2);await select('finish',0);
 await click('spread');await click('hinge');
 let v=await status(p);near(v.delta,.2615103);near(v.t,4);
 await shot(p,'pin');
 const checks=[];
 for(const [i,delta] of [[0,.26151],[1,.17275],[2,-.15043],[3,.11368]]){
   await btn('fixed',i);const a=await status(p);
   near(a.delta,delta,.00003);checks.push(a.delta);near(a.deg,a.angles[0]);
   await select('direct',1);const d=await status(p);near(d.deg,a.angles[1]);assert.equal(a.serial,d.serial);
   await select('direct',0);
 }
 await select('bias',2);
 for(let i=0;i<4;i++){await btn('fixed',i);near((await status(p)).delta,checks[[2,1,0,3][i]])}
 await choose('pages',8);await choose('gamma',0);
 for(let i=0;i<3;i++){
   await select('piece',i);near((await status(p,4)).deg,0);near((await status(p,1)).deg,135);
 }
 await choose('gamma',5);await click('press');await shot(p,'wave');
 await click('side');near((await status(p)).pitch,-Math.PI/2);await shot(p,'side');
 await click('reset');const box=await p.locator('#paper').boundingBox();
 await p.mouse.move(box.x+400,box.y+210);await p.mouse.down();await p.mouse.move(box.x+475,box.y+240);await p.mouse.up();
 await p.mouse.wheel(0,-180);await p.waitForFunction(()=>__freePages.state().zoom>1);
 near((await status(p)).yaw,ini.yaw+.675);
 await p.keyboard.press('r');near((await status(p)).zoom,1);await p.keyboard.press('ArrowRight');near((await status(p)).t,1+1/96);
 await click('step');near((await status(p)).t,1+2/96);
 await btn('marks',5);near((await status(p)).load,0);near((await status(p)).deg,0);
 await click('pads');await click('help');assert.ok(await p.isVisible('#info'));await p.keyboard.press('Escape');
 await click('play');await p.waitForFunction(()=>__freePages.state().playing&&__freePages.state().t>.01);await click('play');assert.ok(!(await status(p)).playing);
 await p.close();
 const m=await open(b,390,844,'t=1&pos=0',true);await shot(m,'phone',true);
 const range=await m.locator('#position').boundingBox();assert.ok(range.y<650);
 await m.touchscreen.tap(range.x+range.width*.85,range.y+range.height/2);assert.ok((await status(m)).pos>.7);
 await m.tap('#spread');assert.ok((await status(m)).map);
 await m.setViewportSize({width:320,height:666});await shot(m,'tiny',true);
 await m.tap('#hinge');await m.locator('#fixed button').last().tap();near((await status(m)).delta,.11368,.00003);
 await m.setViewportSize({width:768,height:930});await shot(m,'tablet',true);await m.close();
 const e=await open(b,808,540,'t=.75&embed=1');await shot(e,'embed');
 assert.ok(!(await e.isVisible('.hud')));assert.ok((await status(e)).triangles>1200);await e.close();
 const l=await open(b,332,288,'embed=1&lens&pos=1&t=1',true);
 near((await status(l)).micro[0].start,.23694688);assert.ok(await l.isVisible('#micro'));assert.ok(!(await l.isVisible('#position')));
 await shot(l,'lens');await l.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('两页区间、剖面与贴合、四个对齐点、镜像、两种路径、操作和嵌入通过。',checks);
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
