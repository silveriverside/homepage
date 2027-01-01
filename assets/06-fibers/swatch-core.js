/* 正面织图采用平片读法。格子保存从正面看到的组织，翻片后的执针动作由行号转换。 */
(function(root){
'use strict'
const {abs,min,max,floor,ceil}=Math
const draw=typeof module!=='undefined'&&module.exports?require('./patterns.js'):root.FiberPatterns
const dyes=[
  ['松绿','#226963'],['枣红','#a74136'],['靛蓝','#335782'],['姜黄','#ce8b35'],
  ['莓紫','#8f4768'],['苔绿','#738243'],['麦色','#cda479'],['霜白','#e5d7c2']
]
const patterns=[
  ['diamond','菱格',(x,y,w,h)=>abs(abs(x*2-w+1)+abs(y*2-h+1)-floor((w+h)*.49))<2],
  ['stockinette','纬平针',()=>false],
  ['garter','起伏针',(x,y)=>y%2],
  ['rib','单罗纹',x=>x%2],
  ['seed','桂花针',(x,y)=>(x+y)%2],
  ['tiles-knit','方块针',(x,y)=>(floor(x/2)+floor(y/3))%2],
  ['herring','人字纹',(x,y,w)=>(floor(abs(x-w*.5+.5))+y)%4<2],
  ['heart','小心形',(x,y,w,h)=>{
    const a=(x+.5-w*.5)*2.63/w,b=(y+.5-h*.5)*2.65/h
    return (a*a+b*b-.918)**3<a*a*b*b*b
  }]
]
const flip=c=>c==='K'?'P':'K'
const sizes=Array.from({length:7},(_,i)=>i+6)
const validDye=k=>Number.isInteger(k)&&k>=0&&k<dyes.length
function valid(q){
  return !!q&&sizes.includes(q.cols)&&sizes.includes(q.rows)&&validDye(q.dye)&&
    typeof q.cells==='string'&&q.cells.length===q.cols*q.rows&&/^[KP]+$/.test(q.cells)
}
function generate(cols,rows,dye,fn){
  const cells=Array.from({length:rows*cols},(_,i)=>fn(i%cols,floor(i/cols),cols,rows)).join('')
  const q={cols,rows,dye,cells}
  if(!valid(q))throw Error('织图格式不正确')
  return q
}
function preset(id='diamond',cols=9,rows=9,dye=0){
  const q=patterns.find(p=>p[0]===id)||patterns[0]
  return generate(cols,rows,dye,(...v)=>q[2](...v)?'P':'K')
}
function label(q){
  const match=patterns.find(p=>preset(p[0],q.cols,q.rows).cells===q.cells)
  return match?match[1]:'自画花样'
}
function encode(q){
  if(!valid(q))throw Error('无效图样')
  // 每个十六进制数保存连续四针，右侧的空位只填零。
  const data=q.cells.padEnd(ceil(q.cells.length/4)*4,'K').match(/.{4}/g).map(a=>
    parseInt(a.replaceAll('K','0').replaceAll('P','1'),2).toString(16)).join('')
  return [q.cols,q.rows,q.dye,data].join('.')
}
function decode(s){
  const m=/^#?(\d{1,2})\.(\d{1,2})\.(\d)\.([a-f0-9]{9,36})$/i.exec(s)
  if(!m)return null
  const [,a,b,c,bits]=m,cols=+a,rows=+b,dye=+c
  if(bits.length!==ceil(cols*rows/4))return null
  const cells=Array.from(bits,ch=>parseInt(ch,16).toString(2).padStart(4,'0')).join('').slice(0,cols*rows).replaceAll('0','K').replaceAll('1','P')
  const q={cols,rows,dye,cells}
  return valid(q)&&encode(q)===s.replace(/^#/,'').toLowerCase()?q:null
}
function open(s){
  s=(s||'').replace(/^#/,'')
  const classic=['stockinette','garter','rib','seed','tiles-knit'].indexOf(s)
  return decode(s)||(classic<0?preset(s):preset(s,8,classic===4?9:7,[1,3,0,2,4][classic]))
}
function size(q,cols,rows){
  // 保持右下角的起织位置。增加的格子默认正面下针。
  return generate(cols,rows,q.dye,(x,y)=>{
    const c=x+q.cols-cols
    return c>=0&&y<q.rows?q.cells[y*q.cols+c]:'K'
  })
}
function transform(q,how){
  return generate(q.cols,q.rows,q.dye,(x,y,w,h)=>{
    const type=q.cells[y*w+x]
    if(how==='mirror')return q.cells[y*w+(w-1-x)]
    if(how==='turn')return q.cells[(h-1-y)*w+x]
    if(how==='invert')return flip(type)
    if(how==='back')return flip(q.cells[y*w+w-1-x])
    return type
  })
}
function put(q,x,y,c){
  const i=y*q.cols+x
  if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=q.cols||y<0||y>=q.rows||!['K','P'].includes(c)||q.cells[i]===c)return q
  return {...q,cells:q.cells.slice(0,i)+c+q.cells.slice(i+1)}
}
function pass(q,j){
  const {cols,rows,cells}=q
  if(!Number.isInteger(j)||j<0||j>=rows)throw Error('行号超出织图')
  const face=j%2===0,groups=[]
  const steps=Array.from({length:cols},(_,k)=>{
    const x=face?cols-1-k:k,i=j*cols+x,type=cells[i],work=face?type:flip(type)
    if(groups.at(-1)?.work===work)groups.at(-1).count++
    else groups.push({work,count:1})
    return {x,y:j,i,type,work,order:k+1}
  })
  const text=groups.map(g=>g.count+(g.work==='K'?'下':'上')).join('  ')
  return {steps,face,text,groups,arrow:face?'←':'→'}
}
function make(q){
  if(!valid(q))throw Error('不能生成该织图')
  return draw.create('swatch',{...q,color:dyes[q.dye][1]})
}
function knitMap(q){
  const ordered=Array.from({length:q.rows},(_,y)=>pass(q,y).steps).flat()
  const positions=Array.from({length:ordered.length})
  ordered.forEach((q,k)=>{positions[q.i]=k})
  return {ordered,positions}
}
const api={patterns,dyes,sizes,valid,generate,preset,label,encode,decode,open,size,transform,put,pass,make,knitMap}
if(typeof module!=='undefined'&&module.exports)module.exports=api
else root.Swatch=api
})(globalThis)