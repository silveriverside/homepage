/* node validate-surface.cjs [--csv]。按 GPU 的每一小段扫掠护套，不把浮丝算作实体。
   与绘制器分开重建包围盒。最近点沿两边直接求内部驻点与四种端点情形。 */
'use strict'
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {items}=require('./catalog.js')
const {ids,make,slipTrial}=require('./tie-plans.js')
const {Tying}=require('./tie-physics.js')
const {Sweep,crest}=require('./tie-surface.js')
const {segmentTo,pointTo}=require('./validate-tie.cjs')
const {max,min,sqrt,abs}=Math
function measure(plan){
  const run=new Tying(plan,{cache:false}),s=run.sim
  const display=Object.create(s)
  display.p=new Float32Array(s.p.length)
  const sweep=new Sweep(display)
  const {pos,tangent,r}=sweep
  const start=new Float64Array(pos.length),end=start.slice(),edge=start.slice()
  const sq=new Float64Array(r.length),index=s.segments
  const row={id:plan.id,steps:run.total,scale:1,turn:0,gap:1,shell:1.0001,pole:1.0001,maxLine:0}
  const lengths=s.model.lines.map(l=>s.len.slice(l.start,l.stop).reduce((a,b)=>a+b))
  for(let k=0;k<=run.total;k++){
    if(k)run.step()
    display.p.set(s.p)
    sweep.update()
    for(const [id,l] of s.model.lines.entries()){
      let sum=0
      for(let i=l.start;i<l.stop-1;i++){
        const j0=3*i
        sum+=sqrt((s.p[j0+3]-s.p[j0])**2+(s.p[j0+4]-s.p[j0+1])**2+(s.p[j0+5]-s.p[j0+2])**2)
        const rad=l.r*crest*1.001
        for(let u=0;u<3;u++){
          let lo=Infinity,hi=-Infinity
          for(let j=i*12+u;j<=i*12+u+12;j+=3){lo=min(lo,pos[j]);hi=max(hi,pos[j])}
          start[j0+u]=lo-rad;end[j0+u]=hi+rad
        }
        for(let a=i*4;a<i*4+4;a++){
          const v=3*a,w=v+3
          const x=edge[v]=pos[w]-pos[v],y=edge[v+1]=pos[w+1]-pos[v+1],z=edge[v+2]=pos[w+2]-pos[v+2]
          sq[a]=x*x+y*y+z*z
          const ax=tangent[v],ay=tangent[v+1],az=tangent[v+2]
          const bx=tangent[w],by=tangent[w+1],bz=tangent[w+2]
          const cos=(ax*bx+ay*by+az*bz)/sqrt((ax*ax+ay*ay+az*az)*(bx*bx+by*by+bz*bz))
          const pad=max(r[a],r[a+1])*crest
          row.turn=max(row.turn,sqrt(max(0,2-2*cos)/sq[a])*pad)
          row.scale=min(row.scale,min(r[a],r[a+1])/l.r)
          for(const pole of s.model.poles){
            const d=sqrt(pointTo(pos[v+1]-pole.y,pos[v+2]-pole.z,0,y,z,0,y*y+z*z+1e-30))
            row.pole=min(row.pole,(d-pole.r)/pad)
          }
        }
      }
      row.maxLine=max(row.maxLine,abs(sum/lengths[id]-1))
      if(l.closed){
        const a=4*l.start,b=4*(l.stop-1)
        assert.equal(r[a],r[b])
        for(let j=0;j<3;j++){
          assert.equal(pos[3*a+j],pos[3*b+j]);assert.equal(tangent[3*a+j],tangent[3*b+j])
        }
      }
    }
    // 逐对穷举，不使用动力学或护套绘制的候选表。
    for(let j=0;j<index.length;j++){
      const i=index[j],g=3*i,l=s.model.lines[s.owner[i]]
      for(let b=j+1;b<index.length;b++){
        const h=index[b],z=3*h
        if(end[g]<start[z]||end[z]<start[g]||end[g+1]<start[z+1]||end[z+1]<start[g+1]||end[g+2]<start[z+2]||end[z+2]<start[g+2])continue
        if(s.owner[i]===s.owner[h]){
          const d=s.arcs[h]-s.arcs[i]
          if(h-i<3||d<l.r*3.56||l.closed&&s.arcs[l.stop-1]-d<3.56*l.r)continue
        }
        for(let u=4*i;u<4*i+4;u++)for(let v=4*h;v<4*h+4;v++){
          const a=3*u,c=3*v
          const gap=sqrt(segmentTo(pos[a]-pos[c],pos[a+1]-pos[c+1],pos[a+2]-pos[c+2],
            edge[a],edge[a+1],edge[a+2],edge[c],edge[c+1],edge[c+2],sq[u],sq[v]))
          const span=crest*(max(r[u],r[u+1])+max(r[v],r[v+1]))
          row.shell=min(row.shell,gap/span)
          row.gap=min(row.gap,gap/(s.r[i]+s.r[h]))
        }
      }
    }
  }
  if(!s.model.poles.length)row.pole=null
  return row
}
function check(){
  const cases=process.argv.filter(v=>/^\d+$/.test(v)).map(v=>ids[+v-1])
  const csv=[['样本','步数','最小截面比例','最大相邻单位切向变化与弦长比乘外半径','中心距比标称半径和（截到1）','中心距比外包半径和（截到1.0001）','柱面间距比外包半径（截到1.0001）','逐绳最大总长相对变化']]
  let failed=0
  for(const id of cases.length?cases:ids){
    const p=make(id)
    if(id==='slip')slipTrial(p)
    p.weighted=process.argv.includes('--weight')
    const row=measure(p)
    const it=items[ids.indexOf(id)]
    csv.push([it.num+' '+it.name+(id==='slip'?'含抽脱':''),row.steps,...['scale','turn','gap','shell','pole','maxLine'].map(k=>row[k]===null?'':row[k].toFixed(8))])
    if(process.argv.includes('--json'))console.log(JSON.stringify(row,(k,v)=>typeof v==='number'?+v.toFixed(6):v))
    try{
      assert.ok(row.scale>.95&&row.turn<1&&row.gap>.97)
      assert.ok(row.shell>=1&&(!p.model.poles.length||row.pole>=1))
      assert.ok(row.maxLine<.003)
    }catch(e){failed++;console.error(row,e.message)}
  }
  if(failed)throw Error(failed+' 项检查未通过')
  if(process.argv.includes('--csv')){
    assert.equal(csv.length,21)
    fs.writeFileSync(path.join(__dirname,process.argv.includes('--weight')?'自重护套.csv':'护套数据.csv'),'\ufeff'+csv.map(r=>r.join(',')).join('\n')+'\n')
  }
  console.log(csv.length-1,'项护套检查通过，活结包括抽脱')
}
if(require.main===module)check()
module.exports={measure}
