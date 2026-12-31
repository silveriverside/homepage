// 澄的连续审片分支，段落按实际交接顺序排列。主线由芒按裁决取用。
//
// 段落模块的约定：
//   export const meta = { id, title }
//   export function prepare(ctx, previousExit) → 可选。已静态载入的下一段提前建好隐去的几何，禁止推进时钟。
//   export function create(ctx, prepared) → 段落实例
//     prepare()             实时播放前准备材质，定帧时跳过
//     ctx = { T（three）、scene、camera、renderer、canvas、map（柔光贴图）、quality、sun、sky、motion（摆幅） }
//     update(dt, env)        每帧调用；env = { time（主线时钟，秒）, active（是否是当前段落）, draw（这一帧是否出画面） }
//     pointer(type, info)    指针事件：down / move / up / cancel / leave；info = { x, y, w, h, nx, ny, pointerType, now }
//     wheel(deltaY, info)    滚轮；返回 true 表示段落用掉了它
//     key(event)             键盘；返回 true 表示段落用掉了它
//     resize(w, h)           画布尺寸变化
//     detail(level)          外壳把细节级别降到 level（0 完整，1 减细节）
//     enter(previousExit)    成为当前段落时调用，previousExit 是上一段交出来的状态
//     done                  为真时交接给下一段；没有下一段就停在当前段，交互照常
//     exit                  交给下一段的状态
//     release()              已不是当前段、且可以卸载时返回 true
//     dispose()              卸载
//     debug()                自检与审片用的状态快照
// A6 复用 A1 的湖、城和种子，交接要在同一步内完成（包括 ?at= 定帧）。
import * as flight from '../sets/a6-flight/index.js';

import * as reading from '../sets/r2-study/index.js';
import * as passage from '../sets/b1-passage/index.js';
export const SETS = [
  { id: 'a1-flower', load: () => import('../sets/a1-flower/index.js') },
  { id: 'a6-flight', module: flight, follows: 'a1-flower' },
  { id: 'r2-study', module: reading, follows: 'a1-flower' },
  { id: 'b1-passage', module: passage, follows: 'a1-flower' },
];
