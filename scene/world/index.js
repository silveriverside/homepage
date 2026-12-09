import * as THREE from 'three';
import { buildTerrain, heightAt } from './terrain.js';
import { buildCastle } from './castle.js';
import { buildSky } from './sky.js';

export function buildWorld(scene) {
  const sunDir = new THREE.Vector3(0.12, 0.2, -1).normalize();

  buildSky(scene, sunDir);
  buildTerrain(scene);
  const castle = buildCastle(scene);

  // 太阳在后山方向，城堡正面是逆光面：靠天光和补光把形体读出来
  scene.add(new THREE.HemisphereLight(0xcfe2ff, 0x5b6b45, 2.2));
  scene.add(new THREE.AmbientLight(0xffffff, 0.35));
  const sun = new THREE.DirectionalLight(0xffe6c4, 2.6);
  sun.position.copy(sunDir).multiplyScalar(400);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xbcd4ff, 0.7);
  fill.position.set(-120, 180, 260);
  scene.add(fill);

  // 蒲公英占位体（下一刀换成场景版蒲公英）
  const dandelionPos = new THREE.Vector3(0, heightAt(0, 0) + 1.0, 0);
  const placeholder = new THREE.Mesh(
    new THREE.SphereGeometry(0.35, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xf2f4f8, roughness: 0.9 }),
  );
  placeholder.position.copy(dandelionPos);
  scene.add(placeholder);

  return { sunDir, castle, dandelionPos };
}
