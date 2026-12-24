// 交互自检：真实鼠标事件 + 手动步进（确定性，不依赖渲染速度）。node test.js
// 流程：静置（背面朝上）→ 拎起（背面转向火苗）→ 灼 → 裂 → 放回 → 轻点翻面 → 观兆 → 刻辞 → 再灼 → 刷新
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const logs = [], fails = [];
  const check = (name, ok, extra) => { console.log((ok ? '  ok  ' : ' FAIL ') + name + (extra !== undefined ? '  ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); if (!ok) fails.push(name); };
  const base = 'file://' + path.resolve(__dirname, 'index.html');
  const ready = (page) => page.waitForFunction(() => window.__shell, null, { timeout: 60000 });
  const freeze = (page) => page.evaluate(() => { window.__shell.pause(true); window.__shell.freeze(true); });
  const open = async (w, h, extra, keep) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.setDefaultNavigationTimeout(180000); page.setDefaultTimeout(180000);     // 软件渲染下加载可能很慢
    page.on('console', m => { if (!/GPU stall/.test(m.text())) logs.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
    await page.goto(base + '?q=low&nodegrade=1' + (extra || '')); await ready(page);
    if (!keep) { await page.evaluate(() => localStorage.clear()); await page.reload(); await ready(page); }
    await freeze(page);
    return page;
  };
  const mk = (page) => {
    const S = () => page.evaluate(() => window.__shell.state());
    const M = () => page.evaluate(() => window.__shell.mode());
    const I = () => page.evaluate(() => window.__shell.inscriptions());
    const step = (sec) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__shell.step(1 / 60); }, Math.max(1, Math.round(sec * 60)));
    const pt = (lx, lz) => page.evaluate(([lx, lz]) => { const w = window.__shell.platePoint(lx, lz, window.__shell.state().flip); return window.__shell.screenOf(w[0], w[1], w[2]); }, [lx, lz]);
    const pick = async (lx, lz) => { const p = await pt(lx, lz); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 8, p[1] + 2); await step(1.2); };
    const click = async (lx, lz) => { const p = await pt(lx, lz); await page.mouse.click(p[0], p[1]); };
    const seek = async (fn, sec, arg) => { for (let t = 0; t < sec - 1e-6; t += 0.1) { const p = await page.evaluate(fn, arg); await page.mouse.move(p[0], p[1]); await step(0.1); } };
    const burn = async (k) => { const n0 = (await S()).cracks; for (let i = 0; i < 400 && (await S()).cracks === n0; i++) { const p = await page.evaluate((kk) => window.__shell.hollowTarget(kk), k); await page.mouse.move(p[0], p[1]); await step(0.05); } return (await S()).cracks - n0; };
    const put = async () => { await page.mouse.up(); await step(3.5); };
    // 蜡烛与火苗上的若干点落到甲面坐标里：既在轮廓内、又贴着甲面，就算穿过
    const hitsCandle = () => page.evaluate(() => {
      const sh = window.__shell.state().shell;
      for (const y of [0.1, 0.5, 0.86, 1.0, 1.12]) for (const [dx, dz] of [[0, 0], [0.09, 0], [-0.09, 0], [0, 0.09], [0, -0.09]]) {
        const l = window.__shell.localOf(-0.82 + dx, y, -0.30 + dz);
        if ((l[0] / sh.PL) ** 2 + (l[2] / sh.maxZ) ** 2 < 1 && l[1] > -0.035 && l[1] < 0.06) return true;
      }
      return false;
    });
    const grabStart = async (lx, lz) => { const p = await pt(lx, lz); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 8, p[1] + 2); };
    return { S, M, I, step, pick, click, seek, burn, put, hitsCandle, grabStart };
  };
  const hollowT = (k) => window.__shell.hollowTarget(k);
  const flameHand = () => window.__shell.flameHand();

  // ── 干支：用独立锚点推算（1949-10-01 是甲子日）──
  const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';
  const gzOf = (y, m, d) => { const n = ((Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1949, 9, 1)) / 86400000) % 60) + 60) % 60; return GAN[n % 10] + ZHI[n % 12]; };
  const now = new Date();
  const gz = gzOf(now.getFullYear(), now.getMonth() + 1, now.getDate());

  const page = await open(480, 300);
  const { S, M, I, step, pick, click, seek, burn, put, hitsCandle, grabStart } = mk(page);

  // ── 初始：背面朝上，输入框里已经有一句默认的问法 ──
  let st = await S(), m = await M();
  check('初始无裂纹，背面朝上', st.cracks === 0 && st.flip && Math.abs(st.rx - Math.PI) < 0.01);
  check('输入框里已经写着默认的问法（不打字也能灼）', m.mode === 'wen' && m.value === m.pending && m.pending.length > 0, m.value);
  check('今天的干支', (await page.evaluate(() => window.__shell.ganzhi())) === gz, gz);
  const first = m.pending;
  await page.click('#chips button:nth-child(4)');
  m = await M();
  check('点 ↻ 换一句', m.pending.length > 0 && m.pending !== first && m.value === m.pending, m.value);
  await page.click('#chips button:nth-child(2)');
  m = await M();
  check('点固定问题「世界」，并标出选中', m.pending === '世界' && m.value === '世界' && (await page.locator('#chips button.on').textContent()) === '世界');
  await page.click('#ask');
  await page.keyboard.type('明日其雨');
  await page.keyboard.press('Enter');
  m = await M();
  check('自己输入', m.pending === '明日其雨' && m.value === '明日其雨' && (await page.locator('#chips button.on').count()) === 0);
  await page.click('#chips button:nth-child(4)');                 // 换回一句默认的问法，下面不打字直接灼
  m = await M();
  const wen = m.pending;

  // ── 拎起：背面转向火苗；灼：不打字，裂开并刻上默认的命辞 ──
  await grabStart(0.2, 0.1);
  let hitUp = false;
  for (let i = 0; i < 60; i++) { await step(0.02); if (await hitsCandle()) hitUp = true; }
  check('拎起途中不穿过蜡烛', !hitUp);
  st = await S();
  await seek(hollowT, 0.3, 4); await step(0.15);
  st = await S();
  check('火苗舔到的地方亮起暖光，钻凿在发红', st.spot > 0.5 && st.heat > 0.05, 'spot=' + st.spot.toFixed(2) + ' heat=' + st.heat.toFixed(2));
  check('拎起后壳体立在火苗后面、背面朝外', st.held && Math.abs(st.pos[2] + 0.49) < 0.01 && Math.abs(st.rx - 1.5 * Math.PI) < 0.05, 'rx=' + st.rx.toFixed(2));
  const got = await burn(4);
  let ins = await I(); m = await M(); st = await S();
  check('不输入也能灼：裂开并刻上默认的命辞', got === 1 && st.cracks === 1 && ins.length === 1 && ins[0].text === gz + '卜客贞' + wen && ins[0].n === 1, JSON.stringify(ins));
  check('兆在正面、还没看：不追问所占', st.unread === 1 && m.mode === 'wen' && m.value === '');
  check('裂开的一瞬裂缝是烧红的', (await page.evaluate(() => window.__shell.glow())) > 0.5);
  await step(2.0);
  check('裂开后原地不动不会再裂一道', (await S()).cracks === 1 && (await page.evaluate(() => window.__shell.hollows()[4].used)) === 1);

  // ── 放回：绕开蜡烛、不扎进桌面；落地后背面朝上，提示翻面 ──
  await page.mouse.up();
  let hitCandle = false, minY = 1e9;
  for (let i = 0; i < 175; i++) { await step(0.02); if (await hitsCandle()) hitCandle = true; const s = await S(); minY = Math.min(minY, s.pos[1]); }
  st = await S(); m = await M();
  check('放回途中不穿过蜡烛', !hitCandle);
  check('落地后背面朝上', st.flip && !st.airborne && Math.abs(st.rx - Math.PI) < 0.01 && st.pos[1] > 0.15 && st.pos[1] < 0.36, 'y=' + st.pos[1].toFixed(2));
  check('落地后占位只留四个字：轻点翻面', m.placeholder === '轻点翻面', m.placeholder);
  let maxTilt = 0;
  for (let i = 0; i < 60; i++) { await step(0.05); maxTilt = Math.max(maxTilt, Math.abs((await S()).tiltX)); }
  check('没看过的兆在背面：壳体近侧反复翘起', maxTilt > 0.1, '最大倾角 ' + maxTilt.toFixed(2));

  // ── 轻点翻面 → 观兆 ──
  await click(0.2, 0.1);
  await step(1.0);
  st = await S(); m = await M();
  check('轻点龟甲：翻到正面，进入所占', !st.flip && Math.abs(st.rx) < 0.01 && m.mode === 'zhan' && m.placeholder === '所占');
  await step(3.0);
  st = await S();
  check('镜头推近到这一道兆', st.read && st.close > 0.9, 'close=' + st.close.toFixed(2));
  await page.click('#chips button:nth-child(1)');
  ins = await I(); m = await M();
  check('点断语「吉」', ins[0].text === gz + '卜客贞' + wen + '客占曰吉' && m.mode === 'yan', ins[0].text);
  await page.keyboard.type('三日后雨');
  await page.keyboard.press('Enter');
  ins = await I(); m = await M();
  check('所验', ins[0].text === gz + '卜客贞' + wen + '客占曰吉三日后雨' && m.mode === 'wen' && m.pending.length > 0 && m.value === m.pending, ins[0].text + ' / 下一问：' + m.value);
  await step(2.5);
  check('写完验辞后镜头退回', !(await S()).read && (await S()).close < 0.1);

  // ── 从正面拎起：背面转向火苗；同一处移开再回来：横裂，不另刻辞、不追问所占 ──
  await pick(0.2, 0.1);
  await seek(hollowT, 0.4, 4); await step(0.5);
  await seek(flameHand, 0.7); await step(0.3);
  const again = await burn(4);
  await step(0.8);
  ins = await I(); m = await M();
  check('同一处再烧：出横裂，不另刻辞、不追问所占', again === 1 && (await S()).cracks === 2 && ins.length === 1 && m.mode === 'wen' && (await page.evaluate(() => window.__shell.hollows()[4].used)) === 2, JSON.stringify({ cracks: (await S()).cracks, ins: ins.length, mode: m.mode }));
  await put();
  await click(0.2, 0.1); await step(1.2);
  const cp = await page.evaluate(() => { const c = window.__shell.crackList()[0], w = window.__shell.platePoint(c.ox, c.oz, false); return window.__shell.screenOf(w[0], w[1], w[2]); });
  await page.mouse.click(cp[0], cp[1]);
  await step(3.0);
  st = await S();
  check('轻点一道兆：镜头凑近', st.read && st.close > 0.9 && !st.held && !st.flip, 'close=' + st.close.toFixed(2));

  // ── 翻回背面，不打字再灼一处 ──
  await click(0.2, 0.1); await step(1.2);
  await pick(0.2, 0.1);
  await seek(hollowT, 0.4, 1);
  const two = await burn(1);
  ins = await I(); m = await M(); st = await S();
  check('不打字再灼一处，用默认问法', two === 1 && st.cracks === 3 && ins.length === 2 && ins[1].n === 3 && ins[1].text.startsWith(gz + '卜客贞') && ins[1].text.length > gz.length + 4, JSON.stringify(ins[1]));
  await page.mouse.up(); await step(2.5);

  // ── 刷新：裂纹、卜辞、这一片甲都还在；没写完的占辞，翻过来先凑近看 ──
  const before = (await I()).map(x => x.text), seed0 = (await S()).seed;
  await page.reload(); await ready(page); await freeze(page);
  ins = await I(); st = await S();
  check('刷新后裂纹、卜辞、这一片甲都还在', st.cracks === 3 && ins.length === 2 && ins.map(x => x.text).join('|') === before.join('|') && st.seed === seed0);
  await click(0.2, 0.1); await step(4.5);
  m = await M(); st = await S();
  check('没写完的占辞：翻到正面先凑近看那一道兆', m.mode === 'zhan' && st.read && st.close > 0.9, 'close=' + st.close.toFixed(2));
  // ── 换一片甲 ──
  await page.evaluate(() => window.__shell.newShell()); await step(1.2);
  st = await S();
  check('换一片甲：裂纹清空，参数换了', st.cracks === 0 && st.seed !== seed0 && !st.airborne && !st.held);
  await page.close();

  // ── 每片甲略不同：同一个种子同一片，不同种子不同片 ──
  {
    const a = await open(320, 200, '&seed=11'), b = await open(320, 200, '&seed=12'), c = await open(320, 200, '&seed=11');
    const sa = (await a.evaluate(() => window.__shell.state())).shell, sb = (await b.evaluate(() => window.__shell.state())).shell, sc = (await c.evaluate(() => window.__shell.state())).shell;
    const diff = (x, y) => Math.abs(x.PL - y.PL) + Math.abs(x.PW - y.PW) + Math.abs(x.seams[0] - y.seams[0]) + Math.abs(x.tint[0] - y.tint[0]);
    check('不同种子：盾纹、尺寸、骨色略不同', diff(sa, sb) > 0.01 && sa.N !== undefined, 'Δ=' + diff(sa, sb).toFixed(3));
    check('同一种子：完全一样', diff(sa, sc) === 0 && sa.N === sc.N && JSON.stringify(sa.seams) === JSON.stringify(sc.seams));
    check('差别不大', diff(sa, sb) < 0.5 && Math.abs(sa.PL - sb.PL) < 0.05 && Math.abs(sa.PW - sb.PW) < 0.08);
    for (const p of [a, b, c]) await p.close();
  }

  // ── 干支按日期 ──
  for (const [d, want] of [['1949-10-01', '甲子'], ['2000-01-01', '戊午'], ['2026-12-17', '乙丑']]) {
    const pg = await open(320, 200, '&day=' + d);
    const g = await pg.evaluate(() => window.__shell.ganzhi());
    check('?day=' + d + ' 干支是 ' + want, g === want && g === gzOf(...d.split('-').map(Number)), g);
    await pg.close();
  }

  // ── 版式：横屏 / 1080p / 手机横屏 / 竖屏 ──
  const layout = async (w, h, tag) => {
    const pg = await open(w, h); await mk(pg).step(0.5);
    const r = await pg.evaluate(() => {
      const s = window.__shell.state(), z = s.shell.maxZ * 0.95;
      const pt = (lx, lz) => { const w = window.__shell.platePoint(lx, lz, true); return window.__shell.screenOf(w[0], w[1], w[2]); };
      return { near: pt(-0.9, 0), far: pt(0.9, 0), left: pt(0, z), right: pt(0, -z), candle: window.__shell.screenOf(-0.82, 0, -0.30), flame: window.__shell.screenOf(-0.82, 1.2, -0.30),
        barTop: document.getElementById('bar').getBoundingClientRect().top, W: innerWidth, H: innerHeight };
    });
    const inside = (p) => p[0] >= 0 && p[0] <= r.W && p[1] >= 0 && p[1] <= r.H;
    check(tag + ' 整片龟甲在画面内', ['near', 'far', 'left', 'right'].every(k => inside(r[k])), JSON.stringify(Object.fromEntries(['near', 'far', 'left', 'right'].map(k => [k, r[k].map(Math.round)]))));
    check(tag + ' 蜡烛与火苗在画面内', inside(r.candle) && inside(r.flame));
    check(tag + ' 输入条不压住龟甲近端', r.near[1] < r.barTop, '近端 y=' + Math.round(r.near[1]) + '，输入条顶 y=' + Math.round(r.barTop));
    await pg.close();
  };
  await layout(1120, 630, '横屏');
  await layout(1920, 1080, '1080p');
  await layout(844, 390, '手机横屏');
  await layout(390, 844, '竖屏');

  // ── 实时循环冒烟：不暂停，帧在走 ──
  {
    const pg = await browser.newPage({ viewport: { width: 320, height: 200 } });
    pg.setDefaultNavigationTimeout(180000); pg.setDefaultTimeout(180000);
    pg.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
    await pg.goto(base + '?q=low&nodegrade=1'); await ready(pg);
    await pg.waitForTimeout(2500);
    const t = (await pg.evaluate(() => window.__shell.state())).t;
    check('实时循环在走', t > 0.2, 't=' + t.toFixed(2));
    await pg.close();
  }

  if (logs.length) console.log(logs.slice(0, 10).join('\n'));
  console.log(fails.length ? '自检未通过：' + fails.join('、') : '自检通过');
  await browser.close();
  process.exit(fails.length ? 1 : 0);
})();
