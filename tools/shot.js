const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const file = 'file://' + path.resolve(process.argv[2]);
  const out = process.argv[3] || '/workspace/shots';
  const W = +(process.argv[4] || 1100), H = +(process.argv[5] || 700);
  const extra = process.argv[6] || '';
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
  const page = await browser.newPage({ viewport: {width: W, height: H}, deviceScaleFactor: 1 });
  page.on('console', m => console.log('[console]', m.type(), m.text().slice(0, 3000)));
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 3000)));
  await page.goto(file + '?still=1&t=3&paused=1' + extra);
  await page.waitForFunction(() => window.__scales && window.__scales.ready, { timeout: 120000 });
  console.log('info', JSON.stringify(await page.evaluate(() => window.__scales.info())));
  const shots = JSON.parse(process.env.SHOTS || 'null') || [['01-default', null, null, null]];
  for (const [name, target, dist, js] of shots) {
    const t = Date.now();
    await page.evaluate(([target, dist, js]) => {
      if (target) window.__scales.setCam(target, dist);
      if (js) (0, eval)(js);
      window.__scales.renderOnce();
    }, [target, dist, js || null]);
    const rt = Date.now() - t;
    await page.screenshot({ path: out + '/' + name + '.png', timeout: 200000 });
    console.log('shot', name, 'render', rt + 'ms', 'total', (Date.now() - t) + 'ms');
  }
  if (process.env.INTERACT) {
    const s0 = await page.evaluate(() => ({ t: window.__scales.cam.target.slice(), d: window.__scales.cam.dist, r: window.__scales.rippleStart }));
    await page.mouse.move(300, 300); await page.mouse.down();
    await page.mouse.move(380, 330, { steps: 6 }); await page.mouse.move(460, 360, { steps: 6 });
    await page.mouse.up();
    await page.mouse.wheel(0, 400);
    await page.mouse.click(400, 300);
    const s1 = await page.evaluate(() => ({ t: window.__scales.cam.target.slice(), d: window.__scales.cam.dist, r: window.__scales.rippleStart }));
    console.log('interact before', JSON.stringify(s0));
    console.log('interact after ', JSON.stringify(s1));
    console.log('panned:', JSON.stringify(s0.t) !== JSON.stringify(s1.t), 'zoomed:', s0.d !== s1.d, 'rippled:', s1.r !== s0.r);
  }
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
