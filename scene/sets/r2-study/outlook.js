import * as T from 'three';
import { V, TAU, Batch, smooth, random, lamp } from '../../lib/geometry.js';

// 窗外与日光下的花谷共用细长山体和高架桥的轮廓。分层放置，穿窗时近塔先让开。
function night(root,map) {
  const rng=random(453), town=new Batch(), islands=new Batch(), lights=new Batch();
  const flat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const sky=new T.Mesh(new T.PlaneGeometry(300,216),new T.ShaderMaterial({
    uniforms:{t:{value:0},phase:{value:0}},
    vertexShader:`varying vec3 p;
      void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 p;
      uniform float t,phase;
      float hash(vec2 a){vec3 b=fract(a.xyx*.1031); b+=dot(b,b.yzx+33.33); return fract((b.x+b.y)*b.z);}
      float n(vec2 a){
        vec2 f=fract(a),k=f*f*(3.-2.*f),i=floor(a);
        return mix(mix(hash(i),hash(i+vec2(1,0)),k.x),mix(hash(i+vec2(0,1)),hash(i+1.),k.x),k.y);
      }
      float cloud(vec2 a){return .52*n(a)+.25*n(a*2.1)+.137*n(a*4.06)+.075*n(a*8.23)+.042*n(a*16.17);}
      void main(){
        vec2 a=p.xy, q=a-vec2(9.,10.);
        float d=length(q),grain=hash(gl_FragCoord.xy);
        float mist=cloud(a*.098+t*.003);
        float horizon=exp(-abs(a.y+3.+mist*2.)*.095);
        vec3 c=mix(vec3(.006,.012,.082),vec3(.052,.26,.42),horizon);
        c=mix(c,vec3(1.,.348,.192),pow(horizon,3.3));
        float trail=cloud(vec2(a.x*.047,a.y*.092)+mist*1.3);
        float milk=exp(-abs(a.y-a.x*.56-18.+mist*9.)*.192)*trail;
        c+=milk*vec3(.16,.46,.54);
        vec2 f=vec2(.932*q.x-.363*q.y,.363*q.x+.932*q.y);
        float r=length(vec2(f.x,f.y*5.));
        float ring=(smoothstep(9.,9.6,r)-smoothstep(13.,13.12,r))*(.17+.065*sin(16.*r));
        if(f.y<0. || d>6.55) c+=vec3(1.,.8,.47)*ring;
        c+=vec3(.59,.21,.084)*exp(-abs(d-6.38)*.37);
        if(d<6.6){
          float limb=pow(max(d/6.6,0.),7.);
          float sea=cloud(q*.41+mist*2.);
          float shadow=smoothstep(6.22,6.38,length(q+vec2(-5.-phase*4.,2.7)));
          vec3 body=mix(vec3(.12,.036,.14)+sea*.045,vec3(1.44,.76,.323)*(1.-.31*sea),shadow);
          c=mix(body+limb*vec3(.76,.333,.11),c,smoothstep(6.42,6.6,d));
          if(f.y<0.) c+=vec3(1.,.76,.51)*ring;
        }
        float haze=cloud(a*vec2(.034,.33)+vec2(t*.021,mist));
        c=mix(c,vec3(.64,.257,.251)+.28*horizon,smoothstep(.57,.74,haze)*.46);
        c+=grain*.0038;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  sky.position.set(0,1,-68);
  root.add(sky);
  const stars=[];
  for(let j=0;j<1150;j++){
    const x=rng()*119-59,y=rng()*67;
    if(Math.hypot(x-9,y-11)<6.8) continue;
    stars.push(x,y,-67.4);
    if(j%51===0) lamp(root,map,V(x,y,-67),1.9,.8,0x88eaff);
  }
  const starsGeo=new T.BufferGeometry();
  starsGeo.setAttribute('position',new T.Float32BufferAttribute(stars,3));
  root.add(new T.Points(starsGeo,new T.PointsMaterial({color:0xffede5,size:1.07,sizeAttenuation:false})));

  function needle(x,y,z,h,r,tint) {
    const lip=0xbf7b5c, windows=rng()>.4 ? 0xffc075 : 0x9cecf5;
    town.beam(tint,V(x,y-.2,z),V(x,y+h*.87,z),r);
    for(let k=0;k<4;k++){
      const u=y+h*(.31+k*.16);
      town.beam(0x243251,V(x,u,z),V(x,u+r*.23,z),r*1.23);
      const count=8;
      for(let i=0;i<count;i++){
        if(rng()<.32) continue;
        const a=Math.PI*(i+.5)/count;
        lights.box(windows,x+Math.cos(a)*r,u-r*.42,z+Math.sin(a)*r,r*.125,r*.41,r*.1);
      }
    }
    const onion=rng()>.48;
    const roof=onion ? new T.SphereGeometry(1,16,7,0,TAU,0,1.67) : new T.ConeGeometry(1,1,10);
    town.add(roof,onion ? 0x283556 : 0x312744,V(x,y+h*(onion ? .82 : .961),z),
      V(r*1.39,h*.29,r*1.39));
    for(let i=0;i<10;i++){
      const a=i*TAU/10;
      let last;
      const n=onion ? 8 : 1;
      for(let u=0;u<=n;u++){
        const k=u/n,v=onion ? Math.cos(k*1.57) : 1-k;
        const p=V(x+Math.cos(a)*r*1.398*v,y+h*(.82+.29*(onion ? Math.sin(k*1.57) : k)),z+Math.sin(a)*r*1.398*v);
        if(last) town.beam(i%3 ? 0x69465a : 0xb5746c,last,p,.008);
        last=p;
      }
    }
    for(const level of [.83,.85]) town.beam(lip,V(x,y+h*level,z),V(x,y+h*level+.023,z),r*1.48);
    town.beam(lip,V(x,y+h*1.11,z),V(x,y+h*1.24,z),r*.044);
    lights.rock(0xffdda2,x,y+h*1.25,z,r*.09,r*.12,r*.09);
  }
  for(let j=0;j<4;j++) {
    const z=-48+j*10.3, span=-z*.93;
    const tint=[0x9e6874,0x694b6b,0x393454,0x1d203f][j];
    for(let i=-24;i<25;i++) {
      const x=(i+rng()*.82)*span/20, k=Math.min(1,Math.abs(x/span)*2.9);
      const y=2.6+(rng()*8-1)*k-(1-k)*3.5-j*.61;
      const w=span*(.014+rng()*.034), depth=z+rng()*3;
      let p,base;
      for(let u=0;u<=12;u++){
        const a=u*TAU/12, v=V(x+Math.cos(a)*w,y-rng()*.65,depth+Math.sin(a)*w);
        const b=V(x+Math.cos(a)*w*1.7,-13,depth+Math.sin(a)*w);
        if(p) {
          const c=new T.Color(tint).multiplyScalar(.68+.38*Math.sin(a*.68)+rng()*.09);
          islands.face(c,p,v,b,base);
          islands.face(tint,p,v,V(x,y,depth));
        }
        p=v;base=b;
      }
      if(i%3===1 || (i%3===-1)) needle(x,y-.55,depth,w*(1.2+rng()*2),w*.258,tint);
    }
  }
  // 桥拱和高低不同的窗灯划出远近三段，留出星体的倒影。
  for(const [z,h,w] of [[-24,.37,2.4],[-13,-.2,1.83]]){
    for(let i=-8;i<=8;i++){
      const x=(i+.5)*w;
      town.box(0x151d36,x,h,z,w+.04,.211,.51);
      lights.box(0xffcd81,x,h+.09,z+.265,w,.016,.011);
      town.box(0x151c32,x-w*.5,h-2.7,z,.19,5.3,.41);
      for(let u=0;u<=15;u++){
        const a=Math.PI*u/16,b=Math.PI*(u+1)/16;
        const arch=t=>V(x+Math.cos(t)*w*.47,h-.81+Math.sin(t)*.69,z+.08);
        town.beam(0x201d32,arch(a),arch(b),.074);
      }
      if(i%3===0) needle(x,h+.11,z,1.83,.27,0x16172d);
    }
  }
  for(const [x,y,z,r] of [[-3.54,-3.2,-9.4,.69],[4.78,-4.7,-11.2,.93],[-6.35,-3.9,-12,.56]]){
    needle(x,y,z,6.35,r,0x13152b);
    lamp(root,map,V(x,y+7.96,z+.1),1.5,.68);
  }
  const cliff=flat.clone();
  cliff.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrock=position;');
    shader.fragmentShader='varying vec3 rock;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float v=rock.x+.12*rock.z+.028*sin(rock.y*4.+rock.x)+.055*sin(rock.y*1.1);
      float l=sin(47.*v)+.55*sin(31.*v);
      diffuseColor.rgb*=1.-.22*smoothstep(1.,1.48,l);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.097,.097,.23),.8*(1.-smoothstep(-9.,1.2,rock.y)));
    `);
  };
  islands.mesh(root,cliff,false);
  town.mesh(root,flat,false);
  lights.mesh(root,flat,false);
  const sparks=new Batch(true);
  for(let i=0;i<360;i++) {
    const x=rng()*26-13, y=rng()*6-1.8,z=-6-rng()*11;
    sparks.rock(i%2 ? 0xffda8b : 0xff9955,x,y,z,.012,.025,.012);
  }
  const fire=sparks.mesh(root,flat,false);
  return (t,phase,wind)=>{
    sky.material.uniforms.t.value=t;
    sky.material.uniforms.phase.value=phase;
    fire.position.set(wind*(t-9)*.21,Math.sin(t*.62)*.27,0);
  };
}

// 木窗的两扇内面各嵌半面镜，关严后才拼成完整的椭圆。
export function outlook(root,map,wood,lit) {
  const outside=new T.Group(),frame=new Batch(),gilt=new Batch(),leaves=[];
  const bronze=0xb57941, black=0x281827, blue=0x1b2739;
  const z=-2.14,cy=2.48,w=1.37;
  root.add(outside);
  const stars=night(outside,map);
  for(const s of [-1,1]){
    frame.box(black,s*(w+3),cy,z,6,10,.28);
    for(let j=0;j<11;j++){
      const x=s*(w+j*.24+.08);
      frame.box(j%3 ? blue : 0x39304a,x,cy,z+.19,.218,6,.12);
      frame.box(bronze,x-.092,cy,z+.27,.008,6,.014);
    }
    for(const y of [cy-1.22,cy+1.22]) frame.box(bronze,s*1.42,y,z+.14,.22,.128,.29);
    const sash=new T.Group(),slab=new Batch();
    leaves.push({s,sash});
    root.add(sash);
    sash.position.set(s*w,cy,z+.02);
    slab.box(blue,-s*w*.5,0,0,w,2.64,.096);
    for(const dx of [.045,w-.04]) slab.box(bronze,-s*dx,0,.059,.043,2.59,.024);
    for(const y of [-1.23,-1.185,1.185,1.23]) slab.box(bronze,-s*w*.5,y,.064,w,.022,.032);
    for(let i=0;i<34;i++){
      const a=-Math.PI/2+i*Math.PI/34;
      for(const r of [1,1.07,1.104]){
        const point=u=>V(-s*(w-.781*r*Math.cos(u)),1.055*r*Math.sin(u),.074);
        slab.beam(bronze,point(a),point(a+Math.PI/34),r===1 ? .032 : .009);
        if(r===1.07 && i%2) {
          const p=point(a);
          slab.rock(0xe8ba79,p.x,p.y,p.z,.026,.034,.032);
        }
      }
    }
    for(let i=0;i<26;i++){
      const a=TAU*i/26,x=-s*.27,y=.94;
      for(const f of [-1,1]) slab.beam(bronze,V(x,y*f,.076),
        V(x+Math.cos(a)*.16,(y+Math.sin(a)*.17)*f,.076),.008);
    }
    slab.mesh(sash,wood,false);
  }
  for(const s of [-1,1]){
    frame.box(black,0,cy+s*2.83,z,3,3,.28);
    frame.box(0x6e402e,0,cy+s*1.355,z+.18,3.14,.127,.53);
    gilt.box(0xb07446,0,cy+s*1.342,z+.46,3.07,.009,.012);
  }
  for(let i=0;i<=60;i++){
    const at=a=>V(1.61*Math.cos(a),cy-.08+1.62*Math.sin(a),z+.116);
    const a=(i-10)*Math.PI/40;
    frame.beam(bronze,at(a),at(a+Math.PI/40),.029);
    if(i%5===0){
      const p=at(a);
      gilt.rock(0xffcf83,p.x,p.y,p.z+.038,.026,.031,.026);
    }
  }
  frame.mesh(root,wood,false);gilt.mesh(root,lit,false);
  const reflection=new T.Group();
  root.add(reflection);
  reflection.position.set(0,cy,z+.135);
  function ellipse(c,z,opacity){
    const m=new T.Mesh(new T.CircleGeometry(1,96),new T.MeshBasicMaterial({
      color:c,transparent:true,opacity,depthWrite:false}));
    m.scale.set(.758,1.026,1);
    m.position.z=z;
    reflection.add(m);
    return m;
  }
  const silver=ellipse(0x080c22,0,1);
  silver.material.transparent=false;
  silver.material.depthWrite=true;
  // 关上窗，玻璃中的人随观看者的偏移慢半拍。脸部不规定性别、年龄。
  const glass=ellipse(0x6bd9ed,.002,.1);
  glass.renderOrder=4;
  // 玻璃氧化与斜向冷光随接近改变，先露出身形轮廓，最后只留下镜后的光。
  glass.material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,uniforms:{t:{value:0},sight:{value:new T.Vector2()}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float t;uniform vec2 sight;
      void main(){
        float g=fract(sin(dot(floor(p*320.),vec2(7.1,167.9)))*354.18);
        float a=p.x-p.y*.52+.8-t*1.54;
        float rim=pow(length(p),7.);
        float strip=exp(-a*a*44.)+.39*exp(-pow(abs(a-.21),2.)*380.);
        vec2 u=p-sight*vec2(.16,.08);
        vec2 h=(u-vec2(0.,.041))/vec2(.251,.294);
        float head=length(h)-1.+.07*sin(6.*h.y);
        float neck=abs(u.x)-.139-.32*max(-.24-u.y,0.)-.04*sin(16.*u.y);
        float shoulders=length((u+vec2(.014,1.18))/vec2(.91,.772))-1.;
        float figure=min(head,min(shoulders,max(u.y+.09,neck)));
        float edge=smoothstep(-.016,.043,figure);
        vec3 sea=mix(vec3(.052,.13,.23),vec3(.59,.58,.55),.5+.5*p.y);
        sea+=vec3(.71,.54,.3)*exp(-17.*dot(u+vec2(.24,-.23),u+vec2(.24,-.23)));
        vec3 tint=mix(vec3(.018,.025,.052)+.047*g,sea,edge);
        tint+=.071*rim+.026*g+.126*strip;
        gl_FragColor=vec4(mix(vec3(.038,.063,.122),tint,smoothstep(.055,.43,t)),1.);
        #include <colorspace_fragment>
      }`
  });
  const beam=new T.PointLight(0x71bfff,1.2,8);
  beam.position.set(-.45,cy+.32,-.82);
  root.add(beam);
  const flecks=new Batch(true),rng=random(634);
  for(let i=0;i<270;i++){
    const x=rng()-.5,y=rng()*1.64;
    const r=.0009+.0021*rng();
    flecks.rock(i%3 ? 0xc2a67a : 0xeaffff,x*3,y+1.04,rng()*1.8-.6,r,r*1.18,r);
  }
  const dust=flecks.mesh(root,lit,false);
  return (t,camera,side,[phase,wind],sight)=>{
    const world=side<0,self=side>0;
    const lift=smooth(6.44,9.27,t),k=smooth(8,10.03,t);
    const drift=smooth(9.06,13.56,t),dark=self ? k : 0;
    const gap=world ? 1.62 : self ? 0 : .13;
    const opening=T.MathUtils.lerp(.39,gap,k);
    for(const {s,sash} of leaves) sash.rotation.y=-s*opening;
    outside.visible=opening>.002;
    if(outside.visible) stars(t,phase,wind);
    reflection.visible=self && k>=.999;
    glass.material.uniforms.sight.value.copy(sight);
    glass.material.uniforms.t.value=drift;
    dust.position.x=.16*wind*Math.sin(t*.89);
    dust.position.y=.083*Math.cos(t*.84);
    dust.visible=!self || k<.94;
    beam.intensity=1.26+(world ? 3.55 : self ? -1.15 : .83)*k;
    const focus=V(0,1.54-.31*smooth(1.33,4.17,t),.5);
    if(world || self){
      camera.position.lerp(V(-.19,cy-.27,1.52),lift)
        .lerp(world ? V(.26,cy+.22,-4.33) : V(.044,cy,-.61),drift);
      focus.lerp(V(0,cy,z),lift).lerp(world ? V(0,cy+.34,-12) : V(0,cy,z+.18),drift);
      camera.fov+=lift*(world ? 16 : 3);
    } else {
      // 顺着币缘降到桌面高度，窗缝与刻痕重叠。
      const arc=lift*.18+drift*.63;
      camera.position.lerp(V(Math.sin(arc)*1.63,1.61+.14*Math.cos(t*.8),.5+Math.cos(arc)*1.63),lift);
      focus.lerp(V(0,1.42,.5),lift);
      camera.fov-=drift*4;
    }
    camera.lookAt(focus);
    return 1-dark*.913;
  };
}
