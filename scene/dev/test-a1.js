// A1 自检：真实鼠标事件 + 固定步长推进（软件渲染下也跑得动）。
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
  const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };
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
  const ready = (page) => page.waitForFunction(() => (window.__stage && window.__stage.ready) || !document.querySelector('#message').hidden, null, { timeout: 600000, polling: 100 });
  const info = (page) => page.evaluate(() => window.__stage.info());
  const state = async (page) => (await info(page)).state;
  const advance = (page, seconds, draw = false) => page.evaluate(([s, d]) => window.__stage.advance(s, { draw: d }), [seconds, draw]);
  const settle = (page) => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
  // 画一帧，取一块水面的平均亮度（0–255）。倒影错位、湖面发白时这里会很亮。
  const waterLuma = (page, x, y, w, h) => page.evaluate(([x, y, w, h]) => {
    window.__stage.advance(0);
    const source = document.querySelector('#stage'), k = source.width / source.clientWidth;
    const probe = document.createElement('canvas');
    probe.width = w; probe.height = h;
    const g = probe.getContext('2d');
    g.drawImage(source, x * k, y * k, w * k, h * k, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
    return sum / (d.length / 4);
  }, [x, y, w, h]);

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
    const page = await open('/scene/index.html?at=8.2');
    await ready(page);
    await page.waitForTimeout(500);
    const d = await page.evaluate(() => ({ time: document.querySelector('#stage').dataset.time, frames: window.__stage.frames }));
    const s = await state(page);
    check('?at=8.2 定在 8.200 秒、不再走', d.time === '8.200' && d.frames === 1, JSON.stringify(d));
    check('不碰时第一阵风带走 5 粒（带微光的那一粒 + 4 粒）', s.released === 5 && s.lead !== null && s.modes[2] === 1, JSON.stringify({ released: s.released, leadAge: s.leadAge, modes: s.modes }));
    await page.close();
  }

  // 5. 交互：真实鼠标事件，时钟手动推进
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);

    const start = await state(page);
    check('开场花心落在左边三分之一，花下有余地留给倒影',
      near((1+start.flower[0])*.5, 1/3, .027) && start.flower[1] > .31);
    await page.mouse.move(302, 151);
    await page.mouse.move(351, 171, { steps: 6 });
    await advance(page, .0667);
    const ruffle = await state(page);
    check('掠过时有弹性形变，没有种子离开', ruffle.deflection > .001 && ruffle.released === 0);
    await advance(page, 0.5);
    let s = await state(page);
    check('悬停在绒球上：进入悬停状态', s.hover > 0.9, 'hover=' + s.hover.toFixed(3));
    await page.mouse.move(900, 60);
    await advance(page, 0.8);
    s = await state(page);
    check('移开指针：悬停状态退去', s.hover < 0.05, 'hover=' + s.hover.toFixed(3));

    // 下面的动作都赶在第一阵风（7 秒）之前
    await page.mouse.move(331, 161);
    await advance(page, 0.1);
    await page.mouse.down();
    await page.mouse.up();
    await advance(page, 0.1);
    s = await state(page);
    check('轻点绒球：抖落 3 粒', s.released === 3, 'released=' + s.released);

    await page.mouse.move(343, 183);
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
    await page.mouse.move(248, 172);
    await page.mouse.down();
    for (let k = 1; k <= 15; k++) {
      await page.mouse.move(248 + 11 * k, 172 - .57 * k);
      await advance(page, 1 / 30);
    }
    await page.mouse.up();
    await advance(page, 0.1);
    s = await state(page);
    check('横捋绒球：沿途的种子分批下来', s.released >= before + 8, 'released=' + before + ' → ' + s.released);

    // 一直吹到只剩留在原地的那一粒
    await page.mouse.move(312, 185);
    await page.mouse.down();
    for (let k = 0; k < 26; k++) await advance(page, 0.5);
    await page.mouse.up();
    await advance(page, 0.2);
    s = await state(page);
    check('按住时镜头不会自行离开', s.pan === 0);
    check('吹到底：只剩留在原地的那一粒', s.released === s.total - 1 && s.lead !== null, 'released=' + s.released + '/' + s.total);
    await advance(page, 0, true);
    await settle(page);
    await page.screenshot({ path: path.join(shots, 'test-bare.png') });
    await advance(page, 1.4);
    check('长按松手后继续摇向湖面', (await state(page)).pan > 0);
    await advance(page, 19);
    check('长按不会把后续合浪卡住', (await info(page)).set === 'a6-flight');
    await page.close();
  }

  // 6. 不碰：风带走一些，镜头摇向湖面，种子留在空中或落到水里
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);
    await advance(page, 2.5);
    const luma = await waterLuma(page, 620, 330, 120, 60);
    check('摇镜之前湖面是深色的，倒影没有错位', luma < 90, 'luma=' + luma.toFixed(1));
    await advance(page, 4.4);
    let s = await state(page);
    check('不碰：前 6.9 秒一粒没走', s.released === 0 && s.gusts === 0 && s.pan === 0, JSON.stringify({ released: s.released, gusts: s.gusts }));
    await advance(page, 1.3);
    s = await state(page);
    check('第一阵风已过，近草先动、绒球后剥，仍给访客时间看花', s.gusts === 1 && s.released === 5 && s.lead !== null && s.pan === 0, 'released=' + s.released + ' pan=' + s.pan.toFixed(2));
    await advance(page, 1.7);
    check('不碰时保留至少十秒的开场', (await state(page)).pan === 0);
    await advance(page,.9);
    const pan=(await state(page)).pan;
    check('自然风吹过以后才缓缓转头', pan>0 && pan<.5);
    await advance(page, 3.6);
    s = await state(page);
    const speed = s.exit ? Math.hypot(...s.exit.v) : 0;
    check('镜头已摇向湖面；带微光的那一粒交出位置与速度', s.pan === 1 && s.done === false && s.exit && s.exit.p.every(Number.isFinite) && speed < 3, 'pan=' + s.pan + ' speed=' + speed.toFixed(2));
    check('离开的种子有去处：盘旋、落水、导引、飘走', s.modes[0] + s.modes[1] + s.modes[2] + s.modes[3] === s.released && s.modes[0] > 0 && s.modes[1] > 0 && s.modes[2] === 1 && s.modes[3] > 0, JSON.stringify(s.modes));
    await advance(page, 2, true);
    s = await state(page);
    check('拂开水纹，湖底短暂显现，岸上仍空', s.glimpse > .88 && !s.castle, 'glimpse=' + s.glimpse.toFixed(2));
    await advance(page, 3);
    s = await state(page);
    check('水在合浪之前合上', s.glimpse === 0 && s.emergence === 0);
    check('摇定后还有种子留在空中，已有种子落到水里荡开涟漪', s.gusts >= 3 && s.modes[0] > 0 && s.landed >= 1 && s.released > 5, 'gusts=' + s.gusts + ' modes=' + JSON.stringify(s.modes) + ' landed=' + s.landed);
    check('湖面阶段已开始：画外来的波到了，尚未起水丘', s.lake !== null && s.emergence === 0 && s.energy > 0 && s.castle === false, 'energy=' + s.energy.toFixed(2));
    await advance(page, 2.6, true);
    s = await state(page);
    check('水丘把先前落水的种子托了起来，建筑仍在水帘后', s.lifted > 0 && s.lifted <= s.landed && !s.castle, 'lifted=' + s.lifted);
    await advance(page, 4.4);
    s = await state(page);
    check('不碰：水丘起来又退去，城堡留在原地', (await info(page)).set === 'a6-flight' && s.castle === true && s.emergence > 5.8, 'emergence=' + s.emergence.toFixed(2));
    await advance(page, 0, true);
    await settle(page);
    await page.screenshot({ path: path.join(shots, 'test-castle.png') });
    await page.close();
  }

  // 7. 湖面交互：在倒影上画一笔
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);
    await advance(page, 14);
    await page.mouse.move(520, 400);
    await page.mouse.down();
    for (let k = 1; k <= 20; k++) {
      await page.mouse.move(520 + k * 8, 400 - k * 3);
      await advance(page, 1 / 30);
    }
    await page.mouse.up();
    await advance(page, 0.2);
    let s = await state(page);
    check('摇定之后在湖上画一笔：留下笔迹并激起波纹', s.stroke >= 3 && s.peak > 0.02 && s.drawing === false, 'stroke=' + s.stroke + ' peak=' + s.peak.toFixed(3));
    check('落笔时透出湖底，仍能收笔', s.glimpse > .25 && !s.drawing);
    const before = s.stroke;
    await page.mouse.move(300, 420);
    await page.mouse.down();
    await page.mouse.up();
    await advance(page, 0.1);
    s = await state(page);
    check('轻点水面：上一笔保留', s.stroke === before, 'stroke=' + s.stroke);
    await page.close();
  }

  // 8. 暗草里的眼睛：指针靠近就闭上，过一会儿在别处再睁开
  {
    const page = await open('/scene/index.html?at=0');
    await ready(page);
    await advance(page, 2.5);
    let s = await state(page);
    check('2.5 秒时眼睛睁着', s.eyes.open > 0.9 && s.eyes.shut === false, JSON.stringify(s.eyes));
    const at = await page.evaluate(() => {
      const c = document.querySelector('#stage');
      return { w: c.clientWidth, h: c.clientHeight };
    });
    const [x,y] = s.eyes.screen;
    await page.mouse.move(at.w * (x+1) / 2, at.h * (1-y) / 2);
    await advance(page, 0.4);
    s = await state(page);
    check('指针靠近：眼睛闭上', s.eyes.shut === true && s.eyes.open < 0.1, JSON.stringify(s.eyes));
    await page.mouse.move(at.w * 0.66, at.h * 0.2);
    await advance(page, 4.5);
    s = await state(page);
    check('指针离开一会儿：在别处再睁开', s.eyes.shut === false && s.eyes.open > 0.9 && s.eyes.spot !== 0 && s.eyes.spot <= 2, JSON.stringify(s.eyes));
    await page.close();
  }

  // 9. 竖屏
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

  // 10. 旧骨架搬进 legacy/ 之后还能起来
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
