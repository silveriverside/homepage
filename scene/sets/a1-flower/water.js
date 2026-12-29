// 湖面：一张 y=0 的大平面。倒影来自一台关于水面镜像的相机；反光按横向色块处理，不做镜子。
// 涟漪是几圈向外扩散的环（种子落水、访客落笔）。
import * as T from 'three';
import { V } from '../../lib/geometry.js';

const RIPPLES = 12;

const NOISE = `
float hash(vec2 p) {
  vec3 u = fract(p.xyx * vec3(.1031, .103, .0973));
  u += dot(u, u.yzx + 33.33);
  return fract((u.x + u.y) * u.z);
}
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
}`;

const FRAGMENT = NOISE + `
uniform sampler2D reflection;
uniform vec2 resolution;
uniform float time, horizon, sunX, sunGlow, raw;
uniform vec4 ripples[${RIPPLES}];
varying vec3 world;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  // 调试：?water=raw 时直接显示未加笔触的倒影，用来对位置
  if (raw > .5) {
    gl_FragColor = vec4(texture2D(reflection, vec2(uv.x, 1. - uv.y)).rgb, 1.);
    #include <colorspace_fragment>
    return;
  }
  vec3 view = normalize(cameraPosition - world);
  float graze = smoothstep(0., .5, view.y);     // 越贴着水面看，反光越强
  vec2 p = world.xz;

  // 水面的笔触：很扁的横向噪声
  vec2 w = p * vec2(.5, 2.4);
  float a = n(w + vec2(time * .1, 0.)) - .5;
  float b = n(w * 2.7 + vec2(-time * .15, time * .05)) - .5;
  float stroke = n(vec2(w.x * .33 + time * .04, w.y * 1.9) + a * 1.6) - .5;
  // 竖向扰动要小：倒影里是整座城堡，扰动太大就只剩灯的碎光，认不出建筑
  vec2 offset = vec2(stroke * .012 + b * .004, a * .009 + stroke * .007);

  // 涟漪：每圈一个向外走的环
  float ring = 0.;
  for (int i = 0; i < ${RIPPLES}; i++) {
    vec4 r = ripples[i];
    float age = time - r.z;
    if (age > 0. && age < 7. && r.w > 0.) {
      vec2 d = p - r.xy;
      float dist = length(d);
      float front = age * 1.1;
      float band = exp(-pow((dist - front) * 1.5, 2.));
      float wave = sin((dist - front) * 8.) * band * exp(-age * .5) * r.w;
      ring += wave;
      offset += d / max(dist, .001) * wave * .022;
    }
  }

  // 倒影：横向拖几笔，再把明度收成几档
  vec2 suv = clamp(vec2(uv.x, 1. - uv.y) + offset * (.45 + graze), .001, .999);
  vec3 ref = texture2D(reflection, suv).rgb * .5
           + texture2D(reflection, suv + vec2(.006, 0.)).rgb * .25
           + texture2D(reflection, suv - vec2(.006, 0.)).rgb * .25;
  ref = mix(ref, floor(ref * 6. + .5) / 6., .3);
  vec3 deep = mix(vec3(.012, .05, .078), vec3(.004, .02, .04), graze);
  vec3 col = mix(deep, ref, .64 - .2 * graze);
  col *= .9 + .2 * stroke;

  // 落日在水面拖出的暖色光带
  float below = clamp((horizon - uv.y) * 4., 0., 1.);
  float path = exp(-pow((uv.x - sunX) * 9., 2.)) * below * sunGlow;
  col += vec3(.98, .66, .3) * path * (.1 + 1.5 * smoothstep(.28, .46, stroke + b * .4));

  // 涟漪的亮边
  col += (vec3(.22, .42, .47) + vec3(.9, .7, .4) * path) * max(ring, 0.) * .9;
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;

export function createWater(ctx, { backdrop, castle }) {
  const { scene, camera, renderer } = ctx;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const target = new T.WebGLRenderTarget(1, 1, { type: hdr ? T.HalfFloatType : T.UnsignedByteType });
  const twin = camera.clone();
  const size = new T.Vector2(), forward = V(), probe = V();
  const ripples = Array.from({ length: RIPPLES }, () => new T.Vector4(0, 0, -100, 0));
  let next = 0;
  const uniforms = {
    reflection: { value: target.texture },
    resolution: { value: size },
    time: { value: 0 },
    horizon: { value: 0.5 },
    sunX: { value: 0.7 },
    sunGlow: { value: 1 },
    raw: { value: new URLSearchParams(location.search).get('water') === 'raw' ? 1 : 0 },
    ripples: { value: ripples },
  };
  const material = new T.ShaderMaterial({
    uniforms, transparent: true,
    vertexShader: `varying vec3 world;
      void main() {
        vec4 pos = modelMatrix * vec4(position, 1.);
        world = pos.xyz;
        gl_Position = projectionMatrix * viewMatrix * pos;
      }`,
    fragmentShader: FRAGMENT,
  });
  const surface = new T.Mesh(new T.PlaneGeometry(400, 430), material);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(0, 0, -185);   // z 从 -400 到 30：一直铺到地平线
  surface.renderOrder = -2;     // 画在背景画板之后、绒球之前
  scene.add(surface);

  return {
    surface,
    // 在水面上点一下：x、z 是世界坐标，strength 是涟漪的强弱
    drop(x, z, strength = 1) {
      ripples[next].set(x, z, uniforms.time.value, strength);
      next = (next + 1) % RIPPLES;
    },
    // 在主画面渲染之前调用：先从镜像相机画一遍倒影
    render(time) {
      uniforms.time.value = time;
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.ceil(size.x * .6)), h = Math.max(2, Math.ceil(size.y * .6));
      if (target.width !== w || target.height !== h) target.setSize(w, h);

      // 地平线和落日在画面上的位置
      camera.getWorldDirection(forward);
      probe.set(camera.position.x + forward.x * 1e4, camera.position.y, camera.position.z + forward.z * 1e4).project(camera);
      uniforms.horizon.value = probe.y * .5 + .5;
      const sun = backdrop.sunScreen(camera, probe);
      uniforms.sunX.value = sun.x;
      uniforms.sunGlow.value = sun.front ? 1 : 0;

      // 镜像相机：位置与视线关于水面翻转，画面上下颠倒
      twin.copy(camera);
      twin.position.set(camera.position.x, -camera.position.y, camera.position.z);
      forward.y *= -1;
      twin.up.set(0, 1, 0);
      twin.lookAt(forward.add(twin.position));
      twin.updateMatrixWorld(true);
      backdrop.aim(twin);
      surface.visible = false;
      castle.group.visible = true;
      renderer.setRenderTarget(target);
      renderer.render(scene, twin);
      renderer.setRenderTarget(null);
      surface.visible = true;
      castle.group.visible = false;
      backdrop.aim(camera);
    },
    dispose() {
      scene.remove(surface);
      surface.geometry.dispose();
      material.dispose();
      target.dispose();
    },
  };
}
