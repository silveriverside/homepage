// A1 水边的绒球：逆光的蒲公英站在湖边，旁边就是湖里的倒影（它自己的，和一栋不存在的建筑）。
// 访客碰、捋、长按吹气，种子分批离开；不碰，风也会带走一些。种子之后留在湖面上空或落到水里，
// 镜头顺着它们飘的方向摇向湖面，蒲公英留在画面左缘。
// 交接：带微光的那粒种子（lead）悬在倒影里那扇窗的暖光上方，下一段（湖面交互）从这里接。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25），按 docs/打磨计划.md 第 2 节（2026-12-29 定稿）改造。
import * as T from 'three';
import { V, smooth, random } from '../../lib/geometry.js';
import { createFlower, SEEDS, MODE } from './flower.js';
import { createBackdrop } from './backdrop.js';
import { createWater } from './water.js';
import { createMirage } from './mirage.js';
import { createBlades } from './blades.js';
import { createEyes } from './eyes.js';
import { createWind } from './wind.js';

export const meta = { id: 'a1-flower', title: '水边的绒球' };

const CENTER = V(-1.03, 1.68, 24);
const EYE = V(.1, 1.69, 28.1), FOCUS = V(-.7, 1.64, 24);                       // 先偏向蒲公英
const FOCUS_LAKE = V(2.19, .36, 9.2), FOCUS_NARROW = V(.53, .36, 9.1);            // 再原地转头、压低，看向湖面（竖屏转得少一些）
const REACH = .88;                          // 拾取半径：略大于绒球
const WIND = V(.86, 0, -.51).normalize();   // 自然风：向右、远离镜头
const FRONT = 6.2;                          // 阵风前沿的速度（单位/秒）
const FIRST_GUST = 7;                       // 不碰的话，第一阵风什么时候来
const PAN_PAUSE = 1.2;                      // 访客停手多久之后开始摇
const PAN_LIMIT = 6;                        // 第一批种子离开后最迟多久开始摇
const PAN_SECONDS = 3.6;
const TAP_SECONDS = .3;
const HOLD_SECONDS = .35;
const BLOW_EVERY = .085;
const GUIDE_HEIGHT = .75;                   // 导引的种子悬在倒影上方多高
const fovFor = (aspect) => Math.min(78, 2 * Math.atan(.344 * Math.max(1, 1.32 / aspect)) * 180 / Math.PI);

export function create(ctx) {
  const { scene, camera } = ctx;
  ctx.sun.position.set(8.2, 9.4, -13);
  const flower = createFlower(ctx, CENTER);
  const backdrop = createBackdrop(ctx);
  const mirage = createMirage(ctx);
  const water = createWater(ctx, { backdrop, mirage });
  const blades = createBlades(scene, WIND);
  const eyes = createEyes(ctx);
  const windStrokes = createWind(ctx, WIND);
  const rng = random(20261229);
  const ray = new T.Raycaster(), ndc = new T.Vector2(), spot = V();
  const sphere = new T.Sphere(CENTER.clone(), REACH);
  const contactTarget = V(0, 1, 0), contact = V(0, 1, 0), eye = V(), focus = V(), lakeFocus = V();
  const pointer = { nx: 0, ny: 0 }, parallax = { x: 0, y: 0 }, guide = V(), scratch = V();
  const landings = [];

  let t = 0, hoverTarget = 0, hover = 0, idle = 0, done = false, firstAt = null, panAt = null, pan = 0;
  let press = null, blowAt = 0;
  let gust = null, nextGust = FIRST_GUST, gusts = 0, leadAt = null;
  const exit = { lead: null, kept: flower.kept, released: 0, total: SEEDS, guide: null, window: mirage.window.clone() };

  function hit(info) {
    ndc.set(info.nx, info.ny);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectSphere(sphere, spot);
  }

  // 没离开的种子里，离 dir 最近的前 count 粒
  function nearest(dir, count, minDot = -1) {
    const list = [];
    for (let i = 0; i < SEEDS; i++) {
      if (flower.isReleased(i) || i === flower.kept) continue;
      const d = flower.axes[i].dot(dir);
      if (d > minDot) list.push([d, i]);
    }
    list.sort((a, b) => b[0] - a[0]);
    return list.slice(0, count).map(([, i]) => i);
  }

  // 每粒种子离开后的去处：多数留在湖面上空或落到水里，少数随风飘走；带微光的那粒去当导引
  function planFor(i) {
    if (i === flower.lead) return { mode: MODE.guide };
    const roll = rng();
    if (roll < .38) return { mode: MODE.hover, rest: V(-1 + rng() * 7.5, 1 + rng() * 2.2, 14.5 + rng() * 7.5), radius: .7 + rng() * 1.5 };
    if (roll < .66) {
      const rest = V(-2 + rng() * 9, 0, 11 + rng() * 10), landAge = 4.5 + rng() * 5;
      landings.push({ at: t + landAge, x: rest.x, z: rest.z, done: false });
      return { mode: MODE.land, rest, landAge };
    }
    return { mode: MODE.away };
  }

  function release(i, when, dir, strength) {
    if (flower.isReleased(i)) return;
    // 带微光的那一粒永远顺风走：它是导引
    flower.release(i, when, i === flower.lead ? WIND : scratch.copy(dir).multiplyScalar(strength), planFor(i));
    exit.released++;
    if (i === flower.lead) leadAt = when;
  }

  // 一阵风：前沿先扫过近草，再到绒球迎风的一侧，种子从那一侧开始剥开
  function startGust() {
    const strength = gusts ? .62 + rng() * .38 : .8;
    const count = gusts ? 3 + Math.round(strength * 6) : 4;
    gust = { t0: t, strength, from: blades.from };
    gusts++;
    nextGust = t + 1.9 + rng() * 1.3;
    blades.gust(t, strength);
    windStrokes.gust(t, strength);
    const order = [];
    for (let i = 0; i < SEEDS; i++) {
      if (flower.isReleased(i) || i === flower.kept || i === flower.lead) continue;
      const a = flower.axes[i];
      order.push([CENTER.x * WIND.x + CENTER.z * WIND.z + (a.x * WIND.x + a.z * WIND.z) * .66 + rng() * .12, i]);
    }
    order.sort((a, b) => a[0] - b[0]);
    const leadAlong = CENTER.x * WIND.x + CENTER.z * WIND.z + (flower.axes[flower.lead].x * WIND.x + flower.axes[flower.lead].z * WIND.z) * .66;
    if (!flower.isReleased(flower.lead)) release(flower.lead, t + (leadAlong - gust.from) / FRONT, WIND, 1);
    for (const [along, i] of order.slice(0, count)) release(i, t + (along - gust.from) / FRONT + rng() * .1, WIND, strength);
  }

  function tap() {
    // 先朝按的方向轻轻弹开，再被风带走
    const dir = scratch.copy(press.dir).multiplyScalar(.6).addScaledVector(WIND, .8).normalize();
    nearest(press.dir, 3, .3).forEach((i, k) => release(i, t + .03 * k, dir, .7));
    flower.nod(.6);
  }

  function pointerEvent(type, info) {
    pointer.nx = info.nx;
    pointer.ny = info.ny;
    const p = type === 'leave' ? null : hit(info);
    if (p) contactTarget.copy(p).sub(CENTER).normalize();
    hoverTarget = p ? 1 : 0;
    if (type === 'down') {
      press = p ? { x: info.x, y: info.y, w: info.w, t0: t, at: t, moved: 0, blowing: false, dir: contactTarget.clone() } : null;
      if (press) idle = 0;
    } else if (type === 'move') {
      if (!press) return;
      const step = Math.hypot(info.x - press.x, info.y - press.y);
      const dx = info.x - press.x, dy = info.y - press.y;
      press.x = info.x;
      press.y = info.y;
      press.moved += step;
      if (step > 0) idle = 0;
      // 捋：指针经过的地方，种子跟着下来；越快带得越多、飞得越远
      const speed = step / Math.max(1 / 240, t - press.at) / press.w;
      press.at = t;
      if (p && step > 1.5) {
        const count = 1 + Math.min(3, Math.floor(speed / .9));
        const dir = V(Math.sign(dx) * .86, Math.sign(dy) * -.3, -.51).normalize();
        for (const i of nearest(contactTarget, count, .86)) release(i, t, dir, .6 + Math.min(1, speed / 2));
        flower.nod(.25);
      }
    } else if (type === 'up') {
      if (press && !press.blowing && press.moved < 8 && t - press.t0 < TAP_SECONDS) tap();
      press = null;
      idle = 0;
    } else if (type === 'cancel' || type === 'leave') {
      press = null;
    }
  }

  function update(dt, env) {
    t += dt;
    idle += dt;
    hover += (hoverTarget - hover) * (1 - Math.exp(-dt * 10));
    contact.lerp(contactTarget, 1 - Math.exp(-dt * 14)).normalize();

    // 长按吹气：从按住的那一侧开始，一粒一粒地带走；吹得越久，范围越开
    if (press && !press.blowing && t - press.t0 >= HOLD_SECONDS && press.moved < 8) {
      press.blowing = true;
      press.since = t;
      blowAt = t;
      blades.gust(t, .5);
      windStrokes.gust(t, .5);
    }
    if (press?.blowing && t >= blowAt) {
      blowAt = t + BLOW_EVERY;
      const [i] = nearest(contact, 1, Math.max(-1, .3 - .3 * (t - press.since)));
      if (i !== undefined) release(i, t, scratch.copy(WIND).addScaledVector(flower.axes[i], .35).normalize(), .95);
      idle = 0;
    }

    if (t >= nextGust) startGust();
    // 落到水里的种子各荡开一圈涟漪
    for (const landing of landings) {
      if (!landing.done && t >= landing.at) {
        landing.done = true;
        water.drop(landing.x, landing.z, .7);
      }
    }

    // 镜头：第一批种子离开、访客停手后，原地转头、压低，顺着种子飘的方向看向湖面；
    // 相机不挪位置，近景草叶就仍压在两角。另有极慢的推近与漂移，随指针有一点点视差。
    if (firstAt === null && exit.released >= 3) firstAt = t;
    if (panAt === null && firstAt !== null && (idle >= PAN_PAUSE || t - firstAt >= PAN_LIMIT)) panAt = t;
    pan = panAt === null ? 0 : smooth(panAt, panAt + PAN_SECONDS, t);
    lakeFocus.lerpVectors(FOCUS_NARROW, FOCUS_LAKE, smooth(.7, 1.4, camera.aspect));
    const follow = 1 - Math.exp(-dt * 2.2);
    parallax.x += (pointer.nx - parallax.x) * follow;
    parallax.y += (pointer.ny - parallax.y) * follow;
    eye.copy(EYE);
    eye.x += .035 * Math.sin(t * .19) - parallax.x * .03;
    eye.y += .012 * Math.sin(t * .23 + 1) + parallax.y * .02;
    eye.z -= .09 * smooth(0, 9, t) * (1 - pan);
    focus.lerpVectors(FOCUS, lakeFocus, pan);
    camera.position.copy(eye);
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    camera.lookAt(focus);

    // 导引点：倒影里那扇窗的暖光落在水面的位置，带微光的那粒种子悬在它上方
    const k = (camera.position.y - GUIDE_HEIGHT) / (camera.position.y + mirage.window.y);
    guide.set(mirage.window.x, -mirage.window.y, mirage.window.z).sub(camera.position).multiplyScalar(k).add(camera.position);
    exit.guide = guide.clone();

    flower.update(t, hover, contact, guide);
    blades.update(t);
    windStrokes.update(t, dt);
    eyes.update(t, dt, pointer, camera);
    backdrop.update(t, 1, 0);   // 镜头摆好之后再摆背景
    if (env?.draw !== false) water.render(t);   // 出画面之前，再从镜像相机画一遍倒影

    if (leadAt !== null) exit.lead = flower.leadState(t);
    done = pan >= 1;
  }

  return {
    update,
    pointer: pointerEvent,
    exit,
    ready: backdrop.ready,
    get done() { return done; },
    debug: () => ({
      t, hover, gusts, pressing: !!press, blowing: !!press?.blowing, pan,
      released: exit.released, total: SEEDS, lead: leadAt, leadAge: leadAt === null ? null : t - leadAt, done,
      modes: Array.from(flower.modes).reduce((count, mode, i) => { if (flower.isReleased(i)) count[mode]++; return count; }, [0, 0, 0, 0]),
      landed: landings.filter((l) => l.done).length, eyes: eyes.state,
      exit: exit.lead && { p: exit.lead.position.toArray(), v: exit.lead.velocity.toArray() },
    }),
    dispose() {
      flower.dispose();
      backdrop.dispose();
      water.dispose();
      mirage.dispose();
      blades.dispose();
      eyes.dispose();
      windStrokes.dispose();
    },
  };
}
