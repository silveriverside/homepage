const NextFrame=(()=>{
'use strict';
const {sin,cos,atan2,hypot,sqrt,abs,min,max,PI}=Math;
const lim=(x,a,b)=>min(b,max(a,x));
const dist=(p,i,j)=>hypot(p[3*i]-p[3*j],p[3*i+1]-p[3*j+1],p[3*i+2]-p[3*j+2]);
function center(p,k=1){
 const q=new Float64Array(30);
 for(let d=0;d<3;d++){
   let a=0;
   for(let j=d;j<30;j+=3)a+=p[j];
   for(let j=d;j<30;j+=3)q[j]=(p[j]-.1*a)*k;
 }
 return q;
}
// 九对相邻点，每对四字节。低三十位为三个偏移量，高两位合存该帧的跨盒修正号。
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
function decode(data,line){
 const u=new DataView(bytes(line).buffer),codes=bytes(data.codes),v=data.vectors;
 if(u.byteLength!==10001*36||codes.length%9)throw Error('轨迹长度异常');
 const raw=new Int16Array(27),shift=new Float64Array(30);
 return i=>{
    let group=0;
    for(let k=0;k<9;k++)group|=(u.getUint32(36*i+4*k,true)>>>30)<<(2*k);
    if(group*9>=codes.length)throw Error('修正号超出范围');
    for(let k=0;k<9;k++){
       const value=u.getUint32(36*i+4*k,true),z=v[codes[9*group+k]];
       for(let d=0;d<3;d++){
          const j=3*k+d,m=((value>>>(10*d))&1023)-512;
          shift[j+3]=z[d];
          raw[j]=(k?raw[j-3]:0)+m+Math.round(1000*(z[d]-shift[j]));
       }
    }
    return {raw,shift,group};
 };
}
function frames(data){
 const refs=data.ref.map(p=>center(p,.0001));
 const tracks=data.paths.map((line,k)=>{
   const read=decode(data,line),a=new Int16Array(30);
   return Array.from({length:10001},(_,i)=>{
     const {raw,shift,group}=read(i);
     a.set(raw,3);
     let p=center(a,.001);
     if(group)p=center(p.map((v,j)=>v-shift[j]));
     let g=0;
     for(const v of p)g+=v*v;
     return {k,i,t:i/10,p,d:dist(p,0,9),g:sqrt(.1*g)};
   });
 });
 return {refs,tracks};
}
// 求 4×4 实对称矩阵的最大特征向量。单位四元数只允许正旋转。
function eig4(B){
 const V=new Float64Array(16);
 V[0]=V[5]=V[10]=V[15]=1;
 for(let it=0;it<16;it++){
   let off=0;
   for(let i=0;i<3;i++)for(let j=i+1;j<4;j++){
     const h=4*i+j,p=i*5,r=j*5,b=B[h];
     off=max(off,abs(b));
     if(abs(b)<1e-15)continue;
     let t=.5*atan2(2*b,B[p]-B[r]);
     if(t>PI/4)t-=PI/2;
     if(t< -PI/4)t+=PI/2;
     const c=cos(t),s=sin(t);
     const a=B[p],d=B[r];
     B[p]=a*c*c+d*s*s+2*s*c*b;
     B[r]=a*s*s+d*c*c-2*s*c*b;
     B[h]=B[4*j+i]=0;
     for(let m=0;m<4;m++){
       const l=4*m+i,u=4*m+j;
       if(m!==i&&m!==j){
         const x=B[l],y=B[u];
         B[l]=B[4*i+m]=c*x+s*y;B[u]=B[4*j+m]=c*y-s*x;
       }
       const x=V[l],y=V[u];V[l]=c*x+s*y;V[u]=c*y-s*x;
     }
   }
   if(off<2e-14)break;
 }
 let k=0;
 for(let i=1;i<4;i++)if(B[5*i]>B[5*k])k=i;
 return [V[k],V[4+k],V[8+k],V[12+k]];
}
function matrix(q){
 const [w,x,y,z]=q;
 return [1-2*(y*y+z*z),2*(x*y-w*z),2*(x*z+w*y),
         2*(x*y+w*z),1-2*(x*x+z*z),2*(y*z-w*x),
         2*(x*z-w*y),2*(y*z+w*x),1-2*(x*x+y*y)];
}
function rotate(p,R){
 const v=new Float64Array(30);
 for(let i=0;i<30;i+=3){
   const x=p[i],y=p[i+1],z=p[i+2];
   for(let d=0;d<3;d++)v[i+d]=x*R[3*d]+y*R[3*d+1]+z*R[3*d+2];
 }
 return v;
}
function rms(x,y){
 let s=0;
 for(let j=0;j<30;j++)s+=(x[j]-y[j])**2;
 return sqrt(s/10);
}
function fit(p,q){
 const H=new Float64Array(9);
 for(let k=0;k<30;k+=3)for(let j=0;j<3;j++)for(let i=0;i<3;i++)H[3*j+i]+=p[k+j]*q[k+i];
 const [a,b,c,d,e,f,g,h,i]=H;
 const R=matrix(eig4([a+e+i,f-h,g-c,b-d, f-h,a-e-i,b+d,c+g, g-c,b+d,e-a-i,f+h, b-d,c+g,f+h,i-a-e]));
 const x=rotate(p,R);
 return {x,r:rms(x,q),R};
}
function applyRef(tracks,ref){
 for(const path of tracks)for(const frame of path){
   const q=fit(frame.p,ref);frame.r=q.r;
 }
}

// 采样只看存档帧。第一个时间区间含 300 ns，第二个区间从第 3001 帧起。
const spans=[10,50],steps=[1,2,5,10],ranges=[[0,3000],[3001,10000],[0,10000]],threshold=(key,eps)=>((key==='r'?150:800)+eps)/1000;
const valid=(v,u)=>v<=u+1e-12;
// 输入和输出均为一维阈值轨迹。x[j] 是存档点是否在范围内。
// 计算索引从所选时间段的第一帧起算。相位显示改回每条记录的绝对起点。
const {round,ceil,floor}=Math;
function expect(x,why){if(!x)throw Error(why)}
function windows(bits,L,h){
 const n=bits.length-L,F=new Uint8Array(n);
 for(let r=0;r<h;r++){
   // 只扫描本相位内的点。自最近一个越界点后第一次攒够一窗时即通过。
   let d=-1;
   for(let i=r;i<bits.length;i+=h){
      d=bits[i]?d+1:-1;
      if(d>=L/h)F[i-L]=1;
   }
 }
 return F;
}
function intervals(bits,h=1){
 const A=[];
 for(let r=0;r<h;r++){
   for(let i=r;i<bits.length;){
      if(!bits[i]){i+=h;continue}
      let a=i;
      while(bits[i])i+=h;
      A.push([a,i-h])
   }
 }
 return A.sort((u,v)=>u[0]-v[0]);
}
function count1(a){
 let d=0;for(let i=0;i<a.length;i++)d+=a[i];return d;
}
function support(F,L,h){
 const S=new Uint8Array(F.length+L);
 for(let i=0;i<F.length;i++)if(F[i])for(let j=i;j<=i+L;j+=h)S[j]=1;
 return S;
}
function mergeBits(a,b){
 expect(a.length===b.length,'长度不符');
 return a.map((v,i)=>v|b[i]);
}
function sameBits(a,b){
 if(a.length!==b.length)return false;
 for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false;
 return true;
}

// 把两种采样方式得到的段按共享起点关联。全程使用同一条记录和绝对相位。
const standardPlan={period:0,key:'r',eps:0,span:10,step:5};
const planKey=s=>[s.period,s.key,s.eps,s.span,s.step].join('/');
function* experiments(){
 for(const period of [0,1,2])for(const [key,eps] of [['r',-5],['r',0],['r',5],['d',0]])for(const span of spans)for(const step of steps)yield {period,key,eps,span,step}
}

function lineValues(track,s){
 const [lo,hi]=ranges[s.period],u=threshold(s.key,s.eps);
 return Uint8Array.from({length:hi-lo+1},(_,j)=>+valid(track[j+lo][s.key],u))
}
function archive(tracks,s=standardPlan){
 return tracks.map(track=>{
   const bits=lineValues(track,s),F=windows(bits,s.span,s.step),G=windows(bits,s.span,1);
   return {bits,F,G}
 })
}

// 在已有窗口 F 上作推理。以下入口不接收实际逐帧记录。
function necessary(F,L,h){
 expect(L>0&&h>0&&L%h===0,'间距必须整除跨度');
 const S=support(F,L,h),res=[],forced=windows(S,L,1),may=F.slice();
 // 失败窗只保留尚未受强制的条件 U。整段包含 U 时，该密集窗不可能通过。
 for(let i=0;i<F.length;i++)if(!F[i]){
    const a=[];for(let t=i;t<=i+L;t+=h)if(!S[t])a.push(t);
    expect(a.length>0,'互相矛盾的稀疏记录');
    res.push(a);
    for(let t=max(0,a.at(-1)-L);t<=min(a[0],F.length-1);t++)may[t]=0
 }
 const goals=[],live=new Set();
 for(let i=0;i<may.length;i++)if(may[i]&&!forced[i]){
    const need=[];
    for(let t=i;t<=i+L;t++)if(!S[t]){need.push(t);live.add(t)}
    goals.push({start:i,need})
 }
 const bad=res.filter(a=>a.every(t=>live.has(t)));
 const V=Array.from(live).sort((a,b)=>a-b);
 return {F,L,h,S,res,forced,may,goals,bad,V}
}
function clusters(terms,bad){
 const G=new Map();
 function root(x){
   if(!G.has(x))G.set(x,x);
   let p=G.get(x);
   if(x===p)return x;
   const r=root(p);G.set(x,r);return r
 }
 const items=terms.map(q=>q.need).concat(bad);
 for(let s of items)for(let v of s){
    const a=root(v),b=root(s[0]);
    if(a!==b)G.set(max(a,b),min(a,b));
 }
 const map=new Map();
 for(let x of G.keys()){
   const k=root(x);
   if(!map.has(k))map.set(k,{V:[],goals:[],bad:[]});
   map.get(k).V.push(x)
 }
 for(let q of terms)map.get(root(q.need[0])).goals.push(q);
 for(let s of bad)map.get(root(s[0])).bad.push(s);
 return Array.from(map.values(),a=>({...a,V:a.V.sort((x,y)=>x-y)})).sort((a,b)=>a.V[0]-b.V[0])
}
function obtain(F,L,h){
 const N=necessary(F,L,h);
 return {...N,groups:clusters(N.goals,N.bad)}
}

const union=a=>a.reduce((v,u)=>v|u,0n),subset=(u,v)=>(u&v)===u;
function pop(u){
 let n=0;
 for(;u;u&=u-1n)n++;
 return n
}
const first=u=>u?u.toString(2).length-1:-1;
function asGame(g){
 const positions=new Map(g.V.map((t,j)=>[t,1n<<BigInt(j)]));
 const to=a=>union(a.map(x=>positions.get(x)));
 const terms=g.goals.map(q=>to(q.need)),bad=g.bad.map(to);
 return {terms,ban:bad,start:reduce(terms,bad)}
}
function reduce(terms,bad){
 const T=[...new Set(terms.filter(t=>t&&!bad.some(z=>subset(z,t))))];
 const V=union(T),U=bad.filter(b=>subset(b,V));
 const n=pop(V);
 let lower=n;
 if(U.length){
    // 两个不同的最大项都能单独实现。在第一次询问两者的差别之前，
    // 回答公共位全为 1；该步回 0，较长的另一个仍要查完。
    const w=T.map(pop),k=max(...w);
    lower=k+Number(w.filter(t=>t===k).length>1);
    for(let i=0;i<T.length;i++)for(let j=0;j<i;j++){
       const m=T[i]|T[j],size=pop(m);
       if(size>lower&&!U.some(u=>subset(u,m)))lower=size
    }
 }
 return {T,U,V,n,lower,key:T.join('.')+'/'+U.join('.')}
}
function reply(s,q,v){
 const after=a=>v?a.map(t=>t&~q):a.filter(t=>!(q&t));
 return reduce(after(s.T),after(s.U))
}
function solver(){
 const memo=new Map();
 function bounded(s,depth){
    if(depth<s.lower)return false;
    if(depth>=s.n)return true;
    const old=memo.get(s.key);
    if(old){
       if(depth>=old.yes)return true;
       if(depth<=old.no)return false
    }
    const next=choose(s,depth,true);
    const best=old||{yes:s.n,no:s.lower-1};
    if(next)best.yes=depth;else best.no=depth;
    memo.set(s.key,best);return !!next
 }
 function choose(s,depth,fast=false){
    if(!s.V)return 0n;
    const shared=fast?s.T.reduce((c,t)=>c&t):0n;
    // 公共位优先只影响试探顺序。选真实问题时从最早一位重新搜索。
    for(let a of [shared,s.V&~shared])for(let bits=a;bits;bits&=bits-1n){
       const q=bits&-bits;
       if(bounded(reply(s,q,0),depth-1)&&bounded(reply(s,q,1),depth-1))return q
    }
    return 0n
 }
 function cost(s){
    let d=s.lower;
    while(!bounded(s,d))d++;
    return d
 }
 function ask(s){
    if(!s.V)return null;
    const d=cost(s),q=choose(s,d);expect(q,'缺少最优问题');
    const left=reply(s,q,0),right=reply(s,q,1);
    return {d,q,i:first(q),left,right}
 }
 return {ask,cost,bounded,memo}
}

function mapWindows(Fs,s=standardPlan){
 const lines=Fs.map(F=>obtain(F,s.span,s.step));
 const groups=lines.flatMap(({groups},line)=>groups.map(g=>({...g,line,...asGame(g)})));
 const fixed=groups.reduce((n,g)=>n+g.V.length,0);
 const variable=groups.reduce((n,g)=>n+g.goals.length,0);
 return {lines,groups,fixed,variable}
}
function itinerary(model,engine=solver()){
 const by=model.groups.map(g=>engine.cost(g.start));
 const depth=by.reduce((x,y)=>x+y,0);
 // 各组独立，跨组排序时只比较该状态的最早最优问题。
 function walk(oracle){
    const state=model.groups.map(g=>g.start),answers=[];
    const pending=state.map((s,j)=>step(s,j));
    function step(s,j){
       const t=engine.ask(s);if(!t)return null;
       const g=model.groups[j],time=g.V[t.i];
       return {...t,j,time,line:g.line,lo:engine.cost(t.left),hi:engine.cost(t.right)}
    }
    let left=depth;
    for(;;){
       let a=null;
       for(const b of pending)if(b&&(!a||b.line<a.line||b.line===a.line&&b.time<a.time))a=b;
       if(!a)break;
       const value=oracle(a);
       expect(value===0||value===1,'应答只接受 0 或 1');
       const {line,time,j,i,d,lo,hi}=a;
       answers.push({line,time,j,i,value,left,zero:left-d+lo,one:left-d+hi});
       left+= (value?hi:lo)-d;
       expect(left<=depth-answers.length,'决策树越界');
       state[j]=value?a.right:a.left;
       pending[j]=step(state[j],j)
    }
    expect(!left,'还有待定输出');
    return answers
 }
 return {by,depth,walk}
}
const hardAnswer=q=>+(q.hi>q.lo);
const fromArchive=rows=>q=>rows[q.line].bits[q.time];
function traceCheck(model,steps,truth){
 const a=model.lines.map(l=>l.S.slice()),b=model.lines.map(l=>l.S.map(()=>0));
 for(let t of steps){
    expect(!a[t.line][t.time]&&!b[t.line][t.time],'重复提问或询问强制位');
    (t.value?a:b)[t.line][t.time]=1;
 }
 const labels=[];
 for(let j=0;j<a.length;j++){
    const l=model.lines[j],G=windows(a[j],l.L,1);
    expect(sameBits(windows(a[j],l.L,l.h),l.F),'回答无相容输入');
    for(let t of l.goals)if(!G[t.start]){
       expect(t.need.some(x=>b[j][x])||l.bad.some(row=>row.every(x=>a[j][x]||t.need.includes(x))),'能造出相反的窗')
    }
    if(truth)expect(sameBits(G,truth[j].G),'没有复原档案');
    labels.push(G)
 }
 return labels
}

// 直接列出小组内全部相容输入，不把代表串当作全部串。
function masks(g){
 const m=new Map(g.V.map((x,i)=>[x,2**i]));
 const to=row=>row.reduce((a,b)=>a|m.get(b),0);
 const terms=g.goals.map(q=>to(q.need)),bad=g.bad.map(to);
 const ok=(x,u)=>!u.some(b=>(x&b)===b);
 expect(g.V.length<=15,'本例只枚举最多十五位');
 const all=[];
 for(let x=0;x<2**g.V.length;x++)if(ok(x,bad)){
    const y=terms.reduce((z,t,i)=>z|(((x&t)===t?1:0)<<i),0);
    all.push({x,y})
 }
 return {terms,bad,all}
}
function smallGame(g,keep=()=>true,neutral=y=>y===0){
 const {all}=masks(g);
 const A=all.filter(k=>keep(k.y)),n=g.V.length,dp=new Map();
 let excess=0;
 function visit(a,q=0,r=0){
    const key=(q<<n)+r;
    if(dp.has(key))return dp.get(key);
    const labels=Array.from(new Set(a.map(d=>d.y))),d=labels.some(neutral);
    if(labels.length===1)return {d,cost:0,hard:0,win:0,ask:[],a,labels};
    const children=[];
    for(let i=0;i<n;i++){
       const bit=1<<i;
       if(q&bit)continue;
       const z=[],o=[];
       for(let u of a)(u.x&bit?o:z).push(u);
       if(!z.length||!o.length)continue;
       const l=visit(z,q|bit,r),h=visit(o,q|bit,r|bit);
       const ask=1+max(l.cost,h.cost),no=1+max(l.d?l.hard:-1,h.d?h.hard:-1);
       children.push({i,l,h,ask,no});
    }
    const cost=min(...children.map(x=>x.ask)),hard=d?min(...children.map(x=>x.no)):0;
    const w=labels.filter(y=>!neutral(y));
    const win=w.length<2?0:min(...children.map(({l,h})=>1+max(l.win,h.win)));
    if(d&&w.length)excess=max(excess,hard-win);
    const node={d,cost,hard,win,ask:children.filter(x=>x.ask===cost),labels,a};
    dp.set(key,node);
    return node
 }
 const root=visit(A);
 return {root,excess,size:dp.size}
}

function alternatives(model,w=3995,r=20){
 const {groups,lines}=model;
 const W=lines.reduce((s,l)=>s+count1(l.forced),0),D=lines.reduce((s,l)=>s+intervals(l.forced).length,0);
 // 段数的增量可相加之前，先确认没有相邻的待定起点被拆到不同组。
 const owned=lines.map(l=>new Int32Array(l.F.length).fill(-1));
 const local=groups.map(({line,goals},j)=>{
    const m=owned[line];
    for(let t of goals){
       const i=t.start;
       expect([m[i-1],m[i+1]].every(v=>v===undefined||v<0||v===j),'先合并相邻组再计段');
       m[i]=j
    }
    const a=lines[line].forced;
    const set=[...new Set(masks(groups[j]).all.map(u=>u.y))].sort((p,q)=>p-q);
    return set.map(y=>{
       const b=a.slice();goals.forEach((g,i)=>{b[g.start]=y>>i&1});
       return {y,w:count1(b)-count1(a),r:intervals(b).length-intervals(a).length}
    })
 });
 const maps=local.map(()=>new Map());
 function count(j,w,r){
    if(w<0)return 0n;
    if(j===local.length)return BigInt(w===0&&r===0);
    const key=w+'_'+r,m=maps[j];
    if(m.has(key))return m.get(key);
    let n=0n;
    for(let t of local[j])n+=count(j+1,w-t.w,r-t.r);
    m.set(key,n);
    return n
 }
 const total=local.reduce((s,L)=>s*BigInt(L.length),1n),eligible=count(0,w-W,r-D);
 expect(eligible<100000n,'本例只展开较小的集合');
 const R=[];
 function add(j,w,r,v){
    if(j===local.length){R.push(v);return}
    for(let t of local[j])if(count(j+1,w-t.w,r-t.r))add(j+1,w-t.w,r-t.r,[...v,t.y])
 }
 if(eligible)add(0,w-W,r-D,[]);
 expect(BigInt(R.length)===eligible,'数目不符');
 return {W,D,local,total,R}
}

function options(g,labels){
 const {terms,bad}=masks(g),powers=labels.map(y=>terms.reduce((r,t,i)=>y>>i&1?r|t:r,0));
 // 若两组读数要在 Q 上相同，各自只需增补对方强制为真的那些位。
 const blocked=(j,x)=>bad.some(b=>(x&b)===b)||terms.some((t,k)=>!(labels[j]>>k&1)&&(x&t)===t);
 const pairs=labels.flatMap((a,i)=>labels.slice(i+1).map((b,k)=>[i,i+1+k]));
 const best=new Map();
 for(let q=0;q<2**g.V.length;q++){
    const cost=q.toString(2).split('1').length-1;
    const covers=pairs.reduce((mask,[i,j],p)=>
       blocked(i,powers[i]|(powers[j]&q))||blocked(j,powers[j]|(powers[i]&q))?mask+(1n<<BigInt(p)):mask,0n);
    if(!best.has(covers)||best.get(covers).cost>cost)best.set(covers,{q,cost,covers});
 }
 const vals=Array.from(best.values()),opts=vals.filter(t=>!vals.some(z=>z!==t&&z.cost<=t.cost&&(z.covers&t.covers)===t.covers));
 return {opts,labels,pairs}
}

function fixedSearch(groups,R){
 const table=groups.map((g,j)=>options(g,[...new Set(R.map(r=>r[j]))].sort((a,b)=>a-b)));
 const pairs=R.flatMap((a,i)=>R.slice(i+1).map(b=>[a,b]));
 const N=groups.length,rest=Array(N+1).fill(0n),memo=rest.map(()=>new Map());
 const opts=table.map(({opts,labels,pairs:local},j)=>{
    const bit=labels.map(()=>[]);local.forEach(([i,k],p)=>{bit[i][k]=bit[k][i]=1n<<BigInt(p)});
    const index=pairs.map(([a,b])=>bit[labels.indexOf(a[j])][labels.indexOf(b[j])]||0n);
    return opts.map(t=>{
       const drop=BigInt('0b'+index.map(q=>+(!!(q&t.covers))).join(''));
       rest[j]|=drop;
       return {...t,drop}
    })
 });
 for(let j=N-1;j>=0;j--)rest[j]|=rest[j+1];
 function solve(j,open){
    if(!open)return {cost:0,Q:Array(N-j).fill(0)};
    if((rest[j]&open)!==open)return null;
    if(memo[j].has(open))return memo[j].get(open);
    let best=null;
    for(let t of opts[j]){
       const sub=solve(j+1,open&~t.drop);if(!sub)continue;
       const cost=sub.cost+t.cost;
       if(!best||cost<best.cost)best={cost,Q:[t.q,...sub.Q]};
    }
    memo[j].set(open,best);return best
 }
 const result=solve(0,(1n<<BigInt(pairs.length))-1n);
 return {...result,states:memo.reduce((s,m)=>s+m.size,0)}
}

// 下文只解决本次的两个给定总数。组号在代码中从零起，文章和页面从一起。
const singleton=15,gate=18,swaps=[6,22,26],saved=28;
const marked=y=>[15,240,3840,4111].includes(y);
const neutral=(j,y)=>j===singleton?y!==4111:j===gate?y===7:y===0;
function promised(model,R,engine=solver()){
 const {groups}=model;
 const local=groups.map(masks),cells=smallGame(groups[singleton],marked).root;
 const by=groups.map((g,j)=>j===singleton?cells.cost:engine.cost(g.start));
 const checkpoints=groups.map((_,j)=>j).filter(j=>j<=gate);
 const late=groups.map((_,j)=>j).filter(j=>j>gate&&j!==saved&&!swaps.includes(j));
 const charged=J=>J.reduce((s,j)=>s+by[j],0);
 const ext=[[22,26],late],bound=charged(checkpoints)+max(...ext.map(charged));
 // 即使不提前停，前段及两种后续中的任一种也足以区分所有结果。
 for(let k=0;k<=1;k++){
    const rows=R.filter(r=>Boolean(r[gate])===!!k);
    const show=checkpoints.concat(ext[k]);
    expect(new Set(rows.map(a=>show.map(j=>a[j]).join())).size===rows.length,'末组不可省');
 }
 function walk(answer){
    const path=[];
    let live=R.slice();
    for(const list of [checkpoints,null]){
       const order=list||ext[Number(!!live[0][gate])];
       if(!list)expect(live.every(a=>a[gate]===live[0][gate]),'尚未决定分支');
       for(let j of order){
          const g=groups[j];let s=g.start,b=cells,poss=local[j].all;
          while(live.some(row=>row[j]!==live[0][j])){
             const t=j===singleton?b.ask[0]:engine.ask(s);
             const {i}=t,time=g.V[i],line=g.line;
             const acts=[0,1].map(v=>{
                const p=poss.filter(z=>(z.x>>i&1)===v),L=new Set(p.map(z=>z.y));
                return {p,next:live.filter(r=>L.has(r[j]))}
             });
             let v;
             if(!acts[0].next.length||!acts[1].next.length)v=+(!!acts[1].next.length);
             else{
                const u={j,line,time,i,left:live.length,zero:acts[0].next.length,one:acts[1].next.length};
                v=answer(u);path.push({...u,value:v})
             }
             poss=acts[v].p;live=acts[v].next;
             expect(live.length,'回答与两个总数矛盾');
             if(j===singleton)b=v?t.h:t.l;else s=v?t.right:t.left
          }
       }
    }
    expect(live.length===1&&path.length<=bound,'给定总数的策略有遗漏');
    return {path,row:live[0]}
 }
 return {bound,by,walk}
}
function promisedLower(model,R){
 const {groups}=model;
 const J=groups.map((_,j)=>j).filter(j=>![gate,22,26].includes(j));
 const restricted=R.filter(a=>a[6]!==6&&(a[gate]===7||a[22]&&a[26]));
 const proj=groups.map((g,j)=>new Set(restricted.map(a=>a[j])));
 const pieces=J.map(j=>{
    const {root,excess}=smallGame(groups[j],y=>proj[j].has(y),y=>neutral(j,y));
    const {labels,cost,hard,win}=root;
    const blank=labels.filter(y=>neutral(j,y)).length;
    return {j,hard,win,excess,cost,blank,hit:labels.length-blank}
 });
 // 合在一起看第 19、23、27 组。前者两个未决点，后两者各六个。
 const E=[gate,22,26].map(j=>groups[j]);
 expect(E.every((g,i)=>g.V.length===(i?6:2)&&!g.bad.length&&g.goals.every(q=>q.need.length===g.V.length)),'合组结构变化');
 expect(restricted.every(a=>a[gate]===7?a[22]===0&&a[26]===0:a[gate]===0&&a[22]===3&&a[26]===3),'合组标签不符');
 pieces.push({j:gate,hard:2,win:0,excess:2,cost:2,blank:1,hit:1});
 let count=0;
 for(const k of pieces)count+=k.hit*pieces.filter(z=>z!==k).reduce((s,t)=>s*t.blank,1);
 expect(count===restricted.length&&new Set(restricted.map(a=>a.join())).size===count&&
   restricted.every(a=>pieces.filter(z=>!neutral(z.j,a[z.j])).length===1),'受限集合应恰有一组命中且无遗漏');
 const sum=pieces.reduce((s,t)=>s+t.hard,0),loss=max(...pieces.map(t=>t.excess));
 return {pieces,count,sum,loss,bound:sum-loss}
}

// 为给定总数的策略构造一条实际能走到最深处的相容输入。只作逻辑检验。
function longWalk(model,R,policy){
 const base=R.find(a=>a[saved]&&a[singleton]===15),groups=model.groups;
 const values=base.map((y,j)=>{
    const rows=masks(groups[j]).all.filter(k=>k.y===y);
    return rows[0].x
 });
 // 固定在这个输出，逐组挑出让本组询问最多的相容输入。
 const simulate=()=>policy.walk(({j,i})=>values[j]>>i&1);
 for(const [j,g]of groups.entries()){
    const allow=R.filter(a=>a.slice(0,j).every((t,h)=>t===base[h]));
    const engine=solver(),cells=j===singleton?smallGame(g,marked).root:null;
    function walk(a,s,b){
       if(!a.length)return null;
       const L=new Set(a.map(t=>t.y));
       if(L.size===1)return a[0].y===base[j]?{len:0,x:a[0].x}:null;
       const t=b?b.ask[0]:engine.ask(s);
       let result=null;
       for(const k of [0,1]){
          const p=walk(a.filter(z=>(z.x>>t.i&1)===k),b?null:k?t.right:t.left,b?(k?t.h:t.l):null);
          if(p&&(!result||result.len<p.len))result=p
       }
       return result?{len:result.len+1,x:result.x}:null
    }
    const opts=new Set(allow.map(a=>a[j]));
    values[j]=walk(masks(g).all.filter(z=>opts.has(z.y)),g.start,cells).x;
 }
 const {path,row}=simulate();
 expect(row.join()===base.join()&&path.length===policy.bound,'没有达到所声称的深度');
 return {values,path,row}
}

return {frames,decode,applyRef,fit,rotate,rms,ranges,threshold,windows,intervals,count1,support,sameBits,valid,planKey,standardPlan,experiments,archive,expect,mapWindows,solver,asGame,pop,reply,itinerary,hardAnswer,fromArchive,traceCheck,masks,smallGame,alternatives,options,fixedSearch,promised,promisedLower,longWalk};
})();
if(typeof module!=='undefined')module.exports=NextFrame;
