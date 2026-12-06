const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const jobs = [
    ['assets/02-dandelion/index.html', '__dandelion', '', 'assets/02-dandelion/preview.png'],
    ['assets/01-scales/index.html', '__scales', '&msaa=1', 'assets/01-scales/preview.png'],
  ];
  for (const [file, api, extra, out] of jobs) {
    const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
    const page = await browser.newPage({ viewport: {width: 1000, height: 640}, deviceScaleFactor: 1 });
    page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 300)));
    await page.goto('file://' + path.resolve(file) + '?embed=1&paused=1&still=1&t=3' + extra);
    await page.waitForFunction(a => !!window[a] && window[a].ready, api, { timeout: 60000 });
    await page.evaluate(a => window[a].renderOnce(), api);
    await page.waitForTimeout(file.includes('scales') ? 170000 : 8000);
    await page.screenshot({ path: out, timeout: 240000 });
    console.log('preview', out);
    await browser.close();
  }
})().catch(e => { console.error('FATAL', e); process.exit(1); });
