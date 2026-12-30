// 黑暗里有东西在看：近处暗草里两粒很小的金色光点，像眼睛。
// 指针靠近就闭上，过一会儿在别处再睁开；它待的地方出了画面，也会自己换到看得见的地方。
import * as T from 'three';
import { V, random } from '../../lib/geometry.js';

// 可以待的地方：左边的草丛（两处）、右侧压低的草丛、最右边那丛（镜头摇向湖面之后才进画面）
const SPOTS = [V(-2.25, .66, 24.9), V(-1.9, 1.25, 24.9), V(2.61, .37, 25.81), V(3.92, .95, 25.83)];

export function createEyes(ctx) {
  const { scene, map } = ctx;
  const rng = random(31);
  const group = new T.Group();
  const paint = () => new T.SpriteMaterial({ map, color: 0xffc35a, transparent: true, opacity: 0, depthWrite: false, depthTest: false, blending: T.AdditiveBlending, fog: false });
  const left = new T.Sprite(paint()), right = new T.Sprite(paint());
  for (const eye of [left, right]) {
    eye.scale.set(.07, .095, 1);
    eye.renderOrder = 2.5;     // 画在草叶（2）之后：草叶太密，画在后面会被完全挡住
    group.add(eye);
  }
  group.visible = false;
  scene.add(group);

  const screen = V();
  let spot = 0, open = 0, shut = false, shutUntil = 0, waitUntil = 1.5, blinkUntil = 0, nextBlink = 3, offSince = null;

  function place() {
    const at = SPOTS[spot];
    left.position.set(at.x - .055, at.y, at.z);
    right.position.set(at.x + .055, at.y, at.z);
  }
  function onScreen(i, camera, limit) {
    screen.copy(SPOTS[i]).project(camera);
    return screen.z < 1 && Math.abs(screen.x) < limit && Math.abs(screen.y) < limit;
  }
  // 换地方：只在现在看得见的地方里挑，而且不挑原来那处
  function relocate(camera) {
    const visible = SPOTS.map((_, i) => i).filter((i) => onScreen(i, camera, .92));
    const pool = visible.filter((i) => i !== spot);
    if (pool.length) spot = pool[Math.floor(rng() * pool.length)];
    place();
  }
  place();

  return {
    update(t, dt, pointer, camera) {
      const px = pointer.nx * .5 + .5, py = .5 - pointer.ny * .5;
      const off = !onScreen(spot, camera, 1.05);
      const near = !off && Math.hypot((screen.x * .5 + .5 - px) * camera.aspect, .5 - screen.y * .5 - py) < .15;

      if (t >= waitUntil && near && !shut) {
        shut = true;
        shutUntil = t + 1.2;
      }
      // 闭上之后，过一会儿换个地方再睁开
      if (shut && t >= shutUntil && !near) {
        shut = false;
        relocate(camera);
        waitUntil = t + 1 + rng() * 1.5;
      }
      // 待的地方出了画面（比如镜头摇走之后）：几秒后换到看得见的地方
      offSince = off ? (offSince ?? t) : null;
      if (offSince !== null && t - offSince > 3) {
        offSince = null;
        relocate(camera);
        waitUntil = t + 1 + rng() * 2;
      }
      if (t >= nextBlink) {
        nextBlink = t + 2.5 + rng() * 3.5;
        blinkUntil = t + .14;
      }
      const target = t >= waitUntil && !shut && t >= blinkUntil ? 1 : 0;
      open += (target - open) * (1 - Math.exp(-dt * 16));
      left.material.opacity = right.material.opacity = .85 * open;
      group.visible = open > .01;
    },
    // 自检用
    get state() { return { spot, open, shut, screen: screen.toArray() }; },
    dispose() {
      scene.remove(group);
      left.material.dispose();
      right.material.dispose();
    },
  };
}
