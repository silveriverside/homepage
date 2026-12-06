const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const file = process.argv[2].startsWith('http') ? process.argv[2] : 'file://' + path.resolve(process.argv[2]);
  const out = process.argv[3];
  const W = +(process.argv[4] || 1200), H = +(process.argv[5] || 800);
  const wait = +(process.argv[6] || 6000);
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl','--allow-file-access-from-files'] });
  const page = await browser.newPage({ viewport: {width: W, height: H}, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[console]', m.type(), m.text().slice(0, 400)); });
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 600)));
  page.on('requestfailed', r => console.log('[failed]', r.url().replace('file://', ''), r.failure() ? r.failure().errorText : ''));
  page.on('response', r => { if (r.status() >= 400) console.log('[http ' + r.status() + ']', r.url()); });
  await page.goto(file);
  await page.waitForTimeout(wait);
  if (out && out !== '-') { await page.screenshot({ path: out, timeout: 180000 }); console.log('shot', out); }
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
