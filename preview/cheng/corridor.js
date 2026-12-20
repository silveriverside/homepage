import * as THREE from "three";

import { random } from './geometry.js';

export function corridor(scene,camera,renderer) {
const rng = random(193);
const flash=document.querySelector('#flash');
renderer.toneMapping=THREE.ACESFilmicToneMapping;
const fog = new THREE.Fog(0x152c2b, 18, 58);
scene.fog = fog;
const deathRoot = new THREE.Group();
scene.add(deathRoot);
const hemi = new THREE.HemisphereLight(0xd7eadf, 0x17211c, 1.85);
const key = new THREE.DirectionalLight(0xffd8a3, 3.0);
key.position.set(-7, 12, 5);
key.castShadow = true;
scene.add(hemi, key);

const glowTexture = makeGlowTexture();
const shared = {
  pale: new THREE.MeshStandardMaterial({ color: 0xe7dfcf, roughness: .68 }),
  stem: new THREE.MeshStandardMaterial({ color: 0x637c45, roughness: .9 }),
  seed: new THREE.MeshStandardMaterial({ color: 0x9a6a38, roughness: .85 }),
  pappus: new THREE.LineBasicMaterial({ color: 0xfff3d8, transparent: true, opacity: .66 }),
};

const death=buildDeath();
function buildDeath() {
  const root = new THREE.Group();
  deathRoot.add(root);
  const corridor = new THREE.Group();
  root.add(corridor);
  const dark = new THREE.MeshStandardMaterial({ color: 0x10131a, roughness: .88, metalness: .05 });
  const floor = new THREE.Mesh(new THREE.BoxGeometry(8, .25, 42), new THREE.MeshStandardMaterial({ color: 0x20222c, roughness: .72 }));
  floor.position.set(0, -.15, 10);
  corridor.add(floor);
  for (const x of [-4.2, 4.2]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(.3, 6, 42), dark);
    wall.position.set(x, 2.8, 10);
    corridor.add(wall);
  }
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(8.7, .25, 42), dark);
  ceiling.position.set(0, 6, 10);
  corridor.add(ceiling);
  const memories = [];
  for (let i = 0; i < 8; i++) {
    const color = new THREE.Color().setHSL(.08 + i * .105, .72, .58);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.0), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .72, side: THREE.DoubleSide }));
    const side = i % 2 ? 1 : -1;
    panel.position.set(side * 4.02, 2.35, -4 + i * 3.8);
    panel.rotation.y = side * Math.PI / 2;
    corridor.add(panel);
    memories.push(panel);
  }
  const door = makeDoor();
  door.position.z = 27;
  corridor.add(door);

  const future = new THREE.Group();
  future.visible = false;
  root.add(future);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 16), new THREE.MeshBasicMaterial({ color: 0x8aa2ab, side: THREE.BackSide }));
  future.add(sky);
  const meadow = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: 0x5b794d, roughness: 1 }));
  meadow.rotation.x = -Math.PI / 2;
  meadow.position.set(0, -.18, 5);
  future.add(meadow);
  const hill = new THREE.Mesh(new THREE.SphereGeometry(12, 64, 20), new THREE.MeshStandardMaterial({ color: 0x49664d, roughness: 1 }));
  hill.scale.set(1.35, .24, 1.05);
  hill.position.set(0, -2.15, 8);
  future.add(hill);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(2.3, 32, 16), new THREE.MeshBasicMaterial({ color: 0xfff0bf }));
  sun.position.set(-5, 7.5, 4);
  future.add(sun);
  const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffe0a4, transparent: true, opacity: .75, blending: THREE.AdditiveBlending, depthWrite: false }));
  sunGlow.scale.set(11, 11, 1);
  sun.add(sunGlow);
  addGrass(future, 250, 18, 0x5f7d50, 5);
  const seed = makeSeed(.2, true);
  future.add(seed);
  const seedPath = new THREE.CatmullRomCurve3([
    new THREE.Vector3(4, 8, 4),
    new THREE.Vector3(1.8, 6.2, 5),
    new THREE.Vector3(-1.2, 3.7, 4.2),
    new THREE.Vector3(1.0, 1.0, 4.1),
  ]);
  const sprout = makeSprout();
  sprout.position.set(1, -.2, 4.1);
  future.add(sprout);
  return { root, corridor, memories, door, future, seed, seedPath, sprout };
}

function makeSeed(size = .18, bright = false) {
  const group = new THREE.Group();
  const fruit = new THREE.Mesh(new THREE.ConeGeometry(size * .18, size * .75, 7), shared.seed);
  fruit.position.y = -size * .4;
  group.add(fruit);
  for (let i = 0; i < 10; i++) {
    const a = i * Math.PI * 2 / 10;
    const p = new THREE.Vector3(Math.cos(a) * size * .72, size * .82 + Math.sin(i * 2.7) * size * .12, Math.sin(a) * size * .72);
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), p]);
    group.add(new THREE.Line(geo, shared.pappus));
  }
  return group;
}

function makeDoor() {
  const group = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x312834, roughness: .65 });
  const black = new THREE.MeshBasicMaterial({ color: 0x020207 });
  const left = new THREE.Mesh(new THREE.BoxGeometry(.65, 5.1, .65), frame);
  const right = left.clone();
  left.position.set(-2.2, 2.5, 0); right.position.set(2.2, 2.5, 0);
  const top = new THREE.Mesh(new THREE.BoxGeometry(5.0, .65, .65), frame);
  top.position.set(0, 5, 0);
  const opening = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 4.35), black);
  opening.position.y = 2.5;
  group.add(left, right, top, opening);
  for (const x of [-.62, .62]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffb64b }));
    eye.position.set(x, 3.15, -.34);
    group.add(eye);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xff5f25, transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(.8, .8, 1);
    eye.add(glow);
  }
  return group;
}

function makeSprout() {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.035, .055, 1.35, 7), shared.stem);
  stem.position.y = .62;
  group.add(stem);
  for (const side of [-1, 1]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(.26, 12, 8), new THREE.MeshStandardMaterial({ color: 0x7da563, roughness: .85 }));
    leaf.scale.set(1.7, .22, .7);
    leaf.position.set(side * .22, .55, 0);
    leaf.rotation.z = side * .3;
    group.add(leaf);
  }
  const crown = new THREE.Mesh(new THREE.SphereGeometry(.22, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe6d79d, emissive: 0x5c4420, emissiveIntensity: .12 }));
  crown.position.y = 1.32;
  crown.scale.set(1, .7, 1);
  group.add(crown);
  group.scale.setScalar(0);
  return group;
}

function addGrass(root, count, radius, color = 0x47683c, zOffset = 0) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide });
  const geo = new THREE.ConeGeometry(.035, .35 + rng() * .25, 4);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.sqrt(rng()) * radius;
    dummy.position.set(Math.cos(a) * r, .12, Math.sin(a) * r + zOffset);
    dummy.rotation.y = rng() * Math.PI;
    dummy.rotation.z = (rng() - .5) * .45;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  root.add(mesh);
}

function makeGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, "rgba(255,244,204,1)");
  gradient.addColorStop(.2, "rgba(255,214,130,.8)");
  gradient.addColorStop(1, "rgba(255,180,70,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

function clamp01(v) { return Math.max(0, Math.min(1, v)); }
function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
function lerp(a, b, t) { return a + (b - a) * t; }
function updateDeath(t) {
  const s = ((t % 23) + 23) % 23;
  const corridorFade = smooth((s - 5.0) / 4.2);
  for (let i = 0; i < death.memories.length; i++) {
    const p = death.memories[i];
    p.material.opacity = .72 * (1 - corridorFade) * (.8 + .2 * Math.sin(s + i));
  }
  death.door.visible = s < 11.3;
  death.corridor.visible = s < 9.3;
  death.future.visible = s >= 9.3;
  const out = smooth((s - 8.1) / 2.4);
  const whiteout = Math.sin(Math.PI * clamp01((s - 7.8) / 3.0));
  flash.style.opacity = String(Math.max(0, whiteout * 1.15));
  if (s < 9.3) {
    camera.position.set(0, 2.15, -8 + s * 3.72);
    camera.lookAt(new THREE.Vector3(0, 2.15, 31));
  } else {
    const view = smooth((s - 9.3) / 4.2);
    camera.position.set(lerp(0, 7.4, view), lerp(2.2, 5.3, view), lerp(26, 15.5, view));
    camera.lookAt(new THREE.Vector3(0, lerp(2.3, 1.2, view), 5));
  }
  const seedT = smooth((s - 12.2) / 6.0);
  death.seed.position.copy(death.seedPath.getPoint(seedT));
  death.seed.visible = s > 11.3 && s < 17.5;
  death.sprout.scale.setScalar(1.8 * smooth((s - 17.0) / 2.4));
  scene.background.setHSL(lerp(.65, .1, out), lerp(.2, .5, out), lerp(.035, .62, out));
  fog.color.set(0x14121c);
  fog.near = lerp(10, 34, out);
  fog.far = lerp(28, 90, out);
  hemi.color.set(new THREE.Color().setHSL(lerp(.68, .12, out), .35, .66));
  hemi.intensity = lerp(.45, 1.8, out);
  key.color.set(new THREE.Color().setHSL(lerp(.72, .1, out), .7, .68));
  key.intensity = lerp(.35, 2.8, out);
}

return updateDeath;
}
