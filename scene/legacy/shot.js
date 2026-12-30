// 旧骨架的截图脚本（絮的世界骨架 + 映的第一幕），保留参考：node scene/legacy/shot.js <url> <输出前缀> [t 列表] [宽] [高]
// 需要 NODE_PATH 与 PLAYWRIGHT_BROWSERS_PATH 指向仓库里的 .tools，见 AGENTS.md。
const { chromium } = require('playwright');

(async () => {
  const url = process.argv[2];
  const out = process.argv[3];
  const ts = (process.argv[4] || '0').split(',').map(Number);
  const width = Number(process.argv[5] || 1280);
  const height = Number(process.argv[6] || 720);

  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
  });
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message.slice(0, 300)));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push('[console] ' + m.text().slice(0, 300));
  });

  await page.goto(url + (url.includes('?') ? '&' : '?') + 'still=1&paused=1&t=0');
  await page.waitForFunction(() => window.__world && window.__world.ready, null, { timeout: 120000 });

  for (const t of ts) {
    const before = await page.evaluate((v) => {
      window.__world.setT(v);
      return window.__world.frames;
    }, t);
    await page.waitForFunction((n) => window.__world.frames >= n, before + 2, { timeout: 120000 });
    await page.screenshot({ path: `${out}-t${t}.png`, timeout: 120000 });
    console.log('shot t=' + t);
  }

  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  console.log('info:', JSON.stringify(await page.evaluate(() => window.__world.info())));
  await browser.close();
})().catch((e) => {
  console.error('FATAL', e);
  process.exit(1);
});
