'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const shots=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding'),base=pathToFileURL(path.join(__dirname,'index.html')).href;
fs.mkdirSync(shots,{recursive:true});const errs=[];
async function page(b,w,h,query='paused'){
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<520,hasTouch:w<520,deviceScaleFactor:1});
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{errs.push(e.message);console.error(e)});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION')){console.error(m.text().slice(0,500));errs.push(m.text().slice(0,500))}});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errs.push('尝试联网')});
 await p.goto(base+'?'+query);
 if(errs.length)throw Error(errs[0]);
 await p.waitForFunction(()=>window.__longVisit?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__longVisit.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__longVisit.configure(o,t),[o,pick]);

const frame=async p=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const x=await state(p);assert.equal(x.gl,0);return x};
const near=(x,y,t=1e-9)=>assert.ok(Math.abs(x-y)<t,String(x)+' != '+String(y));
async function snap(p,id,fullPage=false){
 const s=await frame(p);
 const report=await p.evaluate(()=>({
     overflow:document.body.scrollWidth-innerWidth,
     side:document.querySelector('aside').scrollWidth-document.querySelector('aside').clientWidth,
     stage:Math.round(document.getElementById('stage').clientHeight),hidden:document.querySelector('#warning').hidden,
     main:document.querySelector('article').scrollWidth-document.querySelector('article').clientWidth
 }));
 assert.ok(report.overflow<3&&report.side<3&&report.main<3&&report.stage>90&&report.hidden,id+' '+JSON.stringify(report));
 if(!s.zoom||s.zoom<=1){
   const [w,h]=await p.evaluate(()=>[document.getElementById('gl').clientWidth,document.getElementById('gl').clientHeight]);
   for(const slot of s.screen)for(const pt of slot)assert.ok(pt[0]>=0&&pt[0]<=w&&pt[1]>=0&&pt[1]<=h,'姿态超出画面 '+id);
 }
 assert.ok(s.eye>=s.lo&&s.eye<=s.hi);
 if(s.frameTimes.length===2&&s.frameTimes[0]!=null)assert.ok(s.frameTimes[0]<=s.eye&&s.eye-s.frameTimes[0]<s.step&&s.frameTimes[0]%s.step===s.beat);
 assert.equal(s.frameTimes.at(-1),s.eye);
 if(s.e)assert.ok(s.e.n>0&&s.e.b<=s.e.n&&s.e.n===1+(s.e.z-s.e.a-s.span)/s.step);
 await p.screenshot({path:path.join(shots,'visit-'+id+'.jpg'),quality:94,fullPage});
 console.log(id,s.story,s.eye,s.beat,s.summary.count,s.drops,report.stage);
 return s;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
  const p=await page(b,1440,900),q=(id,i)=>p.locator('#'+id+' button').nth(i).click(),btn=id=>p.click('#'+id);
  let s=await snap(p,'desk');
  const base=s.summary;
  assert.deepEqual([s.eye,s.beat,s.drops,s.e.a,s.e.z,s.e.out,s.e.dense],[2403,2,2,2387,2997,1,2]);
  assert.deepEqual([base.count,base.n,base.b,base.cut,base.none,base.mixed,base.every],[93,4200,205,11,12,41,40]);
  near(base.w,205/4200);near(base.p,.50658892589);near(base.d,.058726478013);
  await q('phaseSteps',3);s=await snap(p,'phase');assert.ok(s.caught&&s.compare.caught&&s.drops===0);assert.deepEqual(s.frameTimes,[2403,2403]);
  await q('phaseSteps',0);s=await snap(p,'phase0');assert.equal(s.compare.row.a,2390);
  await btn('usePhase');s=await snap(p,'adopt');assert.equal(s.e.a,2390);assert.equal(s.eye,2403);
  await btn('toOriginal');await btn('prev');s=await frame(p);assert.equal(s.eye,2402);
  await btn('jump');s=await frame(p);assert.equal(s.eye,2403);
  await btn('trim');s=await snap(p,'trim');assert.ok(!s.e.left&&!s.e.right);assert.equal(s.summary.count,82);near(s.summary.w,192/2374);near(s.summary.p,.5613,5e-5);
  await btn('trim');await btn('home');
  for(let k=0;k<3;k++){await q('scores',k);s=await snap(p,'weight-'+k);assert.deepEqual(s.summary,base)}
  await btn('list');await snap(p,'list');await p.selectOption('#which','3');assert.equal(await p.locator('#table tbody tr').count(),40);
  await p.selectOption('#order',{index:1});await p.locator('[data-pick]').first().click();s=await snap(p,'short');assert.ok(s.e.b===s.e.n&&s.e.n===1);
  await btn('detail');await p.locator('[data-j]').first().click();s=await frame(p);assert.equal(s.eye,s.e.first);
  await q('stories',1);s=await snap(p,'miss');assert.equal(s.e.out,7);
  await btn('style');await btn('ghost');s=await snap(p,'points');assert.equal(s.style,1);
  await btn('view');s=await snap(p,'solo');assert.equal(s.frameTimes.length,1);
  await q('stories',2);s=await snap(p,'long');assert.deepEqual([s.e.n,s.e.b,s.e.out,s.e.right],[246,2,4,true]);
  await btn('detail');await snap(p,'all-starts');assert.equal(await p.locator('[data-j]').count(),246);
  await p.locator('[data-j="245"]').click();s=await frame(p);assert.equal(s.eye,2988);
  await q('stories',3);await q('modes',2);s=await snap(p,'split');assert.deepEqual([s.e.dense,s.e.n,s.e.b],[4,188,10]);
  const box=await p.locator('#trace').boundingBox();
  await p.mouse.click(box.x+.7*box.width,box.y+44);s=await frame(p);assert.ok(s.eye>s.lo+.6*s.e.D&&s.eye<s.lo+.75*s.e.D);
  await q('stories',4);s=await snap(p,'hidden');assert.equal(s.e.n,5);assert.equal(s.e.b,5);assert.equal(s.e.dense,1);
  await btn('longest');s=await snap(p,'recover');assert.equal(s.eye,2113);assert.equal(s.beat,3);assert.equal(s.compare.row.firstPass,2113);
  assert.ok(await p.evaluate(()=>Array.from({length:11},(_,j)=>__longVisit.sample(2113+j).ok).every(Boolean)));
  await btn('toOriginal');await btn('home');await p.selectOption('#run','2');s=await snap(p,'empty');assert.equal(s.e,null);assert.equal(s.summary.p,null);
  await p.selectOption('#period','2');s=await snap(p,'third');assert.ok(s.e&&s.e.k===2);
  await p.selectOption('#step','10');await p.selectOption('#phase','8');await p.selectOption('#run','-1');
  await p.selectOption('#span','10');s=await snap(p,'equal');near(s.summary.w,s.summary.d);
  await p.selectOption('#period','1');await p.selectOption('#limit','d0');await p.selectOption('#step','2');await p.selectOption('#span','50');s=await snap(p,'end-distance');assert.ok(s.key==='d'&&s.step===2&&s.span===50);
  for(const id of ['math','help','refNote']){await btn(id);await snap(p,id);await btn('close')}
  await btn('home');await btn('loop');await btn('allPlay');await btn('play');
  await p.waitForFunction(()=>__longVisit.state().eye>2405);await btn('play');s=await snap(p,'playing');assert.ok(!s.playing);
  const area=await p.locator('#stage').boundingBox();
  await p.mouse.move(area.x+.33*area.width,area.y+.35*area.height);await p.mouse.down();await p.mouse.move(area.x+.48*area.width,area.y+.62*area.height,{steps:6});await p.mouse.up();
  let moved=await frame(p);assert.ok(Math.abs(moved.cam[1]-s.cam[1])>.2);assert.equal(moved.value,s.value);
  await p.mouse.wheel(0,-288);await p.waitForFunction(()=>__longVisit.state().zoom>1.1);await snap(p,'rotate');
  await btn('reset');await btn('home');
  for(const width of [1233,1001,981,980,771,751,750,465,376,320]){
    await p.setViewportSize({width,height:753});await snap(p,'layout-'+width);
  }
  await p.close();
  const m=await page(b,390,844,'case=1&paused');s=await snap(m,'phone',true);
  await m.tap('#stories button:nth-child(5)');await m.tap('#longest');s=await snap(m,'phone-good',true);assert.equal(s.beat,3);
  await m.tap('#stories button:nth-child(1)');await m.tap('#phaseSteps button:nth-child(4)');s=await snap(m,'phone-phase',true);
  assert.equal(s.caught,true);await m.tap('#toOriginal');
  await m.locator('#stage').scrollIntoViewIfNeeded();
  const bb=await m.locator('#stage').boundingBox(),cdp=await m.context().newCDPSession(m);
  const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x:bb.x+x,y:bb.y+y,id}))});
  await touch('touchStart',[[102,110],[214,110]]);await touch('touchMove',[[82,107],[257,107]]);await touch('touchEnd',[]);
  await m.waitForFunction(()=>__longVisit.state().zoom>1.3);s=await snap(m,'pinch');await m.close();
  for(const [i,w,h,url] of [[0,800,600,'case=0&labels&lens'],[1,352,285,'case=3&labels&lens&chart=1'],[2,380,768,'case=4&labels&lens&beat=3'],[3,860,472,'case=1'],[4,690,488,'case=2&full&solo&lens&labels&chart=2']]){
    const e=await page(b,w,h,'embed=1&paused&'+url);assert.equal(await e.isVisible('.hud'),false);s=await snap(e,'embed-'+i);await e.close();
  }
  const v=await page(b,720,510,'embed=1&paused&case=0&lens&labels&points');
  const trial=await v.evaluate(async()=>{
    const api=__longVisit;let maxe=0,count=0,frames=0;
    for(let k=0;k<5;k++){
      api.preset(k);
      const phase=api.state(),a=phase.eye;
      if(phase.frameTimes.at(-1)!==a)throw Error('刚切换时读数不同步');
      const lo=Math.max(a-7,api.state().lo),hi=Math.min(a+7,api.state().hi);
      for(let j=lo;j<=hi;j++){
        api.seek(j);await new Promise(r=>requestAnimationFrame(r));
        const s=api.state(),value=api.sample(j);
        if(s.gl||s.frameTimes.at(-1)!==j||s.value!==value.v)throw Error('逐帧复核 '+[k,j]);
        const T=pathOf()[j],F=fit(T.p,refs[0]);
        maxe=Math.max(maxe,Math.abs(F.r-s.value));
        for(let m=1;m<10;m++)for(let n=0;n<m;n++){
          count++;maxe=Math.max(maxe,Math.abs(dist(T.p,n,m)-dist(F.x,n,m)));
        }
        frames++;
      }
    }
    return {count,frames,maxe}
  });assert.ok(trial.maxe<1e-12);console.log('抽看帧、点对、距离最大误差',trial);await v.close();
  assert.deepEqual(errs,[]);console.log('计数、相位、选择、播放、窄屏、模拟触控与嵌入检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);console.error(errs);process.exitCode=1});
