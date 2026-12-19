import * as THREE from "three";

const params = new URLSearchParams(location.search);
const line = params.get("line") === "death" ? "death" : "rise";
const fixedAt = Number(params.get("at"));
const frozen = Number.isFinite(fixedAt);
const embedded = params.get("embed") === "1";
document.body.classList.toggle("embed", embedded);

const title = document.querySelector("#title");
const hint = document.querySelector("#hint");
const caption = document.querySelector("#caption");
const flash = document.querySelector("#flash");
const riseLink = document.querySelector("#riseLink");
const deathLink = document.querySelector("#deathLink");
riseLink.toggleAttribute("aria-current", line === "rise");
deathLink.toggleAttribute("aria-current", line === "death");
title.textContent = line === "rise" ? "一座城堡从水里醒来" : "白光之后，太阳揭示自己";
hint.textContent = line === "rise" ? "让种子把镜头带到湖面。画一笔，等它自己长出来。" : "向前走，直到黑暗失去重量。白光退去以后，起点还在山坡上。";

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.querySelector("#stage").appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0c1718);
const fog = new THREE.Fog(0x152c2b, 18, 58);
scene.fog = fog;
const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, .05, 180);
const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

const riseRoot = new THREE.Group();
const deathRoot = new THREE.Group();
scene.add(riseRoot, deathRoot);
deathRoot.visible = line === "death";
riseRoot.visible = line === "rise";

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

const rise = buildRise();
const death = buildDeath();

let elapsed = frozen ? fixedAt : 0;
let pointerDown = false;
let drawnPoints = [];
let manualRise = 0;

renderer.domElement.addEventListener("pointerdown", (event) => {
  pointerDown = true;
  drawnPoints = [];
  if (line === "rise") addStrokePoint(event);
});
renderer.domElement.addEventListener("pointermove", (event) => {
  if (!pointerDown || line !== "rise") return;
  addStrokePoint(event);
  if (drawnPoints.length > 18) manualRise = Math.min(1, manualRise + .035);
});
window.addEventListener("pointerup", () => { pointerDown = false; });

function addStrokePoint(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hit = new THREE.Vector3();
  if (raycaster.ray.intersectPlane(groundPlane, hit)) {
    if (!drawnPoints.length || drawnPoints[drawnPoints.length - 1].distanceTo(hit) > .04) drawnPoints.push(hit.clone());
    if (drawnPoints.length > 1) updateStroke(drawnPoints);
  }
}

function updateStroke(points) {
  // 触摸点来自世界坐标，stroke 位于 lake 子组内，先转换到 lake 的局部坐标。
  const localPoints = points.map((p) => rise.lake.worldToLocal(p.clone()));
  const geometry = new THREE.BufferGeometry().setFromPoints(
    localPoints.map((p) => new THREE.Vector3(p.x, .075, p.z)),
  );
  rise.stroke.geometry.dispose();
  rise.stroke.geometry = geometry;
  rise.stroke.visible = true;
}

function buildRise() {
  const root = new THREE.Group();
  riseRoot.add(root);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(70, 70), new THREE.MeshStandardMaterial({ color: 0x253d2b, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  root.add(ground);
  addGrass(root, 360, 22);

  const dandelion = makeDandelion();
  dandelion.position.set(-4.2, 0, -1.2);
  root.add(dandelion);

  const lake = new THREE.Group();
  lake.position.set(0, 0, 4.3);
  const water = new THREE.Mesh(new THREE.CircleGeometry(7.4, 96), new THREE.MeshStandardMaterial({ color: 0x1d6972, roughness: .28, metalness: .2, transparent: true, opacity: .9, emissive: 0x0c2b32, emissiveIntensity: .34 }));
  water.rotation.x = -Math.PI / 2;
  water.position.y = .025;
  lake.add(water);
  for (let i = 0; i < 7; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(.7 + i * .76, .72 + i * .76, 96), new THREE.MeshBasicMaterial({ color: 0x7cb4ad, transparent: true, opacity: .1, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = .035;
    lake.add(ring);
  }
  root.add(lake);

  const castle = makeCastle(0xa28e6b, false);
  castle.position.set(0, -2.25, 4.3);
  castle.scale.setScalar(.92);
  lake.add(castle);

  const reflection = makeCastle(0x244b56, true);
  reflection.position.set(0, .065, 4.3);
  reflection.scale.set(1.0, .08, 1.0);
  lake.add(reflection);

  const stroke = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xffd59a, transparent: true, opacity: .92 }));
  stroke.visible = false;
  lake.add(stroke);

  const seed = makeSeed(.18, true);
  root.add(seed);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.7, 2.9, -1.1),
    new THREE.Vector3(-2.1, 4.4, .1),
    new THREE.Vector3(-.4, 6.3, 2.4),
    new THREE.Vector3(0, 5.8, 4.15),
  ]);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color: 0xffdc9c, transparent: true, opacity: .58, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(2.4, 2.4, 1);
  seed.add(glow);
  const dust = makeDust(80, 5.8);
  root.add(dust);
  return { root, dandelion, lake, castle, reflection, stroke, seed, path, dust, rings: lake.children.slice(1, 8) };
}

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

function makeDandelion() {
  const group = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(.045, .065, 2.65, 8), shared.stem);
  stem.position.y = 1.25;
  group.add(stem);
  const head = new THREE.Group();
  head.position.y = 2.65;
  const core = new THREE.Mesh(new THREE.SphereGeometry(.27, 16, 12), new THREE.MeshStandardMaterial({ color: 0x6b5732, roughness: .8 }));
  head.add(core);
  for (let i = 0; i < 72; i++) {
    const a = i * Math.PI * 2 * .61803398875;
    const y = ((i % 9) / 8 - .5) * .65;
    const r = Math.sqrt(Math.max(0, .38 * .38 - y * y));
    const g = makeSeed(.16, false);
    g.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    g.lookAt(g.position.clone().add(new THREE.Vector3(Math.cos(a), .35 + y, Math.sin(a))));
    head.add(g);
  }
  group.add(head);
  return group;
}

function makeSeed(size = .18, bright = false) {
  const group = new THREE.Group();
  const fruit = new THREE.Mesh(new THREE.ConeGeometry(size * .18, size * .75, 7), bright ? shared.seed : shared.seed);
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

function makeCastle(color, reflection) {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color, roughness: reflection ? 1 : .68, metalness: reflection ? 0 : .28, transparent: true, opacity: reflection ? .42 : 1, depthWrite: !reflection, emissive: reflection ? color : 0x000000, emissiveIntensity: reflection ? .35 : 0 });
  const roofMat = new THREE.MeshStandardMaterial({ color: reflection ? 0x39787d : 0xa484b3, roughness: reflection ? .82 : .36, metalness: .55, transparent: true, opacity: reflection ? .32 : 1, depthWrite: !reflection, emissive: reflection ? 0x1b4a54 : 0x33223b, emissiveIntensity: reflection ? .4 : .08 });
  const stone = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.5, 1.1, 5), baseMat);
  stone.position.y = .55;
  group.add(stone);
  for (let i = 0; i < 5; i++) {
    const a = i * Math.PI * 2 / 5 + Math.PI / 2;
    const tower = new THREE.Group();
    tower.position.set(Math.cos(a) * 2.4, .8, Math.sin(a) * 2.4);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.62, .78, 3.4, 8), baseMat);
    body.position.y = 1.7;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(.93, 1.45, 8), roofMat);
    roof.position.y = 4.1;
    tower.add(body, roof);
    group.add(tower);
  }
  const center = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.3, 2.7), baseMat);
  center.position.y = 1.8;
  group.add(center);
  if (reflection) group.rotation.x = Math.PI;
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
  const geo = new THREE.ConeGeometry(.035, .35 + Math.random() * .25, 4);
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * radius;
    dummy.position.set(Math.cos(a) * r, .12, Math.sin(a) * r + zOffset);
    dummy.rotation.y = Math.random() * Math.PI;
    dummy.rotation.z = (Math.random() - .5) * .45;
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  root.add(mesh);
}

function makeDust(count, radius) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * radius;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = .2 + Math.random() * 2.8;
    pos[i * 3 + 2] = 2 + Math.sin(a) * r;
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdcbf86, size: .035, transparent: true, opacity: .34, blending: THREE.AdditiveBlending }));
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
function easeOut(v) { v = clamp01(v); return 1 - Math.pow(1 - v, 3); }
function setOpacity(object, opacity) {
  object.traverse((node) => {
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) { if ("opacity" in material) { material.opacity = opacity; material.transparent = opacity < .999; } }
  });
}
function lookAtSmooth(target) {
  camera.lookAt(target);
}

function updateRise(t) {
  const s = ((t % 24) + 24) % 24;
  riseRoot.visible = true;
  deathRoot.visible = false;
  const flight = smooth((s - 2.2) / 4.4);
  const seedT = rise.path.getPoint(Math.max(0, Math.min(1, flight)));
  rise.seed.position.copy(seedT);
  rise.seed.visible = s > 1.8 && s < 16;
  rise.dandelion.visible = s < 8.8;
  rise.dust.rotation.y = s * .04;
  const drawPhase = smooth((s - 6.6) / 3.2);
  const risePhase = Math.max(manualRise, smooth((s - 9.2) / 3.8));
  rise.stroke.visible = s > 6.2 || drawnPoints.length > 1;
  rise.stroke.material.opacity = .3 + drawPhase * .62;
  rise.castle.position.y = lerp(-2.25, .18, easeOut(risePhase));
  rise.castle.scale.setScalar(.92 + .08 * risePhase);
  setOpacity(rise.castle, .18 + .82 * risePhase);
  setOpacity(rise.reflection, .3 - .18 * risePhase);
  for (let i = 0; i < rise.rings.length; i++) {
    const ring = rise.rings[i];
    const wave = Math.sin(s * .7 - i * .8) * .08;
    ring.scale.setScalar(1 + wave + risePhase * .16);
    ring.material.opacity = .06 + drawPhase * .12;
  }
  if (s < 3.0) {
    camera.position.set(-5.4, 2.85, 5.0);
    lookAtSmooth(new THREE.Vector3(-3.7, 2.0, -1.0));
    caption.textContent = "一根绒毛先动了一下。";
  } else if (s < 7.2) {
    camera.position.copy(seedT).add(new THREE.Vector3(2.2, 1.8, 4.0));
    lookAtSmooth(seedT.clone().add(new THREE.Vector3(0, .2, 0)));
    caption.textContent = "种子把镜头带离地面。";
  } else if (s < 11.2) {
    camera.position.set(2.4, 8.2, 13.4);
    lookAtSmooth(new THREE.Vector3(0, .2, 4.0));
    caption.textContent = "水面先记住了一座还不存在的城堡。";
  } else {
    camera.position.set(11.8, 7.4, 15.6);
    lookAtSmooth(new THREE.Vector3(0, 1.2, 4.2));
    caption.textContent = risePhase > .9 ? "图案越过阈值，自己长成了城堡。" : "等它自己接住这一笔。";
  }
  scene.background.setHSL(.56, .22, lerp(.055, .11, drawPhase));
  fog.color.set(0x152c2b);
  fog.near = 18;
  fog.far = 58;
  hemi.color.set(0xb8d6d1);
  key.color.set(0xffd39b);
  key.intensity = 2.0;
  flash.style.opacity = "0";
}

function updateDeath(t) {
  const s = ((t % 23) + 23) % 23;
  riseRoot.visible = false;
  deathRoot.visible = true;
  const corridorFade = smooth((s - 5.0) / 4.2);
  for (let i = 0; i < death.memories.length; i++) {
    const p = death.memories[i];
    p.material.opacity = .72 * (1 - corridorFade) * (.8 + .2 * Math.sin(s + i));
  }
  death.door.visible = s < 11.3;
  death.corridor.visible = s < 10.2;
  death.future.visible = s > 8.4;
  const out = smooth((s - 8.1) / 2.4);
  const whiteout = Math.sin(Math.PI * clamp01((s - 7.8) / 3.0));
  flash.style.opacity = String(Math.max(0, whiteout * .96));
  if (s < 8.7) {
    camera.position.set(0, 2.15, -8 + s * 4.0);
    lookAtSmooth(new THREE.Vector3(0, 2.15, 18));
    caption.textContent = s < 5 ? "身后的片段还亮着。" : "往前走，颜色先于声音退去。";
  } else {
    const view = smooth((s - 8.7) / 4.2);
    camera.position.set(lerp(0, 7.4, view), lerp(2.2, 5.3, view), lerp(26, 15.5, view));
    lookAtSmooth(new THREE.Vector3(0, lerp(2.3, 1.2, view), 5));
    caption.textContent = s < 11.8 ? "白光没有解释自己。" : s < 16.5 ? "镜头拉远，才看见那是太阳。" : "种子落到山坡，起点还在。";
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

function animate() {
  requestAnimationFrame(animate);
  if (!frozen) elapsed += Math.min(clock.getDelta(), .05);
  if (line === "rise") updateRise(elapsed);
  else updateDeath(elapsed);
  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

animate();
