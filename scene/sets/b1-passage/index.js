// B1 的路程只在按住时增加。门槛之后的一击与阳光是同一段不可逆的时间。
// 审片和正常行走都把视线、投币方向和水面原笔画交给同一个镜头。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { returnLight } from './return.js';
import { iris } from '../../shell/iris.js';
import { backstage, dismantle } from '../../shell/backstage.js';
import { words } from './carried.js';
import { chapel } from './chapel.js';
import { hillside } from './hillside.js';

export const meta={id:'b1-passage',title:'门的另一面'};
const HILL=9.32;
const GATE=6.94;
const RETURN=28.52,END=30.77;

export function create(ctx,ready){return ready??prepare(ctx);}
export function prepare(ctx,source) {
  const {camera,renderer,story,canvas}=ctx;
  const hallScene=new T.Scene(),hillScene=new T.Scene();
  hallScene.background=new T.Color(0x090817);
  const fade=iris(renderer,camera);
  const touch=V(),look=V(),dip=V();
  const prompt=document.querySelector('#prompt');
  let hall,hill,previous,plate,lastFrame,released=false;
  let age=0,t=0,holding=false,keyboard=false,taking=false,walked=false;
  let glow=0,red=0,shade=1,state={},place='',still=0,early=false;
  const auto=()=>story.seeking||story.tour;
  const sg=()=>story.world==='sg';
  const queue=backstage(ctx);
  const getHall=queue.add(function*(){
    const floor=yield* chapel(hallScene,ctx,source.stroke);
    return floor;
  });
  const getHill=queue.add(function*(){
    return yield* hillside(hillScene,ctx,source.lake);
  });
  const guide='按住或按空格往前，松手停下。横划或按住左右键看走过的窗。暗处轻点提灯或按 L，长按可细看。';
  function enter(from){
    previous=source=from;
    hall=getHall();
    queue.start();
    canvas.setAttribute('aria-label',guide);
    canvas.dataset.world=story.world;
    renderer.shadowMap.enabled=false;
  }
  function canLight(){
    return t>3.06&&t<6.76&&!sg()&&!!state.lamp;
  }
  let raising=null,examine=0;
  function onLamp(info){
    if(!canLight())return false;
    const [x,y,w,h]=state.lamp;
    return ((info.nx-x)/Math.max(48/info.w,w))**2+((info.ny-y)/Math.max(48/info.h,h))**2<1.04;
  }
  function ignite(on){
    if(taking===on)return;
    taking=on;ctx.audio?.action('lamp');
  }
  function lift(from){
    if(raising)return;
    raising={from,stamp:age,reading:false,wasLit:taking};
  }
  function lower(cancel=false){
    if(!raising)return;
    if(!cancel&&!raising.reading&&t<GATE)ignite(!raising.wasLit);
    if(raising.reading)canvas.setAttribute('aria-label',guide);
    touch.set(glance,0,0);
    raising=null;
  }
  function hand(dt){
    if(t>=6.76)lower(true);
    if(raising&&age-raising.stamp>.32&&!raising.reading){
      raising.reading=true;
      canvas.setAttribute('aria-label',words+'。松开把灯放回身侧。');
      ignite(true);
    }
    examine=T.MathUtils.damp(examine,raising?.reading?1:0,7.61,dt);
  }
  function key(e){
    if(['ArrowLeft','ArrowRight'].includes(e.code)&&t<GATE){
      sideKey=e.type==='keydown'?(e.code==='ArrowLeft'?-1:1):0;
      touch.set(sideKey*.694,0,0);return true;
    }
    if(e.code==='Escape'&&t<GATE){
      glance=sideKey=0;touch.set(0,0,0);return true;
    }
    if(e.code==='KeyL'&&(canLight()||raising?.from==='key')){
      if(e.type==='keydown'&&!e.repeat)lift('key');
      if(e.type==='keyup'&&raising?.from==='key')lower();
      return true;
    }
    if(!['Space','Enter','ArrowUp'].includes(e.code)) return;
    keyboard=e.type==='keydown';
    if(keyboard&&!sideKey){glance=0;touch.set(0,0,0);}
    return true;
  }
  // 横划可把视线留在一扇窗上，抬手不会立刻弹回。再按一次往前走。
  let press=null,glance=0,sideKey=0,steering=0;
  function pointer(type,info){
    // 触屏抬手也会发 pointerleave。手指刚离开屏幕，眼睛还应该停在那扇窗。
    if(type==='leave'&&info.pointerType==='touch'&&!press)return;
    if(type==='cancel'||type==='leave'||type==='up') {
      if(raising?.from==='touch'){lower(type!=='up');return;}
      if(type==='up'&&press?.glancing&&info.pointerType!=='mouse')glance=touch.x;
      else if(type!=='up')glance=0;
      holding=false;press=null;touch.set(glance,0,0);return;
    }
    if(type==='down') {
      if(onLamp(info)){lift('touch');return;}
      glance=0;
      if(t>=END)dip.set(info.nx,info.ny,1);
      holding=true;
      if(t<GATE)press={x:info.x,y:info.y,glancing:false};
    }
    if(raising)return;
    if(type==='move'&&press&&t<GATE){
      const dx=(info.x-press.x)/info.w,dy=(info.y-press.y)/info.h;
      if(Math.abs(dx)>.082&&Math.abs(dx)>Math.abs(dy)*1.37)press.glancing=true;
      if(press.glancing){
        holding=false;
        touch.set(T.MathUtils.clamp(dx*2.18,-1,1),info.ny,1);
        return;
      }
    }
    if(holding||type==='move'&&info.pointerType==='mouse') {
      touch.set(t<GATE&&holding ? .35*info.nx:info.nx,info.ny,holding?2:1);
    }
  }
  function update(dt,env){
    if(!env.active) return;
    age+=dt;
    hand(dt);
    const autoWalk=auto()||t>=GATE;
    const walking=(holding||keyboard||autoWalk)&&!raising;
    if(walking) {
      const pace=autoWalk||keyboard?1:.65+.57*smooth(-.81,.91,touch.y);
      t+=dt*pace;
      still=0;
      walked=true;
    } else still+=dt;
    if(sideKey&&t<GATE)touch.set(sideKey*.694,0,0);
    if(raising)touch.copy(look);
    const manual=!!(press?.glancing||glance||sideKey);
    steering=T.MathUtils.damp(steering,manual?1:0,manual?9.1:4.2,dt);
    look.lerp(touch,1-Math.exp(-dt*(press?.glancing?9.1:4.2)));
    const luminous=sg();
    if(t>=GATE){press=null;sideKey=glance=0;}
    if(t>=HILL&&hall) {
      hall.dispose();hall=null;
      dismantle(ctx,hallScene);
      fade.dispose();
    }
    glow=luminous?smooth(7.54,9.13,t):smooth(8.139,8.53,t);
    red=luminous?0:1-smooth(8.57,9.25,t);
    shade=1-smooth(0,.83,age);
    if(t<HILL){
      place=t<6.55?'corridor':luminous?'light':t>8.16?'claw':'wolf';
      state=hall(t,dt,env.draw,luminous,story.side,taking,age,look,ctx.motion,examine,steering);
      canvas.dataset.echo=state.echo;
    } else if(t>=RETURN){
      place='garden';
      if(!hill&&!released){hill=getHill();queue.close();}
      const elapsed=t-RETURN;
      if(!lastFrame)canvas.setAttribute('aria-label','湖边的蒲公英还在，碰一下花或湖面');
      // 两侧的风、水和草都在走。交界处重新取景，应对转屏，也允许审片跨过微距。
      if(!released){
        if(t<END && env.draw) {
          plate??=returnLight(renderer,camera);
          lastFrame=hill(t,dt,true,look,age);
          plate.take(hillScene);
        } else if(!lastFrame) lastFrame=hill(RETURN,0,false,look,age);
        if(t>=END){
          plate?.dispose();plate=null;
          hill.cleanup();hill=null;
          released=true;
        }
      }
      const back=previous.lake.garden(elapsed,dt,look,env.draw,dip.z?dip:null);
      if(released&&hillScene.children.length)dismantle(ctx,hillScene,ctx.scene);
      dip.z=0;
      state={...lastFrame,...back,priorHead:lastFrame.head,elapsed};
      glow=0;
    } else {
      if(!hill){hill=getHill();queue.close();}
      place=t<15.1?'sun':t<19.87?'hill':t<25.78?'sprout':'return';
      state=hill(t,dt,env.draw,look,age);
      canvas.dataset.echo=0;
      glow=0;
      if(!early){
        early=true;
        canvas.setAttribute('aria-label','同一粒蒲公英飘过太阳，落在后山');
      }
    }
    canvas.dataset.torch=taking&&canLight()?'1':'0';
    canvas.dataset.view=place;
    if(env.draw) {
      const caption=auto()||examine>.01||t>=GATE||still<1.15?'':canLight()&&!taking?'提灯':!walked||still>4?'按住，往前':'';
      if(prompt.textContent!==caption) prompt.textContent=caption;
      prompt.hidden=!caption;
    }
  }
  return {
    resume:queue.start,enter,update,pointer,key,
    render(){
      if(t<HILL) renderer.render(hallScene,camera);
      else if(t<RETURN) hill.draw();
      else renderer.render(ctx.scene,camera);
    },
    pause(){lower(true);dip.z=glance=sideKey=0;press=null;holding=keyboard=false;touch.set(0,0,0);},
    overlay(){
      if(plate)plate.mix(1-smooth(RETURN,END,t));
      if(shade>0) fade(shade,0x150f22);
      if(glow>0) fade(glow,0xfffdf7,red,sg()?null:state.cuts);
    },
    sound:()=>({place:'passage',progress:t,world:story.world,pace:state.steps||0}),
    debug:()=>({place,t,age,holding,keyboard,side:story.side,world:story.world,
      trace:previous.stroke.count(),glow,red,shade,walking:!raising&&(t>=GATE||holding||keyboard||auto()),...state}),
    get done(){return t>=END;}
  };
}
