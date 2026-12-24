// 出图：node shot.js [名字] [额外参数]
//   node shot.js                      → preview.png（破缺相静帧，1000×640，嵌入模式，不带界面）
//   node shot.js vacuum '&auto=1'     → shots/vacuum.png（对称相真空）
// 环境变量 W / H 可改尺寸。软件渲染（SwiftShader）下 512² 一帧约 1–2 分钟。
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const named = process.argv[2];
  const name = named || 'preview';
  const extra = process.argv[3] || '';
  const W = +(process.env.W || 1000), H = +(process.env.H || 640);
  if (named) fs.mkdirSync(path.resolve(__dirname, 'shots'), { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', m => logs.push(m.type() + ': ' + m.text()));
  page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  const t0 = Date.now();
  // 静帧模式在页面脚本里同步跑很久（软件渲染），所以不等 load 事件
  await page.goto('file://' + path.resolve(__dirname, 'index.html') + '?n=512&still=1&scale=1&embed=1' + extra,
                  { waitUntil: 'commit', timeout: 600000 });
  await page.waitForFunction(() => window.__qf && window.__qf.done, null, { timeout: 600000, polling: 250 });
  const info = await page.evaluate(() => window.__qf.info());
  const out = named ? path.resolve(__dirname, 'shots', name + '.png') : path.resolve(__dirname, 'preview.png');
  await page.screenshot({ path: out, timeout: 240000 });
  console.log(name, JSON.stringify(info), (Date.now() - t0) + 'ms', '→', out);
  if (logs.length) console.log(logs.slice(0, 12).join('\n'));
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
