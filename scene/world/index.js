import * as THREE from 'three';
import { buildTerrain, heightAt } from './terrain.js';
import { buildCastle } from './castle.js';
import { buildSky } from './sky.js';
import { createAtmosphere, applyAtmosphere } from '../render/atmosphere.js';

export function buildWorld(scene) {
  const sunDir = new THREE.Vector3(0.12, 0.2, -1).normalize();
  const atm = createAtmosphere();

  const sky = buildSky(scene);
  const terrain = buildTerrain(scene);
  const castle = buildCastle(scene);

  terrain.receiveShadow = true;
  terrain.castShadow = true;
  // 地面给一层噪声起伏，草叶之间露出来的地面才不是一块平色
  applyAtmosphere(terrain.material, atm, { groundNoise: true });
  castle.group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    applyAtmosphere(o.material, atm);
  });

  // 太阳在后山方向，城堡正面是逆光面：靠天光和补光把形体读出来
  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x5b6b45, 2.2);
  const ambient = new THREE.AmbientLight(0xffffff, 0.35);
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.6);
  sun.castShadow = true;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.5;
  const fill = new THREE.DirectionalLight(0xbcd4ff, 0.7);
  fill.position.set(-120, 180, 260);
  scene.add(hemi, ambient, sun, sun.target, fill);

  // 蒲公英占位体（下一阶段换成场景版蒲公英）
  const dandelionPos = new THREE.Vector3(0, heightAt(0, 0) + 1.0, 0);
  const placeholder = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2f4f8, roughness: 0.9 }),
  );
  placeholder.position.copy(dandelionPos);
  placeholder.castShadow = true;
  placeholder.receiveShadow = true;
  applyAtmosphere(placeholder.material, atm);
  scene.add(placeholder);

  return { sunDir, sun, fill, hemi, ambient, sky, atm, terrain, castle, dandelionPos };
}
