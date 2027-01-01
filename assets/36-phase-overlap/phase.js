const Phase=(()=>{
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
function classify(F,L,h){
 const n=F.length,S=support(F,L,h);
 const must=windows(S,L,1),may=new Uint8Array(n).fill(1);
 const left=new Int32Array(n).fill(n+L+1),right=new Int32Array(n).fill(-1);
 const reject=new Int32Array(n).fill(-1),supply=new Int32Array(S.length).fill(-1);
 for(let i=0;i<n;i++)if(F[i])for(let j=i;j<=i+L;j+=h)supply[j]=i;
 for(let i=0;i<n;i++){
    if(F[i])continue;
    // 一个未通过的窗，需要留至少一个未被强制为真的采样点。
    const free=[];
    for(let j=i;j<=i+L;j+=h)if(!S[j])free.push(j);
    expect(free.length>0,'给定的窗口序列互相矛盾');
    const u=free[0],v=free.at(-1);
    for(let k=max(0,v-L);k<=min(u,n-1);k++){
       may[k]=0;
       if(reject[k]<0)reject[k]=i;
    }
    if(u===v)continue;
    // 两个窗口合起来才抹去全部自由点。给定前一窗起点 k，
    // 使这次失败消失的后一窗起点构成 [u+1,下一自由点]。
    // 对不同的失败窗，这些区间全含 k+L+1，可直接取并。
    let r=1;
    for(let k=max(0,u-L);k<v-L;k++){
       while(free[r]<=k+L)r++;
       expect(r<free.length,'后一个自由点遗失');
       left[k]=min(left[k],u+1);
       right[k]=max(right[k],free[r]);
    }
 }
 for(let i=0;i<n;i++)expect(must[i]<=may[i]&&may[i]<=F[i],'确定与可能的次序有误');
 return {n,L,h,S,must,may,left,right,reject,supply};
}
function optimistic(box,episode=false){
 // 递增选择若干起点。只有相邻两次选择能合力消除一个原来的失败窗。
 // 若只想多见几段，还要能在两次选择之间保留至少一个不合格点。
 const {n,L,may,S,left,right}=box;
 const len=new Int32Array(n),prev=new Int32Array(n).fill(-1);
 let best=-1,far=-1,free=-1;
 const improve=(i,j)=>j<0||i>=0&&len[i]>len[j];
 let j=0;
 for(let k=0;k<n;k++){
   if(k>0&&!S[k-1])free=k-1;
   const cap=episode?free-L-1:k-1;
   // 相距大于 2L 的窗口不会共同影响某次失败，最优前缀只维护一次。
   for(;j<=min(k-2*L-1,cap);j++)if(len[j]>0&&improve(j,far))far=j;
   if(!may[k])continue;
   let opt=far;
   for(let t=max(0,k-2*L);t<=cap;t++)if(len[t]&&(k<left[t]||k>right[t])&&improve(t,opt))opt=t;
   len[k]=opt<0?1:1+len[opt];prev[k]=opt;
   if(improve(k,best))best=k;
 }
 let picks=[];
 while(best>=0){picks.push(best);best=prev[best]}
 return picks.reverse();
}
function infer(F,L,h){
 expect(h>0&&L>0&&L%h===0,'步距和窗长不符');
 const q=classify(F,L,h),{n,S,must,may}=q;
 const w=optimistic(q),z=optimistic(q,true);
 const from=ids=>{
    const Q=S.slice();
    for(let i of ids)Q.fill(1,i,i+L+1);
    return Q;
 };
 // 含强制窗口的每段连续可行起点，最少只需一段。只填其首末强制窗之间的点。
 const P=S.slice();
 let lower=0;
 for(let [a,b] of intervals(may)){
    while(a<=b&&!must[a])a++;
    if(a>b)continue;
    while(!must[b])b--;
    P.fill(1,a,b+L+1);lower++;
 }
 const examples=[S,from(w),P,from(z)];
 const counts=examples.map(v=>{
    expect(sameBits(windows(v,L,h),F),'给出的反例改变了输入的窗口');
    const G=windows(v,L,1);
    return [count1(G),intervals(G).length]
 });
 expect(counts[1][0]===w.length&&counts[2][1]===lower&&counts[3][1]===z.length,'上下界未同时验证');
 return {...q,F,examples,counts,wmin:count1(must),one:count1(may),wmax:w.length,dmin:lower,dmax:z.length};
}
// 把两种采样方式得到的段按共享起点关联。全程使用同一条记录和绝对相位。
const standardPlan={period:0,key:'r',eps:0,span:10,step:5};
const planKey=s=>[s.period,s.key,s.eps,s.span,s.step].join('/');
function* experiments(){
 for(const period of [0,1,2])for(const [key,eps] of [['r',-5],['r',0],['r',5],['d',0]])for(const span of spans)for(const step of steps)yield {period,key,eps,span,step}
}
function sumBy(a,fn){let v=0;for(let q of a)v+=fn(q);return v}
function binaryStudy(bits,L,h,lo=0){
 const F=windows(bits,L,h),G=windows(bits,L,1),B=infer(F,L,h);
 const hi=lo+bits.length-1,links=[],loose=[];
 const make=(h,t)=>([a,b],i)=>({id:i,phase:t?(a+lo)%h:-1,a,b,z:b+L,n:1+(b-a)/h,left:a-h<0,right:b+L+h>=bits.length,edges:[],miss:0,other:[]});
 const dense=intervals(G).map(make(1,false));
 const sparse=intervals(F,h).map(make(h,true));
 let mark=0;
 for(const q of sparse){
   let common=0;
   while(mark<dense.length&&dense[mark].b<q.a)mark++;
   for(let i=mark;i<dense.length&&dense[i].a<=q.b;i++){
      const p=dense[i],start=max(p.a,q.a),end=min(p.b,q.b);
      const j=q.a+h*ceil((start-q.a)/h),k=q.a+h*floor((end-q.a)/h);
      if(j>k){
        const r={i,t:q.id,start,end};
        loose.push(r);q.other.push(r);p.other.push(r);continue;
      }
      const count=(k-j)/h+1,prev=j-q.a,post=q.b-k;
      expect(j-p.a<h&&p.b-k<h&&prev%h===0&&post%h===0,'相位对齐有误');
      const edge={i,t:q.id,phase:q.phase,j,k,count,prev,post,begin:q.a-p.a,finish:q.b-p.b};
      links.push(edge);p.edges.push(edge);q.edges.push(edge);
      common+=count;
   }
   q.miss=q.n-common;
   expect(q.miss>=0,'共享起点重复');
 }
 for(const p of dense){
   p.edges.sort((a,b)=>a.phase-b.phase);
   expect(p.edges.length===min(h,p.n)&&new Set(p.edges.map(e=>e.phase)).size===p.edges.length,'相位数错误');
   expect(sumBy(p.edges,e=>e.count)===p.n,'未能找到全部密集窗');
 }
 for(let i=0;i<F.length;i++)expect(B.must[i]<=G[i]&&G[i]<=B.may[i],'原始记录不在窗口的可行集合内');
 const n=count1(F),b=sumBy(sparse,q=>q.miss),d=count1(G),one=B.one;
 expect(n-b===d&&B.wmin<=d&&B.wmax>=d&&B.dmin<=dense.length&&dense.length<=B.dmax,'窗口数或段数错误');
 const st={
    n,b,d,u:dense.length,v:sparse.length,c:links.length,
    full:sumBy(dense,p=>+(p.edges.length===h)),major:sumBy(dense,p=>+(p.edges.length*2>h)),
    covered:sumBy(dense,p=>p.edges.length*2>h?p.n:0),multi:sumBy(sparse,q=>+(q.edges.length>1)),
    empty:sumBy(sparse,q=>+(q.edges.length===0)),si:sumBy(sparse,q=>+(q.left||q.right)),
    di:sumBy(dense,p=>+(p.left||p.right)),near:loose.length,
    prior:sumBy(links,e=>+(e.prev>0)),after:sumBy(links,e=>+(e.post>0)),
    both:sumBy(links,e=>+(e.prev>0&&e.post>0)),prev:sumBy(links,e=>e.prev),post:sumBy(links,e=>e.post),
    begin:sumBy(links,e=>e.begin),finish:sumBy(links,e=>e.finish),
    wmin:B.wmin,wmax:B.wmax,one,dmin:B.dmin,dmax:B.dmax
 };
 return {lo,hi,L,h,F,G,bits,B,sparse,dense,links,loose,st};
}
function study(track,s=standardPlan){
 const {period,key,eps,span:L,step:h}=s;
 expect(steps.includes(h)&&spans.includes(L)&&ranges[period]&&['r','d'].includes(key)&&L%h===0,'采样条件超出范围');
 const [lo,hi]=ranges[period],u=threshold(key,eps);
 const bits=Uint8Array.from({length:hi-lo+1},(_,j)=>+valid(track[j+lo][key],u));
 const q=binaryStudy(bits,L,h,lo);
 return {...q,u,track,plan:s};
}
function pooled(rows){
 return Object.fromEntries(Object.keys(rows[0].st).map(k=>[k,sumBy(rows,q=>q.st[k])]));
}
function reason(F,B,x){
 const {L,h,n,S,must,may,supply,reject}=B;
 if(x<0||x>=n)throw Error('窗口起点超出范围');
 const cert=[],amb=[];
 for(let j=x;j<=x+L;j++)(S[j]?cert:amb).push(j);
 const coveredBy=[...new Set(cert.map(j=>supply[j]))].sort((a,b)=>a-b);
 const tag=must[x]?2:may[x]?1:0;
 const ref=reject[x],free=[];
 if(ref>=0)for(let i=ref;i<=ref+L;i+=h)if(!S[i])free.push(i);
 const witness=S.slice();
 witness.fill(1,x,x+L+1);
 const delta=windows(witness,L,h);
 const lost=[];for(let i=0;i<n;i++)if(delta[i]!==F[i])lost.push(i);
 expect((tag===0&&free.length>0&&lost.includes(ref))||(tag!==0&&!lost.length),'窗口证据有误');
 return {x,tag,cert,amb,coveredBy,ref,free,witness,lost};
}

// 在二值的稀疏窗结果固定时，数不同的密集窗序列。每条序列只计一次。
// 末位为 j 的序列只有两种来源，延长一个旧段，或者在允许断开的地方起一个新段。
function patterns(B,full=false){
 const {n,L,S,left,right,must,may}=B;
 const okEnd=i=>i===n-1||!S[i+L+1],begin=j=>j===0||!S[j-1];
 const V=new Array(n),lastBefore=new Int32Array(n).fill(-1);
 const unit=full?new Map([[0,1n]]):1n;
 const zero=()=>full?new Map():0n;
 function add(a,b,d=0){
   if(!full)return a+b;
   for(const [v,count] of b)a.set(v+d,(a.get(v+d)||0n)+count);
   return a;
 }
 const adjacent=(i,j)=>(j<left[i]||j>right[i]);
 // 对长度为 n 的序列，整数索引 windows*(n+1)+segments 不会重叠。
 const step=n+1;
 let last=-1,far=zero();
 for(let j=0;j<n;j++){
    lastBefore[j]=last;
    const k=j-2*L-1;
    if(k>=0&&k>=last&&V[k]&&okEnd(k))far=add(far,V[k]);
    if(!may[j])continue;
    let value=zero();
    if(j&&V[j-1]&&adjacent(j-1,j))value=add(value,V[j-1],step);
    if(begin(j)){
       if(last<0)value=add(value,unit,step+1);
       value=add(value,far,step+1);
       for(let i=max(0,last,j-2*L);i<=j-L-2;i++){
          if(V[i]&&okEnd(i)&&adjacent(i,j))value=add(value,V[i],step+1);
       }
    }
    V[j]=value;
    if(must[j]){last=j;far=zero()}
 }
 let final=zero();
 if(last<0)final=add(final,unit);
 for(let i=max(0,last);i<n;i++)if(V[i]&&okEnd(i))final=add(final,V[i]);
 if(!full){expect(final>0n,'不存在相容的点串');return final}
 const rows=Array.from(final,([v,count])=>({w:floor(v/step),d:v%step,count})).sort((a,b)=>a.w-b.w||a.d-b.d);
 expect(rows.length>0,'联合结果为空');
 function example(w,d,rank=0n){
    rank=BigInt(rank);
    const choose=count=>{if(!count)return false;if(rank<count)return true;rank-=count;return false};
    let id=w*step+d,idx=-1;
    expect(final.has(id),'该格不存在');
    expect(rank>=0n&&rank<final.get(id),'序号超出本格');
    const bits=S.slice();
    if(id){
       for(let i=max(0,last);i<n;i++)if(okEnd(i)&&choose(V[i]?.get(id))){idx=i;break}
       expect(idx>=0,'缺少最后一窗');
    }
    while(idx>=0){
       bits.fill(1,idx,idx+L+1);
       if(idx>0&&adjacent(idx-1,idx)&&choose(V[idx-1]?.get(id-step))){
         idx--;id-=step;continue;
       }
       expect(begin(idx),'开头无法截断');id-=step+1;
       if(id===0&&lastBefore[idx]<0)break;
       let found=-1;
       for(let i=idx-L-2;i>=max(0,lastBefore[idx]);i--)if(okEnd(i)&&adjacent(i,idx)&&choose(V[i]?.get(id))){
          found=i;break;
       }
       expect(found>=0,'缺上一段');idx=found;
    }
    const G=windows(bits,L,1);
    expect(count1(G)===w&&intervals(G).length===d&&sameBits(windows(bits,L,B.h),B.F),'回溯异常');
    return bits;
 }
 return {rows,example,at:(w,d)=>d>=0&&d<n+1?final.get(w*step+d):0n,count:rows.reduce((a,b)=>a+b.count,0n)};
}
function combinedPatterns(group){
 const parts=group.map(s=>patterns(s.B,true)),charts=[new Map([[0,{w:0,d:0,count:1n}]])];
 const radix=group.reduce((a,q)=>a+q.F.length,1);
 for(let p of parts){
    const m=new Map();
    for(let [id,v]of charts.at(-1))for(let u of p.rows){
       const w=v.w+u.w,d=v.d+u.d,k=w*radix+d;
       if(!m.has(k))m.set(k,{w,d,count:0n,prev:id,part:u});
       m.get(k).count+=v.count*u.count;
    }
    charts.push(m);
 }
 const rows=Array.from(charts.at(-1).values()).sort((a,b)=>a.w-b.w||a.d-b.d);
 const count=rows.reduce((a,b)=>a+b.count,0n);
 expect(parts.reduce((s,u)=>s*u.count,1n)===count,'联合格子缺失');
 function example(w,d,rank=0n){
    rank=BigInt(rank);
    const seq=[];
    let key=w*radix+d;
    for(let i=parts.length-1;i>=0;i--){
       const q=charts[i+1].get(key);expect(q,'不能同时取得这两个值');
       expect(rank>=0n&&rank<q.count,'序号超出可行范围');
       // 按前几条记录的总数分块，再把块内序号拆成上游和本条记录的序号。
       let found=false;
       for(const [prev,z] of charts[i]){
          const W=q.w-z.w,D=q.d-z.d,m=parts[i].at(W,D);
          if(!m)continue;
          if(rank<z.count*m){
             seq.unshift(parts[i].example(W,D,rank%m));
             key=prev;rank/=m;found=true;break;
          }
          rank-=z.count*m;
       }
       expect(found,'找不到对应序号');
    }
    return seq;
 }
 return {rows,count,example,lookup:(w,d)=>charts.at(-1).get(w*radix+d)};
}
// 真点 = 在阈值内。仅用原先的全部稀疏窗成败和补看的若干个真、假点。
function queries(q){
 const {L,h,bits,F,G,B}=q,{n,S}=B;
 const fixed=support(G,L,1),base=mergeBits(fixed,S),necessary=[];
 for(let p=0;p<bits.length;p++)if(fixed[p]&&!S[p])necessary.push(p);
 // 对每个原本失败的稀疏窗，列出还没有被锁定的点。
 const rows=[];
 const impossible=new Uint8Array(n);
 for(let i=0;i<n;i++)if(!F[i]){
    let u=-1,v=-1;
    for(let j=i;j<=i+L;j+=h)if(!base[j]){
       if(u<0)u=j;v=j;
    }
    expect(u>=0,'补看后丢了一次失败');
    impossible.fill(1,max(0,v-L),min(n,u+1));
 }
 const simple=[];
 let prev=-1;
 for(let i=0;i<n;i++){
   if(impossible[i]||G[i])continue;
   let choices=[];
   for(let j=i;j<=i+L;j++)if(!bits[j])choices.push([j]);
   expect(choices.length>0,'没找到实际越界点');
   if(prev<i){prev=choices.at(-1)[0];simple.push(prev)}
   // 候选窗内部没有确证越界，必须有一个原失败窗被强制为真。
   // 取它在候选窗外且尚未知的全部点。它们必须实际为真。
   const other=[];
   for(let a=max(0,i-L);a<=min(n-1,i+L);a++)if(!F[a]){
      const extra=[];let ok=true;
      for(let j=a;j<=a+L;j+=h)if(!base[j]&&(j<i||j>i+L)){
         if(!bits[j]){ok=false;break}
         extra.push(j);
      }
      if(ok){expect(extra.length,'已经排除的窗口被列入');other.push(extra)}
   }
   other.sort((a,b)=>a.length-b.length);
   for(let a of other)if(!choices.some(b=>b.every(p=>a.includes(p))))choices.push(a);
   rows.push({i,choices});
 }
 return {necessary,rows,simple};
}
function certify(F,L,h,facts){
 // 返回仅根据已给证据可以确定和不能排除的全部密集起点。
 const S=support(F,L,h),limit=F.length+L;
 const stop=new Uint8Array(limit),possible=new Uint8Array(F.length).fill(1);
 for(let [i,v] of facts)if(v)S[i]=1;else stop[i]=1;
 for(let i=0;i<limit;i++)if(stop[i]){
    expect(!S[i],'证据与原窗口冲突');
    possible.fill(0,max(0,i-L),min(F.length,i+1));
 }
 for(let i=0;i<F.length;i++)if(!F[i]){
    let u=-1,v=-1;
    for(let j=i;j<=i+L;j+=h)if(!S[j]){if(u<0)u=j;v=j}
    expect(u>=0,'证据破坏了一个失败窗');
    possible.fill(0,max(0,v-L),min(F.length,u+1));
 }
 return {must:windows(S,L,1),may:possible,S};
}

function parts(rows){
 const parent=rows.map((_,i)=>i),seen=new Map(),subgroups=new Map();
 function root(i){while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}return i}
 rows.forEach(({choices},i)=>{
    for(let a of choices)for(let p of a){
       if(seen.has(p))parent[root(i)]=root(seen.get(p));else seen.set(p,i)
    }
 });
 for(let i=0;i<rows.length;i++){
    const k=root(i);if(!subgroups.has(k))subgroups.set(k,[]);
    subgroups.get(k).push(rows[i]);
 }
 return [...subgroups.values()];
}
function certSearch(q,proof=false){
 const {necessary,rows,simple}=queries(q);
 let kept=[],nodes=0,cuts=0,blocks=0;
 const cert=[];
 for(let group of parts(rows)){
    blocks++;
    const universe=new Set(group.flatMap(g=>g.choices.flat()));
    let best=simple.filter(t=>universe.has(t));
    const initial=best.length;
    let begin=nodes,lower=0;
    function search(r,chosen){
       nodes++;
       if(chosen.length>=best.length)return;
       if(!r.length){best=chosen;return}
       // 任何未覆盖的条件至少要用它最短选项需要的位置数。
       // 互不共享候选点的若干条件可相加。
       let bound=0;
       for(let order of [r,[...r].reverse(),[...r].sort((a,b)=>a.flat().length-b.flat().length)]){
          let used=new Set(),lb=0;
          for(let c of order){
             if(c.some(u=>u.some(p=>used.has(p))))continue;
             for(let u of c)for(let p of u)used.add(p);
             lb+=min(...c.map(u=>u.length));
          }
          bound=max(bound,lb);
       }
       if(!chosen.length)lower=bound;
       if(chosen.length+bound>=best.length){cuts++;return}
       let pivot=r.reduce((p,z)=>p.length<=z.length?p:z);
       for(let pick of pivot){
          if(chosen.length+pick.length>=best.length)continue;
          const tail=[];
          for(let z of r){
             const options=z.map(u=>u.filter(p=>!pick.includes(p)));
             if(options.some(a=>a.length===0))continue;
             const keep=[];
             options.sort((a,b)=>a.length-b.length);
             for(let u of options)if(!keep.some(v=>v.every(p=>u.includes(p))))keep.push(u);
             tail.push(keep);
          }
          search(tail,chosen.concat(pick));
          if(chosen.length+bound>=best.length)break;
       }
    }
    search(group.map(e=>e.choices),[]);
    const ok=group.every(g=>g.choices.some(v=>v.every(p=>best.includes(p))));
    expect(ok&&best.length<=initial,'证据搜索失败');
    kept.push(...best);
    if(proof)cert.push({a:group[0].i,z:group.at(-1).i,need:group.length,universe:universe.size,initial,lower,result:best.length,nodes:nodes-begin,best});
 }
 const extra=necessary.concat(kept).sort((a,b)=>a-b);
 const matches=ex=>{const v=certify(q.F,q.L,q.h,ex.map(p=>[p,q.bits[p]]));return sameBits(v.must,q.G)&&sameBits(v.may,q.G)};
 expect(matches(extra)&&matches(necessary.concat(simple)),'不充分的补看');
 if(proof)for(let i of extra)expect(!matches(extra.filter(v=>v!==i)),'存在多余读数');
 return {necessary,rows,simple,kept,extra,nodes,cuts,blocks,cert};
}
return {frames,decode,applyRef,fit,rotate,rms,steps,spans,ranges,threshold,valid,windows,intervals,count1,support,mergeBits,sameBits,classify,optimistic,infer,standardPlan,planKey,experiments,sumBy,binaryStudy,study,pooled,reason,patterns,combinedPatterns,queries,certify,parts,certSearch};
})();
if(typeof module!=='undefined')module.exports=Phase;
