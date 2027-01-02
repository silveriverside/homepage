'use strict';
// 从三个几乎同形的终态出发，先锁住塑性角找到越界点，再开动屈服核对。
// 遍历一段幅度以显示多次越界的可能。夹逼只针对这段抽样找到的第一个变号。
const M=require('../../../assets/48-rolled-cup/motion.js'),fs=require('fs'),{at}=require('./bend.cjs');
const tools={
 first:[.46745706758102906,1.0770116322792245],
 together:[.5842463001742295,.9777122154303586],
 second:[.5826452480955296,.9756962006676172]
};
const target=[.43806822931148753,.8581307461681413];
function again(v,step,p,q,lock=false){
 const goal=[target[0]+p,target[1]+q];
 const d=M.setup({branch:lock?'elastic':'plate',probe:target,goal,step,hold:.25,rest:.9});
 return M.path(d,v);
}
function bound(task,step,v,dx,dy){
 let w=0,l,a,b,monotone=true,need=true;
 function run(c,lock=true){
    const z=again(v,step,dx*c,dy*c,lock);
    let g=-1,k=0,t=0;
    for(let u of z.steps)for(let i=0;i<3;i++){
       const y=Math.abs(u.e[i]-v.p[i])/z.d.Y[i]-1;
       if(y>g){g=y;k=i;t=u.t}
    }
    return {g,k,t,c,loss:z.loss,theta:z.steps.at(-1).e};
 }
 for(let j=0;j<=24;j++){
    const r=run(j*(dy?.0125:.009));
    if(j>0&&r.g<l.g-1.e-8)monotone=false;
    if(j===0&&r.g>=0)throw Error('没有弹性余量');
    if(j>0&&l.g<0&&r.g>=0){w++;if(need){a=l;b=r;need=false}}
    l=r;
 }
 if(!b)throw Error('缺少变号 '+[task,step,dx,dy]);
 for(let i=0;i<19;i++){
    const r=run(.5*(a.c+b.c));if(r.g<0)a=r;else b=r;
 }
 const v0=run(a.c-.0002,false),v1=run(b.c+.0002,false);
 if(v0.loss>1.e-10||v1.loss<1.e-8)throw Error('开闭核验不符');
 console.log(task,step,[dx,dy].join(' '),b.c.toFixed(7),b.k+1,b.t.toFixed(5),v1.loss.toFixed(7),w,monotone);
 return [task,step,dx,dy,a.c,b.c,w,+monotone,b.k+1,b.t,v0.loss,v1.loss];
}
function main(){
 const rows=['顺序 步长 撑口方向 弯壁方向 幅度下界 幅度上界 负转正次数 采样单调 首触通道 峰值时刻 下侧塑性耗散 上侧塑性耗散'.replaceAll(' ',',')];
 for(let [task,[a,b]] of Object.entries(tools)){
   for(let step of [.005,.01,.0025,.00125]){
     const v=at(task,a,b,{step}).s;
     for(let [x,y] of [[1,0],[-1,0],[0,1],[0,-1]])rows.push(bound(task,step,v,x,y).join(','));
   }
 }
 fs.writeFileSync('二次屈服.csv','\uFEFF'+rows.join('\n')+'\n');
}
if(require.main===module)main();
module.exports={tools,target,again};
