import * as T from 'three';
import { backstage, rehearse, prepareImages, dismantle } from '../../shell/backstage.js';
import { V, TAU, Batch, smooth } from '../../lib/geometry.js';
import { openBook } from './leaf.js';
import { roomActions } from './actions.js';
import { cinema } from './cinema.js';
import { iris } from '../../shell/iris.js';
import { splice, project } from './splice.js';
import { cabinet, loadPlates } from './cabinet.js';
import { coins } from './coins.js';
import { charStep, inscription } from './engraving.js';
import { endTurn, startTurn, spinAt, impacts, ticks } from './toss.js';
import { outlook } from './outlook.js';

const brass=0xe4a84e, edge=0xc08049;
const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 grain;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n grain=position;');
  shader.fragmentShader='varying vec3 grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 uvWood=grain.xy+vec2(grain.z*.42,grain.z*.83);
    float vein=uvWood.y+sin(3.*uvWood.x+uvWood.y)*.009+sin(15.*uvWood.x)*.001;
    float dust=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
    diffuseColor.rgb*=.9+.054*sin(284.*vein)+.041*sin(121.*vein)+.11*dust;
  `);
};
const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
const circle=(r,w)=>new T.TorusGeometry(r,w,8,64);


export const preload=loadPlates;
export const meta={id:'r2-study',title:'纸页的背面'};
const length=[9.92,5.4,8.5,13.81];
const names=['book','cabinet','film','coin'];
const matchTime=[1.16,.98,.86];

// 上一段的 exit 是活的，只有在 enter 时才能取相机、种子与手势的最终位置。
export function create(ctx,ready) {
  return ready??prepare(ctx);
}

export function prepare(ctx,previous) {
  const {camera,canvas,renderer,story,map}=ctx;
  const exit={};
  const scene=new T.Scene();
  const groups=names.map(()=>new T.Group());
  scene.background=new T.Color(0x0b0b18);
  const ambient=new T.HemisphereLight(0xffe9cf,0x86778a,1.17);
  const sun=new T.DirectionalLight(0xffcd8a,1.46);
  sun.position.set(-2,5,4);
  scene.add(...groups,sun,ambient);
  const fade=iris(renderer,camera),transition=splice(ctx);
  const table=new Batch();
  for(let j=0;j<13;j++) table.box(j%2 ? 0x6c3824 : 0x773820,0,.944,1.47-.236*j,8,.165,.234);
  for(const s of [-1,1]) table.box(edge,2.64*s,.46,-.41,.18,.93,.18);
  table.box(edge,0,.89,1.64,8,.22,.09);
  table.box(brass,0,.93,1.695,8,.026,.016);
  table.mesh(scene,material,false);
  let object,beyond,cabinetScene,film;
  const glow=new T.PointLight(0xffbd64,4.21,6);
  glow.position.set(1.68,2.43,1.11);
  groups[3].add(glow);
  const motifs=new Batch();
  for(const r of [1.12,1.14,1.32]) motifs.add(circle(r,.009),brass,V(0,1.033,.331),V(1,1,1),
    new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2));
  motifs.mesh(groups[3],material,false);
  loadPlates();
  const queue=backstage(ctx);
  const fetchBook=queue.add(function*(){
    const leaf=yield* openBook(ctx,previous);
    yield;
    yield* prepareImages(ctx,previous.study.room);
    rehearse(ctx,previous.study.room,ctx.scene);
    return leaf;
  });
  // 每间房只按照自己有的灯具编译。编译时使用独立场景，避免隐藏灯或重复数到同一盏。
  const prep=group=>{
    const lights=new T.Scene();
    lights.add(sun.clone(),ambient.clone());
    const saved=group.visible;
    group.visible=true;
    try {rehearse(ctx,group,lights,{shadow:false});}
    finally {group.visible=saved;}
  };
  const fetchCabinet=queue.add(function*(){
    cabinetScene=cabinet(groups[1],map,material,lit,ctx.redraw);
    yield;
    yield* prepareImages(ctx,groups[1]);
    prep(groups[1]);
  });
  const fetchFilm=queue.add(function*(){
    film=yield* cinema(groups[2],map,material,lit,story);
    yield;
    yield* prepareImages(ctx,groups[2]);
    prep(groups[2]);
  });
  const fetchCoins=queue.add(function*(){
    object=yield* coins(groups[3]);
    yield;
    beyond=yield* outlook(groups[3],map,material,lit);
    yield;
    yield* prepareImages(ctx,groups[3]);
    prep(groups[3]);
  });
  const prompt=document.querySelector('#prompt');
  const projected=V(),ray=new T.Raycaster(),mouse=new T.Vector2(),sight=new T.Vector2();
  let book,source,ui;
  let index=0,t=0,age=0,exitAt=null,ended=false,press=null;
  let opacity=0,shade=0,inspect=0,rotation=0,look=false,side=0,place='book',notice='';
  let anchor=0,aim=0,revolveAfter=0,keyInspect=false;
  let ready=false,token=[],approach=0;
  let reading=false,unfold=0,seal=[];
  function read(open=!reading) {
    if(index!==0||exitAt!==null||!ready)return;
    reading=open;
    canvas.focus({preventScroll:true});
    canvas.setAttribute('aria-label',open?'信上写着「别那么阴沉。」按 Esc 收起。':'点印章看信，左页打开折纸台，点右页铜镜去奇物柜');
    if(reading)story.visited.add('note');
    ctx.audio?.action('leaf');
    ctx.redraw();
  }

  // t 同时是页上的位置，age 单调递增。撤回时只有纸页和它托住的种子回退，
  // 尘埃、风和前一次松手后的余振仍沿真实的时间往前。
  let leafDirection=1,drawBack=false,dragging=false,corner=0;
  let tension=0,recoil=0,settle=0,pageTouch=0;
  function guidePage(info) {
    const span=Math.min(info.w*.71,info.h*.94);
    const shift=(press.x-info.x)/span;
    if(!dragging&&Math.abs(shift)<.027) return;
    if(!dragging) {
      // 合拢的页只可向右折回。大幅越过端点时不把已打开的纸强行退回半程。
      if(press.wasReady&&shift>0){press.swiped=true;return;}
      ctx.audio?.action('leaf');story.visited.add('turn');
      press.base=press.wasReady?2.65:press.start<.29?.29:Math.min(2.66,press.start);
      dragging=true;
    }
    const speed=(press.lastX-info.x)/span*1000/Math.max(16,info.now-press.lastTime);
    press.speed=.5*press.speed+.5*T.MathUtils.clamp(speed,-2.2,2.2);
    press.lastX=info.x;press.lastTime=info.now;
    corner=T.MathUtils.clamp(-info.ny*1.68,-1,1);
    press.target=T.MathUtils.clamp(press.base+3.03*shift,0,3.17);
    press.pinch=T.MathUtils.clamp(.42*(press.target-t)+.37*press.speed,-1.24,1.24);
  }
  function pageDown(origin,last=origin){
    press={x:origin.x,y:origin.y,stamp:age,start:t,lastX:origin.x,lastTime:origin.now,speed:0,
      target:t,pinch:0,base:t,page:true,wasReady:ready};
    if(last!==origin)guidePage(last);
  }
  function releasePage(cancel=false) {
    if(!press?.page)return;
    const used=dragging;
    if(used){
      const aim=cancel?press.start:press.target+.27*press.speed;
      leafDirection=aim>1.5?1:-1;
      drawBack=leafDirection<0;
      if(drawBack)story.visited.add('reread');
      ctx.audio?.action('leaf');
      recoil+=.58*press.speed+.74*tension;
      settle=1.31+Math.min(1.53,Math.abs(press.speed));
      dragging=false;
    } else if(t<=.48&&!press.wasReady){
      leafDirection=1;drawBack=false;
    }
    press=null;
    return used;
  }
  function pageStep(dt) {
    if(dragging&&press?.page) {
      t=T.MathUtils.damp(t,press.target,21,dt);
      tension=T.MathUtils.damp(tension,press.pinch,17,dt);
      press.pinch*=Math.exp(-dt*5.);
    } else {
      // 严重掉帧也保持衰减稳定。上一次掀起的角在松手后多回弹一小次。
      for(let rem=dt;rem>1e-8;rem-=1/120){
        const h=Math.min(rem,1/120);
        recoil-=h*(104*tension+9.46*recoil);
        tension+=h*recoil;
      }
      const wait=press?.page&&!press.wasReady&&age-press.stamp>.17;
      if(!wait){
        const rate=drawBack?-Math.max(.88,settle):leafDirection>0?Math.max(1,settle):0;
        t=Math.max(0,t+dt*rate);
        settle=T.MathUtils.damp(settle,0,2.18,dt);
        if(drawBack&&t===0){drawBack=false;leafDirection=0;}
      }
    }
    pageTouch=T.MathUtils.damp(pageTouch,sight.x,5.3,dt);
  }
  function post(world) {
    story.world=world;
    film.send();
    story.visited.add('letter');
    ctx.audio?.action('post');
  }
  function enter(from) {
    queue.start();
    source=previous=from;
    book=fetchBook();
    book.capture();
    Object.assign(exit,{lake:source.lake,stroke:source.stroke});
    ui=roomActions(ctx,advance,post,()=>read(),
      (kind,state,shot)=>cabinetScene.remember(kind,state,shot),
      (saved,change)=>change?cabinetScene.paper.keep(saved,age):cabinetScene.paper.mark(saved));
    canvas.classList.remove('reading');
    label();
  }
  function label() {
    canvas.setAttribute('aria-label',[
      '横拖纸角翻页，向左键重读，向右键翻开，按 E 查看夹信。左页打开折纸台，右页前往奇物柜',
      '两面镜子里有龟甲和量子场。点碎纸或按 E 给未来留话，空格去放映室',
      '幕布可开合。触海起风，轻弹琴键，碰落茶花。点放映机或按 P 停片，点数字给湖边的自己寄一句话',
      '轻点落定，按住转动。按 E 读边铭，用左右键转，按 Esc 放下。也可以等它一直旋转'
    ][index]);
    canvas.dataset.view=place;
  }
  function canHold(){
    return index===3&&t>=startTurn&&t<endTurn&&!side;
  }
  function pickUp(){
    if(look)return;
    const first=-(camera.aspect<.81?5.27:6.78)*charStep;
    if(inspect<.2) rotation=aim=first;
    anchor=TAU*Math.round((object.angle()-rotation)/TAU);
    revolveAfter=age+1.16;
    look=true;story.visited.add('edge');
    canvas.setAttribute('aria-label',inscription+' 再按 E 或 Esc 放下。');
  }
  function putDown(){
    if(press?.glass)beyond.release();
    if(look) {
      anchor=TAU*Math.round((object.angle()-rotation)/TAU);
      label();
    }
    press=null;look=false;keyInspect=false;
  }
  function advance() {
    if(!ready || exitAt!==null) return;
    if(index===0&&(reading||unfold>0)){read(false);return;}
    if(index===3) {
      if(canHold()&&!look&&!press?.coin)object.land(t);
      return;
    }
    exitAt=age;
    press=null;
    ready=false;
    ctx.redraw();
  }
  function key(e) {
    if(e.type!=='keydown') return;
    if(canHold()){
      if(!e.repeat && e.code==='KeyE'){
        if(look)putDown();
        else if(!press){pickUp();keyInspect=true;ctx.audio?.action('bronze');}
        return true;
      }
      if(look){
        if(e.code==='ArrowLeft'||e.code==='ArrowRight'){
          aim+=(e.code==='ArrowLeft'?1:-1)*charStep*(e.repeat?1:2);
          revolveAfter=age+3.6;
          return true;
        }
        if(['Space','Escape','Enter'].includes(e.code)){putDown();return true;}
      }
    }
    if(e.repeat) return false;
    if(index===0 && exitAt===null){
      if(e.code==='KeyE'&&ready){read();return true;}
      if(reading&&['ArrowLeft','Enter','Space','Escape','ArrowRight'].includes(e.code)){
        read(false);return true;
      }
      if(e.code==='ArrowLeft'&&t>.15){
        releasePage(true);leafDirection=-1;drawBack=true;
        t=Math.min(t,3.53);ctx.audio?.action('leaf');
        story.visited.add('reread');return true;
      }
      if(!ready&&['Space','Enter','ArrowRight'].includes(e.code)){
        releasePage(true);leafDirection=1;drawBack=false;return true;
      }
    }
    if(exitAt!==null)return false;
    if(index===1&&e.code==='KeyE'&&ready){ui.open('future');return true;}
    if(index===2&&e.code==='KeyP'){
      film.switchOn();story.visited.add('projector');return true;
    }
    if(index===2 && /^Digit[1-9]$/.test(e.code)) {
      film.key(2*(Number(e.code.slice(-1))-1));story.visited.add('key');return true;
    }
    if(['Space','Enter','ArrowRight'].includes(e.code)){
      advance();return true;
    }
  }
  const cast=info=>{
    mouse.set(info.nx,info.ny);
    ray.setFromCamera(mouse,camera);
    return ray.ray;
  };
  function pointer(kind,info) {
    if(!info) return;
    if(kind==='leave'||kind==='cancel'){
      releasePage(true);
      mouse.set(0,0);if(!keyInspect)putDown();return;
    }
    const beam=cast(info);
    if(exitAt!==null) return;
    if(kind==='down'){
      if(index===0){
        if(reading||unfold>.1){read(false);return;}
        pageDown(info);return;
      }
      if(keyInspect){putDown();return;}
      press={x:info.x,y:info.y,stamp:age,coin:false};
      if(index===3&&side>0&&t>=9.93){
        press.glass=beyond.hold(ray);
        if(press.glass)story.visited.add('mirror');
      }
      if(canHold()){
        press.coin=object.hit(beam);
        if(press.coin) ctx.audio?.action('bronze');
      }
      if(index===2 && t>.4){
        const hit=film.touch(ray,false);
        if(hit==='letter') ui.letter();
        if(hit) story.visited.add(hit);
      }
    }
    if(kind==='move'&&press) {
      if(press.page){guidePage(info);return;}
      if(press.glass){beyond.hold(ray);return;}
      if(index===2 && film.touch(ray,true)==='key') story.visited.add('key');
      if(index===3 && press.coin) {
        const dx=(info.x-press.x)/info.w;
        if(Math.abs(dx)>.025)pickUp();
        if(look&&Math.abs(dx)>.002){
          aim+=TAU*1.34*dx;
          press.x=info.x;
          revolveAfter=age+2.4;
        }
      }
    }
    if(kind==='up' && press) {
      if(index===3 && press.coin && !look && !side) object.land(t);
      if(index===0) {
        const visible=press.wasReady&&!press.swiped;
        const turned=releasePage();
        if(!turned && visible && ready) {
          const note=book.noteHit(ray.ray);
          if(note)read();
          else if(book.onPage(ray.ray)){
            if(info.nx<-.06) ui.open('crane');
            else advance();
          }
        }
      } else if(index===1){
        const item=cabinetScene.hit(beam);
        if(item) ui.open(item.slice(6));
      }
      putDown();
    }
  }

  // 和交接那一帧走同一段机位。避免把前一场的灯或时间带过来。
  function coinView(camera,t,bearing,dt,age){
    const k=smooth(1.33,4.17,t);
    camera.position.set(0,2.23,3.64).lerp(V(.08,2.41,2.51),k);
    camera.fov=42;
    const intensity=beyond.update(t,camera,side,bearing,sight,dt,age);
    const narrow=1-smooth(.36,1.3,camera.aspect);
    camera.fov+=narrow*(35-19*smooth(6.43,9.72,t));
    // 三枚都留在窄屏上。腾空时抬眼，落地后再贴近桌面。
    const lift=smooth(.17,.59,t)*(1-smooth(.6,1.27,t));
    camera.fov=Math.max(camera.fov+3*lift,(1-smooth(6.47,8.91,t))*T.MathUtils.radToDeg(
      2*Math.atan(1.188/(Math.max(1.94,camera.position.z-.566)*camera.aspect))));
    if(inspect>.001){
      const q=camera.quaternion.clone();
      camera.position.lerp(V(0,1.563,1.341),inspect);
      camera.lookAt(0,1.515,.886);
      camera.quaternion.slerp(q,1-inspect);
      camera.fov=T.MathUtils.lerp(camera.fov,28+31*narrow,inspect);
    }
    glow.intensity=4.21*intensity;
    ambient.intensity*=intensity;
    sun.intensity*=intensity;
  }
  function lighting(n) {
    for(let i=1;i<=3;i++)groups[i].visible=i===n;
    ambient.intensity=n===1?.25:.94;
    sun.intensity=n===1?.55:1.42;
  }
  const feed=V(-1.944,2.17,.246),take=V(-1.196,2.17,.246),disk=V(.155*2.72,2.89+.078*2.72,-1.56);
  function copy(eye) {
    lighting(index+1);
    try {
      if(index===0){
        fetchCabinet();cabinetScene.update(0,eye);
      }
      if(index===1){
        fetchFilm();film.update(0,eye,0,ctx.motion,0,true);
      }
      if(index===2){
        fetchCoins();
        const bearing=source.stroke.bearings();
        object.update(0,bearing,0,0,0);
        coinView(eye,0,bearing,0,0);
      }
      eye.updateProjectionMatrix();eye.updateMatrixWorld();
      renderer.render(scene,eye);
      if(index===0)return [project(eye,V(0,2.241,-.96),1.36)];
      if(index===1)return [project(eye,feed,.346),project(eye,take,.346)];
      return [project(eye,object.center,.39)];
    } finally {lighting(index);}
  }
  function match(){
    if(index===0){
      const center=book.project(.5,-.05862),outer=book.project(.5+259/864,-.05862);
      return [V(center[0]*camera.aspect,center[1],Math.abs(outer[0]-center[0])*camera.aspect)];
    }
    if(index===1)return cabinetScene.circles(camera);
    return [film.isLit()?project(camera,disk,.094*2.72):project(camera,take,.346)];
  }
  function overlay(){
    const amount=index===0?smooth(.22,1,approach):approach;
    if(amount>0 && index<3)transition(index,amount,match(),copy);
    else transition.release();
    fade(opacity,shade);
  }
  function update(dt,env) {
    if(!env.active) return;
    const auto=story.tour||story.seeking;
    if(press?.coin && age-press.stamp>.29)pickUp();
    age+=dt;
    if(index===0)pageStep(dt);
    else if(!press?.coin&&!keyInspect)t+=dt;
    if(index===3 && !side && t>=6.4) press=null;
    if(exitAt===null && index<3 && auto && t>length[index]-matchTime[index]) exitAt=age;
    if(index===3 && t>=length[3]) ended=true;
    approach=exitAt===null?0:Math.min(1,(age-exitAt)/matchTime[index]);
    if(index<3 && approach>=1-1e-6) {
      if(index===0) {
        source.study.hide();
        source.finished=true;
        renderer.shadowMap.enabled=false;
      }
      index++;
      place=names[index];
      if(index===1){fetchCabinet();ui.peek();}
      if(index===2){cabinetScene.release();fetchFilm();}
      if(index===3)fetchCoins();
      age=t=0;
      approach=0;exitAt=null;press=null;
      label();
    }
    ready=exitAt===null && t>=[3.14,2.18,1.61,startTurn][index] && (index!==0||!dragging&&!drawBack);
    opacity=index===3?smooth(length[3]-.7,length[3],t):0;
    shade=0x150f22;
    lighting(index);
    sight.lerp(mouse,1-Math.exp(-dt*3.9));
    if(index===0) {
      if(auto){
        reading=t>=3.95&&t<7.61;
        if(reading)story.visited.add('note');
      }
      const movement=(reading?1:-1)*dt*(reading?.957:1.47);
      unfold=T.MathUtils.clamp(unfold+movement,0,1);
      if(unfold>.36) story.visited.add('opened');
      book.update(t,age,approach,env.draw,tension,corner,pageTouch,smooth(0,1,unfold),story.visited.has('opened'));
      if(env.draw)seal=book.seal();
      token=book.project(-.53,.01);
      token[2]=book.project(-.2,.01)[0];
    } else if(index===1){
      cabinetScene.update(Math.min(t,4.56),camera,age,ctx.motion,!auto&&exitAt===null);
    } else if(index===2) {
      if(auto) {
        if(story.note && t>=4.16 && !story.visited.has('letter')) post(story.note==='sg'?'sg':'beta');
        if(t>=2.18 && !film.count()) film.key(6);
        if(t>=2.77 && film.count()===1) film.key(15);
      }
      if(film.count())story.visited.add('key');
      film.update(t,camera,age,ctx.motion,dt,env.draw);
    } else {
      const bearing=source.stroke.bearings();
      if(look){
        if(age>revolveAfter)aim-=charStep*3.9*dt*smooth(revolveAfter,revolveAfter+.51,age);
        rotation=T.MathUtils.damp(rotation,aim,23,dt);
      }
      inspect=T.MathUtils.damp(inspect,look?1:0,look?6.2:9.79,dt);
      if(canHold()&&!look&&!press?.coin&&auto&&story.pick&&t>=4.21) {
        const spin=spinAt(t);
        if(story.pick==='world'?Math.cos(spin)>.92:story.pick==='self'&&Math.cos(spin)<-.92) object.land(t,spin);
      }
      side=object.update(t,bearing,inspect,rotation,anchor);
      story.side=side;
      coinView(camera,t,bearing,dt,age);
      canvas.dataset.fate=side<0?'world':side>0?'self':'edge';
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    canvas.dataset.world=story.world;
    if(env.draw) {
      ui.show(place,ready,token,seal,unfold,reading);
      const caption=auto||!ready?'':place==='coin'&&!side&&t<5.91&&!look?'按住 · 轻转':place==='film'&&age>6&&film.count()===0?'':'';
      if(notice!==caption || !caption){
        notice=caption;prompt.hidden=!caption;prompt.textContent=caption;
      }
    }
    if(ended) {
      prompt.hidden=true;ui.dispose();queue.close();
    }
  }
  return {
    resume:queue.start,acceptPage:pageDown,
    release:()=>ended,
    dispose(){transition.dispose();fade.dispose();dismantle(ctx,scene);},
    pause(){if(press?.page)releasePage(true);putDown();mouse.set(0,0);},
    enter,update,pointer,key,exit,view:()=>index===0?ctx.scene:scene,
    overlay,
    get done(){return ended;},
    sound:()=>({place,progress:t,auto:story.tour,side,landed:object?.landed()??Infinity,...(index===3?{impacts,ticks}:{}),strikes:film?.count()??0,pitch:film?.pitch()??0}),
    debug:()=>({
      place,t,age,ready,dissolve:transition.active(),reading,unfold,seal,dragging,tension,turn:book.turned,approach,opacity,inspect,rotation,side,landed:object?.landed()??Infinity,
      stroke:source.stroke.count(),world:story.world,seen:[...story.visited],strikes:film?.count()??0,
      ...(index===1?{dials:cabinetScene.state()}:{}),
      ...(index===2?film.debug(camera):{}),
      ...(index===3?{coin:projected.copy(object.center).project(camera).toArray(),poses:object.debug(),...beyond.state()}:{}),token,
      base:source.study.rest.toArray()
    }),
  };
}
