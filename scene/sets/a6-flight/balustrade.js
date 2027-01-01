// 濠梁近侧。两句原文锲在同一根扶手上，靠近时铜粉发亮。
// 近处先跟随视线从木栏上方探出，只在能看清时允许选。两个原生按钮与投影逐帧重合。
import * as T from 'three';
import { V, Batch, random } from '../../lib/geometry.js';

const boards=[
  ['zhuang','庄子','鲦鱼出游从容，是鱼之乐也。'],
  ['hui','惠子','子非鱼，安知鱼之乐？']
];
function engraving(name,speaker,words,narrow=false){
  const c=document.createElement('canvas');
  c.width=narrow?779:1240;c.height=narrow?281:204;
  const g=c.getContext('2d');
  g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);
  g.fillStyle='#ab0000';
  g.strokeStyle='#bb0000';g.lineWidth=3;
  const u=name==='zhuang';
  g.save();g.translate(narrow?85:99,narrow?142:102);
  g.rotate(-.081);
  g.beginPath();
  g.moveTo(-47,-64);g.lineTo(46,-66);g.lineTo(49,66);g.lineTo(-45,68);g.closePath();g.stroke();
  g.lineWidth=1.4;g.strokeRect(-41,-59,82,120);
  g.textBaseline='middle';g.textAlign='center';
  g.fillStyle='#ff0000';
  g.font='bold 51px KaiTi, STKaiti, "Songti SC", serif';
  g.fillText(speaker[0],1,-24);g.fillText(speaker[1],1,26);
  g.restore();
  const glyph=[...words];
  const step=narrow?(u?88:95):(u?76:84);
  const start=narrow?169:(u?187:247);
  g.fillStyle='#00ff00';g.textBaseline='middle';
  g.font=(narrow?'82':'71')+'px KaiTi, STKaiti, "Songti SC", SimSun, serif';
  const rng=random(1995);
  for(let i=0;i<glyph.length;i++){
    g.save();
    const second=narrow&&(i>=(u?7:4));
    g.translate(start+(second?i-(u?7:4):i)*step,(narrow?(second?194:84):102)+rng()*6-3.);
    g.rotate(rng()*.029-.014);
    g.fillText(glyph[i],0,0);
    g.restore();
  }
  // 两侧只有一根浅刻的线。摸到以后线条从指下走向句尾。
  g.strokeStyle='#0000ff';g.lineWidth=3;
  g.beginPath();g.moveTo(164,c.height-38);g.quadraticCurveTo(c.width*.5,c.height-33,c.width-59,c.height-41);g.stroke();
  const map=new T.CanvasTexture(c);
  map.anisotropy=8;
  return map;
}
const railVertex=`precision highp float;
in vec3 position,color,normal;
uniform mat4 projectionMatrix,modelViewMatrix;
out vec3 loc,rgb,n;
void main(){
  rgb=color;loc=position;n=normal;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;
const namesVertex=`precision highp float;
in vec3 position;
in vec2 uv;
uniform mat4 modelViewMatrix,projectionMatrix;
out vec2 v;
out vec3 loc,rgb,n;
void main(){
  v=uv;
  loc=vec3(position.x,position.y,0.);
  n=vec3(0.,0.,1.);rgb=vec3(.18,.056,.021);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`;

const railPaint=`precision highp float;
in vec3 loc,rgb,n;
uniform float t,look;
#ifdef NAMES
  in vec2 v;
  uniform sampler2D inscription;
  uniform float speaking,glow,chosen;
#endif
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
float pin(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float ink(vec2 p){
  vec2 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(pin(a),pin(a+vec2(1.,0.)),f.x),mix(pin(a+vec2(0.,1.)),pin(a+1.),f.x),f.y);
}
void main(){
  vec2 q=vec2(loc.x*5.8+loc.z*1.18,loc.y*22.3+loc.z*8.);
  #ifdef NAMES
    q=v*vec2(8.,4.)+speaking*5.;
  #endif
  float f=ink(q*.71);float a=ink(q*vec2(1.61,3.45)+f*1.63);
  float h=ink(q*vec2(6.7,14.12)+a*.71);
  float knot=length((q-vec2(1.31,-.69))*vec2(.74,.91));
  float ring=sin(32.*knot+4.2*sin(1.81*q.x+2.16*q.y)+a)*exp(-1.42*knot);
  float grain=(.24+.71*f+.38*a+.22*h+.19*ring);
  float light=.63+.21*dot(normalize(n),vec3(-.52,.73,.44));
  float salt=pin(floor(q*vec2(144.,73.)));
  vec3 c=rgb*light*grain*(.78+.27*h+.05*salt);
  float lit=sin(t*.626+.86*q.x+look*.67)+.7*cos(q.y*.79-q.x*.54-t*.71);
  c+=vec3(.079,.031,.008)*pow(.5+.289*lit,4.);
  #ifdef NAMES
    float opening=smoothstep(.16,.98,glow);
    float rim=pow(max(0.,1.-abs(v.y-.5)*2.),2.);
    float burn=pow(max(0.,1.-abs(v.x-.5)*1.92),2.);
    float worn=ink(141.*v+21.*a);
    c*=.588+.31*rim+.11*burn;
    c*=.68;
    c+=vec3(.066,.024,.006)*opening;
    vec3 letter=texture(inscription,v).rgb;
    float stamp=letter.r;
    float shade=texture(inscription,v+vec2(.00084,.0049)).g;
    float deep=texture(inscription,v-vec2(.00162,.0122)).g;
    vec3 brass=mix(vec3(.65,.362,.126),vec3(1.31,.971,.482),.52+.31*a+.16*worn);
    c*=1.-.93*max(shade,deep);
    c=mix(c,vec3(.878,.122,.033)*(.82+.35*h),stamp);
    c=mix(c,brass*(.72+.32*opening+.52*chosen+.13*salt),letter.g);
    float w=1.-smoothstep(.03,.23,abs(v.x-fract(.168*t+.572*speaking)));
    c+=vec3(.581,.244,.061)*(w*.56+.05+opening*.95)*letter.b;
    c+=vec3(.163,.101,.036)*opening*rim*burn;
  #endif
  outColor=vec4(c,1.);
  outAux=vec4(0.,0.,0.,1.);
}`;

export function* balustrade(ctx,school){
  const group=new T.Group(),marks=[];
  school.add(group);group.visible=false;
  const common={t:{value:0},look:{value:0}};
  const material=(vertexShader,uniforms,defines={})=>new T.RawShaderMaterial({
    glslVersion:T.GLSL3,uniforms,vertexShader,fragmentShader:railPaint,
    side:T.DoubleSide,defines
  });
  const rails=new Batch();
  // 在距相机一段固定距离处构造近景。上沿和侧板各有自己的削角、榫眼与压铜。
  for(const [y,z,h,d,c] of [[.002,0,.857,.36,0x69301e],[.417,-.106,.107,.352,0x51251a],
    [.461,-.128,.07,.349,0x99542c],[.491,-.14,.019,.31,0xdaa05c],
    [.377,.019,.016,.361,0xb37c43],[-.421,.009,.086,.347,0x4d1d16],
    [-.46,.012,.024,.364,0xa16839],[-.541,-.129,.132,.36,0x421c15]]){
    rails.box(c,0,y,z,36,h,d);
  }
  for(let k=-12;k<=12;k++){
    const x=k*1.37;
    rails.box(0x632d23,x,-1.47,-.046,.23,1.96,.381);
    rails.box(0x42221c,x,-.67,-.053,.333,.19,.389);
    rails.box(0xb27538,x,-.59,-.056,.367,.066,.411);
    for(const dir of [-1,1]){
      rails.beam(0x89492b,V(x,-.72,-.07),V(x+dir*.687,-1.282,-.07),.09,.209);
      rails.beam(0xc48d4b,V(x,-.72,.039),V(x+dir*.687,-1.282,.039),.021,.035);
    }
  }
  rails.box(0x78371e,0,0,.056,.189,1.27,.355);
  rails.box(0x4a241b,0,.61,.071,.344,.138,.409);
  rails.box(0xdb9050,0,.677,.078,.308,.083,.367);
  rails.rock(0x926735,0,.801,.051,.111,.18,.11);
  rails.mesh(group,material(railVertex,common),false);
  yield;
  for(const [id,speaker,words] of boards){
    const button=document.querySelector('#'+id);
    const map=engraving(id,speaker,words),vertical=engraving(id,speaker,words,true);
    const u={...common,inscription:{value:map},long:{value:map},short:{value:vertical},speaking:{value:id==='hui'?1:0},glow:{value:0},chosen:{value:0}};
    const mesh=new T.Mesh(new T.PlaneGeometry(1,1),material(namesVertex,u,{NAMES:1}));
    group.add(mesh);mesh.position.z=.184;
    marks.push({id,mesh,button,u});
    yield;
  }
  let rects=[],amount=0;
  const p=V(),q=V(),tip=V();
  function hide(){
    group.visible=false;rects=[];
    for(const m of marks)m.button.hidden=true;
  }
  function show(camera,rise,progress,look,clock,option){
    amount=rise;
    if(rise<=0){hide();return;}
    group.visible=true;
    common.t.value=clock;
    common.look.value=look.x;
    const width=ctx.canvas.clientWidth,height=ctx.canvas.clientHeight;
    const narrow=width<728&&height>427;
    const letters=Math.min(Math.min(419,width*.416),height*.868);
    const band=Math.min(.225,Math.max((narrow?81:61)/height,letters/height*(narrow?.435:.196)));
    const size=Math.tan(camera.fov*Math.PI/360)*2;
    const distance=2.73;
    const range=distance*size;
    const pad=Math.min(.19,Math.max(.036,69/height));
    const y=-.5+pad+.46*band-(1-rise)*(.4+band);
    group.quaternion.copy(camera.quaternion);
    group.position.copy(camera.position).add(tip.set(-look.x*.008*range,y*range,-distance).applyQuaternion(camera.quaternion));
    group.rotateX(.144+.073*look.y);group.rotateY(.024*look.x);
    group.rotateZ(-.011+.009*look.x);
    group.scale.setScalar(range*band);
    group.updateMatrixWorld(true);
    const w=Math.min((width*.424)/height,.943,letters/height);
    let i=0;
    rects=[];
    for(const m of marks){
      const {mesh,id,u,button}=m;
      const dir=i++===0?-1:1;
      mesh.scale.set(w/band,narrow?.838:.782,1.);
      u.inscription.value=(narrow?u.short:u.long).value;
      mesh.position.x=dir*((narrow?.497:.52)*w/band+(narrow?.119:.163));
      mesh.updateMatrixWorld();
      p.set(-.5,-.5,0).applyMatrix4(mesh.matrixWorld).project(camera);
      q.set(.5,.5,0).applyMatrix4(mesh.matrixWorld).project(camera);
      const x=(1+(p.x+q.x)*.5)*width/2,cy=(1-(p.y+q.y)*.5)*height/2;
      const a=Math.min(width*.47,Math.max(44,(q.x-p.x)*width/2));
      const b=Math.max(44,Math.abs(q.y-p.y)*height/2);
      rects.push([x,cy,a,b]);
      const isHot=button.matches(':hover,:focus-visible');
      const lit=option?Number(option===id):Number(isHot);
      u.glow.value=lit;u.chosen.value=option===id?1:0;
      const active=progress&&!option;
      if(!active){button.hidden=true;continue;}
      Object.assign(button.style,{
        left:(x-a/2)+'px',top:(cy-b/2)+'px',width:a+'px',height:b+'px'
      });
      button.hidden=false;
    }
  }
  return {show,hide,info:()=>({rects,rail:amount})};
}
