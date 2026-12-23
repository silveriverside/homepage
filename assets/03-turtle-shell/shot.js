// 出图：node shot.js rest heat cracks glow
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const names = process.argv.slice(2);
  const W = +(process.env.W || 960), H = +(process.env.H || 600);
  const Q = (process.env.Q ? '&q=' + process.env.Q : '') + (process.env.UI ? '&ui=1' : '');
  fs.mkdirSync(path.resolve(__dirname, 'shots'), { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  for (const name of names) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const logs = [];
    page.on('console', m => logs.push(m.type() + ': ' + m.text()));
    page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
    const t0 = Date.now();
    await page.goto('file://' + path.resolve(__dirname, 'index.html') + '?shot=' + name + Q, { timeout: 150000 });
    try {
      await page.waitForFunction(() => window.__shell && window.__shell.state, null, { timeout: 90000 });
      await page.waitForTimeout(2500);
      const st = await page.evaluate(() => window.__shell.state());
      console.log(name, JSON.stringify(st), (Date.now() - t0) + 'ms');
    } catch (e) { console.log(name, 'FAILED', e.message.split('\n')[0]); }
    await page.screenshot({ path: path.resolve(__dirname, 'shots', name + '.png'), timeout: 180000 });
    if (logs.length) console.log(logs.slice(0, 12).join('\n'));
    await page.close();
  }
  await browser.close();
})();
