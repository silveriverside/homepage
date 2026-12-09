// 全局风场：草、蒲公英、种子、树共用同一个函数（docs/世界骨架方案.md 2.4「风场」）。
// JS 和 GLSL 用同一套公式，画面与逻辑才对得上。风吹向城堡。

const DX = 0.25;
const DZ = -1;
const LEN = Math.hypot(DX, DZ);
const DIR_X = DX / LEN;
const DIR_Z = DZ / LEN;

export const WIND_DIR = { x: DIR_X, z: DIR_Z };

export function windAt(x, z, time, out = { x: 0, z: 0, s: 0 }) {
  const along = x * DIR_X + z * DIR_Z;
  const across = -x * DIR_Z + z * DIR_X;
  const gust = 0.5 + 0.5 * Math.sin(along * 0.045 - time * 0.9 + Math.sin(across * 0.03 + time * 0.2) * 1.3);
  const turb = Math.sin(x * 0.21 + time * 1.7) * Math.sin(z * 0.17 - time * 1.3);
  const s = 0.55 + 0.75 * gust + 0.15 * turb;
  out.x = DIR_X * s - DIR_Z * turb * 0.15;
  out.z = DIR_Z * s + DIR_X * turb * 0.15;
  out.s = s;
  return out;
}

export const WIND_GLSL = /* glsl */ `
  vec2 windAt(vec2 p, float time, out float strength) {
    vec2 d = vec2(${DIR_X.toFixed(6)}, ${DIR_Z.toFixed(6)});
    float along = dot(p, d);
    float across = dot(p, vec2(-d.y, d.x));
    float gust = 0.5 + 0.5 * sin(along * 0.045 - time * 0.9 + sin(across * 0.03 + time * 0.2) * 1.3);
    float turb = sin(p.x * 0.21 + time * 1.7) * sin(p.y * 0.17 - time * 1.3);
    strength = 0.55 + 0.75 * gust + 0.15 * turb;
    return d * strength + vec2(-d.y, d.x) * turb * 0.15;
  }`;
