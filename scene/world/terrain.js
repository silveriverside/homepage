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
  const dl = Math.hypot(x, z + 95);
  h -= 7.5 * Math.exp(-(dl * dl) / (2 * 26 * 26));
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

// 同一套高度函数的 GLSL 版本：草在顶点着色器里要贴地，不能每帧回读网格
export const TERRAIN_GLSL = /* glsl */ `
  const vec2 CASTLE_POS = vec2(${CASTLE_POS.x.toFixed(1)}, ${CASTLE_POS.z.toFixed(1)});
  const vec2 HILL_POS = vec2(${HILL_POS.x.toFixed(1)}, ${HILL_POS.z.toFixed(1)});
  const float CASTLE_BASE = ${CASTLE_BASE.toFixed(4)};
  float naturalH(vec2 p) {
    float h = sin(p.x * 0.045) * cos(p.y * 0.038) * 1.4
            + sin(p.x * 0.13 + 1.7) * sin(p.y * 0.11 - 0.6) * 0.35;
    float dc = length(p - CASTLE_POS);
    h += 9.0 * exp(-(dc * dc) / (2.0 * 55.0 * 55.0));
    float dh = length(p - HILL_POS);
    h += 70.0 * exp(-(dh * dh) / (2.0 * 95.0 * 95.0));
    float dl = length(p - vec2(0.0, -95.0));
    h -= 7.5 * exp(-(dl * dl) / (2.0 * 26.0 * 26.0));
    return h;
  }
  float heightAt(vec2 p) {
    float dc = length(p - CASTLE_POS);
    float k = smoothstep(${PLATEAU_R.toFixed(1)}, ${(PLATEAU_R + PLATEAU_BLEND).toFixed(1)}, dc);
    return mix(CASTLE_BASE, naturalH(p), k);
  }`;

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

  // 物理材质的镜面反射关掉：地面是草，逆光贴地看时那层掠射高光会把远处地面洗成发白的黄绿，
  // 和草叶（自定义着色、没有高光）接不上，草地边缘会露出一条明显的接缝。
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x527c38, roughness: 1, specularIntensity: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  scene.add(mesh);
  return mesh;
}
