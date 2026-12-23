// 走一遍真实操作流程并逐段截图（真实鼠标事件 + 手动步进）：node walk.js <标签> [seed]
// 流程：静置（背面朝上）→ 拎起（背面转向火苗）→ 灼 → 裂 → 放回 → 轻点翻面 → 观兆 → 刻辞 → 再灼
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
(async () => {
  const tag = process.argv[2] || 'run';
  const seed = process.argv[3] || '';
  const W = +(process.env.W || 1120), H = +(process.env.H || 630);
  const out = path.resolve(__dirname, 'walk-' + tag); fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const logs = [];
  const open = async (w, h, extra) => {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page.on('console', m => { if (!/GPU stall/.test(m.text())) logs.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
    const url = 'file://' + path.resolve(__dirname, 'index.html') + '?q=low&nodegrade=1' + (seed ? '&seed=' + seed : '') + (extra || '');
    await page.goto(url);
    await page.waitForFunction(() => window.__shell, null, { timeout: 60000 });
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => window.__shell, null, { timeout: 60000 });
    await page.evaluate(() => { window.__shell.pause(true); window.__shell.freeze(true); });
    return page;
  };
  const S = (page) => page.evaluate(() => window.__shell.state());
  const M = (page) => page.evaluate(() => window.__shell.mode());
  const step = (page, sec) => page.evaluate((n) => { for (let i = 0; i < n; i++) window.__shell.step(1 / 60); }, Math.max(1, Math.round(sec * 60)));
  const snap = async (page, name, quiet) => {
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => { window.__shell.renderOnce(); requestAnimationFrame(() => r()); })));
    const st = await S(page), m = await M(page);
    await page.screenshot({ path: path.join(out, name + '.png') });
    if (!quiet) console.log(name.padEnd(22), JSON.stringify({ pos: st.pos.map(v => +v.toFixed(2)), rx: +st.rx.toFixed(2), flip: st.flip, held: st.held, heat: +st.heat.toFixed(2), cracks: st.cracks, unread: st.unread, read: st.read, close: +st.close.toFixed(2), camHeld: +st.camHeld.toFixed(2), mode: m.mode, value: m.value, ph: m.placeholder }));
  };
  const seek = async (page, fn, sec, arg) => { for (let t = 0; t < sec - 1e-6; t += 0.1) { const p = await page.evaluate(fn, arg); await page.mouse.move(p[0], p[1]); await step(page, 0.1); } };
  const pt = (page, lx, lz) => page.evaluate(([lx, lz]) => { const w = window.__shell.platePoint(lx, lz, window.__shell.state().flip); return window.__shell.screenOf(w[0], w[1], w[2]); }, [lx, lz]);
  const pick = async (page, lx, lz) => { const p = await pt(page, lx, lz); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 8, p[1] + 2); };
  const click = async (page, lx, lz) => { const p = await pt(page, lx, lz); await page.mouse.click(p[0], p[1]); };
  const crackScreen = (page, i) => page.evaluate((i) => { const c = window.__shell.crackList()[i], w = window.__shell.platePoint(c.ox, c.oz, false); return window.__shell.screenOf(w[0], w[1], w[2]); }, i);
  const hollowT = (k) => window.__shell.hollowTarget(k);
  const flameHand = () => window.__shell.flameHand();
  const burn = async (page, k) => {
    const n0 = (await S(page)).cracks;
    for (let i = 0; i < 400 && (await S(page)).cracks === n0; i++) { const p = await page.evaluate(hollowT, k); await page.mouse.move(p[0], p[1]); await step(page, 0.05); }
    return (await S(page)).cracks - n0;
  };
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const want = (n) => !only.length || only.some(o => n.startsWith(o));

  const page = await open(W, H, process.env.EXTRA || '');
  await step(page, 0.5); if (want('00')) await snap(page, '00-rest');
  let p = await pt(page, 0.2, 0.1);
  await page.mouse.move(p[0], p[1]); await step(page, 0.6); if (want('01')) await snap(page, '01-hover');
  await pick(page, 0.2, 0.1);
  await step(page, 0.25); if (want('02')) await snap(page, '02-lift');
  await step(page, 1.0); if (want('03')) await snap(page, '03-held');
  await seek(page, flameHand, 1.0); if (want('04')) await snap(page, '04-between-hollows');
  await seek(page, hollowT, 0.5, 4); if (want('05')) await snap(page, '05-heating');
  await burn(page, 4); if (want('06')) await snap(page, '06-crack');
  await step(page, 0.8); if (want('07')) await snap(page, '07-crack-done');
  await step(page, 1.2); if (want('08')) await snap(page, '08-still-holding');
  await page.mouse.up();
  for (let i = 1; i <= 14; i++) { await step(page, 0.1); if (want('09')) await snap(page, '09-return-' + i, i % 4 !== 0); }
  await step(page, 1.2); if (want('10')) await snap(page, '10-landed');
  await click(page, 0.2, 0.1);
  await step(page, 0.42); if (want('11')) await snap(page, '11-flip-mid');
  await step(page, 0.6); if (want('12')) await snap(page, '12-front');
  await step(page, 3.0); if (want('13')) await snap(page, '13-closeup');
  await page.click('#chips button:nth-child(1)'); await step(page, 0.3); if (want('14')) await snap(page, '14-verdict');
  await page.click('#ask'); await page.keyboard.type('三日后雨'); await page.keyboard.press('Enter'); await step(page, 0.4); if (want('15')) await snap(page, '15-yan');
  await step(page, 2.5); if (want('16')) await snap(page, '16-back');
  // 同一处移开再回来：应出一道横裂，不该再追问所占
  await pick(page, 0.2, 0.1); await step(page, 1.0);
  await seek(page, hollowT, 0.4, 4); await step(page, 0.5);
  await seek(page, flameHand, 0.7); await step(page, 0.3);
  await burn(page, 4); await step(page, 0.8); if (want('17')) await snap(page, '17-reburn');
  await page.mouse.up(); await step(page, 3.5);
  await click(page, 0.2, 0.1); await step(page, 1.2); if (want('18')) await snap(page, '18-front-again');
  p = await crackScreen(page, 0);
  await page.mouse.click(p[0], p[1]); await step(page, 3.0); if (want('19')) await snap(page, '19-click-crack');
  await page.mouse.move(5, 5); await step(page, 0.3);
  // 第二处：翻回背面、拎起再灼
  await click(page, 0.2, 0.1); await step(page, 1.2);
  await pick(page, 0.2, 0.1); await step(page, 1.0);
  await seek(page, hollowT, 0.4, 1); await burn(page, 1); await step(page, 0.8); if (want('20')) await snap(page, '20-second-crack');
  await page.mouse.up(); await step(page, 3.5);
  await click(page, 0.2, 0.1); await step(page, 4.5); if (want('21')) await snap(page, '21-second-closeup');
  await page.close();

  // 竖屏
  const mp = await open(390, 844);
  await step(mp, 0.5); if (want('30')) await snap(mp, '30-portrait-rest');
  await pick(mp, 0.2, 0.1); await step(mp, 1.2);
  await seek(mp, hollowT, 0.5, 5); if (want('31')) await snap(mp, '31-portrait-held');
  await burn(mp, 5); await step(mp, 0.8);
  await mp.mouse.up(); await step(mp, 3.5);
  await click(mp, 0.2, 0.1); await step(mp, 4.5); if (want('32')) await snap(mp, '32-portrait-closeup');
  await mp.close();

  if (logs.length) console.log(logs.slice(0, 12).join('\n'));
  await browser.close();
})();
