// B1 的路程只在按住时增加。门槛之后的一击与阳光是同一段不可逆的时间。
// 审片和正常行走都把视线、投币方向和水面原笔画交给同一个镜头。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { returnLight } from './return.js';
import { iris } from '../../shell/iris.js';
import { backstage, dismantle } from '../../shell/backstage.js';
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
  function enter(from){
    previous=source=from;
    hall=getHall();
    queue.start();
    canvas.setAttribute('aria-label','按住或按空格往前，松手停下。向两侧看。到暗处点提灯或按 L');
    canvas.dataset.world=story.world;
    renderer.shadowMap.enabled=false;
  }
  function canLight(){
    return t>2.82&&t<6.87&&!sg();
  }
  function ignite(){
    taking=!taking;ctx.audio?.action('lamp');
  }
  function key(e){
    if(e.code==='KeyL'&&canLight()){
      if(e.type==='keydown'&&!e.repeat) ignite();
      return true;
    }
    if(!['Space','Enter','ArrowUp'].includes(e.code)) return;
    keyboard=e.type==='keydown';
    return true;
  }
  function pointer(type,info){
    if(type==='cancel'||type==='leave'||type==='up') {
      holding=false;touch.set(0,0,0);return;
    }
    if(type==='down') {
      if(canLight()&&info.nx>.29&&info.ny<-.14) {ignite();return;}
      if(t>=END)dip.set(info.nx,info.ny,1);
      holding=true;
    }
    if(holding||type==='move'&&info.pointerType==='mouse') {
      touch.set(info.nx,info.ny,holding?2:1);
    }
  }
  function update(dt,env){
    if(!env.active) return;
    age+=dt;
    const autoWalk=auto()||t>=GATE;
    const walking=holding||keyboard||autoWalk;
    if(walking) {
      const pace=autoWalk?1:.65+.57*smooth(-.81,.91,touch.y);
      t+=dt*pace;
      still=0;
      walked=true;
    } else still+=dt;
    look.lerp(touch,1-Math.exp(-dt*4.2));
    const luminous=sg();
    if(t>=HILL&&hall) {
      hall.dispose();hall=null;
      dismantle(ctx,hallScene);
      fade.dispose();
    }
    glow=luminous?smooth(7.54,9.13,t):smooth(8.21,8.65,t);
    red=luminous?0:1-smooth(8.57,9.25,t);
    shade=1-smooth(0,.83,age);
    if(t<HILL){
      place=t<6.55?'corridor':luminous?'light':t>8.16?'claw':'wolf';
      state=hall(t,dt,env.draw,luminous,story.side,taking,age,look,ctx.motion);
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
      const caption=auto()||t>=GATE||still<1.15?'':canLight()&&!taking?'提灯':!walked||still>4?'按住，往前':'';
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
    pause(){dip.z=0;holding=keyboard=false;touch.set(0,0,0);},
    overlay(){
      if(plate)plate.mix(1-smooth(RETURN,END,t));
      if(shade>0) fade(shade,0x150f22);
      if(glow>0) fade(glow,0xfffdf7,red);
    },
    sound:()=>({place:'passage',progress:t,world:story.world,pace:state.steps||0}),
    debug:()=>({place,t,age,holding,keyboard,side:story.side,world:story.world,
      trace:previous.stroke.count(),glow,red,shade,walking:t>=GATE||holding||keyboard||auto(),...state}),
    get done(){return t>=END;}
  };
}
