'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {min,max,abs,round,floor,ceil}=Math;
const {frames,decode,applyRef,fit,rotate,rms,steps,spans,ranges,threshold,valid,windows,intervals,count1,support,mergeBits,sameBits,classify,optimistic,infer,standardPlan,planKey,experiments,sumBy,binaryStudy,study,pooled,reason,patterns,combinedPatterns,queries,certify,parts,certSearch}=require('./phase.js');
const write=process.argv.includes('--write');
const row=(...v)=>v.map(x=>x==null?'':typeof x==='number'?+x.toPrecision(13):x).join(',');
const ns=x=>x==null||x<0?'':x/10;
function store(name,table){
 const file=path.join(__dirname,name+'.csv');
 if(process.argv.includes('--write'))fs.writeFileSync(file,table.join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').replaceAll('\r','').trim().split('\n');
  assert.equal(old.length,table.length);
  for(let i=0;i<old.length;i++){
    if(old[i]===table[i])continue;
    const a=old[i].split(','),b=table[i].split(',');
    assert.equal(a.length,b.length);
    for(let j=0;j<a.length;j++)if(a[j]!==b[j])assert.ok(a[j]&&b[j]&&abs(+a[j]-b[j])<1e-10,name+' 第'+(i+1)+'行 第'+(j+1)+'列');
  }
 }
 console.log(name,table.length-1);
}

const mainFile=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const content=JSON.parse(mainFile.split('const readings=')[1].split(';')[0]);
const {tracks,refs}=frames(content);applyRef(tracks,refs[0]);
const title='时段,观察量,上限nm,跨度ns,间隔ns,记录';
const total=[title+',稀疏通过窗,补看遗漏窗,密集通过窗,密集段,稀疏段,对应关系,全相位段,过半相位段,过半段内密集窗,连接多段,无一对应,稀疏边界,密集边界,仅时间足够重叠,向左多伸,向右多伸,两侧都多伸,左多伸总格数,右多伸总格数,首点偏差和格,末点偏差和格,窗口数下界,窗口数上界,单独可行,段数下界,段数上界,不同密集起点串数,必查通过点,再查越界点,再查不限,最少总数,残余歧义起点'];
const A=[title+',密集段号,起始ns,结束ns,有效起点数,相位数,伸向左的相位数,伸向右的相位数,左端不明,右端不明'];
const B=[title+',稀疏段号,相位ns,起始ns,结束ns,原窗数,遗漏数,对应密集段数,仅时间足够重叠的段数,左端不明,右端不明'];
const C=[title+',密集段号,稀疏段号,相位ns,共享首起点ns,共享末起点ns,共享窗数,首点偏差ns,末点偏差ns,左额外步数,右额外步数'];
const D=[title+',密集段号,稀疏段号,相位ns,错开后首起点ns,错开后末起点ns'];
const E=['记录,起点ns,原密集窗,强制通过,单独可行,至多窗清单,最少段清单,至多段清单,同样总数另一例'];
const P=['密集窗数,密集段数,不同分布数,不同于存档的记录数,起点变动数'];
const cert=[title+',再查时刻ns,实际通过,必查,校验失败的起点ns'];
const sets=[title+',首候选ns,末候选ns,候选数,可查询点数,只增越界点,初始下界,最少查询点,搜索节点,采用时刻ns'];
let primary,contrasts=0,totals={raw:0,n:0,b:0,d:0,u:0,v:0,c:0},examples=0;
let positive=0,old=0,cheap=0,best=0;
const to=t=>+(t/10).toFixed(1);
for(let p of experiments()){
   const pack=tracks.map(t=>study(t,p)),st=pooled(pack),kn=planKey(p);
   const main=kn===planKey(standardPlan);
   const base=[p.period,p.key,pack[0].u,ns(p.span),ns(p.step)];
   const perRecord=[],detailed=p.period===0&&p.span===10&&p.step===5&&p.key==='r';
   if(main)primary=pack;
   for(let [k,q] of pack.entries()){
     const {lo,hi,h,L,G,B:b,dense,sparse,links,st,loose,bits,F}=q,head=[...base,k+1],t=v=>to(v+lo);
     const size=patterns(b),cost=certSearch(q,true),out=[size,cost.necessary.length,cost.simple.length,cost.kept.length,cost.extra.length,cost.rows.length];
     perRecord.push(out);
     total.push(row(...head,...Object.values(st),...out));
     totals.raw+=F.length;
     for(let key of ['n','b','d','u','v','c'])totals[key]+=st[key];
     if(detailed){
       for(let r of dense)A.push(row(...head,r.id+1,t(r.a),t(r.z),r.n,r.edges.length,r.edges.filter(e=>e.prev>0).length,r.edges.filter(e=>e.post>0).length,+r.left,+r.right));
       for(let r of sparse)B.push(row(...head,r.id+1,ns(r.phase),t(r.a),t(r.z),r.n,r.miss,r.edges.length,r.other.length,+r.left,+r.right));
       for(let r of links)C.push(row(...head,r.i+1,r.t+1,ns(r.phase),t(r.j),t(r.k),r.count,to(r.begin),to(r.finish),r.prev/h,r.post/h));
       for(let r of loose)D.push(row(...head,r.i+1,r.t+1,ns(sparse[r.t].phase),t(r.start),t(r.end)));
     }
     for(let j of cost.extra){
        const {must,may}=certify(F,L,h,cost.extra.filter(u=>u!==j).map(u=>[u,bits[u]]));
        const i=must.findIndex((v,r)=>v!==may[r]);
        assert.ok(i>=0);
        cert.push(row(...head,t(j),bits[j],+cost.necessary.includes(j),t(i)));
     }
     for(let g of cost.cert)sets.push(row(...head,t(g.a),t(g.z),g.need,g.universe,g.initial,g.lower,g.result,g.nodes,g.best.map(t).join(' / ')));
     if(cost.simple.length>cost.kept.length)cheap++;
   }
   const acc=perRecord[0].map((_,i)=>i?sumBy(perRecord,t=>t[i]):perRecord.reduce((a,q)=>a*q[0],1n));
   total.push(row(...base,0,...Object.values(st),...acc));
   contrasts+=+(st.wmax!==st.wmin);
   positive+=+(st.one>st.wmax);old+=+(acc[2]>acc[3]);best+=acc[4];
   if(main)console.log('主比较',st,acc);
}
const group=primary,chart=combinedPatterns(group);
const seen=new Set();let actual=0;let farExample,bad=0;
for(let {w,d,count} of chart.rows){
 const size=Number(count);
 const ids=size<250?Array.from({length:size},(_,x)=>x):[0,1,2,9,Math.floor(size/2),size-2,size-1];
 for(let rank of ids){
   const sol=chart.example(w,d,rank);
   let k=0,delta=0,y=0,a=0,z='';
   for(let q of group){
     let v=sol[k++],m=windows(v,10,1);
     if(!sameBits(windows(v,10,5),q.F))throw Error('F');
     y+=count1(m);a+=intervals(m,1).length;
     for(let t=0;t<q.G.length;t++)if(q.B.must[t]!==q.B.may[t]){z+=m[t];delta+=+(q.G[t]!==m[t])}
   }
   if(y!==w||a!==d||seen.has(z))throw Error('D');
   seen.add(z);
   if(!delta)actual=rank+1;
   if(w===3995&&d===20&&delta>bad){bad=delta;farExample=rank+1}
 }
}
assert.equal(actual,40);assert.equal(bad,16);console.log({actual,farExample,bad,s:seen.size});
for(let {w,d,count}of chart.rows){
   const examples0=chart.example(w,d);let changed=0,flips=0;
   for(let [k,q] of primary.entries()){
      const K=windows(examples0[k],q.L,1);
      const m=count1(K.map((v,i)=>v^q.G[i]));changed+=+(m>0);flips+=m;
      if(w===3995&&d===20){
         let models=q.B.examples.slice(1).map(z=>windows(z,q.L,1));
         for(let i=0;i<q.F.length;i++)if(q.B.must[i]!==q.B.may[i])E.push(row(k+1,ns(i),q.G[i],q.B.must[i],q.B.may[i],...models.map(c=>c[i]),K[i]));
      }
   }
   P.push(row(w,d,count,changed,flips));examples++;
}
assert.equal(chart.lookup(3995,20).count,109n);assert.equal(chart.count,48922361856n);
assert.deepEqual([totals.raw,totals.n,totals.v],[3185920,1669401,15171]);
console.log({totals,contrasts,positive,old,cheap,best,examples});
for(let [name,t]of [['相位汇总',total],['密集段的去向',A],['稀疏段的来源',B],['共享起点',C],['只在时间上相交',D],['可变起点',E],['段数和窗数',P],['最少再看',cert],['查询下界',sets]])store(name,t);
