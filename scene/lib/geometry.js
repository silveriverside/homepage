// 主线公共几何与小工具。
// 来源：澄 preview/cheng/geometry.js（codex/cheng-tide @ c6e2a25），原样保留，段落共用。
import * as T from 'three';

export const V = (x, y, z) => new T.Vector3(x, y, z);
export const TAU = Math.PI * 2;
export const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
export function random(seed) {
  return () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
}

const box = new T.BoxGeometry(), pebble = new T.DodecahedronGeometry(1, 0);
const pipe = new T.CylinderGeometry(1, 1, 1, 8);
const shard = new T.OctahedronGeometry(1, 0);
const rail = new T.CylinderGeometry(1, 1, 1, 4, 1, true);
const up = V(0, 1, 0);
const matrix = new T.Matrix4(), normalMatrix = new T.Matrix3();
const q = new T.Quaternion(), p = V(), n = V(), tint = new T.Color();

// 按升起时机和材质合并，避免每扇窗、每片叶子各一次绘制。
export class Batch {
  constructor(lite = false) {
    this.lite = lite;
    this.positions = [];
    this.normals = [];
    this.colors = [];
    this.indices = [];
  }
  vertex(v, normal, color, factor = 1) {
    this.positions.push(v.x, v.y, v.z);
    this.normals.push(normal.x, normal.y, normal.z);
    tint.set(color).multiplyScalar(factor);
    this.colors.push(tint.r, tint.g, tint.b);
  }
  face(color, a, b, c, d) {
    const i = this.positions.length / 3;
    const normal = V().subVectors(b, a).cross(V().subVectors(c, a)).normalize();
    for (const v of [a, b, c]) this.vertex(v, normal, color);
    this.indices.push(i, i + 1, i + 2);
    if (d) {
      this.vertex(d, normal, color);
      this.indices.push(i, i + 2, i + 3);
    }
  }
  add(g, color, center, scale, rotation = q.identity(), shade = 0) {
    matrix.compose(center, rotation, scale);
    normalMatrix.getNormalMatrix(matrix);
    const i = this.positions.length / 3;
    const { position, normal } = g.attributes;
    for (let k = 0; k < position.count; k++) {
      p.fromBufferAttribute(position, k);
      const ao = 1 - shade * (.5 - p.y);
      this.vertex(p.applyMatrix4(matrix), n.fromBufferAttribute(normal, k).applyNormalMatrix(normalMatrix), color, ao);
    }
    if (g.index) {
      for (const j of g.index.array) this.indices.push(i + j);
    } else {
      for (let j = 0; j < position.count; j++) this.indices.push(i + j);
    }
  }
  box(c, x, y, z, w, h, d, roll = 0, yaw = 0, shade = .12) {
    this.add(box, c, V(x, y, z), V(w, h, d), q.setFromEuler(new T.Euler(0, yaw, roll, 'YXZ')), shade);
  }
  rock(c, x, y, z, w, h, d, tilt = 0) {
    this.add(this.lite ? shard : pebble, c, V(x, y, z), V(w, h, d), q.setFromEuler(new T.Euler(x, tilt, z)), .36);
  }
  beam(c, a, b, w, d) {
    const length = a.distanceTo(b);
    if (length < .00001) return;
    const rotation = q.setFromUnitVectors(up, V().subVectors(b, a).normalize());
    this.add(d ? box : this.lite ? rail : pipe, c, V().lerpVectors(a, b, .5), V(w, length, d || w), rotation);
  }
  mesh(parent, material, shadow = true) {
    if (!this.indices.length) return;
    const g = new T.BufferGeometry();
    for (const [name, data] of [['position', this.positions], ['normal', this.normals], ['color', this.colors]]) {
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3));
    }
    g.setIndex(this.indices);
    const m = new T.Mesh(g, material);
    m.castShadow = m.receiveShadow = shadow;
    parent.add(m);
    return m;
  }
}

export function haloTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const k of [0, .05, .12, .25, .45, .7, 1]) {
    gradient.addColorStop(k, 'rgba(255,255,255,' + Math.pow(1 - k, 4) + ')');
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

export function lamp(root, map, pos, size, opacity = .6, color = 0xffad46) {
  const mat = new T.SpriteMaterial({ map, color, transparent: true, opacity, depthWrite: false,
    blending: T.AdditiveBlending, fog: false });
  const light = new T.Sprite(mat);
  light.position.copy(pos);
  light.scale.setScalar(size);
  root.add(light);
  return light;
}
