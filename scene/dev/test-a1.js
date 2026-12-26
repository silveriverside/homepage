// A1 绒球自检：真实鼠标事件 + 固定步长推进（软件渲染下也跑得动）。
// 用法：node scene/dev/test-a1.js
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..', '..');
const shots = path.resolve(__dirname, 'shots');
fs.mkdirSync(shots, { recursive: true });
let failed = 0;
function check(name, ok, detail = '') {
  if (!ok) failed++;
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (detail ? '  — ' + detail : ''));
}

function serve() {
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
      if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end('forbidden'); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404).end('not found'); return; }
        res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(buf);
      });
    }).listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
  const errs = [];

  async function open(url, viewport = { width: 960, height: 540 }, init) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message.slice(0, 300)));
    page.on('console', (m) => { if (m.type() === 'error') errs.push('[console] ' + m.text().slice(0, 300)); });
    if (init) await page.addInitScript(init);
    await page.goto(base + url, { timeout: 600000 });
    return page;
  }
  const ready = (page) => page.waitForFunction(() => window.__stage && window.__stage.ready, null, { timeout: 600000, polling: 100 });
  const info = (page) => page.evaluate(() => window.__stage.info());
  const state = async (page) => (await info(page)).state;
  const advance = (page, seconds, draw = false) => page.evaluate(([s, d]) => window.__stage.advance(s, { draw: d }), [seconds, draw]);
  const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;

  // 1. 普通模式：自己走时钟
  {
    const page = await open('/scene/index.html');
    await ready(page);
    await page.waitForTimeout(1500);
    const i = await info(page);
    check('普通模式能起来并在走时钟', i.set === 'a1-flower' && i.frames >= 2 && i.time > 0, 'frames=' + i.frames + ' t=' + i.time.toFixed(2));
    await page.close();
  }

  // 2. 嵌入模式
  {
    const page = await open('/scene/index.html?embed=1');
    await ready(page);
    await page.waitForTimeout(1200);
    const ui = await page.evaluate(() => ({
      embed: document.body.classList.contains('embed'),
      hud: getComputedStyle(document.querySelector('#hud')).display,
      message: getComputedStyle(document.querySelector('#message')).display,
      top: document.elementFromPoint(innerWidth / 2, innerHeight / 2)?.id,
    }));
    const i = await info(page);
    check('嵌入模式能起来，调试信息与提示都藏着，画布在上面', ui.embed && ui.hud === 'none' && ui.message === 'none' && ui.top === 'stage' && i.frames >= 2, JSON.stringify(ui));
    await page.close();
  }

  // 3. 没有 WebGL 2 时给提示，不抛错
  {
    const page = await open('/scene/index.html', undefined, () => {
      const original = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return /webgl2/.test(type) ? null : original.call(this, type, ...rest); };
    });
    await page.waitForFunction(() => !document.querySelector('#message').hidden, null, { timeout: 60000 });
    const text = await page.evaluate(() => document.querySelector('#message').textContent);
    check('没有 WebGL 2 时显示提示', /WebGL 2/.test(text), text);
    await page.close();
  }

  // 4. 定帧
  {
    const page = await open('/scene/index.html?at=3');
    await ready(page);
    await page.waitForTimeout(500);
    const d = await page.evaluate(() => ({ time: document.querySelector('#stage').dataset.time, frames: window.__stage.frames }));
    const s = await state(page);
    check('?at=3 定在 3.000 秒、不再走', d.time === '3.000' && d.frames === 1, JSON.stringify(d));
    check('不碰时第一阵风带走 5 粒（领走的那一粒 + 4 粒）', s.released === 5 && s.lead !== null && near(s.leadAge, 0.23, 0.02), JSON.stringify(s));
    await page.close();
  }

  // 5. 交互：真实鼠标事件，时钟手动推进
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);

    await page.mouse.move(410, 255);
    await advance(page, 0.5);
    let s = await state(page);
    check('悬停在绒球上：进入悬停状态', s.hover > 0.9, 'hover=' + s.hover.toFixed(3));
    await page.mouse.move(900, 60);
    await advance(page, 0.8);
    s = await state(page);
    check('移开指针：悬停状态退去', s.hover < 0.05, 'hover=' + s.hover.toFixed(3));

    // 下面的动作都赶在第一阵风（2.4 秒）之前或之后，避免和自然阵风混在一起
    await page.mouse.move(380, 230);
    await advance(page, 0.1);
    await page.mouse.down();
    await page.mouse.up();
    await advance(page, 0.1);
    s = await state(page);
    check('轻点绒球：抖落 3 粒', s.released === 3, 'released=' + s.released);

    await page.mouse.move(350, 250);
    await page.mouse.down();
    await advance(page, 0.3);
    s = await state(page);
    check('按住不到 0.35 秒还不算吹气', s.blowing === false && s.released === 3, 'released=' + s.released);
    await advance(page, 1.4);
    s = await state(page);
    check('长按吹气：按住的那一侧一粒粒离开', s.blowing === true && s.released >= 13, 'released=' + s.released);
    await page.mouse.up();
    await advance(page, 0.1);

    const before = (await state(page)).released;
    await page.mouse.move(300, 250);
    await page.mouse.down();
    for (let k = 1; k <= 15; k++) {
      await page.mouse.move(300 + 16 * k, 250 - 1.3 * k);
      await advance(page, 1 / 30);
    }
    await page.mouse.up();
    await advance(page, 0.1);
    s = await state(page);
    check('横捋绒球：沿途的种子分批下来', s.released >= before + 8, 'released=' + before + ' → ' + s.released);

    // 一直吹到只剩留在原地的那一粒
    await page.mouse.move(350, 250);
    await page.mouse.down();
    for (let k = 0; k < 16; k++) await advance(page, 0.5);
    await page.mouse.up();
    await advance(page, 0.2);
    s = await state(page);
    check('吹到底：只剩留在原地的那一粒', s.released === s.total - 1 && s.lead !== null, 'released=' + s.released + '/' + s.total);
    await advance(page, 0, true);
    await settle(page);
    await page.screenshot({ path: path.join(shots, 'test-bare.png') });
    await page.close();
  }

  // 6. 不碰：风带走一些，然后交接
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);
    await advance(page, 2.3);
    let s = await state(page);
    check('不碰：前 2.3 秒一粒没走', s.released === 0 && s.gusts === 0, JSON.stringify({ released: s.released, gusts: s.gusts }));
    await advance(page, 1.0);
    s = await state(page);
    check('不碰：3.3 秒时第一阵风已过，近草先动、绒球后剥', s.gusts === 1 && s.released === 5 && s.lead !== null, 'released=' + s.released);
    await advance(page, 0.6);
    s = await state(page);
    const speed = s.exit ? Math.hypot(...s.exit.v) : 0;
    check('被带走的那一粒已离开花球并交出位置与速度', s.done === true && s.exit && s.exit.p.every(Number.isFinite) && speed > 0.5 && speed < 3, 'speed=' + speed.toFixed(2));
    await advance(page, 6);
    s = await state(page);
    check('没有下一段时停在当前段，第二阵风照常来', s.gusts >= 3 && s.released > 5 && s.released < s.total - 1, 'gusts=' + s.gusts + ' released=' + s.released);
    await page.close();
  }

  // 7. 竖屏
  {
    const page = await open('/scene/index.html?at=0.5', { width: 390, height: 844 });
    await ready(page);
    await advance(page, 0, true);
    await settle(page);
    await page.screenshot({ path: path.join(shots, 'test-portrait.png') });
    const i = await info(page);
    check('竖屏 390×844 能起来', i.frames >= 1 && i.ratio > 0, 'ratio=' + i.ratio);
    await page.close();
  }

  // 8. 旧骨架搬进 legacy/ 之后还能起来
  {
    const page = await open('/scene/legacy/index.html', { width: 480, height: 270 });
    const ok = await page.waitForFunction(() => window.__world && window.__world.ready, null, { timeout: 300000, polling: 200 }).then(() => true, () => false);
    check('scene/legacy/ 里的旧骨架仍能起来', ok);
    await page.close();
  }

  check('全程没有页面报错', errs.length === 0, errs.slice(0, 5).join(' | '));
  await browser.close();
  server.close();
  console.log(failed ? '\n' + failed + ' 项未通过' : '\n全部通过');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error('FATAL', e); process.exit(1); });
