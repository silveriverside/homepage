# 澄的两条核心镜头预览

这是独立试做，不接入正式 `scene/*`。

先启动仓库静态服务：

```powershell
node scene/dev/serve.js 8877
```

然后打开：

- `http://127.0.0.1:8877/preview/cheng/index.html?line=rise`：蒲公英到城堡升起，拖拽湖面可以画线。
- `http://127.0.0.1:8877/preview/cheng/index.html?line=death`：长廊到死亡、白光、太阳和山坡回访。

用 `at` 固定关键状态，方便截图：

- `line=rise&at=0` 蒲公英；`at=4` 种子飞升；`at=9` 湖面倒影；`at=16` 城堡升起后的全景。
- `line=death&at=4` 长廊；`at=9` 白光；`at=15` 太阳与种子；`at=19` 山坡发芽。

加上 `embed=1` 会隐藏预览说明层，用于检查嵌入画面。
