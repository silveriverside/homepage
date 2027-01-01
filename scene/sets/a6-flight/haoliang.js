// 先随鱼在水下，看见桥。然后越过水面，在另一道桥的栏杆边停下。
// 肯定和怀疑都从同一只眼睛进去，不改硬币、门后的明暗或结果。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { rehearse, prepareImages } from '../../shell/backstage.js';
import { balustrade } from './balustrade.js';
import { riverbanks } from './riverbanks.js';
import { warmLayers } from './scale-optics.js';
import { minnow } from './minnow.js';

const mix=T.MathUtils.lerp;
export const listen=13.54;
export const release=16.66;
const end=release+3.78;
const look=V(),cam=V(),up=V(),target=V();

export function* haoliang(ctx,glass,onBuild){
  const {layer,camera,u}=glass;
  const school=new T.Group();
  school.visible=false;
  layer.add(school);
  onBuild(school);
  const fish=yield* minnow(school,u);
  const banks=yield* riverbanks(ctx,school,u);
  const rail=yield* balustrade(ctx,school);
  const impact=new T.Vector2(),hit=V(),flat=new T.Plane(V(0,1,0),-banks.level),ray=new T.Raycaster();
  yield* prepareImages(ctx,school);
  school.visible=true;
  const ready=rehearse(ctx,school,layer,{target:glass.target});
  school.visible=false;
  yield;
  // 低负载时一帧内可能连续收到十多个空闲回调。按次数等会在驱动编译好之前触发同步等候。
  while(ctx.warming&&ready&&!ready())yield;
  yield* warmLayers(ctx,school,camera,glass.target);
  let depth=1,aim=V(),iris=V(),full=0;
  function frame(t,time,force,hand,option,splash,interactive){
    const wrap=smooth(5.08,7.46,t);
    school.visible=t>=7.22;
    const dive=smooth(release,end,t);
    const portrait=smooth(.58,1.63,camera.aspect);
    const growth=smooth(7.57,10.89,t);
    const clear=smooth(10.54,listen,t)*(1-smooth(release,release+1.98,t));
    const side=option==='hui'?1:option==='zhuang'?-1:0;
    // 偏航、俯仰与手上正在看的那一片连起来，随后随着水面转向鱼背。
    const forceTail=force*(.46+.134*growth+.04*clear+.26*Math.exp(-3.6*splash))*ctx.motion;
    aim=fish.look(time,forceTail,hand,smooth(release+2.21,end,t));
    glass.fold(wrap,time,forceTail,t<8.62);
    const aspect=Math.max(.38,camera.aspect);
    const travel=(1.-dive)*growth;
    full=travel;
    const roll=(.051+.029*Math.sin(.84*time))*travel*ctx.motion;
    const range=Math.max(26.1,33.87/aspect);
    const slide=mix(3.59,range,growth);
    const dist=mix(slide,.118,dive*dive*(1.91-.91*dive));
    const linger=1.-smooth(release+.05,release+2.61,t);
    const guide=travel*(1.-clear*.15);
    const retreat=mix(0.,-.214,clear);
    const angle=(-.09+.074*Math.sin(time*.55)+hand.x*.069)*guide;
    const theta=.05*wrap-.194*growth+.047*hand.y*guide+(.563+.137*(1-portrait))*clear;
    const rise=(.67+Math.sin(time*.89)*.318)*growth*ctx.motion;
    const left=1.03*hand.x+.371*Math.sin(time*.976);
    look.set(-.099+retreat+left*travel, .17+rise+(.5+.21*(1.-portrait))*growth+.46*hand.y*travel-.94*clear, .96-.91*growth);
    look.x+=side*clear*.89*smooth(release,release+.53,t);
    look.y-=.49*clear;
    look.lerp(aim,1.-linger);
    cam.set(Math.sin(angle)*Math.cos(theta),Math.sin(theta),Math.cos(angle)*Math.cos(theta));
    cam.x+=.18*dive;
    cam.y-=.12*dive;
    cam.normalize().multiplyScalar(dist).add(look);
    camera.position.lerp(cam,wrap);
    target.copy(glass.plane).lerp(look,wrap);
    up.set(roll,1.,0.);
    camera.up.lerp(up,wrap).normalize();
    camera.near=.018;camera.far=258;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    u.u_camPos.value.copy(camera.position);
    u.u_keyDir.value.lerp(up.set(-.32+.41*hand.x,.71+.12*hand.y,.438).normalize(),wrap).normalize();
    u.u_focus.value.x=mix(u.u_focus.value.x,dist,wrap);
    u.u_focus.value.y=mix(4.2,4.64+10.52*growth,wrap);
    iris.copy(aim).project(camera);
    banks.draw(time,smooth(7.86,15.2,t),splash,impact);
    depth=(1.-.783*growth)*(1.-.72*smooth(release+2.3,release+3.37,t));
    rail.show(camera,smooth(12.46,listen,t)*(1.-smooth(release+.24,release+1.11,t)),interactive&&t>=listen,hand,time,option);
  }
  function touch(p){
    ray.setFromCamera({x:p.nx,y:p.ny},camera);
    const water=ray.ray.intersectPlane(flat,hit);
    if(water){impact.set(water.x,water.z);return true;}
    return false;
  }
  function hide(){school.visible=false;rail.hide();}
  function info(){return {fishEye:iris.toArray(),depth,full,...rail.info(),impact:impact.toArray()};}
  return {frame,info,touch,hide,get depth(){return depth;}};
}
