// 湖面：一张 y=0 的大平面。倒影来自一台关于水面镜像的相机；反光按横向色块处理，不做镜子。
// 波纹来自一张二维浅水波网格（waves.js）。波叠到阈值后，水面隆起成能包住整座城堡的水体：
// 顶部先破，水脚向外奔，水退后城堡留在原地。大浪的做法来自澄 lake.js 的 surgeAt（codex/cheng-tide @ c6e2a25）。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { basin, cells } from './waves.js';

const NOISE = `
float hash(vec2 p) {
  vec3 u = fract(p.xyx * vec3(.1031, .103, .0973));
  u += dot(u, u.yzx + 33.33);
  return fract((u.x + u.y) * u.z);
}
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1)), hash(i + 1.), f.x), f.y);
}
float fbm(vec2 p) {
  return .52 * n(p) + .26 * n(p * 2.11) + .13 * n(p * 4.33) + .065 * n(p * 8.82) + .03 * n(p * 17.84);
}`;

const SURFACE = NOISE + `
vec3 surgeAt(vec3 pos, float t, float time, float bias, vec2 home) {
  vec2 p = pos.xz;
  float rise = smoothstep(.0, 2.09, t), fall = smoothstep(2.41, 4.44, t);
  float surge = rise * (1. - fall * fall);
  vec2 q = p - home - vec2(bias * (1. - .87 * rise) - .4, -1.1);
  float eddy = fbm(q * .35 - time * vec2(.42, .18)) - .48;
  float radius = length(q / vec2(1., .82));
  float edge = radius + 1.93 * eddy + .42 * sin(q.x * 1.7 + t * 2.) + .26 * cos(q.y * 3. + q.x);
  // 高处的水先向外甩成一圈薄唇，背风侧先破。合浪的重心也决定破口的位置。
  vec2 dir = q / max(.1, length(q));
  float lean = clamp(.29 * bias - .32, -.82, .62);
  float angle = atan(dir.y, dir.x + .00001);
  float sheet = 5.1 + rise * 4.7 + fall * 5.2;
  float fringe = sin(5. * angle + 1.4 * t) + .42 * cos(9. * angle - .8 * t) + 1.24 * eddy;
  float crest = exp(-pow(abs((edge - sheet + 2.) * 1.17), 2.));
  float crown = 1. - smoothstep(.39 * sheet, sheet + 2.77, edge);
  float tear = smoothstep(2.36, 3.89, t + lean * q.x * .14 + .54 * eddy + .11 * fringe);
  float low = exp(-abs(edge - (sheet + 1.14)) * .81);
  float skirt = low * (1.13 + fringe * .45);
  float wall = surge * (1. - tear * .82) * (crown * (13.18 + eddy * 2.8 + .34 * q.x * lean)
    + crest * (2.94 + 1.7 * fringe) * smoothstep(0., .98, rise));
  pos.xz += surge * dir * crest * (1.22 + .4 * fringe);
  pos.x += wall * lean * .21;
  pos.z += wall * .117;
  pos.y += wall + skirt * surge * 1.87;
  return pos;
}`;

const VERTEX = SURFACE + `
uniform sampler2D field;
uniform float emergence, time, bias;
uniform vec2 home;
varying vec3 world;
void main() {
  vec4 pos = modelMatrix * vec4(position, 1.);
  vec2 p = pos.xz;
  float t = emergence;
  vec2 coord = (p - home - vec2(0., 12.)) * 3. / 97. + .5;
  float ripple = texture2D(field, coord).r - 128. / 255.;
  pos.xyz = surgeAt(pos.xyz, t, time, bias, home);
  float radius = length((p - home - vec2(-.4, -1.1)) / vec2(1., .82));
  float wake = radius - 8. - max(0., t - 3.3) * 5.;
  float ring = smoothstep(3.3, 4.4, t) * (1. - smoothstep(4.5, 6.5, t));
  pos.y += ripple * .37 + ring * sin(wake * 2.) * exp(-abs(wake) * .31) * .74;
  world = pos.xyz;
  gl_Position = projectionMatrix * viewMatrix * pos;
}`;

const FRAGMENT = NOISE + `
varying vec3 world;
uniform sampler2D reflection, through, field;
uniform vec2 resolution, home;
uniform float time, horizon, sunX, sunGlow, emergence, raw;
void main() {
  vec2 uv = gl_FragCoord.xy / resolution;
  // 调试：?water=raw 时直接显示未加笔触的倒影，用来对位置
  if (raw > .5) {
    gl_FragColor = vec4(texture2D(reflection, vec2(uv.x, 1. - uv.y)).rgb, 1.);
    #include <colorspace_fragment>
    return;
  }
  vec2 p = world.xz;
  vec3 view = normalize(cameraPosition - world);
  float graze = smoothstep(0., .54, view.y);
  // 水面的笔触：很扁的横向噪声
  vec2 w = p * vec2(1.6, 4.8);
  float a = n(w * .66 + time * .29) - .5;
  float b = n(w * 2.01 + vec2(time * .32, -time * .68) + a) - .5;
  float c = n(w * 6.3 + vec2(.1, time * .71) + a * 3.) - .5;
  float swipe = n(vec2(w.x * .31 + time * .37, w.y * 1.7) + a * 2.) - .5;
  // 竖向扰动要小：倒影里是整座城堡，扰动太大就只剩灯的碎光，认不出建筑
  // 笔触要少而宽：扰动一大，倒影就碎成一团糊。
  // 远处的笔触在画面上被压成极细的线，镜头一动就闪：随距离淡出，远处只留平滑的反光。
  float near = 1. - smoothstep(18., 80., distance(cameraPosition, world));
  vec2 offset = vec2(swipe * .008 + b * .002, a * .006 + swipe * .004 + b * .002) * mix(.3, 1., near);
  // 波纹网格：高度与两个方向的坡度
  vec3 h = texture2D(field, (p - home - vec2(0., 12.)) * 3. / 97. + .5).rgb - 128. / 255.;
  offset += h.yz * vec2(.129, .19);
  float shine = smoothstep(.05, .35, length(h.yz)) * (.55 + .8 * a);
  float wave = length((p - home - vec2(-.4, -1.1)) * vec2(1., 1.22)) - 8. - max(0., emergence - 3.3) * 5.;
  float impact = exp(-abs(wave) * .45) * smoothstep(3.3, 4.4, emergence) * (1. - smoothstep(4.5, 6.5, emergence));
  offset.y += impact * .038 * sin(wave * 9. + a);

  // 倒影：横向拖几笔，再把明度收成几档
  vec2 suv = clamp(vec2(uv.x, 1. - uv.y) + offset * (.48 + .87 * graze), .001, .999);
  vec3 ref = texture2D(reflection, suv).rgb * .5
           + texture2D(reflection, suv + vec2(.006, 0.)).rgb * .25
           + texture2D(reflection, suv - vec2(.006, 0.)).rgb * .25;
  ref = mix(ref, floor(ref * 6. + .5) / 6., .3);
  vec3 deep = mix(vec3(.017, .067, .105), vec3(.003, .016, .042), graze);
  vec3 col = mix(deep, ref, .6 - .19 * graze);
  col *= .96 + .08 * swipe * near;

  // 落日在水面拖出的暖色光带
  float below = clamp((horizon - uv.y) * 4., 0., 1.);
  float path = exp(-pow((uv.x - sunX) * 9., 2.)) * below * sunGlow;
  col += vec3(.98, .66, .3) * path * (.12 + 1.1 * smoothstep(.3, .5, swipe + c * .1) * mix(.45, 1., near));
  col += vec3(.03, .06, .09) * smoothstep(.3, .5, swipe + b * .2) * graze;

  // 透过弯曲水帘看见的仍是这台相机下的城堡。流纹向下，反光沿水脊移动。
  if (world.y > .03 && emergence > .001 && emergence < 4.7) {
    float y = world.y;
    vec3 norm = normalize(cross(dFdx(world), dFdy(world)));
    float rim = pow(1. - abs(dot(norm, view)), 2.);
    vec2 track = vec2(p.x + .29 * p.y, y + time * 5.);
    float run = fbm(track * vec2(2.95, .25) + a * .78);
    float froth = fbm(p * 1.13 + vec2(y * .63 + time, time * 1.12));
    float curl = smoothstep(6.2, 14., y) * smoothstep(.39, .72, froth + rim * .41);
    float foam = smoothstep(.66, .86, run + .23 * rim);
    float stripe = pow(max(.0, 1. - abs(run - .54) * 9.), 3.);
    vec2 lens = vec2(norm.x * .056 + (run - .5) * .095, norm.y * .035) + offset;
    vec3 room = texture2D(through, clamp(uv + lens * (1. - .82 * smoothstep(2., 3.83, emergence)), .001, .999)).rgb;
    float visible = smoothstep(1.18, 2.46, emergence);
    vec3 veil = mix(vec3(.005, .058, .104), vec3(.027, .202, .244), run);
    float glimmer = smoothstep(.62, .91, abs(dot(norm, normalize(vec3(.35, .51, .84)))));
    veil += glimmer * glimmer * vec3(.16, .231, .247) * (.37 + froth);
    veil += ref * .26 + vec3(.23, .42, .45) * (.74 * rim + .66 * foam + .23 * stripe);
    veil += vec3(1., .71, .39) * (.52 * foam + .22 * stripe) * smoothstep(1., 14., y);
    veil = mix(veil, room * vec3(.83, 1.06, 1.21), visible * (.74 - .23 * rim - .42 * foam));
    veil = mix(veil, vec3(.79, .94, .98), curl * .68);
    col = mix(col, veil, smoothstep(.03, .62, y));
  }
  col += vec3(.26, .5, .54) * shine + vec3(.96, .75, .38) * impact * .38 * max(0., a + b * 1.4);
  gl_FragColor = vec4(col, 1.);
  #include <colorspace_fragment>
}`;

// 中间密、四周疏的网格：城堡附近细，远处粗，一直铺到地平线
function grid(lite) {
  const steps = lite ? 144 : 224;
  const geometry = new T.PlaneGeometry(2, 2, steps, steps);
  const a = geometry.attributes.position;
  const span = (x) => x * 26 + Math.sign(x) * 380 * Math.pow(Math.abs(x), 24);
  for (let i = 0; i < a.count; i++) a.setXY(i, span(a.getX(i)), span(a.getY(i)));
  return geometry;
}

export function createWater(ctx, { backdrop, castle }) {
  const { scene, camera, renderer, quality } = ctx;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const target = new T.WebGLRenderTarget(1, 1, { type });
  const through = new T.WebGLRenderTarget(1, 1, { type });
  const twin = camera.clone();
  const size = new T.Vector2(), forward = V(), probe = V();
  const home = castle.offset;
  const waves = basin();
  waves.advance(3.2);   // 先把网格打包成静水：贴图刚建时全是 0，着色器会当成处处陡坡，湖面发白、倒影错位
  const field = new T.DataTexture(waves.image, cells, cells);
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const uniforms = {
    reflection: { value: target.texture },
    through: { value: through.texture },
    field: { value: field },
    resolution: { value: size },
    time: { value: 0 },
    horizon: { value: 0.5 },
    sunX: { value: 0.7 },
    sunGlow: { value: 1 },
    emergence: { value: 0 },
    bias: { value: 0 },
    home: { value: new T.Vector2(home.x, home.z) },
    raw: { value: new URLSearchParams(location.search).get('water') === 'raw' ? 1 : 0 },
  };
  const material = new T.ShaderMaterial({ uniforms, transparent: true, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const surface = new T.Mesh(grid(quality.detail > 0), material);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(home.x, 0, home.z);
  surface.renderOrder = -2;     // 画在背景画板之后、绒球之前
  surface.frustumCulled = false;
  scene.add(surface);

  return {
    surface,
    // 在水面上点一下（世界坐标）：访客的笔迹、落水的种子
    impulse(x, z, amount = 0.82, radius = 2.4) {
      waves.impulse(x - home.x, z - home.z, amount, radius);
    },
    clear() { waves.clear(); },
    // 推进波纹模拟；返回是否已起水丘（crest）、水丘的重心偏向、能量
    advance(simTime) {
      const state = waves.advance(simTime);
      uniforms.bias.value = state.bias;
      field.needsUpdate = true;
      return state;
    },
    // 在主画面渲染之前调用：先从镜像相机画一遍倒影；水丘期间再画一遍「透过水帘看到的城堡」
    render(time, emergence = 0) {
      uniforms.time.value = time;
      uniforms.emergence.value = emergence;
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.ceil(size.x * 0.6)), h = Math.max(2, Math.ceil(size.y * 0.6));
      if (target.width !== w || target.height !== h) {
        target.setSize(w, h);
        through.setSize(w, h);
      }

      // 地平线和落日在画面上的位置
      camera.getWorldDirection(forward);
      probe.set(camera.position.x + forward.x * 1e4, camera.position.y, camera.position.z + forward.z * 1e4).project(camera);
      uniforms.horizon.value = probe.y * 0.5 + 0.5;
      const sun = backdrop.sunScreen(camera, probe);
      uniforms.sunX.value = sun.x;
      uniforms.sunGlow.value = sun.front ? 1 : 0;

      // 镜像相机：位置与视线关于水面翻转，画面上下颠倒。倒影里一直有城堡——倒影先于实体。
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

      if (emergence > 0.001 && emergence < 4.7) {
        renderer.setRenderTarget(through);
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
      }
      // 主画面里，城堡在水丘破开之后才露出来
      castle.group.visible = emergence >= 2.46;
      surface.visible = true;
      backdrop.aim(camera);
    },
    dispose() {
      scene.remove(surface);
      surface.geometry.dispose();
      material.dispose();
      field.dispose();
      target.dispose();
      through.dispose();
    },
  };
}
