import * as THREE from 'three';
import { windAt, WIND_DIR } from './wind.js?v=20261219-4';

const UP = new THREE.Vector3(0, 1, 0);
const WIND_SAMPLE = { x: 0, z: 0 };
const WATER_DARK = new THREE.Color(0x193f54);
const WATER_LIGHT = new THREE.Color(0x58a69a);

function hash01(index, salt = 0) {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function makeAcheneGeometry() {
  const radial = 10;
  const rings = [
    [-0.12, 0.006],
    [-0.108, 0.020],
    [-0.080, 0.031],
    [-0.042, 0.028],
    [-0.008, 0.016],
    [0.006, 0.005],
  ];
  const positions = [];
  const indices = [];
  for (let r = 0; r < rings.length; r++) {
    const [y, baseRadius] = rings[r];
    for (let i = 0; i < radial; i++) {
      const angle = i / radial * Math.PI * 2;
      const rib = 1 + 0.10 * Math.cos(angle * 5);
      positions.push(Math.cos(angle) * baseRadius * rib, y, Math.sin(angle) * baseRadius * rib);
    }
  }
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < radial; i++) {
      const a = r * radial + i;
      const b = r * radial + (i + 1) % radial;
      const c = (r + 1) * radial + (i + 1) % radial;
      const d = (r + 1) * radial + i;
      indices.push(a, b, d, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makeRostrumGeometry() {
  return new THREE.CylinderGeometry(0.002, 0.004, 0.11, 7, 2);
}

function makeBractGeometry() {
  const positions = [
    -0.018, 0, 0.02, 0.018, 0, 0.02,
    -0.086, 0.17, 0.012, 0.086, 0.17, 0.012,
    -0.055, 0.37, 0.004, 0.055, 0.37, 0.004,
    0, 0.5, -0.012,
  ];
  const indices = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6];
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function makePappusGeometry(index, lengthScale) {
  const positions = [];
  const bristleCount = 32;
  const baseY = 0.12;
  const spread = THREE.MathUtils.degToRad(70 + hash01(index, 4) * 12);
  for (let i = 0; i < bristleCount; i++) {
    const angle = i / bristleCount * Math.PI * 2 + hash01(index, 5) * 0.18;
    const cone = spread + (hash01(index * 31 + i, 6) - 0.5) * 0.12;
    const dir = new THREE.Vector3(
      Math.cos(angle) * Math.sin(cone),
      Math.cos(cone),
      Math.sin(angle) * Math.sin(cone),
    ).normalize();
    const length = (0.23 + hash01(index * 17 + i, 7) * 0.12) * lengthScale;
    const base = new THREE.Vector3(0, baseY, 0);
    const tip = base.clone().addScaledVector(dir, length);
    positions.push(base.x, base.y, base.z, tip.x, tip.y, tip.z);

    const tangent = new THREE.Vector3().crossVectors(dir, UP);
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0);
    tangent.normalize();
    const bitangent = new THREE.Vector3().crossVectors(dir, tangent).normalize();
    for (let k = 1; k <= 4; k++) {
      const along = (0.28 + k * 0.13) * length;
      const barbBase = base.clone().addScaledVector(dir, along);
      const barbLength = 0.014 * lengthScale * (1 - k * 0.08);
      const barbTipA = barbBase.clone().addScaledVector(dir, barbLength * 0.72).addScaledVector(tangent, barbLength);
      const barbTipB = barbBase.clone().addScaledVector(dir, barbLength * 0.72).addScaledVector(tangent, -barbLength);
      positions.push(barbBase.x, barbBase.y, barbBase.z, barbTipA.x, barbTipA.y, barbTipA.z);
      positions.push(barbBase.x, barbBase.y, barbBase.z, barbTipB.x, barbTipB.y, barbTipB.z);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}


function makePappusMeshGeometry(index, lengthScale) {
  const positions = [];
  const indices = [];
  const addRibbon = (a, b, width, side) => {
    const dir = b.clone().sub(a).normalize();
    const tangent = new THREE.Vector3().crossVectors(dir, UP);
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0);
    tangent.normalize().multiplyScalar(width);
    const base = positions.length / 3;
    positions.push(
      a.x + tangent.x, a.y + tangent.y, a.z + tangent.z,
      a.x - tangent.x, a.y - tangent.y, a.z - tangent.z,
      b.x + tangent.x * 0.28, b.y + tangent.y * 0.28, b.z + tangent.z * 0.28,
      b.x - tangent.x * 0.28, b.y - tangent.y * 0.28, b.z - tangent.z * 0.28,
    );
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };
  const bristleCount = 32;
  const baseY = 0.12;
  const spread = THREE.MathUtils.degToRad(70 + hash01(index, 14) * 12);
  for (let i = 0; i < bristleCount; i++) {
    const angle = i / bristleCount * Math.PI * 2 + hash01(index, 15) * 0.18;
    const cone = spread + (hash01(index * 37 + i, 16) - 0.5) * 0.1;
    const dir = new THREE.Vector3(
      Math.cos(angle) * Math.sin(cone),
      Math.cos(cone),
      Math.sin(angle) * Math.sin(cone),
    ).normalize();
    const length = (0.23 + hash01(index * 19 + i, 17) * 0.12) * lengthScale;
    const base = new THREE.Vector3(0, baseY, 0);
    const tip = base.clone().addScaledVector(dir, length);
    addRibbon(base, tip, 0.0045 * lengthScale, 0);
    const tangent = new THREE.Vector3().crossVectors(dir, UP);
    if (tangent.lengthSq() < 0.001) tangent.set(1, 0, 0);
    tangent.normalize();
    for (let k = 1; k <= 4; k++) {
      const along = (0.25 + k * 0.14) * length;
      const barbBase = base.clone().addScaledVector(dir, along);
      const barbLength = 0.014 * lengthScale * (1 - k * 0.08);
      addRibbon(
        barbBase,
        barbBase.clone().addScaledVector(dir, barbLength * 0.75).addScaledVector(tangent, barbLength),
        0.0022 * lengthScale,
        0,
      );
      addRibbon(
        barbBase,
        barbBase.clone().addScaledVector(dir, barbLength * 0.75).addScaledVector(tangent, -barbLength),
        0.0022 * lengthScale,
        0,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}



let PAPPUS_TEXTURE = null;
function getPappusTexture() {
  if (PAPPUS_TEXTURE) return PAPPUS_TEXTURE;
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size * 2 - 1;
      const ny = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(nx, ny);
      const offset = (y * size + x) * 4;
      if (r > 1) {
        data[offset + 3] = 0;
        continue;
      }
      const theta = Math.atan2(ny, nx);
      let spokes = 0;
      for (let k = 0; k < 4; k++) {
        const f = 23 + k * 7;
        const ridge = Math.max(0, 0.5 + 0.5 * Math.cos(theta * f + k * 1.37));
        spokes += Math.pow(ridge, 26 - k * 3);
      }
      const feather = Math.pow(1 - r, 0.55) * (0.12 + 0.88 * Math.min(1, spokes / 2.1));
      const alpha = Math.min(255, Math.round(feather * 125));
      data[offset] = 255;
      data[offset + 1] = 253;
      data[offset + 2] = 245;
      data[offset + 3] = alpha;
    }
  }
  PAPPUS_TEXTURE = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  PAPPUS_TEXTURE.minFilter = THREE.LinearFilter;
  PAPPUS_TEXTURE.magFilter = THREE.LinearFilter;
  PAPPUS_TEXTURE.wrapS = THREE.ClampToEdgeWrapping;
  PAPPUS_TEXTURE.wrapT = THREE.ClampToEdgeWrapping;
  PAPPUS_TEXTURE.needsUpdate = true;
  return PAPPUS_TEXTURE;
}

function makePappusMaterial(center, strength) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uCenter: { value: center.clone() },
      uFade: { value: 1 },
      uStrength: { value: strength },
    },
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uCenter;
      uniform float uFade;
      uniform float uStrength;
      varying vec3 vWorld;
      void main() {
        vec3 radial = normalize(vWorld - uCenter);
        vec3 viewDir = normalize(cameraPosition - uCenter);
        float rim = pow(1.0 - abs(dot(radial, viewDir)), 2.0);
        float nearK = smoothstep(-0.30, 0.78, dot(radial, viewDir));
        float shell = smoothstep(0.16, 0.82, length(vWorld - uCenter));
        float alpha = (0.12 + 1.18 * rim) * nearK * shell * uStrength * uFade;
        vec3 col = mix(vec3(0.54, 0.53, 0.50), vec3(1.0), rim);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

function setOpacity(root, value) {
  root.traverse((node) => {
    if (!node.material) return;
    const materials = Array.isArray(node.material) ? node.material : [node.material];
    for (const material of materials) {
      if ('opacity' in material) material.opacity = value;
    }
  });
}

function makeSeed(index, dir, acheneGeometry, rostrumGeometry, center) {
  const group = new THREE.Group();
  const tone = (hash01(index, 1) - 0.5) * 0.08;
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x72492b).offsetHSL(0, 0, tone),
    roughness: 0.82,
    metalness: 0.02,
    transparent: true,
    opacity: 0.92,
  });
  const rostrumMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xa3a576).offsetHSL(0, 0, tone * 0.35),
    roughness: 0.76,
    transparent: true,
    opacity: 0.40,
  });

  const body = new THREE.Mesh(acheneGeometry, bodyMaterial);
  body.castShadow = true;
  group.add(body);

  const rostrum = new THREE.Mesh(rostrumGeometry, rostrumMaterial);
  rostrum.position.y = 0.06;
  rostrum.castShadow = true;
  group.add(rostrum);

  const pappusScale = 0.92 + hash01(index, 8) * 0.18;
  const pappusMaterial = makePappusMaterial(center, 0.06 + hash01(index, 3) * 0.018);
  const pappus = new THREE.LineSegments(makePappusGeometry(index, pappusScale), pappusMaterial);
  pappus.frustumCulled = false;
  group.add(pappus);
  const featherMaterial = makePappusMaterial(center, 0.03 + hash01(index, 18) * 0.010);
  const feather = new THREE.Mesh(makePappusMeshGeometry(index, pappusScale), featherMaterial);
  feather.frustumCulled = false;
  group.add(feather);
  const veilMaterial = new THREE.SpriteMaterial({
    map: getPappusTexture(),
    color: 0xf4f1e8,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: true,
  });
  const veil = new THREE.Sprite(veilMaterial);
  veil.position.y = 0.17;
  veil.material.rotation = hash01(index, 42) * Math.PI * 2;
  veil.scale.setScalar(0.28 * pappusScale);
  group.add(veil);
  const cloud = new THREE.Mesh(
    new THREE.SphereGeometry(0.17, 8, 5),
    new THREE.MeshBasicMaterial({ color: 0xf6f4ed, transparent: true, opacity: 0.010, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  cloud.position.y = 0.16;
  cloud.scale.set(1.35, 0.28, 1.35);
  group.add(cloud);

  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const tiltAxis = new THREE.Vector3(Math.cos(index * 2.17), 0, Math.sin(index * 2.17)).normalize();
  q.multiply(new THREE.Quaternion().setFromAxisAngle(
    tiltAxis,
    (hash01(index, 10) - 0.5) * THREE.MathUtils.degToRad(10),
  ));
  group.quaternion.copy(q);
  group.userData.released = false;
  group.userData.life = 0;
  group.userData.velocity = new THREE.Vector3();
  group.userData.materials = [bodyMaterial, rostrumMaterial, pappusMaterial, featherMaterial, veilMaterial, cloud.material];
  group.userData.unitScale = 0.92 + hash01(index, 11) * 0.16;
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

  const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x639250, roughness: 0.8 });
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.035, 0.66, 0.02),
    new THREE.Vector3(-0.045, 1.35, 0.018),
    new THREE.Vector3(0.08, 2.3, 0),
  ]);
  const stem = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 18, 0.072, 8, false), stemMaterial);
  stem.castShadow = true;
  root.add(stem);

  const head = new THREE.Group();
  head.position.y = 2.3;
  root.add(head);

  const receptacle = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 24, 14),
    new THREE.MeshStandardMaterial({ color: 0x5c3c2a, roughness: 0.88 }),
  );
  receptacle.scale.set(0.95, 0.30, 0.95);
  receptacle.position.y = -0.015;
  receptacle.castShadow = true;
  head.add(receptacle);

  const innerVeil = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 24, 14),
    new THREE.MeshBasicMaterial({
      color: 0xf0eee6,
      transparent: true,
      opacity: 0.025,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  innerVeil.scale.set(0.92, 0.72, 0.92);
  head.add(innerVeil);

  const bractGeometry = makeBractGeometry();
  const bractMaterial = new THREE.MeshStandardMaterial({
    color: 0x5c7a48,
    roughness: 0.86,
    side: THREE.DoubleSide,
  });
  for (let layer = 0; layer < 2; layer++) {
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + layer * Math.PI / 8;
      const bract = new THREE.Mesh(bractGeometry, bractMaterial);
      const radius = layer === 0 ? 0.19 : 0.24;
      bract.position.set(Math.cos(a) * radius, -0.07 - layer * 0.035, Math.sin(a) * radius);
      const bractDir = new THREE.Vector3(Math.cos(a) * 0.62, -0.78, Math.sin(a) * 0.62).normalize();
      bract.quaternion.setFromUnitVectors(UP, bractDir);
      bract.rotateOnAxis(bractDir, (hash01(i + layer * 13, 2) - 0.5) * 0.22);
      bract.scale.setScalar(0.84 + hash01(i + layer * 13, 9) * 0.24);
      bract.castShadow = true;
      head.add(bract);
    }
  }

  const acheneGeometry = makeAcheneGeometry();
  const rostrumGeometry = makeRostrumGeometry();
  const seeds = [];
  const total = 130;
  for (let i = 0; i < total; i++) {
    if (hash01(i, 99) < 0.06) continue;
    const y = 1 - 2 * (i + 0.5) / total;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const a = i * 2.3999632297;
    const dir = new THREE.Vector3(
      r * Math.cos(a),
      y * (0.72 + hash01(i, 12) * 0.1),
      r * Math.sin(a),
    ).normalize();
    const seed = makeSeed(i, dir, acheneGeometry, rostrumGeometry, dandelionPos);
    const radius = 0.44 + hash01(i, 13) * 0.09;
    seed.position.copy(dir).multiplyScalar(radius);
    seed.scale.setScalar(seed.userData.unitScale);
    head.add(seed);
    seeds.push(seed);
  }

  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(0.80, 40, 20),
    new THREE.MeshBasicMaterial({
      color: 0xe6d8b2,
      transparent: true,
      opacity: 0.005,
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
      return Math.hypot(clientX - x, clientY - y) < Math.max(96, element.clientHeight * 0.14);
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
      halo.material.opacity = 0.012 + api.energy * 0.026;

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
        for (const material of seed.userData.materials) {
          if (material.uniforms && material.uniforms.uFade) material.uniforms.uFade.value = fade;
          else material.opacity = fade;
        }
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
    clearcoat: 0.42,
    clearcoatRoughness: 0.18,
    reflectivity: 0.52,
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
  // 常驻的微弱水纹把湖面从一块平面变成有呼吸的表面，互动水圈仍由 rings 单独控制。
  const ambientRipples = [];
  for (let i = 0; i < 6; i++) {
    const ripple = new THREE.Mesh(
      new THREE.TorusGeometry(3.2 + i * 1.7, 0.025 + (i % 2) * 0.012, 4, 64),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0x9bd1c6 : 0x7db9b0,
        transparent: true,
        opacity: 0.028,
        depthWrite: false,
      }),
    );
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set((i - 2.5) * 2.1, 0.11 + i * 0.002, (i % 3 - 1) * 2.2);
    ripple.scale.set(1.25 + i * 0.07, 0.42 + (i % 2) * 0.08, 1);
    ripple.userData.phase = i * 0.8;
    group.add(ripple);
    ambientRipples.push(ripple);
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
    ambientRipples,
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
      ambientRipples.forEach((ripple, index) => {
        const phase = time * (0.24 + index * 0.018) + ripple.userData.phase;
        ripple.scale.x = 1.18 + index * 0.07 + Math.sin(phase) * 0.035;
        ripple.scale.y = 0.40 + (index % 2) * 0.08 + Math.cos(phase * 0.8) * 0.018;
        ripple.material.opacity = 0.018 + state.awaken * 0.045 + (Math.sin(phase) + 1) * 0.006;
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

