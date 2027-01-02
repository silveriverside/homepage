'use strict';
(()=>{
const D=document,w=window;
const $=id=>D.getElementById(id);
const S=ScrollSheet,{clamp,rad,bounds}=S;
const {min,max,abs,round,floor,cos,sin}=Math;
const {plates,number,icon,key,keys,details,materials,stiffness,sections,thumb,family}=Portfolio;
const {save,pattern,obj,csv}=SpecimenFiles;
const view=$('view'),root=D.documentElement;
const params=new URLSearchParams(location.search);
const get=(k,b,a=0,h=1)=>{const v=Number(params.get(k));return params.has(k)&&Number.isFinite(v)?clamp(v,a,h):b};
const on=k=>params.get(k)==='1';
const embed=on('embed'),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const write=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text};
const many=(css,fun,node=D)=>node.querySelectorAll(css).forEach(fun);
const pressed=(el,active)=>{el.classList.toggle('active',active);el.setAttribute('aria-pressed',String(active))};
const hit=(word,f)=>$(word).addEventListener('click',f);
const set=(k,v)=>D.body.classList.toggle(k,v);
const total=plates.length,wrap=i=>(i+total)%total;
const mode0=floor(get('mode',0,0,4)),part=floor(get('case',6,0,total-1));
let mode=mode0,chosen=mode===4?14:part,lastChoice=part;
let material=get('coat',mode===4?1:plates[chosen][1],0,6)|0,keepCoat=Boolean(params.has('coat'));
let fine=!on('coarse'),align=get('align',1,0,2)|0;
let measureNow=null;
let test=get('test',3,1,7)|0;
let data=[],room,active=false,start=true,request=0,running=false,awaiting=0;
let az=0,el=0,light=0,zoom=1,pan=[0,0],mouseTip=[],interacting=false;
let dark=on('dark'),marks=on('lines'),stress=on('stress'),grid=on('grid');
let t=0,stage=0,rate=1,filter=-1,frameId=0,dirty=true,lastTime=0,lastQuality=0;
let prevKey='',caption='',screenMode=null,preview=[],readable=true;
let W=innerWidth,H=innerHeight,steps=[],fromBoot=false;
const T=()=>data[0]?.end||3.6;
const paired=()=>mode===2||mode===4;
const animated=()=>mode!==1&&mode!==3;
const letter=(v,unit='°')=>Math.abs(v)<.0001?'0.0'+unit:v.toFixed(1)+unit;
const portrait=()=>W<=730&&W/H<1.2||H>=W;
const showError=e=>{$('busy').hidden=true;$('error').hidden=false;write('error',e.message||String(e));console.error(e)};
function display(){
 set('embed',embed);set('show-labels',on('marks'));set('split',paired());set('pattern',mode===3);set('target',mode===1);
 root.classList.toggle('dark',dark);
 $('transport').hidden=!animated();$('labels').hidden=!paired();
 $('sub').hidden=![2,3,4].includes(mode);
 $('ribbon').hidden=!animated()||paired();
 $('variant').hidden=!paired();
 $('variant').dataset.kind=mode===2?'fit':'spring';
 $('play').setAttribute('aria-label',running?'暂停':'播放');
 $('play').innerHTML=icon(running?'pause':'play');
 $('lines').setAttribute('aria-pressed',String(marks));
 many('#sections button',b=>pressed(b,Number(b.dataset.mode)===mode));
 many('#palette button',b=>pressed(b,Number(b.dataset.coat)===material));
 write('finish',materials[material]);write('rate',rate+'×');
 const [title,,,,,hint]=plates[chosen];
 write('title',title);
 $('index').innerHTML='<b>'+number(chosen)+'</b> / '+total;
 write('family',family(chosen));
 write('hint',mode===3?'按右侧导出键，取一张带校尺的 A4 折线图。':mode===1?'按照平面上的边长拼合相邻的折面。可拖动翻到背面。':hint);
 $('prev').disabled=mode===4;$('next').disabled=mode===4;
 if(mode===4){
    $('variant').innerHTML=[1,2,3,4,5,6,7].map(j=>'<button data-test="'+j+'" class="'+(test===j?'active':'')+'" aria-pressed="'+(test===j)+'">'+(j<5?stiffness[j]/2+' 倍':j<7?(j===5?'22':'28')+' 段':'换曲线')+'</button>').join('');
    write('leftStamp',test===7?'双波弯面':test>=5?'16 段':'折痕刚度  2');
    write('rightStamp',test===7?'单波弯面':test>=5?(test===5?'22 段':'28 段'):'折痕刚度  '+stiffness[test]);
 }else if(mode===2){
    $('variant').innerHTML=['原姿','对齐','偏差'].map((v,j)=>'<button data-align="'+j+'" class="'+(align===j?'active':'')+'" aria-pressed="'+(align===j)+'">'+v+'</button>').join('');
    write('leftStamp','几何目标');
    if(align===2)$('rightStamp').innerHTML='0 <i class="heat"></i> ≥ 0.08 R';
    else write('rightStamp',align?'对齐后':'压折试算');
 }
 write('explain','');
 if(mode===3)write('explain','橙色谷折　·　蓝绿色山折');
 const caption0='旋折 · '+title+' / '+sections[mode];
 if(caption!==caption0){caption=caption0;D.title=caption}
 strip();
}
function strip(){
 if(!W)return;
 const size=parseFloat(getComputedStyle($('strip')).height)||50;
 const limit=$('strip').clientWidth;
 let n=min(11,floor((limit+6)/(size+clamp(W*.013,8,24))));
 if(portrait())n=min(9,floor((limit+5)/(size+clamp(W*.018,7,19))));
 n=max(3,n-(n%2===0?1:0));
 const stamp=n+'-'+chosen;
 if(prevKey===stamp)return;
 prevKey=stamp;
 $('railList').innerHTML=Array.from({length:n},(_,i)=>{
    const k=wrap(chosen+i-floor(n/2)),name=number(k)+' '+plates[k][0];
    return '<button data-id="'+k+'" class="'+(k===chosen?'active':'')+'" aria-label="'+name+'" title="'+name+'" aria-pressed="'+(k===chosen)+'">'+thumb(k)+'</button>';
 }).join('');
}

function fitHome(initial=false){
 const q=plates[chosen];az=q[2];el=q[3];light=q[4];zoom=1;pan=[0,0];
 if(initial){az=get('az',az,-720,720);el=get('el',el,-360,360);light=get('light',light,-180,180);zoom=get('zoom',1,.65,3.5)}
 if(mode===3){az=0;el=90;light=-15}
}
function timeMap(x,from,to){
 let k=1;
 while(k<steps.length-1&&steps[k][from]<x)k++;
 const a=steps[k-1],b=steps[k];
 return a[to]+clamp((x-a[from])/(b[from]-a[from]))*(b[to]-a[to]);
}
const clockNow=t=>timeMap(t,0,1),modelNow=t=>timeMap(t,1,0);
function track(){
 if(!animated())return;
 const a=data[0].meta.solver,r=a.rise,h=r+a.hold,o=h+a.out;
 steps=[[0,0,'平纸'],[r,6,'压住'],[h,8,'撤力'],[o,11.2,'松手'],[o+(T()-o)*.23,13.9,''],[T(),17.4,'末态']];
 for(const id of ['ticks','dots']){
    $(id).innerHTML=steps.map(([q,z,k])=>!k?'':(id==='ticks'?'<button data-time="'+q+'" style="left:'+z/17.4*100+'%">'+k+'</button>':'<i data-time="'+q+'" style="left:'+z/17.4*100+'%"></i>')).join('');
 }
 const pathFor=s=>{
   let path='';
   for(let k=0;k<s.times.length;k++){
      const x=s.times[k]/T()*150,y=42-s.values[16*k]*38/chartMax;
      path+=(k?'L':'M')+x.toFixed(2)+' '+y.toFixed(2);
   }
   return path;
 };
 chartMax=10;
 for(const s of data)if(s.times)for(let k=0;k<s.times.length;k++)chartMax=max(chartMax,s.values[16*k]*1.04);
 basePath=pathFor(data[0]);$('tail').setAttribute('d',basePath);
 $('guide').setAttribute('d',mode===4?pathFor(data[1]):'');
}
let basePath='',chartMax=1;
function stepTo(v){
 running=false;start=false;t=clamp(v,0,T());stage=animated()?clockNow(t):0;
 playUI();requestDraw();
}
function playUI(){
 $('play').setAttribute('aria-label',running?'暂停':'播放');
 $('play').innerHTML=icon(running?'pause':'play');
}
function play(reset=false){
 if(!active)return;
 if(!animated()){
    choose(chosen,0,{auto:true,material:true});
    return;
 }
 if(running&&!reset)running=false;
 else{
    if(reset||start||t>=T()-1e-6){t=0;stage=0}
    running=true;start=false;lastTime=0;
 }
 playUI();requestDraw();
}
function uiStats(m){
 if(!animated()){
   write('amount',mode===3?data[0].meta.cfg.m+' 臂':data[0].meta.hi.toFixed(1)+'°');
   write('unit',mode===3?'展开图':'曲线最大折角');
   return;
 }
 const q=t<.0001?'平纸':t<steps[1][0]?'压折':t<steps[2][0]?'保持':t<steps[3][0]?'卸力':t<T()-1e-6?'回弹':'末态';
 write('phase',q);write('time','τ '+t.toFixed(2));
 const v=stage/17.4;
 $('scrub').value=round(v*1e4);
 $('rail').style.setProperty('--travel',100*v+'%');
 many('#dots i',o=>o.classList.toggle('past',Number(o.dataset.time)<=t+1e-8));
 if(mode===4){
    write('amount',letter(m[0].metrics[0])+' / '+letter(m[1].metrics[0]));
    write('unit','两片平均折角');
 }else if(mode===2){
    write('amount',m[0].metrics[5].toFixed(3)+' R');write('unit','位置均方根差');
 }else{
    const a=m[0].metrics[0];
    write('amount',letter(a));write('unit','平均折角');
    const x=150*t/T(),y=42-a*38/chartMax;
    $('bead').setAttribute('cx',x);$('bead').setAttribute('cy',y);
    const s=data[0],j=S.search(s.times,t)[0];
    if(!s.paths)s.paths=basePath.slice(1).split('L');
    $('progress').setAttribute('d','M'+s.paths.slice(0,j+1).join('L')+'L'+x+' '+y);
 }
 if(mode===2&&align!==2)write('rightStamp',q+'　'+letter(m[0].metrics[0]));
}
async function choose(i,which,opt={}){
 const serial=++request;fromBoot=false;
 hidePop();active=false;running=false;
 $('error').hidden=true;
 clearTimeout(awaiting);awaiting=setTimeout(()=>{$('busy').hidden=false},210);
 try{
    const k=which===4?14:wrap(i);
    const pack=which===4?['d14',keys[test]]:[key(k,which,test,fine)];
    const states=await Promise.all(pack.map(id=>S.load(id)));
    if(serial!==request)return;
    mode=which;chosen=k;data=states;
    if(mode!==4)lastChoice=k;
    if(!opt.keep)fitHome(opt.boot);
    if(!opt.material&&!keepCoat)material=mode===4?1:plates[k][1];
    active=true;
    track();
    const cue=mode===4?(test===7?2.08:test>=5?2.03:2.19):mode===2?3.6:1.65;
    t=animated()?clamp(opt.auto?0:opt.t??cue,0,T()):0;
    stage=animated()?clockNow(t):0;
    start=opt.t===undefined&&!opt.auto;running=animated()&&!!opt.auto;
    lastTime=0;
    clearTimeout(awaiting);$('busy').hidden=true;
    display();requestDraw();
 }catch(e){if(serial===request){clearTimeout(awaiting);showError(e)}}
}

function physicalFrame(s){
 if(s.world)return s.world;
 if(!s.X)return s.frame;
 const b=bounds(s.X);
 // 先在整条轨迹上取一个包围球。压折时保持同一把尺。
 s.world={...b,r:Math.max(b.r,s.blank.r*.94)};
 return s.world;
}
function layout(){
 const clean=embed||D.body.classList.contains('hidden');
 let top=0,bottom=H,left=0,right=W;
 if(!clean){
    const r=id=>$(id).getBoundingClientRect();
    const slim=portrait();
    top=slim?r('tools').bottom+4:r('sections').bottom+14;
    bottom=D.querySelector('footer').getBoundingClientRect().top-9;
    if(paired()){
       top=Math.max(top,r('rightStamp').bottom+3);
       bottom=Math.min(bottom,r('sub').top-5);
       if(!slim)bottom=Math.min(bottom,r('meter').top);
       left=slim?7:50;
    }else if(!slim){
       left=Math.max(r('intro').right,r('palette').right)+8;
       if(H<=570)left=Math.max(r('title').width+22,134);
    }
    if(slim)bottom=Math.min(bottom,r('meter').top-3,r('finishes').height?r('finishes').top-7:H);
    if(mode===3)bottom=Math.min(bottom,r('sub').top-6);
    if(!slim)right=paired()?W-left:W-Math.max(left*.58,W-r('tools').left+8);
    if(!paired()&&!slim){
       const space=min(bottom-top,right-left);
       const center=clamp(W*.5,left+space*.49,right-space*.49);
       left=center-.5*space;right=center+.5*space;
    }
    if(slim&&!paired()){left=10;right=W-10}
 }
 if(clean){top=paired()&&on('marks')?34:0;bottom=H;left=0;right=W}
 const hh=Math.max(96,bottom-top),ww=Math.max(100,(right-left)/(paired()?2:1));
 let side=Math.min(hh,ww)*zoom;
 if(clean)side*=.924;
 const centerY=(top+bottom)*.5;
 const shiftX=paired()?0:((right+left)/(2*W)-.5);
 return {height:2.055*H/side,shift:[shiftX+pan[0],.5-centerY/H+pan[1]]};
}
function draw(now=performance.now()){
 frameId=0;if(!active)return;
 try{
    if(running){
       stage=min(17.4,stage+(lastTime?clamp((now-lastTime)/1e3,0,.18):0)*rate);lastTime=now;
       t=modelNow(stage);
       if(stage>=17.4-1e-6){running=false;playUI()}
    }
    const snapshots=data.map(s=>animated()?s.sample(t):{X:mode===3?s.flat:s.target});
    measureNow=mode===2&&align?SpiralRegistration.fit(data[0],snapshots[0].X):null;
    if(measureNow)snapshots[0]={...snapshots[0],X:measureNow.X};
    uiStats(snapshots);
    const lay=layout();
    const action=running||interacting;
    const scale=min(action?1.13:2.1,Math.sqrt((action?1040000:2850000)/Math.max(1,W*H)),action?Math.max(devicePixelRatio,1):Math.max(1.55,devicePixelRatio));
    const cw=round(W*scale),ch=round(H*scale);
    if(view.width!==cw||view.height!==ch){view.width=cw;view.height=ch}
    const o={az,el,light,plan:mode===3,...lay,surface:mode===3?0:material,marks:marks||mode===3,grid,stress:stress&&mode!==3,moving:action,dark};
    preview=[];
    for(let j=0;j<(paired()?2:1);j++){
       const i=mode===4?j:0,s=data[i],X=mode===2&&j===0?s.target:snapshots[i].X;
       const world=mode===1?s.frame:mode===3?s.blank:physicalFrame(mode===4?data[0]:s);
       const x=paired()&&j?floor(cw*.5):0,w=paired()&&!j?floor(cw*.5):cw-x;
       const style={...o,x,w,h:ch,world};
       if(j===1&&measureNow&&align===2)style.errors=measureNow.delta;
       room.draw(s,X,style);
       preview.push({s,X,style,metrics:snapshots[i].metrics});
    }
    fromBoot=true;
    if(running)requestDraw();
 }catch(err){running=false;showError(err)}
}
function requestDraw(){
 if(active&&!frameId)frameId=requestAnimationFrame(draw);
}
function resize(){
 W=w.innerWidth;H=w.innerHeight;prevKey='';
 strip();requestDraw();
}
function pointing(){
 clearTimeout(lastQuality);interacting=true;
 lastQuality=setTimeout(()=>{interacting=false;requestDraw()},132);requestDraw();
}
function turn(da,de){
 if(mode===3)return;
 az+=da;el=clamp(el+de,-89.99,90);pointing();
}
function scaleBy(f){zoom=clamp(zoom*f,.52,4.25);pointing()}
const pointers=new Map();
const nowX=e=>[e.clientX,e.clientY];
function touch(e){
 if(!pointers.has(e.pointerId))return;
 const a=pointers.get(e.pointerId),b=nowX(e);
 const dx=b[0]-a[0],dy=b[1]-a[1];
 if(pointers.size===2){
    const x=[...pointers.keys()].find(k=>k!==e.pointerId),pivot=pointers.get(x);
    const dist=u=>Math.hypot(u[0]-pivot[0],u[1]-pivot[1]);
    scaleBy(clamp(dist(b)/max(4,dist(a)),.5,2.));
    pan[0]+=dx*.5/W;pan[1]-=dy*.5/H;
 }else if(e.shiftKey||mode===3){
    pan[0]+=dx*(paired()?2:1)/W;pan[1]-=dy/H;pointing();
 }else turn(-dx*210/min(W,H),dy*150/min(W,H));
 pan[0]=clamp(pan[0],-.8,.8);pan[1]=clamp(pan[1],-.8,.8);
 pointers.set(e.pointerId,b);
}
function entry(e){
 if(e.button!==0||!active)return;
 if(!$('pop').hidden){hidePop();return}
 view.setPointerCapture(e.pointerId);
 if(!pointers.size)mouseTip=[...nowX(e),performance.now()];
 else mouseTip=[];
 pointers.set(e.pointerId,nowX(e));
}
function leave(e){
 pointers.delete(e.pointerId);
 if(e.type==='pointerup'&&mouseTip.length&&Math.hypot(mouseTip[0]-e.clientX,mouseTip[1]-e.clientY)<5&&performance.now()-mouseTip[2]<550){
   if(animated())play();
   else if(mode===1)choose(chosen,0,{material:true,auto:true});
 }
 mouseTip=[];requestDraw();
}

function hidePop(){
 $('pop').hidden=true;screenMode=null;
 for(const id of ['light','download'])$(id).setAttribute('aria-expanded','false');
}
function pop(name){
 if(screenMode===name)return hidePop();
 screenMode=name;const node=$('pop');
 for(const id of ['light','download'])$(id).setAttribute('aria-expanded',String(id===name));
 if(name==='light'){
    node.innerHTML='<h4>光线与观察</h4><label>转灯<input id="lampDial" type="range" min="-180" max="180" value="'+light+'"></label><label>深色背景<input id="night" type="checkbox"></label><label>三角网格<input id="wire" type="checkbox"></label><label>面积变化<input id="strain" type="checkbox"></label><label>保持同一材质<input id="keep" type="checkbox"></label><hr><button id="topView">俯看</button><button id="lowView">贴近纸边</button><button id="opposite">翻到背面</button><small>面积比以平纸为准，橙红为增大，蓝色为减小。变化达到 1.6% 时颜色饱和。材质只影响外观。</small>';
    $('lampDial').oninput=()=>{light=Number($('lampDial').value);pointing()};
    for(const [id,v,f] of [['night',dark,v=>{dark=v;root.classList.toggle('dark',dark)}],['wire',grid,v=>grid=v],['strain',stress,v=>stress=v],['keep',keepCoat,v=>keepCoat=v]]){
       $(id).checked=v;$(id).onchange=()=>{f($(id).checked);requestDraw()};
    }
    if(details[chosen]&&mode!==1&&mode!==4){
       const tag=D.createElement('label');
       tag.innerHTML='加密圆边<input id="fine" type="checkbox">';
       node.insertBefore(tag,node.querySelector('hr'));
       const check=$('fine');check.checked=fine;
       check.onchange=()=>{
          fine=check.checked;
          choose(chosen,mode,{keep:true,material:true,t:start?undefined:t});
       };
    }
    for(const [id,k] of [['topView',90],['lowView',12],['opposite',-el||-50]])$(id).onclick=()=>{el=k;pan=[0,0];requestDraw();hidePop()};
 }else{
    node.innerHTML='<h4>导出试片</h4><button data-save="png">当前画面<b>PNG</b></button><button data-save="cut">透明背景<b>PNG</b></button><button data-save="svg">展开图 · A4<b>SVG</b></button><button data-save="obj">当前折面<b>OBJ</b></button>'+(animated()?'<button data-save="csv">逐步读数<b>CSV</b></button>':'')+'<small>折面文件包含三角网格、法向、平纸坐标和山谷折线。图片不带界面。对照时导出右边一张。</small>';
    many('[data-save]',b=>b.onclick=()=>{hidePop();download(b.dataset.save).catch(showError)},node);
 }
 node.hidden=false;
}
async function download(type){
 if(!active||!preview.length)return;
 running=false;playUI();start=false;
 const item=preview.at(-1),{s,X,style}=item;
 const title=plates[mode===4&&test===7?13:chosen][0];
 const source='旋折-'+title+'-'+s.code;
 const frame=source+'-'+t.toFixed(3);
 if(type==='svg'){save(pattern(s,title),source+'-纸样.svg','image/svg+xml;charset=utf-8');return}
 if(type==='obj'){save(obj(s,X,frame),frame+'.obj','text/plain;charset=utf-8');return}
 if(type==='csv'){save(csv(s),source+'.csv','text/csv;charset=utf-8');return}
 const out=D.createElement('canvas');out.width=out.height=2048;
 const bg=new SpiralStudio.Room(out,1.5);
 try{
   bg.draw(s,X,{...style,x:0,y:0,w:2048,h:2048,moving:false,height:2.24,world:bounds(X),shift:[0,0],alpha:type==='cut'});
   const blob=await new Promise(ok=>out.toBlob(ok,'image/png'));
   S.check(!!blob,'没有取得图片');
   save(blob,frame+'-'+(mode===3?'纸样':materials[material])+(type==='cut'?'-透明':'')+'.png');
 }finally{bg.gl.getExtension('WEBGL_lose_context')?.loseContext();requestDraw()}
}
function book(){
 const keys=['全部','圆片','复弯','偏裁'];
 $('filter').innerHTML=keys.map((v,i)=>'<button data-filter="'+(i-1)+'" class="'+(filter===i-1?'active':'')+'">'+v+'</button>').join('');
 $('book').innerHTML=plates.map(([name],i)=>{
    if(filter!==-1&&keys[filter+1]!==family(i))return '';
    return '<button class="'+(i===chosen?'active':'')+'" data-id="'+i+'">'+thumb(i)+'<span><small>'+number(i)+'</small>'+name+'</span></button>';
 }).join('');
 many('#filter button',b=>b.onclick=()=>{filter=Number(b.dataset.filter);book()});
 many('#book button',b=>b.onclick=()=>{$('dialog').close();jump(Number(b.dataset.id))});
}
function present(notes){
 hidePop();
 if(running){running=false;playUI()}
 $('dialog').classList.toggle('notes',notes);
 write('caption',notes?'实验手记':'试片册');
 if(!notes){$('body').innerHTML='<div id="filter"></div><div id="book"></div>';book()}
 else{
   const s=data.at(-1),q=s.meta,tag=mode===3?'纸样':animated()?'运动':'构形';
   $('body').innerHTML=`<article>
   <p>每张都从一整片材料出发。平面图中央留一个多边形。从每个角引出一条弯折线，交替山折与谷折。中心的边也是折痕。</p>
   <h4>这张试片　/　${tag} · ${s.code}</h4>
   <p>${q.cfg.m} 条曲线，每个扇面采 ${q.cfg.n} 段。全片有 ${s.faces} 个三角面，${s.crease.length/2} 段折痕。橙色是谷折，蓝绿色是山折。${q.cfg.edges?'外缘分成 '+q.cfg.edges+' 段。':''}${details[chosen]&&mode!==1&&mode!==4?'可在调光菜单中切换「加密圆边」，该选项载入另一张独立计算的网格。':''}图里手工选的明暗与颜色都可换。</p>
   <p>「压折」从平纸开始。工具沿每一小段折痕施加转矩，工具的设定角在模型时间 1.20 达到最大值，1.65 开始撤力，2.10 完全松手，计算至 3.60。下方播放速度分段调整，τ 是无量纲模型时间。播放条上四个阶段的时长经过调整，画面右侧的小曲线按模型时间均匀取横轴。平均折角对全部折痕的角度取绝对值，再按长度加权。</p>
   <p>「构形」单独展示较细的等距几何解。「对照」使用同一网格，左边保持目标，右边受力。R 是裁切前的参考半径。位置差在消除整体转动与平移后，按质量取均方根。默认把右图对齐到左图。点「原姿」保留原来的整体运动，「偏差」按对应点的位置差着色，青色小，橙红色达到或超过 0.08 R。颜色来自回放帧，右下读数来自原求解的时间序列。对齐不改变物理结果。导出的网格采用右图所示姿态。</p>
   <p>「回弹」以一张六臂纸为基准。倍数改变折痕弹簧的刚度系数，分段调整母线与圆周离散，换曲线时重新画折痕。各组均用同一时钟。三角网格越细，算出的形状也可能越不同。</p>
   <h4>怎样用</h4>
   <p>拖动旋转，双指或滚轮缩放，按住 Shift 平移。空格播放，左右键逐步，R 重放，V 复位，F 标记折痕，L 调光，H 隐藏界面。点下方缩略图换曲线，也可按 G 打开试片册，I 阅读手记，D 选择导出格式。导出的展开图可按实际大小印到 A4 纸。</p>
   <h4>依据与边界</h4>
   <p>几何参考 <a href="https://erikdemaine.org/papers/Spirals_BRIDGES2023/paper.pdf#page=3" target="_blank" rel="noopener">Mundilova 等的图 2、图 3</a>。试算保留薄片的弯曲、拉伸、惯性和折角记忆。没有实物材料标定、手指、重力或接触力。表面选项只更换着色，不改变方程。纸样与手折结果尚未实物核对。</p>
   </article>`;
 }
 $('dialog').showModal();$('dialog').scrollTop=0;
}

function jump(i){choose(i,mode===4?0:mode)}
function toggleUI(){
 if(embed)return;
 D.body.classList.toggle('hidden');hidePop();strip();requestDraw();
}
function init(){
 $('symbol').innerHTML=Portfolio.logo;
 $('palette').innerHTML=materials.map((name,i)=>'<button data-coat="'+i+'" title="'+name+'" aria-label="'+name+'"></button>').join('');
 many('i[data-icon]',o=>o.innerHTML=icon(o.dataset.icon));
 many('#palette button',b=>b.onclick=()=>{material=Number(b.dataset.coat);keepCoat=true;display();requestDraw()});
 many('#sections button',b=>b.onclick=()=>{
    const m=Number(b.dataset.mode);
    if(m===mode)return;
    const id=m===4?14:mode===4?lastChoice:chosen;
    const same=mode<3&&m<3;
    choose(id,m,{keep:same,material:id===chosen,t:m===2?3.6:undefined});
 });
 hit('variant',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(mode===2&&b.dataset.align!==undefined){
       align=Number(b.dataset.align);display();requestDraw();return;
    }
    test=Number(b.dataset.test);
    choose(14,4,{keep:true,material:true,t});
 });
 hit('railList',e=>{const b=e.target.closest('button');if(b)jump(Number(b.dataset.id))});
 hit('prev',()=>jump(chosen-1));hit('next',()=>jump(chosen+1));
 hit('home',()=>{fitHome();requestDraw()});
 hit('showAll',()=>present(false));hit('info',()=>{if(active)present(true)});
 hit('closeDialog',()=>$('dialog').close());
 hit('dialog',e=>{
    const r=$('dialog').getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('dialog').close();
 });
 hit('lines',()=>{marks=!marks;display();requestDraw()});
 hit('light',()=>pop('light'));hit('download',()=>pop('download'));
 hit('clean',toggleUI);hit('back',toggleUI);
 hit('play',()=>play());hit('restart',()=>play(true));
 hit('rate',()=>{const values=[.25,.5,1,1.5,2];rate=values[(values.indexOf(rate)+1)%values.length];write('rate',rate+'×')});
 hit('ticks',e=>{const b=e.target.closest('button');if(b)stepTo(Number(b.dataset.time))});
 D.addEventListener('pointerdown',e=>{
   if(!$('pop').hidden&&!e.target.closest('#pop,#light,#download,#view'))hidePop();
 });
 $('scrub').oninput=()=>{if(active){stepTo(modelNow(Number($('scrub').value)/10000*17.4));pointing()}};
 const plot=$('ribbon').firstElementChild;
 function scrub(e){
    if(!active||!animated())return;
    const box=plot.getBoundingClientRect();
    stepTo(clamp((e.clientX-box.left)/box.width)*T());pointing();
 }
 plot.onpointerdown=e=>{plot.setPointerCapture(e.pointerId);scrub(e)};
 plot.onpointermove=e=>{if(plot.hasPointerCapture(e.pointerId))scrub(e)};
 view.onpointerdown=entry;view.onpointermove=touch;view.onpointerup=leave;view.onpointercancel=leave;
 view.onwheel=e=>{e.preventDefault();scaleBy(Math.exp(-e.deltaY*.0015))};
 view.ondblclick=()=>{fitHome();requestDraw()};
 w.addEventListener('resize',resize);
 D.addEventListener('visibilitychange',()=>{lastTime=0;requestDraw()});
 D.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||$('dialog').open||!active)return;
    if(e.key==='Escape'){hidePop();if(D.body.classList.contains('hidden'))toggleUI();return}
    if(e.target.id==='lampDial')return;
    const k=e.key.toLowerCase();
    if(k===' '){e.preventDefault();play()}
    else if(k==='arrowleft'||k==='arrowright'){
       e.preventDefault();const v=k==='arrowleft'?-1:1;
       if(!animated()){jump(chosen+v);return}
       const a=data[0].times;
       const [i,u]=S.search(a,t);
       const idx=v===1?i+(u>.999999?1:0):i+(u>.000001?1:0);
       stepTo(a[clamp(idx+v*(e.shiftKey?20:1),0,a.length-1)]);
    }
    else if(k==='arrowup'||k==='arrowdown'){e.preventDefault();jump(chosen+(k==='arrowup'?-1:1))}
    else if(k==='r')play(true);
    else if(k==='h')toggleUI();
    else if(k==='v'){fitHome();requestDraw()}
    else if(k==='f'){marks=!marks;display();requestDraw()}
    else if(!embed&&['l','g','i','d'].includes(k))$(({l:'light',g:'showAll',i:'info',d:'download'})[k]).click();
 });
 view.addEventListener('webglcontextlost',e=>{e.preventDefault();running=false;active=false});
 view.addEventListener('webglcontextrestored',()=>{room=new SpiralStudio.Room(view);active=true;playUI();requestDraw()});
 display();room=new SpiralStudio.Room(view);
 const bootTime=params.has('t')?get('t',0,0,4):undefined;
 choose(chosen,mode,{boot:true,material:true,t:bootTime,auto:!reduce&&params.get('paused')==='0'});
}
w.__spiral={
 get ready(){return active&&fromBoot&&!frameId||active&&fromBoot&&running},
 state:()=>({mode,chosen,fine,align,deviation:measureNow?.rms,maximum:measureNow?.max,material,marks,grid,stress,dark,t,running,az,el,light,zoom,pan,test,loaded:data.map(s=>s.code),shown:preview.map(z=>z.s.code),size:[view.width,view.height]}),
 seek:stepTo,select:choose
};
try{init()}catch(e){showError(e)}
})();
