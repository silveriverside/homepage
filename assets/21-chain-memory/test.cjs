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
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__chainMemory?.ready);
 return p;
}

async function status(p,t=null){
 const s=await p.evaluate(t=>{if(t!==null)__chainMemory.frame(t);return __chainMemory.state()},t);
 assert.equal(s.gl,0);return s;
}
async function shot(p,id,fullPage=false){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const dim=await p.evaluate(()=>{
   const panel=document.querySelector('#panel');
   return [panel.scrollWidth-panel.clientWidth,document.body.scrollWidth-innerWidth,panel.scrollHeight-panel.clientHeight]
 });
 assert(Math.max(...dim.slice(0,2))<=1,'溢出 '+[id,dim]);
 await p.screenshot({path:join(shots,'mem21-'+id+'.jpg'),quality:93,fullPage});return dim;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{

 const p=await open(b,1440,900,'t=0');
 const start=await status(p);
 near(start.prob,.34611494);near(start.forecast,.064074481);near(start.rmse,.0730380096);
 assert.equal(start.i,4224);assert.equal(start.wins,241);assert.equal(start.panels[0].code,start.panels[1].code);
 const initial=await shot(p,'start');assert(initial[2]<=1);
 const paths=()=>p.evaluate(()=>__chainMemory.paths());
 let pair=await paths();
 assert.deepEqual(pair[0].states.slice(0,2),pair[1].states.slice(0,2));
 assert.equal(pair[0].first,7);assert.equal(pair[1].first,null);
 near(pair[1].expected,1-start.prob);near(pair[0].expected,start.prob);
 await status(p,6.5);assert((await status(p)).panels.every(z=>z.turning));await shot(p,'rotate');
 await p.click('#step');const arrive=await status(p);assert.equal(arrive.t,7);assert.equal(arrive.panels[0].score,4);
 assert.equal(arrive.panels[1].score,2);await shot(p,'out');
 await p.click('#counter');let u=await status(p);
 assert.equal(u.reroll,19);assert(u.errors[1]<u.errors[2]);await shot(p,'counter');
 for(let i=0;i<14;i++){await p.click('#counter');u=await status(p);assert(u.errors[2]>=Math.min(...u.errors.slice(0,2)))}
 assert.equal(u.reroll,244);
 await p.click('#normalSplit');near((await status(p)).rmse,start.rmse);
 const select=(id,k)=>p.selectOption('#'+id,{index:k});
 for(let i=0;i<8;i++){
    await p.locator('#rows button').nth(i).click();u=await status(p);assert.equal(u.method,i);near(u.rmse,start.errors[i]);
 }
 await select('method',1);const before=await status(p);
 await p.selectOption('#prev','4');u=await status(p);near(u.t,-1);assert.equal(u.panels[0].score,4);
 assert.notEqual(u.forecast,before.forecast);near(u.prob,start.prob);await shot(p,'previous');
 await p.click('#step');near((await status(p)).t,0);
 await select('method',2);
 for(let i=0;i<8;i++){
   await select('starts',i);u=await status(p);
   if(i===1){near(u.prob,.1143,.0002);near(u.forecast,start.forecast)}
   assert.equal(u.panels[0].code,u.panels[1].code);
   assert(u.panels[0].first&&u.panels[1].first===null);
 }
 await p.fill('#which','8449');await p.locator('#which').press('Enter');await p.locator('#which').blur();
 assert.equal((await status(p)).i,8449);
 await select('starts',0);
 const counts=[[164,212,241,246,244,250],[0,186,256,256,256,256],[224,224,226,233,251,256],[10,224,254,256,256,256]];
 for(let j=0;j<4;j++){
   await select('side',j>>1);await select('weigh',j%2);
   for(let k=0;k<6;k++){
     await p.locator('#period button').nth(k).click();u=await status(p);assert.equal(u.wins,counts[j][k]);
     assert.equal(await p.locator('#counter').isDisabled(),u.wins===256);
   }
 }
 await select('pair',1);pair=await paths();assert.notDeepEqual(pair[0].states,pair[1].states);
 assert.deepEqual(pair[0].states.slice(0,2),pair[1].states.slice(0,2));
 await select('pair',2);pair=await paths();assert.deepEqual(pair[0],pair[1]);
 await p.click('#roll');await p.waitForFunction(()=>__chainMemory.state().t>.06);await p.click('#play');
 assert(!(await status(p)).playing);assert.equal((await status(p)).seed,8);
 await p.keyboard.press('ArrowRight');near((await status(p)).t,1);await p.keyboard.press('ArrowLeft');near((await status(p)).t,0);
 await p.click('#number');assert(!(await status(p)).numbers);
 await p.mouse.move(214,314);await p.mouse.down();await p.mouse.move(318,401);await p.mouse.up();
 assert(Math.abs((await status(p)).camera[0]-start.camera[0])>.4);
 await p.mouse.wheel(0,-121);await p.waitForFunction(()=>__chainMemory.state().camera[2]>1.05);
 await p.click('#reset');assert.deepEqual((await status(p)).camera,start.camera);
 await p.click('#help');assert(await p.locator('#info').isVisible());await p.keyboard.press('Escape');
 await p.setViewportSize({width:1152,height:720});await shot(p,'mid');
 await p.close();
 const m=await open(b,390,844,'t=7',true);await shot(m,'mobile',true);
 await m.tap('#step');near((await status(m)).t,8);
 await m.tap('#counter');assert.equal((await status(m)).reroll,19);
 await m.tap('#normalSplit');await m.setViewportSize({width:320,height:672});await shot(m,'tiny',true);
 await m.setViewportSize({width:758,height:396});await shot(m,'landscape',true);await m.close();
 const e=await open(b,804,540,'t=8.4&embed=1');
 assert(!(await e.locator('header').isVisible()));await shot(e,'embed');await e.close();
 const d=await open(b,780,512,'embed=1&speed=4');await d.waitForFunction(()=>__chainMemory.state().t>.07);await d.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 console.log('双路径、历史、8 种记录、24 种分组窗口、15 个例外、随机和同步、窄屏触控、离线和嵌入通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
