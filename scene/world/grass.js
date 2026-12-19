import * as THREE from 'three';
import { TERRAIN_GLSL } from './terrain.js?v=20261219-2';
import { WIND_GLSL } from './wind.js?v=20261219-2';
import { ATMOSPHERE_PARS, ATMOSPHERE_APPLY, GROUND_NOISE_PARS } from '../render/atmosphere.js?v=20261219-2';

// 草：三圈实例化草叶跟着镜头走（近圈细密、远圈粗疏），再远交给地形着色。
// 草叶是真实几何（锥形收尖），不用透明贴图；风场与地形高度都在着色器里算。
// 预算按画质档给（quality.js 的 grass: [近, 中, 远]）。
// 每一圈的半径不超过 tile 的一半：超出的话铺不满，会露出方形的边。

const BLADE_POS = [-0.5, 0, 0.5, 0, -0.42, 0.4, 0.42, 0.4, -0.25, 0.75, 0.25, 0.75, 0, 1];
const BLADE_IDX = [0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4, 4, 5, 6];

// [tile, 半径, 叶宽, 叶高, 近处淡入起点, 近处淡入终点]
// 近处淡入：粗叶只在远处出现，镜头贴地时不至于被大叶片糊住
const RINGS = [
  [12, 6, 0.026, 0.34, -1, 0],
  [36, 18, 0.055, 0.5, 1.5, 5],
  [96, 48, 0.12, 0.7, 7, 15],
];

const VERT = /* glsl */ `
  #include <common>
  #include <shadowmap_pars_vertex>
  uniform float uTime;
  uniform vec3 uCamPos;
  uniform float uTile;
  uniform float uRadius;
  uniform float uBladeW;
  uniform float uBladeH;
  uniform vec2 uNear;
  attribute vec2 aOffset;
  attribute vec4 aRand;
  varying float vH;
  varying vec3 vNormalW;
  varying float vShade;
  varying vec2 vRoot;
  varying vec3 vAtmWorld;
  ${TERRAIN_GLSL}
  ${WIND_GLSL}
  void main() {
    // 草叶铺在跟着镜头走的方格上：取离镜头最近的那一份拷贝
    vec2 cell = uCamPos.xz;
    vec2 xz = aOffset + floor((cell - aOffset) / uTile + 0.5) * uTile;
    float dist = length(xz - cell);
    float fade = 1.0 - smoothstep(uRadius * 0.35, uRadius, dist);
    fade *= smoothstep(uNear.x, uNear.y, dist);
    float groundY = heightAt(xz);
    // 镜头升高后草退场（全景交给地形）
    fade *= 1.0 - smoothstep(22.0, 55.0, uCamPos.y - groundY);
    // 城堡里不长草
    vec2 cd = abs(xz - CASTLE_POS);
    fade *= step(13.5, max(cd.x, cd.y));

    float h = uBladeH * (0.55 + 0.9 * aRand.y) * fade;
    float w = uBladeW * (0.7 + 0.6 * aRand.z) * fade;

    float ang = aRand.x * 6.2831853;
    vec2 dir = vec2(cos(ang), sin(ang));
    vec2 toCam = normalize(cell - xz + 1e-4);
    vec2 side = normalize(mix(vec2(-dir.y, dir.x), vec2(-toCam.y, toCam.x), 0.65));

    float s;
    vec2 wv = windAt(xz, uTime, s);
    float bend = (0.2 + 0.6 * s) * (0.45 + 0.55 * aRand.w);
    float t = position.y;
    float curve = t * t;

    vec3 p;
    p.xz = xz + side * (position.x * w) + wv * (bend * curve * h) + dir * ((aRand.w - 0.5) * 0.35 * h * curve);
    p.y = groundY + h * t * (1.0 - 0.3 * bend * curve);

    vH = t;
    vRoot = xz;
    vAtmWorld = p;
    vNormalW = normalize(vec3(dir.x * 0.35, 1.0, dir.y * 0.35));
    vShade = 0.75 + 0.5 * aRand.z;

    vec4 worldPosition = vec4(p, 1.0);
    vec4 mvPosition = viewMatrix * worldPosition;
    vec3 transformedNormal = normalMatrix * vNormalW;
    #include <shadowmap_vertex>
    gl_Position = projectionMatrix * mvPosition;
  }`;

const FRAG = /* glsl */ `
  #include <common>
  // three 在 lights_pars_begin 里声明这个 uniform（按物体设值），这里自己先声明，阴影块才用得上
  uniform bool receiveShadow;
  #include <packing>
  #include <shadowmap_pars_fragment>
  #include <shadowmask_pars_fragment>
  uniform vec3 uSunColor;
  uniform vec3 uFillColor;
  uniform vec3 uFillDir;
  uniform vec3 uHemiSky;
  uniform vec3 uHemiGround;
  uniform vec3 uAmb;
  uniform vec3 uBase;
  uniform vec3 uTip;
  varying float vH;
  varying vec3 vNormalW;
  varying float vShade;
  varying vec2 vRoot;
  ${ATMOSPHERE_PARS}
  ${GROUND_NOISE_PARS}
  void main() {
    vec3 n = normalize(vNormalW);
    float shadow = getShadowMask();
    // 与地面的噪声同一套函数：草和露出来的地面一起明暗起伏
    vec3 albedo = mix(uBase, uTip, vH) * vShade * (0.78 + 0.5 * atmGroundNoise(vRoot));
    float ndl = max(dot(n, uSunDir), 0.0);
    float ndf = max(dot(n, uFillDir), 0.0);
    vec3 hemi = mix(uHemiGround, uHemiSky, 0.5 * n.y + 0.5);
    vec3 col = albedo * (uSunColor * ndl * shadow + uFillColor * ndf + hemi + uAmb) * RECIPROCAL_PI;
    // 逆光时叶片透亮
    vec3 v = normalize(cameraPosition - vAtmWorld);
    col += albedo * uSunColor * pow(max(dot(v, -uSunDir), 0.0), 3.0) * 0.25 * shadow * vH;
    // 根部压暗，草丛才有厚度；俯视时看不到根部，就不压了
    float root = mix(0.6, 1.0, smoothstep(0.0, 0.5, vH));
    col *= mix(root, 1.0, smoothstep(0.35, 0.8, v.y));
    gl_FragColor = vec4(col, 1.0);
    ${ATMOSPHERE_APPLY}
  }`;

function makeRing(count, tile, radius, bladeW, bladeH, near, atm, seed, shared) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos = new Float32Array((BLADE_POS.length / 2) * 3);
  for (let i = 0; i < BLADE_POS.length / 2; i++) {
    pos[i * 3] = BLADE_POS[i * 2];
    pos[i * 3 + 1] = BLADE_POS[i * 2 + 1];
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(BLADE_IDX);

  // 固定种子：同一位置每次打开都是同一片草
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const off = new Float32Array(count * 2);
  const rand = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    off[i * 2] = rnd() * tile;
    off[i * 2 + 1] = rnd() * tile;
    for (let k = 0; k < 4; k++) rand[i * 4 + k] = rnd();
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 2));
  geo.setAttribute('aRand', new THREE.InstancedBufferAttribute(rand, 4));
  geo.instanceCount = count;

  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights),
    ...atm,
    ...shared,
    uTile: { value: tile },
    uRadius: { value: radius },
    uBladeW: { value: bladeW },
    uBladeH: { value: bladeH },
    uNear: { value: new THREE.Vector2(near[0], near[1]) },
  };

  // 草叶两面都要看得见：镜头绕过去时背面不能被剔除
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT,
    fragmentShader: FRAG,
    uniforms,
    lights: true,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  return mesh;
}

export function buildGrass(scene, atm, tier) {
  // 三圈共用同一组光照 / 时间 uniform，rig 一改三圈一起变
  const shared = {
    uTime: { value: 0 },
    uCamPos: { value: new THREE.Vector3() },
    uSunColor: { value: new THREE.Color(1, 1, 1) },
    uFillColor: { value: new THREE.Color(0, 0, 0) },
    uFillDir: { value: new THREE.Vector3(0, 1, 0) },
    uHemiSky: { value: new THREE.Color(1, 1, 1) },
    uHemiGround: { value: new THREE.Color(1, 1, 1) },
    uAmb: { value: new THREE.Color(1, 1, 1) },
    uBase: { value: new THREE.Color(0x46652a) },
    uTip: { value: new THREE.Color(0xb0b466) },
  };
  const rings = RINGS.map(([tile, radius, w, h, n0, n1], i) =>
    makeRing(tier.grass[i], tile, radius, w, h, [n0, n1], atm, 12345 + i * 55555, shared),
  );
  for (const r of rings) scene.add(r);

  return {
    rings,
    uniforms: shared,
    triangles: tier.grass.reduce((a, b) => a + b, 0) * 5,
    update(camera, time) {
      shared.uTime.value = time;
      shared.uCamPos.value.copy(camera.position);
    },
  };
}
