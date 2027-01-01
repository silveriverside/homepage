import * as T from 'three';
import { nightShift } from './night-shift.js';
import { silvered } from './silver.js';
import { V, TAU, Batch, smooth, random, lamp } from '../../lib/geometry.js';

// 水从岩壁上切过，几道抗蚀层长出沉暗的平台。每条沟壑和它的亮边落在同一面岩壁。
function eroded(islands,town,lights,x,y,z,r,tint,level,seed,rim) {
  const rng=random(seed);
  const n=14;
  const cut=Array.from({length:n},()=>rng());
  const hues=[0xf0ab81,0xcf8292,0x966686,0x754457];
  const wind=rng()-.53;
  const top=rng()*.336-.13;
  const roost=rng()>.39;
  function point(k,d,offset=0){
    const u=k%n;
    const a=TAU*u/n;
    const h=y-r*top+r*(cut[u]-.5)*.386;
    const rad=r*(1.+d*.028+.169*(cut[u]-.56)+.139*Math.sin(a*3.+x)+offset);
    return V(x+rad*Math.cos(a)+.14*d*wind,h-d,z+.82*rad*Math.sin(a));
  }
  const depth=Math.max(1,(y+12)*.44);
  const layers=[[0,-.13],[.09,.01],[.31,0],[.37,-.032],[.47,-.05],[.51,-.021],
    [depth,-.16],[depth+.02,.04],[depth+.32,.09],[depth+.64,-.02],[y+14,.19]];
  for(let k=0;k<n;k++) {
    const light=Math.cos((k+.5)*TAU/n)*Math.sign(-x);
    const color=new T.Color(tint).multiplyScalar(.82+light*.39+.128*cut[k]);
    const crown=new T.Color(hues[level]).multiplyScalar(.4+.5*Math.max(0,light));
    const p=point(k,0,-.13),q=point(k+1,0,-.13);
    islands.face(crown,p,q,V(x,y-r*top,z));
    for(let i=1;i<layers.length;i++){
      const a=point(k,...layers[i-1]),b=point(k+1,...layers[i-1]);
      const c=point(k+1,...layers[i]),d=point(k,...layers[i]);
      const hue=i===1||i===7?crown:i===4?color.clone().multiplyScalar(.61):color;
      islands.face(hue,a,b,c,d);
      if(k>=n/2||i!==6)continue;
      if((k+seed)%5===0&&roost){
        const start=a.clone().lerp(b,.74);
        const end=d.clone().lerp(c,.74);
        const delta=V(0,0,.008);
        const tint=level<2?0x8a7180:0x495075;
        // 流水只是一线铅蓝；很远的崖面上留一盏小窗。
        islands.face(tint,start.clone().add(delta),start.clone().add(V(.027,0,.013)),
          end.clone().add(V(.016,0,.013)),end.clone().add(delta));
        const p=start.clone().lerp(end,.04);
        lights.box(rng()<.23?0xf9dc90:0xc69283,p.x,p.y,p.z+.03,.035,.066,.04);
      }
    }
  }
  // 远方屋脊偶尔探出一根细杆。
  if(rim&&level>0){
    const h=.32+rng()*.33;
    town.beam(tint,V(x,y-.38,z),V(x,y+h,z),.009);
    town.box(hues[level],x+.093,y+h-.068,z,.202,.091,.01);
  }
}

// 窗外与日光下的花谷共用细长山体和高架桥的轮廓。分层放置，穿窗时近塔先让开。
function* night(root,map) {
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
        float ring=(smoothstep(9.,9.6,r)-smoothstep(13.,13.12,r))*(.164+.053*sin(10.*r)*(1.-smoothstep(.14,.28,fwidth(r))));
        if(d>6.55) c+=vec3(1.,.8,.47)*ring;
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
    // 岩壁有几万道刻线。按一层里的几座房子分批生成，保持原来的次序和种子。
    for(let i=-24;i<25;i++) {
      if(i%9===0)yield;
      const x=(i+rng()*.82)*span/20, k=Math.min(1,Math.abs(x/span)*2.9);
      const y=2.6+(rng()*8-1)*k-(1-k)*3.5-j*.61;
      const w=span*(.014+rng()*.034), depth=z+rng()*3;
      // 与初版相同的房屋落点，用独立随机流给岩壁做细部。
      for(let u=0;u<25;u++)rng();
      eroded(islands,town,lights,x,y,depth,w,tint,j,19011+j*372+i,i%3===0);
      if(i%3===1 || (i%3===-1)) needle(x,y-.55,depth,w*(1.2+rng()*2),w*.258,tint);
    }
  }
  // 桥拱和高低不同的窗灯划出远近三段，留出星体的倒影。
  for(const [z,h,w] of [[-24,.37,2.4],[-13,-.2,1.83]]){
    for(let i=-8;i<=8;i++){
      const x=(i+.5)*w;
      town.box(0x151d36,x,h,z,w+.04,.211,.51);
      lights.box(0xffcd81,x,h+.09,z+.265,w,.016,.011);
      town.box(0x151c32,x-w*.5,h-6.2,z,.19,12.5,.41);
      for(let u=0;u<=15;u++){
        const a=Math.PI*u/16,b=Math.PI*(u+1)/16;
        const arch=t=>V(x+Math.cos(t)*w*.47,h-.81+Math.sin(t)*.69,z+.08);
        town.beam(0x201d32,arch(a),arch(b),.074);
      }
      if(i%3===0&&z<-18) needle(x,h+.11,z,1.83,.27,0x16172d);
    }
  }
  yield;
  const shift=yield* nightShift(root,map);
  yield;
  const cliff=flat.clone();
  cliff.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 rock;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\nrock=position;');
    shader.fragmentShader='varying vec3 rock;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float v=rock.x+.12*rock.z+.028*sin(rock.y*4.+rock.x)+.055*sin(rock.y*1.1);
      float l=sin(47.*v)+.55*sin(31.*v);
      float nib=.35+.52*max(0.,sin(22.*v-rock.y*.37+2.42*sin(v*4.+rock.y*.11)));
      float slope=rock.y+sin(rock.x*7.31+rock.z)*.017+rock.x*.14;
      float bead=sin(12.*slope)*.5+.31*cos(4.*slope)-.23*sin(29.*slope);
      diffuseColor.rgb*=1.-nib*(.31*smoothstep(1.,1.48,l)+.19*smoothstep(.39,.71,bead));
      diffuseColor.rgb+=vec3(.073,.029,.032)*nib*smoothstep(.88,1.06,bead);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.097,.097,.23),.8*(1.-smoothstep(-9.,1.2,rock.y)));
    `);
  };
  islands.mesh(root,cliff,false);
  yield;
  town.mesh(root,flat,false);
  yield;
  lights.mesh(root,flat,false);
  yield;
  const sparks=new Batch(true);
  for(let i=0;i<360;i++) {
    const x=rng()*26-13, y=rng()*6-1.8,z=-6-rng()*11;
    sparks.rock(i%2 ? 0xffda8b : 0xff9955,x,y,z,.012,.025,.012);
  }
  const fire=sparks.mesh(root,flat,false);
  return (t,phase,wind)=>{
    shift(t,wind);
    sky.material.uniforms.t.value=t;
    sky.material.uniforms.phase.value=phase;
    fire.position.set(wind*(t-9)*.21,Math.sin(t*.62)*.27,0);
  };
}

// 木窗的两扇内面各嵌半面镜，关严后才拼成完整的椭圆。
export function* outlook(root,map,wood,lit) {
  const outside=new T.Group(),frame=new Batch(),gilt=new Batch(),leaves=[];
  const bronze=0xb57941, black=0x281827, blue=0x1b2739;
  const z=-2.14,cy=2.48,w=1.37;
  root.add(outside);
  const stars=yield* night(outside,map);
  yield;
  // 竖屏的广角会掠到桌下和窗楣之上，在墙板后封住天光。
  frame.box(black,0,-5.268,z,42,12.9,.22);
  frame.box(black,0,10.28,z,42,12.9,.22);
  frame.box(blue,0,-.53,1.579,9.1,2.96,.17);
  frame.box(bronze,0,.793,1.681,9.1,.026,.034);
  for(let j=0;j<32;j++) frame.box(j%3?0x382532:0x553229,(j-15.5)*.243,.22,1.68,.229,1.1,.024);
  for(const s of [-1,1]){
    frame.box(black,s*(w+9),cy,z,18,24,.28);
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
    slab.box(bronze,-s*.045,0,.059,.043,2.59,.024);
    for(const j of [-1,1])slab.box(bronze,-s*(w-.04),j*1.172,.059,.043,.246,.024);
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
  yield;
  const mirror=silvered(leaves,w);
  yield;
  const beam=new T.PointLight(0x71bfff,1.2,8);
  beam.position.set(-.45,cy+.32,-.82);
  root.add(beam);
  const flecks=new Batch(true),rng=random(634);
  for(let i=0;i<270;i++){
    const x=rng()-.5,y=rng()*1.64;
    const r=.00063+.00137*rng();
    flecks.rock(i%3 ? 0xc2a67a : 0xeaffff,x*3,y+1.04,rng()*1.8-.6,r,r*1.18,r);
  }
  const dust=flecks.mesh(root,lit,false);
  function update(t,camera,side,[phase,wind],sight,dt,age){
    const world=side<0,self=side>0;
    const lift=smooth(6.44,9.27,t),k=smooth(8,10.03,t);
    const drift=smooth(9.06,13.56,t),dark=self ? k : 0;
    const gap=world ? 1.62 : self ? 0 : .13;
    const opening=T.MathUtils.lerp(.39,gap,k);
    for(const {s,sash} of leaves) sash.rotation.y=-s*opening;
    outside.visible=opening>.002;
    if(outside.visible)stars(t,phase,wind);
    mirror.update(age,self?smooth(9.52,12.45,t):0,opening,sight,dt);
    dust.position.x=.16*wind*Math.sin(t*.89);
    dust.position.y=.083*Math.cos(t*.84);
    dust.visible=!self || k<.94;
    beam.intensity=1.26+(world ? 3.55 : self ? -1.15 : .83)*k;
    const focus=V(0,1.54-.31*smooth(1.33,4.17,t),.5);
    if(world || self){
      camera.position.lerp(V(-.19,cy-.27,1.52),lift)
        .lerp(world ? V(.26,cy+.22,-4.33) : V(.12,cy+.07,-.46),drift);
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
  }
  return {...mirror,update};
}
