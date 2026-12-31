'use strict';
const {chromium}=require('playwright'),{join}=require('node:path'),{pathToFileURL}=require('node:url');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base=pathToFileURL(join(__dirname,'index.html')).href,shots=process.env.FOLD_SHOTS||join(__dirname,'../../shots/folding');
fs.mkdirSync(shots,{recursive:true});
const errors=[],network=[];
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' ≠ '+b);
async function open(b,width,height,q,touch=false){
 const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text())});
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 p.setDefaultTimeout(90000);
 await p.goto(base+'?'+q);await p.waitForFunction(()=>window.__hiddenTurn?.ready);
 return p;
}
async function state(p,t=null){
 const s=await p.evaluate(t=>{if(t!==null)__hiddenTurn.frame(t);else __hiddenTurn.draw();return __hiddenTurn.state()},t);
 assert.equal(s.gl,0);return s;
}
async function snap(p,name){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const bad=await p.evaluate(()=>[document.body,document.querySelector('main'),document.querySelector('aside'),document.querySelector('#route')].map(n=>n.scrollWidth-n.clientWidth));
 assert(Math.max(...bad)<2,'横向溢出 '+bad);
 await p.screenshot({path:join(shots,'hid17-'+name+'.jpg'),quality:94});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await open(b,1340,800,'t=0');
 assert(await p.locator('header').isVisible());
 const start=await state(p);
 assert.equal(start.m,32);assert.deepEqual(start.sides.map(s=>s.up),[0,3]);
 assert.deepEqual(start.sides[0].pos.slice(0,7),start.sides[1].pos.slice(0,7));
 near(start.sides[1].one[4],3/42);await snap(p,'start');
 await p.click('#end');const end=await state(p);assert.equal(end.phase,1);await snap(p,'end');
 assert.deepEqual(end.sides[0].pos,start.sides[1].pos);
 await p.click('#catchup');await p.waitForFunction(()=>__hiddenTurn.state().extra&&__hiddenTurn.state().phase>.05);
 const running=await state(p);assert.deepEqual(running.sides[1].pos,end.sides[1].pos);
 await p.waitForFunction(()=>!__hiddenTurn.state().playing);
 const joint=await state(p);assert.deepEqual(joint.sides[0].pos,joint.sides[1].pos);await snap(p,'again');
 await p.click('#end');const again=await state(p);assert(!again.extra);assert.deepEqual(again.sides,start.sides);
 await p.click('#tabs button:nth-child(2)');await snap(p,'first');
 for(const [idx,x] of [[0,'8.39%'],[1,'16.69%'],[2,'18.40%']]){
   await p.selectOption('#aggregation',{index:idx});
   assert.equal(await p.locator('#comparison b').last().textContent(),x);
 }
 await p.locator('#time').evaluate(e=>{e.value=240;e.dispatchEvent(new Event('input'))});
 assert.equal(await p.locator('#comparison b').first().textContent(),'61.79%');
 await p.click('#tabs button:nth-child(3)');await snap(p,'memory');
 assert.deepEqual(await p.locator('#pastValues b').allTextContents(),['0.80%','4.23%']);
 await p.selectOption('#previous','2');assert.equal(await p.locator('#pastValues b').last().textContent(),'0.72%');
 await p.click('#tabs button:nth-child(4)');await snap(p,'partition');
 for(const [i,count] of [[0,8354],[1,8374],[2,8445]]){
   await p.selectOption('#startGroup',{index:i});
   for(const [cold,n] of [[0,8453],[1,count]]){
     await p.selectOption('#cold',{index:cold});
     assert.equal(await p.locator('#rounds b').last().textContent(),n.toLocaleString('en-US'));
   }
 }
 await p.click('#tabs button:first-child');
 for(let i=0;i<4;i++){
   await p.selectOption('#piece',{index:i});const s=await state(p,1);
   assert.deepEqual(s.sides.map(x=>x.up),[0,[3,7,9,14][i]]);
   if(i===1){near(s.sides[0].stop,.6254934612);assert.deepEqual(s.sides[0].hit,[0,8])}
   assert.equal(await p.locator('#matrix button').count(),42);await snap(p,'case'+i);
   await p.locator('#matrix button').nth(3).click();const r=await state(p,1);assert.equal(r.m,3);
   if(!i)assert(r.sides.every(v=>v.kind==='途中相碰'));
 }
 const result=await p.evaluate(()=>{
   let z=0,collisions=0;
   for(let i=0;i<4;i++){
     __hiddenTurn.example(i,false);
     for(let m=0;m<42;m++){
       __hiddenTurn.choose(m,false);
       if(m%7===1)__hiddenTurn.frame(1);
       for(const s of selected){z++;if(s.hit)collisions++}
     }
   }
   return [z,collisions,__hiddenTurn.state().gl];
 });
 assert.deepEqual(result,[336,74,0]);
 await p.click('#chooseMain');await state(p,1);
 await p.hover('#model0');await p.mouse.wheel(0,-120);await p.waitForFunction(()=>__hiddenTurn.state().zoom>1);
 const from=await state(p);await p.mouse.down();await p.mouse.move(133,174,{steps:5});await p.mouse.up();assert(Math.abs((await state(p)).yaw-from.yaw)>.1);
 await p.click('#reset');assert.equal((await state(p)).zoom,1);
 await p.click('#numbers');assert(!(await state(p)).numbers);
 await p.click('#help');assert(await p.locator('dialog').isVisible());await p.keyboard.press('Escape');
 await p.close();
 const m=await open(b,390,844,'end',true);await snap(m,'mobile');
 await m.tap('#catchup');await m.waitForFunction(()=>__hiddenTurn.state().extra);await m.tap('#run');
 for(const [width,height] of [[320,685],[370,750],[812,390],[484,925]]){
   await m.setViewportSize({width,height});await state(m,1);await snap(m,'w'+width);
   await m.tap('#tabs button:nth-child(2)');await snap(m,'curve'+width);await m.tap('#tabs button:first-child');
 }
 await m.close();
 const e=await open(b,800,520,'embed=1&again');
 assert(!await e.locator('header').isVisible());const s=await state(e);assert.deepEqual(s.sides[0].pos,s.sides[1].pos);
 await snap(e,'embed');await e.close();
 const u=await open(b,668,454,'embed=1');await u.waitForFunction(()=>__hiddenTurn.state().phase>.03);await u.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('两侧补转重合、336 个提议、条件概率、曲线、模拟触控、嵌入与离线检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1});
