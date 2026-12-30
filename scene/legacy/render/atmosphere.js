import * as THREE from 'three';

// 高度雾 + 距离雾，带太阳方向的偏暖（docs/世界骨架方案.md 2.2「大气」）。
// 所有不透明材质共用同一组 uniform，rig 一改全场跟着变。

export const ATMOSPHERE_PARS = /* glsl */ `
  varying vec3 vAtmWorld;
  uniform vec3 uFogColor;
  uniform vec3 uFogSunColor;
  uniform vec3 uSunDir;
  uniform float uFogDensity;
  uniform float uFogHeight;
  uniform float uFogFalloff;`;

export const ATMOSPHERE_APPLY = /* glsl */ `{
  vec3 atmV = vAtmWorld - cameraPosition;
  float atmD = length(atmV);
  vec3 atmDir = atmV / max(atmD, 1e-4);
  // 指数高度雾沿视线的解析积分
  float atmT = clamp(uFogFalloff * atmV.y, -10.0, 10.0);
  float atmInt = abs(atmT) > 1e-3 ? (1.0 - exp(-atmT)) / atmT : 1.0;
  float atmOd = uFogDensity * atmD * min(exp(-uFogFalloff * (cameraPosition.y - uFogHeight)), 4.0) * atmInt;
  float atmF = 1.0 - exp(-atmOd);
  float atmSun = pow(max(dot(atmDir, uSunDir), 0.0), 8.0);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uFogColor, uFogSunColor, atmSun), atmF);
}`;

export const GROUND_NOISE_PARS = /* glsl */ `
  float atmHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }
  float atmNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(atmHash(i), atmHash(i + vec2(1.0, 0.0)), u.x),
               mix(atmHash(i + vec2(0.0, 1.0)), atmHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // 地面与草共用：同一块地上长出来的草和露出来的土颜色一起起伏
  float atmGroundNoise(vec2 xz) {
    return atmNoise(xz * 0.35) * 0.6 + atmNoise(xz * 1.7) * 0.4;
  }`;

const GROUND_NOISE_APPLY = /* glsl */ `{
  diffuseColor.rgb *= 0.78 + 0.5 * atmGroundNoise(vAtmWorld.xz);
}`;

export function createAtmosphere() {
  return {
    uFogColor: { value: new THREE.Color(0xc9d6e6) },
    uFogSunColor: { value: new THREE.Color(0xf3d7b0) },
    uSunDir: { value: new THREE.Vector3(0, 1, 0) },
    uFogDensity: { value: 0.002 },
    uFogHeight: { value: 0 },
    uFogFalloff: { value: 0.03 },
  };
}

function patch(shader, atm, opts) {
  Object.assign(shader.uniforms, atm);

  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vAtmWorld;')
    .replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      {
        vec4 atmWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          atmWp = instanceMatrix * atmWp;
        #endif
        vAtmWorld = (modelMatrix * atmWp).xyz;
      }`,
    );

  let fs = shader.fragmentShader
    .replace('#include <common>', `#include <common>\n${ATMOSPHERE_PARS}${opts.groundNoise ? GROUND_NOISE_PARS : ''}`)
    .replace('#include <fog_fragment>', ATMOSPHERE_APPLY);
  if (opts.groundNoise) fs = fs.replace('#include <color_fragment>', `#include <color_fragment>\n${GROUND_NOISE_APPLY}`);
  shader.fragmentShader = fs;
}

export function applyAtmosphere(material, atm, opts = {}) {
  material.onBeforeCompile = (shader) => patch(shader, atm, opts);
  material.customProgramCacheKey = () => `atm${opts.groundNoise ? '-ground' : ''}`;
  material.needsUpdate = true;
}
