const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const file = 'file://' + path.resolve(process.argv[2]);
  const out = process.argv[3] || '/workspace/shots';
  const W = +(process.argv[4] || 1000), H = +(process.argv[5] || 640);
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
  const page = await browser.newPage({ viewport: {width: W, height: H}, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text().slice(0, 1200)); });
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 1200)));
  await page.goto(file + '?still=1&t=3&paused=1');
  await page.waitForFunction(() => window.__dandelion && window.__dandelion.ready, { timeout: 60000 });
  await page.evaluate(() => window.__dandelion.renderOnce());

  // 1) 单根绒毛特写（侧视）
  const best = await page.evaluate(() => {
    const d = window.__dandelion, c = d.cam;
    const ce = Math.cos(c.el), se = Math.sin(c.el);
    const eyeDir = [Math.sin(c.az)*ce, se, Math.cos(c.az)*ce];
    let bi = 0, bd = -2;
    for (const u of d.units) { const dot = u.dir[0]*eyeDir[0] + u.dir[1]*eyeDir[1] + u.dir[2]*eyeDir[2]; if (dot > bd) { bd = dot; bi = u.id; } }
    d.solo(bi); d.lookAtUnit(bi, 0.046); d.audit(true);
    d.renderOnce();
    return bi;
  });
  await page.screenshot({ path: out + '/e2-solo.png', timeout: 120000 });
  console.log('shot e2-solo unit', best);

  // 2) 滑动捋过：从左到右扫过绒球中部
  const st = await page.evaluate(() => {
    const d = window.__dandelion;
    d.solo(-1); d.audit(false); d.setCam(0.4189, -0.1571, 0.088); d.renderOnce();
    for (let i=0;i<16;i++){ d.simTouch(380 + i*14, 300, 14, 0, 1/60); d.step(1/60, 1); }
    d.renderOnce();
    return d.state();
  });
  await page.screenshot({ path: out + '/e2-stroke.png', timeout: 120000 });
  console.log('shot e2-stroke', JSON.stringify(st));

  // 3) 点击碰一下（1.6 秒后：种子飘离）
  const pk = await page.evaluate(() => {
    const d = window.__dandelion;
    d.step(1/60, 150);
    d.poke(500, 300); d.step(1/60, 96); d.renderOnce();
    return d.state();
  });
  await page.screenshot({ path: out + '/e2-poke.png', timeout: 120000 });
  console.log('shot e2-poke', JSON.stringify(pk));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
