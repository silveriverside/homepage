// 在修改 catalog.js 或 references.js 后重建中文图录。只用 Node 内置模块。
const fs = require('node:fs')
const path = require('node:path')
const {items,groups} = require('./catalog.js')
const references = require('./references.js')
const comparison = require('./comparison.js')
const refs = references.flatMap(r=>r.photos)
let result = ['# 线的走法 · 资料图录','',
  '[三维互动](index.html)　·　[打结过程](tie.html)　·　[成圈与加捻](loom.html)　·　[小样织图](swatch.html)　·　[牵引对照](draw.html)　·　[正反面对照图册](atlas.html)　·　[仿真说明](NOTES.md)','',
  items.length+' 个样本。依次收录 20 个绳结、10 种编发、10 种绳编、4 种机织组织、6 种刺绣、10 种针织、5 种钩编及 5 种纺纱与合股结构。常见与少见是本组选样的相对划分，没有做使用频率统计。','',
  '图下注有每张图片的文件页、署名和许可。'+refs.filter(p=>p.url).length+' 张第三方图片来自 Wikimedia Commons，使用原件或来源网站提供的预览版本，保留各自许可，未改绘。其余 '+refs.filter(p=>!p.url).length+' 张为本图录绘制。原图和各站图解用于核对穿压、股数和外形，示范的配色、松紧、圈数和收尾可能不同。外站链接仅在主动打开时联网。','',
  '这些说明用于观察结构。绳结的承载、滑移、磨损和安全性没有经过实测，请勿用于攀登、救援或承重操作。','']
let g = -1
for(const it of items) {
  const {links,photos} = references[it.n-1]
  if(g!==it.group) { g=it.group; result.push('## '+groups[g],'') }
  result.push('### '+it.num+'　'+it.name+' · '+it.en,'',
    '[三维模型](index.html#'+it.id+')'+(it.n<=20?'　·　[打结过程](tie.html#'+it.id+')':'')+(it.motion?'　·　[局部动作 · '+it.focus+'](loom.html#'+it.motion+')':'')+(it.n>=51&&it.n<=55?'　·　[小样织图](swatch.html#'+it.id+')':'')+'　·　[沿线看](index.html?walk=1#'+it.id+')　·　[对照图册](atlas.html#'+it.id+')　·　[正面](views/'+it.id+'-front.webp)　·　[背面](views/'+it.id+'-back.webp)','',it.feature,'',...it.steps.map((s,i)=> (i+1)+'. '+s),'',it.watch,'',comparison[it.n-1],'',
    photos.map(p=>'<img width="245" src="'+p.src+'" alt="'+it.name+' · '+p.name.replaceAll('&','&amp;')+'">').join(' '),'')
  for(const p of photos){
    if (!fs.existsSync(path.join(__dirname,p.src))) throw Error(p.src)
    result.push('- '+(p.url ? '['+p.name.replaceAll('_',' ')+']('+p.url.replaceAll('(','%28').replaceAll(')','%29')+') · '+p.by+' · ['+p.license+']('+p.terms+')' : p.name+' · '+p.by))
  }
  result.push('',links.map(l=>'['+l.label+']('+l.url+')').join('　·　'),'','---','')
}
fs.writeFileSync(path.join(__dirname,'图录.md'),result.join('\n').trimEnd()+'\n')

// 即使单独查看 refs/，也能从文件名查到原图和许可。
const credits=['# 参考图片与许可','',
  '外部图像取自 Wikimedia Commons，保留原件或原站提供的预览，未改绘。各图分别使用表中所列许可或公有领域标识。许可范围以原文件页为准。','',
  '| 本地文件 | 原文件 | 作者 | 许可或标识 |','| --- | --- | --- | --- |']
for(const p of refs){
  const title=p.name.replaceAll('_',' ').replaceAll('|','&#124;')
  const local=p.src.slice('refs/'.length)
  const href=p.url?.replaceAll('(','%28').replaceAll(')','%29')
  credits.push('| ['+local+']('+local+') | '+(href?'['+title+']('+href+')':title)+' | '+p.by.replaceAll('|','&#124;')+' | '+
    (p.terms?'['+p.license+']('+p.terms+')':p.license)+' |')
}
fs.writeFileSync(path.join(__dirname,'refs/图源.md'),credits.join('\n')+'\n')