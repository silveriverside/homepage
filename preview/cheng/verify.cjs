// 从仓库根运行。仅依赖仓库 .tools 下的 Playwright，审阅副本写入 shots/。
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
const build=require('./offline.cjs');

// 固定浏览器帧时钟，确保两趟只差一次真实的指针手势。
async function compareWaves(browser,base){
  const results=[];
  for(const touch of [false,true]){
    const page=await browser.newPage({viewport:{width:768,height:432}});
    try{
      await page.addInitScript(()=>{
        let next;
        window.requestAnimationFrame=cb=>{next=cb;window.ready=true;return 1;};
        window.step=t=>{
          next(t*1000);
          return {...document.querySelector('canvas').dataset};
        };
      });
      await page.goto(base+'?line=core&embed=1');
      await page.waitForFunction(()=>window.ready,null,{polling:50});
      const step=t=>page.evaluate(time=>window.step(time),t);
      for(let i=0;i<=32;i++) await step(i/4);
      if(touch){
        await page.mouse.move(262,235);
        await page.mouse.down();
      }
      for(let i=0;i<18;i++){
        if(touch) await page.mouse.move(262+i*14,235+24*Math.sin(i*.44));
        await step(8+(i+1)/24);
      }
      if(touch) {
        await page.mouse.up();
        const before=await step(8.76);
        await page.mouse.click(301,258);
        assert.equal((await step(8.77)).stroke,before.stroke,'轻点不应抹掉水上的笔迹');
      }
      await page.screenshot({path:path.resolve(__dirname,'../../shots/'+(touch?'主动拂水':'静候来波')+'.png')});
      let data;
      for(let i=1;i<=12;i++) data=await step(8.75+i/4);
      assert.equal(+data.stroke>3,touch);
      assert.ok(+data.crest>8.6 && +data.crest<11.75);
      results.push(+data.crest);
    }finally{await page.close();}
  }
  assert.notEqual(results[0],results[1],'两趟的峰值触发时刻应不同');
  console.log('合浪时刻，静候和拂水',...results);
}

async function verify() {
  const browser=await chromium.launch(process.env.CHENG_GPU ?
    {channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']} :
    {args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
  const base=pathToFileURL(build()).href;
  const http=process.env.CHENG_URL;
  const errors=[];
  try {
    const page=await browser.newPage({viewport:{width:768,height:432}});
    page.on('pageerror',e=>errors.push(e.message.slice(0,600)));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,600));});
    page.on('request',r=>{
      if(r.url().startsWith('http') && (!http || new URL(r.url()).origin!==new URL(http).origin)) errors.push('意外联网');
    });
    const data=()=>page.evaluate(()=>({...document.querySelector('canvas').dataset}));
    async function goto(target,options='') {
      await page.goto(target+'?'+options);
      await page.waitForSelector('canvas[data-time]',{timeout:45000});
      assert.deepEqual(errors,[]);
    }
    async function until(key,value) {
      await page.waitForFunction(([key,value])=>{
        const d=document.querySelector('canvas').dataset;
        return typeof value==='number' ? +d[key]>=value : d[key]===value;
      },[key,value],{timeout:180000});
      assert.deepEqual(errors,[]);
    }
    const shot=name=>page.screenshot({path:path.resolve(__dirname,'../../shots/'+name+'.png'),timeout:90000});
    const click=selector=>page.locator(selector).click({timeout:30000});
    console.log('Chromium',browser.version());
    const unsupported=await browser.newPage();
    unsupported.on('pageerror',e=>errors.push(e.message.slice(0,600)));
    await unsupported.addInitScript(()=>{
      const get=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,...args){
        return kind==='webgl2' ? null : get.call(this,kind,...args);
      };
    });
    for(const target of [base,http].filter(Boolean)) for(const embed of [0,1]) {
      await unsupported.goto(target+'?embed='+embed);
      assert.match(await unsupported.locator('#unavailable').innerText(),/WebGL 2/);
      assert.ok(await unsupported.locator('nav').isHidden());
    }
    await unsupported.close();
    await compareWaves(browser,base);
    console.log('模拟没有 WebGL 2 时显示设备提示');
    for (const target of [base,http].filter(Boolean)) {
      for(const quality of ['full','lite']) for(const line of ['rise','core','rooms','death']) for(const embed of [0,1]) {
        await goto(target,'line='+line+'&embed='+embed+'&quality='+quality);
        assert.equal(await page.locator('nav').isVisible(),!embed);
        const start=+(await data()).time;
        await until('time',start+.36);
        console.log(target===base?'离线':'HTTP',line,quality,'embed='+embed,'真实时钟通过');
      }
    }
    await goto(base,'at=0');
    await page.mouse.click(8,6);
    await until('time',.12);
    assert.equal((await data()).kept,'true');
    assert.ok(+(await data()).time<2.2);
    await page.mouse.down();
    await until('time',2.3);
    await page.mouse.up();
    assert.equal((await data()).kept,'false');
    await goto(base,'at=0');
    await page.mouse.move(350,198);
    await page.mouse.down();
    await page.mouse.move(168,124,{steps:4});
    await page.mouse.up();
    await until('time',2.8);
    assert.equal((await data()).kept,'false');
    await shot('轻捋');
    for(const embed of [0,1]) {
      await goto(base,'line=death&at=15.1&embed='+embed);
      if(embed) await page.mouse.click(380,200);
      else {
        assert.equal(await page.locator('#pause').textContent(),'继续');
        await click('#pause');
      }
      await until('time',15.5);
      assert.equal(await page.locator('#pause').textContent(),'暂停');
    }
    console.log('后山定帧可从按钮与画面继续');
    await goto(base,'line=rooms&at=19.4&embed=1');
    assert.ok(await page.locator('#note').isHidden());
    await page.mouse.click(382,191);
    assert.ok(await page.locator('#note').isVisible());
    await page.fill('input','山坡');
    await page.keyboard.press('Enter');
    await until('time',19.6);
    assert.ok(await page.locator('#note').isHidden());
    await goto(base,'line=rooms&at=19.4');
    for (const [kind,point] of [['turtle',[390,228]],['quantum',[520,210]]]) {
      await goto(base,'line=rooms&at=14.1&embed=1');
      const parentTime=(await data()).time;
      await page.mouse.click(...point);
      await page.waitForFunction(kind=>{
        const layer=document.querySelector('#asset-layer'), frame=document.querySelector('#asset-frame');
        return !layer.hidden && frame.title===(kind==='turtle'?'龟甲占卜':'量子场');
      },kind,{timeout:30000});
      const frame=page.frameLocator('#asset-frame');
      await frame.locator(kind==='quantum' ? '#gl' : '#c').waitFor({timeout:30000});
      await page.waitForFunction(kind=>{
        const frame=document.querySelector('#asset-frame');
        return kind==='turtle' ? frame.contentWindow.__shell?.ready===true : frame.contentWindow.__qf?.ready===true;
      },kind,{timeout:30000});
      await page.waitForTimeout(500);
      assert.equal((await data()).time,parentTime);
      await shot('素材接入-'+kind);
      await page.locator('#asset-back').click();
      await page.waitForFunction(()=>document.querySelector('#asset-layer').hidden,{timeout:30000});
    }
    console.log('奇物柜素材主体接入、父场景冻结与返回通过');
    await goto(base,'line=rooms&at=19.4');
    await page.fill('input','山坡');
    await click('#note button');
    await page.waitForFunction(()=>document.querySelector('#number').textContent==='1.143688');
    await page.fill('input','别那么阴沉。');
    await click('#note button');
    await page.waitForFunction(()=>document.querySelector('#number').textContent==='1.048596');
    assert.equal(await page.locator('input').inputValue(),'');
    await click('#next');
    await until('view','coin');
    await until('time',26.5);
    await page.mouse.click(380,210);
    await until('time',28.37);
    assert.equal(Math.abs(+(await data()).side),1);
    await shot('硬币落定');
    await click('#next');
    await until('world','sg');
    await until('view','light');
    for(const [at,sign] of [[28.1,-1],[28.63,1]]) {
      await goto(base,'line=rooms&at='+at);
      await page.mouse.click(8,6);
      await page.waitForTimeout(240);
      assert.equal(+(await data()).time,at);
      assert.equal(+(await data()).side,0);
      await page.mouse.click(385,225);
      await until('time',at+.95);
      assert.equal(+(await data()).side,sign);
      await shot(sign<0?'世界':'我');
      await until('fate',sign<0?'world':'self');
      await until('time',35.49);
      await shot(sign<0?'穿窗':'见镜');
      await until('view','corridor');
      assert.equal(+(await data()).side,sign);
    }
    await goto(base,'line=rooms&world=sg&at=3.6');
    await until('view','dark');
    await shot('童年');
    console.log('过去的来信、硬币、童年与长廊分支通过');
    await goto(base,'at=8.3');
    const fixed=(await data()).time;
    await page.waitForTimeout(520);
    assert.equal((await data()).time,fixed);
    await click('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
    await page.mouse.move(270,234);
    await page.mouse.down();
    await page.mouse.move(460,310,{steps:6});
    await page.waitForTimeout(380);
    await page.mouse.move(302,217,{steps:7});
    await page.mouse.up();
    const n=+(await data()).stroke;
    assert.ok(n>=5,'应留下可辨认的一笔');
    await shot('湖面手迹');
    await click('#change');
    await until('echo',1);
    await until('time',2.34);
    const shown=+(await data()).echo;
    assert.ok(shown>0 && shown<n,'长廊里的手迹须缺一截');
    await shot('长廊手迹');
    console.log('从湖面到长廊',n,shown);
    await page.mouse.move(370,228); await page.mouse.down();
    await until('held','true');
    await page.mouse.move(370,88);
    await until('speed',1.2);
    await page.mouse.up();
    await until('held','false');
    const stopped=(await data()).time;
    await page.waitForTimeout(650);
    assert.equal((await data()).time,stopped);
    await click('#pause');
    await until('time',+stopped+.15);
    await until('time',3.4);
    await click('#lantern');
    await until('torch','true');
    await shot('提灯');
    await click('[data-world=sg]');
    await until('world','sg');
    await until('torch','false');
    await until('view','light');
    await click('[data-world=beta]');
    await until('world','beta');
    await until('view','wolf');
    await until('view','sun');
    await until('view','hill');
    await until('view','sprout');
    await until('returning','true');
    await until('view','rise');
    await until('kept','true');
    await shot('回访');
    await click('#sound');
    await click('#play');
    await until('returning','false');
    console.log('步速与停下、提灯、SG、β、发芽与回访留种通过');
    await page.setViewportSize({width:844,height:390});
    await goto(base,'at=16');
    await shot('横屏全景');
    await page.mouse.move(372,280);
    await page.mouse.down();
    await page.mouse.move(528,232,{steps:5});
    await page.mouse.up();
    await page.mouse.wheel(0,-180);
    await shot('绕看');
    await click('[data-view=below]');
    await until('glimpse',.92);
    for(const key of ['far','quay','home','window','arch']) {
      await click('[data-view='+key+']');
      await until('view',key);
      await until('time',+(await data()).time+2.36);
      await shot('横屏-'+key);
    }
    await page.mouse.click(422,198);
    await until('view','dark');
    await click('#next');
    await until('view','coin');
    await click('#next');
    await until('view','corridor');
    await click('#change');
    await until('view','rise');
    await page.keyboard.press('Escape');
    await until('view','home');
    await page.setViewportSize({width:390,height:844});
    await until('time',+(await data()).time+2.5);
    await shot('竖屏检查');
    assert.ok(await page.locator('nav').evaluate(n=>n.getBoundingClientRect().left>=0));
    await goto(base,'line=rise&at=0');
    await shot('竖屏草叶');
    for(const pick of ['world','self','edge']){
      await goto(base,'line=rooms&at=36.6&pick='+pick+'&embed=1');
      assert.equal((await data()).fate,pick);
      await shot('竖屏-'+pick);
    }
    await goto(base,'line=death&at=5.4&lantern=1');
    await shot('竖屏提灯');
    assert.ok(await page.locator('nav').evaluate(n=>n.getBoundingClientRect().left>=0));
    console.log('镜头切换、往返、横竖屏通过');
    await page.setViewportSize({width:640,height:360});
    await goto(base,'line=tour&embed=1');
    for(const view of ['home','window','dark','study','cabinet','film','coin','outlook','corridor','wolf','sun','hill','sprout','rise']) {
      await until('view',view);
      console.log('连播通过',view);
    }
    assert.equal((await data()).returning,'true');
    assert.equal((await data()).kept,'true');
    await goto(base,'line=core&embed=1');
    for(const view of ['home','arch','dark','coin','outlook','corridor','wolf','sun','hill','sprout','rise']) {
      await until('view',view);
      if(view==='home') assert.ok(+(await data()).crest>0);
      if(view==='arch') await until('push',.93);
      if(view==='outlook') assert.equal((await data()).fate,'edge');
      console.log('主线通过',view);
    }
    assert.equal((await data()).returning,'true');
    await goto(base);
    assert.equal(await page.locator('#core').getAttribute('aria-pressed'),'true');
    await click('[data-view=window]');
    await until('view','window');
    await until('time',+(await data()).time+2.4);
    await page.mouse.click(320,181);
    await until('view','dark');
    console.log('双击打开默认主线、旧窗入屋通过');
    assert.deepEqual(errors,[]);
  } finally {
    if(errors.length) console.error(errors);
    await browser.close();
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
