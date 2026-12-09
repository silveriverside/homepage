# three.js（随仓库附带，不走 CDN）

- 版本：0.187.0（npm `three@0.187.0`，MIT，见同目录 `LICENSE`）
- 用法：`scene/index.html` 的 importmap 把 `three` 指向 `build/three.module.js`（它再 import `build/three.core.js`）
- 更新：`npm pack three@<版本>` → 解包 → 用 `package/build/three.module.js`、`three.core.js`、`LICENSE` 覆盖本目录
