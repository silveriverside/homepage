'use strict';
const fs=require('node:fs'),file=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(file.join(__dirname,'index.html'),'utf8');
const js=html.split('// 叶形纸开始')[1].split('// 叶形纸结束')[0];
const {abs,min,max,PI,round,rad,atan,tan,sin,cos,paper,mechanism,aligned,point,path,scaleH,locations,withOrigin,ends,levels,
       masks,profile,depth,symbols,witness,stats,candidates,criticalAngle,clamp}=Function(js+'\nreturn {abs,min,max,PI,round,rad,atan,tan,sin,cos,paper,mechanism,aligned,point,path,scaleH,locations,withOrigin,ends,levels,masks,profile,depth,symbols,witness,stats,candidates,criticalAngle,clamp}')();
const write=process.argv.includes('--write');
const row=(...cols)=>cols.map(v=>Array.isArray(v)?v.join(' '):typeof v==='number'?+v.toPrecision(12):v).join(',');
const GRID=['网格间隔(mm),未知零点,点数,组合数,全可分组数,最多不同读数,对应布点之一(mm),最多唯一可判折法,对应布点之一(mm),最优最小间距除以h'];
const WIN=['网格间隔(mm),未知零点,点数,最优位置(mm),距离除以h,临界读数误差(mm)'];
const GEO=['侧脉角(度),中线半角(度),折法数,点数,每段高度h(mm),深度差最大值(mm),投影位置最大差(mm),重复折点最大差(mm)'];
const DIST=['布点(mm),未知零点,位置误差(mm),中线半角(度),理想读数组数,零误差混淆对,第一对甲,乙,临界读数误差(mm),读数误差1mm的混淆对,可保证唯一的折法数,误差1mm的临界半角(度)'];
const AMB=['布点(mm),未知零点,位置误差(mm),甲,乙,乙相对深度平移(mm),位置(mm),甲名义深度,乙名义深度,甲可测深度,乙可测深度,共同读数,本点误差,所需最大误差'];
const SCALE=['布点(mm),甲,乙,甲读数除以h,乙读数除以h,两者比值'];
const DYN=['折法,方案,允许读数误差(mm),临界半角(度),首个失去保证的时刻τ,当时半角(度),首次平纸τ,改小步长后时刻差τ,半角差(度)'];
function save(name,table){
 const filePath=file.join(__dirname,name+'.csv'),str=table.join('\n')+'\n';
 if(write)fs.writeFileSync(filePath,str);
 else{
   const lines=fs.readFileSync(filePath,'utf8').trim().split(/\r?\n/);
   assert.equal(lines.length,table.length);
   for(let i=0;i<table.length;i++)if(table[i]!==lines[i]){
     const a=table[i].split(','),b=lines[i].split(',');
     assert.equal(a.length,b.length);
     for(let j=0;j<a.length;j++)if(a[j]!==b[j]){
       assert.ok(a[j]&&b[j]&&abs(+a[j]-Number(b[j]))<1e-8,name+' '+(i+1)+' 行 '+(j+1)+' 列不一致');
     }
   }
 }
 console.log(name,table.length-1);
}
function gridScan(grid,free,maxN){
 const table=grid.map(x=>Int16Array.from(masks,m=>round(2*depth(m,x))));
 const data=[];
 for(let n=0;n<=maxN;n++){
   let total=0,complete=0,maxClasses=0,best=[],single=0,singleAt=[],optimal=[],maxGap=-1;
   const sites=[],key=new Map();
   function check(){
     total++;
     key.clear();
     for(const m of masks){
       let z=0;
       const d=free&&sites.length?table[sites[0]][m]:0;
       // 2 倍深度是整数。同一对折法的任意相对高度分量都在 -32 与 32 之间。
       for(const i of sites)z=z*67+(table[i][m]-d)+33;
       if(n>8)z=sites.map(i=>table[i][m]-d).join('/');
       key.set(z,(key.get(z)||0)+1);
     }
     let unique=0;
     for(const v of key.values())if(v===1)unique++;
     if(unique>single||total===1){single=unique;singleAt=sites.map(i=>grid[i])}
     if(key.size>maxClasses){maxClasses=key.size;best=sites.map(i=>grid[i])}
     if(key.size===256){
       complete++;
       let gap=Infinity;
       outer:for(let a=0;a<255;a++)for(let b=a+1;b<256;b++){
         let lo=100,hi=-100;
         for(const i of sites){
           const v=table[i][a]-table[i][b];lo=min(lo,v);hi=max(hi,v);
         }
         gap=min(gap,free?(hi-lo)*.25:max(abs(hi),abs(lo))*.5);
         if(gap<maxGap)break outer;
       }
       if(gap>maxGap){maxGap=gap;optimal=[]}
       if(gap===maxGap)optimal.push(sites.map(i=>grid[i]));
     }
   }
   function next(i,r){
     if(!r){check();return}
     while(i<=grid.length-r){sites.push(i);next(++i,r-1);sites.pop()}
   }
   next(0,n);
   data.push({n,total,complete,maxClasses,best,single,singleAt,optimal,maxGap});
 }
 return data;
}
const H=scaleH(50,72),all=[];
for(const [delta,free,n]of [[10,false,4],[10,true,5],[20,false,8],[20,true,9]]){
 const grid=Array.from({length:180/delta+1},(_,i)=>i*delta);
 const scan=gridScan(grid,free,n);
 assert.ok(scan.at(-1).complete>0&&scan.slice(0,-1).every(r=>r.complete===0));
 for(const s of scan){
   GRID.push(row(delta,+free,s.n,s.total,s.complete,s.maxClasses,s.best,s.single,s.singleAt,s.maxGap<0?'':s.maxGap));
   for(const xs of s.optimal){
     const d=symbols(xs,free);
     assert.equal(d.classes,256);assert.ok(abs(d.minimum-s.maxGap*.5)<1e-12);
     WIN.push(row(delta,+free,n,xs,s.maxGap,d.minimum*H));
   }
 }
 console.log(delta,free,scan.at(-1).complete,'种完整布点');
}
const U=[0,1.25,2.4,8.789,10,20,44.5,50,64.1,74.5,90,129,130,160,170,180];
for(const a of [30,40,50,70,80]){
 const p=paper(a);
 for(const q of [0,.001,5,17,35,60,72,84]){
   const h=scaleH(a,q);
   let error=0,spread=0,seam=0;
   let observed=0;
   const first=mechanism(p,0).evaluate(q*rad,true);
   for(const m of masks){
     const val=mechanism(p,m).evaluate(q*rad,true);
     const sample=(x,band)=>aligned(point(val,x/180,0,band),val.beta);
     const z0=sample(20)[2];
     for(const x of U){
       const v=sample(x),r=aligned(point(first,x/180,0),first.beta);
       error=max(error,abs((v[2]-z0)*180-depth(m,x,h)));observed++;
       spread=max(spread,180*Math.hypot(v[0]-r[0],v[1]-r[1]));
     }
     for(let j=1;j<9;j++){
       const t=sample(j*20,j-1),s=sample(j*20,j);
       seam=max(seam,180*Math.hypot(...t.map((x,i)=>x-s[i])));
     }
   }
   GEO.push(row(a,q,256,observed,h,error,spread,seam));
   assert.ok(max(error,spread,seam)<1e-9);
 }
}
let tested=0;
const half=[30,70,110,150,180],edgeRef=[0,...locations];
const plans=[[locations,0],[withOrigin,1],[edgeRef,1],[locations,1],[ends,0],[half,1],[[50,110,170],0],[[30,70,110,170],1],[[49,92,129,172],0],[[51,55,96,117,172],1],[[40,80,120,160],0]];
for(const [xs,free]of plans)for(const rho of [0,1,2,5,9,10,12]){
 const d=symbols(xs,!!free,rho);
 let i=0,seen=Infinity;
 for(let a=0;a<255;a++)for(let b=a+1;b<256;b++){
   // 复查差区间。下方再用整数里程逐点验证每个可达区间。
   let left=-Infinity,right=Infinity;
   for(const [j,x]of xs.entries()){
     const va=2*(a*xs.length+j),vb=2*(b*xs.length+j);
     const l=d.B[va]-d.B[vb+1],u=d.B[va+1]-d.B[vb];
     left=max(left,l);right=min(right,u);
   }
   const value=H*(free?max(0,left-right)*.25:.5*max(0,left,-right));
   assert.ok(abs(value-d.scores[i]*H)<1e-10);i++;
   seen=min(seen,value);
   if((a*257+b)%191===0||a===d.pair[0]&&b===d.pair[1]){
     const w=witness(d,a,b,H),v=w.points.map(p=>p.mid);
     assert.ok(abs(w.err-value)<1e-10);
     const ok=candidates(d,H,v,value);
     assert.ok(ok.includes(a)&&ok.includes(b));
     if(value>1e-6){
       const fewer=candidates(d,H,v,value-1e-6);
       assert.ok(!fewer.includes(a)||!fewer.includes(b));
     }
   }
   tested++;
 }
 for(const m of masks)for(let j=0;j<xs.length;j++){
   const x=xs[j],i=2*(m*xs.length+j);
   let l=Infinity,r=-Infinity;
   for(let y=max(0,x-rho);y<=min(180,x+rho);y++){
     const z=depth(m,y);l=min(l,z);r=max(r,z);
   }
   assert.equal(d.B[i],l);assert.equal(d.B[i+1],r);
 }
 assert.ok(abs(seen-d.minimum*H)<1e-10);
 if(xs===locations&&!free||xs===withOrigin){
   const goal=H*((free?.25:.5)-rho/20);
   assert.ok(abs(max(0,goal)-seen)<1e-10);
 }
 if(xs===edgeRef)assert.ok(abs(max(0,H*(.25-3*rho/80))-seen)<1e-10);
 const witness0=witness(d,...d.pair,H);
 for(const c of witness0.points)AMB.push(row(xs,free,rho,...d.pair,witness0.bump,c.x,c.A,c.B,c.va,c.vb,c.mid,c.e,witness0.err));
 for(const q of [0,5,10,15,30,45,60,72]){
   const h=scaleH(50,q),v=stats(d,h,1);
   const limit=criticalAngle(50,1,d.minimum);
   assert.equal(v.pairs===0,limit!==null&&q>limit);
   DIST.push(row(xs,free,rho,q,v.classes,stats(d,h,0).pairs,...d.pair,v.minimum,v.pairs,v.unique,limit??''));
 }
}
console.log(tested,'对区间比较已通过');
for(const xs of [locations,[49,90,130,170]]){
 for(let m=0;m<255;m++)for(let n=m+1;n<256;n++){
   const p=xs.map(x=>depth(m,x)),q=xs.map(x=>depth(n,x));
   const ratio=p[0]/q[0];
   if(ratio>0&&q.every((v,i)=>abs(p[i]-ratio*v)<1e-9))SCALE.push(row(xs,m,n,p,q,ratio));
 }
}
const p=paper(50);
for(const m of masks){
 const mech=mechanism(p,m),s=path(mech,.002,3.6),t=path(mech,.001,3.6);
 for(const [name,f]of [['四点已知',.5],['五点未知',.25]]){
   const k=criticalAngle(50,1,f);
   function locate(s){
     assert.ok(isFinite(s.flat));
     let a=0,b=s.flat;
     for(let i=0;i<42;i++){
       const u=(a+b)/2;
       if(s.at(u).q/rad>k)a=u;
       else b=u;
     }
     return .5*(a+b);
   }
   const time=locate(s),fine=locate(t);
   const q=t.at(fine).q/rad;
   assert.ok(abs(q-k)<1e-7&&fine<t.flat);
   DYN.push(row(m,name,1,k,fine,q,t.flat,time-fine,q-k));
 }
}
for(const [name,lines]of Object.entries({'网格穷举':GRID,'全可分布点':WIN,'三维复查':GEO,'位置与读数误差':DIST,'共同读数':AMB,'尺度反例':SCALE,'展开时刻':DYN}))save(name,lines);
// 附加检查，直接从段方向的八位字生成以 h/2 为单位的整数读数。
function mixExact(){
 const v=[];
 for(let k=0;k<256;k++){
   let s=0,bits=0;
   for(let j=0;j<4;j++){
     const l=k>>(2*j)&1,r=k>>(2*j+1)&1;
     (v[k]??=[]).push(s+4*l+2*r-3);
     s+=4*(l+r-1);
   }
 }
 const id=k=>k^(k<<1&255);
 const codes=new Map(v.map((d,k)=>[d.join(),id(k)]));
 const triples=[],freq=new Uint16Array(256);
 for(let i=0;i<255;i++)for(let j=i+1;j<256;j++){
   const key=v[i].map((n,r)=>(n+v[j][r])/2).join();
   if(codes.has(key)){
     const a=id(i),b=id(j),c=codes.get(key);
     triples.push([Math.min(a,b),Math.max(a,b),c]);
     freq[c]++;
   }
 }
 return {triples:triples.sort((p,q)=>p[0]-q[0]||p[1]-q[1]),freq};
}
const {triples,freq}=mixExact(),means=['甲,乙,与均值一致的编号,四点均值除以h'];
const single=masks.map(m=>locations.map(x=>depth(m,x)));
const route=new Map(single.map((ys,m)=>[ys.join(),m]));
let hit=0;
for(let i=0;i<255;i++)for(let j=i+1;j<256;j++){
 const v=single[i].map((y,k)=>.5*(y+single[j][k]));
 const m=route.get(v.join());
 if(m===undefined)continue;
 assert.deepEqual(triples[hit++],[i,j,m]);
 means.push(row(i,j,m,v));
}
assert.equal(hit,triples.length);
console.log('相同均值的不同折法对',hit,'各对中作为第三种的编号共',freq.filter(x=>x>0).length,'种');
save('平均值反例',means);
