import * as T from 'three';
import { Batch, V, smooth, random, TAU, lamp, haloTexture } from '../../lib/geometry.js';

import { createFlower } from '../a1-flower/flower.js';
import { valley } from './valley.js';
import { lens } from './focus.js';
import { germination, terrain, bed } from './germination.js';
import { nearGrass } from './edge-grass.js';
import { rehearse } from '../../shell/backstage.js';
import { daylight } from './daylight.js';

// 近侧分瓣、露蕊，远侧用成片色带。花茎和草叶复用局部风场，避开落点。
function* wildflowers(bank,petals,surface,lite){
  const rand=random(3002);
  const beds=[
    [0x62457f,0xa780ce,0xe2b8e7],[0xb95480,0xeb8196,0xffd9b9],
    [0xd16c43,0xffbd67,0xffefbd],[0x7674aa,0xffeac3,0xfff9ed]
  ];
  for(let j=0;j<(lite ? 4600 : 7800);j++){
    if(j%673===0)yield;
    const x=(rand()-.5)*15,z=-6.5+rand()*8.1;
    const distance=Math.hypot(x+.06,z*.49);
    if((Math.abs(x)<.32 && z> -3.4) || distance<.64 || (z>0 && Math.abs(x)<.52)) continue;
    const ridge=Math.sin(2*x+.87*z)+.79*Math.cos(2.8*z-x*.65)+.32*Math.cos(x*6.);
    if(Math.abs(x-.37)<.4 && z> -3.8 && z<-.88 && rand()<.84) continue;
    if(ridge<-.86 && rand()<.84) continue;
    const palette=rand()<.08 ? 3 : ridge>.22 ? 0 : Math.sin(1.7*z+x)<.1 ? 1 : 2;
    const v=surface(x,z);
    const h=(.176+.182*rand()+.049*ridge)*(.65+.35*smooth(.54,1.6,distance));
    const tall=palette===0;
    const tip=v.clone().add(V(-h*.24+(rand()-.5)*.14,h+(tall ? .095 : 0),0));
    const size=(.018+rand()*.042)*(z>-.4 ? .72 : 1.);
    const [back,face,lit]=beds[palette];
    if(z< -1.48 || Math.abs(x)>2.12){
      const offset=rand()*TAU;
      const point=(a,r)=>tip.clone().add(V(r*size*Math.cos(a),r*size*Math.sin(a)*(tall ? 1.44 : .81),.008));
      for(let i=0;i<7;i++){
        const a=offset+i*TAU/7;
        petals.face(Math.sin(a)>.51 ? lit : Math.sin(a)<-.55 ? back : face,
          tip,point(a,.77+.28*rand()),point(a+.97,.88+rand()*.25));
      }
      if(!lite) bank.face(0x4f6955,v,tip,tip.clone().add(V(.011,0,0)));
      continue;
    }
    const stem=tip.clone().add(V(.004,0,0));
    bank.face(0x37605e,v,tip,stem,v.clone().add(V(.006,0,0)));
    const offset=rand()*TAU;
    const place=(a,rad,k=0)=>tip.clone().add(V(size*rad*Math.cos(a),
      size*(rad*Math.sin(a)*.82+k),size*(rad*.32-.54*Math.sin(a)*rad)));
    for(let k=0;k<6;k++){
      const a=k*TAU/6+offset;
      const len=.78+rand()*.41;
      const left=place(a-.46,len*.77),right=place(a+.46,len*.77);
      const L=place(a-.29,len,.054),R=place(a+.29,len,.044);
      const base=place(a,.24);
      petals.face(back,tip,left,base,right);
      petals.face(face,base,left,L);
      petals.face(face,base,L,R,right);
      petals.face(lit,L,place(a,len*1.05,.069),R,place(a,len*.84));
      const pollen=tip.clone().add(V(0,.003,.016));
      petals.face(0xffbe48,pollen,pollen.clone().add(V(.011*Math.cos(a),.014*Math.sin(a),.002)),
        pollen.clone().add(V(.011*Math.cos(a+1.05),.014*Math.sin(a+1.05),.002)));
    }
    if(tall){
      for(let i=0;i<5;i++){
        const y=tip.y+i*.012;
        petals.face(i%2===0 ? face : lit,V(tip.x-.015,y,tip.z),V(tip.x+.012,y+.015,tip.z+.006),
          V(tip.x+.012,y+.021,tip.z));
      }
    }
  }
}

function* meadow(scene,lite,land) {
  const rng=random(616),bank=new Batch(),petals=new Batch();
  const y=terrain;
  const surface=(x,z)=>V(x,y(x,z),z);
  for(let j=0;j<60;j++) {
    const z=5-j*.31;
    for(let i=0;i<80;i++){
      const x=(i-40)*.33;
      bank.face(0x385258,surface(x,z),surface(x+.33,z),surface(x+.33,z-.31),surface(x,z-.31));
    }
  }
  yield;
  for(let i=0;i<35100;i++){
    if(i%1320===0)yield;
    const x=(rng()-.5)*22,z=4-rng()*13;
    const v=surface(x,z);
    v.y-=.007;
    const height=.6+.39*Math.sin(x*1.32+.72*z)+.19*Math.cos(z*1.66);
    const near=(1-smooth(.05,.87,Math.abs(x-.11)))*smooth(-1,1.8,z);
    const landing=1-.39*(1-smooth(.09,.37,Math.abs(x-.08)))*smooth(-.35,.1,z);
    const hollow=smooth(.051,.313,Math.hypot((x-bed.x)*1.19,(z-bed.z)*.83));
    const scale=hollow*landing*(.049+rng()**2*.24)*(.68+height*.57)*(.53+.63*smooth(.28,1.27,Math.hypot(x,z)))*
      (1-.47*near*smooth(.03,2.11,z));
    const lean=scale*(-.12+.36*Math.sin(z*3+x*.6)+rng()*.61);
    const tip=v.clone().add(V(lean,scale,0));
    const middle=v.clone().add(V(lean*.26,scale*.6,.016));
    const w=.0018+rng()*.0033;
    const color=new T.Color().setHSL(.21+rng()*.205,.48,.175+rng()*.228);
    const center=Math.hypot(x-bed.x,(z-.36)*1.14);
    if(center<.78)continue;
    if(!lite || i%2===0 || (Math.abs(x)<2.6 && z> -2)) {
      bank.face(color,v.clone().add(V(-w,0,0)),v.clone().add(V(w,0,0)),
        middle.clone().add(V(w*.66,0,0)),middle.clone().add(V(-w*.66,0,0)));
      bank.face(color.clone().multiplyScalar(1.39),middle.clone().add(V(-w*.66,0,0)),middle.clone().add(V(w*.66,0,0)),tip);
    }
    if(i%68===0 && Math.abs(x)>.49 && z<2.41) {
      const c=rng()>.37 ? 0xffdf83 : 0xfffbe8;
      tip.y+=.037;
      for(let k=0;k<6;k++){
        const a=TAU*k/6, b=a+.98, size=.016+rng()*.021;
        petals.face(c,tip,tip.clone().add(V(size*Math.cos(a),size*Math.sin(a),0)),
          tip.clone().add(V(size*Math.cos(b),size*Math.sin(b),.021)));
      }
    }
  }
  yield* wildflowers(bank,petals,surface,lite);
  yield;
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const clock={value:0};
  const blades=nearGrass(scene,clock,lite);
  yield;
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float root=-.008*position.x*position.x+.12*sin(position.x*.53+position.z*.66)+
        .054*cos(position.x*1.14+position.z*.13)+.093*position.z-.038*position.z*position.z;
      float h=max(0.,position.y-root);
      vec2 radial=(position.xz-vec2(-.041,0.))*vec2(1.,.7);
      float radius=length(radial);
      float path=(1.-smoothstep(.045,.33,abs(radial.x)))*step(0.,position.z);
      float press=smoothstep(18.46,19.63,clock)*(1.-smoothstep(21.61,23.48,clock));
      float w=press*max(path,.71*(1.-smoothstep(.13,.42,radius)));
      float stipple=sin(28.*radius-clock*4.)*.06;
      float angle=(.87+stipple)*w;
      float breeze=.17+.073*sin(clock*1.72+position.z*1.13)+.17*sin(position.x*1.12+clock*2.3);
      transformed.x+=h*(breeze*(1.-.81*w)+sign(radial.x)*sin(angle));
      transformed.y-=h*(1.-cos(angle));
      transformed.z+=.11*h*w;
    `);
  };
  const tint='varying vec3 lawn;\n';
  const animate=mat.onBeforeCompile;
  mat.onBeforeCompile=shader=>{
    animate(shader);
    shader.vertexShader=tint+shader.vertexShader.replace('#include <project_vertex>',
      'lawn=position;\n#include <project_vertex>');
    shader.fragmentShader=tint+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=lawn.xz;
      float vein=sin(27.*p.x+4.*sin(p.y*7.))+sin(33.*p.y+3.*sin(p.x*13.));
      float grain=fract(sin(dot(floor(p*935.),vec2(38.12,114.7)))*2613.9);
      diffuseColor.rgb*=.87+.084*vein+.221*grain;
      float light=max(.0,lawn.y+.008*p.x*p.x-.12*sin(p.x*.53+p.y*.66)-
        .054*cos(p.x*1.14+p.y*.13)-.093*p.y+.038*p.y*p.y);
      diffuseColor.rgb*=mix(vec3(.39,.51,.65),vec3(1.19,1.05,.93),smoothstep(.0,.08,light));
      diffuseColor.rgb+=vec3(.084,.056,.013)*smoothstep(.05,.19,light)*smoothstep(.38,.61,grain);
    `);
  };
  bank.mesh(scene,mat,false);
  yield;
  const pigment=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  pigment.onBeforeCompile=animate;
  petals.mesh(scene,pigment,false);
  yield;
  const distant=yield* valley(land,lite);
  return t=>{ clock.value=t;distant(t);blades.visible=t>12.33; };
}

// 以水位翻转相机，裁去湖底，让同一座屋及两岸的倒影随俯仰移动。
function pool(scene,camera,renderer,lite,near){
  const reflected=new T.WebGLRenderTarget(1,1);
  const twin=camera.clone(),size=new T.Vector2(),direction=V();
  const waterline=-3.53;
  const uniforms={clock:{value:0},mirror:{value:reflected.texture},size:{value:size}};
  const lake=new T.Mesh(new T.PlaneGeometry(138,55),new T.ShaderMaterial({
    uniforms,vertexShader:`
      varying vec2 p;
      void main(){
        vec4 v=modelMatrix*vec4(position,1.);
        p=v.xz;
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,fragmentShader:`
      uniform float clock;
      uniform vec2 size;
      uniform sampler2D mirror;
      varying vec2 p;
      float h(vec2 v){vec3 a=fract(v.xyx*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
      float n(vec2 v){
        vec2 i=floor(v),u=fract(v);u=u*u*(3.-2.*u);
        return mix(mix(h(i),h(i+vec2(1,0)),u.x),mix(h(i+vec2(0,1)),h(i+1.),u.x),u.y);
      }
      void main(){
        vec2 q=p*vec2(.73,5.9);
        float a=n(q*.41+clock*.52),b=n(q*1.97+vec2(a,clock*.92));
        float c=n(q*4.53+clock*.37);
        vec2 uv=gl_FragCoord.xy/size;
        vec2 bend=vec2(.009*(b-.5),.039*(a-.5)+.027*(b-.5)+.008*(c-.5));
        vec3 ref=texture2D(mirror,clamp(vec2(uv.x,1.-uv.y)+bend,.001,.999)).rgb;
        vec3 col=mix(vec3(.018,.192,.219),vec3(.052,.57,.59),smoothstep(-27.,-12.,p.y)+.1*a);
        col=mix(col,ref*vec3(.68,.84,.89),.49+.13*b);
        float streak=exp(-abs(p.x-.19*(4.-p.y)+.86*b)*.38);
        col+=vec3(1.,.79,.41)*streak*(.096+.67*smoothstep(.72,.96,b+.23*c));
        col+=vec3(.18,.29,.26)*smoothstep(.81,.96,b+.12*c);
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`
  }));
  lake.rotation.x=-Math.PI/2;
  lake.position.set(0,waterline,-38.4);
  scene.add(lake);
  const clip=new T.Plane(V(0,1,0),-waterline);
  // 水池与镜头隔了一道山坎。镜面只照远山、屋、树和天。
  // 前景的草、泥土与种子不能出现在远湖的倒影，也不重复提交给显卡。
  function reflect(t,preview){
    lake.visible=false;
    if(t<12.6) return;
    uniforms.clock.value=t;
    const eye=preview||camera;
    if(!preview){
      renderer.getDrawingBufferSize(size);
      const scale=lite ? .34 : .55;
      reflected.setSize(Math.ceil(size.x*scale),Math.ceil(size.y*scale));
    }
    twin.copy(eye);
    twin.position.y=2*waterline-eye.position.y;
    eye.getWorldDirection(direction);
    direction.y*=-1;
    twin.lookAt(direction.add(twin.position));
    const present=near.filter(o=>o.parent===scene&&o.visible);
    for(const o of present)o.visible=false;
    const planes=renderer.clippingPlanes;
    const old=renderer.getRenderTarget();
    try {
      renderer.clippingPlanes=[clip];
      renderer.setRenderTarget(reflected);
      renderer.render(scene,twin);
    } finally {
      renderer.setRenderTarget(old);
      renderer.clippingPlanes=planes;
      lake.visible=true;
      for(const o of present)o.visible=true;
    }
  }
  reflect.prepare=function*(ctx){
    if(!ctx.warming)return;
    const ready=rehearse(ctx,scene,scene,{target:reflected,planes:[clip],shadow:false});
    // 只有后台能等。直接跳转、追到当前镜头或显卡仍在忙时，正常绘制接管。
    const start=performance.now();
    while(ctx.warming&&!ready()&&performance.now()-start<3900)yield;
    if(!ctx.warming||!ready())return;
    // 提前实际画一次到 1×1。只编译着色器不会上传远景的顶点。
    const eye=camera.clone(),saved=renderer.shadowMap.enabled;
    eye.position.set(.62,1.59,5.49);
    eye.fov=67;eye.lookAt(.6,1.66,-4);eye.updateProjectionMatrix();
    renderer.shadowMap.enabled=false;
    try {reflect(15,eye);} finally {renderer.shadowMap.enabled=saved;}
  };
  reflect.dispose=()=>reflected.dispose();
  return reflect;
}

export function* hillside(scene,ctx,lake) {
  const {camera,renderer}=ctx;
  const {house,flower}=lake;
  const lite=ctx.quality.detail>0;
  scene.fog=new T.FogExp2(0xffead4,.0109);
  const hemi=new T.HemisphereLight(0xfff5df,0x82a595,1.86);
  const key=new T.DirectionalLight(0xffe1b2,2.44);
  key.position.set(-6,11,4);
  scene.add(hemi,key);
  // 同一座家退到山谷里，保留一扇最早的灯。
  // 远景复用来路的墙、瓦与廊的几何。门扇、滴水及盆景等亚像素细节在远处不再重复画。
  const oldHome=new T.Group();
  oldHome.position.set(-14.4,-3.58,-34);
  oldHome.rotation.y=.24;
  const dry=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,color:0x8ba4c8});
  const blue=new T.MeshBasicMaterial({color:0x334552,side:T.DoubleSide});
  for(const block of house.children) {
    if(!block.isGroup) continue;
    for(const part of block.children){
      if(!part.isMesh || part.isInstancedMesh || part.geometry.attributes.position.count<150) continue;
      const tint=part.material.isMeshBasicMaterial || !part.geometry.hasAttribute('color') ? blue : dry;
      const fragment=new T.Mesh(part.geometry,tint);
      fragment.position.copy(part.position);
      fragment.quaternion.copy(part.quaternion);fragment.scale.copy(part.scale);
      oldHome.add(fragment);
    }
  }
  scene.add(oldHome);
  const map=haloTexture();
  lamp(oldHome,map,V(-2.85,1.51,4.31),6.44,1,0xffaf59);
  const litWindow=new T.Mesh(new T.PlaneGeometry(.96,.89),new T.MeshBasicMaterial({color:0xffed84,fog:false}));
  litWindow.position.set(-2.85,1.51,4.08);
  oldHome.add(litWindow);
  const foreground=new T.Group();
  scene.add(foreground);
  const near=[foreground,flower.group];
  const reflect=pool(scene,camera,renderer,lite,near);
  yield;
  const wind=yield* meadow(foreground,lite,scene);
  const sun=V(.184,.286,-1).normalize();
  const sky=daylight(scene,camera,sun);
  // 无论走到哪条世界线，回到光里的是从窗台出发的原粒，完整保留果实的长度。
  let sunlit;
  yield;
  const newBloom=createFlower({...ctx,scene},V());
  newBloom.onSlope();
  const plant=newBloom.group;
  const fruit=V(),axis=V(),tilt=new T.Quaternion(),angles=new T.Euler(),swirl=V(),origin=V();
  yield;
  near.push(plant);
  const sprout=germination(foreground,lite);
  const glass=lens(renderer,camera,lite);
  for(const o of [flower.group,plant,hemi,key])glass.track(o);
  const bloom=V(),detail=V(),foot=V();
  let depth=0,sharp=1;
  yield;
  rehearse(ctx,scene,scene,{shadow:false});
  yield;
  yield* reflect.prepare(ctx);
  yield;
  glass.prepare(ctx,scene,plant);
  function frame(t,dt,draw,pointer,age){
    // 书桌上、光里和花园中用同一粒。准备后山时绝不能提前把它从书页取走。
    sunlit??=flower.sunlight(scene);
    wind(t);
    const arrival=smooth(9.89,13.35,t);
    const reveal=smooth(11.98,16.14,t),down=smooth(15.71,19.72,t);
    const close=smooth(20.91,24.84,t);
    const kneel=smooth(17.68,19.93,t)*(1-smooth(21.73,23.51,t));
    const portrait=1-smooth(.46,1.27,camera.aspect);
    oldHome.position.x=-14.4+portrait*3.1;
    oldHome.scale.setScalar(.421-.072*portrait);
    camera.fov=3.3+reveal*(47.7+portrait*26)-close*(12-portrait*7);
    camera.updateProjectionMatrix();
    camera.position.set(0,2.6,7.8).lerp(V(.62,1.59,5.49),reveal).lerp(V(.31,1.22,3.67),down);
    camera.position.lerp(V(.21,1.03,3.21),close).lerp(V(.054,.372,.534+portrait*.192),kneel);
    // 保留最后半拍给新绒球，放大到与开篇相近的尺寸和位置。
    const match=smooth(23.14,25.98,t);
    camera.position.lerp(V(.31,1.058,1.98+portrait*.38),match);
    const direction=sun.clone().lerp(V(.001,.112,-1),reveal).lerp(V(-.083,-.212,-1),down).lerp(V(-.084,-.032,-1),close);
    direction.x-=.046*portrait*reveal*(1-.78*down);
    direction.lerp(V(-.084,-.431+.124*portrait,-1),kneel);
    direction.lerp(V(.046-.031*portrait,-.015,-1),match);
    camera.lookAt(camera.position.clone().add(direction));
    camera.updateMatrixWorld();
    if(t>25.42) {
      const aim=V(.45,1.8,0).multiplyScalar(.538);
      aim.applyAxisAngle(V(0,0,1),.019*Math.sin(1.53*t)*ctx.motion).add(bed);
      lake.matchOpening(smooth(25.42,28.52,t),aim,.538);
    }
    if(t>=26.26)glass.restore(scene);
    sky(t,arrival,draw?reflect:()=>{});
    // 种子穿过还看不出边缘的白场。后半段落在草间，果实接地后再停一拍。
    const flight=smooth(10.29,19.74,t);
    const u=Math.min(1,Math.max(0,(t-10.22)/9.55));
    const airborne=u>0 && t<22.04;
    if(!lake.returned)flower.group.visible=airborne;
    const px=-1.35+1.62*smooth(0,.51,u)+.19*Math.sin(14*u+.34)-.19*smooth(17.55,18.99,t);
    const py=-.21+.17*Math.sin(11*u+.54)-.11*Math.cos(24*u)+.25*smooth(16.6,18.36,t);
    const air=V(px,py,.98).unproject(camera).sub(camera.position).normalize()
      .multiplyScalar(3.9).add(camera.position);
    const land=smooth(18.36,19.81,t);
    const angle=-.39+.58*Math.sin(2*t)*(1-land);
    const settle=smooth(19.77,20.29,t);
    const nudge=Math.max(0,t-19.84);
    const arc=.16*Math.sin(nudge*19.7)*Math.exp(-nudge*4.9);
    angles.set((1-land)*.15*Math.cos(3.2*t),T.MathUtils.lerp(t,19.12,land),
      angle-.28*land-.44*settle-arc,'YXZ');
    tilt.setFromEuler(angles);
    // 下降时跟住整粒，沿视线收近距离，避开斜坡在前景的遮挡。
    const ground=bed;
    const distance=ground.distanceTo(camera.position);
    air.sub(camera.position).setLength(T.MathUtils.lerp(3.9,distance,smooth(17.3,18.89,t))).add(camera.position);
    const size=air.distanceTo(camera.position)*Math.tan(T.MathUtils.degToRad(camera.fov*.5));
    const scale=T.MathUtils.lerp(size*(.641-.131*flight),.346,land)*Math.max(.004,1-smooth(20.93,22.04,t));
    axis.set(0,lake.lead.reach*scale,0).applyQuaternion(tilt);
    fruit.copy(air).addScaledVector(axis,-.47).lerp(ground,land);
    fruit.y+=.079*Math.sin(Math.PI*land);
    detail.copy(fruit).add(axis);
    if(airborne){
      flower.carry(detail,tilt,scale,age,0,.6);
      sunlit(smooth(16.81,19.18,t));
    }
    const growth=smooth(21.69,24.46,t);
    const emergence=sprout(t,axis,age);
    plant.visible=growth>.002;
    plant.position.copy(ground);
    plant.scale.set(.538*Math.pow(growth,1.35),.538*growth,.538*Math.pow(growth,1.35));
    plant.rotation.z=.019*Math.sin(1.53*t)*ctx.motion;
    // 让种子扎根的位置成为茎的支点。展开花托的过程中眼前不会悬空一截。
    foot.set(-.45,-1.8,0).multiply(plant.scale).applyQuaternion(plant.quaternion);
    plant.position.sub(foot);
    newBloom.head.scale.setScalar(.02+.98*smooth(23.19,25.19,t));
    if(plant.visible) {
      swirl.set(pointer.x,pointer.y,.84).normalize();
      newBloom.update(age,Math.min(1,pointer.z),swirl,origin);
    }
    depth=smooth(17.14,19.62,t)*(1-smooth(21.93,23.61,t))+.69*smooth(23.17,25.09,t)*(1-smooth(25.28,26.26,t));
    sharp=ground.distanceTo(camera.position);
    if(t>23.1)sharp=plant.position.distanceTo(camera.position);
    const screen=detail.project(camera);
    const toe=origin.copy(fruit).project(camera).toArray();
    bloom.copy(plant.position).project(camera);
    return {entry:u,blur:depth,seed:screen.toArray(),foot:fruit.toArray(),growth,toe,...emergence,
      head:bloom.toArray(),home:origin.copy(oldHome.position).project(camera).toArray(),
      ground:ground.toArray(),stem:foot.add(plant.position).toArray()};
  }
  frame.draw=()=>glass.draw(scene,depth,sharp);
  frame.cleanup=()=>{glass.restore(scene);glass.dispose();reflect.dispose();newBloom.dispose();};
  return frame;
}
