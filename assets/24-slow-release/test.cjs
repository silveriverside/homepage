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
 p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)});p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 p.setDefaultTimeout(100000);
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__slowRelease?.ready);
 return p;
}
async function state(p){
 const d=await p.evaluate(()=>window.__slowRelease.state());
 assert.equal(d.gl,0);assert.equal(d.triangles,5343);assert.equal(d.nodes,2844);assert.equal(d.edges,7843);
 assert.ok(d.library<=2);assert.ok(d.t>=0&&d.t<=d.span+1e-8);
 for(const r of d.samples){
   assert.ok(Number.isFinite(r.edge));near(r.edge,r.theta,.08);assert.ok(r.K>=0);
   near(1+r.work-r.K-r.Ut-r.Ub-r.Uf-r.damping,r.gap,1e-6);
 }
 return d;
}
async function shot(p,id,fullPage=false){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const metrics=await p.evaluate(()=>({wide:document.body.scrollWidth-innerWidth,pane:document.querySelector('aside').scrollWidth-document.querySelector('aside').clientWidth,h:document.getElementById('stage').clientHeight}));
 console.log(id,JSON.stringify(metrics));assert.equal(metrics.wide,0);assert.ok(metrics.pane<3);
 await p.screenshot({path:join(shots,'ramp-'+id+'.jpg'),quality:93,fullPage});
 return state(p);
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await open(b,1440,900,'paused');
 const ctrl=id=>p.click('#'+id),cmd=(key,arg)=>p.evaluate(([k,v])=>window.__slowRelease[k](v),[key,arg]);
 const ev=i=>p.locator('#events button').nth(i).click();
 let s=await shot(p,'desk');
 console.log('折角对照',s.samples.map(x=>[x.edge,x.theta,x.K,x.fit]));assert.deepEqual(s.ids,[10,11]);
 assert.ok(s.samples[0].edge>0&&s.samples[1].edge<0);
 const rows=await p.evaluate(()=>__slowRelease.details);
 assert.equal(rows.length,21);
 assert.ok(rows[10].maximum>rows[9].maximum&&rows[10].stop.K<rows[9].stop.K);
 await ctrl('zoomEdge');s=await shot(p,'close');
 assert.ok(s.tracking);
 for(const l of s.samples)assert.ok(l.fit&&Number.isFinite(l.fit.x));
 await p.selectOption('#finish',{index:2});await shot(p,'bronze');
 await ev(3);s=await shot(p,'peak');near(s.samples[1].K,rows[10].maximum);near(s.t,rows[10].maxT);
 await ev(4);s=await shot(p,'finish');near(s.t,32);near(s.samples[0].K,rows[9].stop.K);
 await ctrl('details');await shot(p,'energy');await ctrl('close');
 await ctrl('zoomEdge');await p.selectOption('#finish',{index:1});await shot(p,'silver');
 await ctrl('reset');await p.locator('#peakMode button').nth(1).click();s=await state(p);assert.equal(s.stop,true);
 await p.locator('#starts button').nth(1).click();s=await shot(p,'short');assert.deepEqual(s.ids,[8,9]);
 assert.ok(rows[8].maximum<rows[7].maximum);
 await ev(0);s=await state(p);near(s.samples[0].edge,0,.00002);
 await ev(1);s=await state(p);near(s.samples[1].edge,0,.00002);
 await ev(2);s=await state(p);near(s.samples[0].K,rows[7].maximum);
 await p.locator('#starts button').nth(3).click();s=await shot(p,'drag');
 assert.ok(s.samples[0].edge<0&&s.samples[1].edge>0);
 await p.locator('#curves button').nth(2).click();await ctrl('home');
 s=await state(p);near(s.t,0);near(s.samples[0].hold,75*(12/28)**4);
 await p.keyboard.press('ArrowRight');await p.waitForFunction(()=>window.__slowRelease.state().t>0);
 await p.locator('#curves button').nth(3).click();await ev(5);s=await shot(p,'late');near(s.t,48);
 await p.locator('#curves button').nth(4).click();await shot(p,'sheet');
 await ctrl('scale');s=await state(p);assert.ok(!s.full&&s.t<48);
 await ctrl('fullLog');await shot(p,'all');await ctrl('checkLate');await shot(p,'tails');assert.equal(await p.locator('#lateTable tbody tr').count(),6);await ctrl('backList');await p.locator('#body [data-id="17"][data-choose="0"]').click();
 s=await state(p);assert.equal(s.ids[0],17);near(s.t,0);near(s.samples[0].hold,75*(11/28)**4);
 await p.selectOption('#caseB','12');s=await state(p);assert.deepEqual(s.ids,[17,12]);
 await cmd('configure',{t:10,mat:4,tab:0});await shot(p,'oxide');await ctrl('resetCamera');
 await p.keyboard.press('h');s=await shot(p,'height');assert.ok(s.map);
 await ctrl('reset');await ctrl('play');await p.waitForFunction(()=>__slowRelease.state().t>30.06);await ctrl('play');s=await state(p);assert.equal(s.playing,false);
 await ctrl('home');await p.mouse.click(76,148);s=await state(p);assert.equal(s.solo,1);await p.mouse.click(113,155);s=await state(p);assert.equal(s.solo,0);
 const r=await p.locator('#trace').boundingBox();
 await p.mouse.click(r.x+r.width*.44,r.y+r.height*.64);await p.waitForFunction(()=>__slowRelease.state().t>5);
 await p.mouse.move(134,150);await p.mouse.down();await p.mouse.move(205,228,{steps:4});await p.mouse.up();
 s=await state(p);assert.ok(s.yaw>.54);
 await ctrl('reset');await ctrl('help');await p.keyboard.press('Escape');
 const view=await p.locator('#peaks').boundingBox();
 await p.mouse.click(view.x+60,view.y+51);s=await state(p);assert.deepEqual(s.ids,[2,3]);
 // 每条路径的几个关键时刻都要真正解码顶点并求回放几何的折角。
 const chk=await p.evaluate(()=>{
   let worst=0,mis=0;
   for(let id=1;id<=21;id++){
     const r=route(id);
     for(const z of [0,r.T,r.zero,r.maxT,r.T+40]){
       const y=shapeAt(r,z,Q,src.initial),a=angle(y,edge),d=kinetics(r,z);
       worst=Math.max(worst,Math.abs(a-d.edge));
       mis=Math.max(mis,Math.abs(1+d.work-d.K-d.Ut-d.Ub-d.Uf-d.damping-d.gap));
     }
     if(!state.ids.includes(id))library.delete(id);
   }
   return {worst,mis};
 });
 console.log('105 个关键姿态',chk);assert.ok(chk.worst<.08&&chk.mis<1e-6);
 await p.close();
 const m=await open(b,390,844,'paused',true);
 s=await shot(m,'phone',true);await m.tap('#all');await m.tap('#checkLate');await shot(m,'phone-tail');assert.ok(await m.locator('#lateTable').evaluate(e=>e.scrollWidth<=e.clientWidth+1));await m.tap('#close');assert.equal(s.stack,true);
 await m.tap('#zoomEdge');await shot(m,'phone-close');
 await m.tap('#starts button:nth-child(2)');await m.tap('#details');await shot(m,'phone-table');await m.tap('#close');
 await m.locator('#stage').scrollIntoViewIfNeeded();
 const box=await m.locator('#stage').boundingBox();
 const client=await m.context().newCDPSession(m);
 const touch=(type,pts)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x:x+box.x,y:y+box.y,id}))});
 await touch('touchStart',[[73,88],[190,88]]);await touch('touchMove',[[44,88],[217,88]]);await touch('touchEnd',[]);
 await m.waitForFunction(()=>__slowRelease.state().zoom>1.25);await state(m);await m.close();
 const tiny=await open(b,320,660,'paused&pair=2&mat=5',true);await shot(tiny,'tiny',true);await tiny.close();
 const e=await open(b,820,548,'embed=1&play&labels&lens&close&at=middle&pair=0&mat=2');
 await e.waitForFunction(()=>__slowRelease.state().t>30.01);await e.mouse.click(411,177);s=await shot(e,'embed');assert.equal(s.playing,false);
 assert.equal(await e.locator('header').first().isVisible(),false);await e.close();
 const mini=await open(b,328,308,'embed=1&paused&labels&lens&mat=1');await shot(mini,'mini');await mini.close();
 const tile=await open(b,800,600,'embed=1&paused&labels&lens&mat=2&close');await shot(tile,'preview');await tile.close();
 assert.deepEqual(network,[]);assert.deepEqual(errors,[]);console.log('全部路径与主要交互均已核对');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1})
