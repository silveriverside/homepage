'use strict';
// 固定最小份额名义值 25%，额外考察比例误差。用矩形与半平面相交独立复核距离下界。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const engine=html.split('// 叶形纸开始')[1].split('// 读数计算结束')[0];
const {scaleH,maskOf,sitesAt,mixed,proportion,stepsOf}=Function(engine+';return {scaleH,maskOf,sitesAt,mixed,proportion,stepsOf}')();
const H=scaleH(50,72),xs=sitesAt(.2),{abs,max,min}=Math;
const row=(...cols)=>cols.map(c=>Array.isArray(c)?c.map(u=>+u.toPrecision(10)).join(' '):typeof c==='number'?+c.toPrecision(12):c).join(',');
const table=['比例误差百分点,两组共用一个比例,第一组甲,第一组乙,第二组甲,第二组乙,第一组甲权重,第二组甲权重,最大差除以h,误差界限mm,第一组读数mm,第二组读数mm,共同读数mm'];
function verify(delta,same){
 const r=proportion(delta,same);
 const {ab,cd,w,v,d}=r;
 assert.notEqual(ab.toString(),cd.toString());assert.notEqual(ab[0],ab[1]);assert.notEqual(cd[0],cd[1]);
 assert.ok(abs(w-.25)<=delta+1e-12&&abs(v-.25)<=delta+1e-12);
 if(same)assert.ok(abs(w-v)<1e-10);
 const first=mixed(ab,w,xs,H),last=mixed(cd,v,xs,H),mean=last.map((x,i)=>.5*(x+first[i]));
 assert.ok(abs(max(...last.map((x,i)=>abs(x-first[i])))-d*H)<1e-10);
 if(same)assert.ok(abs(d-max(0,.1-2*delta))<1e-11);
 else if(delta<1/44-1e-12)assert.ok(d>0);
 else assert.ok(abs(d)<1e-12);
 table.push(row(delta*100,+same,...ab,...cd,w,v,d,.5*H*d,first,last,mean));
 return d;
}
// 所有相同前六段对比例差的斜率有 3^6 种。逐字生成线性形式。
// 最后一组取两种不同字母组合，共 16 选 2。允许其中某一组来源本来相同，
// 范围只会扩大，因此这种扩大后的复查也能成立时，得到原问题的下界。
function noSmaller(delta,same,margin){
 if(margin<=0)return 0;
 const corners=new Float64Array(32),out=new Float64Array(32);
 const B=new Float64Array(4),X=new Float64Array(4),Y=new Float64Array(4);
 let checked=0;
 const end=Array.from({length:16},(_,u)=>{
   const f=n=>u>>n&1?1:-1;
   const A=f(0)+.2*f(1),C=f(2)+.2*f(3);
   return [.25*A+.75*C,A-C];
 });
 for(let n=0;n<729;n++){
   let z=n,running=0;
   for(let k=0;k<6;k++){
     const step=2*((z%3)-1);z=Math.floor(z/3);
     if(k%2){const j=k>>1;X[j]=running+.2*step;Y[j]=-X[j]}
     running+=step;
   }
   for(let i=0;i<15;i++)for(let j=i+1;j<16;j++){
     checked++;
     B[3]=end[i][0]-end[j][0];X[3]=running+end[i][1];Y[3]=-running-end[j][1];
     if(same){
       const best=max(0,abs(B[3])-delta*abs(X[3]+Y[3]));
       if(best<margin)throw Error('共同偏差下界过高 '+n+' '+i+' '+j);
       continue;
     }
     let src=corners,dst=out,N=4;
     src[0]=src[1]=src[3]=src[6]=-delta;src[2]=src[4]=src[5]=src[7]=delta;
     for(let k=3;k>=0&&N;k--)for(const sign of [-1,1]){
       if(!N)break;
       const a=sign*X[k],b=sign*Y[k],c=sign*B[k]-margin;
       let nout=0,p=src[2*N-2],q=src[2*N-1],cost=a*p+b*q+c;
       for(let l=0;l<N;l++){
         const u=src[2*l],v=src[2*l+1],f=a*u+b*v+c;
         if((cost<=0)!==(f<=0)){
           const t=cost/(cost-f);
           dst[2*nout]=p+t*(u-p);dst[2*nout+1]=q+t*(v-q);nout++;
         }
         if(f<=0){dst[2*nout]=u;dst[2*nout+1]=v;nout++}
         p=u;q=v;cost=f;
       }
       N=nout;const tmp=src;src=dst;dst=tmp;
     }
     if(N)throw Error('不同偏差下界过高 '+n+' '+i+' '+j);
   }
 }
 assert.equal(checked,87480);return checked;
}
let count=0;
for(const same of [false,true]){
 for(let j=0;j<=250;j++)verify(j/5000,same);
 for(const delta of [0,.0002,.001,.002,.003,.004,.005,.01,.015,.02,.022,1/44-1e-6,1/44,.025,.04,.05]){
   const d=verify(delta,same);
   count+=noSmaller(delta,same,d-1e-8);
 }
}
console.log('复算下界的条件数',count,'核对误差达到上界的例子',table.length-1);
const f=path.join(__dirname,'比例偏差.csv');
if(process.argv.includes('--write'))fs.writeFileSync(f,table.join('\n')+'\n');
else assert.deepEqual(table,fs.readFileSync(f,'utf8').trim().split(/\r?\n/));
