// A1 的背景：一张厚涂背景画板（横、竖各一张），正对镜头、铺满视野；上面叠一层很淡的雾和几点光尘。
// 画板的来源、提示词与版权说明见 plates/README.md。
// 画板放在很远的地方，只随镜头朝向移动，不随镜头位置漂移——镜像相机往下挪的那一点不会让它错位。
import * as T from 'three';
import { V, TAU, random } from '../../lib/geometry.js';

const DISTANCE = 200;    // 画板离镜头多远
const DUST = 64;

// sun：太阳在图上的位置（从左、从下）；screen：太阳在画面上的位置（从左、从下）。画板被裁切时以它为锚点。
const PLATES = {
  landscape: { url: new URL('./plates/landscape.jpg', import.meta.url).href, aspect: 16 / 9, sun: [0.71, 0.6], screen: [0.71, 0.6] },
  portrait: { url: new URL('./plates/portrait.jpg', import.meta.url).href, aspect: 9 / 16, sun: [0.74, 0.62], screen: [0.8, 0.62] },
};

// 画板铺满画幅：画幅比图宽就裁上下，比图窄就裁左右，并让太阳留在画面上同一个位置。
function fit(plate, quadAspect, out) {
  let su = 1, sv = 1, ou = 0, ov = 0;
  if (quadAspect >= plate.aspect) {
    sv = plate.aspect / quadAspect;
    ov = (1 - sv) / 2;
  } else {
    su = quadAspect / plate.aspect;
    ou = Math.min(1 - su, Math.max(0, plate.sun[0] - plate.screen[0] * su));
  }
  return out.set(su, sv, ou, ov);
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
    clippingPlanes: [new T.Plane(new T.Vector3(0, 1, 0), 0)],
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
        vec2 q = vUv * vec2(4.2, 2.6) + vec2(time * .012, 0.);
        float mist = field(q + field(q * 1.7) * .6);
        float band = smoothstep(.5, .56, vUv.y) * (1. - smoothstep(.62, .7, vUv.y));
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

  const forward = V(), point = V(), sunPoint = V(), warm = new T.Color(0xffdfae);
  let sunDirection = null;
  let mix = 0;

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
    mix = cam.aspect < 1 ? 1 : 0;
    fit(PLATES.landscape, w / h, uniforms.landFit.value);
    fit(PLATES.portrait, w / h, uniforms.portFit.value);
    uniforms.portraitMix.value = mix;
  }

  // 落日在这台相机的画面上的位置（从左、从下），以及它是否在镜头前方
  function sunScreen(cam, scratch) {
    if (!sunDirection) {
      const plate = mix ? PLATES.portrait : PLATES.landscape;
      sunPoint.set((plate.sun[0] - .5) * mesh.scale.x, (plate.sun[1] - .5) * mesh.scale.y, 0).applyMatrix4(mesh.matrixWorld);
      sunDirection = sunPoint.sub(cam.position).normalize();
    }
    scratch.copy(sunDirection).multiplyScalar(1e5).add(cam.position);
    const front = scratch.clone().sub(cam.position).dot(forward) > 0;
    scratch.project(cam);
    return { x: scratch.x * .5 + .5, y: scratch.y * .5 + .5, front };
  }

  return {
    ready,
    aim,
    sunScreen,
    // 在主镜头的位置摆好之后调用
    update(time, amount = 1, again = 0) {
      aim(camera);
      uniforms.amount.value = amount;
      uniforms.time.value = time;
      uniforms.again.value = again;

      // 太阳在画面上的位置 → 光尘围着它
      const sx = PLATES.landscape.screen[0] * (1 - mix) + PLATES.portrait.screen[0] * mix;
      const sy = PLATES.landscape.screen[1] * (1 - mix) + PLATES.portrait.screen[1] * mix;
      for (let i = 0; i < DUST; i++) {
        const d = home[i];
        point.set(sx * 2 - 1 + (d.x + .012 * Math.sin(time * d.speed + d.phase)) * 2 / camera.aspect, sy * 2 - 1 + (d.y + .008 * Math.cos(time * d.speed * .8 + d.phase)) * 2, .5).unproject(camera);
        point.sub(camera.position).normalize();
        const k = (d.depth - camera.position.z) / point.z;
        dustPosition[i * 3] = camera.position.x + point.x * k;
        dustPosition[i * 3 + 1] = camera.position.y + point.y * k;
        dustPosition[i * 3 + 2] = d.depth;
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
