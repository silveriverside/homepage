'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {designs,v:{add,sub,scale,dot,norm}}=require('./fold.cjs');
const {metric,momentum,solveArrow,law,evaluate,pattern,grip,rk4,held,finish,config,experiment,fromTrial,pauses,pausePair}=require('./动力.cjs');
const {tables}=require('./惯量.cjs');
function output(name,rows){
 const s=rows.map(a=>a.join(',')).join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(name,'\ufeff'+s);
 else assert.equal(fs.readFileSync(name,'utf8').replaceAll('\r',''),'\ufeff'+s,name+' 与重算不符');
}

// 另一条路线直接从三角形速度积分出全部 9 个质量矩阵元素。
function fullM(d,q,n=80,h=.00001){
  const {prepare,folded,shapeMesh,area,v:{cp,dm}}=require('./fold.cjs');
  const {K}=prepare(d),A=area(K.shape);
  let faces=Q=>shapeMesh(folded(K,d,Q),n).faces;
  const tangents=[0,1,2].map(j=>{
    const a=q.slice(),b=q.slice();a[j]+=h;b[j]-=h;
    const P=faces(a),N=faces(b);
    return P.map((t,i)=>[0,1,2].map(k=>scale(sub(t[k].p,N[i][k].p),.5/h)));
  });
  let M=Array.from({length:3},()=>[0,0,0]);
  faces(q).forEach(([a,b,c],j)=>{
    const r=Math.abs(cp(dm(b.xy,a.xy),dm(c.xy,a.xy)))/(24*A*A);
    let T=tangents.map(t=>t[j]),P=T.map(([x,y,z])=>add(add(x,y),z));
    for(let i=0;i<3;i++)for(let k=0;k<3;k++){
      let y=dot(P[i],P[k]);
      for(let z=0;z<3;z++)y+=dot(T[i][z],T[k][z]);
      M[i][k]+=r*y
    }
  });
  return M;
}
function checkF(d,m,q,n){
 const M=fullM(d,q,n),t=metric(m,q).M;
 const arrow=[t[0],t[1],t[2],t[1],t[3],0,t[2],0,t[4]];
 let D=M.flat().map((v,j)=>Math.abs(v-arrow[j])/Math.sqrt(M[Math.floor(j/3)][Math.floor(j/3)]*M[j%3][j%3]));
 return {err:Math.max(...D),M}
}
const names=['短脊','左卷','右卷'],fmt=(s,n=6)=>s.toFixed(n),sci=x=>x.toExponential(3);
const err=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
const frow=(a,n=6)=>a.map(x=>fmt(x,n));
const all=designs.map(d=>tables(d));

// 表格重建时加密求积、减半导数步长并增加展开阶数。
function refinement(){
  const rows=[['试件','直接积分_18','直接积分_72','直接积分_216','惯量表绝对差','惯量导数绝对差','各刚度相对差','正定余量比最小采样','初始加速度最大差']];
  for(let j=0;j<12;j++){
    const d=designs[j],M=all[j],N=tables(d,21,16,.000175);
    let diff=0,slope=0,low=1,acc=0;
    for(let i=0;i<=20;i++){
      const q=[i/20,(i*17%21)/20,(i*11%21)/20],x=metric(M,q),y=metric(N,q),m=x.M;
      diff=Math.max(diff,err(x.M,y.M));
      slope=Math.max(slope,err(x.dM.flat(),y.dM.flat()));
      low=Math.min(low,1-(m[1]**2/m[3]+m[2]**2/m[4])/m[0]);
      assert(m[3]>0&&m[4]>0&&m[0]>0&&low>0);
    }
    const stiff=err(M.K.map((k,i)=>k/N.K[i]),M.K.map(()=>1));
    for(let c of [config(0),config(1),...(j in pauses?pausePair(M,j):[])]){
      const f=m=>evaluate(m,c,finish(m,c,1080)).dv;
      acc=Math.max(acc,err(f(M),f(N)));
    }
    const q=[.72,.72,.72],F=[18,72,216].map(n=>checkF(d,M,q,n));
    let errs=F.map(f=>f.err);
    console.log(d.name,[...errs,diff,slope,stiff,low,acc].map(sci).join(' '));
    assert(errs[0]>errs[1]&&errs[1]>errs[2]&&errs[2]<.0000051);
    assert(diff<1e-7&&slope<1e-5&&stiff<1e-6&&acc<.1);
    rows.push([d.name,...[...errs,diff,slope,stiff,low,acc].map(x=>x<1e-13?'<1e-13':sci(x))]);
  }
  output('惯量加密.csv',rows)
}

function runAll(){
  const extra=process.argv.includes('--exchange');
  const cases=[],summary=[['试件','顺序或停顿','按住短脊','中央初加速度','左初加速度','右初加速度','中央峰值','左峰值','右峰值',
    '中央峰时','左峰时','右峰时','最低幅度','最高幅度','松手外功','松手耗散','松手储能','成形能量误差','全程能量误差','半步核对幅度差']];
  const pairs=[['试件','停顿','观察','先后','首动结束','第二动结束','末动结束','外功','耗散','储能','初加速度','峰值','松手后0.1幅度','无松弛初加速度','松弛支占比换向点']];
  const series=[['试件','过程','松手后时间','中央','左卷','右卷','动能','储能','耗散','外功']];
  let worst=0,loss=0,formation=0,lo=1,hi=0;
  for(let id=0;id<12;id++){
    const d=designs[id],M=all[id],list=[[config(0),'脊先'],[config(1),'边先']];
    if(id in pauses)pausePair(M,id).forEach((c,i)=>list.push([c,'停'+(i?'乙':'甲')]));
    const match=[];
    for(let [c,title] of list)for(let pin of c.times?[0]:[0,1]){
      const A=experiment(M,c,pin,.0005,4);
      const {start:X,trail,Z0,peak,when,pre,drift,low,high}=A;
      if(extra){
        const samples=trail.filter((p,i)=>p.t>=c.T-1e-9&&i%5===0);
        cases.push({id,title,pin,c:{...c,times:pattern(c)},work:X[12],loss:X[11],dv:Z0.dv,
                    m:X.slice(6,11),under:samples.map(p=>[p.t-c.T,...p.q,p.k,p.W,p.loss])});
        continue
      }
      const B=experiment(M,c,pin,.00025,8);
      const dif=Math.max(...trail.map((p,i)=>err(p.q,B.trail[i].q)));
      worst=Math.max(worst,dif);loss=Math.max(loss,drift/X[12]);formation=Math.max(formation,pre/X[12]);
      lo=Math.min(lo,low);hi=Math.max(hi,high);
      assert(X.slice(0,3).every(s=>s===c.amp)&&X.slice(3,6).every(s=>s===0));
      assert(Math.abs(X[11]+Z0.W-X[12])<1e-6&&pre/X[12]<1e-5&&drift/X[12]<1e-5&&dif<.00001);
      for(let j=1;j<trail.length;j++){
        let t=trail[j],s=trail[j-1];
        assert(t.loss>=s.loss-1e-9);
        if(s.t>=c.T){
          assert(t.work===s.work&&t.k+t.W<=s.k+s.W+1e-7);
          if(pin)assert(t.q[0]===c.amp&&t.v[0]===0);
        }
      }
      summary.push([d.name,title,pin?'是':'否',...frow(Z0.dv),...frow(peak),...frow(when,4),
                    ...frow([low,high,X[12],X[11],Z0.W]),...([pre,drift,dif].map(sci))]);
      if(c.times){
        const k=c.probe,times=c.times.map((r,i)=>[r[1],names[i]]).sort((a,b)=>a[0]-b[0]);
        const el=evaluate(M,{...c,share:0},X).dv[k];
        const z=c.share*el/(el-Z0.dv[k]);
        pairs.push([d.name,title,names[k],times.map(u=>u[1]).join('→'),...frow(times.map(u=>u[0]),9),
             ...frow([X[12],X[11],Z0.W],8),...frow([Z0.dv[k],peak[k],trail[Math.round((c.T+.1)/.002)].q[k],el]),
             z>=0&&z<=1?fmt(z,8):'无']);
        match.push([X[12],X[11],Z0.W,el,Z0.dv[k]]);
      }
      if(c.times||id===1)for(let [j,p] of trail.entries()){
        if(p.t<c.T-1e-10||j%2&&p.t>c.T+.1)continue;
        series.push([d.name,title+(pin?'按住':''),fmt(p.t-c.T,3),...frow([...p.q,p.k,p.W,p.loss,p.work],8)])
      }
    }
    if(!extra&&id in pauses){
      const [a,b]=match;
      assert(err(a.slice(0,4),b.slice(0,4))<2e-7&&a[4]*b[4]<0,'未通过等能对照');
    }
  }
  if(extra)return process.stdout.write(JSON.stringify({model:all,cases}));
  output('松手比较.csv',summary);output('只改停顿.csv',pairs);output('松手取样.csv',series);
  console.log('松手',summary.length-1,'组，幅度范围',lo,hi,'半步差',worst,'成形、全程相对能量误差',formation,loss);
  for(let r of pairs.slice(1))console.log(r.join(' '));
}
if(!process.argv.includes('--exchange')&&!process.argv.includes('--motion'))refinement();
runAll();
