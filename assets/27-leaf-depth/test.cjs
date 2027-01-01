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
 await p.waitForFunction(()=>window.__leafDepth?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__leafDepth.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__leafDepth.configure(o,t),[o,pick]);
async function snap(p,name,fullPage=false){
 const out=await p.evaluate(()=>({wide:document.body.scrollWidth-innerWidth,stage:Math.round(document.getElementById('stage').clientHeight),aside:document.querySelector('aside').scrollHeight-document.querySelector('aside').clientHeight,info:document.querySelector('#status').hidden}));
 assert.equal(out.info,true);assert.ok(out.wide<3,'页面过宽 '+JSON.stringify(out));
 await p.screenshot({path:path.join(shots,'leaf-meter-'+name+'.jpg'),quality:93,fullPage});
 console.log(name,JSON.stringify(out));
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await page(b,1440,900);
 const doIt=id=>p.click('#'+id),range=(id,v)=>p.locator('#'+id).evaluate((c,k)=>{c.value=k;c.dispatchEvent(new Event('input'))},v);
 const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' 不等于 '+b);
 const inspect=async page=>{
   const z=await state(page);assert.equal(z.gl,0);assert.ok(z.flat>0&&z.releaseEnergyError<1e-5);
   assert.ok(z.metric.unique<=256&&z.metric.unique>=0);
   assert.ok(z.sites.every((x,i)=>x>=0&&x<=180&&(!i||x>z.sites[i-1])));
   return z;
 };
 let z=await inspect(p);
 assert.equal(z.metric.classes,256);assert.equal(z.metric.unique,256);assert.equal(z.metric.pairs,0);
 near(z.metric.minimum,7.49864407895);near(z.criticalAngle,4.837652813);
 await snap(p,'desk');
 await doIt('infer');assert.equal(await p.locator('#closest .allow').count(),1);
 assert.equal(await p.locator('#closest .allow span').first().textContent(),'85');await doIt('fillB');
 assert.equal(await p.locator('#closest .allow span').first().textContent(),'86');
 await doIt('fillBoth');assert.equal(await p.locator('#closest .allow').count(),1);
 assert.equal(await p.locator('#closest .allow span').first().textContent(),'171');await snap(p,'third');
 await p.locator('#readout input').first().fill('-18');assert.equal(await p.locator('#closest .allow').count(),0);await snap(p,'inverse');
 await doIt('close');await doIt('sheet');await snap(p,'print');
 const pending=p.waitForEvent('download');await doIt('download');const downloaded=await pending;
 const svg=await p.evaluate(()=>window.__leafDepth.sheetCode());
 assert.equal(svg,fs.readFileSync(await downloaded.path(),'utf8'));
 assert.ok(svg.includes('50、90、130、170 mm')&&svg.includes('210mm'));
 if(process.argv.includes('--print')){
   fs.writeFileSync(path.join(shots,'leaf-measure.svg'),svg);
 await p.pdf({path:path.join(shots,'leaf-measure.pdf'),preferCSSPageSize:true,printBackground:true});
 }
 await doIt('close');
await doIt('overhead');z=await inspect(p);
 assert.equal(z.view,1);
 for(let i=0;i<z.sites.length;i++)for(let k=0;k<2;k++)near(z.screens[0][i][k],z.screens[1][i][k]);
 await snap(p,'top');await doIt('side');
 await p.locator('#bias button').nth(1).click();z=await inspect(p);assert.equal(z.metric.classes,101);assert.equal(z.metric.pairs,236);
 near(z.pair.err,0);assert.ok(z.eligible.includes(85)&&z.eligible.includes(86));await snap(p,'lost');
 await doIt('witness');await snap(p,'common');await doIt('close');await doIt('infer');await doIt('fillBoth');
 assert.ok(await p.locator('#closest .allow').count()>=2);await doIt('close');
 await p.locator('#presets button').nth(2).click();z=await inspect(p);
 near(z.metric.minimum,3.74932203948);near(z.criticalAngle,9.86227808);
 assert.equal(z.metric.classes,256);assert.equal(z.sites.length,5);
 await range('rho',2);z=await inspect(p);near(z.metric.minimum,.15*z.height);
 await p.locator('#presets button').nth(5).click();z=await inspect(p);near(z.metric.minimum,.175*z.height);
 await doIt('nearest');z=await inspect(p);assert.equal(z.m[1],z.near);
 await doIt('least');z=await inspect(p);assert.deepEqual(z.m,z.firstPair);
 await doIt('witness');await doIt('setBound');z=await inspect(p);assert.ok(z.eligible.includes(z.m[1]));
 await p.keyboard.press('Escape');await doIt('reset');await range('theta',48);await range('eps',5.2);await range('rho',1);
 await doIt('atlas');await snap(p,'atlas');assert.equal(await p.locator('#gridAll button').count(),256);
 await p.locator('#gridAll button').nth(255).click();z=await inspect(p);assert.equal(z.m[0],255);
 await doIt('reset');await doIt('break');z=await inspect(p);near(z.angle,z.criticalAngle,1e-6);
 assert.ok(z.metric.pairs>0);await snap(p,'threshold');
 await doIt('play');await p.waitForFunction(()=>!window.__leafDepth.state().playing);z=await inspect(p);near(z.angle,0);assert.equal(z.metric.pairs,32640);
 await doIt('play');await p.waitForFunction(()=>window.__leafDepth.state().angle<69);await doIt('play');z=await inspect(p);assert.ok(!z.playing&&z.angle>0);
 await doIt('start');await doIt('focus');await doIt('pattern');await snap(p,'solo');
 await doIt('focus');await doIt('pattern');await p.locator('#masks .line button').first().click();z=await inspect(p);assert.equal(z.m[0],84);
 await p.selectOption('#paper',{index:2});await p.selectOption('#alpha',{index:4});await snap(p,'indigo');
 await doIt('reset');await doIt('remove');z=await inspect(p);assert.equal(z.sites.length,3);
 const plot=await p.locator('#depthPlot').boundingBox();
 await p.mouse.click(plot.x+plot.width*.12,plot.y+plot.height*.5);
 z=await inspect(p);assert.equal(z.sites.length,4);
 await range('site',50);z=await inspect(p);assert.deepEqual(z.sites,[50,90,130,170]);
 await p.mouse.move(330,280);await p.mouse.down();await p.mouse.move(500,320,{steps:4});await p.mouse.up();
 assert.ok((await inspect(p)).yaw>0);
 await doIt('showHelp');assert.ok(await p.isVisible('#overlay'));await p.keyboard.press('Escape');
 await p.close();
 const m=await page(b,390,844);
 await snap(m,'phone',true);await m.tap('#side');await m.tap('#presets button:nth-child(3)');await m.tap('#atlas');await snap(m,'phone-atlas');await m.tap('#close');
 await m.locator('#stage').scrollIntoViewIfNeeded();
 const b0=await m.locator('#stage').boundingBox();
 const cs=await m.context().newCDPSession(m);
 const ts=(type,ps)=>cs.send('Input.dispatchTouchEvent',{type,touchPoints:ps.map(([x,y],id)=>({x:b0.x+x,y:b0.y+y,id}))});
 await ts('touchStart',[[75,97],[170,97]]);await ts('touchMove',[[56,97],[196,97]]);await ts('touchEnd',[]);
 await m.waitForFunction(()=>window.__leafDepth.state().zoom>1.24);assert.equal((await inspect(m)).sites.length,5);await m.close();
 const tiny=await page(b,320,668,'paused&mat=2&view=2&plan=4&pin=3');await snap(tiny,'tiny',true);await inspect(tiny);await tiny.close();
 const raw=await page(b,820,548,'embed=1&labels&lens&play&plan=0');
 await raw.waitForFunction(()=>window.__leafDepth.state().t>.04);assert.equal(await raw.locator('header').first().isVisible(),false);
 await raw.mouse.click(432,128);assert.equal((await inspect(raw)).playing,false);await snap(raw,'embed');await raw.close();
 const tile=await page(b,800,600,'embed=1&labels&lens&paused');await snap(tile,'preview');await tile.close();
 console.log('两种零点、布点、误差、折法、动态临界、触摸和嵌入均通过');
 assert.deepEqual(errs,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
