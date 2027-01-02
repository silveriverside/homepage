'use strict';
(()=>{
const $=id=>document.getElementById(id);
const qs=new URLSearchParams(location.search);
const V=CupView,G=CupMesh,M=CupMechanics,C=CupShape,H=CupCharts;
const {clip}=M;
const {min,max,hypot,abs,round}=Math;
const num=(id,fallback,lo,hi)=>qs.has(id)&&Number.isFinite(+qs.get(id))?clip(+qs.get(id),lo,hi):fallback;
const initMode=round(num('mode',0,0,7));
const defaultPose=()=>({x:0,y:0,zoom:1,fixed:null});
const yes=s=>qs.get(s)==='1';
const embed=yes('embed'),clean=embed&&yes('clean');
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const s={
 mode:initMode,t:num('t',V.starts[initMode],0,1),choice:round(num('case',V.defaults[initMode],0,V.limits[initMode])),
 finish:round(num('finish',0,0,6)),fit:round(num('fit',0,0,4)),
 scale:round(num('scale',4,0,7)),yield:round(num('yield',1,0,2)),stat:round(num('stat',0,0,2)),
 rate:V.speeds[round(num('rate',1,0,2))],gain:1,sun:0,grid:yes('grid'),marks:qs.get('points')!=='0',
 embed,clean,pixel:num('pixel',0,1,2),speed:1,loop:yes('loop'),play:false,
 focus:false,autoPose:true,drag:defaultPose()
};
const gradients=[
 'linear-gradient(128deg,#632f20,#ffd4a2 36%,#cd7145 54%,#8a452e 74%,#f7af89)',
 'linear-gradient(130deg,#686966 2%,#f8fbfa 34%,#b8bcbf 62%,#666b73 90%)',
 'linear-gradient(126deg,#0e1113,#646873 37%,#26282d 63%,#0a0f1a)',
 'linear-gradient(143deg,#483730,#8ca088 30%,#695136 48%,#307763 72%,#827557)',
 'linear-gradient(126deg,#7f5728,#ffecaf 32%,#c9a153 61%,#9e5d14)',
 'repeating-linear-gradient(36deg,#585c66,#a0a2a3 3px,#50535c 5px,#b4b6b7 6px)',
 'linear-gradient(135deg,#a77a44,#e8ab4c 22%,#ac5f9d 45%,#3866a9 69%,#67c9c3)'
];
const icons={
 stop:'<path d="M8 6v12m8-12v12" stroke-width="3.5"/>',
 start:'<path d="M8 5l11 7-11 7Z" fill="currentColor"/>',
 again:'<path d="M5 9a8 8 0 1 1-.1 6M5 3v6h6" stroke-width="1.95"/>'
};
let engine,raf=0,delay=0,previous=0,painted=null,needs=true,failed=false;
document.body.classList.toggle('clean',clean);
function fatal(e){
 failed=true;clearTimeout(delay);cancelAnimationFrame(raf);
 $('problem').hidden=false;
 $('problem').textContent='画面暂时无法绘制。'+(e.message||'请检查 WebGL2。');
 console.error(e);
}
const state=(el,yes)=>el.setAttribute('aria-pressed',String(!!yes));
function button(key,i,caption,extra=''){
 return '<button type="button" data-key="'+key+'" data-value="'+i+'" '+extra+'>'+caption+'</button>';
}
function group(k,arr){
 return '<div class="buttons">'+arr.map((x,i)=>button(k,i,x)).join('')+'</div>';
}
function detail(on){
 document.body.classList.toggle('expanded',on);
 $('more').textContent=on?'收起 −':'详图 ＋';
 $('more').setAttribute('aria-expanded',String(on));
 $('desk').scrollTop=0;
}
function fields(){
 document.body.dataset.mode=s.mode;detail(false);
 const i=s.mode;
 let content='';
 if(i===0)content=group('choice',V.actions.slice(0,3));
 if(i===1)content=group('choice',['四片','分层看','材料网格']);
 if(i===2)content=group('choice',['第一次','第二次','第三次']);
 if(i===3)content=group('choice',['并排','未轧','轧长']);
 if(i===4){
    content=group('choice',V.actions);
    for(let [key,cap,list] of [['scale','轧比',V.ks],['yield','屈服倍数',V.yieldScales],['rate','动作时长',V.speeds]]){
       const value=key==='rate'?list.indexOf(s.rate):s[key];
       content+='<label class="control">'+cap+'<input type="range" data-tune="'+key+'" min="0" max="'+(list.length-1)+'" step="1" value="'+value+'"><output id="val-'+key+'">'+list[value]+'</output></label>';
    }
 }
 if(i===5||i===6){
    if(i===6)content=group('choice',['外撑','轻撑','空载','内收','弯壁','微撑']);
    content+=group('stat',['乙折角','储能','工具功']);
 }
 if(i===7)content=group('choice',[...'ABCDEF'])+
    '<div class="control"><label>杯壁 <select id="model">'+V.bodies.map((x,j)=>'<option value="'+j+'" '+(s.fit===j?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label>测点 <input type="checkbox" id="points" '+(s.marks?'checked':'')+'></label></div>';
 $('choices').innerHTML=content;
 $('materials').hidden=i===1||i===3&&s.choice===1;
 $('mark').hidden=i===1||i===7;
 $('modes').querySelectorAll('button').forEach((b,j)=>state(b,i===j));
 document.body.classList.toggle('photo',i===7);
 $('desk').scrollTop=0;
 refresh();
}
function refresh(){
 for(let el of document.querySelectorAll('[data-key]'))state(el,s[el.dataset.key]===+el.dataset.value);
 state($('mark'),s.grid);state($('loop'),s.loop);state($('wide'),s.focus);
 $('materials').lastElementChild.textContent=V.alloy[s.finish];
 $('sun').value=s.sun;$('gain').value=Math.round(s.gain*100);
 $('speed').textContent=s.speed+'×';
}
function tracks(){
 let ticks='',segments='';
 for(let i=0;i<s.stops.length-1;i++){
   const [p,name]=s.stops[i],w=(s.stops[i+1][0]-p)*100;
   ticks+=button('jump',i,name,'style="width:'+w+'%"');
   segments+='<i style="flex:'+w+'"></i>';
 }
 $('ticks').innerHTML=ticks;
 $('segments').innerHTML=segments;
}
function transport(){
 const el=$('play');
 const icon=s.play?'stop':s.t>=1?'again':'start';
 if(el.dataset.icon!==icon){
    el.innerHTML='<svg viewBox="0 0 24 24">'+icons[icon]+'</svg>';
    el.dataset.icon=icon;
    el.setAttribute('aria-label',s.play?'暂停':s.t>=1?'从头播放':'播放');
 }
 $('begin').hidden=s.mode!==0||s.play||s.t<.99;
 $('begin').textContent='从方片开始 ↗';
 $('time').value=round(s.t*10000);
 $('progress').textContent=round(s.t*100)+'%';
 if(!s.stops.length)return;
 const bars=$('segments').children,buttons=$('ticks').children;
 for(let i=0;i<bars.length;i++){
    const t=(s.t-s.stops[i][0])/(s.stops[i+1][0]-s.stops[i][0]);
    bars[i].style.setProperty('--pct',100*clip(t)+'%');
    const on=t>=0&&(t<1||i===bars.length-1);
    state(buttons[i],on);
    if(on)$('time').setAttribute('aria-valuetext',s.stops[i][1]+' '+round(s.t*100)+'%');
 }
}
function draw(){
 if(failed||!engine)return;
 try{
    const frame=V.paint(s,engine);
    if(!frame)return;
    painted=frame;
    H.lines(s,frame);
    transport();
    needs=false;
 }catch(e){fatal(e)}
}
function loop(now){
 raf=0;
 if(failed)return;
 if(s.play&&!document.hidden){
    const dt=previous?clip((now-previous)*.001,0,.13):0;
    previous=now;
    s.t=clip(s.t+dt*s.speed/V.length[s.mode]);
    if(s.t>=1){
       s.play=false;
       if(s.loop)delay=setTimeout(()=>{s.t=0;play()},1380);
    }
    needs=true;
 }
 if(needs)draw();
 if(s.play&&!document.hidden)raf=requestAnimationFrame(loop);
}
function request(){
 needs=true;
 if(!raf&&!failed)raf=requestAnimationFrame(loop);
}
function pause(){
 clearTimeout(delay);s.play=false;previous=0;request();
}
function play(){
 if(s.mode===7)return;
 clearTimeout(delay);
 if(s.t>=1)s.t=0;
 s.play=true;previous=0;if(s.drag.center){s.drag.center=null;s.drag.fixed=null}request();
}
function toggle(){
 if(s.mode===7)return;
 if(s.play)pause();else play();
}
function reset(){
 s.drag=defaultPose();s.autoPose=true;
 request();
}
function goto(t){
 pause();s.t=clip(t);request();
}
function select(key,i){
 clearTimeout(delay);
 const before=s.play;
 if(key==='jump'){
   goto(s.stops[i][0]);return;
 }
 if(key==='mode'){
    pause();
    s.mode=i;s.choice=V.defaults[i];s.t=V.starts[i];
    s.stat=0;s.grid=false;
    $('lightbox').hidden=true;$('light').setAttribute('aria-expanded','false');
    reset();V.initialise(s);fields();tracks();
    if(!reduced&&i!==7){
       if(i!==0)s.t=0;
       if(i===0)delay=setTimeout(play,1800);else play();
    }
 }else if(key==='choice'){
    pause();s.choice=i;
    if(s.mode===7)reset();
    if(s.mode===3)reset();
    if(s.mode===1&&i===1&&(s.t<.23||s.t>.52))s.t=.33;
    V.initialise(s);
    $('materials').hidden=s.mode===1||s.mode===3&&s.choice===1;
    if((before||s.mode===0&&s.t===1&&!reduced)&&s.mode!==7){if(!before)s.t=.703;play()}
 }else{
    s[key]=i;
 }
 refresh();request();
}
function zoom(f){
 const pose=s.drag;
 pose.zoom=clip(pose.zoom*f,.55,3.2);
 request();
}
function wide(){
 s.focus=!s.focus;
 document.body.classList.toggle('focus',s.focus);
 $('lightbox').hidden=true;$('light').setAttribute('aria-expanded','false');
 refresh();reset();
}
function events(){
 $('more').onclick=()=>{clearTimeout(delay);detail(!document.body.classList.contains('expanded'))};

 document.addEventListener('click',event=>{
    const b=event.target.closest('button[data-key]');
    if(b)select(b.dataset.key,+b.dataset.value);
    if(!event.target.closest('#lightbox,#light')){
       $('lightbox').hidden=true;$('light').setAttribute('aria-expanded','false');
    }
 });
 $('choices').addEventListener('input',event=>{
    const el=event.target,k=el.dataset.tune;
    if(el.id==='model'){
       s.fit=+el.value;reset();
    }else if(el.id==='points'){
       s.marks=el.checked;
       if(s.marks)reset();request();
    }else if(k){
       const list=({scale:V.ks,yield:V.yieldScales,rate:V.speeds})[k];
       const val=list[+el.value];
       s[k]=k==='rate'?val:+el.value;
       $('val-'+k).value=val;
       V.initialise(s);tracks();request();
    }
 });
 $('home').onclick=()=>{clearTimeout(delay);reset()};
 $('light').onclick=()=>{
    clearTimeout(delay);
    $('lightbox').hidden=!$('lightbox').hidden;
    $('light').setAttribute('aria-expanded',String(!$('lightbox').hidden));
 };
 $('sun').oninput=e=>{s.sun=+e.target.value;request()};
 $('gain').oninput=e=>{s.gain=.01*e.target.value;request()};
 $('relight').onclick=()=>{s.gain=1;s.sun=0;refresh();request()};
 $('mark').onclick=()=>{clearTimeout(delay);s.grid=!s.grid;refresh();request()};
 $('play').onclick=toggle;$('begin').onclick=()=>{goto(0);play()};
 $('wide').onclick=wide;
 $('time').oninput=e=>goto(+e.target.value/10000);
 $('loop').onclick=()=>{s.loop=!s.loop;refresh();if(s.loop&&!s.play&&s.t>=1)play()};
 $('speed').onclick=()=>{
    const opts=[1,.5,.25,1.5,2];
    s.speed=opts[(opts.indexOf(s.speed)+1)%opts.length];refresh();
 };
 const book=$('book');
 $('info').onclick=()=>{pause();book.showModal()};
 book.onclick=e=>{if(e.target===book&&e.clientX<book.getBoundingClientRect().x)book.close()};
 const canvas=$('cup'),pointers=new Map();
 let moved=false,start=null,dist=null,stop=0;
 const two=()=>{
    const u=[...pointers.values()];
    return u.length<2?null:hypot(u[1].x-u[0].x,u[1].y-u[0].y);
 };
 const coord=e=>({x:e.clientX,y:e.clientY});
 canvas.addEventListener('pointerdown',e=>{
    clearTimeout(delay);
    if(!pointers.size){moved=false;start=coord(e)}
    pointers.set(e.pointerId,coord(e));canvas.setPointerCapture(e.pointerId);
    if(pointers.size>=2){dist=two();moved=true;pause()}
 });
 canvas.addEventListener('pointermove',e=>{
    if(!pointers.has(e.pointerId))return;
    const old=pointers.get(e.pointerId),p=coord(e);
    if(!moved&&start&&hypot(p.x-start.x,p.y-start.y)<5)return;
    moved=true;pointers.set(e.pointerId,p);pause();
    if(pointers.size>=2){
       const d=two();
       if(dist&&d)zoom(d/dist);
       dist=d;return;
    }
    if(!s.drag.fixed&&painted){s.drag.fixed=painted.shots.map(v=>v.cam.height*s.drag.zoom);s.drag.center=painted.shots.map(v=>v.cam.origin)}
    s.autoPose=false;
    const sensitivity=174/max(275,min(canvas.clientHeight,canvas.clientWidth));
    s.drag.x-=(p.x-old.x)*sensitivity;
    s.drag.y+=(p.y-old.y)*sensitivity;
    request();
 });
 function end(e){
    if(!pointers.has(e.pointerId))return;
    pointers.delete(e.pointerId);
    if(!pointers.size&&e.type==='pointerup'&&!moved){
       const time=performance.now();
       if(time-stop<270){reset();stop=0}
       else{toggle();stop=time}
    }
 }
 for(let ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,end);
 canvas.addEventListener('wheel',e=>{
    e.preventDefault();clearTimeout(delay);
    zoom(Math.exp(-e.deltaY*.0014));
 },{passive:false});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();pause();$('problem').hidden=false;$('problem').textContent='正在恢复图形上下文。'});
 canvas.addEventListener('webglcontextrestored',()=>{
   try{engine=new CupRenderer.Studio(canvas);failed=false;$('problem').hidden=true;request()}catch(e){fatal(e)}
 });
 document.addEventListener('keydown',e=>{
   if(book.open||e.target.closest('select,input,textarea')||e.ctrlKey||e.altKey||e.metaKey)return;
   if(e.key==='Escape'){if(document.body.classList.contains('expanded'))detail(false);else if(s.focus)wide();else reset();return}
   if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();toggle()}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();const d=e.key==='ArrowRight'?1:-1;
      if(s.mode===7)select('choice',(6+s.choice+d)%6);
      else goto(s.t+d*(e.shiftKey?.05:.004));
   }
   if(e.key==='Home')goto(0);
   if(e.key==='End')goto(1);
 });
 document.addEventListener('visibilitychange',()=>{previous=0;if(!document.hidden)request()});
 new ResizeObserver(()=>{s.drag.fixed=null;s.drag.center=null;request()}).observe($('scene'));
}
function setup(){
 engine=new CupRenderer.Studio($('cup'));
 V.initialise(s);
 $('modes').innerHTML=V.titles.map((v,i)=>button('mode',i,v)).join('');
 $('materials').innerHTML=V.alloy.map((v,i)=>button('finish',i,'<i style="background:'+gradients[i]+'"></i>','aria-label="'+v+'" title="'+v+'"')).join('')+'<span></span>';
 fields();tracks();events();draw();
 if(failed)return;
 if(!yes('paused')&&s.mode!==7&&!reduced){
    if(!qs.has('t')&&!s.mode)delay=setTimeout(play,3550);
    else if(qs.has('auto')||!qs.has('t')){if(s.t>.95)s.t=0;play()}
 }
 // 仅提供与页面相同的选择、暂停与取景，供本地回放和复核使用。
 window.cupStudy={
   ready:true,
   seek(t){goto(t);draw()},
   set(key,v){select(key,v);pause();draw()},
   view(yaw=0,el=0,scale=1){s.drag={x:yaw,y:el,zoom:clip(scale,.55,3.2),fixed:null};draw()},
   inspect(){
      return {mode:s.mode,t:s.t,case:s.choice,finish:s.finish,fit:s.fit,play:s.play,
        time:s.series.map(z=>z.d.end),series:s.series.map(z=>z.at(z.d.end*s.t)),
        shots:painted.shots.map(u=>({stage:u.a.stage,cam:u.cam,rect:u.rect})),
        drag:s.drag,grid:s.grid,stat:s.stat,rate:s.rate,stops:s.stops,scale:s.scale,yield:s.yield};
   }
 };
 document.documentElement.dataset.ready='1';
}
try{setup()}catch(e){fatal(e)}
})();
