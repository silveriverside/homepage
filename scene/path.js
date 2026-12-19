import * as THREE from 'three';

// 阶段按控制点序号分：曲线参数 e = index / 6
const STAGES = [
  [0, '花园 · 蒲公英'],
  [1, '飞升 · 种子'],
  [2, '湖面 · 倒影'],
  [3, '全景 · 城堡与后山'],
  [4, '逼近窗'],
  [5, '穿窗'],
  [6, '城堡内'],
];

const ease = (t) => {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  return u * u * (3 - 2 * u);
};

// 让第一幕有停顿。镜头先留在花园，再给种子上升和湖面回应时间。
const TIMING = [
  [0.00, 0.18, 0.00, 0.12],
  [0.18, 0.36, 0.12, 0.31],
  [0.36, 0.57, 0.31, 0.50],
  [0.57, 0.70, 0.50, 0.53],
  [0.70, 0.82, 0.53, 0.72],
  [0.82, 0.92, 0.72, 0.83],
  [0.92, 1.00, 0.83, 1.00],
];

const journey = (t) => {
  const u = THREE.MathUtils.clamp(t, 0, 1);
  for (const [start, end, from, to] of TIMING) {
    if (u <= end) {
      const local = THREE.MathUtils.clamp((u - start) / (end - start), 0, 1);
      return THREE.MathUtils.lerp(from, to, ease(local));
    }
  }
  return 1;
};

export function buildPath(world) {
  const d = world.dandelionPos;
  const c = world.castle;

  const pos = new THREE.CatmullRomCurve3([
    d.clone().add(new THREE.Vector3(0.5, 0.25, 2.4)),
    d.clone().add(new THREE.Vector3(3, 3, 9)),
    new THREE.Vector3(18, 70, 70),
    new THREE.Vector3(38, c.centerWorld.y + 48, c.centerWorld.z + 150),
    new THREE.Vector3(24, c.centerWorld.y + 26, c.centerWorld.z + 70),
    c.windowWorld.clone().add(new THREE.Vector3(0, 0, 8)),
    c.insideWorld.clone(),
  ]);

  const look = new THREE.CatmullRomCurve3([
    d.clone(),
    d.clone().add(new THREE.Vector3(0, 0.4, -2)),
    new THREE.Vector3(0, c.centerWorld.y - 12, c.centerWorld.z),
    c.centerWorld.clone(),
    c.windowWorld.clone(),
    c.insideWorld.clone(),
    c.insideWorld.clone().add(new THREE.Vector3(0, -6, -10)),
  ]);

  const p = new THREE.Vector3();
  const l = new THREE.Vector3();

  return {
    apply(camera, t) {
      const e = journey(t);
      pos.getPoint(e, p);
      look.getPoint(e, l);
      camera.position.copy(p);
      camera.lookAt(l);
    },
    stageAt(t) {
      const index = journey(t) * (STAGES.length - 1);
      let name = STAGES[0][1];
      for (const [i, n] of STAGES) if (index >= i - 0.5) name = n;
      return name;
    },
  };
}
