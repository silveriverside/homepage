'use strict';
const fs=require('node:fs'),path=require('node:path');
const {sqrt,max,min,ceil,abs}=Math;
const check=(flag,msg)=>{if(!flag)throw Error(msg)};
// 另作数值复查，普通浮点四阶。不复用速度界或正反推的递推式。
// 令第一个区间的位置为 h t²，使起点 v~√x 的分支在 t=0 有有限的右导数。
function rk(rows,c,rev,level){
 const sign=rev?-1:1,q=-sign*c;
 let v=0;
 for(let j=1;j<rows.length;j++){
    const [x0,F0]=rows[j-1],[x1,F1]=rows[j],a=F0*sign,b=F1*sign,h=(x1-x0)*sign;
    if(rev&&j===1){
        const dv=.5*(q+sqrt(q*q+4*b/h));
        v=dv*h;continue;
    }
    const n=ceil(level*max(1,256/j)),d=1/n;
    function gradient(t,y){
       const x=j===1?t*t:t,rate=h*(j===1?2*t:1);
       if(t===0&&j===1)return sqrt(2*h*a);
       return rate*((a*(1-x)+x*b)/y+q);
    }
    for(let i=0;i<n;i++){
       const t=i*d,s=t+d*.5;
       const k1=gradient(t,v),k2=gradient(s,v+k1*d*.5);
       const k3=gradient(s,v+k2*d*.5),k4=gradient(t+d,v+k3*d);
       v+=d*(k1+2*k2+2*k3+k4)/6;
    }
    check(v>0,'速度非正');
 }
 return v;
}
function validate(input,limits){
 const rows=input.trim().split(/\r?\n/).slice(1).map(s=>s.split(',').slice(1).map(Number));
 const j=rows.findIndex(row=>row[1]===0),omega=rows[0][2];
 const front=rows.slice(0,j+1),back=rows.slice(j).reverse();
 const list=limits.trim().split(/\r?\n/).slice(1).map(s=>s.split(',').map(Number));
 const result=list.map(([nano,ratio,L,U,R,S,order])=>{
    const c=ratio*omega,vals=[1,4,12].map(n=>[rk(front,c,false,n),rk(back,c,true,n)]);
    const [v,w]=vals.at(-1);
    check(v>L&&v<U&&w>R&&w<S,'独立积分不在区间内');
    check(!order||Math.sign(v-w)===order,'符号不同');
    return {ratio,v,w,order,rkGap:v-w,change:max(...vals.slice(0,-1).flatMap(([u,z])=>[abs(u-v),abs(z-w)]))};
 });
 return result;
}
if(require.main===module){
 const read=name=>fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8');
 console.table(validate(read('首段力表'),read('两端验算')));
}
module.exports={validate};
