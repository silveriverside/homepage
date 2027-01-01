import * as T from 'three';
import { rehearse, prepareImages } from '../../shell/backstage.js';
import { TAU, V, Batch, smooth, random, lamp, haloTexture } from '../../lib/geometry.js';

import { sconce, ceiling, wallMaterial } from './masonry.js';
import { handLight, watch } from './carried.js';
import { memories } from './windows.js';

import { gate } from './gate.js';
import { wolf } from './wolf.js';

// 用位置和速度一起描述停留。减速的一步看旧窗，脚步、年轮和影子都取同一段路程。
const pathKeys=[
  [0,4.21,-4.94],[1.9,-4.87,-4.62],[2.54,-7.56,-3.71],[3.19,-9.26,-1.23],
  [3.96,-10.05,-1.48],[4.78,-13.54,-5.86],[5.96,-20.79,-5.19],[6.88,-24.89,-3.21],
  [7.71,-27.19,-2.45],[8.31,-28.35,0]
];
function strideAt(t){
  for(let i=1;i<pathKeys.length;i++){
    const [t1,y1,v1]=pathKeys[i];
    if(t>t1)continue;
    const [t0,y0,v0]=pathKeys[i-1];
    const dt=t1-t0,a=(t-t0)/dt,b=1-a;
    return y0*b*b*(1+2*a)+y1*a*a*(1+2*b)+dt*a*b*(b*v0-a*v1);
  }
  return pathKeys.at(-1)[1];
}

export function* chapel(scene,ctx,echo) {
  const {camera,renderer}=ctx;
  const map=haloTexture(), rng=random(77), masonry=new Batch(), gold=new Batch();
  const stone=0x665375, bronze=0xa46b41, dark=0x141127;
  const fog=new T.FogExp2(0x100b22,.046);
  scene.fog=fog;
  const ambient=new T.HemisphereLight(0xc7ccff,0x6b4a75,1.3);
  const key=new T.DirectionalLight(0xffc488,1.81);
  key.position.set(3,5,8);
  scene.add(ambient,key);
  const recollect=yield* memories(scene,ctx);
  // 玻璃把侧光投到浮尘上。在门前收住，保留中间的透视线。
  const shafts=new Batch();
  for(let j=0;j<9;j++){
    const side=j%2 ? 1 : -1,z=-j*3.17-.24;
    const color=[0xf4bc68,0x8bcbee,0xb2a8ff][j%3];
    for(let i=0;i<12;i++) {
      const dz=-i*.097;
      const y=3.94-.13*Math.sin(i);
      shafts.face(color,V(3.24*side,y,z+dz),V(-1.17*side,.01,z-1+dz),
        V(-1.17*side,.01,z-1.4+dz),V(3.24*side,y,z+dz-.21));
    }
  }
  const rays=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.028,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide});
  rays.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n elevation=position.y;');
    shader.fragmentShader='varying float elevation;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=smoothstep(.16,3.6,elevation);');
  };
  shafts.mesh(scene,rays,false);
  const glows=[],bulbs=[];
  const wall=wallMaterial();
  for(let j=0;j<12;j++) {
    yield;
    const z=5-j*3.17;
    const bright=new Batch(true);
    for(const s of [-1,1]) {
      const x=3.19*s;
      masonry.box(dark,x*1.11,3.1,z-1.6,.24,6.39,3.23);
      masonry.box(stone,x,1.91,z,.42,3.8,.37);
      for(const y of [.27,.49,3.52,3.74]) {
        masonry.box(bronze,x,y,z,.65,.117,.57);
        gold.box(0xffa53f,x,y+.04,z,.71,.019,.59);
      }
      for(const dx of [-.14,.14]) masonry.box(bronze,x-s*.225,1.91,z+dx,.065,3.13,.062);
      for(const y of [.41,4.86]) masonry.box(bronze,x,y,z-1.58,.35,.13,3.16);
      for(let i=0;i<3;i++) {
        gold.box(0xffbd59,s*(2.84+i*.13),.011,z-1.61,.027,.022,3.18);
        masonry.box(stone,x+s*.07,.114,z-1.59,.49,.21,3.16);
      }
      glows.push(...sconce(masonry,bright,scene,map,s,z,j));
    }
    for(let i=0;i<30;i++) {
      const at=(k,r,d)=>V(r*Math.cos(k*Math.PI/30),3.68+r*Math.sin(k*Math.PI/30),z+d);
      masonry.beam(i%2 ? stone : bronze,at(i,3.21,0),at(i+1,3.21,0),.25,.37);
      gold.beam(0xffc065,at(i,3.044,.19),at(i+1,3.044,.19),.017);
      masonry.face(dark,at(i,3.5,0),at(i+1,3.5,0),at(i+1,3.5,-3.17),at(i,3.5,-3.17));
      if(i%3===0) masonry.beam(bronze,at(i,3.45,0),at(i,3.45,-3.17),.062);
    }
    glows.push(ceiling(scene,map,masonry,bright,z));
    const glass=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
    bright.mesh(scene,glass,false);
    bulbs.push(glass);
  }
  for(const s of [-1,1]) masonry.box(dark,s*2.72,2.86,-31,2.08,5.72,.46);
  masonry.box(dark,0,5.92,-31,7.34,3.06,.53);
  masonry.mesh(scene,wall.mat,false);
  yield;
  const swing=gate(scene);
  const curves=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide});
  gold.mesh(scene,curves,false);
  const doorLight=new T.MeshBasicMaterial({fog:false});
  const beyond=new T.Mesh(new T.PlaneGeometry(12,14),doorLight);
  beyond.position.set(0,4,-34);
  const sunshine=lamp(scene,map,V(0,1.91,-31.36),12,0,0xffe69c);
  scene.add(beyond);
  const threat=yield* wolf(scene,map,ctx.quality.detail>0,camera);
  const motes=new T.BufferGeometry(),positions=[];
  for(let i=0;i<1280;i++) positions.push((rng()-.5)*6,.12+rng()*5,-rng()*37+6);
  motes.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const dust=new T.Points(motes,new T.PointsMaterial({color:0xffce7b,size:.027,map,transparent:true,opacity:.74,depthWrite:false}));
  scene.add(dust);

  const mirror=new T.WebGLRenderTarget(1,1);
  const eye=camera.clone(), res=new T.Vector2(),d=V();
  const steps=Array.from({length:7},()=>new T.Vector3(0,0,-20));
  const beat=.875;
  let stepsTaken=0;
  const ripple=new T.ShaderMaterial({
    uniforms:{wick:{value:V()},mirror:{value:mirror.texture},res:{value:res},time:{value:0},fade:{value:1},
      steps:{value:steps},clock:{value:0},glow:{value:0},cool:{value:0},line:{value:1},spill:{value:0}},
    vertexShader:`varying vec3 v;
      void main(){vec4 p=modelMatrix*vec4(position,1.); v=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform sampler2D mirror; uniform float time,fade,glow,clock,cool,line,spill; uniform vec2 res;
      uniform vec3 wick,steps[7];varying vec3 v;
      float grain(vec2 p){vec3 q=fract(p.xyx*vec3(.107,.181,.092));q+=dot(q,q.yzx+39.33);return fract((q.x+q.y)*q.z);}
      float stripe(float n,float w){
        return 1.-smoothstep(0.,w+max(fwidth(n),.001),abs(n));
      }
      void main() {
        vec2 uv=gl_FragCoord.xy/res;uv.y=1.-uv.y;
        vec2 p=v.xz;
        float dist=distance(v,cameraPosition);
        vec2 dy=vec2(0.);
        float foam=0.;
        for(int i=0;i<7;i++){
          vec2 offset=p-steps[i].xy;
          float radius=length(offset);
          float t=clock-steps[i].z;
          float r=radius-.93*t;
          float edge=exp(-6.*abs(r))*.82+.24*exp(-4.1*abs(r+.34));
          float n=sin(34.*r)*edge*exp(-1.19*t)*step(.0,t)*(1.-smoothstep(3.,5.,t));
          dy+=n*offset/(.11+radius);
          foam+=pow(max(n,0.),1.5);
        }
        float year=length((p-vec2(.0,4.24))*vec2(.86,1.));
        float m=year*1.15+.085*sin(p.x*4.1+p.y*4.3)+.018*sin(6.8*p.x-3.1*p.y);
        float rings=stripe(fract(m)-.5,.016)*.68+stripe(fract(m-.091)-.5,.009)*.31;
        rings*=1.-smoothstep(.006,.33,fwidth(m));
        rings*=smoothstep(-.26,1.31,p.y-cameraPosition.z+3.6);
        float wavy=sin(32.*p.y+clock*2.+sin(7.*p.x))+sin(12.*p.x+21.*p.y-clock*1.6);
        uv+=vec2(wavy*.0009,wavy*.00163)+.026*dy;
        vec3 ref=texture2D(mirror,clamp(uv,.0,1.)).rgb;
        vec3 tint=mix(vec3(.084,.026,.054),vec3(.009,.019,.069),cool);
        vec3 c=ref*(.32+.28*smoothstep(3.,12.,dist))+tint*fade;
        c+=vec3(.19,.116,.042)*rings*fade+foam*vec3(.45,.56,.59)*(fade+.11);
        // 火光汇在灯正下方，在涟漪背光一侧分散成窄小的光斑。
        vec3 l=wick-v;
        vec3 h=normalize(normalize(cameraPosition-v)+normalize(l));
        vec2 slope=.071*dy+.022*vec2(sin(31.*p.y+.54*clock),wavy);
        vec3 n=normalize(vec3(slope.x,1.,slope.y));
        float light=pow(max(0.,dot(h,n)),34.);
        float cage=1./(1.+1.27*dot(l,l));
        float bridge=exp(-4.8*abs(p.x-wick.x+.14*wavy)-.71*abs(p.y-wick.z));
        c+=vec3(.91,.37,.065)*glow*(cage*(.19+foam*1.22+light)+
             bridge*(.17+.48*smoothstep(.0,.92,wavy)+.34*rings));
        c+=vec3(.008,.016,.022)*(grain(floor(p*291.))-.5)*fade;
        float shore=abs(p.x)-line;
        c=mix(c,vec3(.005,.002,.014),smoothstep(.0,.034,shore));
        float pool=(1.-smoothstep(-32.16,-28.2,p.y))*(1.-fade);
        c*=1.-.89*pool;
        c+=.67*vec3(.002,.001,.004)*pool;
        c+=vec3(.48,.26,.08)*stripe(shore,.011)*(.05+.85*fade)*(1.-pool)*smoothstep(1.47,4.6,year);
        // 门后漏进来的一道光铺到水上。最远处的地面也有反光，免得光里横一道黑边。
        float reach=spill*(1.-smoothstep(-31.54,-27.72+spill*3.42,p.y));
        float edge=abs(p.x)-.06-spill*1.33;
        c+=vec3(1.,.816,.415)*reach*(.14+.66*exp(-.97*abs(p.x))+.58*exp(-11.*abs(edge))+
          (.57+.152*wavy)*(1.-smoothstep(-.4,.48,edge)));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const floor=new T.Mesh(new T.PlaneGeometry(9,56),ripple);
  floor.rotation.x=-Math.PI/2;
  floor.position.z=-14;
  scene.add(floor);
  const trace=echo.inHall(scene);
  const lantern=handLight(scene,camera,map);

  const clock=watch(scene);
  const [clear,warm]=echo.bearings();
  yield;
  yield* prepareImages(ctx,scene);
  rehearse(ctx,scene,scene,{shadow:false});yield;
  rehearse(ctx,scene,scene,{shadow:false,target:mirror});yield;
  lantern(0,0,0,0,1);
  rehearse(ctx,scene,scene,{shadow:false});yield;
  rehearse(ctx,scene,scene,{shadow:false,target:mirror});
  let torch=0;
  const walk=(t,dt,draw,sg,side,carry,age,look,motion,study,steering)=>{
    const darken=sg ? 0 : smooth(3.13,7.1,t);
    const {open,left,right}=swing(t,sg,1-.978*darken,motion,torch);
    const mood=1-.978*darken;
    torch=T.MathUtils.damp(torch,carry&&!sg?1:0,7.1,dt);
    const turn=1-smooth(5.94,6.88,t);
    const early=1-smooth(2.4,5.1,t);
    const narrow=1-smooth(.48,1.31,camera.aspect);
    const z=strideAt(t)-3.74*smooth(sg ? 7.43 : 8.71,9.12,t);
    const step=(4.21-z)*Math.PI/beat;
    const travel=1.-smooth(5.72,6.88,t);
    const stride=.024*Math.sin(step*.5)*motion*travel;
    camera.position.set((.18*Math.sin(t*1.49)*motion+side*.28*early)*turn+stride,
      1.63+motion*.021*Math.cos(step)-.16*Math.sin(Math.min(1,t/3.33)*Math.PI),z);
    const path=echo.count()>2;
    const down=path?smooth(.46,1.8,t)*(1-smooth(2.23,2.95,t)):0;
    // 同一扇窗，追着玻璃上固定的一点，走过之后才看清。减少动作时不强迫观众回头。
    const recall=smooth(path?2.19:1.87,3.38,t)*(1-smooth(3.95,5.31,t));
    const distance=1-smooth(5.38,6.65,t);
    const windowAngle=Math.atan2(3.37-side*camera.position.x,z+9.27);
    const narrator=side ? side*(.202*early+recall*windowAngle) : .22*Math.sin(t*1.63);
    const steer=smooth(.08,.94,Math.abs(look.x));
    // 主动转头后，相同的手势应当望向同一扇窗，硬币只决定最初朝哪边望。
    const guided=T.MathUtils.lerp(narrator*motion,Math.sign(look.x)*2.59,steer);
    const free=look.x*(2.49+.13*look.x*look.x);
    const yaw=distance*(T.MathUtils.lerp(guided,free,steering)+.037*Math.sin(t*2)*motion);
    const level=.096+(side ? .78:.19)*recall+.4*steer*(1.-recall);
    const rise=(level+.018*Math.cos(step)*motion-2.41*down*(1-steer)+1.1*look.y)*travel;
    camera.lookAt(camera.position.x+Math.sin(yaw)*4,1.69+rise,z-4*Math.cos(yaw));
    camera.fov=57.4-7*open+narrow*(26-3*open)+3.5*down+recall*(3+8*narrow);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    doorLight.color.set(sg ? 0xfff2bd : 0x03020a);
    sunshine.material.opacity=sg ? open*.98 : 0;
    fog.color.set(sg ? 0x472347 : 0x100b22);
    fog.density=.032+.019*clear+.049*darken;
    ambient.intensity=1.32*mood+.13;
    key.intensity=1.94*mood+.14;
    const angle=clock(camera,t,dt,age,mood,torch,motion);
    const lit=lantern(sg?0:t,torch,age,study,motion);
    const memory=recollect(camera,t,age,side,clear,warm,torch,mood,sg,fog.density,lantern.locus);
    rays.opacity=.049*mood;
    curves.opacity=mood;
    dust.position.y=.15*Math.sin(.8*age);
    dust.material.opacity=.39*mood*(1-smooth(5.78,7.21,t));
    wall.update(age,sg?0:t);
    for(let i=0;i<bulbs.length;i++){
      const ember=sg?1:1-smooth(3.12+i*.18,4.32+i*.206,t);
      bulbs[i].color.setScalar(.009+ember*(.81+.045*Math.sin(age*5.1+i)));
    }
    for(const light of glows) {
      const distance=light.position.z;
      const fade=sg ? 0 : smooth(3.27-.071*distance,4.55-.071*distance,t);
      light.material.opacity=(light.userData.shine??.78)*(1-fade)*(.91+.06*Math.sin(5*age+distance));
    }
    const danger=threat(t,sg,age,look,motion);
    const count=trace(t,z);
    const passed=Math.max(0,Math.floor((4.21-z)/beat));
    if(passed>stepsTaken) {
      for(let k=stepsTaken;k<passed;k++){
        steps[k%steps.length].set(camera.position.x+(k%2?.172:-.172),4.21-k*beat-.73,age);
      }
      stepsTaken=passed;
    }
    const state={...danger,...memory,left,right,angle,lamp:lit,study,yaw,echo:count,z,mood,steps:stepsTaken,open,torch,clock:t>2.18&&t<6.98};
    if(!draw) return state;
    floor.visible=false;
    renderer.getDrawingBufferSize(res);
    mirror.setSize(Math.ceil(res.x*.55),Math.ceil(res.y*.55));
    eye.copy(camera);
    eye.position.y*=-1;
    camera.getWorldDirection(d);
    d.y*=-1;
    eye.lookAt(d.add(eye.position));
    const target=renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(mirror);
      renderer.render(scene,eye);
    } finally {
      renderer.setRenderTarget(target);
      floor.visible=true;
    }
    ripple.uniforms.time.value=t;
    ripple.uniforms.fade.value=mood;
    ripple.uniforms.clock.value=age;
    ripple.uniforms.wick.value.copy(lantern.locus);
    ripple.uniforms.glow.value=torch*(1-smooth(6.55,7.1,t));
    ripple.uniforms.cool.value=warm<0?.86:.24;
    ripple.uniforms.spill.value=sg?open:0;
    ripple.uniforms.line.value=2.997-2.93*smooth(4.71,7.47,t);
    return state;
  };
  walk.dispose=()=>mirror.dispose();
  return walk;
}
