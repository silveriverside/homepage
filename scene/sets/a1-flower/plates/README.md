# A1 背景画板

两张厚涂背景画板：横幅 `landscape.jpg`、竖幅 `portrait.jpg`。画幅宽于高时用横幅，否则用竖幅。

## 来源

- 2026-12-27 由芒用图像生成工具（`connector__matrix__generate_image`）一次生成两张，均成功。
- 风格参考：`silveriverside/art-style-collection` 里的 `collections/wlop-scene-grammar/assets/creation/creation-dandelion-seed-v2.jpg`（你自己的创作图）。只借配色、笔触和概括方式，不借内容。
- 没有用《鬼刀》原图作参考；原图版权归 WLOP 所有，不进本仓库。
- 提示词按同一仓库《WLOP 场景语法》的六条共性与量化区间写：冷色控全场、只在落日一处放暖色、形状概括、逆光带光晕与光尘、深色前景压角、笔触可见、明度分三档。

## 提示词

横幅（16:9）：

> Paint an empty landscape background plate in thick oil-paint strokes, using the reference image only for palette, brushwork and level of generalization. A wide dusk view of a misty mountain basin seen from a low meadow. The sky fills the upper half: deep teal and blue-grey laid in with broad horizontal brush strokes and palette-knife scrapes, in three or four value steps. One warm accent only: a low sun glow half hidden behind the far ridge on the right, about five-sixths of the way across and one-third of the way down, with a soft golden halo and a few drifting specks of light dust around it. The mountains are a few generalized silhouettes with rough, brushed edges, fading into cool mist. The lower third is a dark foreground meadow in deep blue-green, darkest at the bottom corners, with a few broad strokes suggesting grass. The left-centre of the picture stays calm and mid-dark, with only soft broad strokes. The picture contains only sky, mountains, mist and the dark meadow. Visible wide brush marks, rough edges and impasto texture throughout; cool colours cover about nine-tenths of the picture, warm colour only in the sun glow. About one third of the picture in deep shadow, three fifths in middle values, a few percent in light.

竖幅（9:16）：

> Paint an empty landscape background plate in thick oil-paint strokes, using the reference image only for palette, brushwork and level of generalization. A tall dusk view of a misty mountain basin seen from a low meadow. The sky fills the upper half: deep teal and blue-grey laid in with broad brush strokes and palette-knife scrapes, in three or four value steps. One warm accent only: a low sun glow half hidden behind the far ridge on the right, about five-sixths of the way across and two-fifths of the way down, with a soft golden halo and a few drifting specks of light dust around it. The mountains are a few generalized silhouettes with rough, brushed edges, fading into cool mist across the middle of the picture. The lower third is a dark foreground meadow in deep blue-green, darkest at the bottom corners, with a few broad strokes suggesting grass. The left-centre of the picture stays calm and mid-dark, with only soft broad strokes. The picture contains only sky, mountains, mist and the dark meadow. Visible wide brush marks, rough edges and impasto texture throughout; cool colours cover about nine-tenths of the picture, warm colour only in the sun glow. About one third of the picture in deep shadow, three fifths in middle values, a few percent in light.

## 2026-12-29 起：画板只管远处

湖面改成了 3D 的（见 `../water.js`），画板只提供天、远山和对岸；画板下半部分的草甸被湖面盖住，水里的倒影由湖面另算。以后重出画板时只画天、远山和对岸。

## 2026-12-29 重画：笔触更细更安静

你看了第一版画板之后说：「整个画面的这个油画涂抹感也显得特别的粗糙，特别的假。一点都不是那么精致的感觉。」
于是把两张画板各自作为底图重画了一遍（图像生成工具的编辑功能，一次两张，均成功）：构图、配色、落日位置不动，笔触改细改安静，去掉刮刀纹理。提示词：

> Repaint this landscape background as a refined digital painting. Keep the same composition, palette and lighting, but make the brushwork much finer and quieter. The sky is smooth, softly blended deep teal and blue-grey with only a few long, gentle horizontal strokes. The mountains are a few clean silhouettes with soft edges, fading into cool mist. Remove the heavy impasto ridges, the palette-knife scrapes and the coarse smear texture. The low sun and its warm glow stay exactly where they are. The lower part of the picture stays dark blue-green. No new objects, no text.

第一版（2026-12-27 生成的两张）不再使用。

## 入库版本

原图 5472×3072 与 3072×5472。入库存的是长边压到 2560 的副本（JPEG 质量 88），没有做其它处理。
