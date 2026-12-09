import * as THREE from 'three';

// 后期链骨架：HDR 主目标（MSAA）→ bloom → ACES → 调色 / 暗角 / 颗粒 → sRGB。
// 景深（微距段）留到蒲公英那一阶段接深度纹理，docs/世界骨架方案.md 2.2。

const VS = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }`;

const PREFILTER_FS = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  uniform float uThreshold;
  varying vec2 vUv;
  vec3 pre(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    float knee = uThreshold * 0.5;
    float soft = clamp(br - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    return c * max(soft, br - uThreshold) / max(br, 1e-4);
  }
  void main() {
    vec3 c = pre(texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb);
    c += pre(texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb);
    c += pre(texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb);
    c += pre(texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb);
    gl_FragColor = vec4(c * 0.25, 1.0);
  }`;

const DOWN_FS = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
    c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
    gl_FragColor = vec4(c * 0.125, 1.0);
  }`;

const UP_FS = /* glsl */ `
  uniform sampler2D tSrc;
  uniform vec2 uTexel;
  varying vec2 vUv;
  void main() {
    vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2( 1.0, 0.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2(0.0, -1.0)).rgb;
    c += texture2D(tSrc, vUv + uTexel * vec2(0.0,  1.0)).rgb;
    gl_FragColor = vec4(c * 0.25, 1.0);
  }`;

const COMPOSITE_FS = /* glsl */ `
  uniform sampler2D tScene;
  uniform sampler2D tBloom;
  uniform vec2 uResolution;
  uniform float uBloom;
  uniform float uSaturation;
  uniform float uContrast;
  uniform vec3 uTint;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uTime;
  varying vec2 vUv;
  void main() {
    vec3 col = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // 以下都在显示空间里做
    vec3 c = gl_FragColor.rgb;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSaturation);
    c = (c - 0.5) * uContrast + 0.5;
    c *= uTint;
    vec2 q = vUv - 0.5;
    c *= mix(1.0 - uVignette, 1.0, smoothstep(0.85, 0.25, length(q * vec2(1.0, 0.9))));
    float n = fract(sin(dot(vUv * uResolution + uTime * 61.0, vec2(12.9898, 78.233))) * 43758.5453);
    c += (n - 0.5) * uGrain;
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

function pass(fs, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: fs,
    uniforms,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    ...extra,
  });
}

export function createPipeline(renderer, tier) {
  const gl = renderer.getContext();
  const hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const quad = new THREE.Mesh(geo, null);
  quad.frustumCulled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const sceneRT = new THREE.WebGLRenderTarget(4, 4, {
    type,
    samples: Math.min(tier.msaa, gl.getParameter(gl.MAX_SAMPLES) || 0),
    depthBuffer: true,
  });
  const bloom = [];
  for (let i = 0; i < tier.bloomLevels; i++) {
    bloom.push(new THREE.WebGLRenderTarget(2, 2, { type, depthBuffer: false }));
  }

  const prefilter = pass(PREFILTER_FS, {
    tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1.0 },
  });
  const down = pass(DOWN_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
  const up = pass(UP_FS, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } }, {
    blending: THREE.AdditiveBlending,
  });
  const composite = pass(COMPOSITE_FS, {
    tScene: { value: null },
    tBloom: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uBloom: { value: 0 },
    uSaturation: { value: 1 },
    uContrast: { value: 1 },
    uTint: { value: new THREE.Color(0xffffff) },
    uVignette: { value: 0 },
    uGrain: { value: 0 },
    uTime: { value: 0 },
  }, { toneMapped: true });

  let clock = 0;

  return {
    hdr,
    sceneRT,
    bloom,

    setSize(w, h) {
      const pr = renderer.getPixelRatio();
      const W = Math.max(2, Math.floor(w * pr));
      const H = Math.max(2, Math.floor(h * pr));
      sceneRT.setSize(W, H);
      bloom.forEach((rt, i) => rt.setSize(Math.max(2, W >> (i + 1)), Math.max(2, H >> (i + 1))));
      composite.uniforms.uResolution.value.set(W, H);
    },

    setGrade(rig) {
      composite.uniforms.uBloom.value = rig.bloom / bloom.length;
      composite.uniforms.uSaturation.value = rig.saturation;
      composite.uniforms.uContrast.value = rig.contrast;
      composite.uniforms.uTint.value.set(rig.tint);
      composite.uniforms.uVignette.value = rig.vignette;
      composite.uniforms.uGrain.value = rig.grain;
    },

    render(scene, camera, dt = 0) {
      clock += dt;
      renderer.setRenderTarget(sceneRT);
      renderer.autoClear = true;
      renderer.render(scene, camera);

      renderer.autoClear = false;
      let src = sceneRT.texture;
      let sw = sceneRT.width;
      let sh = sceneRT.height;
      for (let i = 0; i < bloom.length; i++) {
        const mat = i === 0 ? prefilter : down;
        mat.uniforms.tSrc.value = src;
        mat.uniforms.uTexel.value.set(1 / sw, 1 / sh);
        quad.material = mat;
        renderer.setRenderTarget(bloom[i]);
        renderer.render(quad, cam);
        src = bloom[i].texture;
        sw = bloom[i].width;
        sh = bloom[i].height;
      }
      for (let i = bloom.length - 1; i > 0; i--) {
        up.uniforms.tSrc.value = bloom[i].texture;
        up.uniforms.uTexel.value.set(1 / bloom[i].width, 1 / bloom[i].height);
        quad.material = up;
        renderer.setRenderTarget(bloom[i - 1]);
        renderer.render(quad, cam);
      }

      composite.uniforms.tScene.value = sceneRT.texture;
      composite.uniforms.tBloom.value = bloom[0].texture;
      composite.uniforms.uTime.value = clock;
      quad.material = composite;
      renderer.setRenderTarget(null);
      renderer.render(quad, cam);
      renderer.autoClear = true;
    },
  };
}
