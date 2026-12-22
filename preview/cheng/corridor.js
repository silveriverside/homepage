import * as T from 'three';
import { smooth } from './geometry.js';
import { chapel } from './chapel.js';
import { hillside } from './hillside.js';

export function lastAct(camera,renderer,home,flower,echo,lite) {
  const hallScene=new T.Scene(),hillScene=new T.Scene();
  hallScene.background=new T.Color(0x090817);
  const hall=chapel(hallScene,camera,renderer,echo);
  const hill=hillside(hillScene,camera,home,flower,lite,renderer);
  const flash=document.querySelector('#flash'),veil=document.querySelector('#veil');
  return (t,world,side,torch)=>{
    const sg=world==='sg';
    // 暗线被爪痕吞没后只改光色，不再退回狼眼。明线直接过曝。
    const flood=sg ? smooth(7.54,9.13,t) : smooth(8.23,8.59,t);
    const red=sg ? 0 : 1-smooth(8.55,9.25,t);
    flash.style.background='rgb(255,'+Math.round(255-242*red)+','+Math.round(251-236*red)+')';
    flash.style.opacity=t<9.32 ? flood : 0;
    veil.style.opacity=t<9.32 ? 1 : smooth(11.83,14.22,t);
    const data=renderer.domElement.dataset;
    data.torch=torch && !sg && t>=3.12 && t<7.1;
    data.world=world;
    if(t<9.32) {
      data.echo=hall(t,sg,side,torch);
      data.view=t<6.56 ? 'corridor' : sg ? 'light' : 'wolf';
      return hallScene;
    }
    data.echo=0;
    data.view=t<15.1 ? 'sun' : t<19.88 ? 'hill' : 'sprout';
    hill(t);
    return hillScene;
  };
}
