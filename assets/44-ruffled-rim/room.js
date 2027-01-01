'use strict';
(()=>{
const $=id=>document.getElementById(id),root=document.documentElement,stage=$('metal');
const params=new URLSearchParams(location.search),embed=root.classList.contains('embed');
const bit=name=>params.has(name)&&params.get(name)!=='0';
const num=(q,v,a,b)=>params.has(q)&&isFinite(+params.get(q))?clamp(+params.get(q),a,b):v;
const iconPaths=["<svg viewBox=\"0 0 56 34\"><path class=\"contour\" d=\"M54.5,15.6 53.0,14.0 53.6,13.5 50.6,11.5 47.5,9.7 46.2,9.9 41.0,7.7 40.0,8.3 34.0,7.5 30.4,5.9 25.9,5.2 17.5,5.4 15.1,4.7 11.4,5.9 7.2,8.1 2.7,10.9 3.4,11.3 1.5,13.8 3.4,15.7 2.9,17.2 3.6,17.8 6.4,20.4 10.8,23.8 15.6,26.4 22.8,28.4 27.2,29.3 33.1,28.9 36.4,28.3 41.7,25.8 46.3,23.2 51.6,19.7 54.0,17.0Z\"/><path d=\"M54.5,15.5 53.5,14.6 53.0,14.0 53.6,13.6 52.6,12.4 50.6,11.5 48.2,9.9 47.1,9.7 46.4,10.0 43.8,8.7 41.0,7.7 40.1,8.3 37.1,7.9 34.2,7.6 31.7,6.3 26.4,5.2 22.7,5.5 17.0,5.4 15.1,4.7 13.7,5.3 11.6,5.8 9.0,7.0 8.0,7.7 6.2,8.6 3.7,10.1 2.8,10.9 3.6,11.1 3.0,12.0 1.6,13.8 2.5,14.2 3.6,14.3 2.9,17.2 3.7,17.7 5.9,17.3 6.6,18.3 6.8,20.0 8.0,20.8 10.2,20.1 12.3,19.4 13.9,19.7 14.5,21.0 15.3,23.2 17.6,24.6 20.6,25.5 21.7,25.5 24.1,24.8 27.3,22.7 30.5,21.5 32.5,21.8 35.0,23.0 36.9,23.3 39.4,22.5 41.1,21.9 41.8,21.0 44.4,20.8 46.5,19.8 47.1,18.2 47.6,18.1 50.0,19.3 51.5,19.6 52.1,18.4 51.9,17.2 52.6,16.8 54.0,17.0 53.6,16.1Z\" stroke-width=\".72\"/></svg>","<svg viewBox=\"0 0 56 34\"><path class=\"contour\" d=\"M52.4,11.3 52.1,9.1 50.6,7.8 49.3,7.4 43.6,7.8 42.9,8.3 43.1,10.1 41.6,9.1 39.3,6.4 36.3,4.4 36.1,3.7 31.8,1.5 30.3,2.4 27.3,5.6 24.6,8.8 22.9,9.6 21.8,9.1 20.9,7.8 19.9,7.8 18.3,8.4 16.9,8.5 16.3,7.6 15.1,7.6 13.2,7.9 10.6,7.1 9.6,6.1 11.7,3.4 12.5,3.2 11.1,2.9 9.3,4.1 8.4,6.2 8.5,9.0 9.1,10.6 7.6,11.1 7.3,11.7 8.8,14.7 6.3,16.2 4.4,18.9 3.6,22.3 3.8,24.6 4.8,28.2 6.4,30.9 7.8,32.5 8.8,30.5 13.6,24.9 15.4,23.6 17.9,25.8 21.4,27.3 24.6,28.1 27.3,28.4 31.3,27.8 35.4,26.6 39.6,24.3 41.6,22.6 42.9,20.3 42.6,18.9 43.6,17.4 44.1,15.2 46.6,11.3 48.0,9.4 50.1,9.3 51.2,10.0Z\"/><path d=\"M52.4,11.3 52.2,9.5 50.9,8.0 49.3,7.4 46.1,7.7 43.9,7.8 43.0,8.3 43.0,10.1 41.6,9.0 39.4,6.6 36.3,4.4 36.1,3.7 32.6,1.8 31.6,1.6 30.5,2.3 27.4,5.3 25.8,7.0 24.4,9.1 23.0,9.6 21.8,9.1 20.7,7.8 19.8,7.8 18.1,8.5 16.9,8.4 16.2,7.6 15.2,7.5 13.2,7.9 10.6,7.1 9.6,6.2 11.8,3.4 12.4,3.2 10.6,3.1 9.1,4.9 8.6,6.8 8.6,8.4 9.2,8.8 10.6,8.8 11.3,9.4 10.7,10.6 9.3,10.5 7.9,11.0 7.3,11.7 8.1,12.0 8.8,11.6 9.7,12.3 10.9,11.3 11.5,11.4 10.4,12.6 12.4,12.7 11.8,13.6 8.8,14.9 6.1,16.3 4.1,19.6 3.7,22.6 4.4,27.1 5.6,30.1 7.8,32.4 8.8,30.4 13.6,24.8 16.7,22.6 20.2,20.6 23.4,19.1 26.0,18.8 28.7,19.4 31.8,20.9 33.1,20.8 34.3,19.2 35.6,18.6 36.9,18.8 39.1,20.8 41.0,21.8 42.4,21.5 42.9,20.4 42.3,18.7 40.8,16.9 40.7,15.4 41.7,14.1 43.4,12.9 44.2,12.9 44.4,11.3 46.0,9.6 48.8,8.8 50.7,9.4Z\" stroke-width=\".72\"/></svg>","<svg viewBox=\"0 0 56 34\"><path class=\"contour\" d=\"M50.2,18.5 49.7,16.8 47.4,15.0 46.3,13.3 47.0,9.9 47.0,5.0 46.4,4.5 45.2,4.2 44.1,4.3 44.9,6.3 41.8,7.8 41.8,8.3 39.6,8.8 34.6,8.6 28.3,6.6 24.7,4.7 22.2,2.7 20.2,1.5 19.3,1.7 17.7,3.1 17.0,6.0 17.3,7.0 16.1,8.7 17.7,10.6 15.6,11.8 11.9,14.0 11.4,13.5 8.8,14.0 6.8,13.7 8.2,12.0 7.0,11.8 6.3,12.7 5.8,14.9 6.9,17.3 9.3,20.1 12.1,23.5 13.4,25.6 15.3,27.3 18.9,28.8 20.1,30.1 26.1,32.0 29.2,32.5 32.0,32.1 35.6,31.0 38.4,29.2 41.0,31.3 42.9,28.7 45.1,26.9 48.0,23.5 48.3,22.2 48.6,21.4 48.4,21.0 49.8,19.6Z\"/><path d=\"M50.2,18.5 49.8,16.8 49.0,15.9 47.3,14.9 46.3,13.4 46.8,10.4 47.0,5.4 46.6,4.7 45.1,4.2 44.1,4.3 44.9,5.7 45.0,6.3 43.0,7.1 41.9,7.8 41.8,8.3 39.7,8.8 35.3,8.7 33.2,8.3 27.8,6.5 24.5,4.7 22.2,2.6 20.2,1.6 19.4,1.6 18.0,2.9 17.9,3.7 17.1,5.9 17.4,7.0 16.1,8.5 16.3,9.0 17.9,8.8 18.4,9.5 17.4,10.9 14.9,12.1 11.9,14.0 11.4,13.5 10.3,13.5 8.8,14.0 6.8,13.7 8.2,12.0 7.0,11.9 6.1,13.3 6.0,15.1 6.9,17.3 7.5,18.0 9.0,18.7 11.3,18.5 13.0,17.9 15.4,18.1 17.0,18.8 17.2,20.1 16.3,21.5 16.5,22.5 18.8,22.9 19.8,23.3 20.2,24.5 18.9,26.3 21.7,26.5 23.5,26.0 25.1,24.4 26.5,23.8 28.5,24.0 30.5,24.5 33.1,24.7 34.4,25.0 37.2,27.8 41.0,31.2 42.2,29.5 43.5,26.6 44.0,24.2 44.2,22.1 44.2,21.3 45.1,21.5 47.0,23.2 48.0,23.4 47.6,22.4 46.4,21.5 46.5,21.2 47.5,21.8 48.6,22.0 48.3,21.3 46.1,20.2 46.3,19.5 48.5,19.4 49.9,18.9Z\" stroke-width=\".72\"/></svg>","<svg viewBox=\"0 0 56 34\"><path class=\"contour\" d=\"M46.5,14.7 44.7,12.9 44.9,12.0 43.3,10.6 41.0,10.1 41.0,9.6 39.5,8.9 38.7,7.9 37.0,7.6 34.3,7.4 33.2,6.3 26.0,5.3 24.6,4.8 23.1,3.5 20.0,2.6 16.7,1.5 15.2,1.8 13.8,3.5 12.9,6.4 11.4,8.5 12.3,10.2 12.3,10.9 9.0,13.7 9.4,14.4 7.6,16.2 6.5,18.6 9.9,22.5 8.8,25.2 9.1,26.3 11.6,27.1 14.3,28.2 15.7,27.4 19.9,28.8 20.7,30.2 23.4,31.5 26.5,32.4 29.6,32.5 35.9,31.6 39.1,31.1 42.7,28.6 46.1,30.7 47.4,27.6 47.7,25.7 49.5,24.4 48.8,23.2 44.2,17.7Z\"/><path d=\"M46.5,14.7 44.7,12.9 44.9,12.1 43.6,11.3 43.3,10.8 41.1,10.2 40.9,9.6 39.5,8.9 38.8,8.0 37.3,7.6 34.4,7.4 33.3,6.3 31.4,6.2 29.2,5.8 25.7,5.2 22.9,3.4 19.1,2.3 16.6,1.6 15.2,1.8 13.8,3.6 12.8,6.6 11.5,8.5 12.4,8.7 12.6,10.5 11.5,11.5 8.9,13.7 9.7,13.7 9.3,14.4 7.7,16.0 6.5,18.6 7.7,18.9 8.4,19.5 10.9,19.4 10.5,21.3 9.8,23.1 8.8,25.2 9.2,26.3 11.8,27.1 14.1,28.1 14.7,27.8 15.0,26.7 16.6,26.6 19.3,25.2 20.7,24.8 21.0,25.5 20.2,26.9 20.3,29.3 21.3,30.5 23.7,29.8 26.7,27.6 27.9,26.2 29.6,26.1 32.2,27.2 33.5,26.2 35.1,25.1 36.7,25.1 39.6,26.4 43.6,29.0 46.1,30.7 47.3,27.6 47.6,25.0 46.7,22.3 48.3,23.5 49.5,24.4 48.9,23.3 47.0,21.4 44.3,18.3 44.0,17.0 44.6,16.4Z\" stroke-width=\".72\"/></svg>","<svg viewBox=\"0 0 56 34\"><path class=\"contour\" d=\"M44.3,15.5 43.2,14.9 43.3,12.7 41.3,11.2 41.1,8.6 40.1,6.1 38.1,4.5 36.4,3.3 33.8,2.3 28.3,2.3 27.2,1.5 25.6,2.9 25.1,2.2 22.3,2.9 21.9,3.6 19.4,4.3 16.4,7.2 13.5,11.7 12.4,16.1 11.7,20.2 12.2,20.9 13.7,21.7 13.0,22.8 13.8,25.4 15.7,26.9 17.7,28.9 19.8,30.5 23.2,32.3 26.9,32.5 31.3,31.9 34.7,30.2 36.9,28.6 39.1,26.5 41.0,23.3 42.1,20.3 42.9,19.6 43.8,19.7 43.5,17.9 44.3,17.7Z\"/><path d=\"M44.3,15.6 43.5,15.0 43.2,14.1 43.4,12.8 42.9,12.3 41.6,11.9 41.5,10.5 41.1,8.9 40.7,7.1 39.9,5.8 38.0,4.3 36.1,3.1 33.8,2.4 31.0,2.2 28.2,2.3 27.1,1.5 25.8,2.8 25.1,2.2 24.2,2.9 23.7,2.6 23.2,3.0 22.3,3.0 21.9,3.6 20.6,3.9 20.4,3.9 19.6,4.2 18.3,5.2 16.3,7.2 14.8,9.3 13.5,11.8 12.6,15.0 12.2,18.5 11.8,20.2 12.4,20.9 13.7,21.6 13.7,22.3 13.0,22.7 13.7,23.9 13.8,25.4 14.3,24.4 14.7,25.8 15.6,26.9 15.7,26.4 16.4,27.0 17.8,29.0 19.7,30.4 21.6,31.5 23.2,32.3 26.1,32.5 28.9,32.4 31.3,31.9 34.3,30.4 36.6,28.9 39.3,26.0 41.0,23.1 42.0,20.5 43.1,19.1 43.8,19.6 43.3,17.5 44.2,17.7 44.0,16.9Z\" stroke-width=\".72\"/></svg>"];
const shapes=['浅贝','垂翼','双峰','蓝隙','三汊'];
const credit=['Foldformed Bowl','Stolen Moments','Foldformed Bowl 5','FF Bowl #7','FF Bowl 6'];
const author=j=>j===0?'Hayley Tsang Sather':'Ed Lay';
const photos=['https://hayleytsangsather.wordpress.com/2016/02/29/foldformed-bowl/','https://www.foldforming.org/edlayspotlight.html'];
const intro=['从同向的长褶开始。左后沿细褶向前穿过，口沿留下一高一低。','一道弯往下翻，另一边平挑出去。转到侧面看翼根和器壁相接的地方。','两重高峰之间压出斜向长脊，前沿折下一块三角片。','当几条沟向同一处收紧，蓝色和铜红色之间的亮边会改变方向。','三道内收的楔形把器壁分为三瓣。近看时区分成形的宽沟和釉面的小纹。'];
const modeNames=['成形','两种顺序','换记忆','对图'];
const matNames=['原作色','氧化铜','亮银','黑铁','青铜','黄铜','陨铁纹','烧灼色'];
const glazes=['#a8552e,#663526','#9c591e,#457362','#a87138,#17575a','#256d61,#243d81','#24754c,#c58b22'];
const lamps=[7,24,45,25,34];
const defaults=[19,23.5,27,32,63];
const pairLabels=[['A  先压褶','B  先起底'],['两种都取 A','两种都取 B'],['伸缩 A · 弯曲 A','伸缩 B · 弯曲 A'],['伸缩 A · 弯曲 B','伸缩 B · 弯曲 B'],['伸缩 A · 弯曲 A','伸缩 A · 弯曲 B'],['伸缩 B · 弯曲 A','伸缩 B · 弯曲 B']];
const pairs=[[0,1],[2,5],[2,4],[3,5],[2,3],[4,5]];
const playIcon='<svg viewBox="0 0 24 24"><path d="M7 4 20 12 7 20Z"/></svg>';
const pauseIcon='<svg viewBox="0 0 24 24"><path d="M6 5h4v14H6zm8 0h4v14h-4Z"/></svg>';
const j0=round(num('form',num('id',2,0,4),0,4)),mode0=round(num('mode',0,0,3));
const st={j:j0,mode:mode0,route:round(num('route',0,0,1)),mat:round(num('mat',0,0,7)),
   t:num('t',mode0===2?50:72,mode0===2?50:0,72),rate:num('rate',1,.1,4),case:round(num('case',1,1,5)),
   paint:bit('area'),forces:bit('forces'),ref:!bit('clean'),outline:!bit('nolip'),delta:!bit('noarrows'),
   lamp:num('lamp',lamps[j0],-9999,9999),zoom:num('zoom',1,.45,4.5),yaw:num('yaw',0,-3600,3600),
   elev:num('elev',defaults[j0],-89.99,89.99),dark:bit('dark'),wide:bit('wide'),spin:bit('spin'),
   paused:true,ready:false};
let model,session=0,waiting=false,scene,lastError='',timer=0,dirty=0,lastTime=0,stills=0,turning=null;
let w=1,h=1,D=1,stacked=false,viewport=[],pausedAt=0,rule=0,init=true;
let preview=null,explain=false,wasPlaying=false,hover=null,latest=null,quality=1;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const combo=()=>st.mode===1||st.mode===2, start=()=>st.mode===2?50:0, pid=()=>st.mode===2?st.case:0;
const workTracks=()=>combo()?pairs[pid()]:[st.route];
const fixed=()=>st.mode===3;
function fail(e){
 waiting=false;st.ready=false;st.paused=true;lastError=e&&e.message||String(e);
 $('loading').textContent=lastError;$('loading').hidden=false;
 console.error(lastError)
}
function swatches(){
 const pal=[
  'linear-gradient(140deg,'+glazes[st.j]+')',
  'linear-gradient(132deg,#4b2819,#edb385 39%,#9b4225 64%,#422219)',
  'linear-gradient(135deg,#3c5258,#ecf6fb 30%,#777d81 52%,#e0e3e6 74%,#5d6978)',
  'linear-gradient(125deg,#131314,#4d5359 44%,#161c20 58%,#242b2e)',
  'linear-gradient(148deg,#493119,#c4924b 37%,#83784c 56%,#376456 64%,#473219)',
  'linear-gradient(135deg,#856731,#f8d889 31%,#b08730 60%,#f1cf7c 84%,#bc702d)',
  'repeating-linear-gradient(32deg,#21221e 0 3px,#747c7c 3px 6px,#afb6b5 6px 7px)',
  'linear-gradient(136deg,#b57836,#bd6e53 25%,#5b376b 44%,#365c9a 60%,#428d81 74%,#5b3845)'];
 $('metals').innerHTML=matNames.map((s,i)=>'<button data-mat="'+i+'" title="'+s+'" aria-label="'+s+'"><i style="background:'+pal[i]+'"></i></button>').join('');
 $('finishName').textContent=matNames[st.mat]
}
function mark(elem,on){
 elem.classList.toggle('on',!!on);
 elem.setAttribute('aria-pressed',String(!!on))
}
function choose(key,label,on,t=''){
 return '<button data-key="'+key+'" '+(t?'title="'+t+'" ':'')+'class="'+(on?'on':'')+'" aria-pressed="'+!!on+'">'+label+'</button>'
}
function setControls(){
 const pair=combo();
 document.body.classList.toggle('combo',pair);
 root.classList.toggle('night',st.dark);root.classList.toggle('nocap',bit('nocap'));
 $('studies').querySelectorAll('button').forEach((e,k)=>mark(e,st.mode===k));
 $('shapes').querySelectorAll('button').forEach((e,k)=>mark(e,st.j===k));
 $('metals').querySelectorAll('button').forEach((e,k)=>mark(e,st.mat===k));
 $('finishName').textContent=matNames[st.mat];$('edition').textContent='0'+(st.j+1)+' / 05';
 $('title').textContent=shapes[st.j];
 $('credit').innerHTML=author(st.j)+'<br>'+credit[st.j];
 $('turn').disabled=fixed();mark($('dark'),st.dark);
 const route=choose('swap',st.route?'B · 先起底':'A · 先压褶',true,'点击切换工序');
 const area=choose('area','面积',st.paint,'局部面积相对平片的变化');
 const arrows=choose('delta','差异',st.delta,'连线只表示口沿材料点的投影差');
 const tools=choose('forces','工具力',st.forces,'显示 180 个材料点的工具力');
 const both=choose('both','都换',st.case===1);
 const stretch=choose('stretch','只换伸缩',st.case===2||st.case===3);
 const bend=choose('bend','只换弯曲',st.case>=4);
 const buttonSets=[route+tools+area,arrows+tools+area,both+stretch+bend,
   route+choose('outline','口沿',st.outline)+choose('ref','外轮廓',st.ref)];
 $('choose').innerHTML=buttonSets[st.mode];
 $('choose').querySelectorAll('button').forEach(b=>b.onclick=()=>action(b.dataset.key));
 const k=$('key');
 if(st.mode===2){
    k.innerHTML=st.case===1?'第 50 刻统一形状，速度归零':'<button id="base" aria-label="切换固定记忆来源">固定'+(st.case<4?'弯曲':'伸缩')+'为 '+(st.case%2?'B':'A')+'　⇄</button>';
    k.style.pointerEvents='auto';if($('base'))$('base').onclick=()=>action('base')
 }else{
    k.style.pointerEvents='none';
    k.textContent=fixed()?'固定机位 · 1000 × 810':st.paint?'蓝色收缩　橙色扩张　±23%':st.forces?'180 个采样点 · 青弱橙强':pair?'同一副终模 · 同一机位':''
 }
 const L=pairLabels[pid()];
 $('tagL').textContent=L[0];$('tagR').textContent=L[1];
 $('tagL').hidden=$('tagR').hidden=!pair;
 $('compareBox').hidden=!pair;
 $('notes').innerHTML=fixed()?'<span style="background:#087f86"></span>口沿<span style="background:#c65425"></span>外轮廓':
    st.mode===2?'两份记忆取自合模时刻':st.paint?'相邻面加权 · 色标在两端饱和':st.forces?'箭头从施力一侧指向片面':pair?'折线按同一比例显示':'拖动旋转　滚轮或双指缩放';
 const marks=st.mode===2?[[50,'同形'],[56,'撤力'],[64,'松弛'],[72,'末帧']]:
      [[0,'平片'],[22,pair?'换序':st.route?'压褶':'起底'],[44,'合模'],[56,'撤力'],[72,'末帧']];
 const el=$('marks');
 el.innerHTML=marks.map(([t,k])=>'<button style="left:'+((t-start())/(72-start())*100)+'%" data-t="'+t+'">'+k+'</button>').join('');
 el.querySelectorAll('button').forEach(e=>e.onclick=()=>seek(+e.dataset.t));
 $('time').min=start();$('speed').textContent=st.rate+'×';
 updatePlay()
}
function updatePlay(){
 const label=st.paused?(st.t>=72?'重播':'播放'):'暂停';
 $('play').innerHTML=st.paused?playIcon:pauseIcon;
 $('play').setAttribute('aria-label',label);$('play').title=label
}

function phase(){
 const t=st.t;
 if(st.mode===2)return t===50?'统一起点':t<56?'卸力中':t>=72?'自由松弛 · 末帧':'自由松弛';
 if(t<.001)return '原片';
 if(t>=56)return t>=72?'松手后 · 末帧':'自由松弛';
 if(t>=51)return '撤去工具力';
 if(t>=44)return '同模收口';
 if(st.mode===1)return t<22?'第一步':'交换工序';
 const q=t-22*st.route;
 if(q>=0&&q<22)return '压褶 · 第'+['一','二','三'][min(2,floor(q/7))]+'组';
 return '起底 · 收边'
}
function reading(){
 const t=st.t;
 return sampleRow(st.mode===1?model.pair:model.restart[st.case-1],(t-start())*2)
}
function updateLive(){
 const t=st.t;
 $('clock').innerHTML='<b>'+t.toFixed(1)+'</b><span> / 72</span>';
 $('time').value=t;$('time').style.setProperty('--pc',((t-start())/(72-start())*100)+'%');
 $('step').textContent=phase();
 const marks=Array.from($('marks').children);
 marks.forEach((el,j)=>el.classList.toggle('on',+el.dataset.t<=t&&(j===marks.length-1||+marks[j+1].dataset.t>t)));
 const A=sampleRow(model.info[st.route],t*2),B=sampleRow(model.strain[st.route],t*2);
 const short=w<720;
 let note;
 if(combo()){
   const diff=reading();
   note=(short?'去刚体差 ':'去除整体转动和平移 · 形变差 ')+diff[2].toFixed(5);
   $('compareBox').textContent=(short?'原机位口沿差 ':'原机位口沿平均错开 ')+diff[3].toFixed(diff[3]<1?3:2)+' px'
 }else if(fixed()){
   note='口沿误差 '+A[2].toFixed(2)+' px';
   const q=[50,56,72].indexOf(t);
   if(q>=0)note+='　轮廓重合 '+(100*model.shape[st.route][q][3]).toFixed(1)+'%'
 }else if(st.paint){
   note=(short?'总面积 ':'相对初始总面积 ')+((B[7]-1)*100>0?'+':'')+((B[7]-1)*100).toFixed(2)+'%';
   if(!short)note+='　主伸长范围 '+B[0].toFixed(2)+' 至 '+B[3].toFixed(2)
 }else if(st.forces){
   note=(short?'工具力合计 ':'各节点工具力模长之和 ')+A[3].toFixed(4)
 }else{
   note='起伏 '+A[1].toFixed(3)+(short?'　':' 模型长度　')+(short?'塑耗 ':'累计塑性耗散 ')+(A[4]+A[5]).toFixed(4)
 }
 $('datum').textContent=note
}
function rectangle(){
 const tiny=w<=720&&h>530,short=h<=530;
 const style=getComputedStyle(root);
 const top=embed?0:parseFloat(style.getPropertyValue('--nav'));
 const tail=embed?0:$('transport').getBoundingClientRect().height;
 let y0=embed?(combo()&&!bit('nocap')?36:6):tiny?(h<=672?top+110:top+143):short?top+34:top+68;
 if(tiny&&combo()&&!embed)y0=max(y0,$('studybar').getBoundingClientRect().bottom+23);
 const y1=embed?h-(combo()&&!bit('nocap')?37:5):h-tail-(tiny?(h<=672?78:109):short?20:48);
 stacked=combo()&&(w<.94*h||tiny);
 let lo,hi;
 if(embed){lo=w*.025;hi=w-lo}
 else if(tiny){lo=w*.018;hi=w-lo}
 else if(short||h<=625){lo=60;hi=w-62}
 else{lo=w<1040?113:min(188,w*.125);hi=w-(w<1040?90:119)}
 const gap=w>900?30:12;
 const cx=(lo+hi)/2,cy=(y0+y1)/2;
 if(!combo())return [[cx,cy,hi-lo,max(y1-y0,100),0,0,w,h]];
 const empty=bit('nocap')?1:19;
 if(stacked){
   const dh=max(78,(y1-y0-gap-empty)*.5),y=round(cy);
   return [[cx,y0+dh*.5,hi-lo,dh,0,0,w,y],
           [cx,y1-dh*.5,hi-lo,dh,0,y,w,h-y]]
 }
 const left=max(lo,w-hi);
 const dw=w/2-left-gap*.5;
 return [[left+dw*.5,cy+empty*.5,dw,y1-y0-empty,0,0,floor(w/2),h],
    [w-left-dw*.5,cy+empty*.5,dw,y1-y0-empty,floor(w/2),0,w-floor(w/2),h]]
}
function size(){
 const ww=stage.clientWidth,hh=stage.clientHeight;
 if(!ww||!hh)return;
 w=ww;h=hh;
 const target=preview?.dpr||min(2.25,max(devicePixelRatio,quality?1.28:1),sqrt((quality?2850000:760000)/(w*h)));
 const W=max(2,round(w*target)),H=max(2,round(h*target));
 if(stage.width!==W||stage.height!==H){stage.width=W;stage.height=H}
 D=stage.width/w;
 const overlays=$('guide');overlays.setAttribute('viewBox','0 0 '+w+' '+h);
 viewport=rectangle();
 if(combo()){
   for(const [i,tag] of [$('tagL'),$('tagR')].entries()){
      const [x,y,tw,th]=viewport[i];
      tag.style.left=x+'px';tag.style.top=max(2,y-th*.5-(stacked?17:18))+'px'
   }
 }
}
function camOf(){
 if(fixed())return eye(0,model.image[3]);
 return eye(st.yaw,st.elev)
}
function bounds(R,frames){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const frame of frames){
    const x=frame.position;
    for(let k=0;k<x.length;k+=3){
       const a=x[k],b=x[k+1],c=x[k+2];
       const u=R[0][0]*a+R[0][1]*b+R[0][2]*c,v=R[1][0]*a+R[1][1]*b+R[1][2]*c;
       x0=min(x0,u);x1=max(x1,u);y0=min(y0,v);y1=max(y1,v)
    }
 }
 return [(x0+x1)*.5,(y0+y1)*.5,x1-x0,y1-y0]
}
function camera(views,frames){
 const R=camOf(),[sx,sy,tw,th]=views[0];
 const [x0,y0,dx,dy]=bounds(R,frames);
 let unit=min(tw/max(.22,dx),th/max(.22,dy))*.94;
 let x=x0,y=y0;
 if(fixed()){
    // 相机与图像坐标在成形过程中始终固定，缩放围绕同一参考视口。
    const [cu,cv,scale]=model.image;
    const ref=model.outline;
    const l=min(...ref.map(d=>d[0])),r=max(...ref.map(d=>d[0])),b=max(...ref.map(d=>d[1])),a=min(...ref.map(d=>d[1]));
    unit=min(tw/(r-l),th/(b-a))*scale*.935;
    x=(.5*(l+r)-cu)/scale;y=(cv-.5*(b+a))/scale
 }else if(st.wide){
    const [,,flatWidth,flatHeight]=bounds(R,[{position:model.blank}]);
    const constant=min(tw/max(flatWidth,.25),th/max(flatHeight,1.26))*.935;
    unit=min(unit,constant*(1.+.12*smooth(24,48,st.t)))
 }
 const k=unit*st.zoom;
 return {R,x,y,unit:k}
}
function draw(){
 if(!st.ready||waiting||!model)return;
 if(!viewport.length)size();
 const idx=workTracks(),frames=idx.map(i=>stateFor(model,i,st.t,st.paint&&st.mode<2));
 const cam=camera(viewport,frames);
 const scales=[];
 for(const [i,f] of frames.entries()){
    const [cx,cy,dw,dh,bx,by,bw,bh]=viewport[i];
    const x0=round(bx*D),x1=round((bx+bw)*D),y0=round((h-by-bh)*stage.height/h),y1=round((h-by)*stage.height/h);
    const sc=cam.unit;
    const shift=[(cx-bx-cam.x*sc)*2/bw-1,1.-(cy-by+cam.y*sc)*2/bh];
    const opt={box:[x0,y0,x1-x0,y1-y0],shift,pxu:sc*D,yaw:fixed()?0:st.yaw,
         elev:fixed()?model.image[3]:st.elev,j:st.j,material:st.mat,lamp:st.lamp,dark:Number(st.dark),
         finish:st.mat?1:smooth(56,66,st.t),paint:st.paint&&st.mode<2?1:0,
         forces:st.forces&&st.mode<2,simple:quality===0,thick:.0091};
    const result=scene.draw(model,f,opt);
    if(result.error)throw Error('WebGL2 '+result.error);
    scales.push({cx,cy,sc})
 }
 latest={cam,frames,scales};
 overlay(latest);
 updateLive();stills++
}

function overlay({cam,frames,scales}){
 const svg=$('guide');
 if(!fixed()&&(!combo()||(st.mode===1&&!st.delta))){svg.innerHTML='';return}
 const fmt=n=>n.toFixed(2);
 const line=(v,c,style,opacity=1,w=1.6)=>'<path d="M'+v.map(x=>fmt(x[0])+','+fmt(x[1])).join(' ')+'Z" stroke="'+c+'" stroke-width="'+w+'" opacity="'+opacity+'" stroke-linejoin="round" fill="none" '+style+'/>';
 const orange=st.dark?'#ffad65':'#c3501e',teal=st.dark?'#6ee1e4':'#007684';
 let html='';
 if(fixed()){
    const [ox,oy,k]=model.image;
    const {cx,cy,sc}=scales[0];
    const convert=([u,v])=>[cx+sc*((u-ox)/k-cam.x),cy+sc*((v-oy)/k+cam.y)];
    if(st.ref)html+=line(model.outline.map(convert),orange,'stroke-dasharray="5 3"',.96,2.15);
    if(st.outline)html+=line(model.reference.map(convert),teal,'',1,1.4)
 }else{
    const xy=frames.map(o=>Array.from(model.border,i=>project(cam.R,vec(o.position,i))));
    for(let j=0;j<2;j++){
       const {cx,cy,sc}=scales[j],z=1-j;
       const A=v=>[cx+sc*(v[0]-cam.x),cy-sc*(v[1]-cam.y)];
       const p=xy[j].map(A),q=xy[z].map(A);
       const [,,,,x,y,l,b]=viewport[j];
       html+='<clipPath id="cut'+j+'"><rect x="'+x+'" y="'+y+'" width="'+l+'" height="'+b+'"/></clipPath><g clip-path="url(#cut'+j+')">';
       if(st.t<44){
          html+=line(q,z?orange:teal,'stroke-dasharray="4 4"',.72,1.3)
       }else{
          // 仅放大标记。金属表面、口沿和数值均按原轨迹显示。
          const gain=st.mode===2&&st.case>=4?150:10;
          const shown=st.delta;
          if(shown){
             for(let i=0;i<p.length;i+=6){
                const [u,v]=p[i],dx=q[i][0]-u,dy=q[i][1]-v;
                if(hypot(dx,dy)*gain<.86)continue;
                const X=u+gain*dx,Y=v+gain*dy;
                html+='<path d="M'+fmt(u)+' '+fmt(v)+'L'+fmt(X)+' '+fmt(Y)+'" stroke="'+(z?orange:teal)+'" stroke-width="1.2" opacity=".85"/>';
                html+='<circle cx="'+fmt(X)+'" cy="'+fmt(Y)+'" r="1.65" fill="'+(z?orange:teal)+'"/>'
             }
          }
       }
       if(st.delta)html+=line(p,j?orange:teal,'',.87,1.2);
       html+='</g>'
    }
 }
 svg.innerHTML=html;
 if(combo()){
    const msg=st.t<44?'虚线为另一件的口沿':'线段指向另一件 · 长度 ×'+(st.mode===2&&st.case>=4?150:10);
    if(st.delta)$('notes').textContent=msg;
    if(st.mode===2){
       const before=pairLabels[pid()][0];
       const txt=st.delta?' · 线段 ×'+(st.case>=4?150:10):'';
       $('tagL').textContent=before+txt;$('tagR').textContent=pairLabels[pid()][1]
    }else{
       $('tagL').textContent=pairLabels[0][0]+(st.delta&&st.t>=44?' · 线段 ×10':'')
    }
 }
}
function invalidate(resize=false){
 if(resize)viewport=[];
 dirty++;
 if(!timer)timer=requestAnimationFrame(tick)
}
function tick(now){
 timer=0;
 const dt=lastTime?min(.15,(now-lastTime)/1000):0;
 lastTime=now;
 if(!st.ready||waiting||document.hidden||explain)return;
 const moving=!st.paused||st.spin||turning;
 if(!st.paused){
    const pace=st.mode===2?2.7:4.9;
    st.t+=dt*st.rate*pace;
    if(st.t>=72){
       st.t=72;
       if(bit('loop')){st.t=start()}
       else{st.paused=true;updatePlay()}
    }
 }
 if(st.spin&&!fixed())st.yaw+=dt*12;
 if(turning){
   const s=smooth(0,930,now-turning.time);
   st.elev=interpolate(turning.from,turning.to,s);
   st.yaw=turning.a+s*25;
   if(s>=1)turning=null
 }
 if(moving||dirty){dirty=0;try{draw()}catch(e){fail(e);return}}
 if(!st.paused||st.spin||turning)invalidate()
}
function play(resume=true){
 if(!resume){st.paused=true;pausedAt=performance.now()}
 else{
   if(st.t>=72-.00001)st.t=start();
   st.paused=false;lastTime=0
 }
 updatePlay();invalidate()
}
function seek(t){
 st.t=clamp(t,start(),72);
 play(false)
}
function cameraReset(){
 st.yaw=0;st.elev=defaults[st.j];st.zoom=1;st.spin=false;turning=null;
 st.lamp=lamps[st.j];invalidate()
}
async function load(){
 const id=++session,j=st.j;
 waiting=true;st.ready=false;
 $('loading').textContent='正在展开平片';
 const delayed=setTimeout(()=>{if(id===session&&waiting)$('loading').hidden=false},160);
 try{
   const p=await loadPlate(j);
   if(id!==session)return;
   await Promise.all(workTracks().map(k=>track(p,k)));
   if(id!==session)return;
   model=p;waiting=false;st.ready=true;st.t=clamp(st.t,start(),72);
   swatches();setControls();viewport=[];lastTime=0;
   draw();
   $('loading').hidden=true;
   invalidate()
 }catch(e){if(id===session)fail(e)}
 finally{clearTimeout(delayed)}
}
function action(key){
 if(waiting)return;
 if(key==='swap'){
   st.route=1-st.route;load();return
 }
 if(['both','stretch','bend','base'].includes(key)){
    st.case=key==='both'?1:key==='stretch'?2:key==='bend'?4:st.case%2?st.case-1:st.case+1;
    load();return
 }
 if(key==='forces'&&st.t>=56&&!st.forces){st.t=st.route===0?12:17;play(false)}
 if(key==='area'&&st.t===0&&!st.paint){st.t=46;play(false)}
 if(key==='forces'&&!st.forces)st.paint=false;
 if(key==='area'&&!st.paint)st.forces=false;
 if(key==='area')key='paint';
 st[key]=!st[key];setControls();invalidate()
}
function changeMode(k){
 st.mode=k;
 st.delta=true;st.paint=false;st.forces=false;st.spin=false;
 if(k===2){st.t=50;st.case=1;st.paused=false}
 else if(k===3){st.t=72;st.paused=true}
 else if(k===1){st.t=22;st.paused=true}
 else{st.t=72;st.paused=true}
 cameraReset();load()
}
function chooseShape(k){
 if(st.j===k)return;
 st.j=k;cameraReset();load()
}
function setMat(k){
 st.mat=k;st.paint=false;st.forces=false;setControls();invalidate()
}

function strokes(m){
 const svg=a=>a.map(p=>(140+66*p[0]).toFixed(2)+','+(142-66*p[1]).toFixed(2)).join(' ');
 const col=['#a35d27','#087e80','#854260'];
 const border=svg(Array.from(m.border,k=>vec(m.blank,k)));
 return '<svg viewBox="0 0 280 274" aria-label="估计的平片及三组施压线"><path fill="var(--faint)" stroke="var(--ink)" stroke-width="1.3" d="M'+border+'Z"/>'+
    m.paths.map((p,i)=>'<polyline points="'+svg(p)+'" stroke="'+col[m.sets[i]]+'" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>').join('')+'</svg>'
}
function read(){
 if(!st.ready)return;
 const j=st.j,p=model;
 const score=k=>p.shape[k][2];
 const report=p.restart.map(t=>t.at(-1));
 $('docTop').textContent='一片成器　/　'+shapes[j];
 $('copy').innerHTML=`
 <h3>从照片读到的部分</h3>
 <p>${intro[j]} 原作是 ${author(j)} 的 <a href="${photos[j===0?0:1]}" target="_blank" rel="noreferrer">${credit[j]} ↗</a>。中文名只用于辨认本次练习。${j===0?'作者记录过折、敲、展开、退火和着色，提到用圆片、各折同向。':'作品页记录了铜胎和珐琅。现有照片没有交代这件器物的实际成形顺序。'}</p>
 ${strokes(p)}
 <p>这张图是拟合的初始平片。褐、青、紫分别标出三组压褶的大致路径，共 ${p.paths.length} 道。折痕在遮挡处的延续、片料尺寸、模具和背面形状都是估计。</p>
 <h3>先做哪一步</h3>
 <p>A 先压三组褶，再起底。B 先起底，再压三组褶。两步各占 22 刻。第 44 至 50 刻收进同一副软模，51 至 56 刻松开，继续计算到 72 刻。每刻含两个隐式时间步，播放速度另定。</p>
 <p>箭头来自 180 个固定材料点，指向工具施力的方向。橙色较强，青色较弱，长度按力的平方根压缩并封顶。部分箭头会被器壁挡住。面积图表示相邻三角面面积相对平片的变化，蓝色收缩，橙色扩张。</p>
 <table><thead><tr><th>原参考机位</th><th>A 末帧</th><th>B 末帧</th></tr></thead><tbody>
 <tr><td>口沿平均误差</td>${[0,1].map(k=>'<td>'+score(k)[0].toFixed(2)+' px</td>').join('')}</tr>
 <tr><td>外轮廓交并比</td>${[0,1].map(k=>'<td>'+(100*score(k)[3]).toFixed(2)+'%</td>').join('')}</tr>
 <tr><td>离散功差 / 工具功</td>${[0,1].map(k=>'<td>'+(p.check0[k][4]*100).toFixed(2)+'%</td>').join('')}</tr>
 </tbody></table>
 <p>“对图”里青线是手工描出的口沿，橙色虚线是外轮廓。误差在 1000 × 810 参考窗口内计算，沿两条线分别取点到另一条线求最近距离后平均。交并比比较轮廓所围的面积。这张图参与过建形，不能当成对深度与工序的独立检验。</p>
 <h3>姿态相同，内部还记得什么</h3>
 <p>把两件在第 50 刻的位置逐点平均，速度归零。分别交换边上存下的伸缩和弯曲记忆，再让它们经历完全相同的卸力过程。下表比较两件松开后对应口沿点的平均投影差。点击“固定为 A”能换到另一组对照。</p>
 <table><thead><tr><th>换入的记忆</th><th>另一项取 A</th><th>另一项取 B</th></tr></thead><tbody>
 <tr><td>只换伸缩</td><td>${report[1][3].toFixed(3)} px</td><td>${report[2][3].toFixed(3)} px</td></tr>
 <tr><td>只换弯曲</td><td>${report[3][3].toFixed(3)} px</td><td>${report[4][3].toFixed(3)} px</td></tr>
 </tbody></table>
 <p>两种都换，口沿差 ${report[0][3].toFixed(3)} px。合模前虚线为另一件的口沿，合模后的短线从当前位置指向另一件。只把短线长度乘以 10 或 150，表面始终是模拟坐标，度量始终用原机位。形变差按初始面积加权，去除整体转动和平移。</p>
 <h3>还没量到的部分</h3>
 <p>三角薄片有惯性、阻尼和塑性记忆，受分布式弹簧驱动。这里没有测真实铜片的力学常数，没有模拟锤击接触、摩擦、退火或搪烧。颜色、锤纹、陨铁纹和氧化斑由程序生成，切换表面不会换材料方程。第 56 刻后原作色逐渐显出，只是为了观察上色的影响。</p>
 <p>当前网格逐段检查过中面穿插。${j===1?'垂翼在另一组 26 圈的粗网格上两种工序都发生穿插，已保留为反例。':''}用于显示的倒圆与壳厚另算。一个观察时刻不能说明它已静止。</p>
 <p><a href="力学模型.md" target="_blank">方程和几何检查</a>　<a href="复算.md" target="_blank">复算方法</a>　<a href="NOTES.md" target="_blank">试验记录</a></p>
 <small>空格播放或暂停，方向键旋转，逗号和句号逐步查看。滚轮或双指缩放。点灯光图标转动照明，也可以按住它左右拖动。嵌入页可点画面暂停。</small>`;
 wasPlaying=!st.paused;explain=true;play(false);
 $('reader').showModal();$('reader').querySelector('.inside').scrollTop=0
}
function events(){
 $('studies').innerHTML=modeNames.map((s,i)=>'<button data-mode="'+i+'">'+s+'</button>').join('');
 $('shapes').innerHTML=shapes.map((s,i)=>'<button data-id="'+i+'" aria-label="'+s+'">'+iconPaths[i]+'<span>'+s+'</span></button>').join('');
 $('studies').onclick=e=>{const node=e.target.closest('button');if(node)changeMode(+node.dataset.mode)};
 $('shapes').onclick=e=>{const node=e.target.closest('button');if(node)chooseShape(+node.dataset.id)};
 $('metals').onclick=e=>{const node=e.target.closest('button');if(node)setMat(+node.dataset.mat)};
 $('about').onclick=read;$('close').onclick=()=>$('reader').close();
 $('reader').onclick=e=>{if(e.target===$('reader'))$('reader').close()};
 $('reader').onclose=()=>{explain=false;if(wasPlaying)play();else invalidate()};
 $('home').onclick=cameraReset;
 $('turn').onclick=()=>{
   if(fixed())return;
   st.spin=false;turning={from:st.elev,to:st.elev>=0?-max(35,defaults[st.j]):defaults[st.j],time:performance.now(),a:st.yaw};
   invalidate()
 };
 $('dark').onclick=()=>action('dark');
 let drag=null,suppress=false;
 $('lamp').onpointerdown=e=>{drag={x:e.clientX,v:st.lamp};suppress=false;$('lamp').setPointerCapture(e.pointerId)};
 $('lamp').onpointermove=e=>{
    if(drag&&abs(drag.x-e.clientX)>2){suppress=true;st.lamp=drag.v+(e.clientX-drag.x)*.87;invalidate()}
 };
 $('lamp').onpointerup=$('lamp').onpointercancel=()=>{drag=null};
 $('lamp').onclick=e=>{if(suppress&&e.detail){suppress=false;return}st.lamp=(st.lamp+30)%360;invalidate()};
 $('play').onclick=()=>play(st.paused);$('reset').onclick=()=>seek(start());
 $('time').oninput=e=>seek(+e.target.value);
 $('speed').onclick=()=>{
   const rates=[.25,.5,1,1.5,2];st.rate=rates[(rates.indexOf(st.rate)+1)%rates.length];$('speed').textContent=st.rate+'×'
 };
 const pointers=new Map();
 let moved=0,pinch=0,initial=0;
 function length(){const [a,b]=[...pointers.values()];return hypot(a.x-b.x,a.y-b.y)}
 stage.onpointerdown=e=>{
    st.spin=false;turning=null;stage.setPointerCapture(e.pointerId);stage.classList.add('held');
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1)moved=0;
    if(pointers.size===2){pinch=length();initial=st.zoom;moved=20}
 };
 stage.onpointermove=e=>{
    const p=pointers.get(e.pointerId);if(!p)return;
    const x=e.clientX,y=e.clientY,dx=x-p.x,dy=y-p.y;
    moved+=hypot(dx,dy);p.x=x;p.y=y;
    if(pointers.size===2&&!fixed())st.zoom=clamp(initial*length()/max(pinch,1),.53,4.5);
    else if(!fixed()){st.yaw-=dx*.34;st.elev=clamp(st.elev+dy*.32,-89.99,89.99)}
    invalidate()
 };
 stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(!pointers.delete(e.pointerId))return;
    if(pointers.size)return;
    stage.classList.remove('held');
    if(moved<4&&e.type==='pointerup'&&(embed||fixed()))play(st.paused)
 };
 stage.onwheel=e=>{if(fixed())return;e.preventDefault();st.zoom=clamp(st.zoom*Math.exp(-.00103*e.deltaY),.53,4.5);invalidate()};
 stage.ondblclick=cameraReset;
 window.addEventListener('keydown',e=>{
    if(explain||e.ctrlKey||e.altKey||e.metaKey||e.target.tagName==='INPUT')return;
    if(e.code==='Space'&&e.target.tagName!=='BUTTON')play(st.paused);
    else if(e.code==='Comma'||e.code==='Period')seek(round(2*st.t)/2+(e.code==='Comma'?-.5:.5));
    else if(e.code==='Home')cameraReset();
    else if(!fixed()&&e.key.startsWith('Arrow')){
       st.yaw+=e.key==='ArrowLeft'?-6:e.key==='ArrowRight'?6:0;
       st.elev=clamp(st.elev+(e.key==='ArrowUp'?6:e.key==='ArrowDown'?-6:0),-89,89);
       invalidate()
    }else return;
    e.preventDefault()
 });
 window.addEventListener('resize',()=>invalidate(true));
 document.addEventListener('visibilitychange',()=>{lastTime=0;invalidate(true)});
 stage.addEventListener('webglcontextlost',e=>{e.preventDefault();st.ready=false;$('loading').hidden=false;$('loading').textContent='正在恢复画面'});
 stage.addEventListener('webglcontextrestored',()=>{scene=studio(stage,quality);load()})
}

const api={
 get ready(){return st.ready&&!waiting},
 state:()=>({...st,frames:stills,width:w,height:h,stacked,quality,gl:scene?.gl.getError()??-1,error:lastError,cam:latest?.cam}),
 play,seek,
 get entry(){return model},
 get pose(){return latest},
 async set(opt={}){
   const keys=Object.keys(st).filter(k=>k!=='ready');
   const switched=opt.j!==undefined&&opt.j!==st.j;
   for(const key of keys)if(Object.hasOwn(opt,key))st[key]=opt[key];
   if(switched){
      if(!Object.hasOwn(opt,'lamp'))st.lamp=lamps[st.j];
      if(!Object.hasOwn(opt,'elev'))st.elev=defaults[st.j]
   }
   st.t=clamp(st.t,start(),72);
   if(opt.dpr)preview={dpr:opt.dpr};
   turning=null;
   if(!st.ready||model.id!==st.j||workTracks().some(k=>!model.X[k]))await load();
   else{setControls();viewport=[];draw();if(!st.paused||st.spin)invalidate()}
   return api.state()
 },
 render(t,opt={}){
   if(!st.ready||!st.paused)throw Error('等待所选轨迹，先暂停');
   const keys=['lamp','yaw','elev','zoom','mat','paint','forces','dark','delta'];
   keys.forEach(k=>{if(k in opt)st[k]=opt[k]});
   st.t=clamp(t,start(),72);draw();
   return api.state()
 }
};
window.__ruffledRim=api;
async function boot(){
 const gl=stage.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('当前浏览器未能开启 WebGL2。');
 const renderer=gl.getExtension('WEBGL_debug_renderer_info');
 const cpu=renderer&&/swiftshader|llvmpipe|software|warp/i.test(gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL));
 quality=bit('full')?1:bit('fast')||cpu?0:1;
 scene=studio(stage,quality);events();swatches();setControls();
 await load();
 if(st.ready&&!bit('paused')&&(!reduced||bit('play'))){
   if(params.has('t')&&!bit('play'))return;
   if(fixed()&&!bit('play'))return;
   if(st.t<72||bit('play'))play();
   else{
     const rev=session;
     setTimeout(()=>{
        if(session===rev&&!document.hidden&&!explain&&!pausedAt&&st.t===72&&st.paused&&!touched)play()
     },embed?1800:2500)
   }
 }
}
let touched=false;
addEventListener('pointerdown',()=>{touched=true},{capture:true});
addEventListener('wheel',()=>{touched=true},{passive:true});
boot().catch(fail)
})();
