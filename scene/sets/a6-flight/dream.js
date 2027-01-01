// A6 的岔路。离开和回来共用同一台摄影机、同一片瓦、同一粒种子。
// 玻璃窗、星图的笔迹、访客选择都沿用来时那一份。
import * as T from 'three';
import { smooth, V } from '../../lib/geometry.js';
import { haoliang, listen, release } from './haoliang.js';
import { backstage, rehearse, dismantle } from '../../shell/backstage.js';
import { pavilion, sleep, alight, fly, inside } from './pavilion.js';
import { album, aperture, inspect, lens, releaseEye, wakeAt } from './compound.js';
import { profile } from './scale-optics.js';
import { enamel } from './plume.js';
import { finial } from './finial.js';
import { shimmer } from './shimmer.js';

const threshold=8.98, flightLabel='随风绕行。轻移指尖改变种子的方向。';
const readLabel='瓦上的光。轻点、拖动或滚轮靠近。按空格停看，按 Esc 回到风里。';
const ease=T.MathUtils.lerp;
const clamp=T.MathUtils.clamp;
const ZOOM=2.47;
export function dream(ctx){
  const {camera,story,canvas,renderer}=ctx;
  profile(ctx);
  const queue=backstage(ctx),roof=finial(ctx);
  const pointer=V(),motion=V(),offset=V(),look=V(),at=V();
  const melt=shimmer(ctx);
  const back=document.querySelector('#wake');
  let playing=false,done=false,queued=false,waiting=null,drag=null,paused=false;
  let t=0,clock=0,returning=null,close=0,exposure=0,scale=1,ripple=-100;
  let pearl,discarded=false,focus=false;
  let shoal,river,built=null,choice=null,splash=-100,heat=0;
  const selected=V(),aligned=V();
  function hold(hand){
    if(examining||!pearl||t<lens||t>=releaseEye||returning!==null)return;
    inspect(pearl,hand,selected);
    examining=true;
  }
  let lake,book,examining=false,magnify=0;
  let open,garden,shade,studio,light=1,depth=1;
  queue.add(function*(){
    if(ctx.warming){
      const scratch=new T.WebGLRenderTarget(1,1);
      roof.root.visible=true;
      try{
        rehearse(ctx,roof.root,ctx.scene);
        roof.screen(false);
        rehearse(ctx,roof.root,ctx.scene,{target:scratch});
      }finally{roof.root.visible=false;roof.screen();scratch.dispose();}
      yield;
    }
  });

  // 普通访问到手指碰到亮处才需要鱼和桥。指定了支线的审片可以利用开演前的时间。
  function ready(){
    if(shoal||discarded)return;
    open=queue.add(function*(){
      rehearse(ctx,melt.quad);
      pearl=yield* enamel(ctx);
      return pearl;
    });
    shoal=queue.add(function*(){
      river=yield* haoliang(ctx,open(),object=>{built=object;});
      return river;
    });
  }
  function prepareGarden(){
    if(garden||discarded)return;
    garden=queue.add(function*(){
      shade=yield* pavilion(ctx,open(),object=>{studio=object;});
      return shade;
    });
  }
  function preflight(){
    if(!story.dream||story.frozen)return;
    ready();
    prepareGarden();
    return new Promise(resolve=>{queue.add(function*(){resolve();});});
  }

  function setHot(value){
    if(value===focus)return;
    focus=value;
    if(value)ready();
    roof.change(value);
    canvas.classList.toggle('reading',value);
  }
  function enter(){
    if(playing||done||story.seeking)return;
    t=clock=0;
    queued=paused=false;waiting=null;drag=null;returning=null;
    playing=true;
    setHot(false);
    canvas.setAttribute('aria-label',readLabel);
    back.hidden=false;
    story.visited.add('glaze');
    ready();
    prepareGarden();
  }
  const words=['zhuang','hui'].map(name=>document.querySelector('#'+name));
  function closeRail(){for(const b of words)b.hidden=true;}
  function select(bank,autoplay=false){
    if(!playing||returning!==null||choice||t<listen)return;
    choice=bank;paused=false;
    if(!autoplay)t=release;
    story.visited.add('fish');
    closeRail();
    if(!autoplay){
      ctx.audio.action('water');
      canvas.focus({preventScroll:true});
    }
    canvas.setAttribute('aria-label','鱼眼里有座桥。按空格停看，按 Esc 回到风里。');
  }
  const pick=e=>select(e.currentTarget.id);
  const backKey=e=>{if(e.code==='Escape'){e.preventDefault();wake();}};
  for(const b of words){
    b.addEventListener('click',pick);b.addEventListener('keydown',backKey);
  }
  back.addEventListener('keydown',backKey);
  function wake(){
    if(!playing||returning!==null)return;
    paused=false;drag=null;examining=false;
    closeRail();
    returning=Math.min(t,ZOOM);
    back.hidden=true;
    canvas.focus({preventScroll:true});
  }
  back.addEventListener('click',wake);

  function key(e,route){
    if(playing&&e.type==='keyup'&&e.code==='KeyE'){
      examining=false;return true;
    }
    if(e.type!=='keydown')return false;
    if(!playing){
      if(discarded)return false;
      if(e.code==='KeyF'&&!e.repeat&&!done&&route<12.3){
        ready();
        if(route<7.36)queued=true;
        else enter();
        return true;
      }
      return false;
    }
    if(e.code==='Escape'){wake();return true;}
    if(e.repeat)return false;
    if(t>=listen&&!choice&&(e.code==='ArrowLeft'||e.code==='ArrowRight')){
      select(e.code==='ArrowLeft'?'zhuang':'hui');return true;
    }
    if(e.code==='KeyE'&&t>=lens&&t<releaseEye){
      hold(motion);return true;
    }
    if(e.code==='Space'||e.code==='KeyP'){paused=!paused;return true;}
    if(e.code==='Enter'){paused=false;return true;}
    return false;
  }
  function move(type,p,route){
    if(playing){
      if(returning!==null)return true;
      pointer.set(p.nx,p.ny,0);
      if(t>=lens){
        if(type==='down')hold(pointer);
        if(type==='up'||type==='cancel'||type==='leave')examining=false;
        if(type==='leave')pointer.set(0,0,0);
        return true;
      }
      if(t>6.22){
        if(type==='down'&&t>=sleep&&shade?.touch(clock,p))ctx.audio.action('wing');
        if(type==='down'&&t<release+2.41){splash=clock;river?.touch(p);ctx.audio.action('water');}
        if(type==='leave')pointer.set(0,0,0);
        return true;
      }
      if(type==='down'&&t>1.77)drag={...p,d:0};
      if(type==='move'&&drag){
        const d=2*Math.tan(Math.PI*35/360)*6.8*scale/p.h;
        offset.x=clamp(offset.x-(p.x-drag.x)*d,-1.54,1.54);
        offset.y=clamp(offset.y+(p.y-drag.y)*d,-1.12,1.12);
        drag.d+=Math.hypot(p.x-drag.x,p.y-drag.y);
        drag.x=p.x;drag.y=p.y;
      }
      if(type==='up'||type==='cancel'||type==='leave'){
        if(type==='up'&&drag&&drag.d<6&&pearl?.touch(p.nx,p.ny)){
          ripple=clock;ctx.audio.action('water');
        }
        if(type==='leave')pointer.set(0,0,0);
        drag=null;
      }
      return true;
    }
    if(done||discarded||route<5.88||route>12.39){waiting=null;return false;}
    if(type==='move'){
      const hot=roof.hit(p);
      setHot(hot);
      if(waiting&&Math.hypot(p.x-waiting.x,p.y-waiting.y)>11)waiting=null;
    }
    if(type==='leave'||type==='cancel'){waiting=null;setHot(false);}
    if(type==='down'){waiting=roof.hit(p)?p:null;if(waiting)ready();}
    if(type==='up'&&waiting){
      const old=waiting;waiting=null;
      if(Math.hypot(p.x-old.x,p.y-old.y)<11)enter();
      return true;
    }
    return false;
  }

  function wheel(y){
    if(!playing||t<1.96||t>5.68||returning!==null||story.embed)return false;
    scale=clamp(scale*Math.exp(.0011*y),.58,1.52);return true;
  }
  function advance(dt,route){
    if(!playing)return;
    if(!paused)clock+=dt;
    if(returning===null){
      const old=t;
      if(!paused&&!drag&&!examining)t+=dt;
      if(old<listen&&t>=listen)canvas.setAttribute('aria-label','濠梁上。左边是庄子，右边是惠子。触碰一处字迹，也可以用左右方向键。');
      if(!choice&&t>=listen){
        if(!story.tour&&!['hui','zhuang'].includes(story.dream))t=listen;
        else if(t>=release)select(story.dream==='hui'?'hui':'zhuang',true);
      }
      if(old<sleep&&t>=sleep){
        canvas.setAttribute('aria-label','竹帘后有人枕着衣袖。轻轻移动视线，按空格停看，按 Esc 回到风里。');
      }
      if(old<alight&&t>=alight){
        story.visited.add('butterfly');
        canvas.setAttribute('aria-label','蝶落在笔尖上。轻点翅膀，按空格停看，按 Esc 回到风里。');
      }
      if(old<lens&&t>=lens){
        canvas.setAttribute('aria-label','每一格里都有一座屋子。按住或按 E 近看，松开继续。');
      }
      if(t>wakeAt)wake();
    }else{
      returning=Math.max(0,returning-dt*1.36);
      if(returning===0){
        playing=false;done=true;
        canvas.setAttribute('aria-label',flightLabel);
        pointer.set(0,0,0);
      }
    }
    magnify=ease(magnify,Number(examining),1-Math.exp(-dt*6.1));
    motion.lerp(pointer,1-Math.exp(-dt*(t>=lens?6.:3.)));
  }

  function compose(route,dt,draw){
    if(discarded)return draw;
    if(!playing&&!done&&!story.seeking&&(story.dream||queued)&&route>=threshold&&route<12.3)enter();
    if(!playing){
      if(route>12.25||route<6.05||!roof.target()){setHot(false);if(route>12.25)waiting=null;}
      const can=route>=6.3&&route<=12.15&&!done;
      if(can&&canvas.dataset.view!=='tile'){
        canvas.dataset.view='tile';canvas.setAttribute('aria-label','瓦面有一小片光。碰它或按 F 靠近。');
      }
      if(!can&&canvas.dataset.view==='tile'){
        canvas.setAttribute('aria-label',flightLabel);delete canvas.dataset.view;
      }
      if(route>=13.44){dispose();return draw;}
      roof.update(route,dt,0,done);
      return draw;
    }
    const local=returning??t;
    // 退出保留正在看的那幅画。水面还在流，瓦从画框外沿重新显出来。
    const glide=returning===null||t>=ZOOM?1:smooth(1.84,ZOOM,local);
    const swim=t;
    const freedom=1.-smooth(5.,7.22,swim);
    heat=smooth(5.08,7.46,swim);
    close=smooth(0,2.45,local);
    exposure=smooth(1.82,ZOOM,local);
    if(local<ZOOM){
      // 收束视线而后靠近，横跨屋脊时略抬高，避开檐角和左楼的树梢。
      const gaze=smooth(0,1.04,local),come=1-Math.pow(1.-smooth(.21,2.53,local),1.89);
      at.copy(roof.aim).add(V(.11,.44,.48));
      camera.position.lerp(at,come);
      camera.position.y+=Math.sin(come*Math.PI)*1.46;
      camera.getWorldDirection(look);
      camera.lookAt(look.lerp(at.copy(roof.aim).sub(camera.position).normalize(),gaze).normalize().add(camera.position));
      camera.fov=ease(camera.fov,33.8,close);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld(true);
    }
    roof.update(route,dt,close,false);
    if(draw&&exposure>0){
      const slide=smooth(2.25,5.69,t)*glide,x=(offset.x*glide+.25*slide)*freedom,y=(offset.y*glide-.35*slide)*freedom;
      const dist=ease(4.59,5.56,slide)*ease(1,scale,glide*freedom);
      open().focus(1.81+.72*clock,{
        x,y,dist,tile:1.-smooth(2.06,4.17,t)*glide,yaw:.13*motion.x+.14*(1-slide),pitch:1.32-.53*slide+.074*motion.y,
        px:motion.x,py:motion.y,ripple:clock-ripple
      });
      depth=1;
      if(swim>sleep-1.39){
        if(!book)book=album(ctx,pearl,lake);
        // 零散取景，避免在进梦后的头十二帧连续画十二次湖面与水下倒影。
        if(swim>inside-.992||swim>sleep-1.39+.841*book.count)book.expose(swim>inside-.992);
      }
      if(swim>=lens){
        shade?.hide();river?.hide();
        aperture(pearl,swim,clock,camera.aspect,motion,magnify,selected);
        aligned.copy(selected).project(pearl.camera);
        depth=smooth(releaseEye-.394,wakeAt,swim);
        light=1;
      }else if(swim>=sleep){
        river?.hide();
        garden().frame(swim,clock,motion,choice);
        depth=shade.depth;
        light=smooth(sleep,sleep+.73,swim);
      }else{
        shade?.hide();
        if(swim>5.08){
          shoal().frame(swim,clock,1,motion,choice,clock-splash,returning===null);
          depth=river.depth;
        }else river?.hide();
        light=1.-smooth(sleep-.23,sleep,swim);
      }
    }
    return draw&&exposure<1;
  }
  function render(){
    if(!playing||exposure===0){
      if(!discarded)roof.screen();
      renderer.render(ctx.scene,camera);
    }else if(exposure<1){
      const glass=melt.store();
      const pigment=pearl.render(false,depth,light);
      melt.blend(glass,pigment,exposure);
    }else pearl.render(true,depth,light);
  }
  function dispose(){
    if(discarded)return;
    discarded=true;
    back.removeEventListener('click',wake);
    back.removeEventListener('keydown',backKey);
    for(const b of words){
      b.removeEventListener('click',pick);b.removeEventListener('keydown',backKey);
    }
    closeRail();
    queue.close();roof.dispose();
    if(built)dismantle(ctx,built);
    if(studio)dismantle(ctx,studio);
    book?.dispose();
    pearl?.dispose();melt.dispose();
  }
  return {key,move,wheel,advance,compose,render,dispose,preflight,resume:queue.start,
    bind(source){lake=source;},pause(){examining=false;drag=null;},
    get active(){return playing;},
    sound(){return {place:'dream',progress:t,clock,choice,splash,paused,leaving:returning!==null};},
    info(){return {
      place:playing?(returning!==null?'return':t<1.96?'roof':t<7.42?'enamel':t<listen?'fish':t<release?'bridge':t<sleep?'iris':t<alight?'sleep':t<fly?'brush':t<lens?'wing':t<releaseEye?'facets':'tiles'):'flight',dream:t,clock,queued,
      views:book?.count??0,magnify,examining,selected:selected.toArray(),aligned:aligned.toArray(),crystal:pearl?.u.u_crystal.value??0,
      heat,choice,...river?.info(),...shade?.info(),light,close,exposure,paused,holding:!!drag,pan:offset.toArray(),ripple,lensScale:scale,finished:done,
      tile:!discarded?roof.target():null,glass:playing&&pearl?pearl.info():null
    };}
  };
}
