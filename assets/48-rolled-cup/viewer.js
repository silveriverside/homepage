'use strict';
// 观察台。工艺示意、自由运动及定形读数各用自己的时钟。
const CupView=((M,C,G,R,D)=>{
const {PI,sin,cos,abs,atan,acos,min,max,sqrt,hypot}=Math;
const {mix,part}=C,{add,sub,dot,mul,inc,middle}=G;
const {clip,rad}=M;
const alloy=['退火铜','亮银','黑铁','青铜','黄铜','陨铁','烧色'];
const bodies=['四壁同弯','四壁独立','直边弧壁','四面平板','圆锥'];
const models=['round','free','arc','pyramid','cone'];
const actions=['先撑开','同步','先弯壁','单撑'];
const colors=['#efaa76','#83c9c5','#ccb4f1','#afc9e6'];
const passes=['一','二','三'];
const ks=[1.85,2.2,2.45,2.65,2.865,3.1,3.3,3.45],yieldScales=[.7,1,1.35],speeds=[.5,1,1.5];
const challenges=[[.14,0],[.05,0],[0,0],[-.14,0],[0,.2],[.1,0]];
const pictureKeys='abcdef';
const timeline=['对折','再折','初轧','回轧','终轧','口沿','翻开','撑口'];
const titles=['成杯','叠层','辊间','展开','撑口','同形','再压','读图'];
const length=[23,15,7.5,12,10,11,8,0];
const starts=[1,.33,.49,.91,.78,1,1,0];
const defaults=[0,0,0,0,0,0,0,0];
const limits=[2,2,2,2,3,2,5,5];
const recipes=new Map();
function fixed(i){
 const t=C.tasks[i];
 if(!recipes.has(t))recipes.set(t,C.baseMotion(t));
 return recipes.get(t);
}
function params(key){
 const p=D.fits[key].p;
 if(key==='free')return p;
 const k=p[0],a=2*atan(1/k);
 const m=key==='cone'?0:p[1];
 const g=key==='pyramid'?0:key==='cone'?sqrt(PI*PI/4-a*a):p[2];
 const c=hypot(a,g),v=a*sin(c*.5)/c;
 const alpha=acos((1-2*v*v)**(.5*(1+m)));
 return [k,alpha/a,g,g,g,g,p[3]||0,p[4]||0];
}
function initialise(s){
 const {mode:m,choice:i}=s;
 let series;
 if(m===4){
   const d=M.setup({k:ks[s.scale],task:C.tasks[i]||'pull',yield_ratio:yieldScales[s.yield],rate:s.rate});
   series=[M.path(d)];
 }else if(m===5||m===6){
   series=[0,1,2].map(fixed);
   if(m===6)series=series.map(z=>C.replay(z,...challenges[i]));
 }else series=[fixed(m===0?i:0)];
 s.series=series;
 s.envelope=m>=4&&m<=6?envelope(series,m===6?[54,74,13]:[66,39,-24]):null;
 s.wall=series[0].d;
 s.label=titles[m];
 s.stops=breaks(s);
 s.frames=series[0].d.steps;
}
function breaks(s){
 const {mode:m,wall:d}=s;
 if(m<2)return C.times.map((a,i)=>[a,timeline[i]]);
 if(m===2)return [[0,'接近'],[.215,'咬入'],[.71,'送出'],[1]];
 if(m===3)return [[0,'翻开'],[.33,'分离'],[.65,'松手'],[1]];
 if(m===7)return [];
 return [0,d.pressing,d.off,d.free,d.end].map((a,i)=>[a/d.end,['施力','停留','卸载','松手'][i]]);
}
function construct(s,t){
 const {mode:m,series:q,choice:i}=s;
 const model=models[s.fit];
 const phase=m===2?mix(C.times[i+2],C.times[i+3],min(t,.99999999)):m===3?mix(C.times[6],1,t):t;
 const frame={phase,model,t,shots:[]};
 const object=(z,local=false,paper=false,free=null)=>{
    const a=C.sheet(z,phase,{local,paper,free,mounted:m===2});
    const opt={finish:s.finish,grid:s.grid?1:0};
    if(m===1){
       opt.finish=7;
       if(i===1){
          opt.explode=.139*part(t,.204,.238)*part(t,.585,.522);
          opt.noTools=true;
       }
       if(i===2)opt.grid=1;
    }
    if(paper){opt.finish=8;opt.depth=0}
    const f=paper?8:opt.finish;
    if(m===7)opt.depth=1;
    opt.illum=s.gain*[.775,.9,1.16,.94,.92,1.04,.98,.94,.96][f];
    frame.shots.push({a,opt,z,idx:frame.shots.length,paper});
 };
 if(m===7){
    frame.key=pictureKeys[i];
    frame.fit=D.fits[model].views[frame.key];
    frame.params=params(model);
    object(q[0],true,false,frame.params);
 }else if(m===3){
    if(i!==2)object(q[0],false,true);
    if(i!==1)object(q[0]);
 }else for(let z of q)object(z,m>=4);
 return frame;
}
// 在动作开始前用同一把尺定取景边界，三只杯子共用它。每帧各自适应画面会掩盖开口差。
function envelope(series,angle){
 const axes=R.basis(...angle);
 let l=0,r=0,b=0,t=0;
 for(let z of series){
   for(let i=0;i<=50;i++){
     const p=z.steps[Math.round(z.d.steps*i/50)],ray=C.curved(z.d,...p.q).ray;
     for(let j=0;j<4;j++)for(let u=0;u<=20;u++){
       const v=ray(j,.1*u-1),x=dot(v,axes[0]),y=dot(v,axes[1]);
       l=min(l,x);r=max(r,x);b=min(b,y);t=max(t,y);
     }
   }
 }
 const target=inc(inc(mul(axes[2],dot([0,0,series[0].d.k*.5],axes[2])),axes[0],.5*(r+l)),axes[1],.5*(t+b));
 return {w:r-l,h:t-b,target};
}
function layout(w,h,n,s){
 const compact=n>1&&w/h<1.12;
 if(compact&&n===2&&w<336){
    return [[0,0,w,Math.floor(h/2)],[0,Math.floor(h/2),w,h-Math.floor(h/2)]];
 }
 if(compact&&n===3){
    const k=Math.floor(h*.49),m=Math.floor(w/2);
    return [[0,0,w,k],[0,k,m,h-k],[m,k,w-m,h-k]];
 }
 return Array.from({length:n},(_,i)=>{
    const x=Math.floor(i*w/n);
    return [x,0,Math.floor((i+1)*w/n)-x,h];
 });
}
function purpose(s,frame,shot){
 const {mode:m,t}=s,{a,paper}=shot;
 if(m===7){
   const [y,e,r]=frame.fit.cam;
   return [y,e,r];
 }
 if(m===2)return [-79,11,-5];
 if(m===3)return [71,47,-14];
 if(m===4||m===6||m===5)return m===6?[54,74,13]:[66,39,-24];
 const f=frame.phase;
 const r=part(f,.025,.230),p=part(f,.517,.704),q=part(f,.65,.94);
 if(m===1&&s.choice===1)return [-72+125*p,43-19*r+16*p,-20*q];
 return [-47-27*r+145*p,53-27*r+18*p-17*q,3*(r-p)-31*q];
}
function fitBox(box,cam,m,mesh,viewWidth,viewHeight,aspect,dragging){
 const [right,U]=Rbasis(cam);
 function Rbasis(c){return R.basis(c.yaw,c.el,c.roll)}
 const vertices=mesh.v,stride=G.width;
 let lo=1.e9,hi=-lo,bot=lo,top=hi;
 for(let i=0;i<mesh.top*stride;i+=stride){
    if(vertices[i+11]>.5)break;
    let x=vertices[i],y=vertices[i+1],z=vertices[i+2];
    let u=x*right[0]+y*right[1]+z*right[2],v=x*U[0]+y*U[1]+z*U[2];
    lo=min(lo,u);hi=max(hi,u);bot=min(bot,v);top=max(top,v);
 }
 const w=hi-lo,h=top-bot;
 const span=max(h/viewHeight,w/(aspect*viewWidth),.56);
 const target=inc(inc(box,right,(lo+hi)*.5-dot(box,right)),U,(bot+top)*.5-dot(box,U));
 return {span,target,w,h};
}
function place(s,frame,shot,mesh){
 const {mode:m,embed,clean,focus,drag}=s;
 const {a,idx}=shot,[x,y,w,h]=shot.rect;
 const n=frame.shots.length,aspect=w/h,short=h<365;
 const box=middle(...mesh.extent,.5);
 const [yaw,elev,roll]=purpose(s,frame,shot);
 const cam={yaw:yaw+drag.x,el:elev+drag.y,roll,origin:box,shift:[0,0]};
 const baseH=clean?0:short?32:55;
 const top=clean?8:n===1?baseH:(y===0?baseH*.72:7);
 const bottom=(n>1?(short?37:64):0)+(clean?6:y+h<frame.H-.5?2:m===7&&embed?7:short?37:60);
 const zone=(1-(top+bottom)/h);
 cam.shift[1]=(top-bottom)/(2*h);
 if(m===7){
    // 相机零点跟随杯尖。把原图 200 × 148 窗口等比放在三维观察窗中央。
    const {cam:[,,,mag,cx,cy]}=frame.fit;
    const margin=frame.key==='c'?1.015:1;
    const hh=max(153/max(.42,zone),202/aspect)*margin;
    cam.height=hh*a.k/mag/drag.zoom;
    cam.shift[0]=(cx-100)/(hh*aspect);
    cam.shift[1]+=(cy-74)/hh;
    cam.origin=[0,0,0];
    const r=R.view({...cam,yaw,el:elev,roll,height:hh*a.k/mag},aspect);
    if(abs(drag.x)+abs(drag.y)>.01||drag.zoom!==1){
       const [xx,yy,zz]=r.basis3;
       cam.origin=inc(r.anchor,zz,dot(box,zz));
       cam.shift=[0,0];
    }
    return cam;
 }
 const bounds=fitBox(box,cam,m,mesh,.86,max(.39,zone*.916),aspect);
 const autoPose=s.autoPose&&abs(drag.x)+abs(drag.y)<.01;
 cam.origin=autoPose?bounds.target:box;
 if(m===2){
    const r=a.rollers;
    cam.origin=[r.C,0,0];
    cam.height=max(1.75,2.24/aspect);
 }else if(m===3){
    cam.height=max(3.45/max(.36,zone),3.47/aspect,bounds.span);
    cam.origin=middle(box,bounds.target,.67);
 }else if(s.envelope){
    const {w:wid,h:hei,target}=s.envelope;
    cam.height=frame.share?h/frame.share:max(hei/(.899*max(.23,zone)),wid/(.866*aspect),1.8);
    cam.origin=target;
 }else{
    const f=frame.phase;
    const unfold=part(f,.57,.73),mill=part(f,.169,.236)*part(f,.62,.505);
    const limit=2.85+.86*mill+.19*unfold;
    const req=max(limit/max(.63,zone),limit/aspect);
    const width=max(bounds.span,req*.845);
    cam.height=mix(width,max(req,3.47/aspect,3.2/max(zone,.54)),mill);
    if(m===1&&s.choice===1){
       const p=part(f,.165,.235)*part(f,.585,.54);
       cam.height=mix(cam.height,max(bounds.span*1.06,2.45/aspect,1.88/max(zone,.5)),p);
    }
    if(mill>0)cam.origin=middle(cam.origin,box,mill);
 }
 if(drag.center?.[idx])cam.origin=drag.center[idx];
 cam.height=(drag.fixed?.[idx]??cam.height)/drag.zoom;
 return cam;
}
function paint(s,engine){
 const canvas=engine.canvas,w=canvas.clientWidth,h=canvas.clientHeight;
 if(!w||!h)return;
 const ratio=s.pixel||min(devicePixelRatio||1,2,Math.max(1,1660/max(w,h)));
 const W=Math.round(w*ratio),H=Math.round(h*ratio);
 engine.viewport(W,H);
 const frame=construct(s,s.t);
 frame.W=w;frame.H=h;
 const n=frame.shots.length;
 const rects=layout(w,h,n,s);
 if(n===3&&s.envelope){
    const {w:spanX,h:spanY}=s.envelope;
    frame.share=min(...rects.map(([x,y,w,h])=>{
       const short=h<365;
       const top=s.clean?8:y===0?(short?32:55)*.72:7;
       const bottom=(short?37:64)+(s.clean?6:y+h<frame.H-.5?2:short?37:60);
       return min(.896*max(.23*h,h-top-bottom)/spanY,.873*w/spanX,h/1.75);
    }));
 }
 for(let shot of frame.shots){
    const e=shot.a;
    shot.rect=rects[shot.idx];
    let [x,y,a,b]=shot.rect;
    const X=Math.round(W*x/w),Y=Math.round(H*y/h),r=Math.round(W*(x+a)/w),bottom=Math.round(H*(y+b)/h);
    shot.opt.light=s.sun+(s.mode<2?mix(12,20,part(frame.phase,.54,.83)):20);
    if(s.mode===2)shot.opt.illum*=.76;
    shot.frame=engine.draw(e,m=>{
       shot.cam=place(s,frame,shot,m);
       return shot.cam;
    },shot.opt,[X,H-bottom,r-X,bottom-Y]);
 }
 return frame;
}
return {alloy,bodies,models,actions,colors,passes,ks,yieldScales,speeds,challenges,pictureKeys,timeline,titles,length,starts,defaults,limits,params,initialise,breaks,construct,paint,layout,place,fixed};
})(CupMechanics,CupShape,CupMesh,CupRenderer,CupData);
