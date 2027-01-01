'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const shots=path.join(__dirname,'../../shots/folding'),base=pathToFileURL(path.join(__dirname,'index.html')).href;
fs.mkdirSync(shots,{recursive:true});const errs=[];
async function page(b,w,h,query='paused'){
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<520,hasTouch:w<520,deviceScaleFactor:1});
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{errs.push(e.message);console.error(e)});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION')){console.error(m.text().slice(0,500));errs.push(m.text().slice(0,500))}});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errs.push('尝试联网')});
 await p.goto(base+'?'+query);
 if(errs.length)throw Error(errs[0]);
 await p.waitForFunction(()=>window.__sampledTime?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__sampledTime.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__sampledTime.configure(o,t),[o,pick]);
async function snap(p,name,fullPage=false){
 const out=await p.evaluate(()=>({wide:document.body.scrollWidth-innerWidth,stage:Math.round(document.getElementById('stage').clientHeight),aside:document.querySelector('aside').scrollHeight-document.querySelector('aside').clientHeight,info:document.querySelector('#status').hidden}));
 assert.equal(out.info,true);assert.ok(out.wide<3,'页面过宽 '+JSON.stringify(out));
 await p.screenshot({path:path.join(shots,'cadence-'+name+'.jpg'),quality:93,fullPage});
 console.log(name,JSON.stringify(out));
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await page(b,1440,900);
 await snap(p,'desk');
 const start=await state(p);
 console.log('起点与补看',start.start,start.shown,start.summary,'最初合格',start.base.first);
 assert.equal(start.totalFrames,10001);assert.ok(start.detail.fail===0&&start.detail.dropped>0);
 assert.equal(start.shown[1],start.start+start.detail.first);
 const inspect=async (page,selector='')=>{
   const s=await state(page),d=s.detail;
   assert.equal(s.gl,0);assert.equal(d.frames.length,s.span+1);
   assert.equal(d.keep,s.span/s.step+1);
   assert.equal(s.summary.qualified-s.summary.missed,s.base.qualified);
   assert.equal(s.phase.reduce((a,v)=>a+v.qualified,0),s.summary.qualified);
   assert.equal(s.shown[1],s.start+s.focus);
   if(!s.reveal)assert.ok(d.frames[s.focus].seen);
   if(selector==='hit')assert.ok(d.fail===0);
   if(selector==='complete')assert.ok(d.fail+d.dropped===0);
   if(selector==='gap')assert.ok(d.fail===0&&d.dropped>0);
   for(const a of s.positions.flat())assert.ok(a.every(Number.isFinite));
   return s;
 };
 const press=id=>p.click('#'+id);
 await press('toggle');const sparse=await inspect(p,'gap');assert.equal(sparse.reveal,false);assert.equal(sparse.start,start.start);
 await snap(p,'sparse');await press('toggle');assert.equal((await state(p)).focus,start.focus);
 await press('another');await inspect(p,'gap');await press('example');
 for(const [j,step]of [1,2,5,10].entries()){
   await p.locator('#stepGroup button').nth(j).click();
   const s=await inspect(p);assert.equal(s.start,start.start);assert.equal(s.step,step);
   assert.equal(s.phase.length,step);assert.equal(s.phase.reduce((a,x)=>a+x.starts,0),2991);
   if(step===1)assert.ok(!s.summary.missed&&s.detail.fail>0);
 }
 await press('refBtn');await press('numBtn');await press('side');
 await p.selectOption('#style','1');
 await p.selectOption('#span','50');await p.selectOption('#key','d');await p.selectOption('#eps','-5');
 const long=await inspect(p);assert.equal(long.threshold,.795);assert.equal(long.detail.keep,6);
 await press('home');await snap(p,'wide');
 await press('earliest');await inspect(p,'hit');await press('first');await inspect(p,'complete');
 for(let j=0;j<5;j++){
   await p.locator('#cases button').nth(j).click();const s=await inspect(p);
   assert.equal(s.k,j);
 }
 await p.selectOption('#period','1');let s=await inspect(p);assert.deepEqual(s.range,[3001,9950]);
 await press('reset');s=await inspect(p);assert.equal(s.start,start.start);
 await press('single');await press('peak');s=await inspect(p);assert.equal(s.positions.length,1);assert.equal(s.focus,s.detail.peak);
 await p.mouse.move(485,328);await p.mouse.down();await p.mouse.move(602,283,{steps:5});await p.mouse.up();assert.ok((await state(p)).cam[1]>.9);
 await press('triptych');await press('source');assert.ok(await p.isVisible('#panel'));await p.keyboard.press('Escape');
 const plot=await p.locator('#trace').boundingBox();
 await p.mouse.click(plot.x+plot.width*.50,plot.y+20);
 assert.equal((await state(p)).focus,5);
 await press('forward');assert.equal((await state(p)).focus,6);
 await p.keyboard.press('ArrowLeft');assert.equal((await state(p)).focus,5);
 await press('next');assert.equal((await state(p)).start,start.start+1);
 await press('prev');await p.selectOption('#pace','12');
 await press('play');await p.waitForFunction(()=>!window.__sampledTime.state().playing);
 assert.equal((await state(p)).focus,10);
 await cfg(p,{k:1,step:5,span:10,key:'r',period:0},'miss');await inspect(p);
 for(const e of await p.locator('#list button').all()){
   if(!await e.isEnabled())continue;
   await e.click();await inspect(p,'hit');break;
 }
 await cfg(p,{period:1,k:1,step:2},'dense');await snap(p,'late');
 await press('reset');await press('openAll');assert.equal(await p.locator('#pool .one').count(),5);
 assert.ok((await p.textContent('#pooled')).includes('4,075'));
 await p.locator('#slower button').nth(2).click();await snap(p,'all');
 await p.locator('#pool .one button').nth(4).click();let different=await inspect(p,'gap');
 assert.equal(different.start,1026);assert.equal(different.base.first,2926);
 await snap(p,'longgap');await p.close();
 const m=await page(b,390,844);
 await snap(m,'phone',true);await m.tap('#openAll');await snap(m,'phone-summary');await m.tap('#dismiss');await m.tap('#refBtn');await m.tap('#side');
 const b0=await m.locator('#stage').boundingBox();
 const cs=await m.context().newCDPSession(m);
 const ts=(type,ps)=>cs.send('Input.dispatchTouchEvent',{type,touchPoints:ps.map(([x,y],id)=>({x:b0.x+x,y:b0.y+y,id}))});
 await ts('touchStart',[[75,97],[170,97]]);await ts('touchMove',[[56,97],[196,97]]);await ts('touchEnd',[]);
 await m.waitForFunction(()=>window.__sampledTime.state().zoom>1.24);
 await m.tap('#cases button:nth-child(5)');await inspect(m);await m.close();
 const tiny=await page(b,320,646,'step=10&run=3&key=d&span=50&pick=largest');await snap(tiny,'tiny',true);await tiny.close();
 const raw=await page(b,816,550,'embed=1&labels&lens&play&style=1&step=5');
 await raw.waitForFunction(()=>window.__sampledTime.state().focus>=2);
 assert.equal(await raw.locator('header').first().isVisible(),false);await inspect(raw);await snap(raw,'embed');await raw.close();
 const tile=await page(b,800,600,'embed=1&labels&lens');await snap(tile,'preview');await tile.close();
 console.log('五条轨迹、四种间隔、稀疏和补看、窗口统计、窄屏模拟触控、嵌入回放均通过');
 assert.deepEqual(errs,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
