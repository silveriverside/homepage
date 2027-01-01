// A1–A5 水边的绒球 → 湖 → 城堡升起：一条不切的长镜头。
// 逆光的蒲公英站在湖边，旁边就是湖里的倒影（它自己的，和整座城堡）。访客碰、捋、长按吹气，种子分批离开；
// 不碰，7 秒后风也会带走一些。种子之后留在湖面上空或落到水里，镜头顺着它们飘的方向原地摇向湖面。
// 摇定之后可以在倒影上画一笔；画外来的波、岸边回波、笔迹和落水种子的涟漪叠到阈值，水面隆起成水丘，
// 裹住城堡再退去，城堡留在原地。带微光的那粒种子（lead）悬在最早那扇窗的倒影上方，下一段从这里接。
// 来源：澄 preview/cheng/flower.js、lake.js、waves.js、echo.js、house.js（codex/cheng-tide @ c6e2a25），
// 按 docs/打磨计划.md 第 2 节（2026-12-29 定稿）改造。
import * as T from 'three';
import { V, smooth, random } from '../../lib/geometry.js';
import { createFlower, SEEDS, MODE } from './flower.js';
import { createBackdrop } from './backdrop.js';
import { createWater } from './water.js';
import { createCastle } from './castle.js';
import { createBlades } from './blades.js';
import { createEyes } from './eyes.js';
import { createWind } from './wind.js';
import { echo } from './echo.js';

export const meta = { id: 'a1-flower', title: '水边的绒球 → 湖 → 城堡升起' };

const CENTER = V(-1.03, 1.68, 24);
const EYE = V(.1, 1.69, 28.1), FOCUS = V(-.7, 1.64, 24);                       // 先偏向蒲公英
// 第一眼看见水里的两道倒影，才慢慢靠近。竖幅自己就有足够的水面。
const FIRST_EYE = V(.21, 1.56, 30.04), FIRST_FOCUS = V(.54,.58,24);
const FOCUS_LAKE = V(2.19, .36, 9.2), FOCUS_NARROW = V(.53, .36, 9.1);            // 再原地转头、压低，看向湖面（竖屏转得少一些）
const SURGE_EYE = V(.9, 1.5, 22.5), SURGE_FOCUS = V(4.3, 2.6, -.6);               // 水丘起来时贴近看
const HOME_EYE = V(-.6, 2.4, 31), HOME_FOCUS = V(3.2, 4.2, 0);                    // 水退后拉开：城堡与蒲公英同框
const HOME_EYE_NARROW = V(-.6, 2.6, 34), HOME_FOCUS_NARROW = V(6, 6, 0);          // 竖屏的同一时刻
const REACH = .88;                          // 拾取半径：略大于绒球
const WIND = V(.86, 0, -.51).normalize();   // 自然风：向右、远离镜头
const FRONT = 6.2;                          // 阵风前沿的速度（单位/秒）
const FIRST_GUST = 7;                       // 不碰的话，第一阵风什么时候来
const PAN_PAUSE = 1.2;                      // 访客停手多久之后开始摇
const HELD_OPEN = 10;                       // 自然开场给足读图时间，主动放飞可以提前离开
const PAN_SECONDS = 3.6;
const TAP_SECONDS = .3;
const HOLD_SECONDS = .35;
const BLOW_EVERY = .085;
const GUIDE_HEIGHT = .75;                   // 导引的种子悬在倒影上方多高
const SIM_LEAD = 3.2;                       // 摇定之后波纹模拟的时钟从 3.2 秒起算：画外来的第一道波约 3.6 秒后到
const DRAW_UNTIL = .6;                      // 水丘开始隆起之后就不能再画了
const fovFor = (aspect) => Math.min(78, 2 * Math.atan(.344 * Math.max(1, 1.32 / aspect)) * 180 / Math.PI);

export function create(ctx) {
  const { scene, camera } = ctx;
  ctx.sun.position.set(8.2, 9.4, -13);
  const flower = createFlower(ctx, CENTER);
  const backdrop = createBackdrop(ctx);
  const castle = createCastle(ctx);
  const stroke = echo(), trace = stroke.onLake(castle.offset);
  const water = createWater(ctx, { backdrop, castle, trace });
  const blades = createBlades(scene, WIND);
  const eyes = createEyes(ctx);
  const windStrokes = createWind(ctx, WIND);
  // 折射只取水体之后的建筑和天光，避免前景的种子、笔迹和草叶在水里再出现一次。
  for (const root of [castle.group, backdrop.mesh, ctx.sky, ctx.sun]) {
    root.traverse((object) => object.layers.enable(1));
  }
  const rng = random(20261229);
  const ray = new T.Raycaster(), ndc = new T.Vector2(), spot = V();
  const sphere = new T.Sphere(CENTER.clone(), REACH), lakePlane = new T.Plane(V(0, 1, 0), 0);
  const contactTarget = V(0, 1, 0), contact = V(0, 1, 0), eye = V(), focus = V(), lakeFocus = V(), homeEye = V(), homeFocus = V();
  const pointer = { nx: 0, ny: 0 }, parallax = { x: 0, y: 0 }, guide = V(), scratch = V();
  const landings = [];

  let byHand = false, approach = 0;
  let t = 0, hoverTarget = 0, hover = 0, idle = 0, done = false, firstAt = null, panAt = null, pan = 0;
  let press = null, blowAt = 0, passing = null;
  let gust = null, nextGust = FIRST_GUST, gusts = 0, leadAt = null;
  const breach = new T.Vector2(2.1, 18.6);
  const destination = breach.clone(), resting = breach.clone(), openingAt = breach.clone();
  let glimpse = 0, openedAt = null, lastTouch = -10, response = 0;
  let strikes=0,knock=0,crestSide = 0, roll = 0, arrival = 0, crestAt = null, lakeAt = null, lifted = 0, emergence = 0, energy = 0, peak = 0, drawing = false, lastPoint = null;
  const exit = { lead: null, kept: flower.kept, released: 0, total: SEEDS, guide: null, window: castle.window.clone(), emergence: 0, castle: false, stroke: 0 };

  function aim(info) {
    ndc.set(info.nx, info.ny);
    camera.updateMatrixWorld();
    ray.setFromCamera(ndc, camera);
    return ray.ray;
  }
  function hit(info) {
    return aim(info).intersectSphere(sphere, spot);
  }
  // 指针落在水面上的哪一点（只算波纹模拟范围内的）
  function lakePoint(info) {
    const p = aim(info).intersectPlane(lakePlane, spot);
    if (!p) return null;
    return Math.abs(p.x - castle.offset.x) < 15.5 && Math.abs(p.z - castle.offset.z - 12) < 15.5 ? p : null;
  }
  // 按湖面上的路程布波源。拖动只收到一次 move，也能留下连续的笔迹。
  const spacing = .31, pen = V();
  let untilNext = spacing, wetAt = -10;
  function mark(info, p) {
    const tip = { p:p.clone(), x:info.x/info.w, y:info.y/info.h, now:info.now,
      depth:Math.max(.01, -pen.copy(p).applyMatrix4(camera.matrixWorldInverse).z) };
    if (!lastPoint) {
      stroke.record(tip.x,tip.y,p,tip.now);
      water.impulse(p.x,p.z);
      untilNext = spacing;
    } else {
      const from = lastPoint;
      if (from.x === tip.x && from.y === tip.y) return;
      const length = p.distanceTo(from.p);
      for (; untilNext <= length && length > 0; untilNext += spacing) {
        const u = untilNext / length;
        pen.lerpVectors(from.p,p,u);
        // 透视下近的一段在屏幕上占的距离更长。保留屏幕上的折返和实际用时。
        const v = tip.depth*u / (from.depth*(1-u) + tip.depth*u);
        const ink = stroke.record(T.MathUtils.lerp(from.x,tip.x,v), T.MathUtils.lerp(from.y,tip.y,v), pen,
          T.MathUtils.lerp(from.now,tip.now,v));
        if (ink) wetAt = t;
        // 连续推水会带动更宽的波前。起笔处仍是小涟漪，回波能否赶上由网格传播决定。
        water.sweep(pen.x,pen.z,spacing*(p.x-from.p.x)/length,spacing*(p.z-from.p.z)/length);
      }
      untilNext -= length;
    }
    lastPoint = tip;
    if (emergence <= 0 && lakeAt !== null && lakeAge() < 4.9) {
      lastTouch = t;
      destination.set(T.MathUtils.clamp(p.x, -4.4, 7.7), T.MathUtils.clamp(p.z, 13.1, 23.6));
      if (openedAt === null) {
        openedAt = t;
        breach.copy(destination);
      }
    }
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
  function planFor(i, when) {
    if (i === flower.lead) return { mode: MODE.guide };
    const choice = rng();
    if (choice < .38) return { mode: MODE.hover, rest: V(-1 + rng() * 7.5, 1 + rng() * 2.2, 14.5 + rng() * 7.5), radius: .7 + rng() * 1.5 };
    if (choice < .66) {
      const rest = V(-2 + rng() * 9, 0, 11 + rng() * 10), landAge = 4.5 + rng() * 5;
      rest.y = .49 + .64 * (landAge - 4.5) / 5;
      landings.push({ i, at: when + landAge, x: rest.x, z: rest.z, done: false });
      return { mode: MODE.land, rest, landAge };
    }
    return { mode: MODE.away };
  }

  function release(i, when, dir, strength, manual = false) {
    if (flower.isReleased(i)) return;
    // 带微光的那一粒永远顺风走：它是导引
    flower.release(i, when, i === flower.lead ? WIND : scratch.copy(dir).multiplyScalar(strength), planFor(i, when));
    if (manual) byHand = true;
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
    const dir = press.dir.clone().multiplyScalar(.6).addScaledVector(WIND, .8).normalize();
    nearest(press.dir, 3, .3).forEach((i, k) => release(i, t + .03 * k, dir, .7, true));
    flower.nod(.6);
  }

  // 在接触的弧线上等距采样。即使浏览器合并了事件，稀疏的一笔也会扫到中间的冠毛。
  const tangent = V(), along = V(), touch = V();
  function comb(info) {
    const dx = info.x - press.x, dy = info.y - press.y;
    const distance = Math.hypot(dx, dy);
    if (!distance || (!press.dragging && distance < 8)) return;
    idle = 0;
    press.dragging = true;
    const n = Math.ceil(Math.min(96, distance / 4));
    const span = Math.max(.5, info.now - press.stamp) / n;
    tangent.set(dx, -dy, 0).applyQuaternion(camera.quaternion).normalize();
    for (let j = 1; j <= n; j++) {
      const x = press.x + dx * j / n, y = press.y + dy * j / n;
      const p = hit({ nx: x * 2 / info.w - 1, ny: 1 - y * 2 / info.h });
      if (!p) {
        press.touching = false;
        continue;
      }
      touch.copy(p).sub(CENTER).normalize();
      if (press.touching) {
        // 02 的路程 × 速度。用事件自己的时间戳，避免把等待绘制的耗时算在手上。
        const length = Math.acos(T.MathUtils.clamp(press.from.dot(touch), -1, 1)) * .0185;
        const speed = Math.min(.6, length * 1000 / span);
        flower.brush(touch, along.copy(tangent).multiplyScalar(length), 1);
        press.strokes += length * (.5 + 2 * speed) * 2.32;
        const count = Math.floor(press.strokes / .004);
        if (count > 0) {
          press.strokes -= count * .004;
          along.copy(tangent).addScaledVector(WIND, .41).normalize();
          for (const i of nearest(touch, count, .69)) release(i, t, along, .69 + speed, true);
        }
      }
      press.from.copy(touch);
      press.touching = true;
    }
    press.stamp = info.now;
    press.x = info.x;
    press.y = info.y;
  }

  // 在波面停住手，才敢把脸凑近去看。沿水走的一笔仍交给波纹模拟。
  // 区分正在落笔、低头细看和抬头。松开之后才让画外的下一道浪接着赶来。
  let waiting=null,seeing=false,lean=0,spent=0,dipAt=0,settled=0;
  const direction=new T.Vector2(),glance=new T.Vector2();
  const lakeAge=()=>lakeAt===null?0:t-lakeAt-spent;
  const canStay=()=>lakeAt!==null&&lakeAge()<4.61&&emergence===0;
  function look(down){
    if(seeing===down)return;
    seeing=down;
    if(down){
      drawing=false;lastPoint=null;
      ctx.audio?.action('water');
      ctx.canvas.setAttribute('aria-label','湖底。拖动或用方向键看一看，松手后回到水面。');
    }else{
      direction.set(0,0);
      ctx.canvas.setAttribute('aria-label',lakeLabel);
    }
  }
  const lakeLabel='在水面拂出一笔。手指停住不动，或按住 E 看水底。';
  function letGo(){waiting=null;look(false);}
  // 按住 E 切到声场开关时，松键不会落在画布上。
  const leaveCanvas=()=>{if(waiting?.key)letGo();};
  ctx.canvas.addEventListener('blur',leaveCanvas);
  function key(e){
    if(seeing&&e.type==='keydown'&&e.code==='Escape'){letGo();return true;}
    if(e.code==='KeyE'){
      if(e.type==='keyup'){
        if(!waiting?.key)return false;
        letGo();return true;
      }
      if(!canStay()||(waiting&&!waiting.key)||drawing)return false;
      if(!e.repeat){
        waiting={key:true};
        if(openedAt===null)openedAt=t;
        look(true);
      }
      return true;
    }
    if(!seeing||e.type!=='keydown')return false;
    const delta={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,-1],ArrowUp:[0,1]}[e.code];
    if(!delta)return false;
    direction.x=T.MathUtils.clamp(direction.x+.16*delta[0],-1,1);
    direction.y=T.MathUtils.clamp(direction.y+.21*delta[1],-1,1);
    return true;
  }
  function dwell(dt){
    if(waiting&&!seeing){
      if(!canStay())waiting=null;
      else if(t-waiting.since>.39){
        direction.set(waiting.nx,waiting.ny);
        look(true);
      }
    }
    if(seeing||dipAt>.02){
      spent+=dt;
      water.ripple(dt);
    }
    dipAt=T.MathUtils.clamp(dipAt+(seeing ? .87 : -.84)*dt,0,1);
    lean=smooth(0,1,dipAt);
    glance.lerp(direction,1-Math.exp(-dt*3.4));
  }

  function pointerEvent(type, info) {
    pointer.nx = info.nx;
    pointer.ny = info.ny;
    if(waiting&&!waiting.key){
      if(type==='move'&&seeing){
        direction.x=T.MathUtils.clamp(info.nx+1.11*(info.nx-waiting.nx),-1,1);
        direction.y=T.MathUtils.clamp(info.ny+1.41*(info.ny-waiting.ny),-1,1);
      }else if(type==='move'&&Math.hypot(info.x-waiting.x,info.y-waiting.y)>9)waiting=null;
      else if(type==='move')return;
      else if(type==='cancel'||type==='up'||type==='leave')letGo();
    }
    if(seeing)return;
    const p = type === 'leave' || type === 'cancel' || pan >= 1 ? null : hit(info);
    if (p) contactTarget.copy(p).sub(CENTER).normalize();
    hoverTarget = p ? 1 : 0;
    if (!press && type === 'move' && p) {
      if (passing) {
        tangent.set(info.x - passing.x, passing.y - info.y, 0).applyQuaternion(camera.quaternion);
        tangent.setLength(Math.min(.004, passing.dir.distanceTo(contactTarget) * .0185));
        flower.brush(contactTarget, tangent, .34);
      }
      passing = { x: info.x, y: info.y, dir: contactTarget.clone() };
    } else {
      passing = null;
    }
    if (type === 'down') {
      if (p) {
        press = { x: info.x, y: info.y, t0: t, stamp: info.now, strokes: 0,
          dragging: false, blowing: false, touching: true, dir: contactTarget.clone(), from: contactTarget.clone() };
        idle = 0;
      } else if (pan >= 1 && emergence < DRAW_UNTIL) {
        // 摇定之后，按在水面上就是画一笔
        const at = lakePoint(info);
        if (at) {
          if(canStay())waiting={...info,since:t};
          drawing = true;
          lastPoint = null;
          stroke.draft(info.now);
          mark(info, at);
        }
      }
    } else if (drawing) {
      if (type === 'move' || type === 'up') {
        const at = lakePoint(info);
        if (at) mark(info, at);
        else drawing = false;
      }
      if (type !== 'move') drawing = false;
    } else if (type === 'move') {
      if (press) comb(info);
    } else if (type === 'up') {
      if (press) comb(info);
      if (press && !press.blowing && !press.dragging && t - press.t0 < TAP_SECONDS) tap();
      press = null;
      idle = 0;
    } else if (type === 'cancel' || type === 'leave') {
      press = null;
    }
  }

  function update(dt, env) {
    // 交接后由跟拍段先摆相机，再更新同一片湖的倒影。一个画面只渲染一遍湖。
    if (!env.active) return;
    t += dt;
    idle += dt;
    hover += (hoverTarget - hover) * (1 - Math.exp(-dt * 10));
    contact.lerp(contactTarget, 1 - Math.exp(-dt * 14)).normalize();

    // 长按吹气：从按住的那一侧开始，一粒一粒地带走；吹得越久，范围越开
    if (press && !press.blowing && t - press.t0 >= HOLD_SECONDS && !press.dragging) {
      press.blowing = true;
      press.since = t;
      blowAt = t;
      blades.gust(t, .5);
      windStrokes.gust(t, .5);
    }
    while (press?.blowing && t >= blowAt) {
      blowAt += BLOW_EVERY;
      const [i] = nearest(contact, 1, Math.max(-1, .3 - .3 * (t - press.since)));
      if (i !== undefined) release(i, t, scratch.copy(WIND).addScaledVector(flower.axes[i], .35).normalize(), .95, true);
      idle = 0;
    }

    if (t >= nextGust && emergence < .25) startGust();

    // 落到水里的种子各荡开一圈涟漪
    for (const landing of landings) {
      if (!landing.done && t >= landing.at) {
        landing.done = true;
        water.impulse(landing.x, landing.z, .5, 1.2);
      }
    }

    // 湖面：摇定之后波纹模拟开始走；叠到阈值，水面隆起成水丘，裹住城堡再退去
    if (lakeAt === null && pan >= 1) {
      lakeAt=t;
      ctx.canvas.setAttribute('aria-label',lakeLabel);
    }
    dwell(dt);
    if (lakeAt !== null) {
      const sim = water.advance(SIM_LEAD + lakeAge());
      emergence = sim.crest === Infinity ? 0 : Math.max(0, SIM_LEAD + lakeAge() - sim.crest);
      energy = sim.energy;
      if (sim.crest !== Infinity) {
        crestAt = lakeAt + spent + sim.crest - SIM_LEAD;
        crestSide = sim.bias;
        roll = sim.turn;
        arrival = sim.fall;
        strikes=sim.hit;
        knock=sim.plan[strikes-1]?.x??0;
      }
      peak = sim.peak;
    } else {
      water.ripple(dt);
    }

    if (drawing && emergence >= DRAW_UNTIL) drawing = false;
    // 拂水从落笔处透开，没落笔时风也会带来一次短暂的透视。
    if (lakeAt !== null && openedAt === null && lakeAge() > 1.15) openedAt = t;
    const age = openedAt === null ? 0 : t - openedAt;
    // 模拟在湖面时钟到 5.4 秒后才可能触发合浪，提前收拢透视，避免晚落笔时突然抬头。
    const returnToLake = lakeAt === null ? 0 : smooth(4.12, 5.34, lakeAge());
    // 划得很远时也先在指下透开，收笔后再让视线沿着回流落到暖窗上。
    const after = t-lastTouch;
    openingAt.copy(destination).lerp(resting, .92 * smooth(.05,.81,after));
    breach.lerp(openingAt, 1-Math.exp(-dt*2.33));
    const windGap = smooth(0, 1.41, age) * (1 - smooth(2.43, 3.59, age));
    // 风开的第一道缝合上后，迟来的手也能拨开一小片。合浪前把视线交回水面。
    response += (.78 * (1-smooth(.36,1.43,after)) - response) * (1-Math.exp(-dt*4.28));
    // 划动时的视角仍跟着指尖。收笔后让亮浪过去，再给水下的楼群留一瞬。
    const clearing = smooth(.12,.61,t-wetAt) * (1 - smooth(1.24,2.4,t-wetAt));
    glimpse = Math.max(lean,Math.max(windGap, response, clearing) * (1 - returnToLake));
    floatSeeds();

    // 镜头：第一批种子离开、访客停手后，原地转头看向湖面；水丘起来时贴近看，水退后拉开。
    moveCamera(dt);
    flower.update(t, hover, contact, guide, lift, smooth(.54,2.17,emergence));
    blades.update(t, ctx.motion);
    windStrokes.update(t, dt);
    eyes.update(t, dt, pointer, camera);
    backdrop.update(t, 1, 0);
    castle.update(emergence, 0, t, Infinity, 0, false, ctx.motion,roll);
    if (env.draw) water.render(t, emergence, glimpse, breach, t - wetAt, lean);
    handover();
  }

  // 触水时刻同时决定波源和落点。合浪传到落点后再托起，水退时迎来一股向外的回水。
  function floatSeeds() {
    lifted = 0;
    for (const landing of landings) {
      const { i, x, z, at } = landing;
      if (t < at - 2.6) continue;
      const r = Math.hypot(x - castle.offset.x + .4, (z - castle.offset.z + 1.1) / .82);
      const front = emergence - (r - 12) * .075;
      const takeoff = smooth(0, 1.5, front) * smooth(-.12, .64, t - at);
      const rest = 1 - smooth(2.55, 5.6, front);
      const rise = takeoff * rest * (.78 + .83 * (.5 + .5 * Math.sin(i * 81.9)));
      const skim = water.level(x, z, emergence, r);
      flower.floatOnLake(i, skim + rise, takeoff, t - at, emergence);
      if (rise > .23) lifted++;
    }
  }

  let lift = 0;
  function moveCamera(dt) {
    // 相机平时不挪位置，近景草叶就仍在两角。另有极慢的推近与漂移，随指针有一点点视差。
    if (firstAt === null && exit.released >= 3) firstAt = t;
    if (panAt === null && !press && firstAt !== null && (byHand || t>=HELD_OPEN)
      && idle >= PAN_PAUSE && t-firstAt>=PAN_PAUSE) panAt = t;
    pan = panAt === null ? 0 : smooth(panAt, panAt + PAN_SECONDS, t);
    const wide = smooth(.7, 1.4, camera.aspect);
    lakeFocus.lerpVectors(FOCUS_NARROW, FOCUS_LAKE, wide);
    homeEye.lerpVectors(HOME_EYE_NARROW, HOME_EYE, wide);
    homeFocus.lerpVectors(HOME_FOCUS_NARROW, HOME_FOCUS, wide);
    const push = smooth(0, 2.1, emergence) * (1 - smooth(2.6, 4.8, emergence));
    const home = smooth(2.6, 5, emergence);
    // 先贴水，等浪盖过窗才随浪抬头。给波峰和水珠留一线天，再顺着退水找到第一盏灯。
    const crest = smooth(.59,2.09,emergence) * (1-smooth(2.54,3.95,emergence));
    const follow = 1 - Math.exp(-dt * 2.2);
    parallax.x += (pointer.nx - parallax.x) * follow;
    parallax.y += (pointer.ny - parallax.y) * follow;
    if (!press) approach += dt;
    const opening = wide * (1 - smooth(1.2, 6.58, approach)) * (1 - pan);
    eye.copy(EYE).lerp(FIRST_EYE, opening);
    eye.x += ctx.motion*(.035 * Math.sin(t * .19) - parallax.x * .03);
    eye.y += ctx.motion*(.012 * Math.sin(t * .23 + 1) + parallax.y * .02);
    eye.z -= .09 * smooth(0, 9, t) * (1 - pan);
    eye.lerp(SURGE_EYE, push * pan).lerp(homeEye, home);
    focus.lerpVectors(FOCUS, lakeFocus, pan).lerp(SURGE_FOCUS, push * pan).lerp(homeFocus, home);
    focus.x += .32 * wide * (1 - pan);
    focus.lerp(FIRST_FOCUS, opening);
    // 合浪时从绒球的右侧经过。收回时让花稍后才进前景，不让最近的绒丝横扫弧廊。
    // 先在低处迎住靠过来的水，再沿先破的那侧探过去。减少动效时只保留构图所需的退让。
    const up = smooth(.08,.92,emergence)*(1-smooth(1.23,2.1,emergence));
    const hurry = smooth(1.31,2.67,emergence)*(1-smooth(2.88,4.55,emergence));
    eye.y -= ctx.motion*(.49*up+.23*crest);
    eye.z -= ctx.motion*(1.01*up);
    eye.x += ctx.motion*(.56*crestSide*up+roll*(.29*up+1.89*hurry));
    focus.x += ctx.motion*(.26*crestSide*up+.41*roll*hurry);
    eye.x -= .22 * crest;
    eye.x += .91 * smooth(2.45,3.12,emergence) * (1.-smooth(3.27,4.84,emergence));
    eye.z += (4.21 - 3.51*wide + 3.47*(1-ctx.motion)*wide) * crest;
    focus.y += (3.47 + wide*1.57) * crest;
    focus.x -= .45 * crest;
    const dip = glimpse * (.45+.55*ctx.motion);
    eye.y += .39 * dip;
    // 落笔时保留原有的取景和投影距离，手指离开后再多看半分水下。
    const target=glimpse>.003&&!drawing?smooth(.08,.82,t-lastTouch):0;
    settled=T.MathUtils.damp(settled,target,5.19,dt);
    focus.y -= (1.04+.6*settled) * dip;
    focus.x += .57 * dip;
    const peer=lean*ctx.motion;
    // 后面的人家看得更远。看向两边时，把镜头也往前送一点，前后的屋檐依次错开。
    eye.x+=peer*(.58*glance.x+1.64);
    eye.z-=peer*2.18;
    eye.y+=peer*.48;
    focus.x+=peer*(5.15*glance.x+.94);
    focus.y+=peer*(2.23*glance.y-2.83);
    camera.position.copy(eye);
    camera.fov = T.MathUtils.lerp(fovFor(camera.aspect), 48.4, opening) + 10.38 * crest * wide - peer*(31.46-25.33*wide);
    camera.updateProjectionMatrix();
    camera.lookAt(focus);

    // 导引点：最早那扇窗的倒影落在水面的位置，带微光的那粒种子悬在它上方；水丘起来时，空中的种子被托高
    const k = (camera.position.y - GUIDE_HEIGHT) / (camera.position.y + castle.window.y);
    guide.set(castle.window.x, -castle.window.y, castle.window.z).sub(camera.position).multiplyScalar(k).add(camera.position);
    lift = 1.6 * smooth(0, 2.2, emergence) * (1 - .45 * smooth(2.6, 4.6, emergence));
    exit.guide = guide;
  }

  function handover() {
    if (leadAt !== null) exit.lead = flower.leadState(t);
    exit.emergence = emergence;
    exit.peak = peak;
    exit.castle = emergence >= 2.46;
    exit.stroke = stroke.count();
    done = emergence > 5.8;
    if (done) {
      ctx.canvas.removeEventListener('blur',leaveCanvas);
      exit.time = t;
      exit.eye = eye.clone();
      exit.focus = focus.clone();
      exit.path = stroke;
      exit.house = castle.group;
      exit.garden=garden;
      exit.matchOpening=matchOpening;
      exit.flower = flower;
      exit.carry = carry;
      exit.portrait=(view,plate,mirror)=>water.portrait(view,plate,mirror,t);
      exit.visible = () => castle.group.visible;
    }
  }

  // 最后一次退镜。把开篇镜头的坐标以花心为原点、按新植株的尺寸换算，
  // 湖岸与后山两处的太阳方向不同，花心和花径在切换的那一刻应当相等。
  function matchOpening(fraction,center,scale) {
    const wide=smooth(.7,1.4,camera.aspect),at=V().lerpVectors(EYE,FIRST_EYE,wide);
    at.y+=.011*Math.sin(1)*ctx.motion;
    const goal=V().copy(FOCUS);goal.x+=.32*wide;goal.lerp(FIRST_FOCUS,wide);
    const target=V().subVectors(goal,at);
    at.sub(CENTER).multiplyScalar(scale).add(center);
    const fov=T.MathUtils.lerp(fovFor(camera.aspect),48.4,wide);
    const current=camera.getWorldDirection(V());
    camera.position.lerp(at,fraction);
    camera.fov=T.MathUtils.lerp(camera.fov,fov,fraction);
    camera.updateProjectionMatrix();
    camera.lookAt(current.lerp(target.normalize(),fraction).add(camera.position));
    camera.updateMatrixWorld();
  }

  // B5 的庭院沿用第一眼那一幅水岸、阳光、玻璃和远山。房子已经留在那里，只有原窗亮着。
  let revisit=false;
  const saved=V(),desire=V(),backTouch=V();
  let lastDip=-1,wake=0;
  function garden(time,dt,mouse,draw,tap) {
    if(!revisit) {
      revisit=true;
      exit.returned=true;
      flower.gather();
      // 房子在远处，拱顶让开开篇的阳光。所有近景仍在原来的岸上。
      castle.group.position.set(3.83,0,-10.4);
      castle.group.scale.setScalar(.54);
      ctx.sun.shadow.needsUpdate=true;
      water.clear();
      water.advance(SIM_LEAD);
      hover=0;press=null;drawing=false;
      ctx.renderer.shadowMap.enabled=true;
    }
    const wide=smooth(.7,1.4,camera.aspect);
    const offset=1.16+2.67*wide;
    if(Math.abs(offset-castle.group.position.x)>.0001)ctx.sun.shadow.needsUpdate=true;
    castle.group.position.x=offset;
    eye.copy(EYE).lerp(FIRST_EYE,wide);
    eye.y+=.011*Math.sin(time*.23+1)*ctx.motion;
    eye.x+=.022*Math.sin(time*.21)*ctx.motion;
    focus.copy(FOCUS);focus.x+=.32*wide;focus.lerp(FIRST_FOCUS,wide);
    focus.x+=.064*mouse.x*ctx.motion;
    camera.position.copy(eye);
    camera.fov=T.MathUtils.lerp(fovFor(camera.aspect),48.4,wide);
    camera.updateProjectionMatrix();camera.lookAt(focus);camera.updateMatrixWorld();
    const point={nx:tap?.x??mouse.x,ny:tap?.y??mouse.y};
    const onFlower=(!!tap||mouse.z>.1)&&hit(point);
    if(onFlower){
      desire.copy(spot).sub(CENTER).normalize();
      contact.lerp(desire,1-Math.exp(-dt*7.4)).normalize();
    }
    hover=T.MathUtils.damp(hover,onFlower?1:0,7.86,dt);
    if(tap||mouse.z>1.17&&time-lastDip>.13) {
      if(onFlower)flower.nod(.68);
      else {
        const pointInLake=lakePoint(point);
        if(pointInLake&&(tap||!wake||pointInLake.distanceTo(backTouch)>.3||time-lastDip>.64)) {
          water.impulse(pointInLake.x,pointInLake.z,.36,2.35);
          wake++;backTouch.copy(pointInLake);
          ctx.audio?.action('water');
        }
      }
      lastDip=time;
    }
    water.ripple(dt);
    flower.update(3.15+time,hover,contact,guide,0);
    backdrop.update(time,1,0);
    blades.update(time+8.91,ctx.motion);
    windStrokes.update(time+8.91,dt);
    eyes.update(time+8.91,dt,point,camera);
    castle.update(1.94,0,time+32,Infinity,0,false,ctx.motion);
    if(draw) water.render(time+8.91,7.9,0,breach);
    const kept=saved.copy(flower.axes[flower.kept]).multiplyScalar(flower.radii[flower.kept]+.08);
    flower.head.localToWorld(kept);
    return {kept:flower.kept,stay:!flower.isReleased(flower.kept),fibre:kept.project(camera).toArray(),
      head:CENTER.clone().project(camera).toArray(),window:castle.window.clone().sub(castle.offset).multiplyScalar(.54).add(castle.group.position).project(camera).toArray(),
      eye:camera.position.toArray(),wake,hover};
  }

  function carry(dt, draw, pose) {
    t += dt;
    emergence += dt;
    // 握住种子之后，身后的浅水波仍要走完，不能把最后一帧的波纹冻在湖上。
    if (pose.water) {
      const sim = water.advance(SIM_LEAD + lakeAge());
      exit.peak = sim.peak;
      if (pose.others > 0) floatSeeds();
    }
    flower.carry(pose.seed, pose.rotation, pose.scale, t, pose.others, pose.light);
    blades.update(t, ctx.motion);
    eyes.update(t, dt, pointer, camera);
    windStrokes.update(t, dt);
    backdrop.update(t, 1, 0);
    castle.update(emergence, 0, t, Infinity, pose.air, pose.inside, ctx.motion,roll);
    // 直接寻址书房会跳过整段飞行的出画帧。窗台是书的承托，即使跳过出画也要交出来。
    castle.group.visible = true;
    water.surface.visible = pose.water;
    if (draw && pose.water) water.render(t, emergence, 0, breach);
  }

  return {
    update,
    pointer: pointerEvent, key, pause:letGo,
    exit,
    ready: backdrop.ready,
    prepare: () => water.prepare(),
    get done() { return done; },
    sound: () => ({place:'lake',progress:t,emergence,roll,strikes,knock,strokes:stroke.count(),lean}),
    debug: () => ({
      t, hover, flower: CENTER.clone().project(camera).toArray(), deflection: flower.deflection, gusts, pressing: !!press, blowing: !!press?.blowing, pan,
      released: exit.released, total: SEEDS, lead: leadAt, leadAge: leadAt === null ? null : t - leadAt, done,
      modes: Array.from(flower.modes).reduce((count, mode, i) => { if (flower.isReleased(i)) count[mode]++; return count; }, [0, 0, 0, 0]),
      landed: landings.filter((l) => l.done).length, lifted, eyes: eyes.state,
      lake: lakeAt, glimpse, seeing,lean,spent, glance:glance.toArray(), breach: breach.toArray(), emergence, energy, crestSide, roll, arrival, strikes, crestAt, peak, drawing, stroke: stroke.count(), castle: emergence >= 2.46,
      exit: exit.lead && { p: exit.lead.position.toArray(), v: exit.lead.velocity.toArray() },
    }),
    dispose() {
      ctx.canvas.removeEventListener('blur',leaveCanvas);
      flower.dispose();
      backdrop.dispose();
      water.dispose();
      castle.dispose();
      blades.dispose();
      eyes.dispose();
      windStrokes.dispose();
    },
  };
}
