import * as THREE from 'three';

// 程序化天空：渐变 + 太阳盘 / 光晕 + 动态云层 + 地平线雾。
// 背景不用静态贴图（docs/世界骨架方案.md 1.8 第 5 条），所有颜色由 rig 驱动。
export function buildSky(scene) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uSun: { value: new THREE.Vector3(0.12, 0.2, -1).normalize() },
      uTop: { value: new THREE.Color(0x2f5f9e) },
      uHorizon: { value: new THREE.Color(0xf0d9b8) },
      uSunCol: { value: new THREE.Color(0xfff1d0) },
      uFogColor: { value: new THREE.Color(0xc9d6e6) },
      uFogSunColor: { value: new THREE.Color(0xf3d7b0) },
      uCloudColor: { value: new THREE.Color(0xffffff) },
      uCloudShade: { value: new THREE.Color(0x8d97ab) },
      uCloud: { value: 0.4 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uSun;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uSunCol;
      uniform vec3 uFogColor;
      uniform vec3 uFogSunColor;
      uniform vec3 uCloudColor;
      uniform vec3 uCloudShade;
      uniform float uCloud;
      uniform float uTime;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
      }
      float fbm(vec2 p) {
        float a = 0.5;
        float s = 0.0;
        for (int i = 0; i < 4; i++) {
          s += a * noise(p);
          p = p * 2.03 + vec2(17.0, 9.0);
          a *= 0.5;
        }
        return s;
      }

      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y * 1.6 + 0.08, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.55));
        float s = max(dot(d, normalize(uSun)), 0.0);

        // 云层：把视线投到一个虚拟平面上，随时间漂移
        vec2 cp = d.xz / (max(d.y, 0.0) + 0.12) * 1.4 + vec2(uTime * 0.012, uTime * 0.004);
        float n = fbm(cp);
        float cov = smoothstep(1.0 - uCloud, 1.0 - uCloud + 0.35, n) * smoothstep(0.02, 0.22, d.y);
        vec3 cloudCol = mix(uCloudShade, uCloudColor, (0.55 + 0.45 * pow(s, 3.0)) * (0.6 + 0.4 * n));
        col = mix(col, cloudCol, cov * 0.85);

        col += uSunCol * (pow(s, 900.0) * 6.0 + pow(s, 24.0) * 0.35) * (1.0 - cov * 0.7);

        // 地平线雾和地形的雾接上，远景才连成一片
        vec3 haze = mix(uFogColor, uFogSunColor, pow(s, 8.0));
        col = mix(col, haze, smoothstep(0.10, -0.02, d.y) * 0.9);

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), mat);
  dome.frustumCulled = false;
  scene.add(dome);
  return dome;
}
