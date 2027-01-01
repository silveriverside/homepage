/* 独立核对互套和换列。检查离散线段和指定投影，不把圈数当作承载试验。 */
'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs'),path=require('node:path')
const {create}=require('./patterns.js')
const {Simulation}=require('./mechanics.js')
const {projection}=require('./routes.js')
const knitting=require('./knitting.js')
const {abs,min,max,hypot}=Math
const round=x=>Math.round(x*1e6)/1e6
const expectedKnit={
  stockinette:[8,7,1,48],garter:[8,7,1,48],rib:[8,7,1,48],seed:[8,7,1,48],
  'tiles-knit':[8,9,1,64],cable:[8,7,1,48],'slip-knit':[8,7,1,39],tuck:[8,7,1,48],
  pillar:[5,7,5,30],tricot:[8,7,7,36]
}
function knit(s,custom=false){
  const {id,knit,lines}=s.model
  const {stitches:st,W,cols,rows,warp}=knit
  const projected=projection(s).records
  let pairs=0,depth=Infinity
  const index=q=>lines[q.m||0].start
  for(const q of st){
    if(q.type==='T')continue
    const through=st.filter(p=>p.hr===q.j&&p.hc===q.c)
    if(!warp&&q.j>0)assert.equal(through.length,(id==='tuck'&&knit.chart[q.j-1][q.c]==='T')?2:1)
    for(const old of through){
      const h=old.i+index(old),headBand=1.32*W/lines[old.m||0].r
      // 在旧圈头和新圈两脚的材料邻域内找交叉。旧圈和集圈弧在背面叠置，分别计数。
      for(const [k,leg] of q.legs.entries()){
        const u=index(q)+leg,legBand=.64*W/lines[q.m||0].r
        const hits=[]
        for(const e of projected){
          if(abs(e.x-q.foot.x)>.427*W||abs(e.y-q.foot.y)>.42*W)continue
          const a=e.i+e.q,b=e.j+e.r
          if(abs(a-u)<legBand&&abs(b-h)<headBand)hits.push([a-u,e.z])
          if(abs(b-u)<legBand&&abs(a-h)<headBand)hits.push([b-u,-e.z])
        }
        hits.sort((l,r)=>l[0]-r[0])
        const sign=(k?-1:1)*q.foot.s
        const where=id+' 横列 '+(q.j+1)+' 针位 '+(q.c+1)+' 腿 '+k
        assert.equal(hits.length,2,where+' 各穿过圈边两次')
        assert.ok(hits[0][0]<0&&hits[1][0]>0,where+' 分居圈根两侧')
        const vals=[-hits[0][1]*sign,hits[1][1]*sign]
        assert.ok(min(...vals)>0,where+' 穿套方向')
        depth=min(depth,...vals)
      }
      pairs++
    }
  }
  if(!custom){
    assert.deepEqual([cols,rows,lines.length,pairs],expectedKnit[id])
    if(warp){
      for(const [i,l] of lines.entries()){
        const pos=l.cues.map(e=>e.c)
        assert.deepEqual(pos,id==='pillar'?[i,i,i,i,i,i,i]:[i,i+1,i,i+1,i,i+1,i])
      }
    }else{
      const repeat={stockinette:['KKKKKKKK'],garter:['KKKKKKKK','PPPPPPPP'],rib:['KPKPKPKP'],
        seed:['KPKPKPKP','PKPKPKPK'],'tiles-knit':['KKPPKKPP','KKPPKKPP','KKPPKKPP','PPKKPPKK','PPKKPPKK','PPKKPPKK'],
        cable:['PPKKKKPP','PPKKKKPP','PPKKKKPP','PPLLRRPP','PPKKKKPP','PPKKKKPP','PPKKKKPP'],
        'slip-knit':['KKKKKKKK','KMKMKMKK','KKKKKKKK','KKMKMKMK'],tuck:['KKKKKKKK','KTKTKTKK','KKKKKKKK','KKTKTKTK']}[id]
      assert.deepEqual(knit.chart.map(row=>row.join('')),Array.from({length:rows},(_,i)=>repeat[i%repeat.length]))
      if(id==='cable'){
        const a=st.filter(q=>q.type==='L'),b=st.filter(q=>q.type==='R')
        const front=i=>a.some(q=>i>q.legs[0]&&i<q.legs[1])
        const back=i=>b.some(q=>i>q.legs[0]&&i<q.legs[1])
        const x=projected.filter(e=>front(e.i)&&back(e.j)||front(e.j)&&back(e.i))
        assert.equal(x.length,16,'前后两组各四条腿')
        assert.ok(x.every(e=>e.z>0?front(e.i)&&back(e.j):front(e.j)&&back(e.i)),'麻花的前组必须全在上面')
      }
    }
  }
  return {title:'成对穿套',count:pairs,minGap:round(depth)}
}
const ids=[...knitting.ids]
function check(id){
  const m=create(id),s=new Simulation(m)
  const profile=knit(s)
  for(const l of m.lines){
    assert.ok(l.cues.length>0)
    assert.ok(l.cues.every((q,j)=>q.i>=0&&q.i<l.points.length&&(!j||q.i>l.cues[j-1].i)))
  }
  const init=s.capture()
  assert.ok(init.ratio>.998,id+' 初始间距 '+init.ratio)
  const data={id,n:s.n,lines:m.lines.length,...profile,clearance:round(init.ratio)}
  return data
}
if(require.main===module){
  const names=process.argv.slice(2).filter(a=>!a.startsWith('--'))
  const rows=(names.length?names:ids).map(id=>{
    const row=check(id)
    if(!process.argv.includes('--json'))console.log(id,row.n,row.lines,row.title,row.count,row.minGap,row.clearance)
    return row
  })
  if(process.argv.includes('--json'))console.log(JSON.stringify(rows))
}
module.exports={knit,check}
