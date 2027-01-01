'use strict';
const fs=require('node:fs'),path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const readings=JSON.parse(html.split('const readings=')[1].split(';')[0]);
const {frames,applyRef,tally,extremes,fit,rms,dist,rotate,matrix,center,enter}=Function(html.split('// 几何核对开始')[1].split('// 几何核对结束')[0]+';return {frames,applyRef,tally,extremes,fit,rms,dist,rotate,matrix,center,enter}')();
const {refs,tracks}=frames(readings);
applyRef(tracks,refs[0]);

const assert=require('node:assert/strict');
const {abs,min,max,sqrt}=Math;
const head=['轨迹','帧号从零计','时间(ns)','端距(nm)','回转半径(nm)','对晶体十点RMSD(nm)','对核磁最小RMSD(nm)','对核磁最大RMSD(nm)','二十份参照中不超0.15的份数'];
const line=(...a)=>a.map(i=>typeof i==='number'?+i.toPrecision(12):i).join(',');
const framesCSV=[head.join(',')];
const domains=['轨迹,参照,d门槛(nm),r门槛(nm),连续点数,A且B,仅A,仅B,两者皆否,A且r大于0.25,首段A起点(ns),首段B起点(ns),起点差B减A(ns),在A中B占比,在B中A占比'];
const events=['轨迹,参照,事件,首帧,末帧,起始(ns),终止(ns),点数,首末之差(ns)'];
const pairs=['轨迹,参照,附加回转半径限制,候选对数,帧1,帧2,t1(ns),t2(ns),d1,d2,g1,g2,r1,r2,端距差,半径差,整体偏差之差'];
const margins=['轨迹,端距距门槛不超过最坏舍入界,偏差距门槛不超过最坏舍入界,必满足A且必超过0.25,最坏舍入下必见的连续A(ns),最坏舍入下必见的连续B(ns),可能最早A(ns),可能最早B(ns)'];
const audit=['轨迹,相邻Cα最小间距(nm),相邻Cα最大间距(nm),旋转后内距最大变化(nm),刚体对照差(nm),镜像对照差(nm),最优旋转均方根驻点误差'];
let maxRotation=0;
for(const [k,t] of tracks.entries()){
   let shortest=100,longest=0,err=0,rot=0,mirror=Infinity,grad=0;
   for(const f of t){
     let u=[0,0,0];
     for(let j=0;j<10;j++){
       if(j<9){const d=dist(f.p,j,j+1);shortest=min(shortest,d);longest=max(longest,d)}
       for(let i=j+1;i<10;i++)err=max(err,abs(dist(f.p,j,i)-dist(f.x,j,i)));
       for(let i=0;i<3;i++){
         const a=j*3+(i+1)%3,b=j*3+(i+2)%3;
         u[i]+=f.x[a]*refs[0][b]-f.x[b]*refs[0][a];
       }
     }
     grad=max(grad,Math.hypot(...u));
     const v=rotate(f.p,matrix([.5,-.5,.5,.5]));
     for(let j=0;j<v.length;j++)v[j]+=[2,-8,11][j%3];
     rot=max(rot,fit(center(v),f.p).r);
     mirror=min(mirror,fit(f.p.map((x,j)=>j%3===1?-x:x),f.p).r);
     const many=refs.slice(1).map(y=>fit(f.p,y).r);
     framesCSV.push(line(k+1,f.i,f.t,f.d,f.g,f.r,min(...many),max(...many),many.filter(x=>x<=.15+1e-12).length));
   }
   assert.ok(shortest>.25&&longest<.50&&err<2e-12&&rot<1e-12&&grad<1e-11&&mirror>1e-5);
   audit.push(line(k+1,shortest,longest,err,rot,mirror,grad));
   maxRotation=max(err,maxRotation);
   const ed=sqrt(3)*.001,er=sqrt(3)*.00055;
   const sample=(key,limit)=>{const h=enter(t,key,limit);return h<0?'':h/5};
   margins.push(line(k+1,t.filter(f=>abs(f.d-.8)<=ed).length,t.filter(f=>abs(f.r-.15)<=er).length,t.filter(f=>f.d+ed<=.8&&f.r-er>.25).length,
     sample('d',.8-ed),sample('r',.15-er),sample('d',.8+ed),sample('r',.15+er)));
}
function eventList(path,id,k,tag,key,bound){
 let left=-1;
 for(let j=0;j<=path.length;j++){
   const inside=j<path.length&&path[j][key]<=bound+1e-12;
   if(inside&&left<0)left=j;
   if(!inside&&left>=0){
     events.push(line(k+1,id,tag,left,j-1,left/5,(j-1)/5,j-left,(j-1-left)/5));
     left=-1;
   }
 }
}
for(const [j,ref] of refs.entries()){
   applyRef(tracks,ref);
   const id=j===0?'5AWL':'2RVD-'+String(j).padStart(2,'0');
   let hit=0,over=0,gaps=0,bseen=0;
   for(const [k,t] of tracks.entries()){
     const E=extremes(t),q=tally(t);
     hit+=q.far>0;over+=(E.both?.dr||0)>=.15;gaps+=q.lag!=null&&q.lag>5;bseen+=q.b>=0;
     eventList(t,id,k,'端距','d',.8);
     eventList(t,id,k,'十点偏差','r',.15);
     for(const flag of [false,true]){
       const p=flag?E.both:E.end;
       if(!p){pairs.push(line(k+1,id,+flag,0,...Array(13).fill('')));continue}
       const a=t[p.i],b=t[p.j];
       pairs.push(line(k+1,id,+flag,flag?E.bc:E.ec,p.i,p.j,a.t,b.t,a.d,b.d,a.g,b.g,a.r,b.r,abs(a.d-b.d),abs(a.g-b.g),p.dr));
     }
     for(const D of [.6,.8,1])for(const R of [.1,.15,.2])for(const n of [1,6,26]){
       const s=tally(t,D,R,n);
       domains.push(line(k+1,id,D,R,n,s.AB,s.A-s.AB,s.B-s.AB,t.length-s.A-s.B+s.AB,s.far,
         s.a<0?'':s.a/5,s.b<0?'':s.b/5,s.lag??'',s.A?s.AB/s.A:'',s.B?s.AB/s.B:''));
     }
   }
   console.log(id,'两端近而整体远',hit,'对照差至少0.15',over,'两次进入差大于5',gaps,'连续B',bseen);
}
for(const [name,rows] of Object.entries({'逐帧几何':framesCSV,'参照与门槛':domains,'连续区间':events,'相近帧对':pairs,'坐标舍入':margins,'旋转复核':audit})){
  const filename=path.join(__dirname,name+'.csv');
  const out=rows.join('\n')+'\n';
  if(process.argv.includes('--write'))fs.writeFileSync(filename,out);
  else {
    const expected=fs.readFileSync(filename,'utf8').trim().split(/\r?\n/);
    assert.equal(rows.length,expected.length);
    for(const [i,line] of rows.entries()){
       if(expected[i]===line)continue;
       const left=expected[i].split(','),right=line.split(',');
       assert.equal(left.length,right.length);
       for(let j=0;j<left.length;j++){
          if(left[j]!==right[j])assert.ok(left[j]!==''&&right[j]!==''&&abs(Number(left[j])-Number(right[j]))<1e-9,name+' '+i+' '+j);
       }
    }
  }
  console.log(name,rows.length-1);
}
console.log('旋转前后距离最大变化',maxRotation);
