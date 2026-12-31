// A6 → A8。种子、镜头和窗都沿用上一段的世界坐标。轨迹在窗前收束，进入同一座屋子的窗台。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { createStudy } from './study.js';

export const meta = { id: 'a6-flight', title: '穿堂风' };
const DOWN = 18.24;
const CONTACT = 16.97;
const REST_SIZE = .195;
const v = (row) => V(row[1], row[2], row[3]);

// 带时刻的三次 Hermite 曲线。相邻段共享切向速度，带路的种子直接继承上一个镜头的速度。
function track(keys, initial = V()) {
  const points = keys.map(v);
  const tangent = keys.map(([t], i) => {
    if (!i) return initial;
    if (i === keys.length - 1) return V();
    return points[i + 1].clone().sub(points[i - 1]).divideScalar(keys[i + 1][0] - keys[i - 1][0]);
  });
  return (time, out) => {
    let i = 0;
    while (i + 2 < keys.length && time > keys[i + 1][0]) i++;
    const span = keys[i+1][0] - keys[i][0];
    const s = T.MathUtils.clamp((time - keys[i][0]) / span, 0, 1);
    const k = s * s * (3 - 2 * s);
    return out.copy(points[i]).multiplyScalar(1-k).addScaledVector(points[i+1], k)
      .addScaledVector(tangent[i], span*s*(1-s)*(1-s))
      .addScaledVector(tangent[i+1], -span*s*s*(1-s));
  };
}

// 首次摆镜前备好书房，只有星图要等到拂过湖面才知道怎么画。
export function prepare(ctx, previous) {
  return createStudy(ctx, previous.window);
}

export function create(ctx, prepared) {
  const { camera } = ctx;
  const pose = { seed: V(), rotation: new T.Quaternion(), scale: 1, air: 0, others: 1, light: 1, water: true };
  const aim = V(), eye = V(), anchor = V(), steer = V(), control = V(), heading = new T.Euler();
  const projected = V(), normal = new T.Quaternion(), last = V(), foot = V(), axis = V();
  const exit = { stroke: null, seed: pose.seed, book: null };
  let landed = 0, open = false;
  let elapsed = 0, t = 0, speed = 1, lastInput = -10, active = false;
  let lake, study, seedPath, eyePath, sightPath, start, altitude = 0, aperture = null, touch = false;

  function enter(previous) {
    if (!previous?.lead || !previous.carry) throw Error('飞行需要水面的导引种子');
    lake = previous;
    exit.stroke = lake.path;
    study = prepared ?? prepare(ctx, lake);
    study.write(lake.path.trace());
    Object.assign(exit,{ study, lake, pose, foot, eye, aim, book: study.book });
    start = lake.lead;
    // 先低掠过水，再遇到沿桥上升的风。弧廊下回旋，过楼梯，最后沿码头上方进入亮窗。
    const finalTouch = study.rest.clone().add(V(0,start.reach * REST_SIZE,0));
    seedPath = track([
      [0, ...start.position.toArray()], [1.7, .64, 1.76, 18.24],
      [3.6, 2.8, 1.32, 13.55], [5, 5.29, 2.16, 8.28],
      [6.5, 6.88, 5.37, 4.84], [7.85, 5.81, 7.67, 2.25],
      [9.06, 4.32, 7.19, 3.1], [10.6, 3.66, 4.64, 4.36],
      [11.7, 3.73, 2.95, 6.75], [12.8, 2.73, 1.63, 6.42],
      [13.96, 2.03, 1.58, 5.12], [14.96, 1.99, 1.54, 4.44],
      [15.65, 2.044, 1.44, 4.148], [16.51, 2.068, 1.301, 3.998],
      [CONTACT, ...finalTouch.toArray()],
    ], start.velocity);
    eyePath = track([
      [0, ...lake.eye.toArray()], [1.7, -.29, 2.54, 26.72],
      [3.6, 1.2, 1.91, 18.19], [5, 4.3, 2.35, 12.4],
      [6.5, 7.34, 4.41, 9.23], [7.85, 7.44, 7.32, 6.12],
      [9.06, 5.79, 8.38, 6.58], [10.6, 4.52, 5.62, 8.2],
      [11.7, 4.07, 3.87, 9.61], [12.8, 2.9, 2.13, 8.8],
      [13.96, 1.92, 1.78, 6.67], [14.96, 1.93, 1.57, 5.34],
      [15.65, 1.97, 1.56, 4.73], [16.59, 1.989, 1.503, 4.442],
      [DOWN, 1.992, 1.423, 4.276],
    ]);
    sightPath = track([
      [0, ...lake.focus.toArray()], [1.7, 1.08, 2.13, 16.4],
      [3.6, 3.24, 1.73, 12.1], [5, 5.43, 2.85, 7.57],
      [6.5, 6.51, 6.42, 3.6], [7.85, 5.1, 8.37, .7],
      [9.06, 3.19, 6.34, 1.18], [10.6, 3.31, 4.56, 3.41],
      [11.7, 3.33, 2.72, 5.99], [12.8, 2.45, 1.47, 5.77],
      [13.96, 2.01, 1.54, 4.57], [14.96, 2.01, 1.52, 4.23],
      [15.65, 2.046, 1.414, 4.04], [16.59, 2.097, 1.245, 3.903],
      [DOWN, 2.018, 1.194, 3.87],
    ]);
    last.copy(start.position);
    pose.seed.copy(start.position);
    pose.rotation.copy(start.rotation);
    aperture = lake.window.clone();
    active = true;
  }

  function pointer(type, info) {
    if (type === 'down' && t >= DOWN) {
      const rays = new T.Raycaster();
      rays.setFromCamera({x:info.nx,y:info.ny},camera);
      open = rays.intersectObject(study.book).length > 0;
      if (open) exit.finger = info;
      return;
    }
    if (type === 'down') touch = true;
    if (type === 'leave' || type === 'cancel' || type === 'up') {
      touch = false;
      control.set(0,0,0);
      return;
    }
    if (info.pointerType === 'touch' && !touch) return;
    if (type === 'move' || type === 'down') {
      control.set(T.MathUtils.clamp(info.nx,-1,1), T.MathUtils.clamp(info.ny,-1,1), 0);
      lastInput = elapsed;
    }
  }

  // 首窗四周的实墙、窗台和室内背墙挡住湖面时，不再画整座楼的倒影。
  // 用当前相机的四条角射线求它们与外墙的交点，包含转向、画幅和系统动态偏好。
  const corner = V();
  function behindWall() {
    const d = eye.z - (aperture.z - .06);
    if (d <= camera.near) return true;
    for (let x=-1; x<=1; x+=2) for (let y=-1; y<=1; y+=2) {
      corner.set(x,y,.5).unproject(camera).sub(eye);
      if (corner.z >= 0) return false;
      const travel = -d / corner.z;
      if (Math.abs(eye.x + corner.x * travel - aperture.x) > 1.18 ||
          Math.abs(eye.y + corner.y * travel - aperture.y) > .69) return false;
    }
    return true;
  }

  function update(dt, env) {
    if (!active || !env.active) return;
    if (t >= DOWN) {
      landed += dt;
      ctx.canvas.classList.add('reading');
      ctx.canvas.setAttribute('aria-label','种子落在星图上。轻点、向左翻动书页或按空格');
    }
    elapsed += dt;
    const sail = smooth(0, .84, t) * (1 - smooth(11.4,14.6,t));
    if (!touch && elapsed - lastInput > 1.23) control.multiplyScalar(Math.exp(-dt * 1.91));
    steer.lerp(control, 1 - Math.exp(-4.3 * dt));
    const updraft = smooth(4.15,5.06,t) * (1 - smooth(6.11,7.15,t));
    const gust = smooth(11.2,12.49,t) * (1 - smooth(12.8,13.91,t));
    const motion = ctx.motion;
    speed = 1 + motion*(.48 * updraft + .33 * gust) + sail * steer.y * .16;
    t = Math.min(DOWN, t + speed * dt);
    seedPath(t, pose.seed);
    eyePath(t, eye);
    sightPath(t, aim);
    const near = smooth(12.7, 15.7, t);
    const strength = sail * (1 - smooth(9.96,13.74,t) * .82);
    const width = Math.min(1,camera.aspect / 1.4);
    anchor.set(1.79 * width * steer.x, .92 * steer.y, .086 * motion * Math.sin(2.8*t)).multiplyScalar(strength);
    // 风沿着水面和高廊外侧走。贴水时压低的行程收短，转弯时向外绕，避开廊檐。
    const surface = smooth(.2,1.72,t) * (1 - smooth(3.77,5.31,t));
    const gallery = smooth(6.3,7.63,t) * (1 - smooth(8.71,9.92,t));
    if (anchor.y < 0) anchor.y *= 1 - .38 * surface - .18 * gallery;
    if (anchor.x < 0) anchor.z -= anchor.x * gallery * .62;
    anchor.x += strength * motion * .114 * Math.sin(3.1 * t);
    anchor.y += strength * motion * .14 * Math.sin(2.13 * t);
    pose.seed.add(anchor);
    eye.addScaledVector(anchor,.36);
    aim.addScaledVector(anchor,.52);
    // 竖屏让目光跟到绒丝末端，留出它倒向右页的空间。
    aim.x += .102 * (1-width) * smooth(16.5,DOWN,t);
    // 穿窗时提前跟向灯下。窄屏原来会有近四分之一的画面看着黑暗的天花板。
    const glance = smooth(13.41,14.98,t) * (1-smooth(15.38,16.71,t));
    aim.y -= .114 * (1-width) * glance;
    const turn = smooth(.2,1.8,t);
    // 近岸到树梢这段让种子慢一点缩小，亮叶之间仍能看清种壳和喙。
    const scale = 1 - .146 * smooth(1.,5.5,t) - .494 * smooth(9.,13.6,t) - (.36 - REST_SIZE) * smooth(13.5,16.3,t);
    pose.scale = scale;
    pose.light = 1 - .52 * smooth(2.,6.,t) - .45 * smooth(13.5,16.1,t);
    pose.others = 1 - smooth(1.3,4.35,t);
    pose.air = smooth(12.1,14.27,t);
    // 进入房间后再收去窗外的楼和花盆，防止镜头经过窗沿时它们突然消失。
    pose.inside = t > 15.68;
    const rest = smooth(16.3, CONTACT, t);
    const tip = smooth(CONTACT, DOWN - .16, t);
    const settle = (t-CONTACT) * 13;
    const nod = t>CONTACT ? .091 * motion * Math.sin(settle) * Math.exp(-settle * .19) : 0;
    const rustle = (1-rest) * motion;
    heading.set(.13 * Math.cos(t*2.8) * rustle + .14*tip, .3*Math.sin(t*2.1)*rustle + tip*.19,
      -.19 * Math.sin(t*2.85) * rustle - .21 * steer.x * strength - tip * 1.075 + nod);
    pose.rotation.copy(start.rotation).slerp(normal.setFromEuler(heading),turn);
    axis.set(0,1,0).applyQuaternion(pose.rotation).multiplyScalar(start.reach * scale);
    if (t >= CONTACT) pose.seed.copy(study.rest).add(axis);
    foot.copy(pose.seed).sub(axis);
    camera.position.copy(eye);
    const initial = 2 * Math.atan(.344 * Math.max(1, 1.32 / camera.aspect)) * 180 / Math.PI;
    const moving = 47.5 + (1-width) * (1 - .31 * near) * 49.9 - 4.5 * smooth(16.12,DOWN,t) * width;
    camera.fov = T.MathUtils.lerp(Math.min(78, initial), moving, smooth(1.,5.3,t));
    camera.fov = Math.min(78, camera.fov - 9 * glance * (1-width));
    camera.updateProjectionMatrix();
    camera.lookAt(aim);
    camera.updateMatrixWorld();
    pose.water = !pose.inside && (t < 13 || !behindWall());
    // 低处的镜像相机只看见窗台的外沿，屋里的书架、书和灯由主镜头绘制。
    if (env.draw && pose.water) study.hide();
    lake.carry(dt, env.draw, pose);
    study.update(t, foot, pose.seed, elapsed);
    if (landed>0) study.breeze(landed,ctx.motion);
    if (dt > 0) {
      altitude = (pose.seed.y - last.y) / dt;
      last.copy(pose.seed);
    }
  }

  return {
    enter, update, pointer, exit,
    key(e) {
      if (e.type==='keydown' && !e.repeat && t>=DOWN && ['Space','Enter','ArrowRight'].includes(e.code)) {
        open=true;
        return true;
      }
    },
    get done() { return open || ((ctx.story.tour || ctx.story.seeking) && landed>=1.35); },
    release:()=>exit.finished,
    dispose() { study?.dispose(); },
    sound: () => ({place:'flight',progress:t}),
    debug() {
      const point = pose.seed;
      return { castle: lake.castle, emergence: lake.emergence, peak: lake.peak, flight: +t.toFixed(3), elapsed, speed, air: pose.air, scale: pose.scale, steer: steer.toArray(),
        lead: point.toArray(), projected: projected.copy(point).project(camera).toArray(), eye: camera.position.toArray(),
        visibleHouse: lake.visible(), water: pose.water, crossing: point.z < aperture.z, rising: altitude, stroke: exit.stroke.count(), ink: study.ink,
        target: study.rest.toArray(), foot: foot.toArray(), contact: t >= CONTACT, landed: t >= DOWN, done: t >= DOWN };
    },
  };
}
