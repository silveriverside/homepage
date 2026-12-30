// 湖面：一张 y=0 的大平面。倒影来自一台关于水面镜像的相机；反光按横向色块处理，不做镜子。
// 波纹来自一张二维浅水波网格（waves.js）。波叠到阈值后，水面隆起成能包住整座城堡的水体：
// 顶部先破，水脚向外奔，水退后城堡留在原地。大浪的做法来自澄 lake.js 的 surgeAt（codex/cheng-tide @ c6e2a25）。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { pigment } from './pigment.js';
import { depths } from './depths.js';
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
`;

const SURFACE = NOISE + `
vec3 surgeAt(vec3 pos, float t, float time, float bias, vec2 home) {
  if (t <= 0. || t >= 4.44) return pos;
  float rise = smoothstep(0., 2.16, t);
  float collapse = smoothstep(2.5, 4.44, t);
  vec2 q = pos.xz - home - vec2(bias * (1. - .82 * rise) - .45, -.76);
  if (dot(q, q) > 625.) return pos;
  // 两股浪沿着笔迹偏向的方向汇拢。高处偏向一侧，薄沿先向外翻，最后散成水脚。
  float lean = clamp(.24 * bias - .26, -.74, .64);
  float curl = n(q * .23 - vec2(.38, .14) * time) - .5;
  float crossSea = n(q * vec2(.48,.27) + vec2(.21,-.32) * time) - .5;
  float r = length(q * vec2(.91, 1.18)) + .95 * curl + .47 * crossSea;
  vec2 dir = q / max(.25, length(q));
  float side = dir.x * lean - .32 * dir.y;
  float breakAt = t - .21 * side + .26 * curl + .085 * crossSea;
  float tear = smoothstep(2.44, 3.91, breakAt);
  float foot = 7.9 + rise * 3.3 + 4.8 * collapse;
  float core = 1. - smoothstep(.2 + 2.4 * rise, foot + 1.6, r);
  float fold = sin(q.x * .87 - .83 * t + curl * 2.1) + .63 * cos(q.y * .74 + q.x * .48 + t);
  float crest = exp(-pow(abs((r - foot + 4.6 + .42 * fold) * .86), 2.));
  float surge = rise * (1. - tear * .93) * (1. - collapse);
  float wall = surge * (core * (13.2 + 1.51 * curl + .67 * crossSea + 1.1 * fold + .38 * q.x * lean - .19 * r * (1. - rise))
    + crest * (1.21 + .67 * fold) * rise);
  float skirt = exp(-abs(r - foot + .72 + .29 * fold) * .94);
  pos.xz += dir * surge * (1.13 * crest + .31 * fold);
  pos.xz += vec2(lean * .16, .12) * wall;
  pos.y += wall + skirt * rise * (1. - collapse) * (.86 + .41 * fold + 1.7 * tear);
  return pos;
}`;

const VERTEX = SURFACE + `
uniform sampler2D field;
uniform float emergence, time, bias;
uniform vec2 home;
varying vec3 world, slope;
void main() {
  vec4 pos = modelMatrix * vec4(position, 1.);
  vec2 p = pos.xz;
  float t = emergence;
  vec2 coord = (p - home - vec2(0., 12.)) * 3. / 97. + .5;
  float ripple = texture2D(field, coord).r - 128. / 255.;
  vec3 base = pos.xyz;
  pos.xyz = surgeAt(base, t, time, bias, home);
  // 水体连续，网格只规定轮廓。用水面在邻域里的切线插值，避免每个三角形单独反光。
  slope = vec3(0., 1., 0.);
  if (pos.y > .001) {
    vec3 tangent = surgeAt(base + vec3(.075,0.,0.), t, time, bias, home) - pos.xyz;
    vec3 bitangent = surgeAt(base + vec3(0.,0.,.075), t, time, bias, home) - pos.xyz;
    slope = normalize(cross(bitangent, tangent));
  }
  float radius = length((p - home - vec2(-.4, -1.1)) / vec2(1., .82));
  float wake = radius - 8. - max(0., t - 3.3) * 5.;
  float ring = smoothstep(3.3, 4.4, t) * (1. - smoothstep(4.5, 6.5, t));
  pos.y += ripple * .37 + ring * sin(wake * 2.) * exp(-abs(wake) * .31) * .74;
  world = pos.xyz;
  gl_Position = projectionMatrix * viewMatrix * pos;
}`;

const FRAGMENT = NOISE + `
varying vec3 world, slope;
uniform sampler2D reflection, through, field, paint, trail;
uniform float penned;
uniform vec2 resolution, home;
uniform float time, horizon, sunX, sunGlow, emergence, raw, glimpse;
uniform vec2 breach;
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
  // 笔触在湖面上各有去处。让远处不足一个像素的细线回到暗底，保留宽笔。
  vec2 width = fwidth(p);
  float close = 1. - smoothstep(.12, 1.65, max(width.x, width.y));
  float middle = 1. - smoothstep(.37, 4., width.y);
  float a = (n(p * vec2(.54, 1.63) + vec2(.29,-.15) * time) - .5) * middle;
  vec2 plane = p + vec2(.16 * time, a * .13 - .048 * time);
  vec3 wash = texture2D(paint, plane * vec2(.069, .111)).rgb;
  vec3 comb = texture2D(paint, plane * vec2(.127,.241) + vec2(-time * .038,a * .018)).rgb;
  float b = (wash.r - .49) * middle;
  float fleck = (comb.g - .12) * close;
  float bristle = (comb.b + .65 * wash.b) * close;
  vec2 offset = vec2(.0051 * b + .0021 * fleck, .006 * a + .0069 * b + .003 * fleck);
  offset.x *= resolution.y / resolution.x;
  // 波纹网格：高度与两个方向的坡度
  vec3 h = texture2D(field, (p - home - vec2(0., 12.)) * 3. / 97. + .5).rgb - 128. / 255.;
  offset += h.yz * vec2(.088, .13);
  float shine = smoothstep(.048, .36, length(h.yz)) * (.34 + .42 * a + .54 * wash.g);
  float wave = length((p - home - vec2(-.4, -1.1)) * vec2(1., 1.22)) - 8. - max(0., emergence - 3.3) * 5.;
  float impact = exp(-abs(wave) * .45) * smoothstep(3.3, 4.4, emergence) * (1. - smoothstep(4.5, 6.5, emergence));
  offset.y += impact * .038 * sin(wave * 9. + a);

  // 横向只拖一两像素。连续的明暗保住窗棂与树影，避免对 RGB 逐通道取整产生色阶。
  vec2 suv = clamp(vec2(uv.x, 1. - uv.y) + offset * (.64 + .78 * graze), .001, .999);
  vec2 radius = vec2((.8 + 2.1 * wash.g) / resolution.x, 0.);
  vec3 ref = texture2D(reflection, suv).rgb * .56
           + texture2D(reflection, suv + radius).rgb * .22
           + texture2D(reflection, suv - radius).rgb * .22;
  ref = max(ref, vec3(0.));
  vec3 deep = mix(vec3(.013,.049,.078), vec3(.0025,.015,.029), graze);
  vec3 col = mix(deep, ref * vec3(.94, .98, 1.), .63 - .225 * graze);
  col *= 1. + .31 * b + .14 * fleck;

  // 太阳下是一条碎光。水上没有与它错位的第二个太阳。
  float below = max(0., horizon - uv.y);
  float dx = (uv.x - sunX) * resolution.x / resolution.y;
  float path = exp(-pow(abs(dx / (.051 + .32 * below)), 2.)) * sunGlow * smoothstep(0., .03, below);
  float tooth = smoothstep(.16,.75, wash.g + fleck * .5 + .2 * a);
  vec3 honey = vec3(1., .53, .17);
  col += honey * path * (.032 + .083 * tooth + .35 * bristle) * (.78 + .22 * graze);
  col += vec3(.034, .057, .071) * (tooth * .63 + bristle * .84) * (.26 + graze);
  col = mix(col, vec3(.095, .139, .171), .23 * (1. - smoothstep(0., .037, below)));
  // 拂水时在波前后露出远近不同的建筑。保留波纹和光斑，等水合上，才让那扇窗回到倒影中。
  if (glimpse > .001) {
    float ray = n(p * vec2(.29, .097) - time * vec2(.043, .12));
    float curtain = n(vec2(p.x * .83 + .29 * p.y, p.y * .42 + time * .29));
    float caustic = (ray - .5) * .29 + .13 * (curtain - .5) + .089 * b;
    vec2 spread = (p - breach) / vec2(7.9, 6.2);
    float hole = 1. - smoothstep(.13, .95, length(spread) + caustic + .4 - glimpse * .97 - .5 * length(h.yz));
    float reveal = hole * glimpse * smoothstep(.035, .113, below);
    vec2 refractAt = uv + vec2(.18 * offset.x, -.31 * offset.y) + vec2(.005 * b,.006 * a);
    vec3 still = texture2D(through, clamp(refractAt,.001,.999)).rgb;
    float shaft = smoothstep(.47,.91, ray + .12 * b);
    still *= vec3(.67,.81,1.) * (.82 + .48 * shaft);
    float sunbeam = n(vec2(7.2 * p.x + 2.9 * p.y - time * .17, p.y * .13));
    still += vec3(.016,.067,.105) * shaft * (.42 + .51 * curtain + .43 * sunbeam);
    still += vec3(.009,.024,.033) * (1. - smoothstep(.14,.55,below));
    col = mix(col, still, (.9 + .079 * shaft) * reveal);
  }
  // 厚水吃掉暖色，薄处留下背光。笔触随表面倾角从横向反光转成下淌的水丝。
  if (world.y > .012 && emergence > .001 && emergence < 4.5) {
    float y = world.y;
    float drain = smoothstep(2.3, 3.97, emergence);
    vec2 flow = vec2(p.x + .21 * p.y, y + emergence * 2.05 + 1.9 * drain);
    float vein = n(flow * vec2(.81, .43) + .24 * b) - .5;
    vec3 run = texture2D(paint, vec2(flow.y * .084, (flow.x + .35 * vein) * .138)).rgb;
    float ribbon = (run.r - .5) + .42 * vein;
    vec3 norm = normalize(slope + vec3(.22 * ribbon, .062 * run.g, .062 * b));
    float incidence = abs(dot(norm, view));
    float rim = pow(clamp(1. - incidence, 0., 1.), 3.);
    float lift = smoothstep(.12, 3.2, y);
    float lip = smoothstep(.42,.94, norm.y) * lift;
    float light = clamp(.46 + .42 * norm.x + .27 * norm.y + .42 * ribbon, 0., 1.);
    // 折射只用主镜头的景深关系。低处的窗先辨认出来，水退时纹理逐渐与实体对齐。
    float early = smoothstep(.19, 1.7, emergence);
    float reveal = mix(.045 + .34 * early, .84, smoothstep(1.35, 3.56, emergence));
    vec2 lens = vec2(.046 * norm.x + .035 * ribbon, .031 * norm.y + .023 * vein);
    lens.x *= resolution.y / resolution.x;
    vec2 sampleAt = uv + (lens + .44 * offset) * (1. - .9 * drain) * smoothstep(.015, .91, y);
    vec3 room = texture2D(through, clamp(sampleAt, .001, .999)).rgb;
    vec3 transmission = mix(vec3(.31,.71,.85), vec3(1.), .19 + .75 * drain);
    vec3 shade = mix(vec3(.003,.018,.043), vec3(.012,.198,.219), light * light);
    vec3 veil = mix(shade, room * transmission, reveal * (1. - .68 * rim));
    // 暖窗和落日会穿透水体。只让最薄的一层水和断开的水脊吃满光。
    float amber = smoothstep(.07, .64, room.r - room.b);
    veil += room * vec3(.51, .29, .1) * amber * early * (1. - drain);
    float broken = smoothstep(.22,.78,run.g + .55 * ribbon);
    float fringe = rim * (.24 + .83 * broken) + lip * (.11 + .47 * broken);
    float cut = smoothstep(.25,.64, run.b + .26 * run.g);
    vec3 glint = mix(vec3(.15,.37,.43), vec3(.91,.65,.34), light * light);
    float arc = max(0., dot(norm, normalize(vec3(.49, .46, .74))));
    float silk = smoothstep(.79, .96, arc) * (.39 + 1.26 * broken);
    veil += glint * (fringe * .64 + (.065 + .54 * rim) * cut + .065 * broken);
    veil += vec3(.09,.19,.242) * silk;
    veil += honey * pow(arc, 37.) * (.082 + .34 * broken + .65 * cut);
    veil += vec3(.073,.189,.198) * smoothstep(.28,.8, rim) * (1. - .78 * drain);
    veil += ref * (.09 + .24 * rim);
    col = mix(col, veil, smoothstep(.015, .78, y) * (1. - smoothstep(4., 4.45, emergence)));
  }
  col += vec3(.16, .32, .35) * shine + vec3(.39,.38,.27) * impact * max(0., b + .56 * tooth);
  if (penned > .001) {
    vec2 nib = (p - home - vec2(0.,12.)) / 32. + .5;
    float layer = texture2D(trail, nib).a;
    // 宽笔压低，中心只留一线暖反光。波峰的明暗和位置都来自这一片水。
    float hair = smoothstep(.15,.91,layer) * (.79 + .21 * wash.g);
    col += vec3(.18,.096,.027) * layer * penned;
    col = mix(col, vec3(1.,.734,.31) * (.74 + .38 * b + .28 * shine), hair * penned);
  }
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

export function createWater(ctx, { backdrop, castle, trace }) {
  const { scene, camera, renderer, quality } = ctx;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const target = new T.WebGLRenderTarget(1, 1, { type });
  // 湖底和水丘不会同时出现，复用一张离屏画布。
  const through = new T.WebGLRenderTarget(1, 1, { type });
  const below = depths(castle.group, ctx.map, quality.detail > 0);
  const twin = camera.clone();
  const size = new T.Vector2(), forward = V();
  const home = castle.offset;
  const waves = basin();
  waves.advance(3.2);   // 先把网格打包成静水：贴图刚建时全是 0，着色器会当成处处陡坡，湖面发白、倒影错位
  const field = new T.DataTexture(waves.image, cells, cells);
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const uniforms = {
    paint: { value: pigment(renderer) },
    trail: { value: trace.map },
    penned: { value: 0 },
    reflection: { value: target.texture },
    through: { value: through.texture },
    field: { value: field },
    resolution: { value: size },
    time: { value: 0 },
    horizon: { value: 0.5 },
    sunX: { value: 0.7 },
    sunGlow: { value: 1 },
    emergence: { value: 0 },
    glimpse: { value: 0 },
    breach: { value: new T.Vector2() },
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
    impulse(x, z, amount = 0.49, radius = 2.18) {
      waves.impulse(x - home.x, z - home.z, amount, radius);
    },
    clear() { waves.clear(); },
    // 落点读同一份打包后的波高。水脚的半径、速度、阻尼和顶点着色器共用同一组值。
    level(x, z, t, radius) {
      const u = Math.round((x - home.x) * 3 + 48), v = Math.round((z - home.z - 12) * 3 + 48);
      const y = (waves.image[(v * cells + u) * 4] - 128) * .37 / 255;
      const wake = radius - 8 - Math.max(0, t - 3.3) * 5;
      const ring = T.MathUtils.smoothstep(t, 3.3, 4.4) * (1 - T.MathUtils.smoothstep(t, 4.5, 6.5));
      return y + ring * Math.sin(wake * 2) * Math.exp(-Math.abs(wake) * .31) * .74;
    },
    // 推进波纹模拟；返回是否已起水丘（crest）、水丘的重心偏向、能量
    advance(simTime) {
      const state = waves.advance(simTime);
      uniforms.bias.value = state.bias;
      field.needsUpdate = true;
      return state;
    },
    // 在主画面渲染之前调用：先从镜像相机画一遍倒影；水丘期间再画一遍「透过水帘看到的城堡」
    render(time, emergence, glimpse, breach) {
      trace.paint();
      uniforms.penned.value = 1 - T.MathUtils.smoothstep(emergence, .46, 2.62);
      uniforms.glimpse.value = glimpse;
      uniforms.breach.value.copy(breach);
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
      uniforms.horizon.value = backdrop.sun.horizon;
      uniforms.sunX.value = backdrop.sun.x;
      uniforms.sunGlow.value = T.MathUtils.smoothstep(backdrop.sun.y - backdrop.sun.horizon, 0, .07);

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

      backdrop.aim(camera);
      if (glimpse > .001) {
        below.update(time);
        renderer.setRenderTarget(through);
        renderer.render(below.scene, camera);
        renderer.setRenderTarget(null);
      } else if (emergence > 0.001 && emergence < 4.5) {
        const mask = camera.layers.mask;
        camera.layers.set(1);
        try {
          renderer.setRenderTarget(through);
          renderer.render(scene, camera);
        } finally {
          camera.layers.mask = mask;
          renderer.setRenderTarget(null);
        }
      }
      // 主画面里，城堡在水丘破开之后才露出来
      castle.group.visible = emergence >= 2.46;
      surface.visible = true;
    },
    dispose() {
      scene.remove(surface);
      surface.geometry.dispose();
      material.dispose();
      uniforms.paint.value.dispose();
      trace.map.dispose();
      field.dispose();
      target.dispose();
      through.dispose();
      below.dispose();
    },
  };
}
