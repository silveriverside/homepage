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
 await p.waitForFunction(()=>window.__phaseOverlap?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__phaseOverlap.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__phaseOverlap.configure(o,t),[o,pick]);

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
 const center=s.ids[s.single?0:1];assert.equal(center,s.eye);
 if(!s.single){
  const diff=s.mode===3&&!s.kind?10:1;
  assert.equal(s.ids[0]+diff,center);assert.equal(s.ids[2]-diff,center);
 }
 await p.screenshot({path:path.join(shots,'phase-'+id+'.jpg'),quality:94,fullPage});
 console.log(id,s.story,s.eye,s.beat,s.mode,s.tag,report.stage);
 return s;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
  const p=await page(b,1440,900),q=(id,i)=>p.locator('#'+id+' button').nth(i).click(),btn=id=>p.click('#'+id);
  let s=await snap(p,'desk');

  assert.deepEqual([s.scores.v,s.scores.u,s.scores.c,s.scores.empty,s.scores.multi,s.scores.major],[93,20,90,40,24,18]);
  assert.equal(s.eye,2403);near(s.value,.1510272858349457);assert.equal(s.ok,false);
  await btn('style');await btn('ghost');s=await snap(p,'align');assert.ok(s.ghost&&s.style===1);
  await btn('style');await btn('ghost');
  let bar=await p.locator('#trace').boundingBox();
  const {cut,spacing}=s.plot;
  await p.mouse.click(bar.x+19,bar.y+cut+4.5*spacing);
  s=await snap(p,'chosen');assert.equal(s.beat,3);assert.ok((await p.textContent('#focus')).includes('采到越界点'));
  await q('cases',1);s=await snap(p,'overlap');assert.equal(s.eye,2326);assert.match(await p.textContent('#caption'),/没有共同/);
  await q('cases',2);s=await snap(p,'four');assert.match(await p.textContent('#focus'),/有 4 段/);
  await q('cases',3);s=await snap(p,'one');assert.equal(s.eye,580);
  await q('cases',4);s=await snap(p,'other');assert.equal(s.plan.eps,5);assert.equal(s.k,4);
  await q('cases',5);assert.ok((await frame(p)).wide);
  await btn('wide');assert.equal((await frame(p)).wide,false);
  await btn('list');await p.locator('#content button').first().click();s=await frame(p);assert.equal(s.story,-1);
  await p.selectOption('#run','1');await p.selectOption('#period','1');
  await p.selectOption('#step','10');await p.selectOption('#limit','d0');await p.selectOption('#span','50');
  s=await snap(p,'change');assert.deepEqual(s.plan,{period:1,key:'d',eps:0,span:50,step:10});assert.ok(s.eye>=3001);
  await q('bar',2);s=await frame(p);assert.equal(s.mode,1);assert.equal(s.plan.span,50);
  await btn('home');await btn('play');await p.waitForFunction(()=>__phaseOverlap.state().eye>=2406);
  await btn('play');await btn('next');s=await frame(p);assert.ok(!s.playing);await btn('prev');assert.equal((await frame(p)).eye,s.eye-1);
  for(const id of ['help','credit','rules']){await btn(id);assert.ok(await p.isVisible('#panel'));await btn('close')}
  await q('nav',1);s=await snap(p,'infer');assert.equal(s.tag,0);assert.deepEqual(s.free,[2403]);
  await q('cases',1);assert.equal((await frame(p)).tag,1);await q('cases',2);assert.equal((await frame(p)).tag,2);
  await q('cases',3);await q('trial',1);assert.match(await p.textContent('#toyText'),/逐点 100/);
  await q('trial',3);assert.match(await p.textContent('#toyText'),/稀疏 111/);s=await snap(p,'conflict');
  await q('trial',1);assert.match(await p.textContent('#toyText'),/逐点 001/);
  await q('nav',2);s=await snap(p,'same');assert.equal(s.rankCount,109);assert.equal(s.differences,16);
  await btn('match');s=await snap(p,'actual');assert.equal(s.differences,0);assert.equal(s.rank,40);
  await btn('pageNext');assert.ok((await frame(p)).differences>0);
  await btn('first');await btn('skip');s=await frame(p);assert.equal(s.eye,566);
  await p.selectOption('#win','3987');s=await frame(p);assert.equal(s.w,3987);assert.equal(s.d,17);
  const box=await p.locator('#map').boundingBox(),{xl,top,dx,dy}=s.grid;
  await p.mouse.click(box.x+xl+dx*38.5,box.y+top+dy*.5);s=await snap(p,'corner');assert.equal(s.w,4025);assert.equal(s.d,47);
  const digest=await p.evaluate(()=>__phaseOverlap.rows().reduce((s,t)=>s+t.count,0));assert.equal(digest,48922361856);
  await q('nav',3);s=await snap(p,'ask');assert.equal(s.stage,0);assert.deepEqual(s.ids,[382,392,402]);
  await btn('reveal');s=await snap(p,'answer');assert.equal(s.stage,1);near(s.value,.14266635982615616);
  await btn('compare');s=await snap(p,'check');assert.equal(s.stage,2);
  await btn('restart');assert.equal((await frame(p)).stage,0);
  await q('cases',1);s=await snap(p,'empty');assert.equal(s.measurement.left,55);
  await btn('reveal');assert.equal((await frame(p)).measurement.size,1);
  await btn('compare');s=await snap(p,'checked');assert.equal(s.measurement.left,0);assert.equal(s.measurement.size,34);
  for(let j of [0,14,18,19,24,32,33]){
    await q('mask',j);s=await frame(p);assert.ok(s.measurement.left>0);assert.equal(s.measurement.size,33);
    await q('mask',j);s=await frame(p);assert.equal(s.measurement.left,0);
  }
  await btn('restart');await btn('home');s=await frame(p);
  const stageBox=await p.locator('#stage').boundingBox();
  await p.mouse.move(stageBox.x+160,stageBox.y+120);await p.mouse.down();await p.mouse.move(stageBox.x+366,stageBox.y+124,{steps:6});await p.mouse.up();
  assert.ok(Math.abs((await frame(p)).cam[1]-s.cam[1])>1.5);
  await btn('reset');
  for(let [j,w,h]of [[3,320,694],[0,355,710],[1,510,710],[2,740,880],[3,981,707],[0,1090,733]]){
     await p.setViewportSize({width:w,height:h});await cfg(p,{mode:j,story:j===3?1:0});await snap(p,'width-'+w,true);
  }
  await p.close();
  const m=await page(b,390,844);s=await snap(m,'phone',true);
  await m.tap('#nav button:nth-child(3)');await m.tap('#match');s=await snap(m,'phone-hist',true);assert.equal(s.differences,0);
  await m.tap('#nav button:nth-child(4)');await m.tap('#play');s=await snap(m,'phone-read',true);assert.equal(s.stage,1);
  await m.tap('#cases button:nth-child(2)');await m.tap('#mask button:nth-child(20)');s=await snap(m,'phone-list',true);assert.equal(s.measurement.size,1);
  await m.locator('#stage').scrollIntoViewIfNeeded();
  const bb=await m.locator('#stage').boundingBox(),cdp=await m.context().newCDPSession(m);
  const touch=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x:bb.x+x,y:bb.y+y,id}))});
  await touch('touchStart',[[102,110],[214,110]]);await touch('touchMove',[[82,107],[257,107]]);await touch('touchEnd',[]);
  await m.waitForFunction(()=>__phaseOverlap.state().zoom>1.3);s=await snap(m,'pinch');await m.close();
  for(const [i,w,h,url] of [[0,800,600,'case=0&labels&lens'],[1,352,285,'mode=1&labels&lens'],[2,380,768,'mode=2&labels&lens&rank=40'],[3,860,472,'case=1'],[4,690,488,'mode=3&stage=1&lens&labels'],[5,392,268,'mode=3&case=1&stage=20&lens&labels']]){
    const e=await page(b,w,h,'embed=1&paused&'+url);assert.equal(await e.isVisible('.hud'),false);s=await snap(e,'embed-'+i);await e.close();
  }
  const v=await page(b,720,510,'embed=1&paused&case=0&lens&labels&points');
  const trial=await v.evaluate(async()=>{
    const api=__phaseOverlap;let maxe=0,count=0,frames=0;
    const dist=(p,i,j)=>Math.hypot(p[3*i]-p[3*j],p[3*i+1]-p[3*j+1],p[3*i+2]-p[3*j+2]);
    for(let k=0;k<6;k++){
      api.preset(0,k);
      const a=api.state().eye;
      const lo=Math.max(a-5,api.state().lo),hi=Math.min(a+5,api.state().hi);
      for(let j=lo;j<=hi;j++){
        api.seek(j);await new Promise(r=>requestAnimationFrame(r));
        const s=api.state(),value=api.sample(j);
        if(s.gl||s.ids[1]!==j||s.value!==value.r)throw Error('逐帧复核 '+[k,j]);
        for(let m=1;m<10;m++)for(let n=0;n<m;n++){
          count++;maxe=Math.max(maxe,Math.abs(dist(value.raw,n,m)-dist(value.fit,n,m)));
        }
        frames++;
      }
    }
    return {count,frames,maxe}
  });assert.ok(trial.maxe<1e-12);console.log('抽看帧、点对、距离最大误差',trial);await v.close();
  assert.deepEqual(errs,[]);console.log('计数、取窗、反推、分布切换、补看、窄屏、模拟触控与嵌入检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack);console.error(errs);process.exitCode=1});
