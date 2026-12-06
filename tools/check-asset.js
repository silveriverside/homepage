const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const file = process.argv[2], api = process.argv[3], extra = process.argv[4] || '';
  for (const q of ['', '&embed=1']) {
    const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
    const page = await browser.newPage({ viewport: {width: 640, height: 420} });
    const errs = [];
    page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    await page.goto('file://' + path.resolve(file) + '?still=1&paused=1' + extra + q);
    await page.waitForFunction(a => !!window[a] && window[a].ready, api, { timeout: 30000 });
    const hud = await page.evaluate(() => { const h = document.querySelector('.hud'); return h ? getComputedStyle(h).display : 'none'; });
    console.log(file + (q ? ' (embed)' : ' (normal)') + ' → api: true  hud:', hud, ' errors:', errs.length ? errs : 'none');
    await browser.close();
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
