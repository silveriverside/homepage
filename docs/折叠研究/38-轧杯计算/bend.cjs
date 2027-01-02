const M=require('../../../assets/48-rolled-cup/motion.js');
const aim=[.43806822931148753,.8581307461681413];
function at(task,a,b,opts={}){
 const d=M.setup({...opts,goal:[a,b],task}),z=M.path(d),s=z.steps.at(-1);
 let W=s.q.map((v,i)=>v-aim[i]);
 return {a,b,d,z,s,x:W[0],y:W[1],n:Math.hypot(...W)};
}
function compute(task,u=[.49,1.03],options={},show=true){
 let [a,b]=u,r=at(task,a,b,options),history=[];
 for(let i=0;i<11;i++){
    if(show)console.log(task,i,a.toFixed(6),b.toFixed(6),'坐标',r.s.q.map(x=>x.toFixed(5)).join(' '),'差',r.n.toFixed(6),'折脊',r.s.e.slice(0,2).map(x=>(x/M.rad).toFixed(3)).join(' '),'工具功',r.z.work.toFixed(5));
    history.push([i,a,b,...r.s.q,r.n,...r.s.e.slice(0,2),r.z.work]);
    if(r.n<1.e-7)break;
    const h=.00005,x=at(task,a+h,b,options),y=at(task,a,b+h,options);
    const p=x.x-r.x,q=x.y-r.y,m=y.x-r.x,s=y.y-r.y,w=h/(p*s-q*m);
    const da=w*(m*r.y-s*r.x),db=w*(q*r.x-p*r.y);
    let old=r;
    for(let j=0;j<12;j++){
       const c=a+da/2**j,d=b+db/2**j;
       if(c<.25||c>.61||d<.2||d>1.9)continue;
       try{
          const probe=at(task,c,d,options);
          if(probe.n<r.n){r=probe;a=c;b=d;break}
       }catch(e){}
    }
    if(r===old)break;
 }
 r.history=history;return r;
}
if(require.main===module){
 for(let t of ['first','together','second']){
  const r=compute(t);
  console.log('最终',r.a,r.b,r.z.work,r.z.loss,r.z.error);
 }
}
module.exports={compute,at};
