// 倒影里先有的建筑：就是城堡本身（house.js 的全部），只在倒影那一遍里画，岸上什么都没有。
// 城堡真正从水里升起时，它会同时出现在主画面里。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { buildHouse } from './house.js';

// 城堡模块里最早那扇窗在 (-2.85, 1.51, 3.90)。整座城堡往右挪到落日的光带里，倒影才不被绒球挡住。
const OFFSET = V(4.85, 0, .42);
const HERO = V(-2.85, 1.51, 3.90);

export function createCastle(ctx) {
  const { scene, map, quality } = ctx;
  const home = new T.Group();
  home.position.copy(OFFSET);
  home.visible = false;
  scene.add(home);
  // 门是城堡的一部分，保留（关着）；种子不走门，门后也没有狼（2026-12-29 用户裁决）
  const update = buildHouse(home, map, quality.detail > 0, { gate: true });
  // 水面以下不画：主画面里城堡从水里出来，倒影那一遍也不会拍到水下的部分
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const materials = new Set();
  home.traverse((object) => {
    if (!object.material) return;
    object.material.clippingPlanes = [plane];
    materials.add(object.material);
  });
  return {
    group: home,
    offset: OFFSET,
    // 最早那扇窗的世界坐标：导引的种子悬在它的倒影上方，飞进城堡时也飞向它
    window: HERO.clone().add(OFFSET),
    update,
    dispose() {
      scene.remove(home);
      home.traverse((object) => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
      });
      for (const material of materials) material.dispose();
    },
  };
}
