// 出图：node shot.js [名字] [额外参数]
//   node shot.js                          → preview.png（万象·瞳孔中的黑洞宇宙，1200×750，嵌入静帧，无界面无遮幅）
//   node shot.js gravity '&t=52.5'        → shots/gravity.png（引力·透镜吸积盘）
//   node shot.js tide '&t=16.5'           → shots/tide.png（初潮·日食与符文巨环）
// 环境变量 W / H 可改尺寸；CHROMIUM_PATH 可指定本机 Chromium 路径；CHROMIUM_NO_SANDBOX=1 追加 --no-sandbox（容器内用）。
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

(async () => {
  const named = process.argv[2];
  const name = named || 'preview';
  const extra = process.argv[3] || '';
  const W = +(process.env.W || 1200), H = +(process.env.H || 750);
  if (named) fs.mkdirSync(path.resolve(__dirname, 'shots'), { recursive: true });
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'];
  if (process.env.CHROMIUM_NO_SANDBOX === '1') args.push('--no-sandbox', '--disable-dev-shm-usage');
  const launchOpts = { args };
  if (process.env.CHROMIUM_PATH) launchOpts.executablePath = process.env.CHROMIUM_PATH;

  const browser = await chromium.launch(launchOpts);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));

  const t0 = Date.now();
  const baseQ = '?still=1&paused=1&embed=1&q=balanced&t=67.2';
  await page.goto('file://' + path.resolve(__dirname, 'index.html') + baseQ + extra, { timeout: 120000 });
  await page.waitForFunction(() => window.__film && window.__film.ready === true, null, { timeout: 120000 });
  const info = await page.evaluate(() => window.__film.info());
  const out = named ? path.resolve(__dirname, 'shots', name + '.png') : path.resolve(__dirname, 'preview.png');
  await page.screenshot({ path: out, timeout: 120000 });
  console.log(name, JSON.stringify(info), (Date.now() - t0) + 'ms', '→', out);
  if (logs.length) console.log(logs.slice(0, 12).join('\n'));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
