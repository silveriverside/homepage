import * as THREE from 'three';
import { CASTLE_POS, heightAt } from './terrain.js?v=20261219-3';

const W = 24;
const D = 24;
const H = 30;
const T = 1.5;
const WIN_W = 6;
const WIN_Y0 = 12;
const WIN_Y1 = 21;
const FOOT = -8;

export function buildCastle(scene) {
  const baseY = heightAt(CASTLE_POS.x, CASTLE_POS.z);
  const g = new THREE.Group();
  g.position.set(CASTLE_POS.x, baseY, CASTLE_POS.z);

  const stone = new THREE.MeshStandardMaterial({
    color: 0xb29a7b,
    roughness: 0.84,
    metalness: 0.02,
  });
  const stoneShade = new THREE.MeshStandardMaterial({
    color: 0x765f50,
    roughness: 0.95,
  });
  const roof = new THREE.MeshStandardMaterial({
    color: 0x294557,
    roughness: 0.48,
    metalness: 0.16,
    emissive: 0x0d1d2b,
    emissiveIntensity: 0.22,
  });
  const roofEdge = new THREE.MeshStandardMaterial({
    color: 0x5d7f89,
    roughness: 0.38,
    metalness: 0.2,
  });
  const windowGlow = new THREE.MeshBasicMaterial({
    color: 0xffc56e,
    transparent: true,
    opacity: 0.68,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const towerGlow = new THREE.MeshBasicMaterial({
    color: 0xffb86b,
    transparent: true,
    opacity: 0.44,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const box = (x0, x1, y0, y1, z0, z1, mat = stone) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), mat);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    g.add(m);
    return m;
  };

  const zf = D / 2 - T / 2;
  const zi0 = zf - T / 2;
  const zi1 = zf + T / 2;

  // 正面墙留出窗洞，镜头从这里穿进去
  box(-W / 2, -WIN_W / 2, FOOT, H, zi0, zi1);
  box(WIN_W / 2, W / 2, FOOT, H, zi0, zi1);
  box(-WIN_W / 2, WIN_W / 2, FOOT, WIN_Y0, zi0, zi1);
  box(-WIN_W / 2, WIN_W / 2, WIN_Y1, H, zi0, zi1);

  box(-W / 2, W / 2, FOOT, H, -zi1, -zi0);
  box(-W / 2, -W / 2 + T, FOOT, H, -zi0, zi0);
  box(W / 2 - T, W / 2, FOOT, H, -zi0, zi0);
  box(-W / 2, W / 2, FOOT, 0.5, -D / 2, D / 2);
  box(-W / 2, W / 2, H - 1, H, -D / 2, D / 2);

  const roofGeo = new THREE.ConeGeometry(W * 0.52, 8, 4, 1);
  roofGeo.rotateY(Math.PI / 4);
  const roofMesh = new THREE.Mesh(roofGeo, roof);
  roofMesh.position.y = H + 4.5;
  g.add(roofMesh);
  // 细窄的水平瓦圈给远景屋顶一个可读的尺度节奏，避免尖顶只剩一块纯色锥体。
  const tileBand = (radius, y, material = roofEdge, tube = 0.075) => {
    const band = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 6, 32), material);
    band.rotation.x = Math.PI / 2;
    band.position.y = y;
    g.add(band);
    return band;
  };
  tileBand(W * 0.43, H + 0.95, roofEdge, 0.085);
  tileBand(W * 0.32, H + 2.55, roofEdge, 0.065);

  // 暖金窗光让城堡在远景里先以“有人在等”被感知。
  const window = new THREE.Mesh(
    new THREE.PlaneGeometry(WIN_W - 1.1, WIN_Y1 - WIN_Y0 - 1.1),
    windowGlow,
  );
  window.position.set(0, (WIN_Y0 + WIN_Y1) / 2, zi1 + 0.05);
  g.add(window);
  const windowLight = new THREE.PointLight(0xffb45d, 2.2, 64, 1.7);
  windowLight.position.set(0, (WIN_Y0 + WIN_Y1) / 2, zi1 + 2.4);
  g.add(windowLight);
  const mullion = (x0, x1, y0, y1) => box(x0, x1, y0, y1, zi1 + 0.06, zi1 + 0.22, stoneShade);
  mullion(-0.12, 0.12, WIN_Y0 + 0.45, WIN_Y1 - 0.45);
  mullion(-WIN_W / 2 + 0.48, WIN_W / 2 - 0.48, WIN_Y0 - 0.12, WIN_Y0 + 0.12);
  mullion(-WIN_W / 2 + 0.48, WIN_W / 2 - 0.48, WIN_Y1 - 0.12, WIN_Y1 + 0.12);
  box(-W / 2, W / 2, H - 1.15, H - 0.82, zi0 - 0.02, zi1 + 0.02, roofEdge);
  // 低对比的石带和角柱让远景墙体有尺度感，仍保留手工模型的简洁轮廓。
  box(-W / 2 + 0.22, W / 2 - 0.22, 9.6, 9.95, zi1 + 0.04, zi1 + 0.16, stoneShade);
  box(-W / 2 + 0.22, W / 2 - 0.22, 21.1, 21.42, zi1 + 0.04, zi1 + 0.16, stoneShade);
  for (const x of [-W / 2 + 0.38, W / 2 - 0.38]) {
    box(x - 0.20, x + 0.20, FOOT + 0.4, H - 1.3, zi1 + 0.04, zi1 + 0.16, stoneShade);
  }

  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const tx = sx * (W / 2 + 1);
    const tz = sz * (D / 2 + 1);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(4, 4.4, 40, 20), stone);
    tower.position.set(tx, 20, tz);
    g.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(5.2, 11, 20), roof);
    cap.position.set(tx, 45.5, tz);
    g.add(cap);
    tileBand(4.42, 42.1, roofEdge, 0.075);
    tileBand(3.55, 44.2, roofEdge, 0.06);
    tileBand(2.35, 46.8, roofEdge, 0.05);
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(4.18, 0.18, 8, 20),
      roofEdge,
    );
    band.rotation.x = Math.PI / 2;
    band.position.set(tx, 16, tz);
    g.add(band);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.58, 2.6, 8), roofEdge);
    finial.position.set(tx, 52, tz);
    g.add(finial);
    if (sz === 1) {
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 3.6), towerGlow);
      slit.position.set(tx, 25.2, tz + 4.42);
      g.add(slit);
    }
  }

  scene.add(g);

  const winY = baseY + (WIN_Y0 + WIN_Y1) / 2;
  const frontZ = CASTLE_POS.z + D / 2;
  return {
    group: g,
    centerWorld: new THREE.Vector3(CASTLE_POS.x, baseY + H / 2, CASTLE_POS.z),
    windowWorld: new THREE.Vector3(CASTLE_POS.x, winY, frontZ),
    insideWorld: new THREE.Vector3(CASTLE_POS.x, winY, frontZ - 9),
    topY: baseY + H + 12,
  };
}
