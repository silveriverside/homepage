// 贯通检查。node scene/dev/test-flight.js 默认走软件渲染。
// Windows 可设 CHENG_GPU=1 复核本机 D3D11；窗口宽度与触控模拟不等同真机。
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const serve = require('./serve.js');
const bundle = require('./offline.cjs');

const quiet = process.env.CHENG_GPU !== '1';
const size = { width: 960, height: 540 };
const phone = { width: 390, height: 844 };
const wide = { width: 1440, height: 600 };
const errors = [];
let passed = 0;
function check(what, ok, value = '') {
  if (ok) passed++;
  else errors.push(what);
  console.log(ok ? 'PASS' : 'FAIL', what, value);
}

const info = p => p.evaluate(() => __stage.info());
const run = (p, seconds, draw = false) => p.evaluate(([seconds, draw]) => {
  __stage.advance(seconds, { fps: 60, draw });
  return __stage.info().state;
}, [seconds, draw]);
const delta = (a,b) => Math.hypot(...a.map((v,i) => v-b[i]));
const onSheet = s => s.landed && s.contact && s.crossing && delta(s.foot,s.target) < .00001;
const inView = s => s && s.projected[2] < 1 && Math.max(...s.projected.slice(0,2).map(Math.abs)) < .95;

function readSheet() {
  __stage.advance(0);
  const thumb = document.createElement('canvas');
  thumb.width=80; thumb.height=48;
  const g=thumb.getContext('2d');
  g.drawImage(document.getElementById('stage'),0,0,80,48);
  const pixels = g.getImageData(0,0,80,48).data;
  // 只作遮挡回归检查。落书之后，需要同时看见16:9 机位下的两张浅色纸和中间暗的装订线。
  function strip(start,end) {
    let light=0,warm=0,n=0;
    for(let y=31;y<42;y++) for(let x=start;x<end;x++) {
      const i=4*(y*80+x);
      light+=pixels[i+1];
      warm+=pixels[i]-pixels[i+2];
      n++;
    }
    return [light/n,warm/n].map(Math.round);
  }
  return [strip(18,30),strip(37,39),strip(46,58)];
}

// 时间由 CDP 指定。渲染器再慢，也不应把快捋当成慢捋。
async function gesture(page, n, duration) {
  const cdp = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  const event = (type, i) => cdp.send('Input.dispatchMouseEvent', {
    type, x: 250 + 146 * i / n, y: 177 - 12 * i / n, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1,
    timestamp: start + duration * i / n,
  });
  await event('mousePressed', 0);
  for (let k = 1; k <= n; k++) await event('mouseMoved', k);
  await event('mouseReleased', n);
  await cdp.detach();
  return page.evaluate(() => {
    __stage.advance(.06, { fps: 60, draw: false });
    const { released, deflection } = __stage.info().state;
    return { released, deflection };
  });
}

async function main() {
  const file = pathToFileURL(bundle(join(__dirname,'../../shots/next/纸上来风.html'))).href;
  const server = await serve();
  const http = 'http://127.0.0.1:' + server.address().port + '/scene/index.html';
  let browser;
  async function open(url, viewport = size, hasTouch = false, reducedMotion = 'no-preference') {
    const local = url.startsWith('file:');
    const page = await browser.newPage({ viewport, hasTouch, reducedMotion, offline: local, deviceScaleFactor: 1 });
    page.setDefaultTimeout(240000);
    page.on('pageerror', e => errors.push(e.message.slice(0,250)));
    page.on('console', m => {
      if (m.type() === 'error' || /Program Info Log|背景画板没能载入/.test(m.text())) {
        errors.push(m.text().slice(0,300));
      }
    });
    page.on('request', r => {
      if (local && /^https?:/.test(r.url())) errors.push('离线版请求外网');
    });
    page.on('requestfailed', r => errors.push(r.url().slice(0,120)));
    await page.goto(url);
    await page.waitForFunction(() => window.__stage?.ready || !document.getElementById('message').hidden, null, { polling: 80 });
    const message = await page.evaluate(() => document.getElementById('message').textContent);
    if (message) throw Error(message);
    return page;
  }
  async function finish(page) {
    const status = await page.evaluate(() => {
      const gl = document.getElementById('stage').getContext('webgl2');
      return !gl.isContextLost() && !gl.getError();
    });
    if (!status) errors.push('WebGL 报错或上下文丢失');
    await page.close();
  }
  try {
    browser = await chromium.launch(quiet
      ? { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] }
      : { channel: 'chromium', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-webgl'] });
    console.log('Chromium', browser.version());
    {
      const p = await open(file);
      await p.waitForFunction(() => __stage.frames >= 3);
      const data = await info(p);
      const renderer = await p.evaluate(() => {
        const gl = document.getElementById('stage').getContext('webgl2');
        const debug = gl.getExtension('WEBGL_debug_renderer_info');
        return debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      });
      check('离线普通模式能自行播放', data.set === 'a1-flower' && data.time > 0, renderer);
      await finish(p);
    }
    {
      const counts = [];
      for (const duration of [1.2,.12]) {
        const result = [];
        for (const n of [6,18,60]) {
          const p = await open(http+'?at=2.5&q=low');
          const stroke = await gesture(p,n,duration);
          result.push(stroke.released);
          const after = await run(p,1.27);
          if (!(stroke.deflection > .002 && after.deflection < .012)) errors.push('花未回正');
          await finish(p);
        }
        counts.push(result);
        check('同一路径的 6、18、60 次输入一致，时长 '+duration+' 秒',
          result[0] > 0 && Math.max(...result)-Math.min(...result) <= 1, result.join('/'));
      }
      check('快捋比慢捋带走更多', Math.min(...counts[1]) > Math.max(...counts[0]));
    }
    {
      const p = await open(http+'?at=0');
      await p.mouse.move(319,160);
      await p.mouse.down();
      await p.evaluate(()=>window.dispatchEvent(new Event('blur')));
      const away = await run(p,1);
      await p.mouse.up();
      check('切走窗口就停手，不在后台把种子吹走', !away.pressing && !away.blowing && away.released === 0);
      await finish(p);
    }
    {
      // 起笔处的水滴和连续拂水都落在网格里。只检查这条路径与来波相遇的效果，
      // 短划、晚落的一笔都可能错过，不能给所有输入一个固定的提前量。
      const crests = {};
      for (const mode of ['静候','轻点','折返']) {
        const p = await open(http+'?at=14&q=low');
        if (mode === '轻点') await p.mouse.click(.51*size.width,.676*size.height);
        if (mode === '折返') {
          for (let i = 0; i <= 50; i++) {
            const u = i / 50;
            const x = .29 + .417*u + .089*Math.sin(u*2*Math.PI);
            const y = .758 - .216*u - .086*Math.sin(2.22*2*Math.PI*u);
            await p.mouse.move(x*size.width, y*size.height);
            if (!i) await p.mouse.down();
            await run(p,1/30);
          }
          await p.mouse.up();
          const clearing = await run(p,1.05,true);
          check('收笔后透出湖底，暖窗回到透视范围', clearing.glimpse > .92 &&
            Math.hypot(clearing.breach[0]-2.1, clearing.breach[1]-18.6) < 3.1);
        }
        crests[mode] = await run(p,23.1-(await info(p)).time,true);
        await finish(p);
      }
      const { 静候: still, 轻点: drop, 折返: hand } = crests;
      check('静候也会合浪，轻点没有提前放映下一幕', still.crestAt > 19 && drop.stroke === 0 &&
        Math.abs(still.crestAt-drop.crestAt) < .08 && Math.abs(still.crestSide-drop.crestSide) < .1);
      check('折返拂水和回波相遇，合浪时机与偏向都改变', hand.stroke > 50 && hand.crestAt > 0 &&
        still.crestAt-hand.crestAt > .4 && still.crestSide-hand.crestSide > .8,
        [still,drop,hand].map(s=>[s.crestAt,s.crestSide].map(v=>v?.toFixed(2)).join('/')).join(' '));
    }
    {
      const result = [];
      for (const steps of [1,6,60]) {
        const p = await open(http+'?at=14&q=low');
        await p.mouse.move(300,414);
        await p.mouse.down();
        await p.mouse.move(670,367,{steps});
        await p.mouse.up();
        const line = await run(p,.25);
        result.push(line);
        if (steps === 1) {
          const book = await run(p,37,true);
          check('只有一次移动的快笔也能落到书上', line.stroke >= 3 && onSheet(book) && book.ink === line.stroke);
        }
        await finish(p);
      }
      check('同一条直线分成 1、6、60 次移动，笔迹点数和波高都稳定',
        result.every(x=>x.stroke === result[0].stroke && !x.drawing && Math.abs(x.peak-result[0].peak)<.001),
        result.map(x=>x.stroke+'/'+x.peak.toFixed(3)).join(' '));
    }
    {
      const p = await open(http+'?at=0');
      await p.mouse.move(319,160);
      await p.mouse.down();
      await p.mouse.move(321,161);
      await p.mouse.up();
      const s = await run(p,.12);
      check('轻点轻微滑动只算一次', s.released === 3);
      const lake = await run(p,5.21);
      check('主动放飞后可以提前看水', lake.pan === 1 && lake.lake !== null);
      const end = await run(p,46,true);
      check('提前放飞也能跟着同一粒种子落下', onSheet(end));
      await finish(p);
    }
    {
      const p = await open(http + '?at=14&q=high');
      await p.mouse.move(312,417);
      await p.mouse.down();
      for (let k=1;k<=26;k++) {
        const a = k/26;
        await p.mouse.move(312 + 365*a + 84*Math.sin(a*6.28),417 - 76*a - 35*Math.sin(a*10));
        await run(p,1/30);
      }
      await p.mouse.up();
      const water = await run(p,.5,true);
      check('笔迹拂开水，岸上暂时看不到建筑', water.stroke > 8 && water.peak > .01 && water.glimpse > .3 && !water.castle, water.stroke);
      const frame = await p.evaluate(() => {
        let prev;
        for (let k=0;k<950;k++) {
          const s = __stage.info();
          if (s.set === 'a6-flight') return { prev, now:s.state };
          prev = s.state.exit;
          __stage.advance(1/60,{fps:60,draw:false});
        }
      });
      check('交接一帧的位置连续', frame && delta(frame.prev.p,frame.now.lead) < .026, frame?.now.flight);
      const fly = await run(p,2.6,true);
      check('交接后波纹仍在传播', fly.peak>0 && fly.peak!==frame.now.peak);
      check('真实笔迹随同一粒种子进入下一段', fly.visibleHouse && fly.stroke === water.stroke && fly.ink === water.stroke);
      await p.mouse.move(81,464);
      await p.mouse.down();
      const left = await run(p,.85);
      await p.mouse.move(904,36);
      const right = await run(p,.89);
      check('反向操纵能回转并加速，种子保持在画内', left.steer[0] < -.68 && right.steer[0] > .69 && left.speed < right.speed && inView(left) && inView(right));
      await p.mouse.up();
      const up = await run(p,.74);
      check('放开后回到风里', Math.abs(up.steer[0]) < .06 && up.speed > 1.1 && up.rising > 0);
      // 上升后留四五秒从高处看过旧屋和后山，再随风回落。
      const high = await run(p,3.35,true);
      check('弧廊、后山土层、铜环和同一粒种子同框',
        high.eye[1]>12 && high.visibleHouse && inView(high) && [high.hill,high.ring,high.arch,high.window]
          .every(p=>p.every(x=>Math.abs(x)<1)), [high.eye,high.hill,high.ring,high.arch,high.window]);
      const win = await run(p,10.34,true);
      check('回水在入窗前安静下来', win.peak===0);
      check('窗扇已开，种子仍在画内', win.air > .83 && inView(win),win.flight);
      const at = await run(p,5.2,true);
      const [l,mid,r]=await p.evaluate(readSheet);
      check('落书后书页和装订线没有被背景误盖住',
        Math.min(l[0],r[0])>mid[0]+25 && Math.min(l[1],r[1])>60, JSON.stringify([l,mid,r]));
      const more = await run(p,.67);
      check('落纸后停留，笔迹和果实触点不漂移', onSheet(at) && at.ink === water.stroke && delta(at.foot,more.foot) < 1e-7 && delta(at.eye,more.eye) < 1e-7);
      await finish(p);
    }
    {
      const p = await open(file + '?at=51&embed=1&q=low', phone, true);
      const s = await info(p);
      const ui = await p.evaluate(() => {
        const c = document.querySelector('#stage');
        return [getComputedStyle(c).touchAction, getComputedStyle(document.querySelector('#hud')).display];
      });
      check('离线竖屏嵌入留出纵向滚动', ui[0] === 'pan-y' && ui[1] === 'none');
      check('直接定帧时不必先画过水，未画笔迹也能落书', s.set === 'a6-flight' && onSheet(s.state) && s.state.ink === 0 && inView(s.state));
      await p.setViewportSize(wide);
      await p.waitForFunction(n => __stage.frames > n, s.frames);
      const changed = await info(p);
      check('转为宽屏后视点重算，定帧时钟与触点不动', changed.time === s.time && inView(changed.state) && delta(changed.state.foot,s.state.foot) < 1e-6);
      await finish(p);
    }
    {
      const p = await open(file + '?set=a6-flight&at=0&embed=1&q=low',phone,true);
      const s = await info(p);
      check('直接从飞行起点进入，已接到窗和水面', s.set === 'a6-flight' && s.state.visibleHouse && s.state.flight === 0);
      const cdp = await p.context().newCDPSession(p);
      const finger = (type,x,y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{x,y}] });
      await finger('touchStart',54,603);
      await run(p,.35);
      await finger('touchMove',338,603);
      const first = await run(p,1.51,true);
      await finger('touchEnd');
      const back = await run(p,1);
      await cdp.detach();
      check('模拟单指横向操纵和松开', first.steer[0] > .59 && inView(first) && Math.abs(back.steer[0]) < .03, first.steer[0]);
      const travel = await p.evaluate(() => {
        let minY = Infinity, max = 0;
        for (let i=0;i<296;i++) {
          __stage.advance(.08333333333333333,{ fps:60, draw:false });
          const s = __stage.info().state;
          minY = Math.min(minY,s.foot[1]);
          max = Math.max(max,...s.projected.slice(0,2).map(Math.abs));
          if(s.done) break;
        }
        return { minY, max };
      });
      check('竖屏抽样中果实离水，花心不出画',travel.minY > .1 && travel.max < .95, JSON.stringify(travel));
      const landed = await run(p,0,true);
      check('竖屏进窗能落在书上',onSheet(landed));
      await finish(p);
    }
    {
      // 距窗台一样远时，桌面机位已被外墙包住，竖屏的下沿还可能露出水。
      const p = await open(http + '?set=a6-flight&at=0&q=low',size);
      const s = await p.evaluate(()=>{
        for (let i=0;i<860 && __stage.info().state.flight < 14.89;i++) __stage.advance(1/30,{fps:60,draw:false});
        __stage.advance(0);
        return __stage.info();
      });
      await p.setViewportSize(phone);
      await p.waitForFunction(n=>__stage.frames>n,s.frames);
      const narrow = await info(p);
      await p.setViewportSize(size);
      await p.waitForFunction(n=>__stage.frames>n,narrow.frames);
      const back = await info(p);
      check('贴窗时随画幅重判倒影，机位和时钟不跳',
        !s.state.water && narrow.state.water && !back.state.water && s.time===back.time &&
        delta(s.state.lead,back.state.lead)<1e-6 && inView(narrow.state), [s.state.water,narrow.state.water,back.state.water]);
      await finish(p);
    }
    {
      const p = await open(http + '?set=a6-flight&at=4.027&q=low',wide);
      const orig = await info(p);
      const last = await run(p,.013,true);
      const next = await info(p);
      check('任意时长只走请求的秒数', Math.abs(next.time-orig.time-.013)<1e-8);
      check('超宽屏的飞行定帧仍有楼与种子', last.visibleHouse && inView(last));
      await finish(p);
    }
    {
      const p = await open(file+'?at=0&embed=1&q=low',phone,true,'reduce');
      const first = await info(p);
      await p.emulateMedia({reducedMotion:'no-preference'});
      await run(p,1.2);
      const full = await info(p);
      await p.emulateMedia({reducedMotion:'reduce'});
      const s = await run(p,31.9,true);
      check('系统减少动态效果可在中途切换，降低摆幅与上升加速',
        first.motion<.26 && full.motion>.98 && (await info(p)).motion<.26 && inView(s) && s.speed<1.13);
      const hold = await run(p,19,true);
      check('弱动态竖屏仍然能落书',onSheet(hold) && inView(hold));
      await finish(p);
    }
    check('所有页面、着色器与 WebGL 检查无错误', errors.length === 0);
    console.log(passed + ' 项通过');
    if(errors.length) throw Error(errors.join(' | '));
  } finally {
    await browser?.close();
    server.close();
  }
}

main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
