import * as THREE from 'three';

export const CASTLE_POS = new THREE.Vector3(0, 0, -150);
export const HILL_POS = new THREE.Vector3(30, 0, -300);

function natural(x, z) {
  let h = Math.sin(x * 0.045) * Math.cos(z * 0.038) * 1.4
    + Math.sin(x * 0.13 + 1.7) * Math.sin(z * 0.11 - 0.6) * 0.35;
  const dc = Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z);
  h += 9 * Math.exp(-(dc * dc) / (2 * 55 * 55));
  const dh = Math.hypot(x - HILL_POS.x, z - HILL_POS.z);
  h += 70 * Math.exp(-(dh * dh) / (2 * 95 * 95));
  return h;
}

const CASTLE_BASE = natural(CASTLE_POS.x, CASTLE_POS.z);
const PLATEAU_R = 24;
const PLATEAU_BLEND = 24;

// 城堡脚下压成台地：城堡建在后山的坡上，不压平的话地形会从地板里冒出来
export function heightAt(x, z) {
  const dc = Math.hypot(x - CASTLE_POS.x, z - CASTLE_POS.z);
  const k = THREE.MathUtils.smoothstep(dc, PLATEAU_R, PLATEAU_R + PLATEAU_BLEND);
  return THREE.MathUtils.lerp(CASTLE_BASE, natural(x, z), k);
}

export function buildTerrain(scene) {
  const size = 1400;
  const seg = 240;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0, -150);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  }
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ color: 0x4f7a3c, roughness: 1 });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);
  return mesh;
}
