const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
  const page = await browser.newPage({ viewport: {width: 700, height: 460} });
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 400)));
  await page.goto('file://' + path.resolve(process.argv[2]) + '?still=1&t=3&paused=1');
  await page.waitForFunction(() => window.__dandelion && window.__dandelion.ready, { timeout: 60000 });
  await page.evaluate(() => window.__dandelion.renderOnce());
  // 统计 300 次点击：释放的种子在正面 / 背面的分布（正面 = 朝向镜头）
  const r = await page.evaluate(() => {
    const d = window.__dandelion, c = d.cam;
    const ce = Math.cos(c.el), se = Math.sin(c.el);
    const eyeDir = [Math.sin(c.az)*ce, se, Math.cos(c.az)*ce];
    const dirOf = {};
    for (const u of d.units) dirOf[u.id] = u.dir;
    let front = 0, back = 0, total = 0;
    for (let k=0;k<300;k++){
      document.getElementById('bReset').click();
      d.poke(350, 230);
      for (const id of d.relIds()){
        const v = dirOf[id];
        if (!v) continue;
        total++;
        if (v[0]*eyeDir[0] + v[1]*eyeDir[1] + v[2]*eyeDir[2] > 0) front++; else back++;
      }
    }
    return {total, front, back, frontPct: +(front/total*100).toFixed(1)};
  });
  console.log('300 次点击：释放', r.total, '枚 → 正面', r.front, '背面', r.back, '（正面占', r.frontPct + '%）');
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
