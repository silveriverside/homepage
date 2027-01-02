'use strict';
const {chromium}=require('playwright'),{join}=require('node:path'),{pathToFileURL,fileURLToPath}=require('node:url');
const fs=require('node:fs'),assert=require('node:assert/strict');
const shots=process.env.FOLD_SHOTS||join(__dirname,'../../shots/folding');fs.mkdirSync(shots,{recursive:true});
const online=process.argv.includes('--live'),full=process.argv.includes('--all');
const url=online?'https://silveriverside.github.io/homepage/docs/折叠研究/index.html':pathToFileURL(join(__dirname,'index.html')).href;
const agents=['__foldMotion','__paperLayers','__foldLandscape','__paperCrane','__sheetRelax','__chainClocks','__metalMemory','__paperSlip','__hiddenTurn','__releasing','__vortexShell','__snapback','__chainMemory','__freePages','__pleatedLeaf','__slowRelease','__clnTrajectory','__sampledTime','__leafDepth','__doubleReading','__curvedPleats','__returnYield','__longVisit','__fourCreases','__ridgeShift','__panelClearance','__sixPlates','__phaseOverlap','__copperCollar','__openingThreshold','__oneCrease','__returningEdges','__between','__nextFrame','__ruffledRim','__turningLip','__foldedAnnulus','__concentric','cupStudy','__spiral'];
const errors=[];
async function page(browser,width,height,q){
 const p=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500,deviceScaleFactor:1});
 p.setDefaultTimeout(125000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push([m.text().slice(0,180),m.location(),p.url()])});
 p.on('request',r=>{if(!online&&/^https?:/.test(r.url()))errors.push('联网 '+r.url())});
 p.on('response',r=>{if(r.status()>=400)errors.push('资源错误 '+r.status()+' '+r.url())});
 const res=await p.goto(url+'?'+q+(online?'&v='+Date.now():''));
 if(online){
   assert.equal(res.status(),200);
   const trim=x=>x.replaceAll('\r','').trim();
   assert.ok(trim(await res.text())===trim(fs.readFileSync(join(__dirname,'index.html'),'utf8')),'上线内容有差异');
 }
 return p;
}
async function chooseMobile(page,selector){
 const nav=page.locator('#nav'),chooser=page.locator('#chooser');
 if(!(await nav.isVisible()))await chooser.tap();
 assert.equal(await chooser.getAttribute('aria-expanded'),'true');
 await page.tap(selector);
 assert.equal(await chooser.getAttribute('aria-expanded'),'false');
}
async function check(p,id,mode){
 await p.waitForFunction(([i,m])=>{
   const a=window.__foldResearch;
   return a?.ready&&a.state().current===i&&a.state().view===m;
 },[id,mode]);
 assert.equal(await p.locator('#supplement').isVisible(),(id===5||id===14||id===18||id===19||id===20||id===23||id===24||id===28||id===30||id===31||id===32||id===33||id===34||id===35||id===36||id===37||id===38)&&!(await p.locator('body').evaluate(b=>b.classList.contains('embed'))));
 assert.ok(await p.evaluate(([i,m])=>{
    const a=studies[i],b=a.modes[m][2]||{};
    return document.querySelector('#question').textContent===(b.title??a.title)&&['lead','cue','fact','caption'].every(k=>document.getElementById(k).textContent===(b[k]??a[k]));
 },[id,mode]),'图注未跟着画面改变');
 if(!online)assert.ok(await p.evaluate(()=>[...document.querySelectorAll('#nav .topic')].every(g=>{
    const a=g.querySelector('b').getBoundingClientRect(),b=g.querySelector('button').getBoundingClientRect();
    return !a.width||b.left>a.right+3||b.top>=a.bottom;
 })),'栏目名和实验名重叠');
 if(id===34||id===35||id===36||id===37||id===38)assert.equal(await p.locator('#stage footer').isVisible(),false,'器皿覆字与测量重叠');
 const loc=p.locator('#scene'),frame=await (await loc.elementHandle()).contentFrame();
 assert.deepEqual(errors,[]);
 await frame.waitForFunction(api=>window[api]?.ready,agents[id]);
 assert.ok(!(await frame.locator('.hud').first().isVisible()));
 const glState=await frame.evaluate(async()=>{
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const canvases=Array.from(document.querySelectorAll('canvas'));
   return canvases.filter(c=>c.width>80&&c.height>80&&c.offsetWidth>0)
    .map(c=>c.getContext('webgl2')).filter(Boolean).map(gl=>[gl.getError(),gl.isContextLost(),gl.drawingBufferWidth,gl.drawingBufferHeight]);
 });
 assert.ok(glState.length>0&&glState.every(v=>v[0]===0&&!v[1]&&v[2]>0&&v[3]>0),'绘图状态有异常 '+id+' / '+mode+' '+JSON.stringify(glState));
 assert.deepEqual(errors,[]);
 const extra=await p.evaluate(()=>document.body.scrollWidth-innerWidth);assert.ok(extra<=2,'横向溢出 '+extra);
 if(!online){
   const links=await p.evaluate(()=>Array.from(document.querySelectorAll('a[href]'),l=>l.href));
   for(const l of links)assert.ok(fs.existsSync(fileURLToPath(l)),l);
 }
 return frame;
}
function snap(p,name,fullPage=false){
 return p.screenshot({path:join(shots,'hub-'+(online?'web-':'')+name+'.jpg'),quality:91,fullPage});
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
   if(process.argv.includes('--switch'))return await (async (b)=>{
 const p=await page(b,1274,824,'study=03');
 await check(p,3,0);
 let transitions=0;
 for(let i=0;i<4;i++){
   for(const id of [0,1,2,3]){
     await p.click('[data-study="'+id+'"]');
     const count=await p.evaluate(id=>studies[id].modes.length,id);
     for(let mode=0;mode<count;mode++){
       await p.locator('#views button').nth(mode).click();
       const frame=await check(p,id,mode);transitions++;
       const error=await frame.evaluate(async()=>{
         await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
         const v=Array.from(document.querySelectorAll('canvas')).map(c=>c.getContext('webgl2')).filter(Boolean);
         return v.map(gl=>gl.getError());
       });
       assert.ok(error.length&&error.every(v=>v===0),'WebGL 错误 '+id+' '+mode+' '+error.join(' '));
     }
   }
   console.log('快速切换 '+transitions+' 次，控制台和 WebGL 返回值已核对');
 }
 await p.close();assert.deepEqual(errors,[]);
})(b);
   const p=await page(b,1432,896,'study=03');await check(p,3,0);await snap(p,'paper');await snap(p,'all',true);
   const ids=await p.evaluate(()=>studies.map((s,i)=>s?[i,s.default,s.modes.length]:null).filter(Boolean));
   const wanted=process.argv.find(v=>v.startsWith('--study='));
   const sample=wanted?ids.filter(row=>row[0]===+wanted.split('=')[1]):ids;
   assert.ok(sample.length,'找不到指定的研究');
   for(const [i,d,n] of sample){
     await p.click('[data-study="'+i+'"]');await check(p,i,d);
     if(i!==0&&i!==3)await snap(p,'experiment-'+i);
     if(full)for(let m=0;m<n;m++){
       if(m===d)continue;
       await p.locator('#views button').nth(m).click();await check(p,i,m);
       if(wanted)await snap(p,'experiment-'+i+'-mode-'+m);
     }
     console.log(i,full?n:1,'画面核对完毕');
   }
   if(wanted){
     const [id,d,n]=sample[0];await p.reload();await check(p,id,full&&n>1?(d===n-1?n-2:n-1):d);await p.close();
     const phone=await page(b,360,740,'study='+id);await check(phone,id,d);
     await snap(phone,'short-'+id+'-front');
     await phone.tap('#chooser');assert.equal(await phone.locator('#nav').isVisible(),true);await snap(phone,'short-'+id+'-list');
     await phone.tap('#chooser');assert.equal(await phone.locator('#nav').isVisible(),false);
     if(full)for(let k=0;k<n;k++){
       if(k===d)continue;
       await phone.locator('#views button').nth(k).tap();await check(phone,id,k);await snap(phone,'short-'+id+'-'+k);
     }
     await phone.close();assert.deepEqual(errors,[]);console.log(online?'线上':'离线','指定实验的桌面、窄屏、触控及复载通过');return;
   }
   await p.click('#entries .entry:nth-child(4)');await check(p,3,0);
   await p.click('#follow');await check(p,1,0);
   await p.locator('#views button').nth(1).click();await check(p,1,1);
   await p.reload();await check(p,1,1);await p.close();
   const m=await page(b,390,844,'');await check(m,3,0);await snap(m,'phone');
   await chooseMobile(m,'[data-study="4"]');await check(m,4,0);await snap(m,'phone-metal');
   await m.setViewportSize({width:360,height:740});await chooseMobile(m,'[data-study="5"]');await check(m,5,0);await snap(m,'phone-chain');
   await chooseMobile(m,'[data-study="7"]');await check(m,7,0);await snap(m,'phone-slip');
   await chooseMobile(m,'[data-study="8"]');await check(m,8,0);await snap(m,'phone-hidden');
   await chooseMobile(m,'[data-study="9"]');await check(m,9,0);await snap(m,'phone-release');
   await chooseMobile(m,'[data-study="10"]');await check(m,10,0);await snap(m,'phone-vortex');
   await chooseMobile(m,'[data-study="11"]');await check(m,11,0);await snap(m,'phone-snap');
   await chooseMobile(m,'[data-study="12"]');await check(m,12,0);await snap(m,'phone-memory');
   await chooseMobile(m,'[data-study="13"]');await check(m,13,0);await snap(m,'phone-edges');
   await chooseMobile(m,'[data-study="14"]');await check(m,14,0);await snap(m,'phone-leaf');
   await chooseMobile(m,'[data-study="16"]');await check(m,16,0);await snap(m,'phone-cln');
   await chooseMobile(m,'[data-study="17"]');await check(m,17,0);await snap(m,'phone-cadence');
   await chooseMobile(m,'[data-study="18"]');await check(m,18,0);await snap(m,'phone-depth');
   await chooseMobile(m,'[data-study="19"]');await check(m,19,0);await snap(m,'phone-blend');
   await chooseMobile(m,'[data-study="20"]');await check(m,20,0);await snap(m,'phone-curves');
   await chooseMobile(m,'[data-study="15"]');await check(m,15,0);await snap(m,'phone-ramp');
   await chooseMobile(m,'[data-study="21"]');await check(m,21,0);await snap(m,'phone-return');
   await chooseMobile(m,'[data-study="22"]');await check(m,22,0);await snap(m,'phone-visit');
   await chooseMobile(m,'[data-study="23"]');await check(m,23,0);await snap(m,'phone-corners');
   await chooseMobile(m,'[data-study="24"]');await check(m,24,0);await snap(m,'phone-ridges');
   await chooseMobile(m,'[data-study="25"]');await check(m,25,0);await snap(m,'phone-panel');
   await chooseMobile(m,'[data-study="26"]');await check(m,26,0);await snap(m,'phone-six');
   await chooseMobile(m,'[data-study="27"]');await check(m,27,0);await snap(m,'phone-phase');
   await chooseMobile(m,'[data-study="28"]');await check(m,28,0);await snap(m,'phone-collar');
   await chooseMobile(m,'[data-study="29"]');await check(m,29,0);await snap(m,'phone-opening');
   await chooseMobile(m,'[data-study="30"]');await check(m,30,0);await snap(m,'phone-crease');
   await chooseMobile(m,'[data-study="31"]');await check(m,31,0);await snap(m,'phone-curl');
   await chooseMobile(m,'[data-study="32"]');await check(m,32,0);await snap(m,'phone-between');
   await chooseMobile(m,'[data-study="33"]');await check(m,33,0);await snap(m,'phone-next-frame');
   await chooseMobile(m,'[data-study="34"]');await check(m,34,0);await snap(m,'phone-rim');
   await chooseMobile(m,'[data-study="35"]');await check(m,35,0);await snap(m,'phone-lip');
   await chooseMobile(m,'[data-study="36"]');await check(m,36,0);await snap(m,'phone-annulus');
   await chooseMobile(m,'[data-study="37"]');await check(m,37,0);await snap(m,'phone-concentric');
   await chooseMobile(m,'[data-study="38"]');await check(m,38,0);await snap(m,'phone-cup');
   await m.tap('#recent');await check(m,ids.at(-1)[0],ids.at(-1)[1]);
   await m.close();
   const e=await page(b,768,512,'embed=1&study=04&view=1');await check(e,4,1);
   assert.equal(await e.locator('header').isVisible(),false);await snap(e,'embed');await e.close();
   assert.deepEqual(errors,[]);console.log(online?'线上':'离线','入口、实验跳转、状态定位、复载、模拟触控、嵌入通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
