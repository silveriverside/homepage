import * as THREE from 'three';
import { buildWorld } from './world/index.js';
import { buildPath } from './path.js';

const q = new URLSearchParams(location.search);
const still = q.has('still');
const paused = still || q.has('paused');
const embed = q.has('embed');

const canvas = document.getElementById('c');
const hud = document.getElementById('hud');
if (embed || still) hud.style.display = 'none';

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 5000);

const world = buildWorld(scene);
const path = buildPath(world);

function resize() {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const DURATION = 26;
let t = q.has('t') ? parseFloat(q.get('t')) : 0;

function frame() {
  if (!paused) t = Math.min(1, t + clock.getDelta() / DURATION);
  path.apply(camera, t);
  renderer.render(scene, camera);
  api.frames++;
  if (!embed && !still) hud.textContent = `t=${t.toFixed(3)}  ${path.stageAt(t)}`;
  requestAnimationFrame(frame);
}

const clock = new THREE.Clock();
const api = (window.__world = {
  ready: false,
  frames: 0,
  setT(v) { t = v; },
  get t() { return t; },
  stage: (v) => path.stageAt(v),
});

frame();
api.ready = true;
