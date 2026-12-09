import * as THREE from 'three';

// 高度雾 + 距离雾，带太阳方向的偏暖（docs/世界骨架方案.md 2.2「大气」）。
// 所有不透明材质共用同一组 uniform，rig 一改全场跟着变。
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

function patch(shader) {
  Object.assign(shader.uniforms, this);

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

  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      /* glsl */ `#include <common>
      varying vec3 vAtmWorld;
      uniform vec3 uFogColor;
      uniform vec3 uFogSunColor;
      uniform vec3 uSunDir;
      uniform float uFogDensity;
      uniform float uFogHeight;
      uniform float uFogFalloff;`,
    )
    .replace(
      '#include <fog_fragment>',
      /* glsl */ `{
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
      }`,
    );
}

export function applyAtmosphere(material, atm) {
  material.onBeforeCompile = patch.bind(atm);
  material.needsUpdate = true;
}
