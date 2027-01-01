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
const spinning=require('./spinning.js')
function rotation(track) {
 let last,total=0
 for(const q of track){
   const theta=Math.atan2(q[2],q[0])
   if(last!==undefined)total+=Math.atan2(Math.sin(theta-last),Math.cos(theta-last))
   last=theta
 }
 return total/(Math.PI*2)
}
function sampleLine(s,l,n=121) {
 // 沿采样段的归一化序号配对。复捻读对子差向量及均值的绕轴数，包含两头散开的部分。
 const p=s.p,pts=[]
 for(let j=0;j<n;j++){
  const pos=l.start+j*(l.stop-l.start-1)/(n-1)
  const a=Math.floor(pos),k=pos-a
  pts.push([0,1,2].map(d=>p[3*a+d]+(k?k*(p[3*a+3+d]-p[3*a+d]):0)))
 }
 return pts
}
function pair(l,r,sign){return l.map((a,i)=>a.map((x,k)=>(x+sign*r[i][k])*.5))}
function twist(s){
 const {id,lines}=s.model
 const tracks=lines.map(l=>sampleLine(s,l)),turns=[]
 if(id==='draft'){
   for(let k=2;k<14;k+=2) turns.push(rotation(tracks[k].concat(tracks[k+1])))
 }else if(id==='cabled-yarn'){
   const [a,b,c,d]=tracks
   turns.push(rotation(pair(a,b,-1)),rotation(pair(c,d,-1)),rotation(pair(a,b,1)),rotation(pair(c,d,1)))
 }else if(id==='wrapped-yarn')turns.push(rotation(tracks[1]))
 else turns.push(...tracks.map(rotation))
 return turns
}

function spin(s){
 const values=twist(s)
 const {id,lines}=s.model
 const refs={
   draft:[2.35,2.35,2.35,2.35,2.35,2.35],
   'ply-two':[-3.55,-3.55],
   'ply-three':[-3.17,-3.17,-3.17],
   'cabled-yarn':[-5.44,-5.44,1.79,1.79],
   'wrapped-yarn':[17]
 }
 const want=refs[id]
 assert.equal(values.length,want.length)
 let diff=0
 values.forEach((v,i)=>{
   assert.equal(Math.sign(v),Math.sign(want[i]),id+' 捻向')
   diff=max(diff,abs(v-want[i]))
 })
 assert.ok(diff<.15,id+' 初始圈数和装配后卷数')
 if(id==='draft'){
   assert.equal(lines.length,14)
   const stagger=new Set()
   for(let m=0;m<lines.length;m+=2){
     const a=lines[m],b=lines[m+1]
     assert.equal(a.lane,b.lane)
     assert.equal(s.w[a.start],0)
     assert.equal(s.w[b.stop-1],0)
     assert.ok(s.w[a.stop-1]>0&&s.w[b.start]>0)
     stagger.add(a.span[1])
   }
   assert.equal(stagger.size,7)
 }else if(id==='wrapped-yarn'){
   assert.equal(lines.length,2)
   const inside=sampleLine(s,lines[0])
   assert.ok(inside.every(p=>hypot(p[0],p[2])<.04))
 }else{
   assert.ok(lines.every(l=>l.twist<0),'单纱表面为 Z 捻')
 }
 return {title:'绕轴转数',count:values.map(round).join(' / '),minGap:null}
}
const crochet=require('./crochet.js')
// 虚拟过圈面只用于测量，核对同一根线进入和返回的先后。半径小于圈头的半宽。
function hook(s){
  const {lines,crochet:ch}=s.model

  const tag={base:'b',picked:'p',over:'O',active:'A',intermediate:'I'}
  const expect=[null,['b','A','-A','-b'],['b','-b','p','A','-A','-p'],
    ['b','-b','p','O','A','-A','-O','-p'],['b','-b','p','O','-O','-p','I','A','-A','-I']][ch.type]
  const sequences=Array.from({length:ch.n},()=>[])
  let greatest=0
  for(const {m,j,p,kind,normal} of ch.gates){
    const l=lines[m],a=s.p,hits=[]
    for(let i=l.start;i<l.stop-1;i++){
      const u=i*3
      const q=[0,1,2].map(k=>a[u+k]-p[k])
      const d=[0,1,2].map(k=>a[u+3+k]-p[k])
      const A=q.reduce((x,v,k)=>x+v*normal[k],0),B=d.reduce((x,v,k)=>x+v*normal[k],0)
      if((A<0)===(B<0))continue
      const t=A/(A-B)
      const dist=hypot(...q.map((v,k)=>v+(d[k]-v)*t))
      if(dist<.252){
        greatest=max(greatest,dist)
        hits.push([i+t,Math.sign(B-A)])
        if(m)sequences[j].push([i+t,(B<A?'-':'')+tag[kind]])
      }
    }
    assert.deepEqual(hits.map(h=>h[1]),[1,-1],s.model.id+' 第 '+(j+1)+' 针 '+kind)
  }
  assert.equal(ch.gates.length,[6,15,20,25,30][ch.type])
  if(ch.type)sequences.forEach((a,j)=>{
    const seq=a.sort((p,q)=>p[0]-q[0]).map(pair=>pair[1])
    assert.deepEqual(seq,expect,s.model.id+' 第 '+(j+1)+' 针的带线次序')
  })
  return {title:'过圈面',count:ch.gates.length,minGap:round(.252-greatest)}
}
const ids=[...knitting.ids,...crochet.ids,...spinning.ids]
function check(id){
  const m=create(id),s=new Simulation(m)
  const profile=m.spin?spin(s):m.crochet?hook(s):knit(s)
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
module.exports={knit,spin,hook,check}
