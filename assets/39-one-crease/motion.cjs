'use strict';
const {abs,min,max,round,floor,sqrt,dot,scale,sub,add,PI,rad,limit,mix,smooth,clip01,arr,invariant,prepare,motion,openHalf,ray,outlineArea,integra,log}=require('./paper.cjs');
// 导向松手。正负 q 为同一路径在支座两侧的镜像，固定转折点与两根折线的角平分面。
function reversePose(g,q){
 const z=openHalf(g,abs(q));
 if(q>=0)return z;
 const turnOver=v=>[v[0],v[1],-v[2]],back=v=>[-v[0],-v[1],v[2]];
 for(let h of [z.plus,z.minus]){
    for(let key of ['U0','U1','T0','T1'])h[key]=turnOver(h[key]);
    h.A=-h.A;
    for(let e of h.segments){
       e.k=-e.k;e.U=turnOver(e.U);e.T=turnOver(e.T);e.N=back(e.N);
       e.axis=back(e.axis);e.dist=-e.dist;e.E=turnOver(e.E);
    }
 }
 z.beta=-z.beta;z.alpha=z.alpha.map(x=>-x);
 return z;
}
function metricTable(g,n=160,spatial=1,core=.00625){
 const end=motion(g,1),grid=integra(g,end,spatial);
 const energies=[end.plus,end.minus].map((h,j)=>{
    return h.segments.reduce((v,a,i)=>{
       const {W,J}=grid[j][i];
       return v+.5*a.k*a.k*(J-W*log(core));
    },0);
 });
 const lengths=g.reach.map(e=>e.R-core);
 const area=outlineArea(g);
 function sample(q){
    let z=openHalf(g,q);
    const values=[z.plus.A/g.amps[0],z.minus.A/g.amps[1],...z.alpha];
    const pos=[];
    for(let [j,h]of [z.plus,z.minus].entries())for(let e of grid[j]){
       for(let t of e.Q){
          const u=ray(h,t.s).u,w=sqrt(t.mass);
          pos.push(w*u[0],w*u[1],w*u[2]);
       }
    }
    return {values,pos};
 }
 const diff=[[-25,48,-36,16,-3],[-3,-10,18,-6,1],[1,-8,0,8,-1]];
 let running=[],out=[],roots=[];
 for(let j=0;j<=n;j++){
    const {values,pos}=sample(j/n);
    out.push(values);
    running.push(pos);
    if(running.length<5)continue;
    function mass(i){
       let c=diff[min(i,4-i)],R=0;
       for(let k=0;k<pos.length;k++){
          let s=0;
          for(let m=0;m<5;m++)s+=c[i>2?4-m:m]*running[m][k];
          R+=s*s;
       }
       roots.push(sqrt(R)*n/12);
    }
    if(j===4){mass(0);mass(1)}
    mass(2);
    if(j===n){mass(3);mass(4)}
    running.shift();
 }
 // 沿惯量弧长积分。端点为奇函数镜像的中心，速度模长为偶函数。
 let D=[0];
 for(let i=0;i<n;i++){
    const x=i===0?roots[1]:roots[i-1],y=i===n-1?4*roots[n]-6*roots[n-1]+4*roots[n-2]-roots[n-3]:roots[i+2];
    D.push(D[i]+(13*(roots[i]+roots[i+1])-x-y)/(24*n));
 }
 return {n,core,area,energies,lengths,items:out.map((r,i)=>[D[i],...r])};
}
// 表上 q 对称，x 是沿约束路径的质量弧长。能量、q 和分项均作三次 Hermite 插值。
function releaseSurface(map,{sheet=0,crease=0,rest=null,flex=.01,hinge=.12}={}){
 const {items,n,lengths,energies}=map,mid=n,last=n*2,final=items[n];
 const rows=arr(2*n+1,j=>{
    const i=abs(j-mid),a=j>=mid?1:-1,v=items[i];
    let E=0,F=0;
    for(let k=0;k<2;k++){
       E+=flex*energies[k]*(a*v[1+k]-sheet)**2;
       F+=hinge*.5*lengths[k]*(a*v[3+k]-(rest?rest[k]*rad:crease*final[3+k]))**2;
    }
    return [a*v[0],(j-mid)/n,E+F,E];
 });
 const gradients=arr(rows.length,j=>{
    let c=rows[j];
    // 四点非均匀 Lagrange 导数
    let start=limit(j-1,0,last-3),dv=[1,0,0,0];
    for(let m=start;m<=start+3;m++){
       if(m===j)continue;
       let f=1/(rows[m][0]-c[0]);
       for(let a=start;a<=start+3;a++)if(a!==m&&a!==j)f*=(c[0]-rows[a][0])/(rows[m][0]-rows[a][0]);
       for(let k=1;k<4;k++)dv[k]+=f*(rows[m][k]-c[k]);
    }
    return dv;
 });
 function evalU(x){
    const bound=items[n][0],u=limit(x,-bound,bound);
    let lo=0,hi=2*n;
    while(hi-lo>1){
       let m=(lo+hi)>>1;
       if(rows[m][0]>u)hi=m;else lo=m;
    }
    const v=rows[lo],w=rows[hi],p=gradients[lo],q=gradients[hi],h=w[0]-v[0],a=(u-v[0])/h;
    const b=a*(1-a),s=smooth(a),o=b*h;
    const G=k=>v[k]+(w[k]-v[k])*s+o*((1-a)*p[k]-a*q[k]);
    const force=(v[2]-w[2])*6*b/h-(3*a*a-4*a+1)*p[2]-(3*a*a-2*a)*q[2];
    return {q:G(1),U:G(2),Eb:G(3),force};
 }
 return {rows,gradients,maxX:items[n][0],evalU};
}
function releaseMovie(map,opt={},hz=240,duration=6,output=80){
 const law=releaseSurface(map,opt),drag=opt.drag??1.6,rate=hz/output,h=1/hz;
 invariant(Number.isInteger(rate)&&rate>0,'回放率应当整除步频');
 let x=law.maxX,v=0,work=0,bound=0,over=0,peak=0;
 let E0=law.evalU(x).U,shots=[];
 const deriv=(x,v)=>{over=max(over,abs(x)-law.maxX);return [v,law.evalU(x).force-drag*v,drag*v*v]};
 for(let step=0;step<=round(duration*hz);step++){
    const t=step*h,m=law.evalU(x),T=.5*v*v;
    over=max(over,abs(x)-law.maxX);
    peak=max(peak,T);bound=max(bound,abs(T+m.U+work-E0));
    if(step%rate===0)shots.push({t,x,v,q:m.q,U:m.U,Eb:m.Eb,Ek:T,loss:work});
    let a=deriv(x,v),b=deriv(x+a[0]*.5*h,v+a[1]*.5*h),c=deriv(x+b[0]*.5*h,v+b[1]*.5*h),d=deriv(x+c[0]*h,v+c[1]*h);
    x+=h*(a[0]+2*b[0]+2*c[0]+d[0])/6;v+=h*(a[1]+2*b[1]+2*c[1]+d[1])/6;
    work+=h*(a[2]+2*b[2]+2*c[2]+d[2])/6;
 }
 return {shots,peak,E0,bound,over,hz,output,duration,law};
}
// 面与折痕的自然状态分别给定，均未对实测纸种校准。
const laws=[
 {name:'弹性',sheet:0,crease:0},
 {name:'只留折痕',sheet:0,crease:.76},
 {name:'只留面弯',sheet:.76,crease:0},
 {name:'两处都留',sheet:.76,crease:.76}
];
const paired={drag:1.85,crease:.76,rest:[33.46,33.46]};
function clipAt(result,t){
 const {shots,output,duration}=result;
 const x=limit(t,0,duration)*output,i=min(shots.length-2,floor(x)),w=x-i;
 const a=shots[i],b=shots[i+1];
 const pos=mix(a.x,b.x,smooth(w))+w*(1-w)*((1-w)*a.v-w*b.v)/output;
 const z=result.law.evalU(pos);
 const v=mix(a.v,b.v,w);
 return {x:pos,t:clip01(t/duration)*duration,v,Ek:.5*v*v,loss:mix(a.loss,b.loss,w),...z};
}

module.exports={reversePose,metricTable,releaseSurface,releaseMovie,laws,paired,clipAt};
