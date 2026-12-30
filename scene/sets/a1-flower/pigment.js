// 原创局部笔触。借鉴《林间集》让笔触跟着物体、分开调节各层覆盖率的办法。
// R 是宽笔的明暗，G 是较细的间隙，B 只留少量卷锋。一次制成可平铺的线性数据，
// 缩远后由 mipmap 消化细节。用独立的随机流，改笔触不会改变哪一粒种子先飞走。
import * as T from 'three';
import { random } from '../../lib/geometry.js';

export function pigment(renderer) {
  const size = 512, mask = size - 1;
  const rand = random(31487), bytes = new Uint8Array(size * size * 4);
  for (let i = 0; i < bytes.length; i += 4) {
    bytes[i] = 127;
    bytes[i + 3] = 255;
  }
  function stroke(channel, length, width, value) {
    const x0 = Math.floor(rand() * size), y0 = Math.floor(rand() * size);
    const bend = (rand() - .5) * width, tilt = (rand() - .5) * width;
    const load = .48 + rand() * .5, start = rand() * 9;
    // 由几束松散的刷毛走同一条弧线，收笔处偶尔分叉。
    for (let x = 0; x < length; x++) {
      const s = x / length, curve = 4 * s * (1 - s);
      const y = y0 + bend * curve + tilt * s;
      const r = width * (.16 + .37 * Math.sqrt(curve)) * (1 - s * s * .43);
      const ix = (x + x0) & mask;
      for (let j = Math.floor(y - r); j <= y + r; j++) {
        const v = (j - y) / r;
        const tufts = Math.sin(v * width * 1.71 + start + 1.5 * s);
        const edge = Math.min(1, Math.max(0, (1 - v * v) * 3));
        const opacity = load * edge * Math.min(1, curve * 3) * (.8 + .2 * tufts);
        const at = (((j & mask) * size + ix) << 2) + channel;
        bytes[at] += (value - bytes[at]) * opacity;
      }
    }
  }
  for (let j = 0; j < 620; j++) stroke(0, 31 + rand() * 101, 4 + rand() * 19, rand() * 255);
  for (let j = 0; j < 1300; j++) stroke(1, 9 + rand() * 54, 1 + rand() * 6, 55 + rand() * 200);
  for (let j = 0; j < 410; j++) stroke(2, 5 + rand() * 24, 1 + rand() * 3, 112 + rand() * 143);
  const map = new T.DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  map.needsUpdate = true;
  return map;
}
