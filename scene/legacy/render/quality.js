// 画质档：预算按集显 / Apple Silicon 定（docs/世界骨架方案.md 1.8 第 4 条），独显只做 high 档。
// grass: [近圈, 中圈, 远圈] 的草叶数（scene/world/grass.js）。
export const TIERS = {
  high: { pixelRatio: 2, msaa: 4, shadow: 4096, bloomLevels: 5, grass: [50000, 80000, 60000] },
  medium: { pixelRatio: 1.5, msaa: 2, shadow: 2048, bloomLevels: 4, grass: [20000, 32000, 26000] },
  low: { pixelRatio: 1.25, msaa: 0, shadow: 1024, bloomLevels: 3, grass: [8000, 12000, 10000] },
};

export function pickTier(renderer, requested) {
  if (requested && TIERS[requested]) return requested;
  const mobile = /android|iphone|ipad|mobile/i.test(navigator.userAgent);
  if (mobile) return 'low';
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|apple m\d/i.test(name)) return 'high';
  return 'medium';
}
