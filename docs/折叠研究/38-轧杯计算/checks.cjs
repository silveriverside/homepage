'use strict';
const M=require('../../../assets/48-rolled-cup/motion.js'),C=require('../../../assets/48-rolled-cup/shape.js');
const {PI,abs,hypot,sin,cos,atan,tan,max,min,sqrt}=Math;
const errors={};
function near(key,diff,bound=1.e-9){
 if(!(abs(diff)<=bound))throw Error(key+' 偏差 '+diff+' > '+bound);
 errors[key]=max(errors[key]||0,abs(diff));
}
function same(key,P,Q,bound){
 for(let i=0;i<3;i++)near(key,P[i]-Q[i],bound);
}
function slice(z,t,paper=false){
 return C.sheet(z,t,{thin:true,paper});
}
function processTest(z,paper){
 const tip=h=>C.sheet(z,h,{paper}),s=h=>slice(z,h,paper);
 for(let v of C.times.slice(1,-1)){
    const a=tip(v-1.e-10),b=tip(v+1.e-10);
    if(a.rollers&&b.rollers){
       near('换向滚角',a.rollers.spin-b.rollers.spin);
       near('换向位置',a.rollers.C-b.rollers.C);
       near('换向辊隙',a.rollers.H2+2*a.rollers.rise-b.rollers.H2-2*b.rollers.rise);
    }
    for(let j=0;j<4;j++)for(let u of [.15,.5,1])for(let w of [-1,-.5,.1,.6,1]){
       same('工序衔接',a.point(j,u,w),b.point(j,u,w),1.e-8);
       near('厚度衔接',a.thick(j,u,w)-b.thick(j,u,w));
    }
 }
 for(let i=0;i<=320;i++){
    const a=s(i/320);
    for(let j=0;j<4;j++)for(let u of [0,.1,.5,1]){
       same('中面共脊',a.point(j,u,1),a.point((j+1)%4,u,-1));
       if(!u)same('尖端重合',a.point(j,u,.33),[0,0,0]);
    }
    if(a.stage===6||a.stage===7){
       const k=a.k,h=a.h,s=a.s;
       function metric(w,j,u){
          const r=hypot(k,w)*(1+h*(1-w*w)+s*C.stroke(j,w));
          return a.point(j,u,w).map(x=>x/(r*u));
       }
       for(let j=0;j<4;j++)for(let q=-7;q<=7;q++){
          const w=q*.135,v=metric(w,j,.65);
          near('单位母线',hypot(...v)-1);
          const eps=.00001,m=metric(w-eps,j,.65),p=metric(w+eps,j,.65);
          near('单位速',hypot(...p.map((x,i)=>x-m[i]))/(2*eps)*(k*k+w*w)/k-1,3.e-8);
       }
    }
 }
 if(paper){
    const e=s(1);
    for(let j=0;j<4;j++)for(let w of [-1,0,1]){
      const [x,y]=C.original(j,w);
      same('对照铺平',e.point(j,1,w),[(x-y)*Math.SQRT1_2,(x+y)*Math.SQRT1_2,0]);
    }
 }
}
function rolls(){
 for(let [a,b] of [[1,1.15],[1,1.42],[1.81,2.3],[1.23,2.865],[2.25,3.05]]){
   for(let sign of [-1,1])for(let j=0;j<=40;j++){
     const C0=-.6+(b+1.2)*j/40,m=C.mill(a,b,C0,sign);
     for(let k=0;k<=80;k++){
        const x=(k-10)/60*m.xc;
        near('反解',m.inverse(m.J(x))-x,1.e-11);
        const u=sign*(m.J(x)-m.J(-sign*C0));
        const {X,H}=m.at(u);
        near('辊面',sign*(X-C0)-x);
        if(x<=m.xc&&x>=0)near('压区圆截面',hypot(m.R+.5*(m.H2-H),x)-m.R);
        if(k!==70){
          const eps=2.e-6;
          const dx=(m.at(u+eps).X-m.at(u-eps).X)/(2*eps);
          near('守积',dx*H/m.H0-1,2.e-8);
        }
     }
     for(let i=0;i<=150;i++){
        const {X,H}=m.at(i/150);
        near('穿辊',min(0,hypot(X-C0,m.R+.5*(m.H2-H))-m.R));
     }
   }
 }
}
function arc(d,b,g){
 const a=M.state(d,b,g,true);
 const {X,A,B,D,c,R,cs,Tx,Ty,Tz,Vx,Vy,Vz}=a;
 // |t| ≤ c/2，(cos(t) − cos(c/2))/(sin(c/2) − sin(t)) ≤ tan(c/2)。
 // 两个坐标的非负性可分别检查。边界重合的初态除外。
 if(c>=PI||b<0||A<=0||D<=0)throw Error('分支越界');
 const h=2*R*sin(c*.5)*tan(.5*c);
 near('第一象限',min(0,X+h*min(0,Vx),B+h*min(0,Vy)),2.e-12);
 near('标架切向',hypot(Tx,Ty,Tz)-1);
 near('标架法向',hypot(Vx,Vy,Vz)-1);
 near('标架正交',Vx*Tx+Vy*Ty+Vz*Tz);
 near('两轴夹角',A*D-1+2*(R*sin(.5*c))**2);
}
function path(z){
 let last;
 for(let v of z.steps){
    arc(z.d,...v.q);
    if(last){
       const p=last.q,q=v.q;
       for(let u of [.25,.5,.75])arc(z.d,p[0]*(1-u)+q[0]*u,p[1]*(1-u)+q[1]*u);
    }
    last=v;
 }
 near('总功',z.work-z.loss-z.impact-z.drag-(last.T+last.U)+(z.steps[0].T+z.steps[0].U),1.e-8);
}
function main(){
 rolls();
 processTest(C.baseMotion(),false);processTest(C.baseMotion(),true);
 for(let t of C.tasks){
   const z=C.baseMotion(t);path(z);
   for(let [p,q] of [[0,0],[.05,0],[.1,0],[.14,0],[-.14,0],[0,.2]])path(C.replay(z,p,q));
   near('同形',hypot(...z.steps.at(-1).q.map((x,i)=>x-C.target[i])),1.e-7);
 }
 for(let task of ['first','second','together','pull'])path(M.path(M.setup({task})));
 console.log(errors);
}
if(require.main===module)main();
module.exports={arc,path,errors};
