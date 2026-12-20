import * as T from 'three';
import { V, smooth, haloTexture } from './geometry.js';
import { buildHouse } from './house.js';
import { lake } from './lake.js';
import { corridor } from './corridor.js';
import { flower } from './flower.js';

const query = new URLSearchParams(location.search);
const death = query.get('line')==='death';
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
const renderLine=death ? corridor(scene,camera,renderer) : firstAct();
if(death) {
  for (const b of buttons) b.hidden=true;
  const link=ui.querySelector('a');
  link.href='?line=rise';
  link.textContent='蒲公英';
  canvas.setAttribute('aria-label','穿过长廊，白光退去，种子落到山坡。');
}

let elapsed=frozen ? Math.max(at,0) : 0;
let active=!frozen;
let previous, idle;
function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idle);
  idle=setTimeout(()=>document.body.classList.add('idle'),3400);
}
function resize() {
  camera.aspect=innerWidth/innerHeight;
  camera.fov=death ? 48 : Math.min(78,2*Math.atan(.344*Math.max(1,1.32/camera.aspect))*180/Math.PI);
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65,1920/innerWidth));
  renderer.setSize(innerWidth,innerHeight);
}
function draw(now) {
  if (active && previous!=null) elapsed+=Math.min(.25,(now-previous)*.001);
  previous=now;
  renderLine(elapsed);
  renderer.render(scene,camera);
  canvas.dataset.time=elapsed.toFixed(3);
  if(active) requestAnimationFrame(draw);
}
function resume() {
  if(!active) {
    active=true;
    previous=null;
    requestAnimationFrame(draw);
  }
}
replay.onclick=()=>{ elapsed=0; previous=null; renderLine.reset?.(); resume(); };
window.addEventListener('resize',()=>{ resize(); if(!active) draw(performance.now()); });
window.addEventListener('pointermove',wake);
window.addEventListener('pointerdown',wake);
document.addEventListener('visibilitychange',()=>{ previous=null; });
resize();
wake();
requestAnimationFrame(draw);

function firstAct() {
  const map=haloTexture();
  const sun=new T.DirectionalLight(0xffd4a0,3.65);
  sun.position.set(11,15,6);
  sun.castShadow=true;
  Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:.2,far:57});
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.normalBias=.024;
  sun.shadow.bias=-.00021;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  scene.add(sun,new T.HemisphereLight(0xd2e4ff,0x658998,1.55));
  const house=buildHouse(scene,map);
  const water=lake(scene,renderer,camera,house);
  const seed=flower(scene,map);
  const views={
    home:[V(3,4.6,28),V(0,4.71,0)],
    window:[V(-1.62,1.55,8.16),V(-2.91,1.56,3.81)],
    arch:[V(.94,1.02,2.55),V(.94,1.36,-6)],
    below:[V(.18,9,22),V(0,-1,9)]
  };
  const startView=Object.hasOwn(views,query.get('view')) ? query.get('view') : '';
  const focus=V(), ray=new T.Raycaster(), plane=new T.Plane(V(0,1,0),0);
  let view=startView, move, angle=0,zoom=1, elevation=0, pointer, last, glimpse=0;
  let progress=0,drawn=0,advance=0,splash=false,glance=-100;
  function reset(){
    view=''; move=null; angle=elevation=glimpse=drawn=advance=0;
    zoom=1; splash=false; glance=-100;
    pointer=last=null;
    water.clear();
  }
  function select(next) {
    if(next===view && next!=='home') next='home';
    move={eye:camera.position.clone(),focus:focus.clone(),time:elapsed,glimpse,progress};
    view=next;
    angle=elevation=0;
    zoom=1;
    resume();
  }
  for(const b of buttons) b.onclick=()=>select(b.dataset.view);
  function hit(e){
    ray.setFromCamera(new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
    return ray.ray.intersectPlane(plane,V());
  }
  function mark(e){
    const p=hit(e);
    if(!p || p.length()>50 || (last && p.distanceTo(last)<.23)) return;
    if(last && elapsed>7.85 && elapsed<9.6 && !view) {
      drawn+=Math.min(.7,last.distanceTo(p));
      if(drawn>2.5 && !advance) advance=elapsed;
    }
    last=p;
    water.ripple(p,elapsed);
  }
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId);
    pointer={x:e.clientX,y:e.clientY,angle,elevation};
    last=null;
    if(!view && elapsed<2.2) elapsed=2.2;
    else mark(e);
    resume();
  };
  canvas.onpointermove=e=>{
    if(!pointer) return;
    if(view==='home' || (!view && progress>=5.8)) {
      angle=T.MathUtils.clamp(pointer.angle+(pointer.x-e.clientX)*2.3/innerWidth,-.87,.87);
      elevation=T.MathUtils.clamp(pointer.elevation+(e.clientY-pointer.y)*16/innerHeight,-3,9);
    } else mark(e);
  };
  canvas.onpointerup=e=>{
    if(!pointer) return;
    const click=Math.hypot(pointer.x-e.clientX,pointer.y-e.clientY)<7;
    pointer=null;
    if(!click) return;
    if(view && view!=='home') return select('home');
    if(progress<5.8) return;
    const near=v=>{
      v.project(camera);
      return Math.hypot((v.x+1)*innerWidth/2-e.clientX,(1-v.y)*innerHeight/2-e.clientY)<Math.max(30,innerHeight*.077);
    };
    if(near(V(-2.85,1.51,4))) select('window');
    else if(near(V(.94,1.36,1.4))) select('arch');
    else if(hit(e)) glance=elapsed;
  };
  canvas.onpointercancel=()=>{ pointer=null; };
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape') select('home');
  });
  canvas.onwheel=e=>{
    if(view==='home' || (!view && progress>=5.8)) {
      e.preventDefault();
      zoom=T.MathUtils.clamp(zoom*Math.exp(e.deltaY*.001),.5,1.46);
      resume();
    }
  };
  function update(t) {
    const s=t+(advance ? (9.72-advance)*smooth(advance,advance+.91,t) : 0);
    const eye=camera.position;
    const lift=smooth(8.8,15.6,s);
    const flight=smooth(1.93,6.35,t);
    const settle=smooth(6.82,9.2,s);
    const home=views.home[0].clone().multiplyScalar(zoom);
    home.applyAxisAngle(V(0,1,0),angle);
    home.y=Math.max(1.03,home.y+elevation);
    const moment=t-glance;
    const brief=smooth(0,1.37,moment)*(1-smooth(1.5,3.92,moment));
    if(!view) {
      eye.set(.1,1.69,28.1).lerp(views.below[0],flight).lerp(V(-2,6.54,24),settle).lerp(home,lift);
      focus.set(-.7,1.64,24).lerp(views.below[1],flight).lerp(V(0,-4.54,0),settle).lerp(views.home[1],lift);
      progress=Math.max(0,s-9.6);
      glimpse=smooth(5.06,6.38,t)*(1-smooth(6.98,8.47,s));
      if(t>=6.82 && !splash) { water.ripple(V(0,0,10.3),6.82); splash=true; }
    } else {
      const k=move ? smooth(0,2.3,t-move.time) : 1;
      const target=view==='home' ? home : views[view][0];
      eye.copy(target);
      focus.copy(views[view][1]);
      progress=9;
      glimpse=view==='below' ? 1 : 0;
      if(move) {
        eye.lerp(move.eye,1-k);
        focus.lerp(move.focus,1-k);
        glimpse=T.MathUtils.lerp(move.glimpse,glimpse,k);
        progress=T.MathUtils.lerp(move.progress,9,k);
        if(k===1) move=null;
      }
      if(view==='below') eye.x+=.68*Math.sin(t*.3)*k;
    }
    camera.lookAt(focus);
    seed(view ? 20 : t);
    water.render(t,progress,Math.max(glimpse,brief));
    for(const b of buttons) b.setAttribute('aria-pressed', b.dataset.view===(view || (progress>=5.8 ? 'home' : '')));
    canvas.dataset.view=view || 'rise';
  }
  update.reset=reset;
  return update;
}
