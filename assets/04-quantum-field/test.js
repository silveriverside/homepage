// 物理自检：node test.js [free wigner inter energy cone scan]
// 在无头 Chromium（SwiftShader）里通过页面自带的 window.__qf 接口驱动真实着色器，
// 与精确解 / 独立的 numpy 实现（reference.py）对比。
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.resolve(__dirname, 'index.html') + '?n=64&auto=0&scale=1&ui=0';
// 可选：只跑指定项，如  node test.js free wigner inter energy cone scan
const ONLY = process.argv.slice(2);
const want = name => !ONLY.length || ONLY.includes(name);
let failures = 0;
const check = (name, ok, detail) => {
  console.log(`${ok ? '  ok ' : ' FAIL'}  ${name}  ${detail}`);
  if (!ok) failures++;
};

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 480, height: 300 } });
  page.on('console', m => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
  page.on('pageerror', e => console.log('[pageerror]', e.message));
  await page.goto(PAGE, { waitUntil: 'commit', timeout: 120000 });
  await page.waitForFunction(() => window.__qf && window.__qf.done, null, { timeout: 120000, polling: 200 });
  const info = await page.evaluate(() => ({ N: window.__qf.N, m2c: window.__qf.M2_CRIT, lambda: window.__qf.P.lambda }));
  console.log(`N=${info.N}  λ=${info.lambda}  临界点 m²_c=${info.m2c.toFixed(2)}\n`);

  // 1. 自由场：欧氏路径积分 ⟨φ²⟩ vs 晶格精确解 (1/N²) Σ_k 1/ω_k²，ω_k² = m² + 4sin²(k_x/2) + 4sin²(k_y/2)
  for (const m2 of want('free') ? [0.1, 0.5] : []) {
    const r = await page.evaluate(({ m2 }) => {
      const q = window.__qf, N = q.N, n = N*N;
      q.set({ lambda: 0, m2, mode: 'euclid', delta: 1.2 });
      q.init();
      const blocks = []; let bs = 0, bc = 0;
      for (let k = 0; k < 300; k++) {
        q.sweeps(10);
        const b = q.read(); let m = 0;
        for (let i = 0; i < n; i++) m += b[4*i]*b[4*i];
        bs += m/n; bc++;
        if (bc === 20) { blocks.push(bs/bc); bs = 0; bc = 0; }
      }
      const mean = blocks.reduce((a, b) => a + b, 0)/blocks.length;
      const sd = Math.sqrt(blocks.reduce((a, b) => a + (b-mean)*(b-mean), 0)/(blocks.length - 1)/blocks.length);
      let ex = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++)
        ex += 1/(m2 + 4*Math.sin(Math.PI*i/N)**2 + 4*Math.sin(Math.PI*j/N)**2);
      return { mean, sd, exact: ex/n };
    }, { m2 });
    check(`自由场 λ=0, m²=${m2}: 欧氏 ⟨φ²⟩`, Math.abs(r.mean - r.exact) < 4*r.sd + 3e-4,
      `MC ${r.mean.toFixed(5)} ± ${r.sd.toFixed(5)}  精确 ${r.exact.toFixed(5)}`);
  }

  // 2. 实时真空的 Wigner 采样：⟨φ²⟩ = (1/N²) Σ 1/(2ω_k)，⟨π²⟩ = (1/N²) Σ ω_k/2
  if (want('wigner')) {
    const r = await page.evaluate(() => {
      const q = window.__qf, N = q.N, n = N*N, K = 80, m2 = 0.1;
      q.set({ lambda: 0.25, m2, mode: 'euclid' });
      q.init();
      const s = [0, 0], s2 = [0, 0];
      for (let k = 0; k < K; k++) {
        q.set({ mode: 'real', fresh: true });
        const b = q.read(); let a = 0, c = 0;
        for (let i = 0; i < n; i++) { a += b[4*i]*b[4*i]; c += b[4*i+1]*b[4*i+1]; }
        s[0] += a/n; s[1] += c/n; s2[0] += (a/n)*(a/n); s2[1] += (c/n)*(c/n);
      }
      const stat = i => [s[i]/K, Math.sqrt(Math.max(0, s2[i]/K - (s[i]/K)*(s[i]/K))/(K - 1))];
      let ex = 0, ep = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const w = Math.sqrt(m2 + 4*Math.sin(Math.PI*i/N)**2 + 4*Math.sin(Math.PI*j/N)**2);
        ex += 1/(2*w); ep += w/2;
      }
      return { phi: stat(0), pi: stat(1), ex: ex/n, ep: ep/n };
    });
    check('Wigner 采样: ⟨φ²⟩', Math.abs(r.phi[0] - r.ex) < 4*r.phi[1] + 1e-3, `采样 ${r.phi[0].toFixed(4)} ± ${r.phi[1].toFixed(4)}  精确 ${r.ex.toFixed(4)}`);
    check('Wigner 采样: ⟨π²⟩', Math.abs(r.pi[0] - r.ep) < 4*r.pi[1] + 1e-3, `采样 ${r.pi[0].toFixed(4)} ± ${r.pi[1].toFixed(4)}  精确 ${r.ep.toFixed(4)}`);
  }

  // 3. 相互作用场：⟨φ²⟩、⟨φ⁴⟩、⟨|φ|⟩ vs numpy 独立实现（高斯提案 + 另一条 ΔS 计算路径）
  for (const c of want('inter') ? [{ m2: 0.1, lam: 0.25 }, { m2: -0.3, lam: 0.25 }, { m2: -0.8, lam: 0.25 }, { m2: -0.9, lam: 1 }] : []) {
    const g = await page.evaluate(({ m2, lam }) => {
      const q = window.__qf, N = q.N, n = N*N;
      q.set({ lambda: lam, m2, mode: 'euclid', delta: 1.2 });
      q.init();
      q.sweeps(800);
      const obs = []; let a2 = 0, a4 = 0, aa = 0, bc = 0;
      for (let k = 0; k < 400; k++) {
        q.sweeps(10);
        const b = q.read(); let m2_ = 0, m4 = 0, ma = 0;
        for (let i = 0; i < n; i++) { const v = b[4*i], v2 = v*v; m2_ += v2; m4 += v2*v2; ma += Math.abs(v); }
        a2 += m2_/n; a4 += m4/n; aa += ma/n; bc++;
        if (bc === 20) { obs.push([a2/bc, a4/bc, aa/bc]); a2 = a4 = aa = 0; bc = 0; }
      }
      const stat = i => {
        const v = obs.map(o => o[i]), mean = v.reduce((a, b) => a + b, 0)/v.length;
        return [mean, Math.sqrt(v.reduce((a, b) => a + (b-mean)*(b-mean), 0)/(v.length - 1)/v.length)];
      };
      return { phi2: stat(0), phi4: stat(1), abs: stat(2) };
    }, c);
    const ref = JSON.parse(execFileSync('python3', [
      path.resolve(__dirname, 'reference.py'),
      JSON.stringify({ N: 64, m2: c.m2, lam: c.lam, burn: 1500, sweeps: 16000 }),
    ], { encoding: 'utf8' }));
    for (const k of ['phi2', 'phi4', 'abs']) {
      const d = g[k][0] - ref[k][0], s = Math.hypot(g[k][1], ref[k][1]);
      check(`相互作用 λ=${c.lam}, m²=${c.m2}: ${k}`, Math.abs(d) < 4*s + 2e-3,
        `GPU ${g[k][0].toFixed(4)} ± ${g[k][1].toFixed(4)}  numpy ${ref[k][0].toFixed(4)} ± ${ref[k][1].toFixed(4)}`);
    }
  }

  // 4. 实时蛙跳：能量守恒（E 用整数时刻的 πⁿ = π^{n+½} − (dt/2)F(φⁿ)）。
  //    这个系统的能量由紫外零点能主导，辛积分器的能量误差是 O(dt²)，量级 ω²dt²/12：
  //    dt = 0.05 时约 2–4%，dt = 0.1 时约 4 倍。判据：偏差 ∝ dt²、无长期漂移。
  if (want('energy')) {
    const r = await page.evaluate(() => {
      const q = window.__qf, N = q.N;
      const energy = () => {
        const b = q.read(), m2 = q.P.m2, lam = q.P.lambda, h = q.P.dt/2; let e = 0;
        for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
          const phi = b[4*(j*N+i)];
          let g = 0, nb = 0;
          for (const k of [j*N + (i+1)%N, j*N + (i+N-1)%N, ((j+1)%N)*N + i, ((j+N-1)%N)*N + i]) { const d = b[4*k] - phi; g += d*d; nb += b[4*k]; }
          const pi = b[4*(j*N+i)+1] - h*(nb - 4*phi - m2*phi - lam*phi*phi*phi);
          e += 0.5*pi*pi + 0.125*g + 0.5*m2*phi*phi + 0.25*lam*phi*phi*phi*phi;
        }
        return e/(N*N);
      };
      const run = (dt, steps) => {
        q.set({ lambda: 0.25, m2: -0.6, dt, mode: 'euclid' });
        q.init(); q.set({ mode: 'real', fresh: true });
        const e0 = energy(); let dev = 0; const es = [];
        for (let s = 0; s < steps; s += 50) { q.steps(50); const e = energy(); dev = Math.max(dev, Math.abs(e - e0)); es.push(e); }
        const n = es.length, mx = (n - 1)/2, my = es.reduce((a, b) => a + b, 0)/n;
        let num = 0, den = 0;
        es.forEach((e, i) => { num += (i - mx)*(e - my); den += (i - mx)*(i - mx); });
        return { e0, dev: dev/Math.abs(e0), drift: Math.abs(num/den*n)/Math.abs(e0) };
      };
      return { a: run(0.05, 4000), b: run(0.1, 2000) };
    });
    const ratio = r.b.dev/r.a.dev;
    check('实时能量守恒 dt=0.05', r.a.dev < 0.08 && r.a.drift < 5e-3,
      `E/N² = ${r.a.e0.toFixed(4)}  最大相对偏差 ${(r.a.dev*100).toFixed(1)}%  200 个时间单位内的漂移 ${(r.a.drift*100).toFixed(2)}%`);
    check('实时能量守恒 dt=0.1（偏差 ∝ dt²）', r.b.dev < 0.3 && r.b.drift < 1e-2 && ratio > 2.5 && ratio < 6,
      `最大相对偏差 ${(r.b.dev*100).toFixed(1)}%  漂移 ${(r.b.drift*100).toFixed(2)}%  与 dt=0.05 的比值 ${ratio.toFixed(2)}（理论 4）`);
  }

  // 5. 光锥：从静止的场出发，中心加源 120 步，光锥之外必须严格为零
  if (want('cone')) {
    const r = await page.evaluate(() => {
      const q = window.__qf, N = q.N, c = N/2;
      q.set({ lambda: 0.25, m2: 0.1, dt: 0.05, mode: 'euclid' });
      q.init(); q.set({ mode: 'real' }); q.zero();
      q.src.pos = [c, c]; q.src.rad = 3; q.src.amp = 1.6; q.src.target = 1.6;
      q.steps(120);
      q.src.amp = 0; q.src.target = 0;
      const b = q.read(); let outside = 0, inside = 0;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        let dx = Math.abs(i - c), dy = Math.abs(j - c); dx = Math.min(dx, N - dx); dy = Math.min(dy, N - dy);
        const v = Math.abs(b[4*(j*N + i)]);
        if (Math.max(dx, dy) > 132) outside = Math.max(outside, v); else inside = Math.max(inside, v);
      }
      return { outside, inside };
    });
    check('光锥（因果性）', r.outside < 1e-6 && r.inside > 0.05,
      `120 步后：锥外 max|φ| = ${r.outside.toExponential(2)}  锥内 max|φ| = ${r.inside.toFixed(3)}`);
  }

  // 6. 从对称相降温：场应保持亚稳到临界点 m²_c 附近才离开对称相（⟨φ²⟩ 跃升）。
  //    落到破缺相后可能停在条纹态（周期边界下畴壁带拓扑稳定），所以不看 ⟨|φ|⟩。
  if (want('scan')) {
    const rows = await page.evaluate(() => {
      const q = window.__qf, N = q.N, n = N*N;
      q.set({ lambda: q.P.lambda, m2: 0.3, mode: 'euclid', delta: 1.2 });
      q.init();
      const rows = [];
      for (let m2 = 0.30; m2 >= -0.81; m2 -= 0.05) {
        q.set({ m2 });
        q.sweeps(400);
        let a1 = 0, a2 = 0, a4 = 0, cnt = 0;
        for (let k = 0; k < 60; k++) {
          q.sweeps(10);
          const b = q.read(); let m1 = 0, m2_ = 0, m4 = 0;
          for (let i = 0; i < n; i++) { const v = b[4*i], v2 = v*v; m1 += v; m2_ += v2; m4 += v2*v2; }
          a1 += m1/n; a2 += m2_/n; a4 += m4/n; cnt++;
        }
        a1 /= cnt; a2 /= cnt; a4 /= cnt;
        rows.push({ m2: +m2.toFixed(2), abs: Math.abs(a1), phi2: a2, U: 1 - a4/(3*a2*a2) });
      }
      return rows;
    });
    console.log('\n  从对称相降温（N=64）');
    console.log('   m²      ⟨|φ|⟩   ⟨φ²⟩    U');
    for (const r of rows) console.log(`  ${r.m2.toFixed(2).padStart(5)}   ${r.abs.toFixed(3)}   ${r.phi2.toFixed(3)}   ${r.U.toFixed(3)}`);
    const jump = rows.find(r => r.phi2 > 1.0);
    check('临界点 m²_c 附近离开对称相', !!jump && Math.abs(jump.m2 - info.m2c) < 0.2,
      jump ? `⟨φ²⟩ 首次超过 1.0 在 m²=${jump.m2.toFixed(2)}，临界点刻度 ${info.m2c.toFixed(2)}` : '未观察到相变');
  }

  await browser.close();
  console.log(failures ? `\n${failures} 项未通过` : '\n全部通过');
  process.exit(failures ? 1 : 0);
})().catch(e => { console.error('[fatal]', e); process.exit(2); });
