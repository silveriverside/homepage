# 线的走法

[三维操作台](index.html)　·　[正反面对照图册](atlas.html)　·　[逐件图片、署名与来源](图录.md)

整个目录可以离线复制。在支持 WebGL2 的浏览器里双击 `index.html`。无须服务器、npm、字体下载或外部脚本。浏览器没有 WebGL2 时打开 `atlas.html`，仍可查阅资料、放大图片、比较两件样本。外站图解和许可页只在点选时联网。

## 打开与操作

- 默认打开 12 号卡里克结。`index.html#french` 和 `index.html?sample=22` 都是法式辫。`?embed=1#chain` 只显示可操作的画布，`?paused=1` 暂停动力学，`?still=1` 关闭视角过渡和走线自动播放。
- 在空白处拖动以旋转。滚轮或双指缩放，按住 Shift 拖动或双指移动来平移。双击空白复位相机。点击绳股轻拨，按住拖动牵拉。松手后继续求解。
- 「沿线看」可换股、播放、拉动进度条、按左右箭头逐处检查。金点沿原始弧长移动，受遮挡时用空心圈提示。标记说明初始正面的投影关系，翻转、变形后保留原顺序。并非每个投影交点都有接触力。同一交点在一根线的上、下两次经过中可分别标出。
- B 键显示或隐藏绣布，穿布约束始终保留。F 翻面，R 全部复位，P 轻拨，空格暂停或继续。数字 1 至 4 换类别，左右箭头换同类样本。走线时空格和方向键用于走线。
- 「分股」用六色循环标识不同线芯。单股时改为按原长等分六段的「分段」。应变视图把变短显示为蓝色、变长显示为红色。图例显示当前色标及平滑后的局部绝对峰值。
- 图册按名称、编号或英文查找。点 A、B、C 栏图片后可按方向键查看同组大图。「并排看」可选择任意两件样本并同步翻面。每页附可回到对应模型的链接。

## 样本和依据

50 件样本包含 20 个绳结、10 种编发、10 种编绳、4 种机织组织和 6 种刺绣针法。常见与少见为选样描述，未做流行度统计。

每件的图源、许可、两条延伸阅读和走线要点分别在 [图录](图录.md) 与 [对照图册](atlas.html)。`refs/` 含 Wikimedia Commons 原图或原站提供的预览图 76 张，以及本图录绘制的泡泡辫与方平纹示意图各一张。外部图片的作者及适用许可见对应条目。模型正反面的 100 张 WebP 和 50 张缩略图来自本目录代码渲染。

- 绳结按尾端走向、上下顺序和圈的连接关系整理。例如 [卡里克结](https://www.animatedknots.com/carrick-bend-knot)、[双渔人结](https://www.animatedknots.com/double-fishermans-bend-knot) 和 [束紧结](https://www.animatedknots.com/constrictor-knot-rope-end-method)。
- 发辫按束换位，参照 [鱼骨辫分束图解](https://www.hairromance.com/hairstyle-tutorial-how-to-do-a-fishtail-braid/) 等。绳编按工作绳、芯绳和重复单元拆分，参照 [DMC 编结图](https://www.dmc.com/GB/en-GB/sbs-macrame-stitch-diagrams) 和 [Sarah Maker 分步图](https://sarahmaker.com/basic-macrame-knots/) 等。
- 机织按 [CottonWorks 组织图](https://cottonworks.com/wp-content/uploads/2018/01/Weaving_booklet-for_web.pdf#page=20) 与 [NPS 织物介绍](https://www.nps.gov/articles/000/weaving-patterns.htm) 区分组织点。绣线参照英国皇家刺绣学院的 [十字绣](https://rsnstitchbank.org/stitch/cross-stitch) 和 [链针](https://rsnstitchbank.org/stitch/chain-stitch) 等，背面的换针路径也保存在模型中。

## 实现和取舍

1. `patterns.js` 按每件的线股建立分段曲线、半径、端点、发片接合点和绕杆。手定控制点采用三维插值，经弧长重采样和预松弛，保留实际交叉的高差。针孔和绣线在同一坐标系中。四种机织的纬线从布边连续折返。
2. `mechanics.js` 把每股离散为有质量的节点和有厚度的线段。固定步长 1/120 秒，长度约束按 [Macklin、Müller 与 Chentanez 的 XPBD](https://mmacklin.com/xpbd.pdf) 累计步内乘子。次邻点距离、局部曲率和回形力共同保持弯曲形态。胶囊按包围盒筛选，用最近点分配法向修正并限制切向滑移。排除相邻和弧长过近的线段。另有固定圆柱和布面约束。
3. `routes.js` 由预松弛线芯求交，按所在股的初始弧长排出标注。绕杆时略去被杆隔开的重叠。绣线在过零位置提示正反面切换，只在布面上方标出交叉。发片用接合点标识。过于接近的同义标记合并，部分远隔的投影重叠省去。
4. `studio.js` 平行移动截面标架，将中心线和朝向写入浮点纹理。闭环分摊累积的转角。`materials.js` 以着色器生成编织外皮、棉纱、绣线、发丝与微表面纹理，叠加自阴影、环境遮蔽和少量浮丝。`ground.js` 为六种刺绣生成有经纬厚度的固定底布。
5. `catalog.js` 保存中英文名、走线与观察提示。`references.js` 保存原图页面和许可。`comparison.js` 逐件注明与图例的关系。`viewer.js` 连接相机、拾取、仿真和操作台。`atlas.js` 也读取同一套资料。

### 与实物和参考图有差异的地方

- 只从已成形的样本开始。沿线播放显示路径，未模拟从散线开始的逐手打结、喂发、投梭或落针全过程。绳长、直径、松紧、颜色、摩擦、质量比例和光照均为展示参数，需根据实际材料和用途另行确认。
- 展开一些成品的孔眼以露出结构。保留短端，限制抓取位移。猴拳结每组取三圈，土耳其头结取三股五湾的单线形式。普鲁士结的主绳视为固定，辅绳用闭环表示。活结没有抽脱演示。
- 编发取发束和辫身，省略头部与逐根头发求解。法式和荷兰辫补入九片侧发，鱼骨辫取九缕，瀑布辫用双股交绞变体。泡泡辫表现分段收束。散发、发圈、绳皮和微观纤维仅参加外观绘制。
- 组纽仅取交织后的绳段。绳带、合股和纸面步骤图不提供全部截面与捻矩信息，方柱编以圆绳代扁带。织物放大单根经纬间隙。绣布固定，针孔附近允许过渡，某些相邻出入针位置略微错开。
- 视图中的交叉、近似接触和力学响应适合结构观察。缺少实物标定与连续碰撞保证，极端拉扯可能局部穿透或过伸。不能据此评价绳结的承载、止滑、磨损或安全性，不能用于攀登、救援或吊装。

## 本地复现

运行页面不依赖开发工具。以下命令在此目录执行，浏览器脚本使用仓库工具目录中的 Playwright 和 Chromium。截图和可打印 PDF 写入仓库忽略的 `shots/fibers/`。

```powershell
$env:NODE_PATH = 'D:/Projects/mypage/.tools/node_modules'
$env:PLAYWRIGHT_BROWSERS_PATH = 'D:/Projects/mypage/.tools/browsers'
node verify.cjs --full
node check.cjs --full --hardware
node check.cjs --full
node check-atlas.cjs --book
```

如需重建，`node render.cjs --hardware` 输出缩略图，加 `--views` 改为输出正反面，末尾可跟空格分隔的编号。未加 `--hardware` 使用 SwiftShader。`node make-guide.cjs` 更新资料图录。内置 Three.js r187 按需打包，保留 [MIT 许可](THREE-LICENSE.txt)。仅更换本地库时需要 `bundle-three.cjs` 注明的依赖。
