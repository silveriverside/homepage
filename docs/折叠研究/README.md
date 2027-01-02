# 折叠研究

[打开交互记录](index.html)　·　[研究问题与接续位置](研究问题.md)　·　[在线阅读](https://silveriverside.github.io/homepage/docs/折叠研究/index.html)

一块看起来已经折好的材料，能否从指定的起点到达这里？换一种路径，留下的层序、接触和形状有什么不同？

[轧杯](../../assets/48-rolled-cup/index.html)　·　[同心](../../assets/47-concentric-folds/index.html)　·　[纸环](../../assets/46-folded-annulus/index.html)　·　[卷边之间](../../assets/45-turning-lip/index.html)　·　[一片成器](../../assets/44-ruffled-rim/index.html)　·　[下一帧](../../assets/43-next-frame/index.html)　·　[帧间](../../assets/42-between-frames/index.html)　·　[卷隅](../../assets/40-curling-edge/index.html)　·　[一线之间](../../assets/39-one-crease/index.html)　·　[越过分界](../../assets/38-opening-threshold/index.html)　·　[方片与弧线](../../assets/37-copper-collar/index.html)　·　[五次取样](../../assets/36-phase-overlap/index.html)　·　[六块板换位](../../assets/35-six-plates/index.html)　·　[碰到的瞬间](../../assets/34-panel-clearance/index.html)　·　[纸脊换向](../../assets/33-ridge-shift/index.html)　·　[四道折痕](../../assets/32-four-creases/index.html)　·　[一次靠近](../../assets/31-long-visit/index.html)　·　[折痕里的空白](../../assets/30-return-yield/index.html)　·　[错开的折线](../../assets/29-curved-pleats/index.html)　·　[平均读数](../../assets/28-double-reading/index.html)　·　[量一片叶子](../../assets/27-leaf-depth/index.html)　·　[两点之间](../../assets/26-sampled-time/index.html)　·　[靠近的两端](../../assets/25-cln-trajectory/index.html)　·　[松手的节奏](../../assets/24-slow-release/index.html)　·　[叶脉之间](../../assets/23-pleated-leaf/index.html)　·　[纸边停在哪里](../../assets/22-free-pages/index.html)　·　[多记哪一项](../../assets/21-chain-memory/index.html)　·　[撤力的一瞬](../../assets/20-snapback/index.html)　·　[旋涡与回弹](../../assets/19-vortex-shell/index.html?end&compare=1)　·　[松开的次序](../../assets/18-releasing/index.html)　·　[相同接触](../../assets/17-hidden-turn/index.html)　·　[书页之间](../../assets/16-paper-slip/index.html?piece=1&t=1)　·　[松手以后](../../assets/15-metal-memory/index.html)　·　[同一条链的两种走法](../../assets/14-chain-clocks/index.html?step=61)　·　[折面里的伸缩](../../assets/13-sheet-relaxation/index.html?end)　·　[一纸成鹤](../../assets/12-paper-crane/index.html)　·　[折叠的能谷](../../assets/11-fold-landscape/index.html)　·　[纸的次序](../../assets/10-paper-layers/index.html)　·　[17 件成形演示](../../assets/09-fold-motion/index.html)　·　[基线复核](00-面内形变.md)　·　[原始统计](09-基线.csv)

## 研究方法

先给出能被推翻的判断，再做可操作的作品，保留能独立复算的量。只画成品时，很多条路径都能解释一张照片。要判断路径，至少要有起始片材或链、合法动作、约束、可观察量、反例和误差。

|研究对象|每一步必须检查|先问的问题|不会据此推断|
|---|---|---|---|
|折纸与层叠|原纸坐标、长度、折痕连续性、遮挡次序|相同的边界和折线能否藏着不同的层序？|纸张的破坏力、真实可折次数|
|蛋白质折叠的简化统计模型|链长、排斥、接触计数、状态权重、转移概率|冷却后，一次轨迹抵达的构象有多大代表性？|具体蛋白的结构和折叠时间|
|短肽 CLN025 教学模拟|采样时刻、刚体对齐、实验参照和观测门槛|两端靠近和整体接近参照会同时发生吗？|其他分子的折叠速率、未记录的中间运动|
|金属与有曲率的折面|局部度量、卸载残差、接缝与交叉|改变构造或求解器时，能否同时改善面积偏差和轮廓？|可直接制造、实际应力或加工流程|

纸层的位置由操作决定，格点链的统计是许多可能状态的加权结果，金属卸载后还可能保留变形。跨领域比较时保留各自的状态定义、单位和误差。单条路径与分布、纸片零厚度与真实厚度、局部几何与全局接触要分别验证。

## 研究记录

- **00 · 从照片到度量**　保留素材 05、07、08 的[实拍与形状出处](../../assets/09-fold-motion/NOTES.md)，冻结素材 09 的 17 条基准轨迹。先复测每个三角面的伸缩，按原面积加权。
- **[01 · 同一张纸](../../assets/10-paper-layers/NOTES.md)**　沿能从当前纸叠上操作的直线依次折回。记录每一步选中哪些原纸区域，四层方纸换序后，外形不变，最上层由 A 变成 C。封笺、纸机、三重花折、长笺另测局部覆盖数和联动折轴。
- **[02 · 同一条链](../../assets/11-fold-landscape/NOTES.md)**　先穷举小系统，对照随机路径与平衡权重。在 64,661 个定向状态上比较平衡与首达。T* = 0.20 时最低能平衡权重占 91.25%，从方阵起步 240 步内的首达率只有 2.56%。[温度表](../../assets/11-fold-landscape/首达率.csv)
- **[03 · 一纸成鹤](../../assets/12-paper-crane/NOTES.md)**　补回素材 09 缺失的原纸与内部纸层。按同一条几何路径比较两种阻尼规则，重纸到位时间的变化方向相反。[对照数据](../../assets/12-paper-crane/阻尼对照.csv)
- **[04 · 修正终点的代价](../../assets/13-sheet-relaxation/NOTES.md)**　从第 00 轮取六件作品，每件做三档抗弯实验。黑铁旋方的超限面积从 42.33% 降至 0.051%，三视角平均轮廓差 1.01%。另一个样本关闭抗弯后[第 28 步有 72 对穿插](../../assets/13-sheet-relaxation/index.html?piece=4&bend=0&step=28&split=6)，最终却一对也看不到。[18 组对照](../../assets/13-sheet-relaxation/松弛对照.csv)
- **[05 · 换一种走法](../../assets/14-chain-clocks/NOTES.md)**　沿第 02 轮继续，把可达性、首达、当前在场与只看发生移动的采样分开。T* = 0.42 时三种连通规则的最低能平衡占比同为 26.14%，从方阵出发 240 步内首达在 2.37% 至 24.49% 之间。[动作对照](../../assets/14-chain-clocks/动作对照.csv)
- **[05 补充 · 逐条限额](05-硬预算.md)**　把平均费用换成逐条路径的硬上限。费用为 320 的 16 组条件中三种算法排名相同。逐一查看 1 至 320 的预算，能找到名次反转。[操作附图](05-预算图.html)　·　[费用 18 的反例](05-预算图.html?piece=1&temp=0&mode=0&b=18&zoom)
- **[06 · 松手以后](../../assets/15-metal-memory/NOTES.md)**　沿第 04 轮，区分几何校正与保留塑性历史的材料计算。把两片金属向相反方向弯到 90°，压平时都为 0°，松手后分别回到约 ±33.33°。纯弹性对照恢复平直。[384 组卸载结果](../../assets/15-metal-memory/卸载对照.csv)
- **[07 · 书页之间](../../assets/16-paper-slip/NOTES.md)**　把第 03 轮的分层观察改成有厚度的弯曲纸叠，按第 06 轮区分压平和松手。八张 0.15 mm 纸页自由弯过 90°，纸边错开 1.649 mm。S 弯时两端可以对齐，内部仍错开 0.825 mm。波形还能让中点也对齐。[216 组条件](../../assets/16-paper-slip/纸叠对照.csv)　·　[网格与步长](../../assets/16-paper-slip/网格步长.csv)
- **[08 · 相同接触](../../assets/17-hidden-turn/NOTES.md)**　沿第 07 轮的观察盲点回到第 02、05 轮的格点链。四对构象的非相邻近邻关系分别相同，下一步却有分歧。想对所有起点保留精确组间转移，正温度下从五种接触数细分，最终要回到全部 8,453 个对称类。[逐步首达率](../../assets/17-hidden-turn/相同接触.csv)　·　[分组细化](../../assets/17-hidden-turn/分组细化.csv)
- **[09 · 松开的次序](../../assets/18-releasing/NOTES.md)**　把第 06、07 轮的试样同时压平，分别撤掉整体弯矩、局部模具和层间压力。默认八页纸分步撤模后留下 21.19°，直接松开留下 18.42°，再撤掉压力才都回平。金属留在 33.33°。降低摩擦并对调压力，四页波形纸中分步和直接的排序反转。[对调压力](../../assets/18-releasing/对调压力.csv)　·　[420 组卸载对照](../../assets/18-releasing/分步卸载.csv)　·　[网格与步长](../../assets/18-releasing/卸载收敛.csv)
- **[10 · 旋涡与回弹](../../assets/19-vortex-shell/NOTES.md)**　把第 00、04、06、09 轮放到同一张黑铁旋方网格上。在原模下，折角与面内都允许塑性变形时，起伏由压到底的 90.68% 回至 83.72%，纯弹性对照回到接近 0。校正模的超限面积变小，局部最大伸缩却升高。九条轨迹未检出零厚度中面穿插。[成形回弹](../../assets/19-vortex-shell/成形回弹.csv)　·　[步长与能量](../../assets/19-vortex-shell/步长与能量.csv)　·　[连续检查](../../assets/19-vortex-shell/连续检查.csv)
- **[11 · 撤力的一瞬](../../assets/20-snapback/NOTES.md)**　在第 10 轮的纯弹性片上加入质量与阻尼。原纹高度相抵时，额外起伏仍达 70.85%。仅松一步并保持模具时，观察窗口延长十倍才看见同一条折线在三种阻尼下先后反向。[逐步记录](../../assets/20-snapback/撤力轨迹.csv)　·　[时间步长复核](../../assets/20-snapback/步长复核.csv)　·　[回放检查](../../assets/20-snapback/回放检查.csv)
- **[12 · 多记哪一项](../../assets/21-chain-memory/NOTES.md)**　在第 08 轮手工反例之外，先[登记检验](12-验证安排.md)，再用 8,449 类起点比较简化记录。指定分组的十二步预测，多记额外近邻比多记上一步的误差低 0.173 个百分点。一换分组或窗口，顺序可能不同。[预测复查](../../assets/21-chain-memory/预测复查.csv)　·　[换组逐项](../../assets/21-chain-memory/换组逐项.csv)　·　[单个起点](../../assets/21-chain-memory/起点对照.csv)
- **[13 · 纸边停在哪里](../../assets/22-free-pages/NOTES.md)**　把第 09 轮的对齐点换到右端，反转重现。两端都放开后，对调压力恢复镜像对称。双页在两头等压、中间留空时，还能得到形状、受力和耗散相同，边缘相距 0.1542 mm 的两条历史。[纸叠镜像](../../assets/22-free-pages/纸叠镜像.csv)　·　[纸边区间](../../assets/22-free-pages/纸边区间.csv)　·　[双页解析](../../assets/22-free-pages/双页解析.csv)
- **[14 · 叶脉之间](../../assets/23-pleated-leaf/NOTES.md)**　在指定的俯视方向，等倾角纸叶的 256 种折法可以逐点重合。按释放后首次张开到九成的时刻比较，增加一对折痕后有 435 组变慢。[预先写下的判断](14-展开实验安排.md)　·　[只差一对](../../assets/23-pleated-leaf/多一道折痕.csv)　·　[A4 纸样](../../assets/23-pleated-leaf/叶形纸-50-255-85.pdf)
- **[15 · 松手的节奏](../../assets/24-slow-release/NOTES.md)**　继续第 11 轮的黑铁旋方。阻尼 0.8、历时 32 时，缓启缓停的动能峰值比匀速高约 10.30%，撤完时却低约 69.75%。只花 1 个单位松手，折边首次反向也比原先推迟半程的估计更晚。[预先判断](15-松手时长.md)　·　[三档步长](../../assets/24-slow-release/步长复核.csv)　·　[延长观察](../../assets/24-slow-release/延长观察.csv)
- **[16 · 靠近的两端](../../assets/25-cln-trajectory/NOTES.md)**　看公开分子模拟的五条短肽轨迹。在同一条记录里，选择两端距离和回转半径都接近的两帧，十点偏差仍相差 0.364 nm。改变观测窗口与实验参照，首次持续靠近的先后也会变。[预先登记](16-端距与形状.md)　·　[逐帧记录](../../assets/25-cln-trajectory/逐帧几何.csv)　·　[参照与门槛](../../assets/25-cln-trajectory/参照与门槛.csv)
- **[17 · 两点之间](../../assets/26-sampled-time/NOTES.md)**　固定 1 ns 的跨度，核对五条模拟共 50,005 帧。在第五条记录中，间隔 0.5 和 0.1 ns 时最早合格的起点差 190 ns。换成 5 ns 跨度，前 300 ns 两种间隔都未见这一条有合格窗口。[预先登记](17-采样间隔.md)　·　[重合帧核对](../../assets/26-sampled-time/记录对应.csv)　·　[各相位的起点](../../assets/26-sampled-time/相位起点.csv)　·　[不同参照](../../assets/26-sampled-time/不同参照.csv)
- **[18 · 量一片叶子](../../assets/27-leaf-depth/NOTES.md)**　固定相机和角度，已知零点时四个中线读数就能识别全部折法。零点未知要五个。取 85 和 86 两张纸的四处平均读数，结果恰好只对应 171。[预先登记](18-纸叶测量.md)　·　[输入这组均值](../../assets/27-leaf-depth/index.html?infer&mean)　·　[平均值反例](../../assets/27-leaf-depth/平均值反例.csv)　·　[测点纸样](../../assets/27-leaf-depth/测点叶形纸-50-85-86.pdf)
- **[19 · 平均读数](../../assets/28-double-reading/NOTES.md)**　等权平均时，四点向叶柄挪 10/3 mm 就能排除全部单张。若预先知道 1∶3 的配比，换一组四点又能分出 65,280 对来源。另算比例本身不准时的界限。[预先判断](19-平均读数.md)　·　[临界例子](../../assets/28-double-reading/临界记录.csv)　·　[比例误差](../../assets/28-double-reading/比例偏差.csv)
- **[20 · 错开的折线](../../assets/29-curved-pleats/NOTES.md)**　把七条弯折线中的三条错开，两张片材在同一折量下各自储存的面和线能量相同，按同一边的角回弹，到达半程的时间却相差约 3.94 倍。换角后先后互换。[预先判断](20-错开的折线.md)　·　[回程屈服](../../assets/29-curved-pleats/回程屈服.csv)　·　[六页纸样](../../assets/29-curved-pleats/错开的折线-11张A4纸样.pdf)
- **[21 · 折痕里的空白](../../assets/30-return-yield/NOTES.md)**　接第 20 轮，先求每个位置的反向屈服条件，再沿原纸弧长积分。把黏性阻尼降到零，第一次回转仍有约 3.868 mm 的中央间隙。临界位置前后 0.01 mm，逐时运动和动能曲线给出相同判断。[预先判断](21-回程界限.md)　·　[界限双向核对](../../assets/30-return-yield/界限双向检验.csv)　·　[弧长与功](../../assets/30-return-yield/刚越过界限.csv)
  - [只改一个参数](../../assets/30-return-yield/index.html?tune=0&delta=1&close)　面弯曲系数增大约 0.5421%，正中刚好触界。同比调节两种刚度，无阻尼时空白不变。若阻尼同时按刚度倍数的平方根调整，换算时间后，动态路径也能重合。[事前安排](21-中央是否相接.md)　·　[回到有阻尼的试样](../../assets/30-return-yield/恢复阻尼.csv)
- **[22 · 一次靠近](../../assets/31-long-visit/NOTES.md)**　同一条记录可能贡献大量相邻的起点。前 300 ns，0.5 ns 采样、1 ns 跨度，按窗统计的遗漏比例 4.88%，按每段等权计为 50.66%，按观测跨度加权为 5.87%。[计算前的安排](22-按段与按窗.md)　·　[检查相位](../../assets/31-long-visit/锚点与相位.csv)　·　[重算三种权重](../../assets/31-long-visit/加权汇总.csv)
- **[23 · 四道折痕](../../assets/32-four-creases/NOTES.md)**　同一圆片上的四道折痕，复现四组扭簧对应的 2、3、4、5 个停点。d 组的支路 I 从平片静止松手，恒定非负阻尼到不了 105.87° 的浅谷。在 71.62° 增大一次阻尼后能进去。[复现前的安排](23-两条路.md)　·　[补加的对照](23-从平片能否到达.md)　·　[几何与动能界限](23-一片圆纸三种落点.md)　·　[纸样](../../assets/32-four-creases/四道折痕-圆片纸样.pdf)
- **[24 · 纸脊换向](../../assets/33-ridge-shift/NOTES.md)**　将同一个四折痕顶点铺成整张纸，沿两支检查可达范围。15,376 组裁边条件里，既有少掉两个停点的，也有多出一个的。保留四角、夹持格、总质量和势能，仅移动两道横折痕，速度阻尼为 0.141 时可分别落入三个位置。[事前问题](24-把折点铺开.md)　·　[追加对照](24-固定同一格.md)　·　[几何与动能界限](24-两行和三个落点.md)　·　[七页纸样](../../assets/33-ridge-shift/纸脊换向-整片纸样.pdf)
- **[25 · 碰到的瞬间](../../assets/34-panel-clearance/NOTES.md)**　按厚度和单侧退距看真实板边的第一次相遇。1,620 个可铺条件中另查 200 段同角错位。局部改变退距后，隔列的两块板也能先碰。比较 7 组松手，把撞后离开和停在止挡分开。[最初的安排](25-厚板的第一处接触.md)　·　[四块的试验](25-只调四个格子.md)　·　[六块的来由](25-四块够不够.md)　·　[接触数据](../../assets/34-panel-clearance/先碰到哪里.csv)
- **[26 · 六块板换位](../../assets/35-six-plates/NOTES.md)**　只调换六块全等板。固定行列质量与同姿态重心，得到四条运动和三个终点。用等距反例、独立时间积分和越峰动能界限检查。[试片约定](26-六块板如何换位.md)　·　[逐块配重](../../assets/35-six-plates/每块有多重.csv)　·　[两道分界](../../assets/35-six-plates/两道阻尼分界.csv)
- **[27 · 五次取样](../../assets/36-phase-overlap/NOTES.md)**　对齐五种取样起点。分开段的交叠、共同窗口和过短的事件。固定密集通过窗数与段数，仍有 109 种分布。用短串全枚举、独立闭包计数和整数规划复核。[观察约定](27-五种相位和同一段.md)　·　[再查哪几帧](27-再查哪几帧.md)　·　[联合分布](../../assets/36-phase-overlap/段数和窗数.csv)
- **[28 · 方片与弧线](../../assets/37-copper-collar/NOTES.md)**　从五件薄铜的照片估形，加一件两角先碰的反例。归到原片坐标，检查等距、运动、首触、拍摄和纸样。松手后同样的低速片段，等久了会出现不同去向。[怎样搭起方片](28-沿一道弧线翻起.md)　·　[七页纸样](../../assets/37-copper-collar/方片与弧线.pdf)　·　[时间步复核](../../assets/37-copper-collar/运动交叉核验.csv)
- **[29 · 越过分界](../../assets/38-opening-threshold/NOTES.md)**　相同的方片和压法，沿位置判首次越过，再把回转后的能量与耗散算清。另查两次相反的门槛变化和步长反例。[预置检验](29-只改一点阻尼.md)　·　[两端验算](../../assets/38-opening-threshold/两端验算.csv)　·　[时间步反例](../../assets/38-opening-threshold/离散梯度复查.csv)
- **[30 · 一线之间](../../assets/39-one-crease/NOTES.md)**　从纸背和折脊分辨两份相似的黄纸。固定折角和初始能量，看第一次回摆能否越过平面。[手描参照与推导](30-一条线中间弯了.md)　·　[九页纸样](../../assets/39-one-crease/一条折痕.pdf)　·　[同角松手记录](../../assets/39-one-crease/同角松手.csv)
- **[31 · 卷隅](../../assets/40-curling-edge/NOTES.md)**　在中央和两卷之间换手。用同一轮廓找回两层纸，配平总储能后只移停顿。[研究记录](31-卷回来的两角.md)　·　[纸样与记录表](../../assets/40-curling-edge/两角纸样.pdf)　·　[松手对照](../../assets/40-curling-edge/只改停顿.csv)
- **[32 · 帧间](../../assets/42-between-frames/NOTES.md)**　调换开窗时刻与时长。对照真实空间间距与投影，分别核查能否看见第一下和辨认两种停顿。[研究记录](32-帧间.md)　·　[取样区间](../../assets/42-between-frames/逐帧核算.csv)　·　[快门误差](../../assets/42-between-frames/快门抖动.csv)
- **[33 · 下一帧](../../assets/43-next-frame/NOTES.md)**　先遮住逐帧读数，逐个问五份存档。把最坏代价、固定清单与这一批实际走过的路径分开。[研究记录](33-下一帧.md)　·　[事先约定](../../assets/43-next-frame/补看约定.md)　·　[96 个条件](../../assets/43-next-frame/选择条件.csv)
- **[34 · 一片成器](../../assets/44-ruffled-rim/NOTES.md)**　五件铜器交换压褶与起底的次序。统一姿态后，只换一种塑性记忆。保留两条穿插的粗网格路径。[阶段记录](34-一片成器.md)　·　[换记忆](../../assets/44-ruffled-rim/交换记忆.csv)　·　[时间步与网格](../../assets/44-ruffled-rim/网格与时间步.csv)
- **[35 · 卷边之间](../../assets/45-turning-lip/NOTES.md)**　把 26 圈卷边的穿插追到拟合、工具和受力阶段。72 条运动逐段检查，保留反例。[阶段记录](35-卷边之间.md)　·　[计算复查](35-复算/复算.md)　·　[成形记录](../../assets/45-turning-lip/成形记录.csv)
- **[36 · 纸环](../../assets/46-folded-annulus/NOTES.md)**　从一圈曲线折痕看闭合、两端接触与快慢。静态对称分支 48 组，折速与初值 147 组。[读图与纸缝](36-圆环计算/轮廓与纸缝.md)　·　[波数](36-圆环计算/波数与折速.md)　·　[复算](36-圆环计算/复算.md)　·　[A4 试折手册与 5 张纸样](../../assets/46-folded-annulus/纸环-1比1纸样.pdf)
- **[37 · 同心](../../assets/47-concentric-folds/NOTES.md)**　六道圈的先后、松手、回弹和成形记忆。用留出的照片读数、相近净功和改变网格复查。[记录](37-同心计算/README.md)　·　[交换记忆](37-同心计算/交换记忆.md)　·　[换向](37-同心计算/四向换位.md)　·　[两侧](37-同心计算/在正中间.md)　·　[逐段复读](37-同心计算/同忆复核.md)　·　[七十条路径](37-同心计算/起折复查.md)　·　[十页纸样](../../assets/47-concentric-folds/同心-六圈纸样.pdf)
- **[38 · 轧杯](../../assets/48-rolled-cup/NOTES.md)**　从四层铜片到尖底杯。比较六图口沿、相同外形和第二次撑口。[读图](38-轧杯计算/README.md)　·　[同形试验](38-轧杯计算/同形试验.md)

## 复查与接续

在仓库根目录运行各节给出的命令。统计脚本可以依赖仓库内的源文件，素材自身全部独立，无网络、可双击打开。相机、慢放、分层查看和配色只改变观察方式。展示速度不代表材料或分子时间。

每轮留下以下记录。

1. 前一轮哪条证据或失败促成了这一轮，怎样的结果会反驳本轮判断。
2. 起始材料、边界条件、参数、样本、随机种子和复查入口。
3. 数值观察、对照实验、视觉检查和未验证部分。保留反例，修订时记录旧结果。
4. 下一轮优先处理最影响结论的缺口。给出能判断改进是否成立的指标。


仓库根目录用 `node docs/折叠研究/test.cjs --all` 打开每个对照画面。`--live` 改为检查已部署页面。`--switch` 重复切换前四轮的 16 个画面，共 64 次，同时检查控制台和每个 WebGL 上下文的错误码。脚本需要仓库约定的 Playwright 路径。用 `--all --study=38` 可单独检查第 38 轮的桌面与窄屏全部视图。阅读和操作模型本身不需要安装工具。
