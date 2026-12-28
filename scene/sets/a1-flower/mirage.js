// 倒影里先有的那栋建筑：只在倒影那一遍里画，岸上什么都没有。
// 位置和那扇窗按澄的城堡模块里最早的小屋来（窗高 1.51），整体往右挪到落日光带里，
// 倒影才不会被绒球挡住；等城堡真正升起时由它接手。
import * as T from 'three';
import { lamp } from '../../lib/geometry.js';

const X = 2;

export function createMirage(ctx) {
  const { scene, map } = ctx;
  const group = new T.Group();
  // 放进透明队列并排在背景画板之后：画板不做深度测试，会盖掉不透明物体
  const paint = (color) => new T.MeshBasicMaterial({ color, transparent: true });
  const body = new T.Mesh(new T.BoxGeometry(3.5, 2.5, 3.2), paint(0x1b2f3a));
  body.position.set(X - .65, 1.25, 2.7);
  const roof = new T.Mesh(new T.ConeGeometry(2.75, 1.5, 4), paint(0x12212b));
  roof.rotation.y = Math.PI / 4;
  roof.position.set(X - .65, 3.25, 2.7);
  const pane = new T.Mesh(new T.PlaneGeometry(1.02, .89), paint(new T.Color(0xffbe6b).multiplyScalar(2.6)));
  pane.position.set(X, 1.51, 4.32);
  const glow = lamp(group, map, pane.position, 1.5, .45, 0xffb45e);
  for (const part of [body, roof, pane, glow]) part.renderOrder = -2.5;
  group.add(body, roof, pane);
  group.visible = false;
  scene.add(group);
  return {
    group,
    window: pane.position.clone(),
    dispose() {
      scene.remove(group);
      for (const part of [body, roof, pane]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      glow.material.dispose();
    },
  };
}
