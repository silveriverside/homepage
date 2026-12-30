// 只操作原件公开的坐标与时钟接口，点击、拖动、翻面和退出都走真实浏览器事件。
// 可以单独运行，也由 verify.cjs 调用。浏览器使用独立的空白存储，不碰访客卜辞。
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');

async function checkAssets(browser, base, http) {
  for (const url of [base, http].filter(Boolean)) {
    const mode = url === base ? '离线' : 'HTTP';
    const page = await browser.newPage({viewport:{width:768,height:432}, reducedMotion:'no-preference'});
    const errors = [];
    page.setDefaultTimeout(60000);
    page.on('pageerror', e => errors.push(e.message.slice(0,250)));
    page.on('console', m => { if (m.type()==='error') errors.push(m.text().slice(0,250)); });
    page.on('request', r => {
      if (r.url().startsWith('http') && new URL(r.url()).origin!==new URL(url).origin) errors.push('意外联网');
    });
    await page.addInitScript(() => {
      // 单独观察父层音频状态，不改变声音输出设备与音量。
      if (window === top) window.AudioContext = class extends AudioContext {
        constructor(...args) { super(...args); window.__roomAudio = this; }
      };
    });
    const time = () => page.locator('canvas').getAttribute('data-time');
    const at = async (embed=1) => {
      await page.goto(url+'?line=rooms&at=14.1&embed='+embed);
      await page.locator('canvas[data-view=cabinet]').waitFor();
      assert.equal(await time(),'14.100');
    };
    const open = async kind => {
      const turtle = kind==='turtle';
      await page.mouse.click(turtle?384:520,turtle?265:214);
      assert.ok(await page.locator('#asset-layer').isVisible(), '没有命中柜中入口 '+kind+'，时间 '+await time());
      await page.waitForFunction(turtle => {
        const layer=document.querySelector('#asset-layer'), frame=document.querySelector('#asset-frame');
        const doc=frame.contentWindow;
        return !layer.hidden && layer.classList.contains('ready') && !frame.inert &&
          (turtle ? doc.__shell?.ready : doc.__qf?.ready);
      },turtle);
      assert.equal(await page.locator('nav').isHidden(),true);
      const frame = await page.locator('#asset-frame').elementHandle().then(el=>el.contentFrame());
      await frame.locator(turtle ? '#c' : '#gl').waitFor();
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('#asset-frame')).opacity==='1');
      assert.deepEqual(errors,[]);
      return frame;
    };
    const stay = async () => {
      await page.waitForFunction(()=>document.querySelector('#asset-layer').hidden);
      await page.waitForTimeout(180);
      assert.equal(await page.locator('canvas').getAttribute('data-view'),'cabinet');
      assert.equal(await time(),'14.100');
      assert.ok(await page.evaluate(()=>document.activeElement===document.querySelector('canvas')));
      assert.deepEqual(errors,[]);
    };
    const shot = name => page.screenshot({path:path.resolve(__dirname,'../../shots/原件-'+mode+'-'+name+'.png'),timeout:90000});
    try {
      await at();
      const shell = await open('turtle');
      await shell.evaluate(()=>{__shell.pause(true); __shell.freeze(true);});
      const step = n=>shell.evaluate(n=>{for(let k=0;k<n;k++) __shell.step(1/60);},n);
      const state = ()=>shell.evaluate(()=>__shell.state());
      const point = ()=>shell.evaluate(()=>{
        const w=__shell.platePoint(.2,.1,__shell.state().flip);
        return __shell.screenOf(...w);
      });
      const paint = async name=>{
        await shell.evaluate(()=>__shell.renderOnce());
        await shot(name);
      };
      await paint('静置');
      const [x,y] = await point();
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+8,y+2);
      await step(72);
      assert.ok((await state()).held,'拿起真甲');
      const hold = async () => page.mouse.move(...await shell.evaluate(()=>__shell.hollowTarget(4)));
      for(let i=0;i<4;i++) { await hold(); await step(6); }
      const heat = await state();
      assert.ok(heat.heat>.04 && heat.spot>.45,'指定钻凿受热');
      await paint('受热');
      for(let i=0;i<180 && !(await state()).cracks;i++) {await hold(); await step(3);}
      assert.equal((await state()).cracks,1);
      assert.equal(await shell.evaluate(()=>__shell.inscriptions().length),1);
      await paint('裂开');
      await page.mouse.up();
      await step(210);
      assert.ok((await state()).flip && !(await state()).airborne);
      await paint('放回');
      await page.mouse.click(...await point());
      await step(60);
      assert.ok(!(await state()).flip);
      await paint('翻面');
      await step(180);
      assert.ok((await state()).read && (await state()).close>.9);
      await paint('观兆');
      await shell.locator('#ask').click();
      assert.ok(await page.evaluate(()=>document.activeElement.id==='asset-frame'));
      await page.keyboard.press('Escape');
      await stay();
      console.log(mode,'龟甲静置、拎起、受热、裂开、放回、翻面、观兆和输入框退出通过');
      // 同一页再次进入另一件原作，不刷新柜子。先让它按原来的时间自己淬火。
      const field = await open('quantum');
      const info = () => field.evaluate(()=>__qf.info());
      assert.equal((await info()).N,512);
      await shot('真空');
      await field.waitForFunction(()=>__qf.P.mode==='real' && __qf.P.m2<0,null,{timeout:120000});
      await shot('淬火');
      await field.waitForFunction(()=>__qf.P.m2<-.79,null,{timeout:120000});
      await shot('畴壁');
      await field.locator('#mE').click();
      assert.equal((await info()).mode,'euclid');
      await field.locator('#mR').click();
      assert.equal((await info()).mode,'real');
      for (const button of ['left','right']) {
        await page.mouse.move(360,190);
        await page.mouse.down({button});
        const from = await field.evaluate(()=>__qf.src.pos.slice());
        await page.mouse.move(471,226,{steps:4});
        const moved = await field.evaluate(()=>__qf.src);
        assert.ok(moved.down && (button==='left' ? moved.target>0 : moved.target<0));
        assert.notDeepEqual(moved.pos,from);
        if(button==='left') await shot('扰动');
        await page.mouse.up({button});
        assert.equal(await field.evaluate(()=>__qf.src.target),0);
      }
      await page.keyboard.press('Escape');
      await stay();
      assert.ok(await page.locator('nav').isHidden());
      console.log(mode,'量子场淬火、两种模式、正反外源拖动、重入和画布退出通过');

      // 父控件上的 Esc 不应越过奇物柜跳回湖上。普通界面与嵌入界面都要恢复。
      await at(0);
      await page.locator('#sound').click();
      await page.waitForFunction(()=>window.__roomAudio.state==='running');
      await open('turtle');
      await page.waitForFunction(()=>window.__roomAudio.state==='suspended');
      await page.locator('#asset-back').focus();
      await page.keyboard.press('Escape');
      await stay();
      assert.ok(await page.locator('nav').isVisible());
      await page.waitForFunction(()=>window.__roomAudio.state==='running');
      await page.locator('#sound').click();

      await page.locator('#pause').click();
      await open('turtle');
      const paused = await time();
      await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await page.setViewportSize({width:432,height:768});
      await page.waitForTimeout(310);
      assert.equal(await time(),paused);
      await shot('竖屏');
      await page.locator('#asset-back').click();
      await page.waitForFunction(()=>document.querySelector('#asset-layer').hidden);
      await page.waitForFunction(t=>+document.querySelector('canvas').dataset.time>+t+.08,paused);
      assert.equal(await page.locator('canvas').getAttribute('data-view'),'cabinet');
      await page.locator('#pause').click();
      await page.setViewportSize({width:768,height:432});
      await page.waitForFunction(()=>document.querySelector('canvas').clientWidth===768 && document.querySelector('canvas').clientHeight===432);
      const manual = await time();
      console.log(mode,'手动暂停',manual);
      await shot('手动暂停');
      await page.emulateMedia({reducedMotion:'reduce'});
      await open('turtle');
      await page.locator('#asset-back').click();
      await page.waitForFunction(()=>document.querySelector('#asset-layer').hidden);
      await page.waitForTimeout(190);
      assert.equal(await time(),manual);
      assert.equal(await page.locator('#pause').textContent(),'继续');
      assert.deepEqual(errors,[]);
      console.log(mode,'父层声音暂停与恢复、旋转屏幕、切回页面、继续播放、手动暂停与弱动态返回通过');
    } finally {
      if (errors.length) console.log(errors);
      await page.close();
    }
  }
}
module.exports = checkAssets;
if (require.main===module) (async()=>{
  const browser=await chromium.launch(process.env.CHENG_GPU ?
    {channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']} :
    {args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
  try {
    await checkAssets(browser,pathToFileURL(require('./offline.cjs')()).href,process.env.CHENG_URL);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
