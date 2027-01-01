// 放映室。银幕里是一片会被琴键扰动的海，浪头把斑光送回缎幕和木器。
import * as T from 'three';
import { projector, patina } from './projector.js';
import { pianoforte } from './piano.js';
import { V, TAU, Batch, smooth } from '../../lib/geometry.js';

import { tubes } from './nixie.js';
import { proscenium, clothMaterial } from './theatre.js';

function emulsion() {
  const impulses=Array.from({length:8},()=>new T.Vector2(0,-50));
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0},impulses:{value:impulses},wind:{value:0},ratio:{value:1},beam:{value:1}},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float time,wind,ratio,beam;
    uniform vec2 impulses[8];
    float H(vec2 p) {
      vec3 b=fract(p.xyx*vec3(.117,.149,.189));
      b+=dot(b,b.yzx+18.31);
      return fract((b.x+b.y)*b.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);
    }
    float hill(vec2 p){
      float n=0.,a=.48;
      for(int i=0;i<5;i++){
        n+=a*noise(p);
        p=mat2(1.75,1.24,-1.25,1.72)*p+vec2(11.,81.);
        a*=.47;
      }
      return n;
    }
    void main(){
      vec2 q=(p-.5)*vec2(ratio,1.);
      float t=time*.34;
      vec2 sun=q-vec2(.155,.078);
      float d=length(sun);
      float y=q.y+.092;
      float lamp=exp(-d*4.);
      vec3 c=mix(vec3(.9,.37,.14),vec3(.019,.054,.132),smoothstep(.0,.54,y));
      c+=vec3(1.,.42,.15)*lamp;
      float n=hill(vec2(q.x*2.3-t*.058,q.y*6.2));
      float streak=hill(vec2(q.x*4.-t*.07,n*.54+q.y*17.));
      vec3 cloud=mix(vec3(.168,.115,.263),vec3(.98,.61,.34),smoothstep(.43,.26+.34,1.-n)*lamp);
      c=mix(c,cloud,smoothstep(.43,.478,n*.55+streak*.45)*smoothstep(.0,.16,y)*.94);
      c+=vec3(1.,.44,.18)*exp(-abs(n*.55+streak*.45-.44)*95.)*lamp*2.;
      c+=vec3(1.,.87,.58)*(1.-smoothstep(.093,.095,d));
      vec2 star=floor(q*vec2(288.,220.));
      c+=vec3(1.,.87,.71)*smoothstep(.9975,1.,H(star))*smoothstep(.18,.48,y);
      for(int i=0;i<3;i++){
        float k=float(i);
        float h=(.16-.039*k)*hill(vec2(q.x*(3.3+1.61*k)+k*32.,-k))
          *smoothstep(.04,.48,abs(q.x-.155));
        c=mix(c,mix(vec3(.65,.262,.171),vec3(.046,.093,.146),.32+.28*k),1.-smoothstep(h-.014*k,h-.014*k+.002,y));
      }
      float storm=wind*wind;
      float depth=max(.0,-y);
      float pulse=0.,crest=0.;
      for(int i=0;i<8;i++){
        float age=max(.0,time-impulses[i].y);
        if(age>2.13)continue;
        float r=length(vec2((p.x-impulses[i].x)*1.54,(depth-.186)*2.97));
        float radius=r-.51*age;
        float ripple=exp(-446.*radius*radius-1.81*age);
        pulse+=ripple*sin(radius*102.);crest+=ripple;
      }
      // 每一层涌浪由同一固定的视线截取。随接近地平线缩短波距，窄亮边只在波峰出现。
      float ridge=(.004+.014*wind)*sin(q.x*8.3-time*1.61)+
         (.002+.007*wind)*sin(q.x*22.+time*2.12)+.009*(n-.5);
      if(y<ridge){
        // 天际线的起伏只影响最远的小片水。把同一个位移铺满全屏会让海变成交错的丝带。
        float near=smoothstep(.0,.114,depth);
        float chop=(.011+.031*storm)*(noise(vec2(8.1*q.x-time*.83,q.y*9.+time*.32))-.5);
        float d=max(.008,-y+ridge*(1.-.916*near)+chop*near);
        float forward=1./(.087+d);
        float l=clamp(2.291*d,0.,1.);
        float x=q.x;
        vec2 water=vec2(x*2.9,-1.72)*forward;
        water.y+=.68*wind*sin(4.32*x+19.*d-time*1.44)+.21*cos(14.01*x-22.*d+time*.85);
        float details=noise(water*vec2(.72,2.1)+t);
        float offset=.41*wind*sin(6.4*x+time*2.33)+details*.57;
        float a=cos(water.y*2.87-water.x*.17-3.12*time+offset);
        float b=sin(water.y*4.14+water.x*.74-4.31*time+1.33*details);
        float e=sin(water.y*7.87-water.x*1.37-6.2*time);
        float swell=.39*a+.21*b+.099*e+.38*(details-.5);
        float roll=hill(vec2(water.x*.79-t*.8,water.y*2.+3.*swell-4.*t));
        float jot=noise(vec2(water.x*4.4+roll*3.,water.y*21.-time*2.4+offset));
        float flow=noise(vec2(water.x*2.25+details*.51,water.y*8.-time*3.+swell*2.1));
        float foam=.53*roll+.21*jot+.37*flow+.38*swell+.32*pulse;
        float ledge=smoothstep(.77-.064*wind,.83,foam);
        float froth=smoothstep(.806,.853,foam+.052*e+.03*wind);
        float lace=(1.-smoothstep(.015,.064,abs(.795-foam)))*smoothstep(.41,.84,flow);
        vec3 deep=mix(vec3(.036,.163,.192),vec3(.007,.019,.051),l);
        vec3 sea=mix(deep,vec3(.018,.279,.284),smoothstep(.25,.76,foam));
        sea+=vec3(.047,.227,.19)*smoothstep(.39,.67,roll+.36*swell)*(.4+.6*l);
        sea+=vec3(.024,.041,.086)*sin(12.*x+4.*d);
        sea=mix(sea,vec3(.12,.393,.45),ledge*.76);
        sea=mix(sea,vec3(.51,.73,.69),(.79*froth+.21*lace)*clamp(.4+wind+.13*jot,0.,1.));
        float u=abs(sun.x-.126*swell-.11*(roll-.5));
        float light=exp(-u*(17.-4.*l));
        float horizon=1.-smoothstep(.0,.068,d);
        float shine=clamp(.76*flow+.4*roll+.41*swell+.37*jot,0.,1.);
        float spots=smoothstep(.62,.91,shine+.26*light+.08*ledge);
        sea+=vec3(1.,.45,.13)*(horizon*.23+.096)*exp(-u*4.);
        sea+=vec3(1.,.74,.38)*light*(.27+1.46*spots);
        sea+=vec3(.83,.81,.62)*smoothstep(.92,.98,foam+.12*spots);
        sea+=vec3(.201,.16,.081)*smoothstep(.61,.81,jot)*horizon;
        sea+=vec3(.44,.61,.59)*lace*storm;
        c=sea;
      }
      c+=crest*vec3(.7,.53,.31);
      c+=vec3(.87,.73,.41)*smoothstep(.62,.86,pulse);
      // 雨只在风力最强的几秒显现。
      vec2 rain=vec2(q.x*181.-q.y*46.+time*.61,q.y*8.+time*15.4);
      float streaks=(1.-smoothstep(.005,.098,abs(fract(rain.x)-.5)))*step(.82,H(floor(rain)));
      c+=vec3(.31,.39,.44)*streaks*.18*storm*(1.-smoothstep(.13,.36,depth));
      c=mix(c,c*vec3(.52,.76,1.16),.71*storm);
      // 带一点桅杆的暗影，让观众有参照来读浪的大小。
      float boatX=-.355+.055*sin(time*.313);
      float hull=(.004+.014*wind)*sin(boatX*8.3-time*1.61)+
        (.002+.007*wind)*sin(boatX*22.+time*2.12);
      vec2 boat=q-vec2(boatX,-.092+hull);
      float roll=.113+.21*wind*sin(time*2.31);
      boat=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*boat;
      float deck=step(abs(boat.x),.038+.91*boat.y)*step(-.012,boat.y)*step(boat.y,.0018);
      float mast=(1.-smoothstep(.00056,.00149,abs(boat.x+.001)))*step(0.,boat.y)*step(boat.y,.064);
      float sail=step(boat.x,.0)*step(-boat.x,.034-.49*boat.y)*step(.007,boat.y)*step(boat.y,.061);
      c=mix(c,vec3(.76,.369,.17),sail*.78);
      c=mix(c,vec3(.078,.054,.08),max(deck,mast)*.96);
      c+=vec3(.98,.53,.19)*exp(-length(boat-vec2(0,.061))*383.);
      // 放映机的遮幅、银盐颗粒和片门晃动。按下时投影偏亮。
      c*=.65+.35*smoothstep(.0,.158,min(1.-abs(q.x)*2./ratio,1.-abs(q.y)*2.));
      c*=.95+.083*H(floor(gl_FragCoord.xy)+floor(19.*time))+.014*cos(time*76.);
      gl_FragColor=vec4(c*(.24+.76*beam),1.);
      #include <colorspace_fragment>
    }`
  });
  return material;
}

export function* cinema(root,map,material,lit,story) {
  const brass=0xd49459, dark=0x20151d;
  const props=new Batch();
  const sheets=[];
  yield;
  const house=proscenium(root,map,material,lit,patina());
  const curtainCloth=clothMaterial();
  for(const side of [-1,1]) {
    const cloth=new T.Mesh(new T.PlaneGeometry(1,1,96,32),curtainCloth);
    root.add(cloth);
    const pos=cloth.geometry.attributes.position;
    cloth.frustumCulled=false;
    sheets.push((t,open,wind)=>{
      for(let j=0;j<=32;j++) {
        const v=j/32;
        const knee=Math.sin(Math.PI*v)*.21*open;
        const start=Math.max(.0,open*2.04+knee-.018);
        for(let i=0;i<=96;i++){
          const u=i/96;
          const phase=TAU*(u*9.16+.15*v+.11*Math.sin(3.*u+v*4.));
          const swell=Math.sin(t*3.4+u*3.1+v*4.1)*wind;
          const flutter=.16*v*v*(.45+.55*Math.cos(u*11.+side))*swell;
          const x=side*(start+u*(5.-start)+flutter);
          const y=10.32-9.33*v+.078*Math.sin(phase)*v*v+.062*flutter;
          const z=-1.32+.12*Math.sin(phase)+.036*Math.cos(2.*phase)+.75*flutter+.31*v*v*wind;
          pos.setXYZ(j*97+i,x,y,z);
        }
      }
      pos.needsUpdate=true;cloth.geometry.computeVertexNormals();
    });
  }
  props.box(dark,0,2.49,-2.14,10,5,.28);
  props.box(brass,0,2.89,-1.66,4.61,2.78,.12);
  const film=new T.Mesh(new T.PlaneGeometry(4.53,2.72),emulsion());
  film.material.uniforms.ratio.value=4.53/2.72;
  film.position.set(0,2.89,-1.56);
  root.add(film);
  yield;
  const display=tubes(root,map);
  let posted=0;
  let state={};
  yield;
  const projectorBody=projector(root,map);
  yield;
  const piano=pianoforte(root,material,lit);
  props.mesh(root,material,false);
  const bounce=new T.PointLight(0xff985c,2.38,7);
  bounce.position.set(.54,2.74,-.73);root.add(bounce);
  let age=0,run=0,pause=false,burst=-26,last=-15,open=true,curtain=0,projected=1;
  const readout=new T.Box3(V(-.794,1.49,-.033),V(.74,1.95,.302));
  const cursor=V(),motor=V(-1.57,1.523,.523),message=V(-.04,1.761,.248);
  piano.bind(i=>{
    if(pause)return;
    last=run;
    const point=film.material.uniforms.impulses.value[(piano.count()-1)%8];
    point.set((i+.5)/21,run);
  });
  function switchOn(){
    pause=!pause;
  }
  function touch(ray,drag) {
    const key=piano.hit(ray,drag);
    if(key)return key;
    if(drag)return;
    if(projectorBody.hit(ray.ray)){switchOn();return 'projector';}
    if(ray.ray.intersectsBox(readout))return 'letter';
    const u=ray.ray;
    if(u.direction.z<0){
      const p=u.at((-1.21-u.origin.z)/u.direction.z,cursor);
      if(p.y>1.07&&(Math.abs(p.x)>1.93||!open)){open=!open;return 'curtain';}
    }
    if(!pause&&u.direction.z<0&&ray.intersectObject(film,false).length){burst=run;return 'storm';}
  }
  return {
    touch,key:piano.play,switchOn,
    send(){posted++;},
    isLit:()=>!pause && curtain>.4,
    count:piano.count,pitch:piano.pitch,
    debug:camera=>({
      ...piano.state(camera),...state,running:!pause,filmTime:run,curtain,
      projector:cursor.copy(motor).project(camera).toArray(),clock:cursor.copy(message).project(camera).toArray()
    }),
    update(t,camera,elapsed,motion,dt,draw=true) {
      age=elapsed;
      if(!pause)run+=dt;
      if(story.tour&&t>=4.99&&!story.visited.has('flower')){piano.drop();story.visited.add('flower');}
      const portrait=1-smooth(.46,1.29,camera.aspect);
      const push=smooth(0,4,t);
      const wind=Math.max(smooth(.97,2.9,run)*(1-smooth(3.67,5.69,run)),
        Math.exp(-.74*Math.max(0,run-last)),smooth(0,.52,run-burst)*(1-smooth(2.4,4.49,run-burst)));
      const past=smooth(.12,1.98,t);
      curtain=T.MathUtils.damp(curtain,open?past:0,4.6,dt);
      projected=T.MathUtils.damp(projected,pause?.13:1,8.15,dt);
      // 快进仍逐步走钟和推进幕布，最后一帧再缝合可见褶皱、重算法线。
      if(draw)for(const change of sheets)change(elapsed,curtain,wind*motion);
      state=display(story.world,elapsed,posted);
      house(elapsed,projected);
      const swell=Math.sin(run*2.12)*wind*motion;
      projectorBody.update(age,run,projected);
      piano.update(age,wind,swell);
      bounce.intensity=(2.62+3.11*wind+Math.sin(run*2)*.6)*projected;
      film.material.uniforms.time.value=run;
      if(!pause)film.material.uniforms.wind.value=wind;
      film.material.uniforms.beam.value=projected;
      camera.position.set(-.31+.16*push,2.54+.19*push+.61*portrait,4.99-.64*push+2.02*portrait);
      const margin=T.MathUtils.radToDeg(2*Math.atan(2.51/((camera.position.z-.46)*camera.aspect)));
      camera.lookAt(.015*push-.09*portrait,2.246+.042*swell+.08*portrait,-.21);
      camera.rotateZ(.016*swell);
      camera.fov=Math.max(45.8+portrait*17,margin);
    }
  };
}
