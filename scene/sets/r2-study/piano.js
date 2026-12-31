// 一朵茶花在键盘右端。花瓣是有瓣脊、卷边的曲面，落到黑键上会比白键早停。
// 用同一个音高计算实际触键、银幕涟漪的位置和琴槌抬起的位置。
import * as T from 'three';
import { V, Batch, TAU, random, smooth } from '../../lib/geometry.js';
import { patina, contact, disc } from './projector.js';

const dark=0x21131c,wine=0x54242b,honey=0xbc8b58;
const X=.934, Y=1.197, Z=.484, step=.089;
const notes=[0,2,4,5,7,9,11];
const pitchFor=i=>notes[i%7]+Math.floor(i/7)*12;

function ivories(black){
  const m=new T.MeshStandardMaterial({color:black?0x201824:0xffedc9,roughness:black?.25:.42});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 loc;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      loc=position;
    `);
    shader.fragmentShader='varying vec3 loc;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float fibre=sin(242.*loc.x+25.*loc.y+sin(50.*loc.z+7.*sin(18.*loc.x)));
      float grain=fract(sin(dot(floor(loc.xy*2413.),vec2(31.17,11.89)))*6761.);
      float end=smoothstep(.021,.37,abs(loc.y));
      diffuseColor.rgb*=.93+.018*fibre+.073*grain;
      diffuseColor.rgb*=.67+.32*smoothstep(-.295,.168,loc.y);
      diffuseColor.rgb+=vec3(.014,.011,.008)*end;
    `);
  };
  return m;
}
function keycap(w,l,h,bevel) {
  const shape=new T.Shape();
  shape.moveTo(-w/2,-l/2);shape.lineTo(w/2,-l/2);shape.lineTo(w/2,l/2);shape.lineTo(-w/2,l/2);shape.closePath();
  const geo=new T.ExtrudeGeometry(shape,{
    depth:h,bevelThickness:bevel,bevelSize:bevel,bevelSegments:2,curveSegments:1
  });
  geo.translate(0,0,-h/2);
  return geo;
}

function petalGeometry(l,w,cup) {
  const mesh=new T.PlaneGeometry(1,1,11,14);
  const attr=mesh.attributes.position;
  for(let j=0;j<=14;j++)for(let i=0;i<=11;i++){
    const u=i/11*2-1,v=j/14,k=w*Math.pow(.011+Math.sin(Math.PI*(v**1.52)),.49);
    const side=k*u*(1+.103*Math.sin(v*12.9+u*1.45));
    const lip=.0033*Math.cos(u*6.+.15*Math.cos(u*17.))*smooth(.74,.96,v);
    const h=cup*(1-Math.cos(v*1.64))+.023*u*u*v+.0023*Math.sin(u*12.)*v;
    attr.setXYZ(j*12+i,side,h+lip,l*v+.005*Math.cos(u*3.7)*v);
  }
  attr.needsUpdate=true;mesh.computeVertexNormals();
  return mesh;
}
function velvet(){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`varying vec2 p;varying vec3 N;
      void main(){p=uv;N=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;varying vec3 N;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        float d=max(.0,dot(n,normalize(vec3(-.6,.91,.22))));
        float l=1.-p.y;
        float a=(p.x-.5)*l;
        float fibre=.5+.5*cos(a*154.+2.3*sin(l*1.71+a*5.));
        float rim=pow(abs(n.x),3.);
        vec3 c=mix(vec3(.083,.003,.018),vec3(.73,.038,.065),l*(.52+.59*d));
        c+=vec3(.29,.063,.032)*rim*l;
        c+=vec3(.34,.087,.061)*smoothstep(.93,1.,l);
        c*=.91+.12*fibre;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
}

export function pianoforte(root,wood,lit){
  const body=new T.Group(),paints=new Batch(),metal=new Batch(),darkMetal=patina();
  const bottom=1.028;
  root.add(body);body.position.set(X,Y,Z);
  const cap=keycap(step-.009,.542,.061,.0036),sharp=keycap(.037,.311,.057,.006);
  const ivory=ivories(false),ebony=ivories(true);
  const keys=[],targets=[];
  function makeKey(i,pitch,black){
    const part=new T.Group();
    const x=(i-10)*step,z=black?-.279:-.271;
    part.position.set(x,black?.066:0,z);
    body.add(part);
    const key=new T.Mesh(black?sharp:cap,black?ebony:ivory);
    key.position.z=black?.147:.271;
    key.rotation.x=-Math.PI/2;
    part.add(key);
    const k={part,m:key,x,pitch,black,hit:-12,n:i,value:0};
    key.userData.key=k;
    keys.push(k);targets.push(key);return k;
  }
  const naturals=[];
  for(let i=0;i<21;i++){
    const pitch=pitchFor(i);
    naturals.push(makeKey(i,pitch,false));
    if(i%7!==2&&i%7!==6)makeKey(i+.5,pitch+1,true);
  }
  paints.box(dark,0,-.097,-.018,2.14,.127,.804);
  paints.box(0x301e23,0,-.081,.383,2.167,.089,.036);
  paints.box(0x301c1d,0,.087,-.394,2.162,.492,.308);
  paints.box(wine,0,.224,-.239,2.084,.211,.051);
  paints.box(0x591824,0,.116,-.222,1.967,.022,.038);
  for(const z of [-.228,-.208])metal.box(honey,0,.125,z,2.06,.006,.007);
  for(const y of [-.042,-.074,-.123])metal.box(honey,0,y,.404,2.128,.004,.002);
  paints.box(0x20151b,0,.34,-.366,2.202,.047,.357);
  for(const s of [-1,1]){
    paints.box(wine,s*1.011,.003,.037,.144,.267,.633);
    metal.box(honey,s*.963,.108,.019,.01,.019,.563);
    metal.box(honey,s*1.059,.113,.019,.01,.019,.563);
    for(let k=0;k<18;k++){
      const a=TAU*k/18;
      const dx=.029*Math.sin(a),dy=.029*Math.cos(a);
      metal.box(k%2?honey:0xeab761,s*1.004+dx*.81,.091+dy*.72,.357,.012,.004,.006,a);
    }
    for(const i of [-1,1])disc(metal,honey,s*1.01,.148,.036+i*.227,.014,.035,V(0,1,0));
  }
  for(let k=0;k<37;k++){
    const a=k/36*Math.PI,x=-.92+k*.051;
    metal.box(k%3?0x986535:honey,x,.186+.039*Math.sin(a),-.211,.004,.049,.006,.25*Math.sin(5*a));
    metal.rock(0xc28441,x,.249+.047*Math.sin(a),-.211,.006,.006,.004);
  }
  for(const y of [.317,.282,.365]){
    metal.box(honey,0,y,-.18,2.145,.004,.018);
  }
  paints.box(0x382332,0,.297,-.351,2.139,.076,.329);
  const petals=[],plant=new T.Group(),flower=velvet(),rng=random(661);
  body.add(plant);plant.position.set(.761,.462,-.277);plant.rotation.x=.691;
  const pollen=new Batch();
  for(let i=0;i<73;i++){
    const a=i*2.39996,r=.032*Math.sqrt(i/73);
    const tip=V(r*Math.cos(a),.036+.034*rng(),r*Math.sin(a));
    pollen.beam(0xc05323,V(.003,.011,.002),tip,.0012);
    pollen.rock(i%2?0xffca79:0xffdd93,tip.x,tip.y,tip.z,.003,.0047,.003);
  }
  pollen.mesh(plant,lit,false);
  const banks=[petalGeometry(.082,.043,.064),petalGeometry(.115,.066,.044),petalGeometry(.135,.079,.019)];
  for(let i=0;i<27;i++){
    const ring=i<6?0:i<15?1:2;
    const a=i*2.39996;
    const face=new T.Mesh(banks[ring],flower);
    face.position.set(.02*Math.sin(a),.018-ring*.013,.02*Math.cos(a));
    face.rotation.set(-.35+ring*.211+.084*rng(),a,.08*Math.cos(a),'YXZ');
    plant.add(face);
    const loose=i>13&&i%2;
    if(loose)petals.push({face,drift:.61*rng()+.08});
  }
  for(let k=0;k<4;k++){
    const geo=petalGeometry(.109+.063*rng(),.034,.022);
    const leaf=new T.Mesh(geo,new T.MeshStandardMaterial({color:k%2?0x365548:0x294439,side:T.DoubleSide}));
    leaf.position.y=-.033;leaf.rotation.y=k*1.62+.46;
    plant.add(leaf);
  }
  paints.mesh(body,wood,false);metal.mesh(body,darkMetal,false);
  contact(body,0,bottom-Y+.003,.135,3.12,1.68,.92);
  contact(body,0,-.151,.404,2.986,.231,.53);
  contact(body,.762,.367,-.28,.59,.31,.69);
  const here=V(),orient=new T.Quaternion(),up=V(0,1,0);
  let age=0,count=0,when=-9,previous=null,dropped=-10,loose=false;
  function play(k){
    if(!k || k===previous&&age-when<.104)return;
    previous=k;when=age;k.hit=age;count++;
    onHit?.(k.n,k.pitch);
  }
  let onHit;
  const bounds=new T.Sphere();
  function hit(ray,drag) {
    const now=ray.intersectObjects(targets,false)[0]?.object?.userData.key;
    if(now){play(now);return 'key';}
    if(!drag){
      plant.getWorldPosition(bounds.center);
      bounds.radius=.214;
      if(ray.ray.intersectsSphere(bounds)) {drop();return 'flower';}
    }
  }
  function drop() {
    if(loose)return;
    dropped=age;loose=true;
    for(let i=0;i<petals.length;i++){
      const petal=petals[i],m=petal.face;
      body.attach(m);
      petal.at=m.position.clone();
      petal.q=m.quaternion.clone();
      const x=.864-petal.drift-.031*i;
      const z=.166-.291*(i/6);
      const b=keys.find(k=>k.black&&z<.021&&Math.abs(k.x-x)<.024);
      const receiver=b??naturals[T.MathUtils.clamp(Math.round(x/step)+10,0,20)];
      petal.end=V(x,receiver.black?.109:.044,z);
      petal.rest=new T.Quaternion().setFromEuler(new T.Euler(.028,-.63-i*.35,.05*Math.sin(i)));
      const shade=contact(body,x,petal.end.y-.004,z,.174,.123,.65);
      shade.visible=false;petal.shade=shade;
      petal.key=receiver;
    }
  }
  function update(elapsed,wind,swell) {
    age=elapsed;
    body.position.x=X+.071*swell;
    // 震动由低音端传到高音端，落下的花瓣在琴键上随手指微动。
    plant.rotation.z=.15*swell+.041*Math.sin(age*1.23);
    for(const k of keys){
      const x=age-k.hit;
      k.value=smooth(0,.055,x)*(1-smooth(.092,.41,x));
      k.part.rotation.x=(k.black?.085:.065)*k.value;
    }
    for(let i=0;i<petals.length&&loose;i++){
      const p=petals[i],m=p.face,local=age-dropped-.21*i;
      const u=T.MathUtils.clamp(local/(1.41+.59*p.drift),0,1);
      const v=smooth(0,1,u);
      if(u<=0)continue;
      const flutter=u*u;
      p.shade.visible=u>.81;
      p.shade.material.uniforms.density.value=smooth(.81,1,u)*.51;
      const sway=Math.sin(u*Math.PI);
      m.position.lerpVectors(p.at,p.end,v);
      m.position.y=T.MathUtils.lerp(p.at.y,p.end.y-(p.end.z+.272)*p.key.part.rotation.x,flutter);
      p.shade.position.y=p.end.y-(p.end.z+.272)*p.key.part.rotation.x-.004;
      m.position.x+=sway*(.071*Math.cos(11*u+i)-.16*wind);
      m.position.y+=sway*.047*Math.sin(u*6+i);
      m.position.z+=sway*.071*Math.sin(12*u+i*.26);
      m.scale.setScalar(1.-.27*v);
      m.quaternion.slerpQuaternions(p.q,p.rest,v);
      orient.setFromAxisAngle(up,TAU*u);
      m.quaternion.premultiply(orient);
      m.rotateZ(sway*.73*Math.sin(i+u*14));
    }
  }
  function project(camera,o){
    o.getWorldPosition(here);
    return here.project(camera).toArray();
  }
  return {
    hit,update,drop,bind:fn=>{onHit=fn;},
    play:i=>play(naturals[i]),count:()=>count,pitch:()=>previous?.pitch??0,
    state:camera=>({key:project(camera,naturals[10].m),sharp:project(camera,keys[1].m),flower:project(camera,plant),
      fallen:loose?petals.filter((p,i)=>age-dropped>=.21*i+1.41+.59*p.drift).length:0,
      pitch:previous?.pitch??null,pressed:previous?.value??0})
  };
}
