const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const file = 'file://' + path.resolve(process.argv[2]);
  const out = process.argv[3] || '/workspace/shots';
  const W = +(process.argv[4] || 1000), H = +(process.argv[5] || 640);
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
  const page = await browser.newPage({ viewport: {width: W, height: H}, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text().slice(0, 1500)); });
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 1500)));
  await page.goto(file + '?still=1&t=3&paused=1');
  await page.waitForFunction(() => window.__dandelion && window.__dandelion.ready, { timeout: 60000 });
  console.log('info', JSON.stringify(await page.evaluate(() => window.__dandelion.info())));
  const shots = JSON.parse(process.env.SHOTS || 'null') || [['d1-default', null, null, null]];
  for (const [name, az, el, dist, js] of shots) {
    const t = Date.now();
    await page.evaluate(([az, el, dist, js]) => {
      if (az !== null) window.__dandelion.setCam(az, el, dist);
      if (js) (0, eval)(js);
      window.__dandelion.renderOnce();
    }, [az, el, dist, js || null]);
    await page.screenshot({ path: out + '/' + name + '.png', timeout: 180000 });
    console.log('shot', name, (Date.now() - t) + 'ms');
  }
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
