import * as THREE from 'three';
import { buildWorld } from './world/index.js?v=20261219-6';
import { buildPath } from './path.js?v=20261219-6';
import { buildGrass } from './world/grass.js?v=20261219-6';
import { createPipeline } from './render/pipeline.js?v=20261219-6';
import { PRESETS, lerpRig, applyRig } from './render/rig.js?v=20261219-6';
import { TIERS, pickTier } from './render/quality.js?v=20261219-6';

const q = new URLSearchParams(location.search);
const still = q.has('still');
const paused = still || q.has('paused');
const embed = q.has('embed');

const canvas = document.getElementById('c');
const hud = document.getElementById('hud');
canvas.style.touchAction = 'none';
if (embed || still) hud.style.display = 'none';

// 场景渲染进自己的 HDR 目标，默认帧缓冲不需要抗锯齿
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const tierName = pickTier(renderer, q.get('q'));
const tier = TIERS[tierName];
renderer.setPixelRatio(Math.min(window.devicePixelRatio, tier.pixelRatio));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.info.autoReset = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);

const world = buildWorld(scene);
const path = buildPath(world);
const grass = buildGrass(scene, world.atm, tier);
// 调试用：?grass=0 关掉草，方便和没有草的版本对比
if (q.get('grass') === '0') grass.rings.forEach((r) => { r.visible = false; });
const pipeline = createPipeline(renderer, tier);
world.sun.shadow.mapSize.set(tier.shadow, tier.shadow);

const ctx = { ...world, renderer, pipeline, grass };
let rigName = q.get('rig') || 'garden';
let rig = PRESETS[rigName] || PRESETS.garden;
if (PRESETS[q.get('rig2')]) {
  rig = lerpRig(rig, PRESETS[q.get('rig2')], parseFloat(q.get('k') ?? '0.5'));
  rigName = `${rigName}→${q.get('rig2')}@${q.get('k') ?? '0.5'}`;
}
applyRig(rig, ctx);

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let activeGesture = null;

function updatePointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
}

function lakePoint(event) {
  updatePointer(event);
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.intersectObject(world.lake.surface, false)[0];
  return hit ? hit.point : null;
}

function endGesture(event) {
  if (!activeGesture) return;
  if (activeGesture.kind === 'lake') world.lake.finishStroke();
  if (event && event.pointerId !== undefined && canvas.hasPointerCapture(event.pointerId)) {
    canvas.releasePointerCapture(event.pointerId);
  }
  activeGesture = null;
}

canvas.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  if (activeGesture) endGesture(event);
  if (world.dandelion.hitTest(camera, canvas, event.clientX, event.clientY)) {
    activeGesture = { kind: 'dandelion', pointerId: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
    world.dandelion.touch('press');
    return;
  }
  const point = lakePoint(event);
  if (!point) return;
  activeGesture = { kind: 'lake', pointerId: event.pointerId };
  canvas.setPointerCapture(event.pointerId);
  world.lake.beginStroke(point);
});

canvas.addEventListener('pointermove', (event) => {
  if (!activeGesture || event.pointerId !== activeGesture.pointerId) return;
  event.preventDefault();
  if (activeGesture.kind === 'dandelion') {
    const moved = Math.hypot(event.clientX - activeGesture.x, event.clientY - activeGesture.y);
    activeGesture.x = event.clientX;
    activeGesture.y = event.clientY;
    if (moved > 2) world.dandelion.touch('stroke');
    return;
  }
  const point = lakePoint(event);
  if (point) world.lake.addPoint(point);
});

canvas.addEventListener('pointerup', endGesture);
canvas.addEventListener('pointercancel', endGesture);
canvas.addEventListener('contextmenu', (event) => event.preventDefault());

function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  pipeline.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const DURATION = 26;
let t = q.has('t') ? parseFloat(q.get('t')) : 0;
// 风场时间：与镜头进度分开，停住镜头时草照样在动
let windTime = q.has('wt') ? parseFloat(q.get('wt')) : 0;

// 阴影相机跟着镜头关注的地方走：微距时收紧，全景时放宽到能罩住后山的大影子
const fwd = new THREE.Vector3();
function updateShadow() {
  camera.getWorldDirection(fwd);
  const d = Math.min(
    camera.position.distanceTo(world.dandelionPos),
    camera.position.distanceTo(world.castle.centerWorld),
  );
  const ext = THREE.MathUtils.clamp(Math.max(d * 0.9, camera.position.y * 3.5), 40, 260);
  const sc = world.sun.shadow.camera;
  sc.left = -ext;
  sc.right = ext;
  sc.top = ext;
  sc.bottom = -ext;
  sc.near = 1;
  sc.far = 900;
  sc.updateProjectionMatrix();
  world.sun.target.position.copy(camera.position).addScaledVector(fwd, d);
  world.sun.position.copy(world.sun.target.position).addScaledVector(world.sunDir, 400);
  world.sun.target.updateMatrixWorld();
}

const clock = new THREE.Clock();
const api = (window.__world = {
  ready: false,
  frames: 0,
  tier: tierName,
  grass,
  setT(v) { t = v; },
  get t() { return t; },
  setTime(v) { windTime = v; },
  get time() { return windTime; },
  stage: (v) => path.stageAt(v),
  setRig(name) {
    rig = PRESETS[name];
    rigName = name;
    applyRig(rig, ctx);
  },
  blendRig(a, b, k) {
    rig = lerpRig(PRESETS[a], PRESETS[b], k);
    rigName = `${a}→${b}@${k}`;
    applyRig(rig, ctx);
  },
  info: () => ({
    tier: tierName,
    hdr: pipeline.hdr,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    awaken: world.story.awaken,
    releasedSeeds: world.dandelion.released.length,
  }),
});

function frame() {
  const dt = clock.getDelta();
  if (!paused) {
    t = Math.min(1, t + dt / DURATION);
    windTime += dt;
  }
  path.apply(camera, t);
  world.update(windTime, dt, t);
  updateShadow();
  grass.update(camera, windTime);
  world.sky.material.uniforms.uTime.value += dt;
  renderer.info.reset();
  pipeline.render(scene, camera, dt);
  api.frames++;
  if (!embed && !still) {
    hud.textContent = `t=${t.toFixed(3)}  ${path.stageAt(t)}  ·  ${tierName}  ·  ${rigName}`;
  }
  requestAnimationFrame(frame);
}

frame();
api.ready = true;
