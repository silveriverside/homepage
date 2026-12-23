import * as T from 'three';
import { V, TAU, Batch, smooth, random, haloTexture, lamp } from './geometry.js';
import { wolf } from './chapel.js';
import { coins } from './coins.js';
import { outlook } from './outlook.js';

const brass=0xe4a84e, dark=0x20151d, oak=0x824426, edge=0xc08049, paper=0xfee5af;
const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide});
material.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 grain;\n'+shader.vertexShader.replace(
    '#include <begin_vertex>','#include <begin_vertex>\n grain=position;');
  shader.fragmentShader='varying vec3 grain;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    vec2 uvWood=grain.xy+vec2(grain.z*.42,grain.z*.83);
    float vein=uvWood.y+sin(3.*uvWood.x+uvWood.y)*.009+sin(15.*uvWood.x)*.001;
    float dust=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00583))));
    diffuseColor.rgb*=.9+.054*sin(284.*vein)+.041*sin(121.*vein)+.11*dust;
  `);
};
const lit=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
const circle=(r,w)=>new T.TorusGeometry(r,w,8,64);

function childhood(root,map) {
  const room=new Batch(),light=new Batch();
  const door=new T.Group(),leaf=new Batch();
  for(const s of [-1,1]) {
    room.box(0x251932,s*3.9,2.1,-2,4.6,9,.45);
    room.box(0x674056,s*1.67,2.2,-1.68,.22,4.6,.32);
    light.box(0x95543e,s*1.58,2.2,-1.51,.019,4.41,.022);
    for(let i=0;i<13;i++) {
      const z=i*.51-1.4, y=.024-i*.12;
      room.box(0x482446,0,y,z,3.25,.16,.53);
      light.box(0x754959,0,y+.093,z+.23,3.21,.008,.029);
      if(i%2===0) {
        room.box(oak,s*1.6,y+.62,z,.092,1.19,.09);
        light.rock(0xb67148,s*1.6,y+1.26,z,.064,.064,.064);
      }
    }
    room.beam(brass,V(s*1.6,1.26,-1.44),V(s*1.6,-.25,5.2),.067);
  }
  room.box(0x241628,0,6.23,-2,3.8,3.72,.48);
  light.box(0x865641,0,4.37,-1.64,3.44,.089,.13);
  light.box(0x37132d,0,2,-4.47,6,6,.08);
  door.position.set(-1.58,0,-1.72);
  leaf.box(0x512d31,1.55,2.2,0,3.11,4.44,.18);
  for(const x of [.21,1.58,2.91]) leaf.box(brass,x,2.16,.107,.046,4.14,.048);
  for(const y of [.26,1.33,4.2]) leaf.box(brass,1.55,y,.112,2.76,.043,.049);
  leaf.rock(brass,2.67,1.71,.19,.13,.117,.114);
  leaf.mesh(door,material,false);
  room.mesh(root,material,false);
  light.mesh(root,lit,false);
  const strip=new T.Mesh(new T.PlaneGeometry(.039,4.3),new T.MeshBasicMaterial({color:0xffbd5a}));
  strip.position.set(1.54,2.2,-1.78);
  const guide=lamp(root,map,V(1.55,1.8,-1.5),3.26,.5);
  const animal=new T.Group();
  animal.position.set(0,0,28.29);
  const move=wolf(animal,map);
  root.add(door,strip,animal);
  return (t,camera)=>{
    const k=smooth(1.31,3.69,t), dive=smooth(3.45,5.03,t);
    move(7.31+k*.43,false);
    door.rotation.y=1.43*k;
    guide.material.opacity=.72*(1-k);
    strip.visible=k<.81;
    camera.position.set(-.14+.51*dive,1.27+k*.46,5.51-4.73*k-3.04*dive);
    camera.lookAt(.48*dive,1.96,-3.1);
    camera.fov=46-21*dive;
  };
}

function study(root,map,rng) {
  const room=new Batch(), details=new Batch();
  for(let i=0;i<8;i++) {
    const y=i*.62+.4;
    room.box(0x35202a,0,y,-2.64,11,.62,.24);
    room.box(oak,0,y-.26,-2.36,11,.09,.59);
    room.box(brass,0,y-.236,-2.04,11,.018,.014);
    let x=-5;
    while(x<5) {
      const w=.053+rng()*.132,h=.271+rng()*.238;
      const c=[0x446060,0xb0442a,0x784535,0x442637,0x204356,0x896331][Math.floor(rng()*6)];
      room.box(c,x+w*.5,y-.2+h*.5,-2.37,w-.01,h,.38);
      for(const f of [.22,.84]) room.box(brass,x+w*.5,y-.2+h*f,-2.174,w-.014,.014,.015);
      x+=w;
    }
  }
  for(let i=-3;i<=3;i++) room.box(oak,i*1.58,2.58,-2.17,.088,5.18,.54);
  for(const x of [-2.68,-2.13]) room.beam(edge,V(x,0,-.78),V(x,4.22,-2.03),.087,.1);
  for(let i=0;i<12;i++) room.box(edge,-2.41,.17+i*.34,-.84-i*.101,.62,.076,.083);

  // 灯下摊开的书，书脊与纸页可分辨。
  for(const s of [-1,1]) {
    room.box(0x56231e,s*.49,1.09,.46,1.01,.085,1.22,s*.059);
    for(let j=0;j<8;j++) room.box(paper,s*.48,1.134+j*.013,.46,.94,.012,1.15,s*.064);
    for(let j=0;j<11;j++) {
      const len=.51+rng()*.21;
      room.box(0xb6986b,s*.472,1.272,.098+j*.074,len,.006,.01,s*.064);
    }
  }
  for(let j=0;j<6;j++) {
    const w=.78+rng()*.27;
    const angle=rng()*.32;
    room.box(paper,-1.71,1.11+j*.137,.19,w,.112,.62,0,angle);
    for(const s of [-1,1]) room.box(j%2 ? dark : 0x265852,-1.71,1.11+j*.137+s*.057,.19,w+.034,.022,.66,0,angle);
  }
  const leaf=new T.Group();
  const page=new T.Mesh(new T.BoxGeometry(.936,.015,1.147),new T.MeshStandardMaterial({color:paper,roughness:.91}));
  page.position.x=.468;
  leaf.position.set(0,1.273,.46);
  leaf.add(page);
  const envelope=new T.Group(),letter=new Batch();
  letter.box(0xeecea1,0,0,0,.52,.013,.34);
  for(const s of [-1,1]) letter.beam(0xce9253,V(.252*s,.009,-.17),V(0,.009,.02),.005);
  letter.rock(0x922820,0,.028,.026,.043,.014,.043);
  letter.mesh(envelope,material,false);
  root.add(leaf,envelope);
  room.beam(brass,V(1.24,1.03,-.4),V(1.24,1.17,-.4),.31);
  room.beam(brass,V(1.24,1.18,-.4),V(1.49,2.32,-.4),.054);
  room.beam(brass,V(1.49,2.32,-.4),V(.92,2.6,-.28),.047);
  room.add(new T.CylinderGeometry(.19,.53,.48,32,1,true),0x24645b,V(.93,2.49,-.27),V(1,1,1));
  details.add(new T.SphereGeometry(.205,24,16),0xffeaa9,V(.93,2.27,-.27),V(1,1,1));
  for(const y of [2.25,2.73]) {
    const r=y>2.5 ? .203 : .54;
    room.add(circle(r,.019),brass,V(.93,y,-.27),V(1,1,1),
      new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2));
  }
  room.mesh(root,material,false); details.mesh(root,lit,false);
  lamp(root,map,V(.93,2.27,-.043),2.31,.78);
  const light=new T.PointLight(0xffb45e,5.31,5.7);
  light.position.set(.93,2.19,-.27);
  root.add(light);
  return (t,camera)=>{
    const k=smooth(0,1.83,t),open=smooth(2.31,4.22,t),close=smooth(4.21,6.21,t);
    camera.position.set(.93,2.145,.94).lerp(V(0,2.43,4.13),k).lerp(V(.11,2.53,1.93),close);
    camera.lookAt(V(.93,2.29,-.27).lerp(V(0,1.76,.2),k).lerp(V(.14,1.2,.56),close));
    camera.fov=42;
    leaf.rotation.z=.11+open*2.93;
    envelope.visible=open>.23;
    const f=smooth(2.83,4.07,t);
    envelope.position.set(.49-f*.27,1.32+.24*Math.sin(f*Math.PI),.19+f*.39);
    envelope.rotation.y=-.31*f;
  };
}

function cabinet(root,map,rng) {
  const segment=new Batch(), litLines=new Batch(), box=new Batch();
  for(let j=0;j<6;j++) for(let i=-5;i<=5;i++){
    const x=i*.87,y=1.22+j*.53;
    if(i===0 && j===1) continue;
    segment.box(rng()>.41 ? 0x6b3426 : 0x823f29,x,y,-1.68,.84,.49,.87,0,0,.51);
    segment.box(0x341e1d,x,y-.011,-1.22,.69,.36,.063);
    segment.box(oak,x,y,-1.18,.64,.31,.046);
    segment.box(brass,x,y,-1.14,.23,.094,.044);
    segment.rock(edge,x,y,-1.06,.071,.062,.062,i);
  }
  segment.box(dark,0,2.54,-2.21,10,4.1,.12);
  box.box(oak,0,1.74,0,.86,.5,.16);
  box.box(brass,0,1.74,.111,.28,.131,.061);
  box.add(circle(.07,.014),brass,V(0,1.69,.178),V(1,1,1));
  box.box(oak,0,1.51,-.51,.84,.081,.99);
  for(const s of [-1,1]) box.box(oak,s*.39,1.69,-.51,.057,.33,1.07);
  const drawer=new T.Group();
  box.mesh(drawer,material,false);
  root.add(drawer);
  const ring=new T.Group();
  const orbits=new Batch();
  for(let i=0;i<4;i++){
    const r=.66+i*.056;
    orbits.add(circle(r,.013),brass,V(),V(1,1,1),new T.Quaternion().setFromEuler(new T.Euler(i*.58,i*.77,.4)));
  }
  for(let j=0;j<48;j++){
    const a=TAU*j/48;
    orbits.beam(brass,V(.69*Math.cos(a),.69*Math.sin(a),0),V(.79*Math.cos(a),.79*Math.sin(a),0),.005);
  }
  orbits.mesh(ring,material,false);
  ring.position.set(-1.51,1.91,.33);
  root.add(ring);
  litLines.rock(0xffcb69,-1.51,1.91,.33,.134,.134,.134);
  lamp(root,map,V(-1.51,1.91,.5),1.74,.93);
  const lantern=new T.PointLight(0xffb952,3.1,5);
  lantern.position.set(-1.26,2,.73);
  root.add(lantern);
  const marble=new T.Mesh(new T.SphereGeometry(.238,36,16),new T.MeshStandardMaterial({
    roughness:.17,color:0x1a7f89,emissive:0x075c64,metalness:.16
  }));
  root.add(marble);
  const shine=lamp(root,map,V(),1.32,.71,0x76eeff);
  const q=new T.Quaternion().setFromEuler(new T.Euler(Math.PI/2,0,0));
  for(let i=0;i<4;i++) segment.add(circle(.41+i*.083,.012),brass,V(1.39,1.056,.37),V(1,1,1),q);
  for(let i=0;i<24;i++){
    const a=i*TAU/24;
    segment.beam(brass,V(1.39+.411*Math.sin(a),1.056,.37+.411*Math.cos(a)),V(1.39+.68*Math.sin(a),1.056,.37+.68*Math.cos(a)),.012);
  }
  segment.mesh(root,material,false);
  litLines.mesh(root,lit,false);
  return (t,camera)=>{
    const k=smooth(.88,2.68,t),flight=smooth(2.04,4.04,t);
    ring.rotation.set(.4,t*.37,1.18);
    drawer.position.z=-1.16+k*1.18;
    marble.position.set(.05,1.81+flight*.68,-1.48+k*1.17+flight*.67);
    shine.position.copy(marble.position).z+=.193;
    shine.material.opacity=.55*flight;
    camera.position.set(.41,2.8,4.03).lerp(V(.25,2.44,1.56),smooth(3.55,5.38,t));
    camera.lookAt(0,1.94+flight*.42,0);
    camera.fov=46;
  };
}

function theatre(root,map,rng) {
  const props=new Batch(),bulbs=new Batch();
  const curtain=new T.Group(),drape=new Batch();
  for (const s of [-1,1]) {
    for(let j=0;j<26;j++) {
      const x=s*(1.55+j*.108),z=-1.57+.11*Math.sin(j*1.96);
      drape.box(j%3===0 ? 0x512139 : 0x94323f,x,2.61,z,.116,5.22,.31);
    }
    for(let j=0;j<11;j++) {
      const y=.38+j*.39;
      bulbs.rock(0xffc765,s*1.48,y,-1.14,.033,.033,.041);
    }
  }
  drape.mesh(curtain,material,false);
  root.add(curtain);
  props.box(dark,0,2.49,-2.14,10,5,.28);
  props.box(brass,0,2.56,-1.64,3.08,2.96,.13);
  for(let j=0;j<7;j++) {
    props.box(brass,-1.86+.088*j,1.46,.587,.028,.24,.012);
  }
  props.add(circle(.086,.013),brass,V(-1.31,1.48,.598),V(1,1,1));
  const film=new T.Mesh(new T.PlaneGeometry(2.96,2.82),new T.ShaderMaterial({
    uniforms:{time:{value:0}},
    vertexShader:`varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;
      uniform float time;
      void main(){
        vec2 p=v-vec2(.5,.58);
        float a=length(p);
        vec3 c=mix(vec3(.02,.03,.11),vec3(.91,.27,.084),exp(-abs(p.y+.08)*4.7));
        c+=vec3(1.,.64,.244)*(1.-smoothstep(.178,.18,a));
        if(p.y<-.08) {
          float wave=sin(156.*p.y+sin(p.x*16.+time)+time*1.6);
          c=vec3(.012,.067,.094)+vec3(.85,.34,.16)*exp(-abs(p.x+wave*.028)*7.)*max(0.,wave);
        }
        c*=.91+.073*cos(417.*p.y);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  film.position.set(0,2.54,-1.55);
  root.add(film);
  const reels=[];
  for(let i=0;i<2;i++){
    const r=new T.Group(),spokes=new Batch();
    for(const radius of [.09,.33,.364]) spokes.add(circle(radius,.022),brass,V(),V(1,1,1));
    for(let j=0;j<6;j++){
      const a=TAU*j/6;
      spokes.beam(edge,V(),V(.34*Math.cos(a),.34*Math.sin(a),0),.037);
    }
    spokes.mesh(r,material,false);
    r.position.set(-1.98+i*.78,2.09,.2);
    root.add(r);
    reels.push(r);
  }
  props.box(dark,-1.56,1.48,.2,1.12,.74,.73);
  props.box(oak,-1.56,1.49,.55,.92,.53,.061);
  props.beam(brass,V(-1.16,1.54,.25),V(-.71,1.54,.25),.23);
  bulbs.rock(0xffeaa1,-.71,1.54,.25,.068,.16,.16);
  lamp(root,map,V(-.66,1.54,.27),1.91,.74);
  const glow=new T.PointLight(0xffa955,3.4,4.5);
  glow.position.set(-.63,1.63,.92);
  root.add(glow);
  const keys=new Batch();
  for(let i=0;i<28;i++){
    const x=i*.066+.48;
    keys.box(paper,x,1.21,.39,.062,.082,.54);
    if(![2,6].includes(i%7)) keys.box(dark,x+.034,1.274,.27,.04,.077,.314);
  }
  keys.box(0x241722,1.39,1.107,.37,2,.14,.78);
  keys.box(dark,1.39,1.34,-.045,2,.56,.18);
  keys.mesh(root,material,false);
  for(let i=0;i<21;i++){
    const a=TAU*i/21, r=rng()*.141;
    props.rock(0xb72340,1.91+r*Math.cos(a),1.68,Math.sin(a)*r,.08,.071,.073,i);
  }
  props.mesh(root,material,false);
  bulbs.mesh(root,lit,false);
  return (t,camera)=>{
    for(const reel of reels) reel.rotation.z=t*1.18;
    film.material.uniforms.time.value=t;
    camera.position.set(-.23,1.76,4.36).lerp(V(.18,2.39,3.08),smooth(1,7,t));
    camera.lookAt(0,2.03,0);
    camera.fov=47;
  };
}

const stages=['dark','study','cabinet','film','coin'];
const times=[0,5,11.2,16.6,24,37.8];
export const duration=times.at(-1);
// 桌沿里一行浅浅的烫金，随俯身才能读到，镜头抬起时离开画面。
function inscription(root){
  const face=document.createElement('canvas');
  face.width=768;
  face.height=128;
  const c=face.getContext('2d');
  c.textAlign='center';
  c.font='64px KaiTi,STKaiti,serif';
  for(const [i,ch] of [...'风还没停'].entries()){
    c.fillStyle='#311a13';c.fillText(ch,217+i*111,86);
    c.fillStyle='#d79d63';c.fillText(ch,217+i*111,90);
  }
  for(const x of [62,700]) {
    c.fillRect(x-38,67,76,2);
    c.fillRect(x-5,63,10,10);
  }
  const map=new T.CanvasTexture(face);
  map.colorSpace=T.SRGBColorSpace;
  const leaf=new T.Mesh(new T.PlaneGeometry(.93,.155),new T.MeshBasicMaterial({
    map,transparent:true,depthWrite:false,opacity:.88
  }));
  leaf.rotation.x=-Math.PI/2;
  leaf.position.set(0,1.031,1.106);
  root.add(leaf);
}

export function rooms(camera,canvas,stroke,pick) {
  const scene=new T.Scene(),rng=random(761),map=haloTexture();
  const ambient=new T.HemisphereLight(0xffe9cf,0x86778a,1.17);
  const sun=new T.DirectionalLight(0xffcd8a,1.46);
  sun.position.set(-2,5,4);
  const groups=stages.map(()=>new T.Group());
  scene.background=new T.Color(0x0b0b18);
  scene.add(...groups,sun,ambient);
  const table=new Batch();
  for(let j=0;j<13;j++) table.box(j%2 ? 0x6c3824 : 0x773820,0,.944,1.47-.236*j,8,.165,.234);
  for(const s of [-1,1]) table.box(edge,2.64*s,.46,-.41,.18,.93,.18);
  table.box(edge,0,.89,1.64,8,.22,.09);
  table.box(brass,0,.93,1.695,8,.026,.016);
  const desk=table.mesh(scene,material,false);
  const coinsInRoom=coins(groups[4]);
  const beyond=outlook(groups[4],map,material,lit);
  inscription(groups[4]);
  const glow=new T.PointLight(0xffbd64,4.21,6);
  glow.position.set(1.68,2.43,1.11);
  groups[4].add(glow);
  const motifs=new Batch();
  for(const r of [1.12,1.14,1.32]) motifs.add(circle(r,.009),brass,V(0,1.033,.331),V(1,1,1),
    new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI/2));
  motifs.mesh(groups[4],material,false);
  let side=0;
  const setup=[childhood(groups[0],map),study(groups[1],map,rng),
    cabinet(groups[2],map,rng),theatre(groups[3],map,rng),
    t=>{
      const bearing=stroke.bearings();
      side=coinsInRoom.update(t,bearing,pick);
      const k=smooth(1.33,4.17,t);
      camera.position.set(0,2.23,3.64).lerp(V(.08,2.41,2.51),k);
      camera.fov=42;
      const light=beyond(t,camera,side,bearing);
      glow.intensity=4.21*light;
      ambient.intensity*=light;
      sun.intensity*=light;
    }];
  const flash=document.querySelector('#flash');
  function update(time,short) {
    const index=stages.findLastIndex((_,i)=>time>=times[i]);
    const t=time-times[index];
    for(let i=0;i<groups.length;i++) groups[i].visible=index===i;
    desk.visible=index!==0;
    ambient.intensity=index===0 ? .29 : .94;
    sun.intensity=index===0 ? .37 : 1.42;
    setup[index](t,camera);
    const frame=Math.min(index===4 ? 2.23 : 1.58,Math.max(1,1.22/camera.aspect));
    const vista=index===4 && side<0 ? smooth(6.44,10,t) : 0;
    camera.fov*=1+(frame-1)*(1-.77*vista);
    camera.updateProjectionMatrix();
    const blend=smooth(times[index+1]-.39,times[index+1],time);
    const color=['#120e1d',short ? '#221420' : '#ffb552','#362421','#092636','#221420','#141226'];
    flash.style.background=color[index+(blend>0?1:0)];
    flash.style.opacity=Math.max(1-smooth(0,.49,t),blend);
    const after=time>=30.44;
    canvas.dataset.view=after ? 'outlook' : stages[index];
    canvas.dataset.fate=after ? (side<0 ? 'world' : side>0 ? 'self' : 'edge') : '';
    canvas.dataset.bearing=stroke.bearings().join(',');
    canvas.dataset.side=side;
    return scene;
  }
  return {
    update,
    side:()=>side,
    landed:()=>24+coinsInRoom.landed(),
    reset:()=>{side=0;coinsInRoom.reset();},
    touch(time,ray){
      const hits=(x,y,z,w,h,d)=>ray.intersectsBox(new T.Box3().setFromCenterAndSize(V(x,y,z),V(w,h,d)));
      if(time<5) return hits(0,2.2,-1.72,3.16,4.44,.32);
      if(time<11.2) return hits(0,1.2,.46,2,.37,1.22);
      if(time<16.6) {
        const t=time-11.2,k=smooth(.88,2.68,t),f=smooth(2.04,4.04,t);
        return hits(0,1.74,-1.16+k*1.18,.86,.5,.38) ||
          (f>0 && ray.intersectsSphere(new T.Sphere(V(.05,1.81+f*.68,-1.48+k*1.17+f*.67),.245)));
      }
      if(time<24) return time>=17.54 && time<=23.83 && hits(0,2.54,-1.55,2.96,2.82,.04);
      return coinsInRoom.touch(time-times[4],ray);
    },
    next:t=>times.find(v=>v>t+.12) ?? duration
  };
}
