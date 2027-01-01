'use strict';
// 输入短串逐个分桶，原来有多少位就保留多少位。不给直接求解器 S 或分组信息。
const {mapWindows,solver,itinerary,traceCheck,expect,pop,fixedSearch}=require('./search.js');
const hist=[],engine=solver();
function queryCost(bucket,n){
 const memo=new Map();
 function cost(rows,Q=0,R=0){
    if(rows.every(u=>u.y===rows[0].y))return 0;
    const key=Q*2**n+R;
    if(memo.has(key))return memo.get(key);
    let best=n;
    for(let i=0;i<n;i++){
       const b=1<<i;
       if(Q&b)continue;
       const yes=[],no=[];
       for(const a of rows)(a.x&b?yes:no).push(a);
       if(!yes.length||!no.length)continue;
       const l=cost(yes,Q|b,R|b);
       if(l+1>=best)continue;
       best=Math.min(best,1+Math.max(l,cost(no,Q|b,R)));
    }
    memo.set(key,best);
    return best
 }
 return cost(bucket)
}
function bruteList(rows,queries){
 for(const q of queries){
    const seen=new Map();let ok=true;
    for(const {x,y}of rows){
       const key=q&x;
       if(seen.has(key)&&seen.get(key)!==y){ok=false;break}
       seen.set(key,y)
    }
    if(ok)return pop(BigInt(q))
 }
 throw Error('没有可用清单')
}
for(let n=2;n<=14;n++){
 const sizes=Array.from({length:1<<n},(_,x)=>pop(BigInt(x)));
 const queries=sizes.map((_,i)=>i).sort((a,b)=>sizes[a]-sizes[b]||a-b);
 let total=0,sets=0,active=0,special=0;
 for(let L=1;L<n;L++)for(let h=1;h<=L;h++)if(!(L%h)){
    const group=new Map(),limit=(1<<(n-L))-1;
    for(let x=0;x<1<<n;x++){
       let f=limit,y=limit;
       for(let i=0;i<=L;i++){y&=x>>i;if(!(i%h))f&=x>>i}
       if(!group.has(f))group.set(f,[]);
       group.get(f).push({x,y});
       total++
    }
    for(const [f,rows]of group){
       const F=Uint8Array.from({length:n-L},(_,i)=>f>>i&1);
       const model=mapWindows([F],{span:L,step:h}),plan=itinerary(model,engine);
       expect(bruteList(rows,queries)===model.fixed,'清单 '+[n,L,h,f]);
       expect(queryCost(rows,n)===plan.depth,'树深 '+[n,L,h,f]);
       ++sets;if(!plan.depth)continue;
       ++active;
       const promises=new Map();
       for(const {x,y}of rows){
          const path=plan.walk(q=>x>>q.time&1);
          const [read]=traceCheck(model,path);
          expect(read.every((v,i)=>v===(y>>i&1)),'还原失败');
          const key=sizes[y]+'.'+sizes[y&~(y<<1)];
          if(!promises.has(key))promises.set(key,[]);
          promises.get(key).push({x,y})
       }
       for(const p of promises.values()){
          const G=[...new Set(p.map(a=>a.y))];
          if(G.length<2)continue;
          const R=G.map(y=>model.groups.map(g=>g.goals.reduce((s,t,i)=>s|((y>>t.start&1)<<i),0)));
          const z=fixedSearch(model.groups,R);
          expect(z.cost===bruteList(p,queries),'给定总数清单 '+[n,L,h,f]);++special
       }
    }
 }
 hist.push({长度:n,条件串:total,不同稀疏记录:sets,存在歧义:active,指定两数仍有歧义:special})
}
console.table(hist);
console.log(Object.keys(hist[0]).slice(1).map(k=>hist.reduce((s,a)=>s+a[k],0)));
