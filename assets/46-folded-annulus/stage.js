'use strict';
(()=>{
const $=id=>document.getElementById(id);
const canvas=$('paper'),labels=$('mark'),ctx=labels.getContext('2d');
const {topics,model,coats,timing,convert,phase,crop}=RingStudy;
const {axis,add,sub,scale,dot,norm,clamp,rad}=PaperRoom;
const search=new URLSearchParams(location.search);
const val=(k,d)=>search.has(k)&&isFinite(+search.get(k))?+search.get(k):d;
const embed=val('embed',0)===1,film=val('film',0)===1;
const paused=val('paused',0)||film||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let room,error='',tracks=[],table=[],m=0,k=0,s=.65,live=false,seq=0,loaded=false;
let raf=0,old=0,lastMove=0,delay=0,spent=0,views=[],observations=[],readyAt=0;
let hidden=embed||film,coat=0,grid=false,trim=0,stress=false,profile=false;
let speed=1,zoom=1,sun=0,turn=0,tilt=0,pan=[0,0],pose=0;
let filmOpts=embed&&val('marks',0)?{marks:true,mask:true}:null,usable=null,dpi=1,W=0,H=0;
const playing='M8 6H12V22H8Z M16 6H20V22H16Z',still='M9 5L23 14 9 23Z';
const pad=t=>t.toFixed(3).replace(/0+$/,'').replace(/\.$/,'');
const elapsed=()=>convert(table,s);
const photo=()=>m===4&&!tilt&&!turn&&pose===0;
const range=(x,a,b)=>Number.isFinite(x)?Math.round(clamp(x,a,b)):a;
function fail(e){
  error=String(e.message||e);
  console.error(e);
  loaded=false;live=false;
  $('status').hidden=false;$('status').textContent=error;
}
function drawSoon(){
 if(!raf)raf=requestAnimationFrame(update);
}
function setLive(v,startNow=false){
   live=!!v;
   if(startNow||s>=1-1.e-7&&live)s=0;
   old=0;spent=0;delay=0;
   $('ico').setAttribute('d',live?playing:still);
   $('play').setAttribute('aria-label',live?'暂停':'从当前帧播放');
   drawSoon();
}
function toggle(){
   setLive(!live,!live&&Math.abs(elapsed()-topics[m].at[k])<1.e-6);
}
function go(value,hold=true){
   if(hold)setLive(false);
   s=clamp(value);drawSoon();
}
function time(t){
   go(convert(table,t,true));
}
function viewReset(){
   zoom=1;turn=tilt=sun=pose=0;pan=[0,0];syncTools();
}
function reset(){
   viewReset();time(topics[m].at[k]);
}
function showTools(id){
   for(let [name,control] of [['tools','layers'],['notes','read']]){
      let active=id===name&&$(name).hidden;
      $(name).hidden=!active;
      $(control).setAttribute('aria-expanded',String(active));
   }
}
function clean(v){
   hidden=!!v;
   $('hud').classList.toggle('hide',hidden);
   $('hud').inert=hidden;
   showTools();
   drawSoon();
}
function buttons(id,list,run,selected){
   $(id).replaceChildren(...list.map((v,j)=>{
      const b=document.createElement('button');b.textContent=v;b.className=j===selected?'on':'';
      b.onclick=()=>run(j);
      return b;
   }));
}
function syncTools(){
   $('light').value=sun;$('magnify').value=zoom*100;
   [...$('coats').children].forEach((b,i)=>{b.classList.toggle('on',coat===i);b.setAttribute('aria-pressed',coat===i)});
   [...$('guides').children].forEach((b,i)=>{
      let on=[trim>0,grid,stress,profile][i];
      b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);
   });
   $('hint').textContent=stress?'蓝色为局部面积缩小，红色为增大。色阶两端取 ±0.45%，未换算成材料应力。':'拖动旋转，滚轮或双指缩放。按住 Shift 拖动平移。双击恢复机位，H 键隐藏面板。';
}
function rebuildUi(){
 const topic=topics[m];
 document.title='纸环 · '+topic.name;
 $('chapter').textContent='0'+(m+1)+'　'+topic.name;
 $('explain').innerHTML='<b>'+topic.intro+'</b><p>'+topic.story.replace('右边这片','开缝那片')+'</p><p>'+topic.more+'</p><p>'+model+'</p><p>每一段按观察需要变速播放，t 是模型时间。空格键播放或暂停，方向键逐步查看。</p><p><a id="sheets" href="纸环-1比1纸样.pdf" download>下载 5 张原尺寸纸样和记录表 ↗</a>　A4 单面，选 100% 打印。</p>';
 $('variants').hidden=!topic.tabs.length;
 buttons('variants',topic.tabs,j=>select(m,j),k);
 for(let b of [...$('modes').children]){
    b.classList.toggle('on',+b.dataset.mode===m);b.setAttribute('aria-pressed',+b.dataset.mode===m);
 }
 $('ticks').replaceChildren(...table.map(([at,t,name])=>{
    const b=document.createElement('button');b.innerHTML='<span>'+name+'</span>';b.style.left=(at*100)+'%';
    b.setAttribute('aria-label',name+'，模型时间 '+pad(t));b.title=name+' · t = '+pad(t);
    b.onclick=()=>go(at);return b;
 }));
 syncTools();old=0;
}
async function select(mode,index=0,over={}){
 const ticket=++seq;
 loaded=false;setLive(false);showTools();error='';
 const mm=range(+mode,0,topics.length-1),topic=topics[mm],kk=range(+index,0,topic.cases.length-1);
 $('status').hidden=false;
 try{
    const all=await Promise.all(topic.cases[kk].map(key=>RingMotion.get(key)));
    if(ticket!==seq)return;
    tracks=all;m=mm;k=kk;
    table=timing(tracks[0].key);
    viewReset();
    trim=m===2?.93:0;grid=stress=profile=false;
    coat=m===4?3:0;
    s=convert(table,topic.at[k],true);
    rebuildUi();
    loaded=true;readyAt=performance.now();
    $('status').hidden=true;
    updateParams(over);
    drawSoon();
 }catch(e){if(ticket===seq)fail(e)}
}
function updateParams(o){
   if(o.s!==undefined)s=clamp(o.s);
   if(o.t!==undefined)s=convert(table,o.t,true);
   if(o.speed!==undefined)speed=clamp(o.speed,.05,4);
   if(o.zoom!==undefined)zoom=clamp(o.zoom,.45,12);
   if(o.sun!==undefined)sun=+o.sun;
   if(o.turn!==undefined)turn=+o.turn;
   if(o.tilt!==undefined)tilt=+o.tilt;
   if(o.pan!==undefined)pan=o.pan.slice();
   if(o.pose!==undefined)pose=range(o.pose,0,3);
   if(o.coat!==undefined)coat=range(o.coat,0,3);
   if(o.grid!==undefined)grid=!!o.grid;
   if(o.stress!==undefined)stress=!!o.stress;
   if(o.profile!==undefined)profile=!!o.profile;
   if(o.trim!==undefined)trim=clamp(o.trim);
   if(o.hide!==undefined)clean(o.hide);
   if(o.play!==undefined)setLive(o.play);
   if(o.film!==undefined)filmOpts=o.film;
   syncTools();drawSoon();
}
function resize(){
   W=canvas.clientWidth;H=canvas.clientHeight;
   const d=film?1:Math.min(room.low?1:2,window.devicePixelRatio||1,Math.sqrt((room.low?750000:3800000)/(W*H)));
   const w=Math.max(1,Math.round(W*d)),h=Math.max(1,Math.round(H*d));
   if(canvas.width!==w||canvas.height!==h){
      canvas.width=labels.width=w;canvas.height=labels.height=h;
   }
   dpi=w/W;ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,W,H);
}
function layout(){
   let top=hidden?0:Math.max($('variants').getBoundingClientRect().bottom,document.querySelector('header').getBoundingClientRect().bottom)+4;
   let bottom=hidden?H:$('dock').getBoundingClientRect().top-6;
   if(filmOpts?.safe){[top,bottom]=filmOpts.safe}
   const high=bottom-top;
   let stacked=tracks.length>1&&high>W*.76;
   let band=(profile||m===3)&&(!hidden||filmOpts?.marks);
   const chart=band?Math.min(104,high*.22):0;
   const pts=[],part=tracks.length;
   const mid=Math.round((top+bottom)*.5);
   for(let i=0;i<part;i++){
      const left=stacked?0:Math.round(W*i/part),right=stacked?W:Math.round(W*(i+1)/part);
      const y=stacked&&i===1?mid:0,z=stacked&&i===0?mid:H;
      let a=stacked&&i===1?mid:top,b=stacked&&i===0?mid:bottom;
      const title=part>1&&(!hidden||filmOpts?.marks)?Math.min(33,Math.max(18,(b-a)*.125)):0;
      pts.push({i,left,top:a,right,bottom:b,w:right-left,h:b-a,head:title,chart,
                y,z,cx:(right+left)*.5,cy:(a+b+title-chart)*.5,free:b-a-title-chart});
   }
   return {pts,stacked,top,bottom,high};
}

function fitted(data,box,key,t){
 let {w,h,left,right,cy,y,z,free,cx}=box;
 let {X,meta,r}=data;
 let roll=0,lens=.066,yaw=176.784,pitch=12,flip=-1;
 const pair=tracks.length>1;
 const seam=key==='push'||key==='pull';
 const closed=key==='closed',open=key==='cut';
 if(closed||open){yaw=closed?176.784:75;pitch=18;roll=closed?1.9:0}
 if(m===3){pitch=13;yaw=167}
 if(m===0){roll=1.906;pitch=free>w*.87?24:10.9}
 if(m===4){roll=1.90564845;yaw=176.784035;pitch=4.71572;lens=.065940624}
 if(seam){flip=1;pitch=26;yaw=90;lens=.025}
 if(pose===1){pitch=89.9;yaw=seam?90:180;roll=0;lens=0}
 if(pose===2){pitch=2;yaw=seam?90:180;roll=0;lens=0}
 if(pose===3){pitch=31;roll=0;yaw+=83}
 pitch=clamp(pitch+tilt,-89.99,89.99);yaw+=turn;
 const light=seam||open?32:80;
 const l=filmOpts?.camera;
 if(l){
   pitch=l.pitch??pitch;yaw=l.yaw??yaw;roll=l.roll??roll;lens=l.lens??lens;flip=l.flip??flip;
 }
 let center=[0,0,0],safeW=clamp(w/(W<590?.913:pair?.846:.827),w,2*w);
 let span=2.15*safeW/w;
 if(seam){
    const j=meta.folds[0],n=meta.radii.length;
    let a=PaperRoom.get(X,j),b=PaperRoom.get(X,meta.n*n+j);
    const distance=norm(sub(a,b));
    center=scale(add(a,b),.5);center[2]*=flip;
    center[0]+=.22*(1.-.5*distance)*distance*distance;
    span=.49+distance*1.025;
 }
 if(filmOpts?.center)center=filmOpts.center;
 const basis=axis(yaw,pitch,roll);
 // 边界只决定取景。纸始终使用实际的三维位置。
 let lo=1.e9,hi=-1.e9,xmin=1.e9,xmax=-1.e9;
 for(let i=0;i<X.length;i+=3){
    const q=[X[i]-center[0],X[i+1]-center[1],X[i+2]*flip-center[2]];
    const div=1.-lens*dot(q,basis[2]),a=dot(q,basis[0])/div,b=dot(q,basis[1])/div;
    lo=Math.min(lo,b);hi=Math.max(hi,b);xmin=Math.min(xmin,a);xmax=Math.max(xmax,a);
 }
 span=Math.max(span,(seam?.082+span*.16:hi-lo)*w/Math.max(1,free*.85));
 if(m===1)span=Math.max(span,.915*w/Math.max(1,free*.87));
 if(m===3)span=Math.max(span,.82*w/Math.max(1,free*.85));
 if(m===4)span=Math.max((W<640?2.31:2.57),.89*w/Math.max(1,free*.90));
 // 隔开片缘和控件。局部放大与平移仍可超出画面。
 span=(filmOpts?.span||span)/zoom;
 let move=seam?[0,0]:[-.5*(xmin+xmax),.5*(lo+hi)];
 if(m===4)move=[.158214/380.23488,-8/380.23488];
 let tx=pan[0]*w+move[0]*w/span;
 let ty=pan[1]*box.h+move[1]*w/span;
 const shift=[2*tx/w,1-2*(cy+ty-y)/(z-y)];
 const rect=[Math.round(left*dpi),Math.round(y*dpi),Math.round(right*dpi)-Math.round(left*dpi),Math.round(z*dpi)-Math.round(y*dpi)];
 let o={...coats[coat],yaw,pitch,roll,flip,lens,center,span,shift,rect,grid,stress,
        sun:(l?.sun??light)+sun,alt:l?.alt??(seam?48:56),trim,crease:clamp(r[1]/40),thick:seam?.00083:.0011};
 if((seam||zoom>1.05||pan[0]||pan[1])&&(!hidden||filmOpts?.mask)){
     const a=box.top+box.head,b=box.bottom,g=clamp((b-a)*.14,18,80);
     o.frame=[canvas.height-b*dpi,canvas.height-(b-g)*dpi,canvas.height-(a+g)*dpi,canvas.height-a*dpi];
 }
 if(film||filmOpts?.quality!=null)o.quality=filmOpts?.quality??1;
 const scene=room.draw(meta,X,o);
 const project=p=>scene.view(p).map(v=>v/dpi);
 const pixel=(x,y)=>[cx+tx+(x-502.658214)*w/(span*380.23488),cy+ty+(y-155.732624)*w/(span*380.23488)];
 return {key,t,box,o,project,pixel,...data,...scene};
}
function textAt(str,x,y,col='#e1ebef',size=12,align='left',font='sans-serif'){
 ctx.font=size+'px '+font;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=col;ctx.fillText(str,x,y);
}
function line(a,b,col,w=1){
 ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();
}
function dotAt(p,color,r=3,fill=true){
 ctx.beginPath();ctx.arc(p[0],p[1],r,0,Math.PI*2);ctx.fillStyle=ctx.strokeStyle=color;ctx.lineWidth=1.3;
 if(fill)ctx.fill();else ctx.stroke();
}
function heights(view){
   let pts=view.m.ridges.map(j=>view.s.a[j]);
   const ctr=scale(pts.reduce((p,q)=>add(p,q),[0,0,0]),1/pts.length);
   const a=pts.map(p=>sub(p,ctr));
   // 三维协方差的最小特征向量。用 Jacobi 旋转去掉两两耦合。
   const A=[0,1,2].map(i=>[0,1,2].map(j=>a.reduce((v,q)=>v+q[i]*q[j],0)));
   const U=[[1,0,0],[0,1,0],[0,0,1]];
   for(let step=0;step<14;step++){
      let u=0,v=1;
      if(Math.abs(A[0][2])>Math.abs(A[u][v]))v=2;
      if(Math.abs(A[1][2])>Math.abs(A[u][v])){u=1;v=2}
      if(Math.abs(A[u][v])<1e-12)break;
      let theta=Math.atan2(2*A[u][v],A[u][u]-A[v][v])*.5;
      let c=Math.cos(theta),s=Math.sin(theta);
      const rotate=x=>{let a=x[u],b=x[v];x[u]=c*a+s*b;x[v]=c*b-s*a};
      for(let j=0;j<3;j++){rotate(A[j]);rotate(U[j])}
      for(let j=0;j<3;j++){
        const a=A[u][j],b=A[v][j];A[u][j]=c*a+s*b;A[v][j]=c*b-s*a;
      }
   }
   let ind=0;for(let i of [1,2])if(A[i][i]<A[ind][ind])ind=i;
   const z=U.map(q=>q[ind]*(U[2][ind]<0?-1:1));
   return a.map(p=>dot(p,z));
}
function curve(view){
   const {box,meta,project,s:t,m:b,r}=view;
   const z=heights(view),closed=meta.gap==null;
   if(closed)z.push(z[0]);
   const {w,left,right,chart,bottom}=box;
   const size=Math.min(790,w*.85);
   const x0=(right+left-size)*.5,y0=bottom-chart*.48,hh=Math.max(1,chart*.34);
   const dist=Math.max(.055,...z.map(Math.abs))*1.11;
   const point=i=>[x0+size*i/(z.length-1),y0-hh*z[i]/dist];
   line([x0,y0],[x0+size,y0],'#bcddff55');
   for(let i=0;i<=4;i++)line([x0+size*i/4,y0-hh],[x0+size*i/4,y0+hh],'#bcddff17');
   ctx.beginPath();
   for(let i=0;i<z.length;i++)ctx[i?'lineTo':'moveTo'](...point(i));
   ctx.strokeStyle='#edc38a';ctx.lineWidth=1.55;ctx.stroke();
   let max=0,min=0;
   for(let j=0;j<z.length;j++){if(z[j]>z[max])max=j;if(z[j]<z[min])min=j}
   if(r[5]>.003)for(let i of [max,min]){
     const color=i===max?'#ffe3a3':'#78d3da';
     let p=project(t.a[b.ridges[i]]);
     dotAt(point(i),color,3);
     dotAt(p,'#172f3c',5);dotAt(p,color,3);
   }
   if(size>380&&chart>49){
      textAt('+'+dist.toFixed(2)+' R',x0-10,y0-hh,'#cedbde',12,'right','Georgia');
      textAt('−'+dist.toFixed(2)+' R',x0-10,y0+hh,'#cedbde',12,'right','Georgia');
      textAt('起点',x0+size+10,y0,'#c2d0d9',11);
   }
}

function photoDots(v){
 const {pixel,box}=v;
 const header=box.top+Math.max(14,box.h*.074),radius=W<700?2.3:3.45;
 const col=['#ffd497','#93f1eb','#fff'];
 let txt=photo()&&Math.abs(v.t-3.25)<.00001;
 if(k===3)return;
 if(!txt){
   textAt('回到「保持」与原机位可对照轮廓',box.cx,header,'#fffae7',12,'center');return;
 }
 const small=box.h<245;
 if(!small){
   const legend=['拟合','留出','内孔'];
   for(let i=0;i<3;i++){
      let x=box.cx+(i-1)*74;
      dotAt([x-20,header],col[i],3,false);
      textAt(legend[i],x-10,header,col[i],12);
   }
 }
 for(let row of crop){
    const x=row[0],fit=!!row[5];
    for(let y=1;y<=4;y++){
       if((y<3&&k===2)||(y>=3&&k===1))continue;
       let b=row[y+5];
       if(!row[y])continue;
       const p=pixel(x,row[y]),q=pixel(x,b);
       const hue=y>2?col[2]:fit?col[0]:col[1];
       line(p,q,'#11161f',1.7);line(p,q,hue,.9);
       line([q[0]-radius,q[1]],[q[0]+radius,q[1]],'#27334a',1.5);
       dotAt(p,'#233145',radius+.75,false);dotAt(p,hue,radius,false);
    }
 }
 if(k!==1){
   const p=pixel(560,242);
   dotAt(p,'#f8b97c',radius+4,false);
   if(!small&&zoom<1.55){
      let x=p[0]+Math.min(72,box.w*.10),y=p[1]+Math.min(75,box.h*.12);
      line([p[0]+3,p[1]+6],[x,y],'#ffcf8f');
      if(x+80>box.right)x=box.right-88;
      textAt('约 5 像素',x+5,y,'#ffdeb0',12);
   }
 }
}
function overlay(v){
 const {key,box:b,r}=v;
 ctx.save();
 ctx.beginPath();ctx.rect(b.left,b.y,b.w,b.z-b.y);ctx.clip();
 const small=b.w<460;
 if(b.head){
    let title=({closed:'整环',cut:'剪去 1.6°',push:'金端向上',pull:'金端向下'})[key];
    textAt(title,b.cx,b.top+b.head/2,'#f5dfb3',small?13:15,'center');
 }
 if(b.chart)curve(v);
 if(m===4)photoDots(v);
 if(m===2){
    const a=v.s.a[v.m.ridges[0]],end=v.s.a[v.m.ridges[v.m.ridges.length-1]];
    for(let [a0,j] of [[a,0],[end,1]]){
       let q=v.project(a0);
       let pos=Math.sign(a0[2]-(j?a:end)[2])||1;
       const order=j?v.m.N-v.m.m:0;
       const coords=Array.from({length:v.m.m},(_,l)=>v.project(v.s.a[order+l])[1]);
       let low=pos>0?Math.min(...coords)-16:Math.max(...coords)+16;
       low=clamp(low,b.top+b.head+17,b.bottom-17);
       let x=q[0]+(j?-1:1)*Math.min(22,b.w*.074);
       const c=j?'#97e8ee':'#f4c07e';
       if(q[0]>b.left+6&&q[0]<b.right-6&&q[1]>b.top+b.head+14&&q[1]<b.bottom-14){
           line(q,[x,low],'#172536a6',2.25);line(q,[x,low],c);
           dotAt(q,'#203340',4);
           dotAt(q,c,2.7);
           if(b.free>136&&low-pos*11>b.top+b.head&&low-pos*11<b.bottom)textAt(j?'青':'金',x,low-pos*11,c,12,'center');
       }
    }
 }
 ctx.restore();
}
function notice(t){
 const topic=topics[m],frame=views[0],r=frame.r;
 const angle=d=>d.toFixed(1)+'°',dz=v=>v.toFixed(3)+'<em>R</em>';
 let headline=topic.intro,body=topic.deck;
 const stat=(label,value)=>'<div><b>'+value+'</b>'+label+'</div>';
 let stats=stat('实际平均折角',angle(r[1]))+stat('折痕高差',dz(r[5]))+stat('模型时间',pad(t));
 if(m===0){
    if(t<.02){headline='先在纸上，留一道圆';body='折痕两侧各留出半径的 7%。按播放开始施力。'}
    else if(r[4]<.01&&t<2.4){headline='折角先变，纸环还很平'}
    else if(t<2.4){headline='折痕也离开了平面'}
    else if(t<=3.25){headline='纸环弯成了马鞍';body='工具角 '+angle(r[11])+'，折痕各处为 '+angle(r[2])+' 至 '+angle(r[3])+'。'}
    else{headline='松开，仍留下一道折';body='工具刚度逐渐归零，纸沿着留下的折角回弹。'}
 }else if(m===1){
   const a=views[0],b=views[1];
   const fixed=Math.abs(t-3.25)<.0001;
   if(t<3.25-.0001){headline='剪开之后，多余的纸往哪里去';body='用不同的工具角，把两片纸折到同一角度。'}
   if(fixed){headline=W<670?'同角时，高差约为 23 倍':'折到 76°，整环高差约为开缝的 23 倍';body='沿折痕测量到拟合平面的距离，再取最高和最低点之差。'}
   if(t>3.25+.0001){headline='松手后，两个折角逐渐分开';body='比较的起点是相同折角。回弹后，这个条件已改变。'}
   if(b)stats=stat('整环 · '+angle(a.r[1]),dz(a.r[5]))+stat('开缝 · '+angle(b.r[1]),dz(b.r[5]))+stat('模型时间',pad(t));
 }else if(m===2){
   const d=frame.s.a[frame.m.ridges[0]][2]-frame.s.a[frame.m.ridges[frame.m.ridges.length-1]][2];
   headline=t<.64?'相向靠近，先在高低上错开':t<2.18125?'两头换位，还没有相触':t<3?'纸端开始间歇地相触':t<3.5?'撤力时，搭接处又挤了一下':'松手后，纸端依然搭着';
   if(Math.abs(t-.64)<.004)headline='先错开，随后才相触';
   body='比较金、青两端的竖向间距。法向力取当前已完成的计算步。';
   stats=stat('端点竖向差',dz(Math.abs(d)))+stat('法向力标量和',r[20].toFixed(3))+stat('模型时间',pad(t));
 }else if(m===3){
   const h=r.slice(7,11);
   const current=2+h.indexOf(Math.max(...h));
   const kind=['快折','中速','慢折',W<690?'交错网格':'快折 · 交错网格'][k];
   const near=r[4]<.01;
   headline=kind+'　'+(near?'起伏还很小':({2:'两波成分较强',3:'三波暂时占先',4:'四波只领先一点',5:'五波成分较强'})[current]);
   body='金线沿折痕展开，纵向自动缩放。幅值以半径为单位。';
   stats=[2,3,4].map((n,j)=>stat(n+' 波',h[j].toFixed(3))).join('');
 }else{
   if(!photo()||Math.abs(t-3.25)>.00001)headline='换个角度看同一张纸';
   else{
      stats=stat('留出外缘','2.03<em>px</em>')+stat('内孔','3.42<em>px</em>')+stat('平均折角',angle(r[1]));
      if(k===3){headline='低机位下，一圈纸投出两个孔';body='纸环投影宽 757 像素时的平均绝对差。'}
      if(k===1)headline='留出一半外缘，回头再核对';
   }
 }
 const put=(id,txt)=>{if($(id).innerHTML!==txt)$(id).innerHTML=txt};
 put('headline',headline);put('byline',body);put('stat',stats);
 put('phase',phase(frame.meta,t)+'　·　t '+pad(t)+'　分段慢放');
 $('speed').textContent=speed+'×';
 $('scrub').value=s*100000;
 $('scrub').setAttribute('aria-valuetext',phase(frame.meta,t)+' '+pad(t));
 $('ink').style.width=s*100+'%';
 let idx=0;
 table.forEach(([x],j)=>{if(x<=s+.00001)idx=j});
 [...$('ticks').children].forEach((b,i)=>b.classList.toggle('on',idx===i));
}

function render(){
 if(!room||!loaded||!canvas.clientWidth||!canvas.clientHeight)return;
 resize();
 const t=elapsed();
 const samples=tracks.map(d=>d.sample(t));
 const draw=()=>{
    usable=layout();
    views=samples.map((d,i)=>fitted(d,usable.pts[i],tracks[i].key,t));
    if(!hidden||filmOpts?.marks){
       if(views.length>1){
          const {pts,stacked,top,bottom}=usable;
          const b=pts[0];
          if(m===2&&!stacked)line([b.right,top+5],[b.right,bottom],'#152837',10);
          if(stacked)line([W*.08,b.z],[W*.92,b.z],'#cddee633');
          else line([b.right,top+13],[b.right,bottom-9],'#cddee62e');
       }
       for(const v of views)overlay(v);
    }
 };
 const before=$('dock').offsetHeight;
 draw();
 if(!hidden){
    notice(t);
    if(before!==$('dock').offsetHeight){ctx.clearRect(0,0,W,H);draw()}
 }
}
function update(now){
 raf=0;
 if(!loaded||document.hidden&&!film)return;
 try{
   if(live){
     const dt=old?Math.min(.075,(now-old)/1000):0;
     old=now;
     if(s>=1&&delay<=0){
       spent+=dt;
       if(spent>1.95){s=0;spent=0}
     }else if(delay>0){
       delay-=dt;
       if(delay<=0)s=0;
     }else s=Math.min(1,s+dt*speed/(m===2?18:m===3?15:14));
   }
   render();
   if(live)drawSoon();
 }catch(e){fail(e)}
}
function state(){
  return {ready:loaded,error,mode:m,index:k,keys:tracks.map(q=>q.key),s,t:table.length?elapsed():0,live,speed,hidden,
          zoom,turn,tilt,pan,pose,grid,trim,stress,profile,coat,sun,gl:room?.graphics,low:room?.low,
          title:$('headline').textContent,views:views.map(v=>({r:v.r,span:v.o.span,head:v.box.head,box:v.box,
             h:heights(v),points:v.m.ridges.map(j=>v.project(v.s.a[j]).slice(0,2))}))};
}
let pointers=new Map(),startPoint=null,gesture=null;
function interaction(){
 const getPair=()=>[...pointers.values()];
 const info=()=>{
   const [a,b]=getPair();
   return {gap:Math.hypot(b.x-a.x,b.y-a.y),x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,zoom,pan:pan.slice()};
 };
 canvas.addEventListener('pointerdown',e=>{
    if(!loaded)return;
    if(!$('tools').hidden||!$('notes').hidden){showTools();return}
    const x=e.clientX,y=e.clientY;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x,y});
    if(pointers.size===1)startPoint={x,y,turn,tilt,pan:pan.slice(),moving:false,grid:e.shiftKey||e.button===2};
    else if(pointers.size===2){gesture=info();startPoint=null}
 });
 canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>=2&&gesture){
       const q=info();
       zoom=clamp(gesture.zoom*q.gap/Math.max(1,gesture.gap),.65,3.5);
       pan=[gesture.pan[0]+(q.x-gesture.x)/W,gesture.pan[1]+(q.y-gesture.y)/H];
    }else if(startPoint){
       const a=startPoint,dx=e.clientX-a.x,dy=e.clientY-a.y;
       if(Math.abs(dx)+Math.abs(dy)>4)a.moving=true;
       if(!a.moving)return;
       const w=usable?.pts[0].w||W,h=usable?.pts[0].h||H;
       if(a.grid)pan=[a.pan[0]+dx/w,a.pan[1]+dy/h];
       else{turn=a.turn-dx*210/w;tilt=clamp(a.tilt+dy*130/h,-178,102)}
    }
    syncTools();drawSoon();
 });
 const end=e=>{
   if(!pointers.has(e.pointerId))return;
   pointers.delete(e.pointerId);
   if(!pointers.size&&startPoint&&!startPoint.moving&&e.type==='pointerup'){
       if(embed)toggle();
       else if(hidden)clean(false);
       else if(e.detail!==2&&e.pointerType==='touch'&&performance.now()-lastMove<290)viewReset();
       lastMove=performance.now();drawSoon();
   }
   startPoint=null;gesture=null;
 };
 for(let type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,end);
 canvas.addEventListener('dblclick',()=>{viewReset();drawSoon()});
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('wheel',e=>{
    e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),.65,3.5);syncTools();drawSoon();
 },{passive:false});
 $('play').onclick=toggle;
 $('scrub').oninput=e=>go(e.target.value/100000);
 $('speed').onclick=()=>{speed=({1:.5,.5:.25,.25:2,2:1})[speed]||1;drawSoon()};
 $('home').onclick=reset;
 $('clean').onclick=()=>clean(true);
 $('layers').onclick=()=>showTools('tools');
 $('read').onclick=()=>showTools('notes');
 $('light').oninput=e=>{sun=+e.target.value;drawSoon()};
 $('magnify').oninput=e=>{zoom=+e.target.value/100;drawSoon()};
 $('angle').onclick=()=>{pose=(pose+1)%4;turn=tilt=0;zoom=1;pan=[0,0];syncTools();drawSoon()};
 for(let b of document.querySelectorAll('[data-mode]'))b.onclick=()=>select(+b.dataset.mode);
 for(let b of document.querySelectorAll('[data-close]'))b.onclick=()=>showTools();
 buttons('coats',coats.map(q=>q.name),i=>{coat=i;syncTools();drawSoon()});
 buttons('guides',['折痕','网格','面积','高低'],i=>{
    if(i===0)trim=+!trim;
    if(i===1)grid=!grid;
    if(i===2)stress=!stress;
    if(i===3)profile=!profile;
    syncTools();drawSoon();
 });
 window.addEventListener('keydown',e=>{
    if(!loaded||e.ctrlKey||e.metaKey||e.altKey)return;
    const key=e.key.toLowerCase();
    if(key==='escape'){showTools();if(!embed&&hidden)clean(false);return}
    if(e.target.tagName==='INPUT'&&e.target.id!=='scrub')return;
    if(key===' '){e.preventDefault();toggle()}
    if(key==='arrowleft'||key==='arrowright'){
       e.preventDefault();let dt=(key==='arrowleft'?-1:1)*(e.shiftKey?20:1)/tracks[0].rate;
       time(elapsed()+dt);
    }
    if(key==='r')reset();
    if(key==='h'&&!embed)clean(!hidden);
    if(key==='l'&&!hidden)showTools('tools');
    if(key==='i'&&!hidden)showTools('notes');
    if(key==='v')$('angle').click();
    if(key>='1'&&key<='5'&&key.length===1)select(+key-1);
 });
 window.addEventListener('resize',drawSoon);
 document.addEventListener('visibilitychange',()=>{old=0;drawSoon()});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setLive(false);$('status').hidden=false});
 canvas.addEventListener('webglcontextrestored',()=>{room=PaperRoom.create(canvas,film);$('status').hidden=true;drawSoon()});
}
async function set(params={}){
 if(params.mode!==undefined&&+params.mode!==m||params.index!==undefined&&+params.index!==k||!loaded){
    await select(params.mode??m,params.index??0,params);
 }else updateParams(params);
 if(raf){cancelAnimationFrame(raf);raf=0}
 render();if(live)drawSoon();
}
window.__foldedAnnulus={get ready(){return loaded&&views.length>0},set,seek:t=>set({t,play:false}),state,
 snapshot:()=>{render();return canvas.toDataURL('image/jpeg',.96)},
 get views(){return views},get room(){return room},get tracks(){return tracks},get hud(){return labels}};
(async()=>{
 try{
    room=PaperRoom.create(canvas,film);interaction();clean(hidden);
    await select(val('mode',0),val('case',0),{
       ...(search.has('t')?{t:val('t',0)}:{}),
       ...(search.has('coat')?{coat:val('coat',0)}:{}),
       ...(search.has('pose')?{pose:val('pose',0)}:{}),
       ...(search.has('s')?{s:val('s',0)}:{})
    });
    if(!loaded)return;
    render();
    if(!paused&&(!search.has('t')&&!search.has('s'))&&m===0){
        setLive(true);delay=2.9;
    }
 }catch(e){fail(e)}
})();
})();
