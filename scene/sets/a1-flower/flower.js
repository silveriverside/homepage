// 蒲公英绒球：129 粒种子，逆光。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25）。
// 改造：全部种子并进三张几何（绒丝、末梢、果实），每粒的状态放在一张浮点贴图里，
// 顶点着色器完成「摆正 → 离花 → 去处」；交互只改这张贴图。飞行公式在 JS 里有一份镜像，供交接与自检用。
// 去处有四种：盘旋在湖面上空、落到水里、悬在导引点（带微光的那一粒）、随风飘走。
import * as T from 'three';
import { V, TAU, smooth, random, lamp } from '../../lib/geometry.js';

export const SEEDS = 129;
const HEAD = 105;          // 绒球内部的种子（斐波那契分布），其余 24 粒补在外层
const FILAMENTS = 32;      // 每粒的冠毛丝数
const RECEPTACLE = .1;     // 花托半径
const ROOT = .2;           // 果实与喙相接处到花心的距离
const WATER = .099;         // 落水的种子浮在水面多高（世界坐标）

// 飞行参数：着色器与 JS 镜像共用同一组数。
export const FLY = { ease: .55, speed: 1.05, lift: .34, sink: .05, sway: .085, near: 6, far: 10 };
export const MODE = { hover: 0, land: 1, guide: 2, away: 3 };
const glsl = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));

const FLIGHT = `
  uniform sampler2D seedState;
  uniform float clock, time, hover, breeze, lift, counterTurn, pixels;
  uniform vec3 contact, guide;
  uniform vec3 anchor, tracked;
  uniform vec4 attitude;
  uniform float sail, others, lampLight, behind, washout;
  attribute vec3 axis;
  attribute float seed;
  varying float vAway, vFibre, vSheer;
  vec3 turn(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1. - c); }
  vec3 fly(vec3 p, out float away) {
    vec3 result = p;
    away = 1.;
    ivec2 at = ivec2(int(seed + .5), 0);
    vec4 st = texelFetch(seedState, at, 0);                    // 释放时刻、风向
    vec4 rnd = texelFetch(seedState, at + ivec2(0, 1), 0);     // 两个随机数、去处、落水时刻
    vec4 rest = texelFetch(seedState, at + ivec2(0, 2), 0);    // 去处的位置与半径
    // assets/02-dandelion 的缘光与远侧衰减。只作用于还在花上的绒丝，
    // 对飞离的种子逐渐解除，保留湖上和纸上的剪影。
    float detached = smoothstep(.03,.64,clock-st.x);
    float facing = dot(normalize(mat3(modelViewMatrix)*axis),normalize(-(modelViewMatrix*vec4(p,1.)).xyz));
    float opposite = 1. - smoothstep(-.78,-.065,facing);
    float edge = 1. - abs(facing);
    vFibre = mix((.62 + .31*edge*edge)*(1.-.72*opposite),1.,detached);
    // 绒丝固定占一个物理像素。窄屏 / 低画质下，投影密度大时降低累积白度。
    float density = clamp(pixels * projectionMatrix[1][1] / 2110., .38, 1.);
    vSheer = mix(.68*(1.-.45*opposite)*density, .65+.35*density, detached);
    // 已经离开绒球的同一粒种子由跟拍段接手，保留全部绒丝、种壳和末梢。
    if (sail > 0. && abs(rnd.z - 2.) < .1) {
      // 飞过暖色树冠，长丝保留一线冷光。落到有灯的纸上，下侧转成褐色剪影。
      float near = 1. - smoothstep(.19, .56, sail);
      float side = dot(p, axis);
      float throat = 1. - smoothstep(.011, .086, length(p - side*axis));
      float spread = dot(normalize(p - axis*side + vec3(.00001)), vec3(-.84,.29,-.46));
      float edgeLight = smoothstep(-.58,.64,spread);
      float dark = mix(.21+.84*edgeLight, .093+.21*edgeLight, throat);
      vFibre = mix(1.15, dark, lampLight);
      vSheer = mix(1.54, 1.67, near) + throat * .34;
      vec3 local = p - anchor;
      float flutter = smoothstep(-.073,.02,dot(local,axis)) * .002 * sin(time * 6. + 8. * p.x);
      local += axis * flutter * breeze;
      local += 2. * cross(attitude.xyz, cross(attitude.xyz,local) + attitude.w * local);
      result = tracked + sail * local;
    } else {
      vec3 base = axis * ${glsl(ROOT)};
      vec3 local = p - base;
      float tip = clamp(length(local) / .5, 0., 1.);
      float touch = max(0., dot(axis, contact));
      // 没离开时：微风里轻轻颤；悬停时，指针一侧的冠毛轻轻让开一点，并颤起来
      local += vec3(sin(time * 1.7 + axis.z * 9.), sin(time * 1.3 + axis.x * 7.), cos(time * 1.9 + axis.y * 8.)) * (.004 * breeze * tip);
      local -= contact * (.035 * hover * touch * touch * tip);
      local += vec3(sin(time * 23. + axis.x * 23.), cos(time * 19. + axis.z * 19.), sin(time * 27. + axis.y * 17.)) * (.02 * breeze * hover * touch * tip);
      float age = max(0., clock - st.x);
      // 位移与倒伏量起于喙后的柔软处，刚离开时保持形变，继而舒展。
      vec4 bend = texelFetch(seedState,at+ivec2(0,4),0);
      float open = 1.-smoothstep(.0,.45,age);
      local += (bend.xyz - axis * .128 * bend.w) * (tip*tip*open);
      if (age > 0.) {
        // 摆正：冠毛朝上，果实垂在下面
        vec3 k = vec3(-axis.z, 0., axis.x);
        float kl = length(k);
        k = kl > 1e-4 ? k / kl : vec3(1., 0., 0.);
        local = turn(local, k, acos(clamp(axis.y, -1., 1.)) * .87 * smoothstep(0., 1.2, age));
        // 离花：先被托起，再被风带着走
        float d = age - ${glsl(FLY.ease)} * (1. - exp(-age / ${glsl(FLY.ease)}));
        vec3 drift = st.yzw * (d * ${glsl(FLY.speed)});
        drift += axis * (.06 * smoothstep(0., .3, age));
        drift.y += ${glsl(FLY.lift)} * smoothstep(0., 1.4, age) - ${glsl(FLY.sink)} * age;
        drift += vec3(sin(age * 1.9 + rnd.x * 40.), sin(age * 1.5 + rnd.y * 40.) * .6, cos(age * 1.7 + rnd.x * 31.)) * (${glsl(FLY.sway)} * smoothstep(0., 1.2, age));
        if (rnd.z < 2.5) {
          // 之后：盘旋在湖面上空、落到水里，或悬在导引点
          vec3 goal = rest.xyz;
          if (rnd.z < .5) {
            float th = age * (.21 + .13 * rnd.x) + rnd.y * 6.283;
            goal = rest.xyz + vec3(cos(th) * rest.w, .22 * sin(th * 1.7 + rnd.x * 9.), sin(th) * rest.w * .62);
            goal.y += lift;
            away *= mix(1., .55 + .34 * rnd.x, smoothstep(3.4, 7., age));
          } else if (rnd.z < 1.5) {
            vec4 water = texelFetch(seedState, at + ivec2(0, 3), 0);
            goal = mix(rest.xyz, water.xyz, smoothstep(rnd.w - 2.6, rnd.w, age));
            goal = turn(goal, vec3(0., 0., 1.), counterTurn);
            away = water.w;
            local = turn(local, vec3(0.,0.,1.), .21 * sin(age * 2.1 + rnd.x * 17.) * smoothstep(rnd.w - 1., rnd.w, age));
          } else {
            goal = guide + vec3(.22 * sin(age * .7), .1 * sin(age * 1.3), .16 * cos(age * .9));
            goal.y += lift;
          }
          drift = mix(drift, goal - base, smoothstep(1.1, 3.4, age));
        } else {
          // 随风飘走：离得越远越淡
          away = 1. - smoothstep(${glsl(FLY.near)}, ${glsl(FLY.far)}, length(drift));
        }
        local += drift;
        // 推向水丘时扫过飞散的种子，近到失焦前一起淡掉冠毛和果实，免得果实擦过镜头。
        vec3 eye = (modelViewMatrix * vec4(base + drift, 1.)).xyz;
        float mist = 1. - .43 * behind * (1. - smoothstep(1.36, 9.7, length(eye)));
        // 破口处的飞沫会吞去一部分迎面冠毛的反差。导引的那一粒始终亮着。
        float haze = washout*(.19+.59*rnd.x)*(.67+.33*smoothstep(2.1,5.7,length(eye)));
        mist*=1.-haze;
        away *= others * smoothstep(1.15, 3.95, length(eye)) * mix(mist, 1., step(1.5,rnd.z) * (1. - step(2.5,rnd.z)));
      }
      result = base + local;
    }
    return result;
  }
`;

function flyable(material, uniforms) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = FLIGHT + shader.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = fly(position, vAway);');
    if (material.isPointsMaterial) {
      shader.vertexShader = shader.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * min(1., projectionMatrix[1][1]*.38) * (sail > 0. ? max(.24, sail) : 1.);');
    }
    const fibre = material.isLineBasicMaterial || material.isPointsMaterial;
    shader.fragmentShader = 'varying float vAway, vFibre, vSheer;\n' + shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a *= vAway;' +
      (fibre ? '\ndiffuseColor.rgb *= vFibre; diffuseColor.a *= vSheer;' : ''));
  };
  return material;
}

// 同一根喙向下延伸成有纵棱的瘦果。近看时包住原来的种壳，底端仍在同一个落纸点。
// 周向明暗来自每个棱面的方向。天光与纸面反光在飞行段单独控制。
function beak(axis, radius, seed) {
  const geometry = new T.BufferGeometry(), positions = [], colors = [], axes = [], seeds = [], indices = [];
  const orient = new T.Quaternion().setFromUnitVectors(V(0,1,0),axis);
  const sides = 30, v = V(), tone = new T.Color();
  const mid = (ROOT + RECEPTACLE)*.5;
  let rings = 0;
  function ring(y,r,depth,turn,shade,shine) {
    const start = rings++ * sides;
    for (let i=0; i<sides; i++) {
      const a=i*TAU/sides + turn;
      const rib=.5+.5*Math.cos(i*TAU/5);
      const size=r * (1 - depth * (1-rib));
      v.set(Math.cos(a)*size,y,Math.sin(a)*size).applyQuaternion(orient);
      positions.push(v.x,v.y,v.z);
      axes.push(axis.x,axis.y,axis.z);
      seeds.push(seed);
      const sun = Math.max(0,Math.cos(a-1.52));
      const rim = Math.pow(Math.max(0,Math.cos(a-1.89)),12);
      tone.set(shade).multiplyScalar(.7 + .36*sun + .42*depth*rib);
      tone.lerp(shine, .55*rim + 1.04*depth*rib + .17*sun*sun);
      colors.push(tone.r,tone.g,tone.b);
      if (start) {
        const j=start+i, k=start+(i+1)%sides;
        indices.push(j-sides,j,k,j-sides,k,k-sides);
      }
    }
  }
  const gold=new T.Color(0xffdb85), glint=new T.Color(0xfff4c0), soft=new T.Color(0xffffff);
  for (const [h,w,tone] of [
    [-1,0,0x563523],[-.87,.008,0x4a2618],[-.57,.0148,0x6c3f27],[-.24,.0165,0x904829],
    [.19,.0152,0xa24e25],[.58,.0119,0xb47638],[.87,.0079,0xc38442],[1,.004,0xe9ac57],
  ]) ring(mid+h*.021*2.6,w,.19,h*.19,tone,h>.57?glint:gold);
  ring(ROOT+.013,.00352,0,0,0xffe8bd,soft);
  ring(radius,.00231,0,0,0xfffef9,soft);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors,3));
  geometry.setAttribute('axis', new T.Float32BufferAttribute(axes,3));
  geometry.setAttribute('seed', new T.Float32BufferAttribute(seeds,1));
  geometry.setIndex(indices);
  return geometry;
}

export function createFlower(ctx, center) {
  const { scene, map } = ctx;
  const rng = random(72), barb=random(561), down=random(7721), plumage=random(32112);
  const scatter = random(8901);
  const fine = ctx.quality.detail === 0;
  const Z = V(0, 0, 1), up = V(0, 1, 0);
  const group = new T.Group(), head = new T.Group();
  group.position.copy(center);
  group.add(head);
  scene.add(group);

  // —— 几何：绒丝、末梢、果实 ——
  const axes = [], radii = [];
  const line = { position: [], color: [], axis: [], seed: [] };
  const tip = { position: [], axis: [], seed: [] };
  const fruit = { position: [], normal: [], axis: [], seed: [], index: [] };
  const q = new T.Quaternion(), m = new T.Matrix4(), n3 = new T.Matrix3(), v = V(), n = V(), tint = new T.Color();
  const grain = new T.SphereGeometry(.021, 7, 5);
  const grainPos = grain.attributes.position, grainNor = grain.attributes.normal, grainIdx = grain.index.array;

  function segment(a, b, color, alphaA, alphaB, axis, seed) {
    tint.set(color);
    for (const [p, alpha] of [[a, alphaA], [b, alphaB]]) {
      line.position.push(p.x, p.y, p.z);
      line.color.push(tint.r, tint.g, tint.b, alpha);
      line.axis.push(axis.x, axis.y, axis.z);
      line.seed.push(seed);
    }
  }

  for (let i = 0; i < SEEDS; i++) {
    const inHead = i < HEAD;
    const count = inHead ? HEAD : SEEDS - HEAD, k = inHead ? i : i - HEAD;
    const h = 1 - (k + .5 + .68 * (scatter() - .5)) / count * 1.9;
    const r = Math.sqrt(1 - h * h), a = k * 2.399963 + (inHead ? 0 : 1.61) + .28 * (scatter() - .5);
    const out = V(r * Math.cos(a), h, r * Math.sin(a));
    axes.push(out);
    q.setFromUnitVectors(up, out);
    const radius = .459 + rng() * .127 + .058 * (scatter() - .5);
    radii.push(radius);
    const base = out.clone().multiplyScalar(radius);
    segment(out.clone().multiplyScalar(ROOT), base, 0xf8d59e, .095, .34, out, i);
    // 02 按立体角铺满伞面。若让刚毛都在伞沿，逆光下相邻的花簇会排成一圈锯齿。
    const cosMax = Math.cos(75 * (.78 + .44 * barb()) * Math.PI / 180);
    const fan = out.y < -.20 ? out.clone().addScaledVector(up, .65).normalize() : out;
    const shell = new T.Quaternion().setFromUnitVectors(up, fan);
    for (let j = 0; j < FILAMENTS; j++) {
      const angle = TAU * rng();
      const c = 1 - (j + .7 * rng()) / FILAMENTS * (1 - cosMax);
      const r = Math.sqrt(1 - c*c);
      const len = .305 * (.66 + .54 * rng());
      const jp = () => (barb() - .5) * .17;
      const dir = V(r * Math.cos(angle) + jp(), c + jp(), r * Math.sin(angle) + jp()).normalize();
      const end = dir.applyQuaternion(shell).multiplyScalar(len).add(base);
      // 伞骨从根到梢的弯曲各异。个别绒丝略垂，不让所有拐点串成一圈白边。
      end.addScaledVector(out,(down()-.43)*.066);
      const mid = V().lerpVectors(base, end, .36+.24*down()).addScaledVector(out, (down()-.23)*.034);
      mid.x += .031 * (down()-.5);
      mid.z += .029 * (down()-.5);
      segment(base, mid, 0xfff4d7, .55, .43, out, i);
      segment(mid, end, 0xfffdf2, .43, .091, out, i);
      // 羽支短于刚毛。两侧错开起笔，相邻伞簇会透出背景，背面不糊成白片。
      const tangent = V().subVectors(end, base).normalize();
      const normal = V().crossVectors(tangent, out).normalize();
      const pairs = fine ? 4 : 1;
      for (let k = 0; k < pairs; k++) {
        for (const sign of [-1, 1]) {
          const s = .17 + .76 * (k + plumage()) / pairs;
          const start = s > .5 ? mid.clone().lerp(end, 2*s-1) : base.clone().lerp(mid, 2*s);
          const tuft = start.clone().addScaledVector(tangent, .008 + .015*plumage())
            .addScaledVector(normal, sign * (.009 + .012*plumage())).addScaledVector(out, .009*plumage());
          segment(start, tuft, 0xfff6dd, .24, .046, out, i);
        }
      }
      if (j % 3 === 1) {
        tip.position.push(end.x, end.y, end.z);
        tip.axis.push(out.x, out.y, out.z);
        tip.seed.push(i);
      }
    }
    // 果实：细长的瘦果，根部贴着花托
    m.compose(out.clone().multiplyScalar((RECEPTACLE + ROOT) / 2), q, V(.5, 2.6, .5));
    n3.getNormalMatrix(m);
    const start = fruit.position.length / 3;
    for (let p = 0; p < grainPos.count; p++) {
      v.fromBufferAttribute(grainPos, p).applyMatrix4(m);
      n.fromBufferAttribute(grainNor, p).applyMatrix3(n3).normalize();
      fruit.position.push(v.x, v.y, v.z);
      fruit.normal.push(n.x, n.y, n.z);
      fruit.axis.push(out.x, out.y, out.z);
      fruit.seed.push(i);
    }
    for (const index of grainIdx) fruit.index.push(start + index);
  }
  grain.dispose();

  function geometry(data, sizes) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(data.position, 3));
    for (const [name, size] of sizes) g.setAttribute(name, new T.Float32BufferAttribute(data[name], size));
    g.setAttribute('axis', new T.Float32BufferAttribute(data.axis, 3));
    g.setAttribute('seed', new T.Float32BufferAttribute(data.seed, 1));
    if (data.index) g.setIndex(data.index);
    return g;
  }

  // 每粒的五行状态依次为释放与风向、随机数与去处、目标、浮水位置和冠毛弹簧位移。
  const ROW = SEEDS * 4;
  const state = new Float32Array(ROW * 5);
  const bend = state.subarray(ROW*4);
  const velocity = new Float32Array(ROW);
  let lean=0, push=0, settling=false;
  // 刚度与阻尼沿用 assets/02-dandelion 的三组值。变步长时分小步，低帧率也能回正。
  function spring(dt) {
    if (!settling || dt<=0) return;
    const steps=Math.ceil(dt*120), h=dt/steps;
    let wake=0;
    for(let s=0;s<steps;s++) {
      push += (-95*lean-7.5*push)*h;
      lean += push*h;
      for(let i=0;i<ROW;i++) {
        const pressed = i%4===3;
        velocity[i] -= ((pressed?220:130)*bend[i]+(pressed?18:11)*velocity[i])*h;
        bend[i] += velocity[i]*h;
        wake=Math.max(wake,Math.abs(velocity[i]),Math.abs(bend[i]));
      }
    }
    if(wake<.00009 && Math.abs(push)+Math.abs(lean)<.00007) {
      velocity.fill(0);bend.fill(0);
      push=lean=0;settling=false;
    }
    texture.needsUpdate=true;
  }
  const t0 = new Float64Array(SEEDS).fill(Infinity);
  const gusts = Array.from({ length: SEEDS }, () => V());
  const r1 = new Float32Array(SEEDS), r2 = new Float32Array(SEEDS);
  const modes = new Uint8Array(SEEDS).fill(MODE.away), landAges = new Float32Array(SEEDS), rests = new Float32Array(SEEDS * 4);
  const prng = random(977);
  for (let i = 0; i < SEEDS; i++) {
    state[i * 4] = 1e9;
    r1[i] = prng();
    r2[i] = prng();
    state[ROW + i * 4] = r1[i];
    state[ROW + i * 4 + 1] = r2[i];
  }
  const texture = new T.DataTexture(state, SEEDS, 5, T.RGBAFormat, T.FloatType);
  texture.minFilter = texture.magFilter = T.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;

  const uniforms = {
    pixels: { value: 720 },
    seedState: { value: texture },
    sail: { value: 0 }, others: { value: 1 }, lampLight: { value: 0 }, behind: { value: 0 }, washout: {value:0},
    anchor: { value: V() }, tracked: { value: V() },
    attitude: { value: new T.Quaternion() },
    clock: { value: 0 },
    time: { value: 0 },
    hover: { value: 0 },
    breeze: { value: 1 },
    counterTurn: { value: 0 },
    lift: { value: 0 },
    contact: { value: V(0, 1, 0) },
    guide: { value: V() },
  };

  const lines = new T.LineSegments(
    geometry(line, [['color', 4]]),
    flyable(new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), uniforms));
  const tips = new T.Points(
    geometry(tip, []),
    flyable(new T.PointsMaterial({ map, color: 0xfff9df, transparent: true, opacity: .86, blending: T.AdditiveBlending, depthWrite: false, size: .077 }), uniforms));
  const fruits = new T.Mesh(
    geometry(fruit, [['normal', 3]]),
    // 逆光下朝向镜头的一面照不到太阳：给一点自发光当作透光，花心才不会黑成一团。
    flyable(new T.MeshStandardMaterial({ color: 0x9a7448, roughness: .9, emissive: 0x5a3d22, emissiveIntensity: .6, transparent: true, alphaTest: .001 }), uniforms));
  fruits.renderOrder = -1;
  for (const part of [lines, tips, fruits]) {
    part.frustumCulled = false;
    head.add(part);
  }

  // —— 茎与花托 ——
  const green = new T.MeshStandardMaterial({ color: 0x698744, transparent: true });
  const stem = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(V(-.45, -1.8, 0), V(.13, -.69, 0), V(0, 0, 0)), 20, .032, 9), green);
  stem.material.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), 0)];
  stem.renderOrder = -1.5;
  group.add(stem);
  // 微距竖屏时把茎延伸到画外
  const lower = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(V(-.445, -1.791, 0), V(-.92, -2.7, 0), V(-.43, -4.22, .15)), 20, .032, 9), green.clone());
  lower.material.depthTest = false;
  lower.material.depthWrite = false;
  lower.material.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), 0)];   // 水面以下不画，倒影那一遍拍不到它
  lower.renderOrder = -2;
  lower.position.copy(center);
  scene.add(lower);
  // 花托要和果实、绒丝一样放进透明队列：背景那块平面不做深度测试，会盖掉不透明物体。
  const core = new T.Mesh(new T.SphereGeometry(RECEPTACLE, 20, 14), new T.MeshStandardMaterial({ color: 0xa9b88a, roughness: .95, emissive: 0x46552f, emissiveIntensity: .45, transparent: true }));
  core.scale.y = .85;
  core.renderOrder = -1;
  head.add(core);

  // —— 两粒有名字的种子：带微光、去当导引的 lead，和留在原地的 kept ——
  function pick(dir) {
    let best = 0, top = -2;
    for (let i = 0; i < SEEDS; i++) {
      const d = axes[i].dot(dir);
      if (d > top) { top = d; best = i; }
    }
    return best;
  }
  const lead = pick(V(-.5, .6, .62).normalize()), kept = pick(V(.2, .95, .25).normalize());
  // 一粒种子的线段、末梢、种壳各自连续。离开湖后只提交这一粒，保留原来的几何和着色器。
  const ranges = [lines, tips, fruits].map(({geometry}) => {
    const count = (geometry.index || geometry.attributes.position).count / SEEDS;
    return { geometry, count, start: lead * count };
  });
  // 喙只补在导引粒上。原来那根细线远处够用，拉近时让沿途的天光照到杆身与种壳的接缝。
  const body = beak(axes[lead],radii[lead],lead);
  const coat=flyable(new T.MeshBasicMaterial({vertexColors:true,transparent:true}),uniforms);
  const diffuse=coat.onBeforeCompile;
  const edgeLight={value:0};
  coat.onBeforeCompile=shader=>{
    diffuse(shader);
    shader.uniforms.coatLight=edgeLight;
    shader.vertexShader='uniform float coatLight;varying vec2 husk;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
      #include <project_vertex>
      // 只把太阳下的棱角照亮。喙和冠毛不跟着种壳增亮。
      float axial=dot(position,axis);
      vec3 delta=position-axial*axis;
      vec3 turned=delta+2.*cross(attitude.xyz,cross(attitude.xyz,delta)+attitude.w*delta);
      vec3 n=normalize(mat3(modelViewMatrix)*turned+1e-7);
      float rim=smoothstep(.041,.65,dot(n,normalize(vec3(.34,.83,-.16))));
      husk=vec2(rim,coatLight*(1.-smoothstep(.16,.19,axial)));
    `);
    shader.fragmentShader='varying vec2 husk;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',`
      outgoingLight+=husk.y*pow(max(0.,husk.x),1.8)*vec3(.77,.383,.089);
      #include <opaque_fragment>
    `);
  };
  const stalk = new T.Mesh(body,coat);
  stalk.renderOrder = -.85;
  stalk.frustumCulled = false;
  stalk.visible = false;
  head.add(stalk);
  const umber = new T.Color(0x633519), honey = new T.Color(0xffdfa5), sky = new T.Color(0xc2efff);
  const upright = new T.Quaternion().setFromUnitVectors(axes[lead], up);
  const unwind = new T.Quaternion();
  uniforms.anchor.value.copy(axes[lead]).multiplyScalar(radii[lead] + .08);
  const keptGlow = lamp(head, map, axes[kept].clone().multiplyScalar(radii[kept] + .08), .9, .09, 0xfff0cc);
  const leadGlow = lamp(scene, map, center, 1.06, 0, 0xffbe59);
  leadGlow.visible = false;

  // —— JS 镜像：与着色器里的 fly() 同一套公式（取冠毛盘中心） ——
  function flight(i, t, out) {
    const axis = axes[i], g = gusts[i];
    const age = Math.max(0, t - t0[i]);
    const bx = axis.x * ROOT, by = axis.y * ROOT, bz = axis.z * ROOT;
    if (age <= 0) return out.set(bx, by, bz);
    const reach = radii[i] - ROOT + .08;
    let x = axis.x * reach, y = axis.y * reach, z = axis.z * reach;
    let kx = -axis.z, kz = axis.x;
    const kl = Math.hypot(kx, kz);
    if (kl > 1e-4) { kx /= kl; kz /= kl; } else { kx = 1; kz = 0; }
    const a = Math.acos(Math.min(1, Math.max(-1, axis.y))) * .87 * smooth(0, 1.2, age);
    const c = Math.cos(a), s = Math.sin(a), dot = kx * x + kz * z;
    const tx = x * c + (-kz * y) * s + kx * dot * (1 - c);
    const ty = y * c + (kz * x - kx * z) * s;
    const tz = z * c + (kx * y) * s + kz * dot * (1 - c);
    const d = age - FLY.ease * (1 - Math.exp(-age / FLY.ease));
    const pop = .06 * smooth(0, .3, age), wobble = FLY.sway * smooth(0, 1.2, age);
    let dx = g.x * d * FLY.speed + axis.x * pop + Math.sin(age * 1.9 + r1[i] * 40) * wobble;
    let dy = g.y * d * FLY.speed + axis.y * pop + FLY.lift * smooth(0, 1.4, age) - FLY.sink * age + Math.sin(age * 1.5 + r2[i] * 40) * .6 * wobble;
    let dz = g.z * d * FLY.speed + axis.z * pop + Math.cos(age * 1.7 + r1[i] * 31) * wobble;
    const mode = modes[i];
    if (mode < 2.5) {
      let gx, gy, gz;
      if (mode < .5) {
        const th = age * (.21 + .13 * r1[i]) + r2[i] * 6.283;
        gx = rests[i * 4] + Math.cos(th) * rests[i * 4 + 3];
        gy = rests[i * 4 + 1] + .22 * Math.sin(th * 1.7 + r1[i] * 9) + uniforms.lift.value;
        gz = rests[i * 4 + 2] + Math.sin(th) * rests[i * 4 + 3] * .62;
      } else if (mode < 1.5) {
        const fall = smooth(landAges[i] - 2.6, landAges[i], age), at = i * 4;
        const u = T.MathUtils.lerp(rests[at], state[ROW * 3 + at], fall);
        const v = T.MathUtils.lerp(rests[at + 1], state[ROW * 3 + at + 1], fall);
        const angle = uniforms.counterTurn.value;
        gx = u * Math.cos(angle) - v * Math.sin(angle);
        gy = u * Math.sin(angle) + v * Math.cos(angle);
        gz = T.MathUtils.lerp(rests[at + 2], state[ROW * 3 + at + 2], fall);
      } else {
        const at = uniforms.guide.value;
        gx = at.x + .22 * Math.sin(age * .7);
        gy = at.y + .1 * Math.sin(age * 1.3) + uniforms.lift.value;
        gz = at.z + .16 * Math.cos(age * .9);
      }
      const k = smooth(1.1, 3.4, age);
      dx += (gx - bx - dx) * k;
      dy += (gy - by - dy) * k;
      dz += (gz - bz - dz) * k;
    }
    return out.set(bx + tx + dx, by + ty + dy, bz + tz + dz);
  }

  let now = 0, nod = 0, nodAt = -10;
  const scratch = V(), inverse = new T.Matrix4();

  return {
    group,
    head,
    axes,
    radii,
    lead,
    kept,
    modes,
    isReleased: (i) => t0[i] !== Infinity,
    // plan = { mode, rest（世界坐标）, radius, landAge }
    release(i, when, gust, plan) {
      t0[i] = when;
      gusts[i].copy(gust).applyAxisAngle(Z, -head.rotation.z);
      modes[i] = plan.mode;
      landAges[i] = plan.landAge || 0;
      const at = i * 4;
      state[at] = when;
      state[at + 1] = gusts[i].x;
      state[at + 2] = gusts[i].y;
      state[at + 3] = gusts[i].z;
      state[ROW + at + 2] = plan.mode;
      state[ROW + at + 3] = landAges[i];
      if (plan.rest) {
        rests[at] = state[ROW * 2 + at] = plan.rest.x - center.x;
        rests[at + 1] = state[ROW * 2 + at + 1] = plan.rest.y - center.y;
        rests[at + 2] = state[ROW * 2 + at + 2] = plan.rest.z - center.z;
        rests[at + 3] = state[ROW * 2 + at + 3] = plan.radius || 0;
        state[ROW * 3 + at] = rests[at];
        state[ROW * 3 + at + 1] = WATER - center.y;
        state[ROW * 3 + at + 2] = rests[at + 2];
        state[ROW * 3 + at + 3] = 1;
      }
      texture.needsUpdate = true;
    },
    floatOnLake(i, level, takeoff, afloat, emergence) {
      const at = i * 4, p = ROW * 3 + at;
      const move = .041 * Math.max(0, afloat) + takeoff * (.26 + .51 * r1[i]);
      state[p] = rests[at] + gusts[i].x * move;
      state[p + 1] = WATER - center.y + level;
      state[p + 2] = rests[at + 2] + gusts[i].z * move;
      state[p + 3] = 1 - .9 * smooth(4.6, 8.8, emergence) * smooth(1, 3.9, afloat);
      texture.needsUpdate = true;
    },
    brush(direction, movement, strength) {
      const length=movement.length()*strength;
      if(!length) return;
      push=T.MathUtils.clamp(push-movement.x*36*strength,-.77,.77);
      settling=true;
      for (let i=0;i<SEEDS;i++) {
        if(t0[i]!==Infinity)continue;
        const d=direction.distanceTo(axes[i]);
        const f=(1-smooth(0,.61,d))*length;
        if(f<=0)continue;
        const k=i*4;
        const v=scratch.copy(movement).normalize().multiplyScalar(f*15*.88/.0185);
        velocity[k]+=v.x;velocity[k+1]+=v.y;velocity[k+2]+=v.z;
        velocity[k+3]=Math.min(24,velocity[k+3]+500*f);
      }
    },
    get deflection() {
      let value=Math.abs(lean);
      for(const k of bend) value=Math.max(value,Math.abs(k));
      return value;
    },
    // 轻震一下花球（被碰到时）
    nod(amount) { nod = amount; nodAt = now; },
    // guideWorld：导引点（世界坐标），带微光的那粒种子悬在它上面
    update(t, hover, contact, guideWorld, lift = 0, washout=0) {
      uniforms.washout.value=washout;
      uniforms.pixels.value = ctx.canvas.height;
      spring(t-now);
      now = t;
      uniforms.lift.value = lift;
      uniforms.behind.value = smooth(.34, 1.36, lift);
      uniforms.clock.value = t;
      uniforms.time.value = t;
      uniforms.hover.value = hover;
      uniforms.breeze.value = ctx.motion;
      uniforms.contact.value.copy(contact).applyAxisAngle(Z, -head.rotation.z);
      uniforms.guide.value.copy(guideWorld).sub(center);
      const since = t - nodAt;
      // 采用 02 的 0.11Hz、约 0.7°，悬停和捋动再叠加各自的位移。
      head.rotation.z = lean + ctx.motion * (.012 * Math.sin(t * .691) + hover * .011 * Math.sin(t * 8.5)
        + (since >= 0 ? nod * .028 * Math.sin(since * 21) * Math.exp(-since * 5.5) : 0));
      uniforms.counterTurn.value = -head.rotation.z;
      head.updateMatrixWorld(true);
      if (t0[lead] !== Infinity) {
        flight(lead, t, scratch);
        leadGlow.position.copy(head.localToWorld(scratch));
        // 离开花球之后才带一点光；它是导引，光要一直亮着
        leadGlow.material.opacity = (.65 + .13 * ctx.motion * Math.sin(t * 3.1)) * smooth(.6, 1.6, t - t0[lead]);
        leadGlow.visible = true;
      }
    },
    carry(position, rotation, scale, time, fade, light) {
      // 坐标回到绒球的局部空间，飞行不再受旧花茎摆动影响。
      uniforms.clock.value = uniforms.time.value = time;
      uniforms.pixels.value = ctx.canvas.height;
      uniforms.sail.value = scale;
      uniforms.breeze.value = ctx.motion;
      if (fade <= 0 && uniforms.others.value > 0) {
        for (const {geometry, start, count} of ranges) geometry.setDrawRange(start, count);
      }
      uniforms.others.value = fade;
      uniforms.tracked.value.copy(position).applyMatrix4(inverse.copy(head.matrixWorld).invert());
      uniforms.attitude.value.copy(unwind.copy(head.quaternion).invert()).multiply(rotation).multiply(upright);
      leadGlow.position.copy(position);
      const inside = smooth(.032,.38,.412-light);
      uniforms.lampLight.value = inside;
      stalk.visible = fade < .99;
      stalk.material.opacity = smooth(.01,.83,1-fade);
      const openSky = smooth(.15,.82,1-fade) * (1-inside);
      stalk.material.color.copy(honey).lerp(sky,openSky).lerp(umber, inside*.59);
      lines.material.color.setRGB(1-.063*inside-.26*openSky, 1-.183*inside, 1-.35*inside+.39*openSky);
      tips.material.opacity = .86 * (1 - .59*inside);
      leadGlow.scale.setScalar(1.06 * scale);
      leadGlow.material.opacity = (.65 + .13 * ctx.motion * Math.sin(time * 3.1)) * light;
    },
    // 回看时才恢复开头那一支。保留原来的花心与 kept 那粒，只让少数绒丝偏一点。
    gather() {
      edgeLight.value=0;
      scene.add(group,leadGlow);
      group.visible=stem.visible=lower.visible=core.visible=keptGlow.visible=true;
      leadGlow.visible=stalk.visible=false;
      for(const {geometry} of ranges)geometry.setDrawRange(0,Infinity);
      state.fill(0);
      t0.fill(Infinity);modes.fill(MODE.away);velocity.fill(0);
      settling=false;lean=push=now=0;nodAt=-10;
      for(let i=0;i<SEEDS;i++) {
        state[4*i]=1e9;
        state[ROW+4*i]=r1[i];
        state[ROW+4*i+1]=r2[i];
        if(i===kept||r1[i]<.68)continue;
        bend[4*i]=.046*(r2[i]-.5);
        bend[4*i+1]=.029*(r1[i]-.5);
      }
      head.rotation.set(0,0,0);
      keptGlow.material.opacity=.28;
      lines.material.color.set(0xffffff);
      lines.material.opacity=1;tips.material.opacity=.86;
      uniforms.sail.value=uniforms.lampLight.value=uniforms.lift.value=uniforms.washout.value=0;
      uniforms.others.value=1;
      texture.needsUpdate=true;
    },
    // 白光里的绒丝、喙和果实仍是从书页离开的那一粒。静置的茎与花托留在原处。
    sunlight(target) {
      target.add(group,leadGlow);
      core.visible=stem.visible=lower.visible=keptGlow.visible=leadGlow.visible=false;
      lines.material.fog=tips.material.fog=stalk.material.fog=false;
      return dawn=>{
        lines.material.color.setRGB(.17,.098,.076).lerp(sky,dawn*.87);
        lines.material.opacity=.97;
        tips.material.opacity=.29*dawn;
        edgeLight.value=dawn;
        stalk.material.color.setRGB(.13,.067,.043).lerp(honey,dawn*.56);
        leadGlow.visible=false;
      };
    },
    onSlope() {
      lower.visible=false;
      stem.material.clippingPlanes=null;
      tips.material.size=.043;
      keptGlow.material.opacity=.38;
    },
    // 交给下一段：带微光的那一粒此刻在哪、往哪去
    leadState(t) {
      if (t0[lead] === Infinity) return null;
      const position = flight(lead, t, V()).applyMatrix4(head.matrixWorld);
      const before = flight(lead, t - 1 / 30, V()).applyMatrix4(head.matrixWorld);
      // 摆正过程停在 87%，把剩余倾角与花茎的摆幅也传给下一段。
      const rotation = new T.Quaternion().identity().slerp(upright, .87)
        .premultiply(head.quaternion).multiply(unwind.copy(upright).invert());
      // 冠毛盘中心到瘦果底端，半长来自上面的种壳几何。落书时由果实接触纸面。
      const reach = radii[lead] + .08 - ((RECEPTACLE + ROOT) * .5 - .021 * 2.6);
      return { position, rotation, reach, velocity: position.clone().sub(before).multiplyScalar(30), age: t - t0[lead] };
    },
    dispose() {
      scene.remove(group, lower, leadGlow);
      for (const part of [lines, tips, fruits, stem, lower, core, stalk]) {
        part.geometry.dispose();
        part.material.dispose();
      }
      keptGlow.material.dispose();
      leadGlow.material.dispose();
      texture.dispose();
    },
  };
}
