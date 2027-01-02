import * as T from 'three';
import { V, smooth, haloTexture } from './geometry.js';
import { buildHouse } from './house.js';
import { lake } from './lake.js';
import { lastAct } from './corridor.js';
import { echo } from './echo.js';
import { sound } from './sound.js';
import { rooms, duration } from './rooms.js';
import { flower } from './flower.js';

const query = new URLSearchParams(location.search || document.body.dataset.entry);
const lite=query.get('quality')==='lite';
let death=query.get('line')==='death',inside=query.get('line')==='rooms';
const offlineTour=!query.has('line') && !query.has('view') && !query.has('at') && document.body.hasAttribute('data-tour');
let tour=query.get('line')==='tour',core=query.get('line')==='core'||offlineTour;
const coreButton=document.querySelector('#core');
const tourButton=document.querySelector('#tour');
let world=['alpha','beta','sg'].includes(query.get('world')) ? query.get('world') : 'alpha';
const at = Number(query.get('at'));
const frozen = query.has('at') && Number.isFinite(at);
const ui = document.querySelector('nav');
ui.hidden = query.get('embed')==='1';
const canvas = document.querySelector('canvas');
const renderer = new T.WebGLRenderer({ canvas,antialias:true,powerPreference:'high-performance' });
const camera = new T.PerspectiveCamera(38,1,.035,310);
const scene = new T.Scene();
scene.background=new T.Color(0x0c1718);
const buttons=[...ui.querySelectorAll('[data-view]')];
const replay=ui.querySelector('#play');
const audio=sound(ui.querySelector('#sound'));
const stroke=echo(), worlds=[...ui.querySelectorAll('[data-world]')];
const change=ui.querySelector('#change'),pause=ui.querySelector('#pause');
const insideButton=ui.querySelector('#inside'),next=ui.querySelector('#next');
const note=document.querySelector('#note'),message=note.querySelector('input'),number=note.querySelector('output');
const assetLayer=document.querySelector('#asset-layer'), assetFrame=document.querySelector('#asset-frame'), assetBack=document.querySelector('#asset-back');
let openedLetter=false,writing=false,stamp=0,side=0;
let asset=null, pendingFrame=0;
const lenses=document.querySelector('#lenses');
for(const button of lenses.querySelectorAll('button')) {
  button.onclick=()=>openAsset(button.dataset.piece);
}
const homepageLabel=canvas.getAttribute('aria-label');
let elapsed=frozen ? Math.max(at,0) : 0;
let active=!frozen,started=active,previous,idle,held=false,manual=false,returning=false,released=false;
let walkRate=1,torch=query.get('lantern')==='1';
let home,seed,end,interior;
const rise=firstAct();
const lantern=ui.querySelector('#lantern');
lantern.onclick=()=>{torch=!torch;controls();resume();};
function controls(){
  for(const b of buttons) b.hidden=death || inside;
  coreButton.hidden=tourButton.hidden=death || inside;
  coreButton.setAttribute('aria-pressed',core);
  tourButton.setAttribute('aria-pressed',tour);
  insideButton.hidden=death;
  insideButton.textContent=inside ? '湖上' : '入屋';
  next.hidden=!inside;
  for(const b of worlds) {
    b.hidden=!death;
    b.setAttribute('aria-pressed',b.dataset.world===world);
  }
  pause.hidden=!death && !inside;
  lantern.hidden=!death || world==='sg' || elapsed<3.12 || elapsed>=6.92;
  lantern.setAttribute('aria-pressed',torch);
  pause.textContent=(!started || manual && !held) ? '继续' : '暂停';
  change.textContent=death ? '回花园' : '长廊';
  canvas.setAttribute('aria-label',death ? '按住穿过长廊，松手停下。穿过门后，种子落在后山。' : inside ? '旧屋里，轻触推门、翻书、拉开抽屉或让硬币落定。' : homepageLabel);
}
function switchTo(next,enter=false) {
  fromGate=enter && (inside ? fromGate : !death && rise.entered());
  const throughCoin=next && inside;
  nextChapter='';
  if(death && !next && !enter) returning=true;
  if(enter || next) core=tour=false;
  if(match) match.ready=false;
  death=next;
  if(next) fromCoin=throughCoin;
  canvas.dataset.fate='';
  inside=enter;
  writing=false;
  openedLetter=false;
  stamp=0;
  note.hidden=true;
  message.value='';
  message.placeholder='写给过去的自己';
  if(inside) {interior?.reset();side=0;}
  elapsed=0;
  manual=held=torch=false;
  walkRate=1;
  previous=null;
  document.querySelector('#flash').style.opacity=0;
  document.querySelector('#veil').style.opacity=1;
  if(!death && !inside) {rise.reset();stroke.begin();side=0;canvas.dataset.side='0';canvas.dataset.echo='0';}
  resetLens();
  controls();
  resume();
}
coreButton.onclick=()=>{core=true;tour=false;returning=released=false;switchTo(false);};
tourButton.onclick=()=>{core=false;tour=true;returning=released=false;world='alpha';switchTo(false);};
change.onclick=()=>switchTo(!death);
insideButton.onclick=()=>{const exit=inside;switchTo(false,!inside);if(exit) rise.select('home',true);};
function forward(){
  if(!interior) return;
  const t=fromGate && elapsed<5 ? 24 : interior.next(elapsed);
  if(t>=duration) switchTo(true);
  else {elapsed=t;writing=manual=false;controls();resume();}
}
next.onclick=forward;
message.onfocus=()=>{writing=true;};
message.onblur=()=>{writing=false;resume();};
note.onsubmit=e=>{
  e.preventDefault();
  // 此处只判断是否原样写回，不发送、不落盘，也不把文字带入地址栏。
  const text=message.value.trim();
  if(!text) {message.blur();return;}
  world=text==='别那么阴沉。' || text==='别那么阴沉' ? 'sg' : 'beta';
  message.value='';
  openedLetter=false;
  message.blur();
  stamp=elapsed;
  elapsed=Math.min(22.17,elapsed);
  writing=manual=false;
  controls();
  resume();
};
pause.onclick=()=>{ manual=started && !manual;held=false;previous=null;controls();resume(); };
for(const b of worlds) b.onclick=()=>{world=b.dataset.world;switchTo(true);};
controls();
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle=setTimeout(()=>document.body.classList.add('idle'),3400);
}
function flowerFov(aspect){
  return Math.min(78,2*Math.atan(.344*Math.max(1,1.32/aspect))*180/Math.PI);
}
function resetLens() {
  camera.aspect=innerWidth/innerHeight;
  camera.fov=death ? 59 : flowerFov(camera.aspect);
  camera.updateProjectionMatrix();
}
function resize() {
  resetLens();
  const cap=lite ? 1280 : 1920;
  renderer.setPixelRatio(Math.min(devicePixelRatio,lite ? 1.25 : 1.65,cap/Math.max(innerWidth,innerHeight)));
  // 画布像素尺寸可能比布局宽一倍。CSS 负责布局，防止像素比把移动端根视口撑大。
  renderer.setSize(innerWidth,innerHeight,false);
}
// 最后半拍叠回花园首帧构图。每次都从当前画幅的花园取景，竖屏也保持对位。
let match;
function matchGarden(amount){
  if(!match) {
    const target=new T.WebGLRenderTarget(1,1);
    const layer=new T.Scene(),lens=camera.clone();
    const material=new T.MeshBasicMaterial({map:target.texture,transparent:true,depthTest:false,depthWrite:false});
    layer.add(new T.Mesh(new T.PlaneGeometry(2,2),material));
    match={target,layer,lens,material,screen:new T.OrthographicCamera(-1,1,1,-1,0,1)};
  }
  const {target,lens,material,layer,screen}=match;
  const size=renderer.getDrawingBufferSize(new T.Vector2());
  if(target.width!==size.x || target.height!==size.y || !match.ready){
    lens.aspect=camera.aspect;
    lens.fov=flowerFov(lens.aspect);
    lens.position.set(.1,1.69,28.1);
    lens.lookAt(-.7,1.64,24);
    lens.updateProjectionMatrix();
    target.setSize(size.x,size.y);
    seed(0,true,false);
    home.visible=false;
    renderer.setRenderTarget(target);
    renderer.render(scene,lens);
    renderer.setRenderTarget(null);
    match.ready=true;
  }
  material.opacity=amount;
  renderer.autoClear=false;
  renderer.render(layer,screen);
  renderer.autoClear=true;
}
let nextChapter='',fromGate=false,fromCoin=false;
function draw(now, redraw=false) {
  if (asset && !redraw) return;
  // 下一帧再切换，保留过门与白光的最后一帧，避免改变画布尺寸产生黑帧。
  if(nextChapter) {
    const next=nextChapter;
    nextChapter='';
    switchTo(next==='death',next==='rooms');
  }
  if(active && previous!=null && !document.hidden && !writing && !(manual && !held)) {
    elapsed+=Math.min(.25,(now-previous)*.001)*(death && held && elapsed<7.6 ? walkRate : 1);
  }
  previous=now;
  renderer.shadowMap.enabled=!death && !inside;
  if(inside) {
    if(fromGate && elapsed>=5 && elapsed<24) elapsed+=19;
    interior??=rooms(camera,canvas,stroke,query.get('line')==='rooms' ? query.get('pick') : null,()=>{
      // 解码预览后只补画静止的柜子，不改变父时钟。
      if(!active && !asset && inside && canvas.dataset.view==='cabinet') draw(performance.now());
    });
    const place=interior.update(elapsed,fromGate);
    side=interior.side();
    const film=canvas.dataset.view==='film';
    note.hidden=(ui.hidden && !openedLetter) || !film || elapsed<17.54 || elapsed>23.83;
    number.textContent={alpha:'0.571024',beta:'1.143688',sg:'1.048596'}[world];
    if(film && stamp) message.placeholder='仅此页生效';
    next.textContent=elapsed>=24 ? '进长廊' : '下一间';
    renderer.render(place,camera);
    if(active && elapsed>=duration) nextChapter='death';
  } else if(death) {
    end??=lastAct(camera,renderer,home,seed,stroke,lite);
    const room=end(elapsed,world,side,torch);
    lantern.hidden=world==='sg' || elapsed<3.12 || elapsed>=6.92;
    if(fromCoin && elapsed<1.32) {
      const flash=document.querySelector('#flash');
      flash.style.background='#141226';
      flash.style.opacity=1-smooth(0,1.32,elapsed);
    }
    renderer.render(room,camera);
    if(elapsed>=23.44) matchGarden(smooth(23.44,24.86,elapsed));
    if(elapsed>=24.86 && active) nextChapter='rise';
  } else {
    rise(elapsed);
    renderer.render(scene,camera);
    if(active && tour && elapsed>=17.3 && !rise.selected()) rise.select('window');
    if(active && core && elapsed>=17.48 && !rise.selected()) rise.select('arch');
    if(active && ((tour && elapsed>=20.43) || rise.entered())) nextChapter='rooms';
  }
  lenses.hidden=!!asset || !inside || canvas.dataset.view!=='cabinet';
  if(!inside) audio.step(elapsed,death,world,rise.crest,rise.push);
  else audio.room(elapsed,side,interior.landed());
  canvas.dataset.time=elapsed.toFixed(3);
  canvas.dataset.stroke=stroke.count();
  canvas.dataset.returning=returning;
  canvas.dataset.held=held;
  canvas.dataset.speed=held ? walkRate.toFixed(2) : '1';
  if(active && !document.hidden && !(manual && !held) && !writing) pendingFrame=requestAnimationFrame(draw);
  else active=false;
}
function resume() {
  if (asset) return;
  if(!started) {started=true;controls();}
  if(!active) {
    active=true;
    previous=null;
    pendingFrame=requestAnimationFrame(draw);
  }
}
// 每次进入都拥有自己的监听与加载回调。退出过程中也保持父时钟暂停。
function exitKey(e) {
  if (!asset || e.key !== 'Escape' || e.isComposing) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  if (!e.repeat) closeAsset();
}
function closeAsset() {
  const session = asset;
  if (!session || session.closing) return;
  session.closing = true;
  const shown = assetLayer.classList.contains('ready');
  assetLayer.classList.remove('ready');
  assetFrame.inert = true;
  assetBack.focus({preventScroll:true});
  // 旋转屏幕时先重画柜子原来的时刻，防止淡出到黑底。
  resize();
  draw(performance.now(), true);
  function finish() {
    if (asset !== session) return;
    session.events.abort();
    assetFrame.src = 'about:blank';
    assetFrame.removeAttribute('srcdoc');
    assetLayer.hidden = true;
    assetLayer.setAttribute('aria-hidden','true');
    ui.hidden = query.get('embed') === '1';
    canvas.inert = false;
    lenses.hidden = false;
    asset = null;
    previous = null;
    (session.trigger || canvas).focus({preventScroll:true});
    wake();
    audio.cover(false);
    // 定帧初次进入时 started 为假。不要让一次退出顺带按下「继续」。
    if (started && !manual && !document.hidden) resume();
  }
  if (!shown || matchMedia('(prefers-reduced-motion: reduce)').matches) finish();
  else {
    assetFrame.addEventListener('transitionend', finish, {once:true, signal:session.events.signal});
    setTimeout(finish, 540);
  }
}
function openAsset(kind) {
  if (asset) return;
  const local = window.__CHENG_ASSETS?.[kind];
  const turtle = kind === 'turtle';
  const src = turtle ? '../../assets/03-turtle-shell/index.html?embed=1' : '../../assets/04-quantum-field/index.html?ui=1';
  const session = asset = {events:new AbortController(), closing:false,
    trigger: lenses.contains(document.activeElement) ? document.activeElement : null};
  lenses.hidden = true;
  const signal = session.events.signal;
  cancelAnimationFrame(pendingFrame);
  active = false;
  previous = null;
  audio.cover(true);
  canvas.inert = true;
  ui.hidden = true;
  assetFrame.title = turtle ? '龟甲占卜' : '量子场';
  assetFrame.inert = true;
  assetLayer.hidden = false;
  assetLayer.setAttribute('aria-hidden','false');
  assetBack.focus({preventScroll:true});
  const reveal = () => {
    if (session !== asset || session.closing) return;
    assetLayer.classList.add('ready');
    assetFrame.inert = false;
  };
  assetFrame.addEventListener('load', () => {
    if (session !== asset || session.closing) return;
    // HTTP 同源和离线 srcdoc 都有自己的键盘焦点。只接管 Esc，输入与手势仍归原场景。
    const doc = assetFrame.contentDocument;
    if (!doc) { reveal(); return; }
    if (doc.URL === 'about:blank') return;
    const child = doc.defaultView;
    child.addEventListener('keydown', exitKey, {capture:true,signal});
    function firstFrame() {
      if (session !== asset || session.closing || doc !== assetFrame.contentDocument) return;
      const view = turtle ? child.__shell : child.__qf;
      // 原件缺少所需图形能力时，把它自己的错误提示和返回键交给观众。
      if (!view || view.ready) reveal();
      else requestAnimationFrame(firstFrame);
    }
    requestAnimationFrame(firstFrame);
  }, {signal});
  if (local) assetFrame.srcdoc = local;
  else assetFrame.src = src;
}
assetBack.onclick = closeAsset;
window.addEventListener('keydown', exitKey, true);
replay.onclick=()=>{ if(!death){returning=released=false;} switchTo(death,inside); };
window.addEventListener('resize',()=>{ if (asset && !asset.closing) return; resize(); if(!active) draw(performance.now(), true); });
window.addEventListener('pointermove',wake);
window.addEventListener('pointerdown',wake);
document.addEventListener('visibilitychange',()=>{
  previous=null;
  if(!document.hidden && started && !manual) resume();
});
resize();
wake();
pendingFrame=requestAnimationFrame(draw);

function firstAct() {
  const map=haloTexture();
  const sun=new T.DirectionalLight(0xffdab7,3.21);
  sun.position.set(8.2,9.4,-13);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.2,far:57});
  sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
  sun.shadow.normalBias=.024;
  sun.shadow.bias=-.00021;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  scene.add(sun,new T.HemisphereLight(0x9cbff5,0x3e679b,1.02));
  const windowLight=new T.PointLight(0xffad54,5.1,4.6);
  windowLight.position.set(-2.58,1.58,4.93);
  const eavesLight=new T.PointLight(0xffa059,8.3,6.1);
  eavesLight.position.set(1.96,2.34,.78);
  scene.add(windowLight,eavesLight);
  home=new T.Group();
  scene.add(home);
  const house=buildHouse(home,map,lite);
  const water=lake(scene,renderer,camera,house,home,lite);
  seed=flower(scene,map);
  const trace=stroke.onLake(scene);
  const views={
    home:[V(-5.24,2.35,35.8),V(-3.7,4.81,0)],
    front:[V(3,4.6,28),V(0,4.71,0)],
    quay:[V(-6.14,.53,12.67),V(-1.77,3.49,1.03)],
    far:[V(12.71,5.61,58.2),V(-7.2,6.85,0)],
    window:[V(-1.62,1.55,8.16),V(-2.91,1.56,3.81)],
    arch:[V(.69,1.27,2.12),V(.98,1.27,-.74)],
    below:[V(.18,9,22),V(0,-1,9)]
  };
  const startView=Object.hasOwn(views,query.get('view')) ? query.get('view') : '';
  const focus=V(), ray=new T.Raycaster(), plane=new T.Plane(V(0,1,0),0);
  let view=startView, move, angle=0,zoom=1, elevation=0, pointer, last, glimpse=0;
  let progress=0,glance=-100,openAt=Infinity,push=0;
  let pressY=0;
  function reset(){
    view=''; move=null; angle=elevation=glimpse=push=0;openAt=Infinity;
    zoom=1; glance=-100;
    pointer=last=null;
    water.clear();
    seed.wind();
  }
  function select(next,immediate=false) {
    nextChapter='';
    document.querySelector('#flash').style.opacity=0;
    openAt=Infinity;push=0;
    if(next===view && next!=='home') next='home';
    move=immediate ? null : {eye:camera.position.clone(),focus:focus.clone(),time:elapsed,glimpse,progress};
    view=next;
    angle=elevation=0;
    zoom=1;
    resume();
  }
  for(const b of buttons) b.onclick=()=>{
    core=tour=false;
    controls();
    select(b.dataset.view);
  };
  function aim(e){
    camera.updateMatrixWorld();
    ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
    return ray.ray;
  }
  function hit(e){
    aim(e);
    return ray.ray.intersectPlane(plane,V());
  }
  function mark(e){
    if(!view && elapsed<5.14) return;
    const p=hit(e);
    if(!p || p.length()>50 || (last && p.distanceTo(last)<.23)) return;
    if(!view && pointer?.drawing) stroke.record(e.clientX/innerWidth,e.clientY/innerHeight,p);
    last=p;
    if(elapsed>=5.14 || view) water.ripple(p);
    audio.drop();
  }
  function brush(e){
    const spot=aim(e).intersectSphere(new T.Sphere(seed.group.position,.82),V());
    if(!spot) return;
    elapsed=2.2;
    released=pointer.flower=true;
    seed.wind(.33,1,spot);
  }
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    if(inside) {
      const touched=interior?.touch(elapsed,aim(e));
      if(!touched) return;
      if(touched==='asset:turtle' || touched==='asset:quantum') { e.preventDefault(); openAsset(touched.slice(6)); return; }
      const act=canvas.dataset.view;
      if(touched==='reactive') { resume(); return; }
      if(act==='film'){
        openedLetter=true;
        note.hidden=false;
        message.focus();
        return;
      }
      if(act!=='coin') {
        const action={dark:1.32,study:7.33,cabinet:12.1}[act];
        if(action && elapsed<action) elapsed=action;
        else forward();
      }
      resume();
      return;
    }
    if(death) {
      if(elapsed<8.18) {
        pressY=e.clientY;
        walkRate=.83;
        manual=held=true;
        controls();
        resume();
      } else if(!active || manual) {
        manual=false;
        controls();
        resume();
      }
      return;
    }
    if(view==='arch' && !move && aim(e).intersectsBox(
      new T.Box3().setFromCenterAndSize(V(.94,1.38,-.82),V(1.76,2.76,.35)))){
      pointer=null;
      openAt=Math.min(openAt,elapsed);
      resume();
      return;
    }
    const drawing=!view && elapsed>5.14 && progress<1.9;
    if(drawing) stroke.draft();
    pointer={x:e.clientX,y:e.clientY,angle,elevation,drawing};
    last=null;
    if(!view && elapsed<2.2) {
      pointer.since=elapsed;
      brush(e);
    } else mark(e);
    resume();
  };
  canvas.onpointermove=e=>{
    if(!e.isPrimary) return;
    if(death && held) walkRate=T.MathUtils.clamp(.83+2.2*(pressY-e.clientY)/innerHeight,.22,1.72);
    if(death || inside || !pointer) return;
    if(!view && elapsed<2.2) brush(e);
    if(pointer.flower) {
      const dx=e.clientX-pointer.x;
      seed.wind(.33+Math.abs(dx)/innerWidth*2.7,dx < -7 ? -1 : 1);
      return;
    }
    if(view==='home' || (!view && progress>=5.54)) {
      if(tour||core){core=tour=false;controls();}
      angle=T.MathUtils.clamp(pointer.angle+(pointer.x-e.clientX)*2.3/innerWidth,-.87,.87);
      elevation=T.MathUtils.clamp(pointer.elevation+(e.clientY-pointer.y)*16/innerHeight,-3,9);
    } else mark(e);
  };
  canvas.onpointerup=e=>{
    if(!e.isPrimary || inside) return;
    if(death) {if(held && elapsed>=8.18) manual=false; held=false; controls(); return;}
    if(!pointer) return;
    const click=Math.hypot(pointer.x-e.clientX,pointer.y-e.clientY)<7;
    pointer=null;
    if(!click) return;
    if(progress>=5.54) { core=tour=false; controls(); }
    if(view==='window' && !move && aim(e).intersectsBox(
      new T.Box3().setFromCenterAndSize(V(-2.85,1.51,3.96),V(1.29,1.56,.36)))) return switchTo(false,true);
    if(view && view!=='home') return select('home');
    if(progress<5.54) return;
    const near=v=>{
      v.project(camera);
      return Math.hypot((v.x+1)*innerWidth/2-e.clientX,(1-v.y)*innerHeight/2-e.clientY)<Math.max(30,innerHeight*.077);
    };
    if(near(V(-2.85,1.51,4))) select('window');
    else if(near(V(.94,1.36,1.4))) select('arch');
    else if(hit(e)) glance=elapsed;
  };
  canvas.onpointercancel=e=>{ if(!e.isPrimary) return; pointer=null; held=false; controls(); resume(); };
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !asset && !e.repeat && !e.isComposing) {
      if(document.activeElement===message){message.blur();return;}
      const exit=inside || death;
      if(exit) switchTo(false);
      core=tour=false;
      controls();
      select('home',exit);
    }
  });
  canvas.onwheel=e=>{
    if(death || inside) return;
    if(view==='home' || (!view && progress>=5.54)) {
      e.preventDefault();
      zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.5,1.46);
      resume();
    }
  };
  function update(t) {
    if(pointer?.since!=null && !pointer.flower && t<2.2 && t-pointer.since>=.36){
      // 长按模拟吹气，不需要麦克风权限。
      elapsed=t=2.2;
      released=pointer.flower=true;
      seed.wind(.85);
    }
    const crest=water.advance(t);
    canvas.dataset.crest=Number.isFinite(crest) ? crest.toFixed(3) : '';
    const eye=camera.position;
    const phase=Math.max(0,t-crest);
    if(frozen && !started && core && t>=17.48) {
      view='arch';
      move={eye:views.home[0],focus:views.home[1],time:17.48,progress:7,glimpse:0};
    }
    const lift=smooth(1.65,6.15,phase);
    const plunge=smooth(.0,1.97,phase);
    const flight=smooth(1.93,6.35,t);
    const settle=smooth(6.82,9.2,t);
    const home=views.home[0].clone().multiplyScalar(zoom);
    const wide=smooth(.73,1.52,camera.aspect);
    const subject=views.home[1].clone();
    subject.x*=wide;
    subject.x+=(-subject.x)*(1-smooth(.5,1,zoom));
    home.applyAxisAngle(V(0,1,0),angle);
    home.y=Math.max(1.03,home.y+elevation);
    const moment=t-glance;
    const brief=smooth(0,1.37,moment)*(1-smooth(1.5,3.92,moment));
    if(!view) {
      eye.set(.1,1.69,28.1).lerp(views.below[0],flight).lerp(V(-2,6.54,24),settle)
        .lerp(V(-7.25,1.34,24.78),plunge).lerp(home,lift);
      focus.set(-.7,1.64,24).lerp(views.below[1],flight).lerp(V(0,-4.54,0),settle)
        .lerp(V(-.2,6.82,-.4),plunge).lerp(subject,lift);
      // 从花园上方俯向湖心时，让冠毛上面仍留一小块天空。
      focus.y+=1.41*smooth(3.84,4.83,t)*(1-smooth(4.83,5.86,t));
      progress=phase;
      glimpse=Math.max(smooth(5.06,6.31,t)*(1-smooth(6.58,7.7,t)),
        .87*smooth(7.53,8.43,t)*(1-smooth(8.55,9.83,t)))*(1-plunge);
    } else {
      const k=move ? smooth(0,core ? 3.72 : 2.3,t-move.time) : 1;
      const target=view==='home' ? home : views[view][0];
      eye.copy(target);
      focus.copy(view==='home' ? subject : views[view][1]);
      progress=phase>5.8 ? phase : 9;
      glimpse=view==='below' ? 1 : 0;
      if(move) {
        eye.lerp(move.eye,1-k);
        focus.lerp(move.focus,1-k);
        glimpse=T.MathUtils.lerp(move.glimpse,glimpse,k);
        progress=T.MathUtils.lerp(move.progress,progress,k);
        if(k===1) move=null;
      }
      if(view==='arch'){
        eye.x-=Math.sin(k*Math.PI)*2.71;
        eye.y-=Math.sin(k*Math.PI)*.73;
        if(core) openAt=Math.min(openAt,21.77);
        push=smooth(0,1.72,t-openAt);
        const walk=smooth(.57,2.6,t-openAt);
        eye.lerp(V(.97,1.37,-2.1),walk);
        focus.lerp(V(.94,1.29,-9),walk);
      }
      if(view==='below') eye.x+=.68*Math.sin(t*.3)*k;
      if(view==='window' && tour) {
        const enter=smooth(19.36,20.43,t);
        eye.lerp(V(-2.94,1.52,4.42),enter);
        focus.lerp(V(-2.96,1.52,3.94),enter);
      }
    }
    const dark=Math.max(tour ? smooth(19.61,20.43,t) : 0,smooth(1.85,2.59,t-openAt));
    const flash=document.querySelector('#flash');
    flash.style.background='#100d19';
    flash.style.opacity=dark;
    update.crest=crest;
    update.push=openAt;
    canvas.dataset.push=push.toFixed(3);
    resetLens();
    camera.fov+=view ? 0 : plunge*(1-lift)*13.;
    camera.updateProjectionMatrix();
    camera.lookAt(focus);
    windowLight.intensity=5.1*smooth(.8,1.91,progress);
    eavesLight.intensity=8.3*smooth(2.34,3.5,progress);
    canvas.dataset.kept=seed(view ? 20 : t,returning,released);
    trace(view ? 9 : progress);
    water.render(t,progress,Math.max(glimpse,brief),push,openAt);
    for(const b of buttons) b.setAttribute('aria-pressed', b.dataset.view===(view || (progress>=5.54 ? 'home' : '')));
    canvas.dataset.view=view || (progress>=5.54 ? 'home' : 'rise');
    canvas.dataset.glimpse=Math.max(brief,glimpse).toFixed(3);
  }
  update.entered=()=>elapsed-openAt>=2.6;
  update.reset=reset;
  update.select=select;
  update.selected=()=>view;
  return update;
}
