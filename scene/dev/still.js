// 主线定帧：node scene/dev/still.js <站内路径> <输出前缀> [--at 0.5,3,6] [--size 960x540] [--query 'q=medium'] [--script steps.json]
// 页面以 ?at=0 载入后不再自己走时钟；这里用 __stage.advance() 按固定步长推进到每个时刻，
// 途中按 --script 执行指针动作（与 tools/record-shot.js 同一格式），到点截一张图。
// 指针动作：[{ "t": 2.0, "do": "move|down|up|click", "x": 300, "y": 200 },
//           { "t": 2.5, "do": "drag", "from": [300, 200], "to": [500, 260], "dur": 1.2 }]
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

function parseArgs(argv) {
  const o = { at: [0], w: 960, h: 540, query: '', script: '', root: path.resolve(__dirname, '..', '..') };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    o[a.slice(2)] = argv[++i];
  }
  if (pos.length < 2) { console.error('用法：node scene/dev/still.js <站内路径> <输出前缀> [--at 0.5,3,6] [--size 960x540] [--query q=medium] [--script steps.json]'); process.exit(2); }
  [o.w, o.h] = String(o.size || '960x540').split('x').map(Number);
  o.at = String(o.at).split(',').map(Number);
  o.steps = o.script ? JSON.parse(fs.readFileSync(o.script, 'utf8')).sort((a, b) => a.t - b.t) : [];
  o.target = pos[0];
  o.out = path.resolve(pos[1]);
  return o;
}

function serve(root) {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('forbidden'); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(buf);
      });
    }).listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

(async () => {
  const o = parseArgs(process.argv.slice(2));
  let url = o.target, server = null;
  if (o.target.startsWith('/')) {
    server = await serve(path.resolve(o.root));
    url = 'http://127.0.0.1:' + server.port + o.target;
  }
  url += (url.includes('?') ? '&' : '?') + 'at=0' + (o.query ? '&' + o.query : '');
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push('[' + m.type() + '] ' + m.text().slice(0, 300)); });
  await page.goto(url, { timeout: 600000 });
  // 页面自己报了错就立刻退出，不要空等到超时
  await page.waitForFunction(() => (window.__stage && window.__stage.ready) || !document.querySelector('#message').hidden, null, { timeout: 600000, polling: 100 });
  const failed = await page.evaluate(() => (window.__stage && window.__stage.ready ? '' : document.querySelector('#message').textContent));
  if (failed) { console.error('页面启动失败：' + failed); console.error(errs.join('\n')); await browser.close(); if (server) server.srv.close(); process.exit(1); }
  const step = 1 / 30;
  let now = 0, si = 0, drag = null;
  const act = async (s) => {
    if (s.do === 'move') await page.mouse.move(s.x, s.y);
    else if (s.do === 'down') { await page.mouse.move(s.x, s.y); await page.mouse.down(); }
    else if (s.do === 'up') await page.mouse.up();
    else if (s.do === 'click') { await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.up(); }
    else if (s.do === 'drag') { await page.mouse.move(s.from[0], s.from[1]); await page.mouse.down(); drag = { s, t0: now }; }
  };
  for (const target of o.at) {
    while (now < target - 1e-9) {
      const next = Math.min(target, now + step);
      while (si < o.steps.length && o.steps[si].t <= next + 1e-9) await act(o.steps[si++]);
      await page.evaluate((dt) => window.__stage.advance(dt, { draw: false }), next - now);
      now = next;
      if (drag) {
        const k = Math.min(1, (now - drag.t0) / (drag.s.dur || 1)), u = k * k * (3 - 2 * k);
        await page.mouse.move(drag.s.from[0] + (drag.s.to[0] - drag.s.from[0]) * u, drag.s.from[1] + (drag.s.to[1] - drag.s.from[1]) * u);
        if (k >= 1) { await page.mouse.up(); drag = null; }
      }
    }
    while (si < o.steps.length && o.steps[si].t <= now + 1e-9) await act(o.steps[si++]);
    // 画完等浏览器把这一帧呈现出来再截图，否则截到的是空画布。
    await page.evaluate(() => new Promise((done) => { window.__stage.advance(0); requestAnimationFrame(() => requestAnimationFrame(done)); }));
    await page.screenshot({ path: o.out + '-t' + target + '.png' });
    const info = await page.evaluate(() => window.__stage.info());
    console.log('still', target, 'set=' + info.set, 'calls=' + info.calls, 'tris=' + info.triangles, JSON.stringify(info.state));
  }
  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
  if (server) server.srv.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
