// 檐上有一小块可以贴近看的釉。瓦、鲦鱼和蝶的两层鳞共用 01 号素材的微结构。
// 对照镜头 t、焦距、偏航、俯仰和指尖位置可直接与原件对齐。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { rehearse } from '../../shell/backstage.js';
import { pigment, structuralColour, vertexFrame } from './pigment.js';
import { layers, assembly, attributes, shellForm, facet } from './lamella.js';
import { meridian, alignScale, lateral } from './meridian.js';
import { lattice, tessera } from './compound.js';
import { optics, warmLayers } from './scale-optics.js';

const field=`
uniform float u_flowT;
float surfZ(vec2 p){
  return 0.70*sin(0.52*p.x + 0.33*p.y + 0.6 + 0.35*u_flowT)
       + 0.40*sin(0.28*p.x - 0.71*p.y + 1.9 - 0.28*u_flowT)
       + 0.18*sin(1.05*p.x + 0.86*p.y + 0.3 + 0.50*u_flowT)
       + 0.07*sin(1.83*p.x - 1.52*p.y + 2.4 - 0.60*u_flowT);
}
vec2 surfGrad(vec2 p){
  vec2 g = 0.70*cos(0.52*p.x + 0.33*p.y + 0.6 + 0.35*u_flowT)*vec2(0.52, 0.33);
  g += 0.40*cos(0.28*p.x - 0.71*p.y + 1.9 - 0.28*u_flowT)*vec2(0.28, -0.71);
  g += 0.18*cos(1.05*p.x + 0.86*p.y + 0.3 + 0.50*u_flowT)*vec2(1.05, 0.86);
  g += 0.07*cos(1.83*p.x - 1.52*p.y + 2.4 - 0.60*u_flowT)*vec2(1.83, -1.52);
  return g;
}`;

function surfZ(x, y, t){
  return 0.70*Math.sin(0.52*x + 0.33*y + 0.6 + 0.35*t)
       + 0.40*Math.sin(0.28*x - 0.71*y + 1.9 - 0.28*t)
       + 0.18*Math.sin(1.05*x + 0.86*y + 0.3 + 0.50*t)
       + 0.07*Math.sin(1.83*x - 1.52*y + 2.4 - 0.60*t);
}

const vertexShader=`${attributes}
uniform mat4 projectionMatrix,viewMatrix;
uniform float tile,wrap,u_crystal;
${tessera}
${meridian}
invariant gl_Position;
${field}
${vertexFrame}
${shellForm}
void main(){
  // 1) 曲面局部标架：法线 + 流动方向
  float spin = -1.570796327*tile;
  vec2 ab = mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*i_ab;
  vec2 g = mix(surfGrad(ab),vec2(0.,-.086+.083*ab.y),tile);
  vec3 n = normalize(vec3(-g.x, -g.y, 1.0));
  float th = 0.32 + 0.26*sin(0.38*ab.x + 0.22*ab.y + 0.25*u_flowT) + 0.35*g.x + i_ang.y;
  th=mix(th,.022*ab.x+i_ang.y,tile)+spin;
  vec2 d2 = vec2(cos(th), sin(th));
  vec3 flow = normalize(vec3(d2, dot(g, d2)));
  vec3 ay = normalize(flow - n*dot(flow, n));
  vec3 ax = cross(ay, n);
  float tau = i_ang.x;
  vec3 ay2 = ay*cos(tau) + n*sin(tau);
  vec3 az2 = -ay*sin(tau) + n*cos(tau);
  vec3 center = vec3(ab, mix(surfZ(ab),-.086*ab.y+.0415*ab.y*ab.y,tile)) + n*i_geo.w;

  if(wrap>0.){
    ${alignScale}
    float s=wrap;
    ax=mix(ax,side*span*mask,s);
    ay2=mix(ay2,forward*(.65+.33*span)*mask,s);
    az2=mix(az2,lifted*.68*span,s);
    center=mix(center,anchor,s);
  }
  ${facet}
  glassId=vec2(0.);glassUV=vec2(0.);
  if(u_crystal>0.)meet(wp,a_uv,a_side,ab,u_crystal,i_ang.z);
  gl_Position = projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

const fragmentShader=`${structuralColour}
uniform float wrap,u_crystal;
in vec2 glassUV,glassId;
${lattice}
${lateral}
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
void main(){
  vec3 col=pearl();
  float fog = smoothstep(u_fog.z, u_fog.w, distance(v_ab, u_fog.xy));
  if(wrap>0.){
    col=mix(clamp(col,0.,6.),scaleTone(col),wrap);
    fog*=1.-wrap;
    fog=min(1.,fog+wrap*smoothstep(3.41,3.61,abs(v_ab.y)));
  }
  if(u_crystal>0.){
    vec3 houses=memory(glassUV,glassId,.48+.36*cos(glassId.x*1.93+glassId.y*1.34));
    float leave=clamp((1.-u_crystal)*1.432-.298*v_seed.y-.102*length(glassId)/6.,0.,1.);
    col=mix(houses,col,smoothstep(.017,.927,leave));
    float sink=smoothstep(.047,.293,1.-u_crystal);
    col*=mix(1.,.938+.046*dot(normalize(v_normal),normalize(vec3(.116,.217,.921))),sink);
    fog*=1.-u_crystal;
  }
  outColor = vec4(col*(1.0 - fog), 1.0 - fog);
  outAux = vec4(clamp((distance(v_worldPos, u_camPos) - u_focus.x)/u_focus.y, -1.0, 1.0), 0.0, 0.0, 1.0);
}`;

export function* enamel(ctx) {
  const layer=new T.Scene(),camera=new T.PerspectiveCamera(35,1,.1,80);
  camera.up.set(0,0,1);
  const u={...pigment(),u_album:{value:null},u_size:{value:new T.Vector2()},u_unfold:{value:new T.Vector2()},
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
