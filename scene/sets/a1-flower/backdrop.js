// 画板和水里的远山共用同一条地平线。保留原画，镜头摇动时只用画板两侧的余量。
// 画板的来源、提示词与版权说明见 plates/README.md。
import * as T from 'three';
import { V, TAU, random } from '../../lib/geometry.js';

const DISTANCE = 150;    // 画板离镜头多远
const DUST = 64;

// sun：太阳在图上的位置（从左、从下）；screen：太阳在画面上的位置（从左、从下）。画板被裁切时以它为锚点。
const PLATES = {
  landscape: { url: new URL('./plates/landscape.jpg', import.meta.url).href, aspect: 16 / 9, sun: [0.708, 0.586], screen: [0.71, 0.6] },
  portrait: { url: new URL('./plates/portrait.jpg', import.meta.url).href, aspect: 9 / 16, sun: [0.743, 0.608], screen: [0.8, 0.62] },
};

// 两台相机关于水面对称。各自按俯仰反推远山在画幅中的位置，
// 这样湖中太阳、天空的太阳和光路都由同一组坐标得到。留少量余边给推摇。
function fit(plate, cam, dir, horizon, out) {
  const scale = plate === PLATES.portrait ? .94 : .86;
  const su = scale * Math.min(1, cam.aspect / plate.aspect);
  const sv = scale * Math.min(1, plate.aspect / cam.aspect);
  const yaw = Math.atan2(dir.x, -dir.z) + .193;
  const shift = .47 * yaw / (2 * Math.tan(cam.fov * Math.PI / 360) * cam.aspect);
  const ox = T.MathUtils.clamp(plate.sun[0] - (plate.screen[0] - shift) * su, 0, 1 - su);
  // 把远岸压在同一条水线上。镜头贴地仰视时在天顶留余量。
  const oy = Math.min(1 - sv, .438 - horizon * sv);
  return out.set(su, sv, ox, oy);
}

export function createBackdrop(ctx) {
  const { scene, camera, renderer, map } = ctx;
  const loader = new T.TextureLoader();
  const uniforms = {
    landscape: { value: null },
    portrait: { value: null },
    landFit: { value: new T.Vector4(1, 1, 0, 0) },
    portFit: { value: new T.Vector4(1, 1, 0, 0) },
    portraitMix: { value: 0 },
    amount: { value: 1 },
    time: { value: 0 },
    again: { value: 0 },
    loaded: { value: 0 },
    fallback: { value: new T.Color(0x0c1718) },
  };

  // 画板是最先画的不透明物体（renderOrder -10），不做深度测试：排在它后面的不透明物体（城堡）才能画在它上面
  const material = new T.ShaderMaterial({
    transparent: false, depthWrite: false, depthTest: false, uniforms,
    // 水面以下的部分不画：画板是远山，不该出现在水里（倒影由湖面另算）
    clipping: true,
    clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 3)],
    vertexShader: `varying vec2 vUv;
      #include <clipping_planes_pars_vertex>
      void main() {
        vUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: `#include <clipping_planes_pars_fragment>
      uniform sampler2D landscape, portrait;
      uniform vec4 landFit, portFit;
      uniform float portraitMix, amount, time, again, loaded;
      uniform vec3 fallback;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(111.11, 54.13))) * 4219.14); }
      float field(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        #include <clipping_planes_fragment>
        vec3 c = mix(texture2D(landscape, vUv * landFit.xy + landFit.zw).rgb, texture2D(portrait, vUv * portFit.xy + portFit.zw).rgb, portraitMix);
        c = mix(fallback, c, loaded);
        // 会动的雾：很淡的一层，贴着山腰慢慢横飘
        vec2 at = mix(vUv * landFit.xy + landFit.zw, vUv * portFit.xy + portFit.zw, portraitMix);
        vec2 q = at * vec2(4.2, 2.6) + vec2(time * .012, 0.);
        float mist = field(q + field(q * 1.7) * .6);
        float band = smoothstep(.36, .425, at.y) * (1. - smoothstep(.45, .57, at.y));
        c = mix(c, vec3(.2, .3, .34), mist * band * .09);
        gl_FragColor = vec4(c, amount);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material);
  mesh.renderOrder = -10;
  mesh.frustumCulled = false;
  scene.add(mesh);

  const textures = [];
  const load = (plate) => new Promise((resolve) => {
    loader.load(plate.url, (image) => {
      image.colorSpace = T.SRGBColorSpace;
      image.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      textures.push(image);
      resolve(image);
    }, undefined, (error) => {
      console.warn('背景画板没能载入：' + plate.url, error);
      resolve(null);
    });
  });
  const ready = Promise.all([load(PLATES.landscape), load(PLATES.portrait)]).then(([landscape, portrait]) => {
    uniforms.landscape.value = landscape;
    uniforms.portrait.value = portrait;
    uniforms.loaded.value = landscape && portrait ? 1 : 0;
  });

  // 光尘：围着太阳的暖色小点，慢慢飘、轻轻闪
  const rng = random(4242);
  const home = Array.from({ length: DUST }, () => ({
    x: (rng() - .5) * 1.5, y: (rng() - .5) * .9, depth: 19.5 + rng() * 3.5,
    phase: rng() * TAU, speed: .25 + rng() * .5,
  }));
  const dustGeometry = new T.BufferGeometry();
  const dustPosition = new Float32Array(DUST * 3), dustColor = new Float32Array(DUST * 3);
  dustGeometry.setAttribute('position', new T.BufferAttribute(dustPosition, 3));
  dustGeometry.setAttribute('color', new T.BufferAttribute(dustColor, 3));
  const dust = new T.Points(dustGeometry, new T.PointsMaterial({
    map, size: .045, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false,
  }));
  dust.frustumCulled = false;
  dust.renderOrder = -2.5;
  scene.add(dust);

  const forward = V(), point = V(), warm = new T.Color(0xffdfae);
  const sun = { x: .71, y: .6, horizon: .5 };

  // 把画板摆到某台相机正前方。倒影那一遍用镜像相机来摆，摆完再换回来。
  function aim(cam) {
    const half = DISTANCE * Math.tan(cam.fov * Math.PI / 360);
    const w = 2 * half * cam.aspect, h = 2 * half;
    cam.getWorldDirection(forward);
    mesh.position.copy(cam.position).addScaledVector(forward, DISTANCE);
    mesh.quaternion.copy(cam.quaternion);
    mesh.scale.set(w, h, 1);
    mesh.updateMatrixWorld(true);
    // 画幅宽于高用横版画板，否则用竖版画板；两张是不同构图的画，硬切，不叠化。
    const portrait = cam.aspect < 1;
    const plate = portrait ? PLATES.portrait : PLATES.landscape;
    const crop = portrait ? uniforms.portFit.value : uniforms.landFit.value;
    const horizon = .5 - forward.y * DISTANCE / (h * Math.max(.001, Math.hypot(forward.x, forward.z)));
    fit(plate, cam, forward, horizon, crop);
    uniforms.portraitMix.value = portrait ? 1 : 0;
    // 只让主镜头更新光尘和湖面的参考点。
    if (cam === camera) {
      sun.x = (plate.sun[0] - crop.z) / crop.x;
      sun.y = (plate.sun[1] - crop.w) / crop.y;
      sun.horizon = horizon;
    }
  }

  return {
    ready,
    mesh,
    aim,
    sun,
    // 在主镜头的位置摆好之后调用
    update(time, amount = 1, again = 0) {
      aim(camera);
      uniforms.amount.value = amount;
      uniforms.time.value = time;
      uniforms.again.value = again;

      // 太阳在画面上的位置 → 光尘围着它
      const { x: sx, y: sy } = sun;
      for (let i = 0; i < DUST; i++) {
        const d = home[i];
        point.set(sx * 2 - 1 + (d.x + .012 * Math.sin(time * d.speed + d.phase)) * 2 / camera.aspect, sy * 2 - 1 + (d.y + .008 * Math.cos(time * d.speed * .8 + d.phase)) * 2, .5).unproject(camera);
        point.sub(camera.position).normalize();
        const k = Math.max(6, camera.position.z - d.depth) / Math.max(.01, point.dot(forward));
        dustPosition[i * 3] = camera.position.x + point.x * k;
        dustPosition[i * 3 + 1] = camera.position.y + point.y * k;
        dustPosition[i * 3 + 2] = camera.position.z + point.z * k;
        const glow = (.35 + .65 * Math.sin(time * d.speed * 2.3 + d.phase * 3) ** 2) * amount;
        dustColor[i * 3] = warm.r * glow;
        dustColor[i * 3 + 1] = warm.g * glow;
        dustColor[i * 3 + 2] = warm.b * glow;
      }
      dustGeometry.attributes.position.needsUpdate = true;
      dustGeometry.attributes.color.needsUpdate = true;
    },
    dispose() {
      scene.remove(mesh, dust);
      mesh.geometry.dispose();
      material.dispose();
      dustGeometry.dispose();
      dust.material.dispose();
      for (const image of textures) image.dispose();
    },
  };
}
