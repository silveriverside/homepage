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
  // 城堡一直在原处。从太阳方向拍一次静态深度，倒影、折射、正面共用，飞进窗也不重画。
  const { sun, renderer } = ctx;
  const original = { enabled:renderer.shadowMap.enabled, type:renderer.shadowMap.type, target:sun.target, position:sun.position.clone(), shadow:sun.shadow, cast:sun.castShadow };
  const shaft = new T.Object3D();
  shaft.position.set(5,5,-2.5);
  shaft.updateMatrixWorld();
  sun.position.multiplyScalar(1.8).add(shaft.position);
  sun.target = shaft;
  const shade = sun.shadow = original.shadow.clone();
  const side = quality.detail ? 768 : 1536;
  shade.mapSize.set(side,side);
  Object.assign(shade.camera,{left:-14,right:14,bottom:-13,top:13,near:.4,far:58});
  shade.camera.updateProjectionMatrix();
  shade.bias=-.00017;
  shade.normalBias=.032;
  shade.radius=2.1;
  shade.intensity=.77;
  shade.autoUpdate=false;
  shade.needsUpdate=true;
  sun.castShadow=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.enabled=true;
  // 水面以下不画：主画面里城堡从水里出来，倒影那一遍也不会拍到水下的部分
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  // 只对主镜头扫过一条略斜的露出线。先看见哪侧的屋顶跟着水势变化。
  // 倒影、静态阴影和水中折射始终看完整的屋子。
  const cut = new T.Plane(new T.Vector3(0,1,0),80);
  const materials = new Set();
  home.traverse((object) => {
    if (!object.material) return;
    object.material.clippingPlanes = [plane,cut];
    materials.add(object.material);
  });
  return {
    group: home,
    show(t=5,turn=0) {
      const j=T.MathUtils.smoothstep(t,2.285,3.119);
      const slope=turn*.43+.097;
      cut.normal.set(slope,1,0).normalize();
      cut.constant=(j>=1 ? 80 : 26.7*j-17.7-slope*OFFSET.x)*cut.normal.y;
      home.visible=t>=2.46;
    },
    offset: OFFSET,
    // 最早那扇窗的世界坐标：导引的种子悬在它的倒影上方，飞进城堡时也飞向它
    window: HERO.clone().add(OFFSET),
    update,
    dispose() {
      scene.remove(home);
      renderer.shadowMap.enabled=original.enabled;
      renderer.shadowMap.type=original.type;
      sun.target=original.target;
      sun.position.copy(original.position);
      sun.castShadow=original.cast;
      sun.shadow=original.shadow;
      shade.dispose();
      home.traverse((object) => {
        object.geometry?.dispose();
        if (object.isInstancedMesh) object.dispose();
        object.customDepthMaterial?.dispose();
      });
      for (const material of materials) material.dispose();
    },
  };
}
