// 画质分档与自动降档。
// 预算按集显 / Apple Silicon 定（docs/世界骨架方案.md 1.8 第 4 条）；独显与 Apple 芯片走 high，手机走 low。
// 外壳只管像素比与 detail 级别：detail 0 = 完整，1 = 减细节（减什么由段落自己决定，外壳不替段落改几何）。
// 帧时间持续过长时先降像素比，再把 detail 降到 1；只降不升，避免来回跳。

export const TIERS = {
  high: { pixelRatio: 1.65, cap: 1920, detail: 0 },
  medium: { pixelRatio: 1.25, cap: 1600, detail: 0 },
  low: { pixelRatio: 1, cap: 1280, detail: 1 },
};

const STEPS = [1, 0.85, 0.7, 0.6, 0.5];

export function pickTier(renderer, requested) {
  if (requested && TIERS[requested]) return requested;
  if (/android|iphone|ipad|mobile/i.test(navigator.userAgent)) return 'low';
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
  if (/nvidia|geforce|rtx|gtx|radeon (rx|pro)|apple m\d/i.test(name)) return 'high';
  return 'medium';
}

export function createQuality(renderer, query) {
  const requested = query.get('q');
  const tierName = pickTier(renderer, requested);
  const tier = TIERS[tierName];
  // 显式指定档位、定帧审片、自动化（软件渲染一帧一秒多）时不做自动降档。
  const auto = !requested && !query.has('at') && query.get('auto') !== '0' && !navigator.webdriver;
  const listeners = [];
  let step = 0, slow = 0, cooldown = 0, average = 16;

  const quality = {
    tier: tierName,
    detail: tier.detail,
    get scale() { return STEPS[step]; },
    get average() { return average; },
    ratio(w, h) {
      return Math.min(window.devicePixelRatio || 1, tier.pixelRatio * STEPS[step], tier.cap / Math.max(w, h));
    },
    // 每帧调用，dt 为真实帧间隔（秒）。
    frame(dt) {
      if (!auto || dt <= 0) return;
      average += (dt * 1000 - average) * 0.1;
      cooldown = Math.max(0, cooldown - dt);
      slow = average > 36 ? slow + dt : 0;
      if (slow > 2.5 && cooldown === 0 && step < STEPS.length - 1) {
        step++;
        slow = 0;
        cooldown = 1.5;
        if (step >= 2 && quality.detail === 0) quality.detail = 1;
        for (const fn of listeners) fn(quality.detail);
      }
    },
    onChange(fn) { listeners.push(fn); },
  };
  return quality;
}
