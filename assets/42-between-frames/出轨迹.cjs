'use strict';
const {designs}=require('./fold.cjs');
const {tables}=require('./惯量.cjs');
const {pausePair,finish,evaluate,rk4}=require('./动力.cjs');
const {gauge}=require('./两点.cjs');
const fs=require('node:fs');
function solve(id,N=1536){
  const lens=gauge(id),model=tables(designs[id]),dt=.1/N;
  return pausePair(model,id).map(c=>{
    const run=[],st=finish(model,c,10*N);
    let x=st;
    const step=(t,v)=>evaluate(model,c,v).ds;
    for(let j=0;j<=1.5*N;j++){
      const q=x.slice(0,3).map(y=>Math.round(y*1e11));
      const s=lens.read(lens.build(q.map(y=>y/1e11)));
      run.push([...q,...s.slice(1).map(y=>Math.round(y*1e8))]);
      x=rk4(step,dt*j,x,dt)
    }
    return {run,c};
  })
}
const grid=N=>designs.map((d,i)=>solve(i,N));
module.exports={grid,solve};
if(require.main===module){
  const N=Number(process.argv[2]||1536);
  if(!Number.isInteger(N)||N%384)throw Error('需要 384 的倍数');
  const t=grid(N);
  if(process.argv[3])fs.writeFileSync(process.argv[3],JSON.stringify(t));
  t.forEach((a,i)=>{
    for(let {run,c} of a){
      console.log(designs[i].name,[c.probe,3,6].map(j=>{
        let v=run.map(r=>r[j]-run[0][j]),z=v.filter((x,i)=>i&&x>0&&v[i-1]<=0);
        return [Math.max(...v)/(j<3?1e11:1e8),v.indexOf(Math.max(...v))/N*.1,z.length].join('/')
      }).join(' '))
    }
  })
}
