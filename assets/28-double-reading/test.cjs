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
 await p.waitForFunction(()=>window.__doubleReading?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__doubleReading.state());
const cfg=(p,o,pick=true)=>p.evaluate(([o,t])=>window.__doubleReading.configure(o,t),[o,pick]);
async function snap(p,name,fullPage=false){
 const out=await p.evaluate(()=>({wide:document.body.scrollWidth-innerWidth,stage:Math.round(document.getElementById('stage').clientHeight),aside:document.querySelector('aside').scrollHeight-document.querySelector('aside').clientHeight,info:document.querySelector('#status').hidden}));
 assert.equal(out.info,true);assert.ok(out.wide<3,'页面过宽 '+JSON.stringify(out));
 await p.screenshot({path:path.join(shots,'double-'+name+'.jpg'),quality:93,fullPage});
 console.log(name,JSON.stringify(out));
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 const p=await page(b,1440,900);
 const doIt=id=>p.click('#'+id),range=(id,v)=>p.locator('#'+id).evaluate((c,k)=>{c.value=k;c.dispatchEvent(new Event('input'))},v);
 const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' 不等于 '+b);
 const inspect=async page=>{
   const s=await state(page);assert.equal(s.gl,0);assert.notEqual(s.m[0],s.m[1]);
   assert.ok(s.limit.d<1e-9+s.read.d&&s.limit.eps>=0&&s.w>=s.a-1e-10&&s.w<=1-s.a+1e-10);
   assert.ok(s.read.mean.every((y,k)=>Math.abs(y-s.read.common[k])<=s.read.d/2+1e-9));
   return s;
 };
 let s=await inspect(p);assert.equal(s.visible,3);assert.equal(s.count,1);assert.equal(s.closest.id,171);
 const H=s.height;near(H,14.9972881579);near(s.read.d,0);near(s.limit.d,0);
 await snap(p,'desk');await doIt('topRatio');
 assert.ok((await p.locator('#ratioNumbers').textContent()).includes('0.119978'));await snap(p,'ratios');
 await doIt('touchRatio');assert.equal(await p.locator('#ratioNumbers').textContent(),'精确重合');await snap(p,'identical');
 await doIt('showSecond');s=await inspect(p);assert.deepEqual(s.m.slice(0,2),[213,21]);near(s.w,3/11);
 await doIt('ratioTest');await doIt('commonRatio');await range('fraction',1);
 assert.ok((await p.locator('#ratioNumbers').textContent()).includes('0.599892'));await doIt('close');await doIt('reset');
 await doIt('topTable');await snap(p,'values');await doIt('close');
 await doIt('sources');assert.equal(await p.locator('#list button.ok').count(),4);await snap(p,'sources');
 await p.locator('#list button').first().click();
 s=await inspect(p);assert.deepEqual(s.m,[43,235,171]);near(s.read.d,0);
 const preset=i=>p.locator('#presets button').nth(i).click();
 await preset(1);s=await inspect(p);near(s.read.d,H/3);near(s.limit.eps,H/6);assert.equal(s.count,0);await snap(p,'thirds');
 await doIt('side');await snap(p,'side');await doIt('plan');
 s=await inspect(p);assert.equal(s.view,1);await snap(p,'top');
 await doIt('tilt');await preset(2);s=await inspect(p);assert.equal(s.a,.25);near(s.w,2/3);near(s.read.d,0);
 await doIt('best');s=await inspect(p);near(s.r,.2);near(s.limit.d,H/10);await snap(p,'quarter');
 await doIt('worst');s=await inspect(p);near(s.read.d,s.limit.d);await doIt('proof');await snap(p,'proof');await p.keyboard.press('Escape');
 await p.selectOption('#free',{index:1});s=await inspect(p);assert.equal(s.free,true);near(s.limit.d,H/20);near(s.read.d,s.limit.d);
 await doIt('table');await snap(p,'free');await doIt('close');
 await p.selectOption('#range',{index:3});await doIt('best');await doIt('worst');
 s=await inspect(p);near(s.r,1/11);near(s.read.d,s.limit.d);near(s.limit.eps,H/220);
 await range('w',50);await range('r',9);await range('q',38);await range('eps',.5);
 s=await inspect(p);near(s.w,.5);near(s.r,.45);near(s.q,38);near(s.eps,.5);
 await preset(3);await doIt('sources');
 assert.equal(await p.locator('#list button.ok').count(),120);assert.ok((await p.locator('#body').textContent()).includes('128 对'));await snap(p,'opposite');await doIt('close');
 await doIt('reset');await range('q',0);s=await inspect(p);assert.equal(s.count,256);
 await doIt('fold');await p.waitForFunction(()=>{const z=window.__doubleReading.state();return z.q>6&&z.q<71});await doIt('fold');
 s=await inspect(p);assert.ok(s.q>0&&s.q<72);await snap(p,'fold');
 await doIt('reset');await doIt('play');await p.waitForFunction(()=>!window.__doubleReading.state().playing);s=await inspect(p);near(s.r,1/3);
 await p.locator('#stage').scrollIntoViewIfNeeded();
 const rect=await p.locator('#stage').boundingBox();
 await p.mouse.click(rect.x+18,rect.y+34);s=await inspect(p);assert.equal(s.visible,1);await snap(p,'one');
 await doIt('tilt');await p.mouse.move(rect.x+50,rect.y+170);await p.mouse.down();await p.mouse.move(rect.x+190,rect.y+184,{steps:6});await p.mouse.up();
 assert.ok((await inspect(p)).yaw>.7);
 await doIt('resetView');
 const c=await p.locator('#compare').boundingBox(),x=c.x+47+(c.width-81)*(40+20/3)/180;
 await p.mouse.move(x,c.y+43);await p.mouse.down();await p.mouse.move(x+18,c.y+47,{steps:4});await p.mouse.up();
 s=await inspect(p);assert.ok(s.r>1/3);
 await p.locator('#masks input').first().fill('166');await p.keyboard.press('Enter');
 await doIt('pick');s=await inspect(p);assert.equal(s.m[0],166);assert.equal(s.m[2],s.closest.id);
 await p.close();
 const m=await page(b,390,844);
 await snap(m,'phone',true);await m.tap('#ratioTest');await snap(m,'phone-ratio');await m.tap('#close');await m.tap('#side');await m.tap('#presets button:nth-child(3)');await m.tap('#table');await snap(m,'phone-table');await m.tap('#close');
 await m.locator('#stage').scrollIntoViewIfNeeded();
 const b0=await m.locator('#stage').boundingBox();
 const cs=await m.context().newCDPSession(m);
 const ts=(type,ps)=>cs.send('Input.dispatchTouchEvent',{type,touchPoints:ps.map(([x,y],id)=>({x:b0.x+x,y:b0.y+y,id}))});
 await ts('touchStart',[[75,97],[170,97]]);await ts('touchMove',[[56,97],[196,97]]);await ts('touchEnd',[]);
 await m.waitForFunction(()=>window.__doubleReading.state().zoom>1.24);assert.equal((await inspect(m)).vertical,true);await m.close();
 const tiny=await page(b,320,668,'paused&mat=2&view=2&plan=1&free');await snap(tiny,'tiny',true);await inspect(tiny);await tiny.close();
 const raw=await page(b,820,548,'embed=1&labels&lens&play&plan=0');
 await raw.waitForFunction(()=>window.__doubleReading.state().r<.48);assert.equal(await raw.locator('header').first().isVisible(),false);
 await raw.mouse.click(432,128);assert.equal((await inspect(raw)).playing,'');await snap(raw,'embed');await raw.close();
 const mini=await page(b,328,306,'embed=1&labels&lens&paused');await snap(mini,'mini');await inspect(mini);await mini.close();
 const tile=await page(b,800,600,'embed=1&labels&lens&paused');await snap(tile,'preview');await tile.close();
 console.log('混合、误差、五处锚定、来源、三维转动、移动测点、折起与模拟触摸通过');
 assert.deepEqual(errs,[]);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
