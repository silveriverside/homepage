import * as T from 'three';
import { smooth } from './geometry.js';
import { chapel } from './chapel.js';
import { hillside } from './hillside.js';

export function lastAct(camera,renderer,home,flower,echo) {
  const hallScene=new T.Scene(),hillScene=new T.Scene();
  hallScene.background=new T.Color(0x090817);
  const hall=chapel(hallScene,camera,renderer,echo);
  const hill=hillside(hillScene,camera,home,flower);
  const flash=document.querySelector('#flash');
  return (t,world,side)=>{
    const sg=world==='sg';
    const white=smooth(sg ? 7.18 : 8.44,8.97,t)*(1-smooth(9.66,10.84,t));
    const red=sg ? 0 : smooth(8.1,8.61,t)*(1-smooth(8.59,8.97,t));
    flash.style.background=red ? 'rgb(255,'+Math.round(252-236*red)+','+Math.round(238-216*red)+')' : '#fffcee';
    flash.style.opacity=Math.max(white,red);
    const data=renderer.domElement.dataset;
    data.world=world;
    if(t<9.32) {
      data.echo=hall(t,sg,side);
      data.view=t<6.56 ? 'corridor' : sg ? 'light' : 'wolf';
      return hallScene;
    }
    data.echo=0;
    data.view=t<13.8 ? 'sun' : t<18.31 ? 'hill' : 'sprout';
    hill(t);
    return hillScene;
  };
}
