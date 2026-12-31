# 07 · 折面研究

[打开交互页](index.html)　·　[八件对照图](preview.jpg)

双击 `index.html` 可以离线查看。页面按参考图分别重建八种形态。模型、纹理和光照都在本文件内生成。只有主动点开外部参考链接才需要联网。

![旋纹、拱口、六角星、铜片、不锈钢、鞍面、橘缎和纸球的成品对照](preview.jpg)

## 怎么比较

- 用 1–8、左右方向键或左侧目录逐件切换。窄屏下用上方的名称菜单和箭头。
- 点画面、按空格或点「展开」，从成品回到压线图。拖滑杆可以停在任意阶段。拖动翻面，滚轮或双指缩放，按 R 或「复位」恢复视角。
- 默认按作品切换表面。手动选中任一材质后，换作品时会保留该材质。点材质名或按 M 恢复每件的默认表面。除表中八种外，还有烧灼异色和黑铁可供对照。
- 右上角「复刻笔记」可以查看当前作品的观察、推定和原作来源。嵌入时可用 `?embed=1&piece=4` 直接显示第 4 件。`?paused=1` 使展开与折起直接到达端点。

## 选图与重建

作品名与作者按来源标注。本页中文名描述重建的形态。数量、节距、材质配方和折深是本模型的取值。除铜片和钢板外，参考还包含纸作、织物与银色纸饰。没有把网上的照片贴在模型上，也没有将原图收进仓库。

| 顺序 | 公开参考 | 模型默认表面 | 重建时保留的特征 |
|---|---|---|---|
| [01 旋纹连方](index.html?piece=1) | [Ekaterina Lukasheva · Continuum](https://kusudama.me/origami/Continuum) · [实物图](https://kusudama.me/gallery/Continuum/Continuum/Continuum-2178.jpg) | 蓝紫珠光 | 4 × 4 同向旋心，角点相接，边中点下沉 |
| [02 交错拱口](index.html?piece=2) | [David Huffman · Arches](https://fab.cba.mit.edu/classes/864.20/people/alfonso/final.html) · [实物图](https://fab.cba.mit.edu/classes/864.20/people/alfonso/Folding%20Precisely%20Calculating%20Every%20Possible%20State%20d904cb3c5e7d400ba066d7e098fdc65b/Untitled%203.png) | 雾白纸 | 四个横向周期，五排弧面，上下排错开半格 |
| [03 六角星簇](index.html?piece=3) | [Polly Verity · Paper4](https://www.wired.com/2016/07/gorgeous-tessellating-papercraft-inspired-bauhaus/) · [实物图](https://media.wired.com/photos/5926db08f3e2356fd800aaaa/191%3A100/w_1280%2Cc_limit/Paper4.jpg) | 象牙纸 | 39 个完整六角单元，三角形重心下沉 |
| [04 铜片立浪](index.html?piece=4) | [Chen-Ming Lin · Untitled](https://www.foldforming.org/2023.html) · [实物图](https://www.foldforming.org/uploads/5/3/3/4/5334415/li-2023-jc-chen-ming-lin-untitled-1_2.jpeg) | 氧化铜 | 20 列、14 行锯齿单元，中央收紧，两翼外翻 |
| [05 人字折板](index.html?piece=5) | [Kade Chan · 不锈钢折纸](https://kadechan.blogspot.com/2018/04/acid-etched-stainless-steel-origami.html) · [实物图](https://2.bp.blogspot.com/-YRr3s5Oi0o8/WssfabbTqeI/AAAAAAAAIK0/D3GjrH3P0Qwz8hkHldVgA4-dWPrZVNXgQCLcBGAs/s1600/20180409_142727.jpg) | 镜面钢 | 八排交替错位，两侧在半个单元处截平 |
| [06 方褶鞍面](index.html?piece=6) | [Michał Kosmulski · Hypar](https://origami.kosmulski.org/models/hypar) · [实物图](https://origami.kosmulski.org/img/models/h/hypar.jpg) | 苔色纸 | 18 道同心方褶与两组反向起伏的对角线 |
| [07 方扭缎褶](index.html?piece=7) | [Gathering Folds · Twists](https://gatheringfolds.com/products/twists-smocking-pack) · [实物图](https://gatheringfolds.com/cdn/shop/products/il_fullxfull.2347624670_t2vx_1024x1024%402x.jpg?v=1591979482) | 柿橘缎 | 5 × 6 组软褶，格心鼓起，缝点收束 |
| [08 放射折球](index.html?piece=8) | [Verde · 银色手折纸球](https://verdestore.com.au/cdn/shop/files/RoundPaperDecorationSilverBottom.jpg?v=1700796415&width=869) | 银箔纸 | 十六组经向褶围合，极点保留小开口 |

## 逐件复盘

### 01　先看旋纹之间有没有空位

和素材 05 的旋纹不同，Continuum 里相邻旋心之间没有独立的方口。取一条从格心到角点的三次贝塞尔曲线作山折，另取一条从格心到边中点的曲线作谷折。两条山折夹一条谷折，旋转四次后拼成一格。边界点用同一条轨迹控制，折起时才不会在四格相交处裂开。先关掉珠光检查跨格的 S 线，再把渐染加回来。原作的局部卷曲更紧，这里保留了较宽的折面。

### 02　拱口取决于上下两排怎么错开

[MIT 课程页收录的图和压线图](https://fab.cba.mit.edu/classes/864.20/people/alfonso/Folding%20Precisely%20Calculating%20Every%20Possible%20State%20d904cb3c5e7d400ba066d7e098fdc65b/Untitled%203.png)可以上下对读。上排拱顶对下排拱脚，中间还有一重回折。做法是把两条抛物线相移半格，中间加一条回折线，共同定义两条窄曲面。早期将内折线与拱脚的高度分别指定，收尖时出现小缝。让退化到同一点的两端坐标一致后消失。参考中的外框没有建入。

### 03　改一个低点，比加密网格更有效

第一遍把低点设在六边形的边中点，得到一排锥形凸起。重新看 [Polly Verity 的局部](https://media.wired.com/photos/5926db08f3e2356fd800aaaa/191%3A100/w_1280%2Cc_limit/Paper4.jpg)，每个浅坑由三块折面相接。将低点移入小三角形的重心后，每对相邻折面才呈现菱形花瓣。照片只给出局部，外边界用完整六角单元推定。

### 04　铜片有两种不同尺度的弯折

[比赛页](https://www.foldforming.org/2023.html)标注实物为 0.3 mm 铜片。近看是交错的三角面，远看整件向两侧卷起。先让相邻列错开，再把整片压进一个弯槽，控制中央和两翼的间距。铜色分为暗氧化层、偏红的裸铜和磨亮的折边。模型保留规则的三角折纹，原作中心的挤叠、边口的钝圆和手工扭转只做了近似。

### 05　看钢板的外边，别把反光当折痕

人字折的几组平面会在一个角度下看似立方体。用 [作者手持钢板的照片](https://2.bp.blogspot.com/-YRr3s5Oi0o8/WssfabbTqeI/AAAAAAAAIK0/D3GjrH3P0Qwz8hkHldVgA4-dWPrZVNXgQCLcBGAs/s1600/20180409_142727.jpg) 和侧视图交叉检查，沿长边追踪完整的平行四边形，再在左右两侧截去半格。调整镜头倾角和反光板的位置后，明亮区域才连成条。照片里工作台和房间的倒影改为虚拟灯箱。未模拟蚀刻工序和实际回弹。

### 06　先保留四角，再复现三角形的投影

同心方褶以相反方向逐环折起，并让两组对角一高一低。[折法说明](https://erikdemaine.org/hypar/)和实拍图都用于判断原始展开形状。初版按成品的轮廓取景，会把抬起的一角裁掉。转到侧面找出最高点再调镜头，可以看到方纸如何在某个视角形成三角形轮廓。这里以连续弯曲逼近纸片，未求解逐环的真实应力。

### 07　缎面要把缝点、褶肩和格心分开

参考图里格心柔软鼓起，两组缝线互相扭开。直接沿格边折出尖角会像硬塑料。用平滑曲面收紧格点，让经纬方向相反地侧移，再把细丝纹留在布面坐标里。转动时，高光会移过褶肩。实物有背面缝合和局部叠布，模型只有一层近似曲面。平铺的格线只表示收束区，不能用作走针图。

### 08　先展开接缝，再摊平折带

球体以长条形片材为起点，两端向极点收束，长边方向沿圆弧合拢。把矩形直接线性插值到球面容易让背面穿过中心，因此改用随进度变化的包角。半折时看开口，折起时看两极。依据[银纸球照片](https://verdestore.com.au/cdn/shop/files/RoundPaperDecorationSilverBottom.jpg?v=1700796415&width=869)推定另一极与背面，省略挂绳和小珠。环缝合拢后仍是两条重合的边，方便再次展开。

## 下次复刻的检查顺序

1. **画出连接关系。** 找出重复单元、旋向、相邻行的错位、山谷交点和被裁掉的半个单元。特别留意原图只展示了局部的情况。
2. **先用雾白纸看形。** 先看外轮廓与遮挡，再翻到背面找缝。若菱形在白纸下变成圆丘，应先改折线位置。
3. **固定几何再换材料。** 镜面钢以反射明暗分面，氧化铜以折边磨损提示受力，纸作主要靠漫反射与谷内遮光，缎面靠渐变肩部与细丝高光。用同一机位区分画面变化来自哪里。
4. **查过渡状态。** 压线图能看见相位与节距，半折能暴露共点不一致，斜视能检查深度，背面能看出回折是否接上。不同折法分别取景，画面大小不能用来比较实物尺寸或测量面积。

## 验证与边界

这是照片驱动的视觉重建。页面以图纸坐标定位纹理和标线，用顶点变形、分面法线、方向光阴影与屏幕空间遮蔽表现折叠。自由弯折、折角和薄边是近似。动画允许局部伸缩，不能推导出可加工纸样、金属成形工艺或布料受力。

按仓库约定设置 Playwright 环境变量后，在仓库根目录运行以下命令。

```powershell
node tools/check-asset.js assets/07-fold-studies/index.html __foldStudies
node assets/07-fold-studies/test.js
```

- 在 Chromium + SwiftShader 下，普通页和嵌入页、八件切换、十种表面、材质保留与恢复、笔记、滑杆、动画端点、翻面、滚轮、窄屏菜单与模拟双指缩放通过检查。未记录外部网络请求或页面错误。
- 对 8 件 × 5 档折叠程度检查展开坐标共点、欧拉特征、非有限值及退化三角形。前七件另查平面投影翻转。球面会自然绕到背面，未套用该项判据。检查不能排除任意角度或任意时刻的自交。
- 另以截图复看八件的默认材质、统一雾白纸、展开、半折和背面。实体尺寸与工艺、实机触摸、硬件帧率、Safari 和 Firefox 未验证。
