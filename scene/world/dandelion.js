import * as THREE from 'three';
import { windAt, WIND_DIR } from './wind.js?v=20261219-2';

const UP = new THREE.Vector3(0, 1, 0);
const WIND_SAMPLE = { x: 0, z: 0, s: 0 };
const WATER_DARK = new THREE.Color(0x193f54);
const WATER_LIGHT = new THREE.Color(0x58a69a);

function setOpacity(root, value) {
  root.traverse((node) => {
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if ('opacity' in material) material.opacity = value;
    }
  });
}

function makeSeed(index, dir) {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x80502f).offsetHSL(0, 0, (index % 5) * 0.012),
    roughness: 0.92,
    transparent: true,
    opacity: 0.96,
  });
  const pappusMaterial = new THREE.LineBasicMaterial({
    color: 0xf7ecd4,
    transparent: true,
    opacity: 0.56,
  });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 6), bodyMaterial);
  body.position.y = -0.13;
  group.add(body);

  const points = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + index * 0.37;
    const r = 0.105 + (i % 3) * 0.01;
    points.push(new THREE.Vector3(0, 0.02, 0));
    points.push(new THREE.Vector3(Math.cos(a) * r, 0.095 + (i % 2) * 0.014, Math.sin(a) * r));
  }
  const pappus = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), pappusMaterial);
  group.add(pappus);

  group.quaternion.setFromUnitVectors(UP, dir);
  group.userData.materials = [bodyMaterial, pappusMaterial];
  group.userData.released = false;
  group.userData.life = 0;
  group.userData.velocity = new THREE.Vector3();
  return group;
}

function makeRing() {
  const material = new THREE.MeshBasicMaterial({
    color: 0xd6b56b,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.35, 0.49, 64), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.055;
  mesh.userData.age = 99;
  return mesh;
}

function makeReflection() {
  const material = new THREE.MeshBasicMaterial({
    color: 0x83a5a0,
    transparent: true,
    opacity: 0.04,
    depthWrite: false,
  });
  const group = new THREE.Group();
  group.scale.y = 0.028;
  group.position.y = 0.24;

  const base = new THREE.Mesh(new THREE.BoxGeometry(15, 1.6, 9), material);
  base.position.y = 0.8;
  group.add(base);
  const keep = new THREE.Mesh(new THREE.BoxGeometry(11, 9, 4.6), material);
  keep.position.y = 5.3;
  group.add(keep);
  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(7.5, 5.8, 4), material);
  keepRoof.position.y = 12.7;
  keepRoof.rotation.y = Math.PI / 4;
  group.add(keepRoof);
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI * 2 / 4 + Math.PI / 4;
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 9, 8), material);
    tower.position.set(Math.cos(a) * 6.5, 4.8, Math.sin(a) * 3.4);
    group.add(tower);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.4, 8), material);
    roof.position.set(Math.cos(a) * 6.5, 10.4, Math.sin(a) * 3.4);
    group.add(roof);
  }
  return group;
}

export function buildDandelion(scene, dandelionPos) {
  const root = new THREE.Group();
  root.position.copy(dandelionPos).add(new THREE.Vector3(0, -2.3, 0));

  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x567e3c, roughness: 0.86 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.11, 2.35, 10), stemMaterial);
  stem.position.y = 1.16;
  root.add(stem);

  const head = new THREE.Group();
  head.position.y = 2.3;
  root.add(head);

  const core = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 10),
    new THREE.MeshStandardMaterial({ color: 0x65442c, roughness: 0.9 }),
  );
  head.add(core);

  const seeds = [];
  const total = 58;
  for (let i = 0; i < total; i++) {
    const y = 1 - 2 * (i + 0.5) / total;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.3999632297;
    const dir = new THREE.Vector3(r * Math.cos(a), y * 0.72, r * Math.sin(a)).normalize();
    const seed = makeSeed(i, dir);
    seed.position.copy(dir).multiplyScalar(0.72 + (i % 5) * 0.035);
    seed.scale.setScalar(0.62 + (i % 4) * 0.045);
    head.add(seed);
    seeds.push(seed);
  }

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.86, 32, 16),
    new THREE.MeshBasicMaterial({
      color: 0xd8be83,
      transparent: true,
      opacity: 0.045,
      depthWrite: false,
    }),
  );
  head.add(halo);
  scene.add(root);

  const api = {
    root,
    head,
    headWorld: dandelionPos.clone(),
    seeds,
    released: [],
    energy: 0,
    strokeCooldown: 0,
    hitTest(camera, element, clientX, clientY) {
      if (!seeds.some((seed) => !seed.userData.released)) return false;
      root.updateMatrixWorld(true);
      const p = root.localToWorld(new THREE.Vector3(0, 2.3, 0));
      p.project(camera);
      if (p.z < -1 || p.z > 1) return false;
      const x = (p.x * 0.5 + 0.5) * element.clientWidth;
      const y = (-p.y * 0.5 + 0.5) * element.clientHeight;
      return Math.hypot(clientX - x, clientY - y) < Math.max(84, element.clientHeight * 0.12);
    },
    release(count, worldPoint) {
      const candidates = seeds.filter((seed) => !seed.userData.released);
      if (!candidates.length) return;
      candidates.sort((a, b) => {
        if (!worldPoint) return a.userData.index - b.userData.index;
        const aw = a.getWorldPosition(new THREE.Vector3()).distanceTo(worldPoint);
        const bw = b.getWorldPosition(new THREE.Vector3()).distanceTo(worldPoint);
        return aw - bw;
      });
      for (let i = 0; i < Math.min(count, candidates.length); i++) {
        const seed = candidates[i];
        scene.attach(seed);
        seed.userData.released = true;
        seed.userData.life = 0;
        seed.visible = true;
        const radial = seed.position.clone().sub(dandelionPos).normalize();
        seed.userData.velocity.copy(radial).multiplyScalar(0.7 + i * 0.11);
        seed.userData.velocity.y += 0.62 + i * 0.08;
        seed.userData.velocity.x += WIND_DIR.x * 0.4;
        seed.userData.velocity.z += WIND_DIR.z * 0.4;
        api.released.push(seed);
      }
    },
    touch(kind, worldPoint) {
      api.energy = Math.min(1, api.energy + (kind === 'press' ? 0.35 : 0.08));
      root.userData.impact = Math.min(1, (root.userData.impact || 0) + (kind === 'press' ? 0.7 : 0.12));
      if (kind === 'press') api.release(3, worldPoint);
      if (kind === 'stroke' && api.strokeCooldown <= 0) {
        api.release(1, worldPoint);
        api.strokeCooldown = 0.16;
      }
    },
    update(time, dt) {
      const wind = windAt(dandelionPos.x, dandelionPos.z, time, WIND_SAMPLE);
      const impact = root.userData.impact || 0;
      root.userData.impact = Math.max(0, impact - dt * 1.8);
      api.strokeCooldown = Math.max(0, api.strokeCooldown - dt);
      const sway = Math.sin(time * 1.25 + 0.4) * 0.028 + wind.x * 0.018;
      root.rotation.z = sway + impact * 0.08;
      root.rotation.x = Math.sin(time * 0.8) * 0.012 + wind.z * 0.015;
      head.rotation.y = Math.sin(time * 0.7) * 0.04;
      halo.material.opacity = 0.018 + api.energy * 0.035;

      for (const seed of api.released) {
        if (!seed.visible) continue;
        const velocity = seed.userData.velocity;
        const windNow = windAt(seed.position.x, seed.position.z, time, WIND_SAMPLE);
        velocity.x += windNow.x * dt * 0.28;
        velocity.z += windNow.z * dt * 0.28;
        velocity.y -= dt * 0.025;
        velocity.multiplyScalar(Math.pow(0.992, dt * 60));
        seed.position.addScaledVector(velocity, dt);
        seed.rotation.z += dt * (0.6 + seed.userData.index * 0.01);
        seed.rotation.y += dt * 0.4;
        seed.userData.life += dt;
        const fade = 1 - THREE.MathUtils.smoothstep(seed.userData.life, 7.0, 11.0);
        for (const material of seed.userData.materials) material.opacity = fade;
        if (fade <= 0.01) seed.visible = false;
      }
    },
  };
  seeds.forEach((seed, index) => { seed.userData.index = index; });
  return api;
}

export function buildLake(scene, lakePos) {
  const group = new THREE.Group();
  group.position.copy(lakePos);
  const waterMaterial = new THREE.MeshPhysicalMaterial({
    color: 0x225768,
    roughness: 0.12,
    metalness: 0.14,
    transparent: true,
    opacity: 0.94,
    emissive: 0x0a3440,
    emissiveIntensity: 0.34,
  });
  const water = new THREE.Mesh(new THREE.CircleGeometry(28, 96), waterMaterial);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.02;
  water.receiveShadow = false;
  group.add(water);

  const sheen = new THREE.Mesh(
    new THREE.CircleGeometry(27.6, 96),
    new THREE.MeshBasicMaterial({
      color: 0x65b6aa,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  sheen.rotation.x = -Math.PI / 2;
  sheen.position.y = 0.085;
  sheen.renderOrder = 1;
  group.add(sheen);

  const reflection = makeReflection();
  reflection.renderOrder = 2;
  group.add(reflection);
  const rings = [];
  for (let i = 0; i < 7; i++) {
    const ring = makeRing();
    ring.scale.setScalar(1 + i * 0.55);
    group.add(ring);
    rings.push(ring);
  }

  const stroke = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0xf0c67d, transparent: true, opacity: 0.8 }),
  );
  stroke.visible = false;
  group.add(stroke);
  scene.add(group);

  const state = {
    group,
    surface: water,
    sheen,
    reflection,
    rings,
    stroke,
    points: [],
    gestureLength: 0,
    gestureClosed: false,
    active: false,
    awaken: 0,
    _lastRingDistance: 0,
    beginStroke(worldPoint) {
      state.points = [];
      state._lastRingDistance = 0;
      state.gestureLength = 0;
      state.gestureClosed = false;
      state.active = true;
      stroke.material.opacity = 0.8;
      stroke.visible = false;
      stroke.geometry.dispose();
      stroke.geometry = new THREE.BufferGeometry();
      state.addPoint(worldPoint);
    },
    addPoint(worldPoint) {
      const local = group.worldToLocal(worldPoint.clone());
      local.y = 0.08;
      const last = state.points[state.points.length - 1];
      if (last && last.distanceTo(local) < 0.08) return;
      if (last) {
        state.gestureLength += last.distanceTo(local);
        if (state.gestureLength - state._lastRingDistance > 0.9) {
          const ring = rings[Math.floor((state.gestureLength / 0.9) % rings.length)];
          ring.position.set(local.x, 0.055, local.z);
          ring.userData.age = 0;
          ring.scale.setScalar(0.8);
          ring.material.opacity = 0.5;
          state._lastRingDistance = state.gestureLength;
        }
      }
      state.points.push(local);
      if (state.points.length > 1) {
        stroke.geometry.dispose();
        stroke.geometry = new THREE.BufferGeometry().setFromPoints(state.points);
        stroke.visible = true;
      }
    },
    finishStroke() {
      state.active = false;
      if (state.points.length > 2) {
        const first = state.points[0];
        const last = state.points[state.points.length - 1];
        state.gestureClosed = first.distanceTo(last) < 1.8;
      }
      const lengthScore = THREE.MathUtils.clamp(state.gestureLength / 18, 0, 1);
      const closeScore = state.gestureClosed ? 0.38 : 0;
      state.awaken = Math.max(state.awaken, THREE.MathUtils.clamp(lengthScore + closeScore, 0, 1));
    },
    update(time, dt, externalAwaken) {
      const auto = THREE.MathUtils.clamp(externalAwaken, 0, 1);
      state.awaken = Math.max(state.awaken, auto * 0.2);
      const calm = 0.5 + 0.5 * Math.sin(time * 0.45);
      waterMaterial.color.lerpColors(WATER_DARK, WATER_LIGHT, state.awaken * 0.72);
      waterMaterial.emissiveIntensity = 0.38 + state.awaken * 0.5;
      sheen.material.opacity = 0.16 + state.awaken * 0.28;
      sheen.scale.setScalar(0.995 + Math.sin(time * 0.42) * 0.008);
      reflection.scale.y = 0.028 + state.awaken * 0.038;
      reflection.scale.x = 0.98 + Math.sin(time * 0.38) * 0.018 + state.awaken * 0.025;
      reflection.position.x = Math.sin(time * 0.31) * 0.16 * state.awaken;
      reflection.position.z = Math.cos(time * 0.27) * 0.12 * state.awaken;
      reflection.children.forEach((child) => {
        if (child.material) child.material.opacity = 0.10 + state.awaken * 0.56;
      });
      for (const ring of rings) {
        ring.userData.age += dt;
        const age = ring.userData.age;
        if (age < 1.8) {
          ring.scale.multiplyScalar(1 + dt * (0.6 + calm * 0.3));
          ring.material.opacity = Math.max(0, 0.45 * (1 - age / 1.8));
        } else {
          ring.material.opacity = Math.max(0, ring.material.opacity - dt * 0.08);
        }
      }
      if (!state.active && state.points.length > 1) {
        stroke.material.opacity = Math.max(0.12, stroke.material.opacity - dt * 0.02);
      }
    },
  };
  return state;
}
