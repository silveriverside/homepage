const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2] || 'http://127.0.0.1:8765/index.html';
  const out = process.argv[3] || 'shots';
  const W = +(process.argv[4] || 1280), H = +(process.argv[5] || 800);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: {width: W, height: H}, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', e => errs.push('[pageerror] ' + e.message.slice(0, 300)));
  page.on('console', m => { if (m.type() === 'error') errs.push('[console] ' + m.text().slice(0, 300)); });
  await page.goto(url + '?noframes=1');
  await page.waitForTimeout(2500);
  await page.screenshot({ path: out + '/home-01-hero.png', timeout: 60000 });
  console.log('shot hero');
  const secs = ['past', 'ideal', 'works', 'interests', 'people', 'contact'];
  for (let i = 0; i < secs.length; i++) {
    await page.evaluate(id => document.getElementById(id).scrollIntoView({behavior: 'instant', block: 'start'}), secs[i]);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: out + '/home-0' + (i + 2) + '-' + secs[i] + '.png', timeout: 60000 });
    console.log('shot', secs[i]);
  }
  await page.evaluate(() => { scrollTo(0, 0); document.getElementById('langBtn').click(); });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/home-en-hero.png', timeout: 60000 });
  await page.evaluate(() => document.getElementById('ideal').scrollIntoView({behavior: 'instant', block: 'start'}));
  await page.waitForTimeout(1200);
  await page.screenshot({ path: out + '/home-en-ideal.png', timeout: 60000 });
  console.log('shot en');
  await page.emulateMedia({ media: 'print' });
  await page.pdf({ path: out + '/home-resume-en.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  await page.evaluate(() => document.getElementById('langBtn').click());
  await page.waitForTimeout(400);
  await page.pdf({ path: out + '/home-resume-zh.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('pdf done');
  console.log('errors:', errs.length ? errs.join(' | ') : 'none');
  await browser.close();
})().catch(e => { console.error('FATAL', e); process.exit(1); });
