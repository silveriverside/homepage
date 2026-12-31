// B1 的路程只在按住时增加。门槛之后的一击与阳光是同一段不可逆的时间。
// 审片和正常行走都把视线、投币方向和水面原笔画交给同一个镜头。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { iris } from '../../shell/iris.js';
import { chapel } from './chapel.js';
import { hillside } from './hillside.js';

export const meta={id:'b1-passage',title:'门的另一面'};
const HILL=9.32;
const GATE=6.94;

export function create(ctx) {
  const {camera,renderer,story,canvas}=ctx;
  const hallScene=new T.Scene(),hillScene=new T.Scene();
  hallScene.background=new T.Color(0x090817);
  const fade=iris(renderer,camera);
  const touch=V(),look=V();
  const prompt=document.querySelector('#prompt');
  let hall,hill,previous;
  let age=0,t=0,holding=false,keyboard=false,taking=false,walked=false;
  let glow=0,red=0,shade=1,state={},place='',still=0,early=false;
  const auto=()=>story.seeking||story.tour;
  const sg=()=>story.world==='sg';
  function enter(source){
    previous=source;
    hall=chapel(hallScene,camera,renderer,source.stroke,story);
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
      holding=true;
    }
    if(holding||type==='move'&&info.pointerType==='mouse') {
      touch.set(info.nx,info.ny,1);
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
    glow=luminous?smooth(7.54,9.13,t):smooth(8.21,8.65,t);
    red=luminous?0:1-smooth(8.57,9.25,t);
    shade=1-smooth(0,.83,age);
    if(t<HILL){
      place=t<6.55?'corridor':luminous?'light':t>8.16?'claw':'wolf';
      state=hall(t,dt,env.draw,luminous,story.side,taking,age,look,ctx.motion);
      canvas.dataset.echo=state.echo;
    } else {
      hill??=hillside(hillScene,ctx,previous.lake);
      place=t<15.1?'sun':t<19.87?'hill':t<23.56?'sprout':'return';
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
    enter,update,pointer,key,view:()=>t<HILL?hallScene:hillScene,
    pause(){holding=keyboard=false;touch.set(0,0,0);},
    overlay(){
      if(shade>0) fade(shade,0x150f22);
      if(glow>0) fade(glow,0xfffdf7,red);
    },
    sound:()=>({place:'passage',progress:t,world:story.world,pace:state.steps||0}),
    debug:()=>({place,t,age,holding,keyboard,side:story.side,world:story.world,
      trace:previous.stroke.count(),glow,red,shade,walking:t>=GATE||holding||keyboard||auto(),...state}),
    get done(){return t>=24.3;}
  };
}
