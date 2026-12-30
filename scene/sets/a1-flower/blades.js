// 近景草叶：阵风来时先动。风的前沿按风向扫过草叶，再扫到绒球。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25）的草叶几何；
// 改造：整丛刚性摆动改为逐株按高度弯曲，露珠并进同一张网格跟着叶片走；
// 水面以下不画（主画面里草叶从水里长出来，倒影那一遍拍不到水下的根）；
// 右侧那丛压低，镜头摇向湖面时不挡湖心；更右边另有一小丛高的，摇过去之后压住右角。
import * as T from 'three';
import { V, random } from '../../lib/geometry.js';

const LOW = .62;   // 右侧那丛的高度上限

export function createBlades(scene, wind) {
  const rng = random(128);
  const pts = [], colors = [], flex = [], roots = [];
  const along = [];
  const dir = new T.Vector2(wind.x, wind.z).normalize();
  const tint = new T.Color();

  function vertex(p, color, k, x, z) {
    pts.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
    flex.push(Math.max(0, p.y - .13) ** 2 / k);
    roots.push(x, .13, z);
  }

  function blade(j, x, z, h, w, lean, dew) {
    along.push(x * dir.x + z * dir.y);
    const point = (k, f) => V(x + lean * Math.max(k, 0) ** 2 + f * w * (1 - Math.max(k, 0) ** 2), .13 + h * k, z - .23 * k);
    const baseColor = new T.Color([0x12302c, 0x142728, 0x254239, 0x0b2227][j % 4]);
    for (let i = -1; i < 9; i++) {
      const a = i < 0 ? -3.71 / h : i / 9, b = (i + 1) / 9;
      for (const f of [-1, 1]) {
        tint.copy(baseColor);
        if (f < 0) tint.multiplyScalar(.58);
        for (const p of [point(a, f), point(a, 0), point(b, 0), point(b, 0), point(b, f), point(a, f)]) vertex(p, tint, h, x, z);
      }
    }
    if (dew) {
      // 露珠：叶梢上一小粒亮色
      const r = .008 + rng() * .009, at = point(.87, 1);
      tint.set(j % 3 ? 0xaac0bb : 0xffca72);
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8 * Math.PI * 2, a1 = (k + 1) / 8 * Math.PI * 2;
        for (const p of [at, V(at.x + r * Math.cos(a0), at.y + r * Math.sin(a0), at.z), V(at.x + r * Math.cos(a1), at.y + r * Math.sin(a1), at.z)]) vertex(p, tint, h, x, z);
      }
    }
  }

  for (let j = 0; j < 94; j++) {
    const s = j % 2 ? -1 : 1;
    const x = -.72 + s * (.91 + rng() * 1.49), z = 24.53 + rng() * .78;
    const h = .51 + rng() ** 3 * 1.36;
    const w = .021 + rng() * .037, lean = .69 * rng() - .16;
    blade(j, x, z, s > 0 ? Math.min(h, LOW) : h, w, lean, j % 7 === 1);
  }
  for (let j = 0; j < 9; j++) {
    blade(j + 1, 1.95 + rng() * .7, 24.5 + rng() * .8, .95 + rng() ** 2 * .85, .024 + rng() * .03, .5 * rng() - .2, false);
  }

  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('flex', new T.Float32BufferAttribute(flex, 1));
  geometry.setAttribute('root', new T.Float32BufferAttribute(roots, 3));
  const material = new T.ShaderMaterial({
    vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide,
    // 水面以下不画（需要外壳打开 renderer.localClippingEnabled）
    clipping: true,
    clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 0)],
    uniforms: {
      time: { value: 0 }, fade: { value: 1 },
      gustT: { value: -1 }, gustAmp: { value: 0 }, gustSpeed: { value: 6.2 },
      gustDir: { value: dir }, gustFrom: { value: Math.min(...along) - .3 },
    },
    vertexShader: `attribute float flex;
      attribute vec3 root;
      uniform float time, gustT, gustAmp, gustSpeed, gustFrom;
      uniform vec2 gustDir;
      varying vec3 vColor;
      #include <clipping_planes_pars_vertex>
      void main() {
        vec3 p = position;
        // 阵风前沿到这株草之后过了多久：先冲一下，再慢慢松回来
        float tau = gustT - (dot(root.xz, gustDir) - gustFrom) / gustSpeed;
        float env = tau > 0. ? tau / .3 * exp(1. - tau / .3) : 0.;
        float bend = .028 * sin(time * .9 + root.x * 1.9 + root.z * 1.3) + .011 * sin(time * 2.3 + root.x * 4.3)
                   + gustAmp * env * (.22 + .08 * sin(time * 6.3 + root.x * 5.1));
        p.xz += gustDir * (bend * flex);
        p.y -= .5 * bend * bend * flex;
        vColor = color;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform float fade;
      varying vec3 vColor;
      void main() {
        #include <clipping_planes_fragment>
        gl_FragColor = vec4(vColor, fade);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 2;
  mesh.frustumCulled = false;
  scene.add(mesh);

  let gustAt = null, gustAmp = 0;
  return {
    mesh,
    // 阵风前沿的起点（沿风向的坐标），段落用它算前沿多久到绒球
    from: material.uniforms.gustFrom.value,
    // 阵风从 t0 这一刻起，从迎风一侧扫进来
    gust(t0, strength) { gustAt = t0; gustAmp = strength; },
    update(t) {
      material.uniforms.time.value = t;
      material.uniforms.gustT.value = gustAt === null ? -1 : t - gustAt;
      material.uniforms.gustAmp.value = gustAmp;
    },
    dispose() {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
