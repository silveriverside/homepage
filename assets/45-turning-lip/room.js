'use strict';
(() => {
const $=id=>document.getElementById(id),many=selector=>Array.from(document.querySelectorAll(selector));
const url=new URLSearchParams(location.search),embed=url.get('embed')==='1';
const num=(key,d,lo=-Infinity,hi=Infinity)=>url.has(key)&&Number.isFinite(Number(url.get(key)))?restrict(+url.get(key),lo,hi):d;
const opt=(key,d)=>url.has(key)?url.get(key)!=='0':d;
const narrow=matchMedia('(max-width:680px)');
const tiers=[26,28,34,42],modes=['整器与切面','两种处理','换网格'];
const atGrid=(src,m,r)=>'linear-'+src+'-'+m+'-'+r+'-2',base=r=>atGrid(26,26,r);
const standard=r=>'sheet-26-'+r+'-2',fixed=r=>'fixed-26-'+r+'-2';
const sticker=r=>[base(r),standard(r),fixed(r)];
const heatGroup=type=>r=>standard(r)+'-'+type;
const names=['原路径','运动中抵住','先修模具'];
const tests=[
 ['分开看接触','加接触力',base,standard,'同一张片，同一副模具。看第 50 刻外缘能不能越过内壁。'],
 ['分开看接触','先修模具',base,fixed,'在拟合模具时预留空间，裁片沿用原样。'],
 ['分开看接触','只换求解方法',base,r=>'sham-26-'+r+'-2','两边都关闭接触。只在指定时刻换求解方式，比较穿入时刻。'],
 ['分开看接触','同算法，开接触',r=>'sham-26-'+r+'-2',standard,'重算时刻与搜索方法相同。只在一边打开接触势和间距限制。'],
 ['分开看接触','重新裁片',fixed,r=>'guide-26-'+r+'-2','都先修模，一边沿用原裁片，另一边重新裁片。'],
 ['分开看接触','修模后仍查接触',fixed,r=>'dual-26-'+r+'-2','都先修模，保留原裁片。运动中再开接触力，它还有机会起作用吗？'],
 ['分开看接触','重裁后仍查接触',r=>'guide-26-'+r+'-2',r=>'both-26-'+r+'-2','都先修模并重裁。再开运动中的接触，观察是否还产生反力。'],
 ['替换局部','只换起底导向',base,r=>'target-1-133-0-34-26-'+r+'-2','只在起底时修正左上角。合模时仍然回到原终模。'],
 ['替换局部','只换终模',base,r=>'finish-1-133-0-34-26-'+r+'-2','只修正最后合模用的导向，之前的穿插仍会发生。'],
 ['替换局部','起底和终模都换',base,r=>'both-1-133-0-34-26-'+r+'-2','裁片与压褶线不动，左上角的两次导向一起换成 34 圈来源。'],
 ['替换局部','改换另一侧',base,r=>'both-1-313-0-34-26-'+r+'-2','同样大小的窗口，移到相对的另一侧。仍观察原左上角。'],
 ['替换局部','沿用原弹簧轴',base,r=>'both-1-133-1-34-26-'+r+'-2','只换左上角导向，弹簧自身仍沿原轴施力。'],
 ['替换局部','反向替换',r=>atGrid(34,34,r),r=>'both-1-133-0-26-34-'+r+'-2','保留 34 圈片材，只把 26 圈的局部导向换进来。'],
 ['接触参数','间隙 0.001',standard,heatGroup('thin'),'把间隙要求从 0.003 降到 0.001。'],
 ['接触参数','间隙 0.005',standard,heatGroup('thick'),'把间隙要求从 0.003 提到 0.005。'],
 ['接触参数','作用宽度减半',standard,heatGroup('short'),'距离小于 0.006 才有反力。间隙要求仍是 0.003。'],
 ['接触参数','作用宽度增加',standard,heatGroup('long'),'从距离 0.012 开始产生反力，观察哪边先抵住。'],
 ['接触参数','刚度降到四分之一',standard,heatGroup('soft'),'间隙要求相同，把接触势的刚度从 0.1 降到 0.025。'],
 ['接触参数','刚度提高到四倍',standard,heatGroup('hard'),'间隙要求相同，把接触势的刚度从 0.1 提到 0.4。'],
 ['时间步','每刻一步',standard,r=>'sheet-26-'+r+'-1','同一段运动，每刻两步和每刻一步分别求解。'],
 ['时间步','每刻四步',standard,r=>'sheet-26-'+r+'-4','同一段运动，每刻两步和每刻四步分别求解。']
];
const finishes=[['铜绿','#377567','#cf8048','#e0b974'],['亮银','#515f6b','#bdd3db','#ffffff'],['黑铁','#151920','#59666d','#a8bbc8'],['青铜','#254136','#8e7040','#d1b586'],['黄铜','#8c5c1d','#c68e3e','#ffe6ae'],['陨铁纹','#222d36','#94a4b6','#ccceca'],['烧灼色','#862e41','#456399','#e1a05b'],['红铜','#8c4020','#c56336','#ffc898']];
const state={
 mode:Math.round(num('mode',0,0,2)),trial:Math.round(num('case',0,0,tests.length-1)),kind:Math.round(num('kind',1,0,2)),
 route:url.get('r')==='B'?'B':'A',source:26,receiver:28,
 t:num('t',50,0,72),mat:Math.round(num('mat',0,0,7)),light:num('light',103,-180,180),
 yaw:num('yaw',-6),tilt:num('tilt',25,-86,86),zoom:num('zoom',1,.55,3),
 dx:num('cx',0,-80,80),dy:num('cy',0,-80,80),micro:num('z',1.32,.5,3),speed:num('rate',1,.125,3),
 cut:opt('cut',true),wire:opt('wire',false),playing:false
};
for(const key of ['source','receiver'])if(tiers.includes(num(key,0)))state[key]=num(key,0);
document.body.classList.toggle('embed',embed);
document.body.classList.toggle('clean',url.get('clean')==='1');
const canvas=$('gl'),stage=$('stage'),autoPlay=!url.has('t')&&!url.has('paused')&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
let studio=null,lhs=null,rhs=null,whole=null,revision=0,ready=false,busy=false,fault='',previous=0,animation=0,autostart=0,painting=0,boxes,labels=[];
let noticeTimer=0;
const press=(el,yes)=>el.setAttribute('aria-pressed',yes?'true':'false');
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value};
const update=(name,value)=>text($(name),value);
const show=(id,yes=true)=>$(id).hidden=!yes;
function screenPair(){
 const s=state,r=s.route;
 if(!s.mode)return [null,sticker(r)[s.kind]];
 if(s.mode===1)return [tests[s.trial][2](r),tests[s.trial][3](r)];
 return [atGrid(s.source,s.receiver,r),null];
}
function makePlots(){
 for(const id of ['L','R']){
   const chart=document.createElement('button');
   chart.className='microplot hud';chart.id='chart'+id;
   chart.hidden=true;
   chart.title='成对接触反力大小之和 · 点曲线跳到该时刻';
   chart.innerHTML='<svg viewBox="0 0 180 40" preserveAspectRatio="none"><line x1="0" x2="180" y1="36" y2="36"/><path/><circle r="4"/></svg>反力和<b></b>';
   chart.onclick=e=>{
      const box=chart.getBoundingClientRect();
      seek(e.detail?restrict((e.clientX-box.left)/box.width)*72:50);
   };
   $(id==='L'?'anatomy':'window').append(chart);
 }
}
function plotInit(){
 let peak=1e-7;
 for(const a of [lhs,rhs])if(a?.force)peak=Math.max(peak,...a.force);
 for(const [i,a]of [lhs,rhs].entries()){
   const el=$(i===0?'chartL':'chartR');
   el.hidden=!a?.force;
   if(el.hidden)continue;
   el.dataset.peak=peak;
   el.querySelector('path').setAttribute('d',a.force.map((y,k)=>(k?'L':'M')+(180*k/(a.force.length-1)).toFixed(2)+' '+(36-30*y/peak).toFixed(3)).join(''));
 }
}
function plotNow(side,v){
 const el=$('chart'+side);
 if(!el.hidden){
   const pt=el.querySelector('circle');
   pt.setAttribute('cx',state.t*2.5);pt.setAttribute('cy',36-30*v/el.dataset.peak);
   text(el.querySelector('b'),v.toFixed(5));
 }
}
function material(i){
 const q=finishes[i];
 return 'linear-gradient(137deg,'+q[1]+', '+q[2]+' 30%,'+q[3]+' 55%,'+q[1]+')';
}
function describe(a){
 const id=a.name;
 if(id.startsWith('linear'))return '来源 '+a.src+' 圈　·　受力 '+a.m+' 圈';
 if(id.startsWith('sheet')||id.startsWith('sham')){
    if(id.startsWith('sham'))return '同算法 · 关闭接触';
    const role=id.split('-')[4]||'';
    return ({thin:'间隙要求 0.001',thick:'间隙要求 0.005',short:'作用宽度 0.003',long:'作用宽度 0.009',hard:'接触刚度 0.4',soft:'接触刚度 0.025'})[role]||('接触 · 每刻 '+a.sub+' 步');
 }
 if(id.startsWith('both-1'))return (id.includes('-313-')?'对侧':'局部')+' · 两次替换';
 if(id.startsWith('target'))return '只换起底导向';
 if(id.startsWith('finish'))return '只换终模';
 return id.startsWith('fixed')||id.startsWith('dual')?'修模 · 沿用原片':'修模 · 重新裁片';
}
function titleLeft(){
 const s=state;
 if(!s.mode)return ['垂翼','26 圈 · '+names[s.kind]];
 if(s.mode===2)return ['左上卷边',describe(lhs)];
 const a=['原路径','原路径','原路径','关闭接触','保留裁片','只改制模','只改制模'];
 return [a[s.trial]||(s.trial<=12?'原路径':'基础组'),describe(lhs)];
}
function labelSlots(){
 const s=state;
 const [a,b]=titleLeft();update('nameL',a);update('descL',b);
 if(rhs){
    const k=s.mode===1?s.trial:-1;
    const title=k<0?'卷边剖面':tests[k][1];
    update('nameR',k<0&&!s.cut?'卷边表面':title);
    update('descR',k<0?s.cut?'青 · 内壁　 金 · 外缘':'局部中面':describe(rhs)===title?'左上卷边':describe(rhs));
 }
}
function steps(a){
 if(!a)return null;
 if(a.enters.length)return [...a.enters,'#ed866d'];
 if(a.force){
   const x=a.force.findIndex(v=>v>0),y=a.force.findLastIndex(v=>v>0);
   if(x>=0)return [x/a.sub,y/a.sub,'#69c9b5'];
 }
 return null;
}
function matrix(data){
 const s=state,el=$('matrix');el.replaceChildren();
 const axis=(t,sty='')=>{let b=document.createElement('span');b.textContent=t;b.className=sty;el.append(b)};
 axis('来源↓\n受力→','axis');tiers.forEach(x=>axis(x));
 for(const source of tiers){
    axis(source);
    for(const m of tiers){
       const key=atGrid(source,m,s.route),a=data[key],when=a.enters[0];
       let b=document.createElement('button');
       b.dataset.src=source;b.dataset.receiver=m;
       b.dataset.hit=when!==undefined?'1':'0';
       b.textContent=when===undefined?'∥':when.toFixed(2);
       b.title='来源 '+source+' 圈，受力 '+m+' 圈，'+(when===undefined?'未检出穿插':'第 '+when.toFixed(3)+' 刻穿入');
       b.setAttribute('aria-label',b.title);
       press(b,source===s.source&&m===s.receiver);
       b.onclick=()=>choose({source,receiver:m});
       el.append(b);
    }
 }
 update('gridNote',lhs.close!==null?'两层最窄处约 '+lhs.close.toFixed(5)+'。同一副模具，换到 34 圈再看。':lhs.enters.length?'第 '+lhs.enters[0].toFixed(2)+' 刻穿入，第 '+lhs.enters[1].toFixed(2)+' 刻分开。':'全程未检出中面穿插，未单独求间隙最小值。');
}
function configure(data){
 const s=state;
 document.body.dataset.mode=s.mode;
 for(const e of many('[data-mode] button[data-mode]'))press(e,+e.dataset.mode===s.mode);
 many('button[data-kind]').forEach(b=>press(b,+b.dataset.kind===s.kind));
 many('button[data-r]').forEach(b=>press(b,b.dataset.r===s.route));
 show('cases',!s.mode);show('chooser',s.mode===1);show('gridBox',s.mode===2);
 show('finishBar',!s.mode);show('window',s.mode!==2);
 show('textL',!!s.mode);show('valueL',!!s.mode);
 $('trial').value=s.trial;
 update('phrase',s.mode===0?[
    '第 50 刻，外缘已穿过内壁。松开后还能看出来吗？',
    '相同的模具。两层靠近时，反力把它们分开。',
    '裁片不变。制模时预留间隙，再让铜片成形。'][s.kind]:
    s.mode===1?tests[s.trial][4]:'同一工序的 16 组里，3 组在中途穿插。');
 if(s.mode===2)matrix(data);
 const rails=many('#rails i');
 for(const [i,a] of [lhs,rhs].entries()){
    const z=steps(a);
    rails[i].hidden=!a;
    const p=z?100*z[0]/72:0,q=z?100*z[1]/72:0;
    rails[i].style.background=z?'linear-gradient(to right,#ffffff25 '+p+'%,'+z[2]+' '+p+'% '+q+'%,#ffffff25 '+q+'%)':'#ffffff25';
 }
 update('cue',s.mode===1?'两个局部同步旋转，色条顺序与画面一致':'拖动旋转　·　滚轮缩放　·　点画面暂停');
 labelSlots();toolbar();plotInit();
 text(document.querySelector('[data-t="22"]'),s.route==='A'?'压褶':'起底');text(document.querySelector('[data-t="44"]'),s.route==='A'?'起底':'压褶');
}
function toolbar(){
 press($('onCut'),state.cut);press($('offCut'),!state.cut);press($('net'),state.wire);
 press($('sun'),!$('lamp').hidden);
 update('metal',finishes[state.mat][0]);$('coin').style.background=material(state.mat);
 $('degree').value=state.light;update('angle',state.light.toFixed(0)+'°');
 for(const button of many('#finishMenu button'))press(button,+button.dataset.mat===state.mat);
 update('rate',state.speed+'×');update('cue',state.mode===1?'两个局部同步旋转　·　上、下色条对应先后两幅图':'拖动旋转　·　滚轮缩放　·　点画面暂停');
 $('play').setAttribute('aria-label',state.playing?'暂停':'播放');
 $('play').firstElementChild.firstElementChild.setAttribute('href',state.playing?'#i-pause':'#i-play');
}
function measure(){
 const W=stage.clientWidth,H=stage.clientHeight;
 const mobile=narrow.matches&&(embed?H>=W*.94||W<570&&H>229:!matchMedia('(min-width:510px) and (max-height:539px)').matches),grid=state.mode===2;
 let L,R;
 if(mobile){
   const h=Math.round(H*(grid?(embed&&H<320?.429:.45):state.mode?.5:.49));
   L={l:0,t:0,w:W,h};R={l:0,t:h,w:W,h:H-h};
 }else{
   const w=Math.round(W*(grid?.58:state.mode?.50:.565));
   L={l:0,t:0,w,h:H};R={l:w,t:0,w:W-w,h:H};
 }
 function place(el,p){for(const [name,k] of [['left','l'],['top','t'],['width','w'],['height','h']])el.style[name]=p[k]+'px'}
 place($('anatomy'),L);place($('window'),R);
 if(grid)place($('gridBox'),R);
 const small=(grid?L:R);
 const fix=small.w<439;
 document.body.classList.toggle('portrait',mobile);
 document.body.classList.toggle('narrow',fix);
 const vt=$('viewTools');
 vt.style.left='auto';vt.style.right=(grid&&!mobile?R.w+14:fix?10:Math.min(40,W*.028))+'px';
 vt.style.top=small.t+((small.h<390||fix)?9:Math.min(40,H*.051))+'px';
 const dpr=Math.max(1,Math.min(studio.software?1:1.85,devicePixelRatio*(studio.software?1:1.32),2450/W));
 boxes={L,R,W,H,dpr};
}
function edgeLength(f){
 if(f.inRange)return Math.abs(f.h);
 const [a,b,c,d]=f.ends;
 function point(p,q,r){let u=minus(r,q),k=restrict(inner(minus(p,q),u)/inner(u,u));return len(minus(p,mix(q,r,k)))}
 return Math.min(point(a,c,d),point(b,c,d),point(c,a,b),point(d,a,b));
}
function number(side,a,f,z){
 const read=$('value'+side).parentElement;
 let hint='两边间距',value=edgeLength(f).toFixed(5),tone='free';
 if(z.inside){
    tone='hit';hint='整片中面';value='穿插中';
 }else if(z.reaction>0){
    tone='force';
    hint='抵住 · 两边间距';
 }else if(a.close&&Math.abs(state.t-50)<.0625){
    hint='两边间距';
 }
 read.dataset.state=tone;update('value'+side,value);update('text'+side,hint);
}
function mark(pen,view,center,region){
 const q=view(center),r=restrict(.025*region.w,9,22);
 const light=[1,.819,.58,.97],black=[.08,.09,.06,.59];
 pen.ring(q,r,2.9,black);pen.ring(q,r,1.22,light);
 for(let i=0;i<4;i++){
   let h=Math.sin(i*Math.PI*.5),g=Math.cos(i*Math.PI*.5);
   const pt=a=>[q[0]+h*a,q[1]+g*a];
   pen.line(pt(r+1),pt(r+6),1.15,light);
 }
 pen.dot(q,1.8,light);
}
function section(a,b,side){
 const s=state;
 const pos=lipArchive.sample(a,s.t),f=focusFrame(a.m,pos,a.topo),curves=s.cut?profile(pos,a.topo,f):[];
 const z=gateReading(a,s.t),he=edgeLength(f);
 const zoom=s.micro;
 const cam=viewPart(f,b,s.dx,s.dy,zoom);
 const unit=restrict(b.w/500,.58,1.24);
 studio.draw(a,pos,cam,b,{micro:true,t:s.t,light:s.light,mat:s.mat,wire:s.wire,cut:s.cut,lines:(pen,view)=>{
    if(s.cut){
        sectionLines(pen,view,curves,unit);
    }else{
       for(const i of [0,2]){
          const x=view(f.ends[i]),y=view(f.ends[i+1]),p=i?[1,.725,.359]:[.34,.907,.857];
          pen.line(x,y,4.5*unit,[0,0,0,.58]);pen.line(x,y,2.5*unit,p);
          pen.dot(x,3*unit,p);pen.dot(y,3*unit,p);
       }
    }
 }});
 number(side,a,f,z);plotNow(side,z.reaction);
 return {f,he,z};
}
function draw(){
 if(!ready||!boxes||fault)return;
 const s=state,{L,R,W,H,dpr}=boxes;
 studio.resize(W,H,dpr);
 let first=null,second=null;
 if(rhs)second=section(rhs,R,'R');
 if(lhs)first=section(lhs,L,'L');
 if(whole){
    const X=lipArchive.sample(whole,s.t);
    const cam=viewModel(X,L,s.yaw,s.tilt,s.zoom);
    studio.draw(whole,X,cam,L,{mat:s.mat,t:s.t,light:s.light,wire:s.wire,lines:(pen,view)=>mark(pen,view,second.f.origin,L)});
 }
 studio.end();
 labels=[first,second].map(y=>y?{distance:y.he,inside:y.z.inside,force:y.z.reaction,s:y.f.s,t:y.f.t}:null);
 const err=studio.gl.getError();if(err!==studio.gl.NO_ERROR)throw Error('WebGL2 状态 '+err);
 update('time',s.t.toFixed(1));$('scrub').value=s.t;
 $('rails').style.setProperty('--position',(s.t/72*100)+'%');
 for(const b of many('#gates button'))b.setAttribute('aria-current',Math.abs(+b.dataset.t-s.t)<.25?'true':'false');
}
function stopTimer(){clearTimeout(autostart);autostart=0}
function fail(err){
 fault=String(err?.message||err);state.playing=false;busy=false;ready=false;
 console.error(err);update('notice','无法显示。'+fault);show('notice');
}
function paint(){
 try{draw()}catch(e){fail(e)}
}
function refresh(){
 if(!painting)painting=requestAnimationFrame(()=>{painting=0;paint()});
}
function pageSize(){
 if(studio){measure();refresh()}
}
async function choose(delta={},initial=false){
 if(!initial)stopTimer();
 const id=++revision;
 const last=state.playing;
 Object.assign(state,delta);state.t=restrict(state.t,0,72);
 const should=delta.playing??last;
 cancelAnimationFrame(animation);
 state.playing=false;busy=true;ready=false;fault='';closeMenus();
 const r=state.route,[left,right]=screenPair(),mode=state.mode;
 clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{if(id===revision&&busy){update('notice','载入成形数据…');show('notice')}},222);
 try{
   const [book,a,b,full]=await Promise.all([lipArchive.info(r),left?lipArchive.patch(r,left):null,right?lipArchive.patch(r,right):null,mode===0?lipArchive.vessel(r,right):null]);
   if(id!==revision)return false;
   lhs=a;rhs=b;whole=full;
   clearTimeout(noticeTimer);show('notice',false);
   ready=true;busy=false;
   configure(book);measure();draw();
   if(should)run(true);
   return true;
 }catch(e){if(id===revision)fail(e);return false}
}
function run(start=true){
 stopTimer();cancelAnimationFrame(animation);
 if(!ready)return;
 if(start&&state.t>=72-.00001)state.t=0;
 previous=0;state.playing=start;toolbar();
 if(start)animation=requestAnimationFrame(tick);
 else refresh();
}
function tick(ms){
 if(!state.playing||!ready||busy)return;
 const dt=previous?Math.min(.145,(ms-previous)*.001):0;previous=ms;
 state.t=Math.min(72,state.t+dt*state.speed*4);
 if(state.t>=72){state.playing=false;toolbar()}
 paint();if(state.playing)animation=requestAnimationFrame(tick);
}
function toggle(){run(!state.playing)}
function seek(t){run(false);state.t=restrict(t,0,72);refresh()}
function step(q){
 const h=(state.mode===1?rhs:rhs||lhs)?.sub||2;
 seek((q>0?Math.floor(state.t*h+1e-7)+1:Math.ceil(state.t*h-1e-7)-1)/h);
}
function closeMenus(){show('lamp',false);show('finishMenu',false);press($('sun'),false)}
function home(){
 Object.assign(state,{yaw:-6,tilt:25,zoom:1,dx:0,dy:0,micro:1.32,light:103,cut:true,wire:false});
 closeMenus();toolbar();if(ready){labelSlots();refresh()}
}
function setCut(v){state.cut=v;toolbar();if(ready){labelSlots();refresh()}}
function controls(){
 const group={};
 for(const [i,row] of tests.entries()){
   let g=group[row[0]];
   if(!g){
     g=document.createElement('optgroup');g.label=row[0];group[row[0]]=g;$('trial').add(g);
   }
   g.append(new Option(row[1],String(i)));
 }
 for(const [i,m] of finishes.entries()){
   const swatch=document.createElement('button');
   const disc=document.createElement('i');disc.className='sample';disc.style.background=material(i);
   swatch.dataset.mat=i;
   swatch.append(disc,document.createTextNode(m[0]));$('finishMenu').append(swatch);
   swatch.onclick=()=>{state.mat=i;closeMenus();toolbar();refresh()};
 }
 many('button[data-mode]').forEach(b=>b.onclick=()=>choose({mode:+b.dataset.mode}));
 many('button[data-kind]').forEach(b=>b.onclick=()=>choose({kind:+b.dataset.kind}));
 many('button[data-r]').forEach(b=>b.onclick=()=>choose({route:b.dataset.r}));
 $('trial').onchange=e=>choose({trial:+e.target.value});
 $('play').onclick=toggle;
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
 $('rate').onclick=()=>{const values=[.25,.5,1,2];state.speed=values[(values.indexOf(state.speed)+1)%values.length];toolbar()};
 $('scrub').oninput=e=>seek(+e.target.value);
 many('#gates button').forEach(b=>{b.style.left=(+b.dataset.t/72*100)+'%';b.onclick=()=>seek(+b.dataset.t)});
 $('onCut').onclick=()=>setCut(true);$('offCut').onclick=()=>setCut(false);
 $('orient').onclick=home;
 $('net').onclick=()=>{state.wire=!state.wire;toolbar();refresh()};
 $('finish').onclick=()=>{const b=$('finishMenu').hidden;closeMenus();show('finishMenu',b)};
 $('sun').onclick=()=>{const b=$('lamp').hidden;closeMenus();show('lamp',b);toolbar()};
 $('degree').oninput=e=>{state.light=+e.target.value;toolbar();refresh()};
 $('notes').onclick=()=>{run(false);$('how').showModal()};
 $('how').onclick=e=>{if(e.target===$('how')&&e.clientX<$('how').getBoundingClientRect().left)$('how').close()};
 $('fullscreen').onclick=async()=>{
   try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
   catch(e){show('fullscreen',false)}
 };
 if(!document.fullscreenEnabled)show('fullscreen',false);
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#finishBar,.menu'))closeMenus()});
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape')closeMenus();
   if($('how').open||e.target.closest('input,select,button')||e.ctrlKey||e.metaKey||e.altKey)return;
   if(e.code==='Space'){e.preventDefault();toggle()}
   else if(e.key===',')step(-1);
   else if(e.key==='.')step(1);
   else if(e.key==='Home')seek(0);
   else if(e.key==='End')seek(72);
   else if(e.key.startsWith('Arrow')){
     e.preventDefault();
     turn(state.mode===0?0:1,({'ArrowRight':16,'ArrowLeft':-16})[e.key]||0,({'ArrowDown':16,'ArrowUp':-16})[e.key]||0);
   }
 });
}
function turn(q,x,y){
 if(q){state.dx=restrict(state.dx+x*.48,-82,82);state.dy=restrict(state.dy+y*.38,-76,76)}
 else{state.yaw+=x*.47;state.tilt=restrict(state.tilt+y*.38,-83,88)}
 refresh();
}
function zoom(q,k){
 if(q)state.micro=restrict(state.micro*k,.5,3.4);else state.zoom=restrict(state.zoom*k,.48,3.8);
 refresh();
}
function partAt(e){
 const rect=stage.getBoundingClientRect();
 const x=e.clientX-rect.left,y=e.clientY-rect.top;
 return (state.mode!==0||x>=boxes.L.w||y>=boxes.L.h)?1:0;
}
function handlers(){
 const pointers=new Map();let q=1,moved=false,d=0;
 const distance=()=>{const [a,b]=Array.from(pointers.values());return Math.hypot(b.x-a.x,b.y-a.y)};
 canvas.addEventListener('pointerdown',e=>{
    if(!ready||e.button>0)return;
    e.preventDefault();stopTimer();
    if(!pointers.size){q=partAt(e);moved=false}
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size>1){moved=true;d=distance()}
 });
 canvas.addEventListener('pointermove',e=>{
    const p=pointers.get(e.pointerId);
    if(!p)return;
    const x=e.clientX-p.x,y=e.clientY-p.y;
    if(moved||Math.hypot(x,y)>3){
      moved=true;
      p.x=e.clientX;p.y=e.clientY;
      if(pointers.size>1){let k=distance();if(d>2)zoom(q,k/d);d=k}
      else turn(q,x,y);
    }
 });
 canvas.addEventListener('pointerup',e=>{if(pointers.delete(e.pointerId)&&!moved&&!pointers.size)toggle()});
 for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,e=>{pointers.delete(e.pointerId);moved=true});
 canvas.addEventListener('dblclick',home);
 canvas.addEventListener('wheel',e=>{if(!ready)return;e.preventDefault();zoom(partAt(e),Math.exp(-.0011*e.deltaY))},{passive:false});
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();cancelAnimationFrame(animation);update('notice','画面暂时中断，正在恢复…');show('notice')});
 canvas.addEventListener('webglcontextrestored',()=>{try{studio=createStudio(canvas);choose({},true)}catch(e){fail(e)}});
 new ResizeObserver(pageSize).observe(stage);
}
window.__turningLip={
 get ready(){return ready&&!busy&&!fault},
 state(){return {...state,ready,busy,revision,error:fault,labels,keys:screenPair(),gl:studio?.gl.getError(),cpu:studio?.software}},
 async set(x){return choose({...x,playing:x.playing??false})},
 seek(v){run(false);state.t=restrict(v,0,72);paint()},
 play:run,stop(){run(false)},home,
 book(){return {tests:tests.map(z=>z[1]),names,tiers,finishes:finishes.map(z=>z[0])}}
};
try{
 studio=createStudio(canvas,{preserve:opt('film',false)});
 makePlots();controls();handlers();
 choose({},true).then(ok=>{
   if(ok&&autoPlay)autostart=setTimeout(()=>{state.t=0;run(true)},2200);
 });
}catch(e){fail(e)}
})();
