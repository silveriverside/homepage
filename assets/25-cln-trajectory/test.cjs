'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const shots=path.join(__dirname,'../../shots/folding'),base=pathToFileURL(path.join(__dirname,'index.html')).href;
const errs=[];
async function page(b,w,h,query='paused'){
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<520,hasTouch:w<520,deviceScaleFactor:1});
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{errs.push(e.message);console.error(e)});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION')){console.error(m.text().slice(0,500));errs.push(m.text().slice(0,500))}});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errs.push('尝试联网')});
 await p.goto(base+'?'+query);
 if(errs.length)throw Error(errs[0]);
 await p.waitForFunction(()=>window.__clnTrajectory?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__clnTrajectory.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__clnTrajectory.configure(o,t),[o,pick]);
async function snap(p,name,fullPage=false){
 const out=await p.evaluate(()=>({wide:document.body.scrollWidth-innerWidth,stage:Math.round(document.getElementById('stage').clientHeight),aside:document.querySelector('aside').scrollHeight-document.querySelector('aside').clientHeight,info:document.querySelector('#status').hidden}));
 assert.equal(out.info,true);assert.ok(out.wide<3,'页面过宽 '+JSON.stringify(out));
 await p.screenshot({path:path.join(shots,'cln-'+name+'.jpg'),quality:93,fullPage});
 console.log(name,JSON.stringify(out));
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await page(b,1440,900);
 await snap(p,'desk');console.log((await state(p)).readings);
 await cfg(p,{style:2,ghost:false});await snap(p,'atom');
 await cfg(p,{view:1,points:false,style:0,plot:1});await snap(p,'overlay');
 await cfg(p,{view:2,style:1,ghost:true,points:true,frames:[393,1398]});await snap(p,'points');
 await p.click('#changeRef');await snap(p,'refs');
 await p.click('#close');await p.close();
 const m=await page(b,390,844);await snap(m,'phone',true);await m.close();
 const e=await page(b,800,550,'embed=1&labels&paused&style=2');await snap(e,'embed');await e.close();
 const ui=await page(b,1280,800);
 const approx=(v,x,t=1e-8)=>assert.ok(Math.abs(x-v)<t,v+' 与 '+x+' 不符');
 const go=async (id)=>ui.locator('#'+id).click();
 const nw=(i)=>ui.locator('#runs button').nth(i);
 for(const [k,[a,b,first,second]] of [[77,1398,44,393],[23,638,60,-1],[777,887,108,-1],[406,970,188,215],[199,1467,71,1461]].entries()){
    await nw(k).click();
    const s=await state(ui);assert.deepEqual(s.frames,[a,b]);assert.equal(s.result.a,first);assert.equal(s.result.b,second);
    assert.equal(await ui.locator('#jumpR').isDisabled(),second<0);assert.equal(s.links,98);
    await go('align');const z=await state(ui);
    for(const [i,tab] of z.positions.entries()){
      const [x0,y0]=tab[0],[x1,y1]=tab[9];
      approx(Math.hypot(x0-x1,y0-y1)/z.scale,z.readings[i].d,1e-9);
    }
    await go('jumpD');assert.equal((await state(ui)).frames[0],first);
    if(second>=0){await go('jumpR');assert.equal((await state(ui)).frames[0],second)}
 }
 await nw(0).click();await go('align');await snap(ui,'aligned');
 await ui.selectOption('#span','26');
 assert.equal((await state(ui)).result.lag,2.2);
 await go('resetLimits');assert.equal((await state(ui)).result.lag,69.8);
 await go('changeRef');assert.equal(await ui.locator('#gridlist tbody tr').count(),21);
 assert.equal(await ui.locator('#gridlist .yes').count(),29);
 await ui.click('[data-ref="4"]');
 assert.equal((await state(ui)).ref,4);
 assert.deepEqual((await state(ui)).frames,[77,1398]);
 await ui.selectOption('#reference','0');
 await go('pairButton');
 await ui.locator('#target button').nth(1).click();
 await go('prev');assert.deepEqual((await state(ui)).frames,[77,1397]);await go('next');
 const box=await ui.locator('#stage').boundingBox();
 const t=await state(ui);
 const hit=t.positions[0][0];
 await ui.mouse.click(box.x+hit[0],box.y+hit[1]);assert.equal((await state(ui)).selected,0);
 await ui.mouse.move(box.x+130,box.y+145);await ui.mouse.down();await ui.mouse.move(box.x+220,box.y+127,{steps:6});await ui.mouse.up();
 assert.ok(Math.abs((await state(ui)).cam[1]-t.cam[1])>.25);
 await ui.mouse.wheel(0,-147);await ui.waitForFunction(()=>window.__clnTrajectory.state().zoom>1.08);
 await go('home');await ui.selectOption('#style',{index:2});
 await go('start');await ui.waitForFunction(()=>window.__clnTrajectory.state().frames[0]>4);
 assert.equal((await state(ui)).fixed,true);await go('play');assert.equal((await state(ui)).playing,false);
 await go('source');assert.equal(await ui.locator('#panel').isVisible(),true);await ui.keyboard.press('Escape');
 const plot=await ui.locator('#trace').boundingBox();
 await ui.mouse.click(plot.x+plot.width*.5,plot.y+40);
 assert.ok(Math.abs((await state(ui)).frames[0]-750)<30);
 await ui.locator('#plotType button').nth(1).click();await ui.mouse.click(plot.x+plot.width*.3,plot.y+plot.height*.8);
 const k=await state(ui);assert.equal(k.gl,0);
 await cfg(ui,{frames:[1499,1398],style:0});await go('play');await ui.waitForFunction(()=>!window.__clnTrajectory.state().playing);
 assert.equal((await state(ui)).frames[0],1500);
 await ui.close();
 const touch=await page(b,360,740,'paused&run=2&style=1&ref=1&point=8');
 await touch.tap('#align');await touch.tap('#points');
 const b0=await touch.locator('#stage').boundingBox();
 const session=await touch.context().newCDPSession(touch);
 const ts=(type,ps)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:ps.map(([x,y],id)=>({x:x+b0.x,y:y+b0.y,id}))});
 await ts('touchStart',[[75,135],[170,135]]);await ts('touchMove',[[55,135],[198,135]]);await ts('touchEnd',[]);
 await touch.waitForFunction(()=>window.__clnTrajectory.state().zoom>1.21);
 await touch.tap('#runs button:nth-child(5)');await touch.tap('#changeRef');await snap(touch,'tiny-refs');
 await touch.tap('[data-ref="0"]');await touch.tap('#align');await snap(touch,'tiny',true);
 assert.equal((await state(touch)).gl,0);await touch.close();
 const raw=await page(b,640,440,'embed=1&play&view=2&a=0&pace=5&style=2');
 await raw.waitForFunction(()=>window.__clnTrajectory.state().frames[0]>3);
 assert.equal(await raw.locator('header').first().isVisible(),false);
 assert.equal((await state(raw)).gl,0);await raw.close();
 console.log('五条轨迹、两种投影、阈值、定位、逐帧与自动播放、旋转、模拟触控、嵌入无报错');
 assert.deepEqual(errs,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
