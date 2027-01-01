// 主线外壳：渲染器与画质、时钟、段落调度、指针路由、审片钩子。
// 外壳不改段落主体的渲染、状态机、镜头与交互；段落之间靠 exit / enter 交接。段落约定见 shell/sets.js。
//
// 地址参数：
//   ?embed=1     嵌进别的页面：隐藏调试信息，触屏让出纵向滚动，离开视口自动暂停
//   ?at=<秒>     定帧：不带指针输入把段落时钟推进到这一刻，画一帧后停住
//   ?set=<id>    从指定段落开始
//   ?q=high|medium|low  指定画质档（指定后不再自动降档）
//   ?dream=1|zhuang|hui  飞升途中靠近彩瓦。直达后面的章节不会触发
//   ?tour=1      连续审片。普通模式在可操作的物件前留步
//   ?hud=1       显示时间、段落、画质与帧率
import * as T from 'three';
import { haloTexture } from './lib/geometry.js';
import { createQuality } from './shell/quality.js';
import { createSound } from './shell/sound.js';
import { SETS } from './shell/sets.js';

const query = new URLSearchParams(location.search);
const canvas = document.querySelector('#stage');
const hud = document.querySelector('#hud');
const message = document.querySelector('#message');

function fail(text, error) {
  if (error) console.error(error);
  hud.hidden = true;
  message.textContent = text;
  message.hidden = false;
}

async function start() {
  const embed = query.get('embed') === '1';
  const at = Number(query.get('at'));
  const frozen = query.has('at') && Number.isFinite(at) && at >= 0;
  const showHud = query.get('hud') === '1' && !embed;
  document.body.classList.toggle('embed', embed);
  hud.hidden = !showHud;

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = false;
  renderer.localClippingEnabled = true;   // 段落用材质级裁剪平面（例如水面以下不画）
  const quality = createQuality(renderer, query);
  const scene = new T.Scene();
  scene.background = new T.Color(0x0c1718);
  // 全线共用一盏太阳与一片天光：段落成为当前段时按自己的需要摆放，外壳不替段落换灯。
  const sun = new T.DirectionalLight(0xffdab7, 3.21);
  const sky = new T.HemisphereLight(0x9cbff5, 0x3e679b, 1.02);
  scene.add(sun, sky);
  const camera = new T.PerspectiveCamera(38, 1, 0.035, 310);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = { T, scene, camera, renderer, canvas, map: haloTexture(), quality, sun, sky, motion: calm.matches ? .23 : 1 };

  ctx.audio=createSound(document.querySelector('#audio'));
  const story = ctx.story = {
    tour: query.get('tour') === '1', seeking: false, world: 'alpha', side: 0, visited: new Set(),
    pick: query.get('pick'), note: query.get('note'), embed, frozen,
    dream: ['1','zhuang','hui'].includes(query.get('dream'))?query.get('dream'):null,
  };
  const mounted = [];
  let active = null, nextIndex = 0, loading = null, prepared = null;
  let running = false, inView = true, last = null, raf = 0;

  const stage = (window.__stage = {
    ready: false,
    frames: 0,
    time: 0,
    tier: quality.tier,
    get set() { return active?.meta.id ?? null; },
    info() {
      return {
        set: active?.meta.id ?? null,
        time: stage.time,
        frames: stage.frames,
        tier: quality.tier,
        detail: quality.detail,
        scale: quality.scale,
        ratio: renderer.getPixelRatio(),
        motion: ctx.motion,
        audio: ctx.audio.state(),
        sound: active?.sound?.() ?? null,
        memory: { ...renderer.info.memory },
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        state: active?.debug?.() ?? null,
      };
    },
    // 审片与自检用：按固定步长推进段落时钟，只在最后画一帧（draw=false 时一帧也不画）。
    advance(seconds, { fps = 30, draw = true } = {}) {
      if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(seconds) || seconds < 0) throw RangeError('无效的审片时长或帧率');
      const dt = 1 / fps;
      const steps = Math.floor(seconds * fps + 1e-9);
      for (let i = 0; i < steps; i++) tick(dt, false);
      const rest = seconds - steps * dt;
      if (rest > 1e-9) tick(rest, false);
      tick(0, draw);
      return stage.time;
    },
  });

  // 已备好的场景同步交接。一次 advance() 可以跨多站，不必在每段末尾等一次微任务。
  function enter(index) {
    const entry = SETS[index];
    if (entry.module) return build(index,entry.module);
    return entry.load().then(mod => build(index,mod));
  }
  function build(index,mod) {
    const entry = SETS[index];
    const set = mod.create(ctx, prepared);
    const following = SETS[index + 1]?.module;
    prepared = following?.prepare?.(ctx, set.exit);
    set.meta = mod.meta ?? { id: entry.id };
    // 段落要等素材（画板、贴图）到齐再开演；等不到也照常开始，最多等 8 秒。
    const materials = !frozen && set.prepare?.();
    // 只有明确选了梦蝶的入口才在这里等准备，略过飞行直接去房间的地址照常启动。
    const preview = !frozen && !active && (!requested.follows || requested.id==='a6-flight') && prepared?.preflight?.();
    if (set.ready || materials || preview) {
      let timer;
      return Promise.race([
        Promise.all([set.ready, materials, preview]),
        new Promise(resolve => { timer = setTimeout(resolve, 8000); }),
      ]).finally(() => clearTimeout(timer)).then(() => activate(index,set));
    }
    activate(index,set);
  }
  function activate(index,set) {
    // 从星图到下一页可以是一次连续的拖动。保留同一根手指的捕获，取消和失焦仍经原路处理。
    const bookPress = held && active?.exit?.finger && set.acceptPage;
    if (!bookPress) cancelPress();
    set.enter?.(active?.exit);
    if (bookPress) set.acceptPage(active.exit.finger,held.point);
    mounted.push(set);
    active = set;
    nextIndex = index + 1;
    canvas.dataset.set = set.meta.id;
    set.resize?.(canvas.clientWidth, canvas.clientHeight);
    SETS[nextIndex]?.load?.().catch(() => {});
  }

  function tick(dt, draw = true) {
    if (paused && dt > 0) return;
    stage.time += dt;
    ctx.motion = T.MathUtils.lerp(ctx.motion, calm.matches ? .23 : 1, 1 - Math.exp(-dt * 6));
    for (const set of mounted) set.update(dt, { time: stage.time, active: set === active, draw });
    if (active?.done && !loading && nextIndex < SETS.length) {
      const wait = enter(nextIndex);
      if (wait) loading = wait.catch(error => fail('下一段没能载入。', error))
        .finally(() => { loading = null; });
      else active.update(0, { time: stage.time, active: true, draw });
    }
    for (let i = mounted.length - 1; i >= 0; i--) {
      const set = mounted[i];
      if (set !== active && set.release?.()) {
        set.dispose?.();
        mounted.splice(i, 1);
      }
    }
    canvas.dataset.done = active?.done ? '1' : '0';
    if (!draw) return;
    if(active.render) active.render();
    else renderer.render(active.view?.() ?? scene, camera);
    active.overlay?.();
    if(ctx.audio.active&&active.sound) ctx.audio.update(active.sound());
    stage.frames++;
    canvas.dataset.time = stage.time.toFixed(3);
    if (showHud) {
      hud.textContent = 't=' + stage.time.toFixed(2) + '  ' + (active?.meta.id ?? '-') + '  ' + quality.tier + '×' + quality.scale
        + '  ' + (1000 / Math.max(1, quality.average)).toFixed(0) + 'fps';
    }
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const real = last == null ? 0 : Math.max(0, (now - last) / 1000);
    last = now;
    quality.frame(real);
    tick(Math.min(0.1, real));
  }
  function run() {
    if (!stage.ready || !visible()) return;
    ctx.audio.cover(false);
    if (running || frozen) return;
    running = true;
    last = null;
    raf = requestAnimationFrame(loop);
  }
  function halt() {
    cancelPress();
    active?.pause?.();
    ctx.audio.cover(true);
    if (!running) return;
    running = false;
    cancelAnimationFrame(raf);
    last = null;
  }
  let paused = false;
  const visible = () => !document.hidden && inView && !paused;
  ctx.hold = yes => {
    paused = yes;
    ctx.audio.cover(yes || document.hidden || !inView);
    if (!visible()) halt();
    else run();
  };
  // 退出原件前，重画一次物镜用于回切。不能提前走钟、恢复声音或触发下一次输入。
  ctx.refresh = () => {
    if (paused && active && stage.ready) tick(0);
  };
  ctx.redraw = () => {
    if (stage.ready && !running && !paused) tick(0);
  };
  document.addEventListener('visibilitychange', () => (visible() ? run() : halt()));
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      inView = entries[entries.length - 1].isIntersecting;
      visible() ? run() : halt();
    }).observe(canvas);
  }

  function resize() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    renderer.setPixelRatio(quality.ratio(w, h));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    for (const set of mounted) set.resize?.(w, h);
    if (!running && active) tick(0);
  }
  window.addEventListener('resize', resize);
  quality.onChange((detail) => {
    for (const set of mounted) set.detail?.(detail);
    resize();
  });

  // 指针：外壳只做归一化与捕获，语义全在段落里。
  function info(e) {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width), h = Math.max(1, rect.height);
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    return { x, y, w, h, nx: (x / w) * 2 - 1, ny: 1 - (y / h) * 2, pointerType: e.pointerType, now: e.timeStamp };
  }
  // 浏览器可能合并移动事件，或在切出窗口、触屏滚动时只撤销捕获。一次只认一根手指。
  window.addEventListener('keydown',()=>{delete canvas.dataset.pointer;},true);
  let held = null;
  function cancelPress() {
    if (!held) return;
    const { id, point } = held;
    held = null;
    active?.pointer?.('cancel', point);
    if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (paused || !e.isPrimary || e.button !== 0 || held) return;
    canvas.dataset.pointer=e.pointerType;
    canvas.focus({preventScroll:true});
    held = { id: e.pointerId, point: info(e) };
    canvas.setPointerCapture(held.id);
    active?.pointer?.('down', held.point);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!e.isPrimary || (held && e.pointerId !== held.id)) return;
    const point = info(e);
    if (held) held.point = point;
    active?.pointer?.('move', point);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== held?.id) return;
    held = null;
    active?.pointer?.('up', info(e));
  });
  for (const type of ['pointercancel','lostpointercapture']) {
    canvas.addEventListener(type, e => { if (e.pointerId === held?.id) cancelPress(); });
  }
  window.addEventListener('blur', () => {cancelPress();active?.pause?.();});
  canvas.addEventListener('pointerleave', (e) => {
    if (e.isPrimary && !held) active?.pointer?.('leave', info(e));
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    if (active?.wheel?.(e.deltaY, info(e)) && !embed) e.preventDefault();
  }, { passive: false });
  for (const event of ['keydown','keyup']) window.addEventListener(event, e => {
    if (paused || e.isComposing || e.altKey || e.ctrlKey || e.metaKey ||
        e.target !== canvas && e.target !== document.body) return;
    if (active?.key?.(e)) e.preventDefault();
  });

  resize();
  const requested = SETS.find((s) => s.id === query.get('set')) ?? SETS[0];
  const startIndex = SETS.findIndex((s) => s.id === (requested.follows ?? requested.id));
  // 定帧可一次跳过多间屋，等物镜取景先于同步 advance 到齐。
  const pictures=(frozen||requested.id==='r2-study')?SETS.find(s=>s.id==='r2-study')?.module?.preload?.():null;
  await enter(startIndex);
  if(pictures){
    let timer;
    await Promise.race([pictures,new Promise(resolve=>{timer=setTimeout(resolve,8000);})]);
    clearTimeout(timer);
  }
  if (requested.follows) {
    // 直接看片也从同一阵风取得位置与笔迹，避免另造一份初值。
    story.seeking=true;
    for (let k = 0; k < 180 * 30 && active.meta.id !== requested.id; k++) tick(1 / 30, false);
    story.seeking=false;
    // 跳过的路程没有空闲帧。恢复当前场和下一场在 seek 期间搁下的准备工作。
    active.resume?.();prepared?.resume?.();
    if (active.meta.id !== requested.id) throw Error('前一段尚未交接');
  }
  if (frozen) stage.advance(at);
  else {
    tick(0);
  }
  stage.ready = true;
  run();
}

start().catch((error) => fail('画面启动失败。请通过仓库的静态服务或 GitHub Pages 打开这个页面。', error));
