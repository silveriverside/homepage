import * as THREE from 'three';

// 一组可以沿旅程插值的光照参数（docs/世界骨架方案.md 2.3）。
// 太阳方向、天空、雾、曝光都在这里，不写死在灯光上。
export const PRESETS = {
  // 花园清晨：太阳低角度逆光，从后山方向来
  // 太阳远亮于天光：低角度下地面受光很弱，影子全靠这个比例才读得出来
  // 仰角 19° 左右：再低的话后山（300 米外、70 米高）会把整片草地罩进影子里
  garden: {
    sunDir: [0.35, 0.36, -1],
    sunColor: 0xffe6c4, sunIntensity: 7.5,
    fillColor: 0xbcd4ff, fillIntensity: 0.55,
    hemiSky: 0xcfe2ff, hemiGround: 0x5b6b45, hemiIntensity: 1.3,
    ambient: 0.12,
    skyTop: 0x2f5f9e, skyHorizon: 0xf0d9b8, skySun: 0xfff1d0,
    cloud: 0.42, cloudColor: 0xffffff, cloudShade: 0x8d97ab,
    fogColor: 0xc9d6e6, fogSunColor: 0xf3d7b0, fogDensity: 0.0022, fogHeight: 0, fogFalloff: 0.03,
    exposure: 1.0, bloom: 0.35, saturation: 1.0, contrast: 1.0, tint: 0xffffff,
    vignette: 0.35, grain: 0.022,
  },
  // 城堡内：墙挡住太阳，只剩窗光和一点天光
  interior: {
    sunDir: [0.35, 0.36, -1],
    sunColor: 0xffe6c4, sunIntensity: 4.0,
    fillColor: 0xbcd4ff, fillIntensity: 0.5,
    hemiSky: 0x9fb2d0, hemiGround: 0x3a342c, hemiIntensity: 1.1,
    ambient: 0.3,
    skyTop: 0x1a2740, skyHorizon: 0x6b6f7a, skySun: 0xfff1d0,
    cloud: 0.2, cloudColor: 0xcfd6e2, cloudShade: 0x4a4f5c,
    fogColor: 0x3a3a40, fogSunColor: 0x5a4a3a, fogDensity: 0.0006, fogHeight: 0, fogFalloff: 0.02,
    exposure: 1.9, bloom: 0.5, saturation: 0.85, contrast: 1.05, tint: 0xfff4e6,
    vignette: 0.5, grain: 0.032,
  },
  // 白光：太阳正对镜头，曝光冲到过曝
  whiteout: {
    sunDir: [0.0, 0.35, -1],
    sunColor: 0xffffff, sunIntensity: 12.0,
    fillColor: 0xffffff, fillIntensity: 1.5,
    hemiSky: 0xffffff, hemiGround: 0xd8d8d8, hemiIntensity: 2.5,
    ambient: 0.6,
    skyTop: 0xffffff, skyHorizon: 0xffffff, skySun: 0xffffff,
    cloud: 0.1, cloudColor: 0xffffff, cloudShade: 0xf0f0f0,
    fogColor: 0xffffff, fogSunColor: 0xffffff, fogDensity: 0.004, fogHeight: 0, fogFalloff: 0.01,
    exposure: 2.2, bloom: 1.2, saturation: 0.6, contrast: 0.95, tint: 0xffffff,
    vignette: 0.1, grain: 0.015,
  },
  // 后山日出：太阳抬高、偏暖
  sunrise: {
    sunDir: [0.25, 0.32, -1],
    sunColor: 0xffd2a0, sunIntensity: 8.0,
    fillColor: 0xc4d8ff, fillIntensity: 0.45,
    hemiSky: 0xd6e6ff, hemiGround: 0x6b6a4a, hemiIntensity: 1.3,
    ambient: 0.12,
    skyTop: 0x3b78c4, skyHorizon: 0xffc890, skySun: 0xffe2b0,
    cloud: 0.5, cloudColor: 0xfff2e0, cloudShade: 0x9a8f96,
    fogColor: 0xe6d9c8, fogSunColor: 0xffcf9a, fogDensity: 0.0016, fogHeight: 0, fogFalloff: 0.03,
    exposure: 1.05, bloom: 0.45, saturation: 1.05, contrast: 1.0, tint: 0xfff2e0,
    vignette: 0.3, grain: 0.022,
  },
};

const NUM_KEYS = [
  'sunIntensity', 'fillIntensity', 'hemiIntensity', 'ambient', 'cloud',
  'fogDensity', 'fogHeight', 'fogFalloff', 'exposure', 'bloom',
  'saturation', 'contrast', 'vignette', 'grain',
];
const COLOR_KEYS = [
  'sunColor', 'fillColor', 'hemiSky', 'hemiGround', 'skyTop', 'skyHorizon', 'skySun',
  'cloudColor', 'cloudShade', 'fogColor', 'fogSunColor', 'tint',
];

export function lerpRig(a, b, k) {
  const out = {};
  for (const key of NUM_KEYS) out[key] = THREE.MathUtils.lerp(a[key], b[key], k);
  for (const key of COLOR_KEYS) out[key] = new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), k).getHex();
  out.sunDir = [
    THREE.MathUtils.lerp(a.sunDir[0], b.sunDir[0], k),
    THREE.MathUtils.lerp(a.sunDir[1], b.sunDir[1], k),
    THREE.MathUtils.lerp(a.sunDir[2], b.sunDir[2], k),
  ];
  return out;
}

// ctx: { sun, fill, hemi, ambient, sunDir, sky, atm, renderer, pipeline, grass }
export function applyRig(rig, ctx) {
  ctx.sunDir.set(rig.sunDir[0], rig.sunDir[1], rig.sunDir[2]).normalize();

  ctx.sun.color.set(rig.sunColor);
  ctx.sun.intensity = rig.sunIntensity;
  ctx.fill.color.set(rig.fillColor);
  ctx.fill.intensity = rig.fillIntensity;
  ctx.hemi.color.set(rig.hemiSky);
  ctx.hemi.groundColor.set(rig.hemiGround);
  ctx.hemi.intensity = rig.hemiIntensity;
  ctx.ambient.intensity = rig.ambient;

  const sky = ctx.sky.material.uniforms;
  sky.uSun.value.copy(ctx.sunDir);
  sky.uTop.value.set(rig.skyTop);
  sky.uHorizon.value.set(rig.skyHorizon);
  sky.uSunCol.value.set(rig.skySun);
  sky.uCloud.value = rig.cloud;
  sky.uCloudColor.value.set(rig.cloudColor);
  sky.uCloudShade.value.set(rig.cloudShade);
  sky.uFogColor.value.set(rig.fogColor);
  sky.uFogSunColor.value.set(rig.fogSunColor);

  const atm = ctx.atm;
  atm.uFogColor.value.set(rig.fogColor);
  atm.uFogSunColor.value.set(rig.fogSunColor);
  atm.uFogDensity.value = rig.fogDensity;
  atm.uFogHeight.value = rig.fogHeight;
  atm.uFogFalloff.value = rig.fogFalloff;
  atm.uSunDir.value.copy(ctx.sunDir);

  ctx.renderer.toneMappingExposure = rig.exposure;
  ctx.pipeline.setGrade(rig);

  if (ctx.grass) {
    // 草是自写着色器：把同一套灯光换算成它用的 irradiance（与 three 的 Lambert 口径一致）
    const u = ctx.grass.uniforms;
    u.uSunColor.value.copy(ctx.sun.color).multiplyScalar(ctx.sun.intensity);
    u.uFillColor.value.copy(ctx.fill.color).multiplyScalar(ctx.fill.intensity);
    u.uFillDir.value.copy(ctx.fill.position).normalize();
    u.uHemiSky.value.copy(ctx.hemi.color).multiplyScalar(ctx.hemi.intensity);
    u.uHemiGround.value.copy(ctx.hemi.groundColor).multiplyScalar(ctx.hemi.intensity);
    u.uAmb.value.copy(ctx.ambient.color).multiplyScalar(ctx.ambient.intensity);
  }
}
