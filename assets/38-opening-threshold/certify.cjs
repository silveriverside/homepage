'use strict';
// 只依赖本目录里的十进制力表。固定数据的判定部分从头到尾用整数。
const {max,ceil}=Math;
const fs=require('node:fs'),path=require('node:path');
const invariant=(ok,msg)=>{if(!ok)throw Error(msg)};
// 这里证明的是指定折线力表的两个端点判别。输入不再回到曲面浮点计算。
// x、F、ω 以十进制 12 位给出，阻尼倍率 9 位。每个区间细分数是 2 的整数次幂。
const D=10n**48n,T12=10n**12n,T9=10n**9n;
const posPart=a=>a>0n?a:0n,lower=(a,b)=>a<b?a:b;
function sqrtLo(n){
 if(n<2n){invariant(n>=0n,'负数平方根');return n}
 let x=1n<<BigInt((n.toString(2).length+1)>>1);
 while(true){const z=(x+n/x)>>1n;if(z>=x)return x;x=z}
}
const ceilp=(a,b)=>(a+b-1n)/b;
function fix(x){
 const m=/^(-?)(\d+)\.(\d{12})$/.exec(x);
 invariant(m,'要求有且只有十二位小数');
 return (m[1]? -1n:1n)*BigInt(m[2]+m[3])*(D/T12);
}
const dec=a=>Number(a)/1e48;
function exactEdge(V,A,B,H,C,rev,upper){
 // 所有量为整数倍 10⁻⁴⁸。H 是段长，C 是 c H/2。A 和 B 是已按行进方向取正的两端助力。
 const Q=rev?C:-C,U=A+B,T=H*U,hh=2n*C;
 const a=sqrtLo((V+Q)**2n+T)+Q,b=a+1n;
 if(hh===0n||V===0n&&A===0n&&rev)return upper?b:a;
 if(a<=0n){
    if(!upper)return 0n;
    return sqrtLo(V*V+T)+(rev?hh:0n)+1n;
 }
 let num=2n*hh,den;
 if(rev){
    // 初始值已经为正。正向放大的指数至多为 t=c h/V。exp(t)−1≤2t/(2−t)。
    den=2n*V-hh;
    if(den<=0n){
       const t=sqrtLo(V*V+T);return upper?t+hh+1n:t;
    }
 }else{
    den=lower(V,a)+posPart(V-hh);
    if(den<=num){num=1n;den=1n}
 }
 // 直线试速度 u 的动能方程残差从 R0 线性变为 −R0。
 // 用权重的变差及残差的一侧面积 h|R0|/4，分别约束两侧端点误差。
 const excess=(upper!==rev)?posPart(B*V-A*a):posPart(A*b-B*V);
 const correction=ceilp(H*excess*num,2n*den*(V+a));
 return upper?sqrtLo(b*b+correction)+1n:sqrtLo(posPart(a*a-correction));
}
function encloseRows(segments,ratioNano,rev){
 const c=segments.omega*BigInt(ratioNano)/T9;
 invariant(segments.omega*BigInt(ratioNano)%T9===0n,'倍率精度');
 let lo=0n,hi=0n;
 for(let [H,A,B] of segments.rows){
    const v=c*H;
    invariant(v%(2n*D)===0n,'网格精度');
    const C=v/(2n*D);
    lo=exactEdge(lo,A,B,H,C,rev,false);
    hi=exactEdge(hi,A,B,H,C,rev,true);
    invariant(lo<=hi,'区间反转');
 }
 return [lo,hi];
}
function buildInt(rows,key,omega,rev=false,split=1,begin=256){
 const s=rev?-1n:1n,t=[];
 for(let j=1;j<rows.length;j++){
    const n=BigInt(max(split,2**max(0,ceil(Math.log2(begin/j)))));
    const A=s*fix(rows[j-1][key]),B=s*fix(rows[j][key]),L=s*(fix(rows[j].x)-fix(rows[j-1].x));
    invariant(A>=0n&&B>=0n&&L>0n&&L%n===0n&&(B-A)%n===0n,'符号或网格变化');
    const h=L/n,g=(B-A)/n;
    for(let i=0n;i<n;i++)t.push([h,A+i*g,A+(i+1n)*g]);
 }
 return {rows:t,omega:fix(omega)};
}
function builder(g,split=1,begin=256){
 const {key,omega}=g.f;
 const a=buildInt(g.pre,key,omega,false,split,begin),b=buildInt(g.back,key,omega,true,split,begin);
 return nano=>{
   const [preL,preH]=encloseRows(a,nano,false),[needL,needH]=encloseRows(b,nano,true);
   // 判定直接比较整数，数值显示才转为浮点。
   return {nano,ratio:nano/1e9,preL:dec(preL),preH:dec(preH),needL:dec(needL),needH:dec(needH),
      order:preL>needH?1:preH<needL?-1:0,loGap:dec(preL-needH),hiGap:dec(preH-needL)};
 };
}

function readFixed(text){
 const [head,...lines]=text.trim().replace(/^\uFEFF/,'').split(/\r?\n/);
 invariant(head==='j,x,F,omega','表头不符');
 let a=-1,omega;
 const rows=lines.map((line,i)=>{
    let [j,x,F,w,...tail]=line.split(',');
    invariant(tail.length===0&&j===String(i),'节点次序错乱');
    if(!i)omega=w;
    invariant(w===omega&&fix(w)>0n,'频率不一致');
    if(!i)invariant(fix(x)===0n&&fix(F)>0n,'起点不符');
    if(fix(F)===0n&&i<lines.length-1){invariant(a<0,'出现多个零点');a=i}
    return {x,F};
 });
 invariant(a>0&&a<rows.length-2&&fix(rows.at(-1).F)===0n,'端点错误');
 return {f:{key:'F',omega},pre:rows.slice(0,a+1),back:rows.slice(a).reverse()};
}
const ref=path.join(__dirname,'首段力表.csv');
function certify(input=fs.readFileSync(ref,'utf8'),split=4,begin=4096){
 const g=readFixed(input);
 const trial=builder(g,split,begin);
 const result=[1120000000,1152584100,1152584150,1152584200,1180000000].map(trial);
 invariant(result[0].order===1&&result[1].order===1&&result[3].order===-1&&result[4].order===-1,'未能确认所述区间');
 return result;
}
if(require.main===module)console.table(certify());
module.exports={readFixed,builder,certify};
