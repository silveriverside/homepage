// 把风画出来：湖面上几道会动的长笔触，阵风来时更亮、流得更快。种子以后乘的就是这些气流。
import * as T from 'three';
import { V, random } from '../../lib/geometry.js';

const COUNT = 7;

export function createWind(ctx, wind) {
  const { scene } = ctx;
  const rng = random(77);
  const group = new T.Group();
  const materials = [];
  for (let i = 0; i < COUNT; i++) {
    const length = 5 + rng() * 6, thick = .03 + rng() * .062;
    const material = new T.ShaderMaterial({
      transparent: true, depthWrite: false, depthTest: false, side: T.DoubleSide,
      uniforms: { flow: { value: 0 }, strength: { value: 0 }, seed: { value: rng() * 10 }, length: { value: length } },
      vertexShader: `varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `uniform float flow, strength, seed, length;
        varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          f = f * f * (3. - 2. * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
        }
        void main() {
          float ends = smoothstep(0., .3, vUv.x) * (1. - smoothstep(.55, 1., vUv.x));
          float body = 1. - pow(abs(vUv.y - .5) * 2., 2.);
          // 干笔：沿笔触方向有断有续，顺着风往前流
          float dry = smoothstep(.32, .62, noise(vec2(vUv.x * length * 1.6 - flow * 1.4 + seed, vUv.y * 2.5 + seed)));
          gl_FragColor = vec4(vec3(.72, .86, .9), ends * body * dry * strength);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new T.Mesh(new T.PlaneGeometry(length, thick), material);
    mesh.position.set(-1 + rng() * 9, .5 + rng() * 2.4, 13 + rng() * 9);
    mesh.rotation.y = -Math.atan2(wind.z, wind.x);   // 长边顺着风向
    mesh.rotation.z = (rng() - .5) * .12;
    mesh.renderOrder = 1.6;
    group.add(mesh);
    materials.push(material);
  }
  scene.add(group);

  let flow = 0, gustAt = -100, gustAmp = 0;
  return {
    gust(t0, strength) { gustAt = t0; gustAmp = strength; },
    update(t, dt) {
      const since = t - gustAt;
      const surge = since >= 0 ? since / .4 * Math.exp(1 - since / .4) * gustAmp : 0;   // 阵风：先冲一下再回落
      flow += dt * (.35 + 2.2 * surge) * ctx.motion;
      for (const material of materials) {
        material.uniforms.flow.value = flow;
        material.uniforms.strength.value = .048 + .205 * surge * ctx.motion;
      }
    },
    dispose() {
      scene.remove(group);
      for (const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
