// A1 绒球：逆光的蒲公英。访客碰、捋、长按吹气，种子分批离开；不碰，风也会带走一些。
// 来源：澄 preview/cheng/flower.js（codex/cheng-tide @ c6e2a25），按 docs/打磨计划.md 第 2、3 节改造。
// 交接：被风带走的那一粒（lead）的位置与速度放在 exit 里，下一段（A2 跟住一粒）从这里接。
import * as T from 'three';
import { V, smooth, random } from '../../lib/geometry.js';
import { createFlower, SEEDS } from './flower.js';
import { createBackdrop } from './backdrop.js';
import { createBlades } from './blades.js';

export const meta = { id: 'a1-flower', title: '绒球' };

const CENTER = V(-1.03, 1.68, 24);
const EYE = V(.1, 1.69, 28.1);
const FOCUS = V(-.7, 1.64, 24);
const REACH = .88;                          // 拾取半径：略大于绒球
const WIND = V(.86, 0, -.51).normalize();   // 自然风：向右、远离镜头
const FRONT = 6.2;                          // 阵风前沿的速度（单位/秒）
const FIRST_GUST = 2.4;                     // 不碰的话，第一阵风什么时候来
const TAP_SECONDS = .3;
const HOLD_SECONDS = .35;
const BLOW_EVERY = .085;
const fovFor = (aspect) => Math.min(78, 2 * Math.atan(.344 * Math.max(1, 1.32 / aspect)) * 180 / Math.PI);

export function create(ctx) {
  const { scene, camera } = ctx;
  ctx.sun.position.set(8.2, 9.4, -13);
  const flower = createFlower(ctx, CENTER);
  const backdrop = createBackdrop(ctx);
  const blades = createBlades(scene, WIND);
  const rng = random(20261227);
  const ray = new T.Raycaster(), ndc = new T.Vector2(), spot = V();
  const sphere = new T.Sphere(CENTER.clone(), REACH);
  const contactTarget = V(0, 1, 0), contact = V(0, 1, 0), eye = V(), scratch = V();
  const pointer = { nx: 0, ny: 0 }, parallax = { x: 0, y: 0 };

  let t = 0, hoverTarget = 0, hover = 0, idle = 0, done = false;
  let press = null, blowAt = 0;
  let gust = null, nextGust = FIRST_GUST, gusts = 0, leadAt = null;
  const exit = { lead: null, kept: flower.kept, released: 0, total: SEEDS };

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

  function release(i, when, dir, strength) {
    if (flower.isReleased(i)) return;
    // 被带走的那一粒永远顺风走：下一段的镜头要跟着它
    flower.release(i, when, i === flower.lead ? WIND : scratch.copy(dir).multiplyScalar(strength));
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

  function update(dt) {
    t += dt;
    idle += dt;
    hover += (hoverTarget - hover) * (1 - Math.exp(-dt * 10));
    contact.lerp(contactTarget, 1 - Math.exp(-dt * 14)).normalize();

    // 长按吹气：从按住的那一侧开始，一粒一粒地带走
    if (press && !press.blowing && t - press.t0 >= HOLD_SECONDS && press.moved < 8) {
      press.blowing = true;
      press.since = t;
      blowAt = t;
      blades.gust(t, .5);
    }
    if (press?.blowing && t >= blowAt) {
      blowAt = t + BLOW_EVERY;
      // 吹得越久，能带走的范围越开：先是按住的这一侧，最后是整球
      const [i] = nearest(contact, 1, Math.max(-1, .3 - .3 * (t - press.since)));
      if (i !== undefined) release(i, t, scratch.copy(WIND).addScaledVector(flower.axes[i], .35).normalize(), .95);
      idle = 0;
    }

    if (t >= nextGust) startGust();

    // 镜头：极慢的推近与漂移，随指针有一点点视差（视差要慢慢跟上，不能跟着指针跳）
    const follow = 1 - Math.exp(-dt * 2.2);
    parallax.x += (pointer.nx - parallax.x) * follow;
    parallax.y += (pointer.ny - parallax.y) * follow;
    eye.set(EYE.x + .035 * Math.sin(t * .19) - parallax.x * .03, EYE.y + .012 * Math.sin(t * .23 + 1) + parallax.y * .02, EYE.z - .09 * smooth(0, 9, t));
    camera.position.copy(eye);
    camera.fov = fovFor(camera.aspect);
    camera.updateProjectionMatrix();
    camera.lookAt(FOCUS);

    flower.update(t, hover, contact);
    blades.update(t);
    backdrop.update(t, 1, 0);   // 镜头摆好之后再摆背景

    // 交接：被带走的那一粒已经离开花球，访客也停手了
    if (leadAt !== null) exit.lead = flower.leadState(t);
    done = leadAt !== null && t - leadAt >= .9 && (idle >= .6 || t - leadAt >= 2.6);
  }

  return {
    update,
    pointer: pointerEvent,
    exit,
    ready: backdrop.ready,
    get done() { return done; },
    debug: () => ({
      t, hover, gusts, pressing: !!press, blowing: !!press?.blowing,
      released: exit.released, total: SEEDS, lead: leadAt, leadAge: leadAt === null ? null : t - leadAt, done,
      exit: exit.lead && { p: exit.lead.position.toArray(), v: exit.lead.velocity.toArray() },
    }),
    dispose() {
      flower.dispose();
      backdrop.dispose();
      blades.dispose();
    },
  };
}
