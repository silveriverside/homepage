import * as THREE from 'three';
import { buildTerrain, heightAt } from './terrain.js?v=20261219-2';
import { buildCastle } from './castle.js?v=20261219-2';
import { buildSky } from './sky.js?v=20261219-2';
import { createAtmosphere, applyAtmosphere } from '../render/atmosphere.js?v=20261219-2';
import { buildDandelion, buildLake } from './dandelion.js?v=20261219-2';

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

  // 第一幕正式植物：花葶、绒球、可释放的种子与统一风场。
  const dandelionPos = new THREE.Vector3(0, heightAt(0, 0) + 2.3, 0);
  const dandelion = buildDandelion(scene, dandelionPos);
  dandelion.root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.material && o.material.isMeshStandardMaterial) applyAtmosphere(o.material, atm);
  });

  // 湖面位于城堡前的坡谷，镜头升高时先读到倒影，再读到实体城堡。
  const lakePos = new THREE.Vector3(0, heightAt(0, -95) + 0.02, -95);
  const lake = buildLake(scene, lakePos);
  lake.group.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    if (o.material && o.material.isMeshPhysicalMaterial) applyAtmosphere(o.material, atm);
  });

  const castleBaseY = castle.group.position.y;
  castle.group.userData.baseY = castleBaseY;
  // 城堡只下沉一小段。这样未互动时仍有“尚未醒来”的距离，镜头靠近窗口时也不会穿进屋顶。
  castle.group.userData.hiddenY = castleBaseY - 8;
  castle.group.position.y = castle.group.userData.hiddenY;

  const story = { awaken: 0 };
  return {
    sunDir, sun, fill, hemi, ambient, sky, atm, terrain, castle, dandelionPos, dandelion, lake, story,
    update(time, dt, t) {
      dandelion.update(time, dt);
      const stageAwaken = THREE.MathUtils.smoothstep(t, 0.28, 0.7);
      // 自动镜头只给出一束提示光，真正的苏醒由观者在湖面留下的轨迹完成。
      lake.update(time, dt, stageAwaken);
      story.awaken = Math.max(story.awaken, lake.awaken, stageAwaken * 0.2);
      const lift = THREE.MathUtils.smoothstep(story.awaken, 0, 1);
      castle.group.position.y = THREE.MathUtils.lerp(castle.group.userData.hiddenY, castle.group.userData.baseY, lift);
    },
  };
}
