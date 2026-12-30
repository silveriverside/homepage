// 近景草叶：阵风来时先动。风的前沿按风向扫过草叶，再扫到绒球。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25）的草叶几何；
// 改造：整丛刚性摆动改为逐株按高度弯曲，露珠并进同一张网格跟着叶片走；
// 水面以下不画（主画面里草叶从水里长出来，倒影那一遍拍不到水下的根）；
// 右侧那丛压低，镜头摇向湖面时不挡湖心；更右边另有一小丛高的，摇过去之后压住右角。
import * as T from 'three';
import { Batch, V, random, TAU } from '../../lib/geometry.js';

const LOW = .62;   // 右侧那丛的高度上限

export function createBlades(scene, wind) {
  const rng = random(128);
  const pts = [], colors = [], flex = [], roots = [], ink = [];
  const brush = random(74423);
  const along = [];
  const dir = new T.Vector2(wind.x, wind.z).normalize();
  const tint = new T.Color();

  function vertex(p, color, k, x, z, u, v, key) {
    pts.push(p.x, p.y, p.z);
    colors.push(color.r, color.g, color.b);
    flex.push(Math.max(0, p.y - .13) ** 2 / k);
    roots.push(x, .13, z);
    ink.push(u, v, key);
  }

  function blade(j, x, z, h, w, lean, dew, foot = .13) {
    along.push(x * dir.x + z * dir.y);
    const key = brush(), bow = (brush() - .55) * .32, tilt = brush() * 1.38 - .69;
    const step = (t, f) => {
      const s = Math.max(0, t), curl = s * s;
      const below = t < 0 ? Math.min(1, -t*h / (foot + .02)) : 0;
      const width = w * (1 - .59*below) * (1 - Math.pow(s, 1.48)) * (.56 + .35 * key) * (.81 + .24 * Math.sin(s * 4));
      const twist = tilt + s * (key - .5) * 2.3;
      return V(x + lean * curl + bow * s + f * width * Math.cos(twist) - .058*below*(key-.5),
        foot + h * t - Math.min(.11 * Math.abs(lean), h*.39) * curl * curl,
        z - Math.min(.21, h * .75) * s + f * width * Math.sin(twist) + .28 * width * (1 - Math.abs(f)));
    };
    const baseColor = new T.Color([0x214341, 0x182e35, 0x314635, 0x102831, 0x214037][j % 5]);
    for (let i = -1; i < 10; i++) {
      const a = i < 0 ? -(foot + .02) / h : i / 10, b = (i + 1) / 10;
      for (const f of [-1, 1]) {
        tint.copy(baseColor).multiplyScalar(f < 0 ? .46 : .98);
        for (const [s, u] of [[a,f],[a,0],[b,0],[b,0],[b,f],[a,f]]) {
          vertex(step(s,u), tint, h, x, z, u, s, key);
        }
      }
    }
    if (dew) {
      // 灯芯留在露珠里，随叶片一起摆；负号让着色器识别独立水珠。
      const r = .007 + rng() * .008, at = step(.81 + .15 * key, 1);
      at.z += .009;
      tint.set(j % 3 ? 0x96b9bd : 0xffcc78);
      for (let k = 0; k < 9; k++) {
        for (const m of [-1, k, k + 1]) {
          const theta = m / 9 * Math.PI * 2;
          const u = m < 0 ? 0 : Math.cos(theta), v = m < 0 ? 0 : Math.sin(theta);
          vertex(V(at.x + r * u, at.y + 1.21 * r * v, at.z), tint, h, x, z, u, v, -1 - key);
        }
      }
    }
  }

  // 中间的浅水留给弧廊的倒影。右边的草贴近相机，转头时才逐渐入镜。
  const bank = (side, offset) => side < 0 ? -1.92 - offset : 2.28 + offset;
  const shoreZ = side => side < 0 ? 24.71 : 25.46;
  for (let j = 0; j < 94; j++) {
    const s = j % 2 ? -1 : 1;
    const x = bank(s, rng() * 1.49), z = shoreZ(s) + rng() * .78;
    const h = .51 + rng() ** 3 * 1.36;
    const w = .021 + rng() * .037, lean = .69 * rng() - .16;
    const height = s > 0 ? Math.min(h, LOW * (.59 + .48 * brush())) : h;
    blade(j, x, z, height, w, lean, j % 7 === 1);
    if (j % 3 === 0) {
      // 短叶压住露根的截面。细笔在同一株上分叉，但弯曲方向并不完全相同。
      for (let k = 0; k < 3; k++) {
        blade(j + k, x + (brush() - .5) * .16, z + .08 * brush(), height * (.31 + .38 * brush()),
          w * (.32 + .43 * brush()), (brush() - .63) * .66, false);
      }
    }
  }
  for (let j = 0; j < 9; j++) {
    blade(j + 1, 3.6 + rng() * .7, 25.63 + rng() * .8, .95 + rng() ** 2 * .85, .024 + rng() * .03, .5 * rng() - .2, false);
  }

  // 同一株的枯梗与弯下来的幼叶贴着水，打破齐刷刷的截口。独立随机序列不改变阵风时刻。
  for (let j = 0; j < 85; j++) {
    const side = j % 2 ? -1 : 1;
    const x = bank(side, .02 + brush() * 1.45);
    blade(j, x, shoreZ(side) + .07 + brush() * .73, .06 + brush() * .18, .025 + brush() * .027,
      (brush() - .5) * .76, false, .029 + brush()*.042);
  }

  // 花茎所在的小土洲。细草从根下穿过镜头下边缘，露出的花脚落在水际的暗色里。
  for (let j=0;j<87;j++) {
    const x = -1.64 + (brush()-.5)*1.19, z = 24.05 + brush()*.66;
    const size = brush() ** 2;
    blade(j+3, x, z, .16+.29*size, .021 + .035 * brush(), (brush()-.52)*.72, j%21===0);
  }
  // 竖幅低头看水时，草根下有断续的浅滩。远离草根的部分没入湖里，倒影沿着石头外侧断开。
  const mud = new Batch(true), slate = new T.SphereGeometry(1, 7, 4);
  const moss = random(11579), up = V(0, 1, 0), yaw = new T.Quaternion();
  for (const [cx, cz, w, d] of [[-2.76,25.11,1.06,.62],[-1.66,24.39,.69,.51],[3.19,25.94,.98,.58],[4.04,25.96,.55,.61]]) {
    function soil(a, r) {
      const edge = 1 + .093 * Math.sin(6*a + cx) + .073 * Math.sin(9*a);
      return V(cx + Math.cos(a)*w*edge*r, .062 - .068*r**3 + .016*Math.cos(5*a)*r, cz + Math.sin(a)*d*r);
    }
    for (let j = 0; j < 48; j++) {
      const a = j * TAU / 48, b = a + TAU / 48;
      mud.face(0x0d1f1d, soil(a,0), soil(b,.7), soil(a,.7));
      mud.face(0x10201e, soil(a,.7), soil(b,.7), soil(b,1.18), soil(a,1.18));
    }
    for (let j = 0; j < 145; j++) {
      const r = .49 + .68*moss(), angle = TAU*moss(), p = soil(angle, r);
      if (p.y < -.023) continue;
      const h = .013 + .057*moss()**2;
      // 低矮的水洗卵石斜插进泥里，不露平齐的截面。
      const color = [0x122824,0x192e28,0x263735,0x192422,0x384238][j%5];
      mud.add(slate, color, p, V(h*(1.27+1.2*moss()), h*.51, h), yaw.setFromAxisAngle(up,angle), .24);
      if (j % 2 === 0) {
        blade(j, p.x, p.z, .021 + moss()*.125, .007 + .017*moss(), (moss()-.5)*.22, false, Math.max(.008,p.y));
      }
    }
  }
  slate.dispose();
  const shoal = mud.mesh(scene, new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: .82 }), false);
  shoal.material.clippingPlanes = [new T.Plane(V(0,1,0),0)];
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('flex', new T.Float32BufferAttribute(flex, 1));
  geometry.setAttribute('ink', new T.Float32BufferAttribute(ink, 3));
  geometry.setAttribute('root', new T.Float32BufferAttribute(roots, 3));
  const material = new T.ShaderMaterial({
    vertexColors: true, side: T.DoubleSide,
    // 水面以下不画（需要外壳打开 renderer.localClippingEnabled）
    clipping: true,
    clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 0)],
    uniforms: {
      time: { value: 0 }, motion: { value: 1 },
      gustT: { value: -1 }, gustAmp: { value: 0 }, gustSpeed: { value: 6.2 },
      gustDir: { value: dir }, gustFrom: { value: Math.min(...along) - .3 },
    },
    vertexShader: `attribute float flex;
      attribute vec3 root, ink;
      varying vec3 vInk;
      varying float vBend;
      uniform float motion, time, gustT, gustAmp, gustSpeed, gustFrom;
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
        bend *= motion;
        p.xz += gustDir * (bend * flex);
        p.y -= .5 * bend * bend * flex;
        vColor = color;
        vInk = ink;
        vBend = bend;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      varying vec3 vColor, vInk;
      varying float vBend;
      void main() {
        #include <clipping_planes_fragment>
        float u = vInk.x, s = vInk.y, id = vInk.z;
        vec3 shade;
        if (id < 0.) {
          float bulb = max(0., 1. - dot(vInk.xy, vInk.xy));
          float spark = exp(-10. * dot(vInk.xy - vec2(.33, .32), vInk.xy - vec2(.33,.32)));
          shade = vColor * (.16 + .24 * bulb + .7 * spark) + vec3(.35,.21,.09) * spark;
        } else {
          // 沿着每片草叶的中线落笔。细到不足一像素的纹理只留下颜色。
          float width = max(.008, fwidth(u));
          float catchLight = smoothstep(.46,.96,id + .27 * s + vBend);
          float strand = (.5 + .5 * sin(18. * u + 24. * id + 1.9 * s)) * (1. - smoothstep(.06,.23,width));
          float gap = .54 + .23 * sin(28. * s + 17. * id) + .2 * cos(41. * s + 1.8 * id);
          float rim = smoothstep(.99 - max(width,.105), 1., u) * min(1., .16 / width);
          float vein = 1. - smoothstep(.0, max(.08, width), abs(u));
          float band = smoothstep(-.28, .93, s) * (.41 + .67 * id);
          shade = vColor * ((.3 + 1.2 * band) * (.83 + .23 * strand + .17 * gap));
          shade += vec3(.032,.043,.023) * vein * band * .64;
          shade += mix(vec3(.04,.078,.059),vec3(.58,.33,.12),catchLight) * rim * band * (.41 + gap);
          shade += vec3(.125,.08,.014) * catchLight * smoothstep(.47, 1., s) * (.14 + .46 * gap);
        }
        gl_FragColor = vec4(shade, 1.);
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
    update(t, motion = 1) {
      material.uniforms.time.value = t;
      material.uniforms.motion.value = motion;
      material.uniforms.gustT.value = gustAt === null ? -1 : t - gustAt;
      material.uniforms.gustAmp.value = gustAmp;
    },
    dispose() {
      scene.remove(mesh,shoal);
      shoal.geometry.dispose();
      shoal.material.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
