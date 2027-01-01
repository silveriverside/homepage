// 檐上有一小块可以贴近看的釉。瓦、鲦鱼和蝶的两层鳞共用 01 号素材的微结构。
// 对照镜头 t、焦距、偏航、俯仰和指尖位置可直接与原件对齐。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { rehearse } from '../../shell/backstage.js';
import { optics, warmLayers } from './scale-optics.js';
import { pigment } from './pigment.js';
import { layers, assembly } from './lamella.js';
import { vertexShader, fragmentShader } from './structural.js';

function surfZ(x, y, t){
  return 0.70*Math.sin(0.52*x + 0.33*y + 0.6 + 0.35*t)
       + 0.40*Math.sin(0.28*x - 0.71*y + 1.9 - 0.28*t)
       + 0.18*Math.sin(1.05*x + 0.86*y + 0.3 + 0.50*t)
       + 0.07*Math.sin(1.83*x - 1.52*y + 2.4 - 0.60*t);
}

export function* enamel(ctx) {
  const layer=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,80);
  camera.up.set(0,0,1);
  const zero={value:0};
  const u={...pigment(),wing:zero,faceSide:zero,lift:zero,slow:zero,phase:zero,side:zero,bend:zero,shimmer:zero,u_album:{value:null},u_size:{value:new T.Vector2()},u_unfold:{value:new T.Vector2()},
    u_crystal:{value:0},u_flowT:{value:0},tile:{value:0},wrap:{value:0},u_swim:{value:0},u_force:{value:1}};
  const shared={glslVersion:T.GLSL3,uniforms:u,vertexShader,side:T.DoubleSide,blending:T.NoBlending};
  const pass=new T.RawShaderMaterial({...shared,colorWrite:false,
    fragmentShader:'precision highp float;void main(){}'});
  const shell=new T.RawShaderMaterial({...shared,depthWrite:false,depthFunc:T.EqualDepth,fragmentShader});
  const [big,small]=layers();
  const reduced=ctx.quality.detail>0;
  const array=new T.Group(),far=new T.Group();
  layer.add(array,far);
  far.visible=false;
  yield;
  for(const [data,steps] of [[big,reduced?10:14],[small,reduced?5:7]]){
    attach(array,data,steps);
    yield;
  }
  function attach(destination,data,steps){
    const g=assembly(data,steps);
    g.setAttribute('path',new T.InstancedBufferAttribute(new Float32Array(data.length*4),4));
    for(const m of [pass,shell]){
      const mesh=new T.Mesh(g,m);
      mesh.renderOrder=m===pass?-1:0;
      mesh.frustumCulled=false;
      destination.add(mesh);
    }
  }
  const part=({ab})=>ab[0]>-4.4&&ab[0]<5.48&&Math.abs(ab[1])<3.24;
  attach(far,big.filter(part),reduced?5:8);
  if(!reduced)attach(far,small.filter(part),4);
  yield;
  const lens=optics(ctx);
  function dispose(){
    const geometries=new Set([...array.children,...far.children].map(o=>o.geometry));
    for(const g of geometries)g.dispose();
    pass.dispose();shell.dispose();layer.clear();lens.dispose();
  }
  let prepared=false;
  try {
    const ready=rehearse(ctx,layer,layer,{target:lens.scene});
    yield;
    yield* lens.warm();
    while(ctx.warming&&ready&&!ready())yield;
    yield* warmLayers(ctx,array,camera,lens.scene);
    prepared=true;
  } finally {
    // 手指掠过、最后没有停留。后台任务走了一半也要交还显存。
    if(!prepared)dispose();
  }

  const target=V(),pick=V(),ray=new T.Raycaster();
  let clock=0;
  function focus(time,options={}){
    const {x=0,y=0,yaw=0,pitch=.68,dist=6.8,px=0,py=0,ripple=100}=options;
    clock=time;
    u.tile.value=options.tile??0;
    u.u_crystal.value=0;
    u.u_unfold.value.set(0,0);
    ctx.renderer.getDrawingBufferSize(u.u_size.value);
    u.wrap.value=0;array.visible=true;far.visible=false;
    camera.up.set(0,0,1);camera.near=.1;camera.far=80;camera.fov=35;
    u.u_time.value=u.u_flowT.value=time;
    u.u_keyDir.value.set(-.45+.5*px,.30+.4*py,.84).normalize();
    u.u_focus.value.set(dist,4.2);
    u.u_fog.value.set(x,y,5*.72,5);
    u.u_rippleTime.value=ripple;
    target.set(x,y,T.MathUtils.lerp(surfZ(x,y,time),-.086*y+.0415*y*y,u.tile.value));
    const cp=Math.cos(pitch);
    camera.position.set(x+dist*Math.sin(yaw)*cp,y-dist*Math.cos(yaw)*cp,dist*Math.sin(pitch));
    camera.aspect=ctx.camera.aspect;
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    u.u_camPos.value.copy(camera.position);
  }
  // 同 01 号素材。光标处的射线和流面相交，不能用屏幕位置替代。
  function touch(nx,ny){
    ray.setFromCamera({x:nx,y:ny},camera);
    const under=d=>{
      ray.ray.at(d,pick);
      return pick.z<T.MathUtils.lerp(surfZ(pick.x,pick.y,clock),-.086*pick.y+.0415*pick.y*pick.y,u.tile.value);
    };
    let lo=0;
    for(let d=.2;d<40;d+=.04){
      if(under(d)){
        let hi=d;
        for(let i=0;i<12;i++){
          const mid=.5*(lo+hi);
          if(under(mid))hi=mid;else lo=mid;
        }
        ray.ray.at(hi,pick);
        u.u_rippleOrigin.value.set(pick.x,pick.y);
        return true;
      }
      lo=d;
    }
    return false;
  }
  return {focus,touch,layer,camera,u,plane:target,target:lens.scene,
    fold(amount,time,strength,macro){
      u.wrap.value=amount;
      u.u_swim.value=time;
      u.u_force.value=strength;
      array.visible=macro;
      far.visible=!macro;
    },
    clear(){array.visible=false;far.visible=false;},
    render(direct=false,depth=1,light=1){return lens.expose(layer,camera,clock,direct,depth,light);},
    info(){return {hdr:lens.hdr,samples:lens.samples,levels:[big.length,small.length],
      origin:u.u_rippleOrigin.value.toArray(),dist:u.u_focus.value.x};},
    dispose
  };
}
