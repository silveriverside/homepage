'use strict';
(()=>{
const $=id=>document.getElementById(id);
const canvas=$('surface'),overlay=$('overlay'),ctx=overlay.getContext('2d');
const {catalog,surfaces,swatch,schedule,scaleTime,fmt,at}=Study;
const {clamp,rad}=FoldRoom;
const search=new URLSearchParams(location.search);
const val=(key,d)=>search.has(key)&&Number.isFinite(+search.get(key))?+search.get(key):d;
const embed=val('embed',0)===1,film=val('film',0)===1;
const pause=film||val('paused',0)===1||matchMedia('(prefers-reduced-motion: reduce)').matches;
const range=(x,a,b)=>Number.isFinite(+x)?Math.round(clamp(+x,a,b)):a;
let duration=6.9,segment=32;
let room,tracks=[],views=[],table=[],boxes=[],sample=[],ready=false,rev=0,error='',raf=0;
let m=0,k=0,t=0,s=0,live=false,poster=true,old=0,delay=0,done=0,speed=1,loop=!!val('loop',0);
let coat=0,pose=0,zoom=1,turn=0,tilt=0,pan=[0,0],lamp=0,pin=true,pinId=0;
let grid=false,trim=false,stress=false,hidden=embed||film,marks=!!val('marks',0);
let cinema=null,registered=false,quality=null,device=0,dpi=1,w=1,h=1,frame;
const iconPlay='M9 5L23 13 9 21Z',iconPause='M7 5H11V21H7Z M16 5H20V21H16Z';
const cursor=()=>table.at(-1)[0];
const watched=()=>!hidden||marks;
const active=(meta,time)=>{
  if(meta.method==='free'||!pin||time<1e-6||time>=6*meta.run||meta.seq==='all')return 0;
  const i=Math.min(5,Math.floor(time/meta.run+1e-9));
  return meta.seq==='inner'?1+i:6-i;
};
const classes=(nodes,k)=>Array.from(nodes).forEach((a,i)=>a.setAttribute('aria-pressed',i===k));
const press=(id,v)=>$(id).setAttribute('aria-pressed',!!v);
function readout(name,s){
 if($(name).textContent!==s)$(name).textContent=s;
}
function fail(e){
  ready=false;live=false;error=String(e.message||e);
  console.error(e);
  const el=$('status');
  el.dataset.error='yes';el.hidden=false;el.textContent=error;
}
function queue(){
 if(!raf)raf=requestAnimationFrame(update);
}
function displayPlay(){
 $('icon').setAttribute('d',live?iconPause:iconPlay);
 $('play').setAttribute('aria-label',live?'暂停':poster||t>=duration?'从头播放':'继续播放');
}
function playing(v,restart=false){
 live=!!v;old=delay=done=0;
 if(restart||live&&(poster||s>=1-1.e-8))time(0);
 if(live)poster=false;
 displayPlay();queue();
}
function time(x){
 t=clamp(+x||0,0,duration);s=scaleTime(table,t,1)/cursor();poster=false;
}
function seek(x){time(x);playing(false)}
function progress(x){
 s=clamp(+x||0);t=scaleTime(table,s*cursor());
 poster=false;
}
function update(ms){
 raf=0;
 if(!ready)return;
 if(live&&!document.hidden){
   const dt=old?clamp((ms-old)*.001,0,.23):0;
   old=ms;
   if(delay>0){
     delay-=dt;
     if(delay<=0){time(0);delay=0}
     else{queue();return}
   }else if(s>=1){
     if(!loop){playing(false);return}
     if((done+=dt)<2.2){queue();return}
     time(0);done=0;
   }else progress(s+dt*speed/cursor());
 }
 try{render()}catch(e){fail(e);return}
 if(live&&!document.hidden)queue();
}
function resize(){
 const W=canvas.clientWidth||1,H=canvas.clientHeight||1;
 const cap=film?8400000:room.low?1380000:3750000;
 const scale=device||Math.min(devicePixelRatio||1,2.25,Math.sqrt(cap/(W*H)));
 w=Math.max(1,Math.round(W*scale));h=Math.max(1,Math.round(H*scale));
 dpi=w/W;
 if(canvas.width!==w||canvas.height!==h){
   canvas.width=overlay.width=w;canvas.height=overlay.height=h;
   old=0;
 }
 if(cinema?.rect){
    const [x,y,a,b]=cinema.rect;
    frame={x:w*x,y:h*y,w:w*a,h:h*b};
 }else if(hidden){
    frame={x:.024*w,y:.02*h,w:.952*w,h:.96*h};
 }else{
    const r=$('frame').getBoundingClientRect();
    frame={x:r.x*dpi,y:r.y*dpi,w:Math.max(1,r.width*dpi),h:Math.max(1,r.height*dpi)};
 }
}
function camera(b,i){
 const {area:a,rect:[x,y,u,v]}=b;
 const photo=(m===0&&k===0||m===5)&&pose===0;
 const p=Portrait.traces[m===5&&k===1?1:0],q=p.angles;
 let yaw=49,pitch=26,roll=0,lens=.145,sun=182,alt=39;
 if(m===0||m===5){yaw=219;pitch=36;sun=320;alt=29;lens=.13}
 if(m===2){yaw=68;pitch=34;sun=202;alt=35}
 if(m===3){yaw=56;pitch=29;sun=187;alt=43}
 if(m>=7){yaw=63;pitch=m===8?28:23;sun=153;alt=33}
 if(m>=9){yaw=39;pitch=b.block?25:b.vertical?26:31;sun=181;alt=26;lens=.105}
 if(m===4){yaw=39;pitch=31;sun=167;alt=38}
 if(photo){yaw=q[0]/rad;pitch=q[1]/rad;roll=q[2]/rad;lens=q[3];sun=42;alt=27}
 if(pose===1){yaw=30;pitch=85;lens=.03;sun=152;alt=32}
 if(pose===2){yaw=337;pitch=11;sun=79;alt=26;lens=.125}
 if(pose===3){yaw=131;pitch=41;sun=276;alt=39;lens=.12}
 yaw+=turn;pitch=clamp(pitch+tilt,-85,90);
 const fixed=photo&&Math.abs(turn)<.00001&&Math.abs(tilt)<.00001;
 let cx=a.cx+pan[0]*a.w,cy=a.cy+pan[1]*a.h,span,mapper,density;
 const flip=m===5?p.sign:1;
 const A=Math.abs(Math.sin(pitch*rad)),B=Math.abs(Math.cos(pitch*rad));
 const large=m===0||m===5;
 const total=2.79*A+(large?.48:.90)*B;
 const vert=Math.max(.85,total)+(large?.06:.19);
 span=Math.max(3.04*u/a.w,vert*u/a.h)/zoom;
 if(m>=8)span=Math.max((m>=9?3.075:2.99)*u/a.w/zoom,span*(m>=9?.785:.79));
 const normalY=cy-u/span*(lens*.87*A*B+.044*B);
 if(photo){
    density=Math.max(.0001,Math.min(a.w/800,a.h/309))*zoom;
    const ax=cx,ay=cy;
    mapper=(X,Y)=>[ax+(X-416.5)*density,ay+(Y-184)*density];
    span=u/(p.scale*density);
    const [xg,yg]=mapper(p.origin,q[4]);
    let f=clamp(Math.hypot(turn*.3,tilt)/12);f=f*f*(3-2*f);
    cx=xg+(cx-xg)*f;cy=yg+(normalY-yg)*f;
    span=span*(1-f)+f*Math.max(3.04*u/a.w,vert*u/a.h)/zoom;
 }else cy=normalY;
 const focus=pinId||active(sample[i].meta,t);
 const shift=[2*(cx-x)/u-1,1-2*(cy-y)/v];
 const looks=surfaces[coat];
 const opts={...looks,rect:b.rect,yaw,pitch,roll,lens,sun:sun+lamp,alt,shift,span,flip,
   grid,trim:trim?1:0,stress,focus,thick:.0018,quality:quality??(room.low&&live&&!film?0:1)};
 return {...opts,...(cinema?.camera||{}),mapper,density,fixed};
}

function captions(out){
 ['beat','state','heading','help','number','measure'].forEach((id,i)=>readout(id,out[i]));
 const label=(m>=7?'τ ':'t ')+t.toFixed(m===2?4:3);
 readout('clock',label);
 const tick=$('time');
 tick.value=Math.round(s*+tick.max);
 tick.style.setProperty('--ratio',(100*s)+'%');
 tick.setAttribute('aria-valuetext',label+'，'+out[1]);
 let curr=null;
 for(const n of $('ticks').querySelectorAll('button')){
    n.classList.remove('here');
    if(+n.dataset.t<t+.000001)curr=n;
 }
 curr?.classList.add('here');
}
function render(){
 if(!ready||room.gl.isContextLost())return;
 sample=tracks.map(q=>q.sample(t));
 resize();
 boxes=Observe.split(w,h,frame,dpi,watched(),m,k);
 views=sample.map((a,i)=>{
   const cam=camera(boxes[i],i);
   const v=room.draw(a.meta,a.X,cam);
   v.cam=cam;v.box=boxes[i];v.sample=a;v.key=tracks[i].key;v.path=tracks[i];
   return v;
 });
 registered=m===5&&views[0].cam.fixed&&Math.abs(t-3.9)<1.e-6&&!cinema?.camera;
 Observe.draw(ctx,boxes,views,{m,k,t,coat,show:watched(),source:canvas,segment},registered);
 if(!hidden)captions(Study.caption(m,k,t,sample,views,registered));
}
function hide(x){
 hidden=!!x;
 $('interface').hidden=hidden;
 $('leave').hidden=!hidden||embed||film;
 popup(null);queue();
}
function popup(id){
 for(const [key,ctrl]of [['palette','finish'],['notes','guide']]){
    const box=$(key),on=key===id&&box.hidden;
    box.hidden=!on;
    $(ctrl).setAttribute('aria-expanded',on);
    if(on){box.scrollTop=0;if(delay>0)playing(false)}
 }
}
function look(index){
 coat=range(index,0,surfaces.length-1);
 const v=surfaces[coat];
 document.body.dataset.tone=v.dark?'deep':coat===0?'rose':'teal';
 document.querySelector('meta[name=theme-color]').content=v.paper;
 $('finish').firstElementChild.style.background=swatch(coat);
 $('finish').title=v.name+' · 材质与光线';
 classes($('swatches').children,coat);
 queue();
}
function tools(){
 press('grid',grid);press('area',stress);press('trace',trim);press('pin',pin);
 $('lamp').value=lamp;$('lamp').style.setProperty('--ratio',((lamp+180)/3.6)+'%');
 readout('degrees',Math.round(lamp)+'°');
 readout('materialNote',stress?'暖色为面积增加，蓝色为减小。相对平展变化达到 0.4% 时颜色最深。':trim?'按预定折向交替着色。橙、蓝两色分别标奇数圈和偶数圈。':'逐圈加载时，亮线标出当前正在压下的一圈。点「折痕」可以同时查看六道圆。');
 readout('speed',speed+'×');
 queue();
}
function reset(i=0){
 turn=0;tilt=0;zoom=1;pan=[0,0];pose=range(i,0,3);queue();
}
function choice(txt,fn,title){
 const el=document.createElement('button');
 el.textContent=txt;el.onclick=fn;if(title)el.title=title;
 return el;
}
function chapter(){
 const v=catalog[m];
 classes($('nav').children,m);
 const o=$('options');
 o.dataset.many=v.tabs.length>=4?'yes':'no';
 o.replaceChildren(...v.tabs.map((label,i)=>choice(label,()=>select(m,i,{coat}))));
 classes(o.children,k);
 const tick=$('ticks');$('timeline').dataset.mode=m;
 const btn=[],line=[];
 for(const [a,x,word]of table){
    if(!word)continue;
    const position=(100*a/cursor())+'%';
    const el=choice(word,()=>seek(x),'t = '+fmt(x));
    el.style.left=position;el.dataset.t=x;btn.push(el);
    const b=document.createElement('i');b.style.left=position;line.push(b);
 }
 tick.replaceChildren(...line,...btn);
 $('story').innerHTML=Study.guidance(m);
}
function apply(q){
 if('segment'in q)segment=range(q.segment,0,71);
 if('pose'in q)reset(q.pose);
 if('coat'in q)look(q.coat);
 if('t'in q)time(q.t);else if('s'in q)progress(q.s);
 if('zoom'in q)zoom=clamp(+q.zoom,.45,7);
 if('turn'in q)turn=+q.turn;
 if('tilt'in q)tilt=+q.tilt;
 if('pan'in q)pan=q.pan.slice();
 if('grid'in q)grid=!!q.grid;
 if('trim'in q)trim=!!q.trim;
 if('stress'in q)stress=!!q.stress;
 if('pin'in q)pin=!!q.pin;
 if('focus'in q)pinId=range(q.focus,0,6);
 if('lamp'in q)lamp=clamp(+q.lamp,-180,180);
 if('speed'in q)speed=clamp(+q.speed,.125,6);
 if('loop'in q)loop=!!q.loop;
 if('marks'in q)marks=!!q.marks;
 if('hidden'in q)hide(q.hidden);
 if('cinema'in q)cinema=q.cinema;
 if('quality'in q)quality=q.quality;
 if('device'in q)device=clamp(+q.device,0,3);
 if('play'in q)playing(!!q.play);
 else if('t'in q||'s'in q)playing(false);
 tools();
}
async function select(mode,index=0,params={}){
 const id=++rev;
 ready=false;views=[];error='';delay=0;
 playing(false);popup(null);
 canvas.classList.remove('measuring');
 m=range(mode,0,catalog.length-1);k=range(index,0,catalog[m].pairs.length-1);
 table=schedule(m,k);segment=[32,31,7,14,50][k]??32;duration=table.at(-1)[1];
 $('again').title=m>=7&&m!==11?'回到初态':'回到平纸';
 $('again').setAttribute('aria-label',$('again').title);
 $('options').dataset.spin=m===9||m===11?'yes':'no';
 $('options').dataset.test=m>=7?'yes':'no';
 reset();lamp=0;pinId=0;
 look(params.coat??catalog[m].coat);
 time(at(m,k));poster=true;
 chapter();tools();
 const wait=$('status');
 wait.textContent='正在准备薄片…';wait.dataset.error='';wait.hidden=false;
 try{
   const a=await Promise.all(catalog[m].pairs[k].map(FoldMotion.get));
   if(id!==rev)return false;
   tracks=a;ready=true;
   apply(params);wait.hidden=true;
   render();
   // 题签可能换行，待布局完成再量一次可用高度。
   queue();return true;
 }catch(e){if(id===rev)fail(e);return false}
}
function state(){
 return {mode:m,index:k,segment,modeName:catalog[m].mode,tab:catalog[m].tabs[k],t,s,play:live,poster,speed,loop,
   coat,pose,turn,tilt,pan,zoom,lamp,grid,trim,stress,pin,focus:pinId,hidden,marks,embed,
   width:w,height:h,dpi,error,ready,registered,actors:views.map(v=>({
       spin:v.spin,scan:v.scan,track:v.track,slider:v.slider,key:v.key,n:v.m.n,q:v.sample.r.slice(1,7),r:v.sample.r,work:Study.net(v.sample.r),
       peaks:v.ridge?.count,local:v.ridge?.peaks.map(p=>[p.index,p.strength]),stats:v.register?.stats,
       focus:v.cam.focus,rect:v.rect
   }))};
}

function controls(){
 $('nav').replaceChildren(...catalog.map((v,i)=>choice(v.state,()=>select(i),v.mode)));
 const chips=surfaces.map((q,i)=>{
    const button=choice(q.name,()=>look(i));
    const mark=document.createElement('i');
    mark.style.background=swatch(i);
    button.prepend(mark);return button;
 });
 $('swatches').replaceChildren(...chips);
 $('clean').onclick=()=>hide(true);$('leave').onclick=()=>hide(false);
 $('guide').onclick=()=>popup('notes');
 $('finish').onclick=()=>popup('palette');
 for(const n of document.querySelectorAll('.close'))n.onclick=()=>popup(null);
 $('reset').onclick=()=>reset();$('cam').onclick=()=>reset((pose+1)%4);
 $('trace').onclick=()=>{trim=!trim;tools()};
 $('grid').onclick=()=>{grid=!grid;tools()};
 $('area').onclick=()=>{stress=!stress;tools()};
 $('pin').onclick=()=>{pin=!pin;pinId=0;tools()};
 $('lamp').oninput=e=>{lamp=+e.target.value;tools()};
 $('speed').onclick=()=>{speed=({.25:.5,.5:1,1:1.5,1.5:2,2:.25})[speed]||1;tools()};
 $('play').onclick=()=>playing(!live);
 $('again').onclick=()=>seek(0);
 $('time').oninput=e=>{progress(+e.target.value/+e.target.max);playing(false)};
 const points=new Map(),tracePointers=new Map();
 function moveTrace(e,bar){
    const X=e.clientX*dpi;
    if(m>=9){seek(clamp((X-bar.lo)/bar.w)*duration);return}
    segment=clamp(Math.floor(72*(X-bar.lo)/bar.w),0,71);
    queue();
 }
 function getTrace(e){
    if(!ready||m<8||!watched())return null;
    const X=e.clientX*dpi,Y=e.clientY*dpi;
    for(let v of views){
       const r=m>=9?v.scan:v.slider;
       if(r&&X>r.lo-4*dpi&&X<r.lo+r.w+4*dpi&&Y>=r.from&&Y<r.to)return r;
    }
    return null;
 }
 let pinch=0,tap=0,tapX=0,tapY=0,pressPoint=null,waitClick=0,firstPlay=true;
 const pos=e=>[e.clientX,e.clientY],dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 canvas.addEventListener('pointerdown',e=>{
    if(!ready)return;
    popup(null);if(delay>0&&!hidden)playing(false);
    clearTimeout(waitClick);
    const chart=getTrace(e);
    if(chart){
       tracePointers.set(e.pointerId,chart);
       canvas.setPointerCapture(e.pointerId);
       pressPoint=null;
       moveTrace(e,chart);
       return;
    }
    pressPoint=hidden&&!film&&!points.size?[e.clientX,e.clientY,performance.now()]:null;
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('dragging');
    points.set(e.pointerId,pos(e));
    if(points.size===2)pinch=dist(...points.values());
    if(e.pointerType!=='mouse'){
       const now=performance.now();
       if(tap&&points.size===1&&now-tap<330&&dist(pos(e),[tapX,tapY])<28){reset();pressPoint=null}
       tap=points.size===1?now:0;[tapX,tapY]=pos(e);
    }
 });
 canvas.addEventListener('pointermove',e=>{
    const bar=tracePointers.get(e.pointerId);
    if(bar){if(m>=8)moveTrace(e,bar);return}
    if(!points.has(e.pointerId)){
       canvas.classList.toggle('measuring',!!getTrace(e));return;
    }
    const prev=points.get(e.pointerId);
    if(pressPoint&&dist(pos(e),pressPoint)>5)pressPoint=null;
    points.set(e.pointerId,pos(e));
    if(points.size===2){
       const gap=dist(...points.values());
       if(pinch>1&&gap>1)zoom=clamp(zoom*gap/pinch,.45,7);
       pinch=gap;
    }else if(points.size===1){
       const dx=e.clientX-prev[0],dy=e.clientY-prev[1];
       if(e.shiftKey||e.buttons===2){
          const a=boxes[0].area;
          pan=[clamp(pan[0]+dx*dpi/a.w,-1.5,1.5),clamp(pan[1]+dy*dpi/a.h,-1.5,1.5)];
       }else{
          const scale=235*dpi/clamp(boxes[0].area.w,280*dpi,880*dpi);
          turn-=dx*scale;
          const pitch=views[0].cam.pitch-tilt;
          tilt=clamp(tilt+dy*scale,-84-pitch,90-pitch);
       }
    }
    queue();
 });
 function up(e){
    if(tracePointers.delete(e.pointerId))return;
    if(pressPoint&&points.size===1&&e.type==='pointerup'&&performance.now()-pressPoint[2]<470){
      waitClick=setTimeout(()=>{playing(!live,firstPlay&&!live);firstPlay=false},330);
    }
    pressPoint=null;
    points.delete(e.pointerId);
    if(!points.size)canvas.classList.remove('dragging');
 }
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,up);
 canvas.addEventListener('contextmenu',e=>e.preventDefault());
 canvas.addEventListener('dblclick',()=>{clearTimeout(waitClick);reset()});
 canvas.addEventListener('wheel',e=>{
    e.preventDefault();
    zoom=clamp(zoom*Math.exp(-clamp(e.deltaY*(e.deltaMode?12:1),-420,420)*.0015),.45,7);queue();
 },{passive:false});
 window.addEventListener('keydown',e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||!ready)return;
   const name=e.key.toLowerCase();
   if(name==='escape'){
      if(hidden&&!embed)hide(false);else popup(null);
      return;
   }
   if(e.target.tagName==='INPUT'&&name!==' '||e.target.tagName==='BUTTON'&&(name===' '||name==='enter'))return;
   if(name===' '){e.preventDefault();playing(!live)}
   if(name==='arrowleft'||name==='arrowright'){
      e.preventDefault();
      const sign=name==='arrowleft'?-1:1,steps=tracks[0].t;
      const i=FoldMotion.find(steps,t)[0],here=t-steps[i]<1.e-7?i:i+1;
      seek(steps[range((sign>0?i:here)+sign*(e.shiftKey?20:1),0,steps.length-1)]);
   }
   if(m===8&&(name==='arrowup'||name==='arrowdown')){
      e.preventDefault();
      segment=(segment+(name==='arrowup'?1:71))%72;
      queue();
   }
   if(name==='r')reset();
   if(name==='v')$('cam').click();
   if(name==='i'&&!hidden)popup('notes');
   if(name==='l'&&!hidden)popup('palette');
   if(name==='f')$('trace').click();
   if(name==='h'&&!embed)hide(!hidden);
   if(/^[1-8]$/.test(name))select(+name-1);
 });
 window.addEventListener('resize',queue);
 const tracker=new ResizeObserver(queue);
 tracker.observe($('frame'));
 document.addEventListener('visibilitychange',()=>{old=0;queue()});
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();playing(false);$('status').textContent='正在恢复图形…';$('status').hidden=false;
 });
 canvas.addEventListener('webglcontextrestored',()=>{
   try{room=FoldRoom.create(canvas,film);$('status').hidden=true;queue()}catch(e){fail(e)}
 });
}
async function set(q={}){
 if(!ready||q.mode!=null&&+q.mode!==m||q.index!=null&&+q.index!==k){
   if(!await select(q.mode??m,q.index??0,q))return state();
 }else apply(q);
 if(raf){cancelAnimationFrame(raf);raf=0}
 render();if(live)queue();
 return state();
}
function snapshot(withMarks=true){
 render();
 if(!withMarks)return canvas.toDataURL('image/jpeg',.966);
 const pic=document.createElement('canvas');pic.width=w;pic.height=h;
 const g=pic.getContext('2d');g.drawImage(canvas,0,0);g.drawImage(overlay,0,0);
 return pic.toDataURL('image/jpeg',.966);
}
window.__concentric={get ready(){return ready&&views.length>0},get room(){return room},
 get views(){return views},get tracks(){return tracks},get hud(){return overlay},get frame(){return frame},
 set,state,snapshot,seek:t=>set({t,play:false})};
(async()=>{
 try{
    room=FoldRoom.create(canvas,film);
    controls();hide(hidden);
    const cfg={};
    for(const id of ['segment','coat','pose','t','s','lamp','quality','grid','trim','pin','speed','stress','focus','zoom','turn','tilt']){
       if(search.has(id))cfg[id]=val(id,0);
    }
    const ok=await select(val('mode',0),val('case',0),cfg);
    if(ok&&!pause&&!('t'in cfg||'s'in cfg)&&(m===0||val('play',0))){
       live=true;delay=2.9;old=0;displayPlay();queue();
    }
 }catch(e){fail(e)}
})();
})();
