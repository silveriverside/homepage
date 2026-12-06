const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl'] });
  const page = await browser.newPage({ viewport: {width: 900, height: 600} });
  page.on('pageerror', e => console.log('[pageerror]', e.message.slice(0, 400)));
  page.on('console', m => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 400)); });
  await page.goto('file://' + path.resolve(process.argv[2]));
  await page.waitForFunction(() => window.__dandelion && window.__dandelion.ready, { timeout: 60000 });
  await page.waitForTimeout(4000);
  const read = () => page.evaluate(() => ({
    az: window.__dandelion.cam.azT,
    el: window.__dandelion.cam.elT,
    d: window.__dandelion.cam.dist,
    st: window.__dandelion.state(),
  }));
  const s0 = await read();
  // 1) 在空白处拖拽 → 环视
  await page.mouse.move(80, 520); await page.mouse.down();
  await page.mouse.move(160, 480, { steps: 5 }); await page.mouse.move(240, 450, { steps: 5 });
  await page.mouse.up();
  const s1 = await read();
  console.log('orbit (drag on empty):', s0.az !== s1.az || s0.el !== s1.el);
  // 2) 滚轮 → 缩放
  await page.mouse.wheel(0, -300);
  const s2 = await read();
  console.log('zoom:', s1.d !== s2.d);
  // 3) 在绒球上点击 → 抖一下 + 抖落几枚
  await page.mouse.click(450, 300);
  await page.waitForTimeout(1200);
  const s3 = await read();
  console.log('tap → released:', s3.st.released - s2.st.released, 'tilt:', JSON.stringify(s3.st.tilt.map(v => +v.toFixed(4))));
  // 4) 在绒球上滑动 → 捋过（不应改变机位）
  await page.mouse.move(380, 300); await page.mouse.down();
  await page.mouse.move(470, 300, { steps: 6 }); await page.mouse.move(560, 300, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(2500);        // 软件渲染一帧要几百毫秒，等帧循环处理完
  const s4 = await read();
  console.log('stroke → camera unchanged:', s3.az === s4.az && s3.el === s4.el, 'dispMax(mm):', +(s4.st.dispMax*1000).toFixed(2), 'released:', s4.st.released - s3.st.released, '（软件渲染下事件被拉成几秒一个 = 极慢抚过，飞散少是预期）');
  await page.click('#bAudit');
  console.log('audit on:', await page.evaluate(() => document.getElementById('bAudit').classList.contains('on')));
  await page.click('#bReset');
  const s5 = await read();
  console.log('reset → released:', s5.st.released);
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
