// 逐帧录制一个镜头：定步长推进页面时钟 → 截图 → mp4（声音不录）。
//
// 用法：node tools/record-shot.js <url 或站内路径> <输出.mp4> [选项]
//   --seconds 6          录多少秒（默认 6）
//   --fps 20             帧率（默认 20）
//   --size 960x540       视口（默认 960x540）
//   --query 'a=b&c=d'    追加到地址后的查询串
//   --warm 30            正式录制前先空跑多少帧（编译着色器、搭场景）
//   --ready '表达式'      录制前等待这个表达式为真（如 'window.__world && window.__world.ready'）
//   --script steps.json  指针动作：[{ "t": 2.0, "do": "move|down|up|click", "x": 300, "y": 200 },
//                                  { "t": 2.5, "do": "drag", "from": [300, 200], "to": [500, 260], "dur": 1.2 }]
//   --stills 1,3,5       在这些秒数另存静帧（<输出>-t1.png …）
//   --root <目录>        站内路径的静态根（默认仓库根）
//   --gpu                用本机显卡（默认软件渲染 SwiftShader）
//
// 页面时钟：requestAnimationFrame / performance.now / setTimeout / setInterval 换成虚拟时钟，每帧推进 1000/fps 毫秒，
// 所以软件渲染下单帧再慢，出来的画面也是匀速的。截图里没有系统光标，有指针动作时用一个白色圆环示意位置。
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

function parseArgs(argv) {
  const o = { seconds: 6, fps: 20, w: 960, h: 540, query: '', warm: 30, ready: '', script: '', stills: '', root: path.resolve(__dirname, '..'), gpu: false };
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) { pos.push(a); continue; }
    const k = a.slice(2);
    if (k === 'gpu') o.gpu = true; else o[k] = argv[++i];
  }
  if (pos.length < 2) { console.error('用法：node tools/record-shot.js <url 或站内路径> <输出.mp4> [选项]'); process.exit(2); }
  [o.w, o.h] = String(o.size).split('x').map(Number);
  o.seconds = +o.seconds; o.fps = +o.fps; o.warm = +o.warm;
  o.stills = String(o.stills).split(',').filter(Boolean).map(Number);
  o.steps = o.script ? JSON.parse(fs.readFileSync(o.script, 'utf8')).sort((a, b) => a.t - b.t) : [];
  o.target = pos[0]; o.out = path.resolve(pos[1]);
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

// 虚拟时钟：页面自己的动画循环只在 advance() 时才走一步
function virtualClock() {
  const realRaf = window.requestAnimationFrame.bind(window);
  let now = 0, seq = 0;
  const frames = [], timers = new Map();
  const t0 = Date.now();
  performance.now = () => now;
  Date.now = () => t0 + now;
  window.requestAnimationFrame = (cb) => { frames.push({ id: ++seq, cb }); return seq; };
  window.cancelAnimationFrame = (id) => { const i = frames.findIndex((f) => f.id === id); if (i >= 0) frames.splice(i, 1); };
  window.setTimeout = (fn, ms, ...args) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn, args }); return id; };
  window.setInterval = (fn, ms, ...args) => { const id = ++seq; timers.set(id, { at: now + (ms || 0), fn, args, every: Math.max(1, ms || 0) }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { timers.delete(id); };
  window.__vt = {
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let next = null, nid = 0;
        for (const [id, t] of timers) if (t.at <= target && (!next || t.at < next.at)) { next = t; nid = id; }
        if (!next) break;
        now = Math.max(now, next.at);
        if (next.every) next.at += next.every; else timers.delete(nid);
        try { next.fn(...next.args); } catch (err) { console.error(err); }
      }
      now = target;
      for (const f of frames.splice(0)) { try { f.cb(now); } catch (err) { console.error(err); } }
      return now;
    },
    settle() { return new Promise((r) => realRaf(() => realRaf(() => r()))); },
  };
}

function cursorRing() {
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;left:-40px;top:-40px;width:16px;height:16px;margin:-8px 0 0 -8px;border:2px solid rgba(255,255,255,.92);border-radius:50%;box-shadow:0 0 6px rgba(0,0,0,.9);pointer-events:none;z-index:2147483647';
  document.body.appendChild(c);
  addEventListener('pointermove', (e) => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  addEventListener('pointerdown', () => { c.style.background = 'rgba(255,255,255,.6)'; }, true);
  addEventListener('pointerup', () => { c.style.background = 'transparent'; }, true);
}

(async () => {
  const o = parseArgs(process.argv.slice(2));
  let url = o.target, server = null;
  if (o.target.startsWith('/')) {
    server = await serve(path.resolve(o.root));
    url = 'http://127.0.0.1:' + server.port + o.target;
  }
  if (o.query) url += (url.includes('?') ? '&' : '?') + o.query;
  const browser = await chromium.launch({ args: o.gpu ? ['--enable-webgl', '--ignore-gpu-blocklist'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const page = await browser.newPage({ viewport: { width: o.w, height: o.h }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await page.addInitScript(virtualClock);
  const dt = 1000 / o.fps, total = Math.round(o.seconds * o.fps);
  const t0 = Date.now();
  await page.goto(url, { timeout: 600000 });
  // 就绪条件在 Node 这边轮询：页面里的定时器已被虚拟时钟接管，页面内的轮询永远不会触发。
  if (o.ready) {
    const deadline = Date.now() + 600000;
    for (;;) {
      if (await page.evaluate((expr) => !!eval(expr), o.ready)) break;
      if (Date.now() > deadline) throw new Error('等待就绪超时：' + o.ready);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
  }
  if (o.steps.length) await page.evaluate(cursorRing);
  for (let i = 0; i < o.warm; i++) await page.evaluate((ms) => window.__vt.advance(ms), dt);
  console.log('warm', o.warm, ((Date.now() - t0) / 1000).toFixed(0) + 's');

  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(o.fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart', o.out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const stillAt = new Map(o.stills.map((s) => [Math.round(s * o.fps), s]));
  let si = 0, drag = null;
  for (let f = 0; f < total; f++) {
    const t = f / o.fps;
    while (si < o.steps.length && o.steps[si].t <= t + 1e-9) {
      const s = o.steps[si++];
      if (s.do === 'move') await page.mouse.move(s.x, s.y);
      else if (s.do === 'down') { await page.mouse.move(s.x, s.y); await page.mouse.down(); }
      else if (s.do === 'up') await page.mouse.up();
      else if (s.do === 'click') { await page.mouse.move(s.x, s.y); await page.mouse.down(); await page.mouse.up(); }   // 轻点：按下抬起要紧挨着
      else if (s.do === 'drag') { await page.mouse.move(s.from[0], s.from[1]); await page.mouse.down(); drag = { s, f0: f, n: Math.max(1, Math.round((s.dur || 1) * o.fps)) }; }
    }
    if (drag) {
      const k = Math.min(1, (f - drag.f0 + 1) / drag.n), u = k * k * (3 - 2 * k);
      await page.mouse.move(drag.s.from[0] + (drag.s.to[0] - drag.s.from[0]) * u, drag.s.from[1] + (drag.s.to[1] - drag.s.from[1]) * u);
      if (k >= 1) { await page.mouse.up(); drag = null; }
    }
    await page.evaluate((ms) => window.__vt.advance(ms), dt);
    await page.evaluate(() => window.__vt.settle());
    if (stillAt.has(f)) await page.screenshot({ path: o.out.replace(/\.mp4$/, '') + '-t' + stillAt.get(f) + '.png' });
    const buf = await page.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    if (f % 50 === 49) console.log('frame', f + 1, '/', total, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  ff.stdin.end();
  await new Promise((r) => ff.on('close', r));
  console.log('done', o.out, total, 'frames', ((Date.now() - t0) / 1000).toFixed(0) + 's', 'errors:', errs.length ? errs.slice(0, 4).join(' | ') : 'none');
  await browser.close();
  if (server) server.srv.close();
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
