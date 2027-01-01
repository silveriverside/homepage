// 濠梁水声尽了，眼中的光移到案上。借枕边的圆窗做第二道瞳孔。
// 小山在窗后，朱绳、竹帘在近处。干笔顺着纸浆的方向落，在物件空间取样。
import * as T from 'three';
import { V, TAU, Batch, random, smooth } from '../../lib/geometry.js';
import { rehearse } from '../../shell/backstage.js';
import { warmLayers } from './scale-optics.js';
import { depthPass } from './meridian.js';
import { paper } from './paper.js';
import { swallowtail } from './swallowtail.js';
import { scholar } from './scholar.js';

export const sleep=20.31;
export const alight=25.31;
export const fly=27.41;
export const inside=31.64;

const vertex=`precision highp float;
in vec3 position,normal,color;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
out vec3 p,q,brush,grain;
void main(){
  p=(modelMatrix*vec4(position,1.)).xyz;
  q=position;
  brush=color;
  grain=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

const paintPaper=`precision highp float;
in vec3 p,q,brush,grain;
uniform float time,breeze,blinds;
uniform vec3 sun;
${depthPass}
float speck(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.103,.0973));p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float fleck(vec2 at){
  vec2 k=floor(at),f=fract(at);
  f=f*f*(3.-2.*f);
  return mix(mix(speck(k),speck(k+vec2(1.,0.)),f.x),mix(speck(k+vec2(0.,1.)),speck(k+1.),f.x),f.y);
}
void main(){
  vec2 uv=q.xy+.43*q.z;
  float d=fleck(uv*vec2(4.,3.6));
  vec2 weave=uv*vec2(43.,181.)+d*3.7;
  float size=fwidth(weave.y);
  float grainA=mix(fleck(weave+fleck(uv*17.)),.5,smoothstep(.4,1.8,size));
  float tooth=speck(floor(uv*339.));
  float brushDry=grainA*.41+.24*fleck(uv*32.)+.24*d+.11*tooth;
  vec3 N=normalize(grain);
  vec3 toSun=normalize(sun-p);
  float glint=.34+.41*abs(dot(N,toSun))+.19*max(0.,N.y);
  float beam=p.x+p.y*1.64+.082*sin(1.17*time+p.y*1.28)*breeze-.47*p.z;
  float stripe=smoothstep(.13,.37,abs(sin(beam*10.633-.08*d)));
  float opening=1.-smoothstep(1.75-blinds*.78,3.05-blinds*.76,abs(beam-.29));
  float light=mix(.13,.44+.56*stripe,opening);
  float outside=1.-smoothstep(-2.51,-1.55,p.z);
  float dawn=exp(-.096*dot(p.xy-sun.xy,p.xy-sun.xy));
  float underside=1.-smoothstep(-1.55,-.16,p.y);
  vec3 tone=mix(brush*vec3(.34,.49,.78)+vec3(.002,.004,.008),brush*vec3(1.47,.97,.62),glint*light);
  float bronze=smoothstep(.214,.88,brush.r)*light;
  vec3 col=tone+vec3(.11,.048,.016)*bronze;
  col+=dawn*vec3(.041,.015,.004)*max(0.,1.-underside*1.41)*light;
  col*=1.-.38*underside;
  col=mix(col,brush*vec3(.83,.79,.82)+vec3(.041,.014,.008)*dawn,outside);
  col*=.71+.57*brushDry;
  col+=vec3(.007,.004,.002)*smoothstep(.65,.83,brushDry);
  col+=vec3(.14,.067,.018)*max(0.,N.y)*.81*light;
  float sunHit=1.-smoothstep(.996,1.009,length((p.xy-sun.xy)/1.331));
  float sky=1.-smoothstep(-8.53,-7.8,p.z);
  float cloud=fleck(vec2(q.x*.51+time*.032,q.y*4.3)+d*.36);
  vec3 air=mix(vec3(.76,.283,.122),vec3(.093,.176,.222),smoothstep(.22,4.2,p.y+.42*cloud));
  air+=dawn*vec3(.451,.135,.04)+.27*cloud*vec3(.44,.258,.147);
  float ring=smoothstep(.088,.89,sin(20.1*p.y+cloud*.83));
  air=mix(air,vec3(2.19,1.18,.34)*(.941+.059*ring),sunHit);
  col=mix(col,air*(.791+.44*brushDry),sky);
  paint(col,p,1.);
}`;

// 云气、长堤和山头在帘后依次错开，照到竹叶背面的那一笔比正面暖。
function hills(root,mat,lite){
  const rng=random(98249);
  const {batch,disc,stroke,cut,finish}=paper();
  batch.box(0xbb8742,0,4,-10.61,134,54,.01);
  const edge=0xd79d4f;
  for(let k=0;k<6;k++){
    const z=-7.55+.731*k;
    const ridge=[0xba8271,0x885f56,0x526268,0x385055,0x203b48,0x162536][k];
    let level=1.316-k*.472;
    const pts=[[-21,-9],[-21,level]];
    let left=-21;
    for(let i=0;i<33;i++){
      const w=.49+rng()*1.72;
      const y=level+.59*Math.cos(left*1.48+k*6.57)+1.53*rng()**2-.84;
      const peak=left+w*.61;
      pts.push([left+w*.23,y-.511,peak-.143,y+.079,peak,y]);
      const count=lite?7:12;
      for(let n=0;n<count;n++){
        const x=peak+w*(.339*rng()-.2);
        const high=.049+.12*rng();
        batch.face(ridge,V(x-.037,y-.071,z),V(x+.05,y-.081,z),V(x,y+high,z));
        if(n%5===4)stroke(edge,z+.034,.006,[[x-.009,y+.013],[x+.064,y+.08]]);
      }
      left+=w;
      pts.push([peak+.22*w,y-.034,left,y-.198-rng()*.29]);
    }
    pts.push([left,-9]);
    cut(ridge,z,pts,.015);
    if(k<3)for(let i=0;i<13;i++){
      const x=-11+22*rng(),y=.69+2.31*rng();
      const h=.021+.15*rng(),len=.12+1.18*rng();
      disc(k===1?0xcc8157:0xe7a56d,x,y,z-.052,len,h,-.012,27);
      stroke(0xf6c276,z-.045,.01,[[x-len*1.12,y-.044],[x+.92*len,y-.073]]);
    }
  }
  // 低处是稍早那一道桥影。
  const ridge=x=>1.223-.67*((x-1.93)/1.9)**2;
  for(let i=0;i<51;i++){
    const t=i/51;
    const x=1.93+3.8*(t-.5),a=ridge(x);
    const c=0x193540;
    batch.box(c,x,a,-3.371,.098,.182,.25);
    if(!(i%4)){
      batch.box(c,x,a+.095,-3.331,.035,.267,.06);
      batch.box(edge,x,a+.21,-3.312,.042,.027,.06);
      if(i<48)batch.beam(c,V(x,a+.174,-3.32),V(x+.303,ridge(x+.303)+.174,-3.32),.011,.063);
    }
  }
  for(const side of [-1,1]){
    const c=0x234352,x=1.92+side*1.43;
    const spring=ridge(x);
    cut(c,-3.445,[[x-side*.386,spring+.12],
      [x-side*.17,spring-.27,x-side*.17,spring-.54,x-side*.13,-1.76],
      [x+1.38*side,-1.97],[x+1.31*side,spring-.961,x+.553*side,spring-.697,x+.452*side,spring-.362],
      [x+.307*side,spring-.057,x-side*.386,spring+.12]],.01);
    for(let k=0;k<11;k++){
      const dx=side*k*.107,z=spring-.126-.045*k;
      batch.box(c,x+dx,z-1.138,-3.347,.117,2.342,.212);
      batch.box(0x664734,x+dx,z-.053,-3.209,.087,.031,.064);
    }
    for(let k=0;k<9;k++){
      const z=spring-.053-.167*k;
      batch.box(c,x,z,-3.308,.408+.039*(k%2),.173,.41);
      batch.box(0x426464,x+.041*side,z+.081,-3.094,.216,.011,.06);
    }
    for(let k=0;k<12;k++)disc(c,x+.61*side+.351*(rng()-.5),spring-.272+.298*rng(),-3.213,.091+.346*rng(),.124+rng()*.28);
  }
  cut(0x1b3640,-3.484,[[.344,.636],[.91,1.24,1.578,1.22,1.92,1.232],
    [2.796,1.263,2.968,.903,3.475,.73],[3.538,-.597],[3.239,-.384],
    [3.162,.63,2.499,.994,1.9,.991],[1.044,.983,.692,.364,.621,-.449],[.245,-.553]],.01);
  const mesh=finish(root,mat);
  return mesh;
}

function boughs(root,m,seed){
  const rng=random(seed);
  const {batch,stroke,cut,finish}=paper();
  for(let i=0;i<16;i++){
    const x=-7.11+i*.911;
    const length=2.89+3.45*rng();
    const z=-3.24+.041*i;
    const tilt=rng()-.41;
    const path=t=>[x+tilt*t,-2.47+length*t];
    for(let k=0;k<7;k++){
      const a=path(k/7),b=path((k+1)/7);
      const c=i%2?0x21434c:0x2e4e4e;
      batch.beam(c,V(...a,z),V(...b,z),.018+.005*(7-k));
      batch.beam(0x875438,V(...a,z+.003),V(...path(k/7+.005),z+.003),.026+.005*(7-k));
      if(rng()>.63)continue;
      const sign=Math.sign(rng()-.5);
      const w=sign*(.115+.61*rng());
      const h=.093+.47*rng();
      stroke(c,z+.029,.009,[a,[a[0]+w*.47,a[1]+h,a[0]+w,a[1]+h]]);
      for(let n=0;n<6;n++){
        const t=.31+.69*rng(),x=a[0]+w*t,y=a[1]+h*(1.-(1.-t)**2);
        const dx=sign*(.13+.32*rng())*(n%2?1:-.416),dy=rng()*.49-.31;
        cut(n===3?0x445e48:c,z+.032,[[x,y],[x+dx*.364,y+.058,x+dx,y+dy],[x+.57*dx,y-.069,x,y]],0);
      }
    }
  }
  return finish(root,m);
}

// 圆牖与窗外的叶。木格前有两缕松开的朱穗。
function windowFrame(root,m){
  const {batch,disc,stroke,finish}=paper();
  const dark=0x152836,wood=0x4b2729,gold=0x995723;
  const z=-1.971;
  const cen=V(.464,.28,z);
  const radius=2.517;
  const on=(a,r,z=0)=>cen.clone().add(V(Math.cos(a)*r,Math.sin(a)*r,z));
  for(let i=0;i<192;i++){
    const t=i*TAU/192,t2=(i+1)*TAU/192;
    batch.face(dark,on(t,2.517),on(t,35),on(t2,35),on(t2,2.517));
    for(const [r,c,w] of [[radius-.075,0x1b1b27,.102],[radius,wood,.062],[radius+.09,gold,.014],[radius-.137,0xe1a15a,.009],[radius+.39,gold,.01]]){
      batch.beam(c,on(t,r,.06),on(t2,r,.06),w,.046);
    }
    const star=on(t,radius+.207,.087);
    if(i%8===2)disc(0xffbd56,star.x,star.y,star.z,.022,.017,t,9);
    if(i%4===0){
      const a=on(t,radius+.265,.09),b=on(t+TAU/100,radius+.177,.09);
      const c=on(t+TAU/50,radius+.265,.09);
      batch.beam(gold,a,b,.016);batch.beam(gold,b,c,.016);
    }
  }
  for(const dir of [-1,1]){
    for(let i=0;i<13;i++){
      const x=.464+dir*(3.03+.269*i);
      batch.box(i%4==0?wood:0x312128,x,.29,z,.051,16,.21);
      for(let k=-6;k<=7;k++){
        const y=.16+.554*k;
        batch.box(wood,x,y,z+.033,.27,.019,.19);
        if(i%3===1)batch.box(gold,x,y+.054,z+.127,.05,.016,.04);
      }
    }
    const x=.464+dir*2.346;
    batch.box(0x33202b,x,.3,z+.21,.093,7.4,.14);
    stroke(0xd4a264,z+.296,.01,[[x,.19],[x,2.669]]);
    for(let j=0;j<4;j++)disc(0x9e472c,x,.24+.099*j,z+.296,.038,.05,0,11);
  }
  // 头顶偏右的垂帘末端。错过一个扣结，边缘向右上斜开。
  for(let k=0;k<24;k++){
    const x=.47+3.37*k/23,y=1.81-.733*(k/23)**1.77;
    const a=V(x,y,z+.29),b=V(x+2.4,7.877,z+.29);
    batch.beam(0x3f1e23,a,b,.052);
    batch.beam(k%4?0xa9552b:0xffae59,a.clone().add(V(0,0,.055)),b.clone().add(V(0,0,.055)),.007);
    disc(k%4?0x65352b:0xec9757,x,y,z+.35,.046,.029,1.112,12);
  }
  return finish(root,m);
}

function desk(root,m){
  const {batch,disc,cut,stroke,finish}=paper();
  const rng=random(7249);
  for(let i=0;i<16;i++){
    const z=-1.11+.217*i;
    batch.box(i%2?0x652d25:0x693024,0,-1.45,z,23,.307,.218);
    for(let k=0;k<29;k++){
      const x=rng()*14.7-7.82;
      batch.box(k%3===0?0x321b22:0xb0552c,x,-1.293,z+rng()*.2-.105,rng()*.791,.002,.001+rng()*.003);
    }
  }
  batch.box(0x231421,0,-1.67,1.843,23,.55,.22);
  batch.box(0x65352b,0,-1.407,1.936,23,.109,.089);
  for(const y of [-1.37,-1.499,-1.924])batch.box(0xb57132,0,y,1.973,23,.013,.02);
  // 漆砚、墨滴、铺开的竹简。
  for(let i=0;i<34;i++){
    const x=-1.52+.109*i;
    batch.box(i%4===0?0xb57f44:0xca985e,x,-1.24,.948,.106,.091,.963,.014*Math.cos(i*.8));
    batch.box(0x61371d,x,-1.248,1.426,.092,.012,.015);
    for(let k=0;k<13;k++) if(rng()>.39)batch.box(0x653224,x,-1.192,.588+k*.031,.031,.002,.018);
  }
  for(const z of [.521,1.207])batch.beam(0x7a2d23,V(-1.604,-1.193,z),V(2.179,-1.193,z),.012);
  const g=new T.CylinderGeometry(1,1,1,40);
  for(const [r,y,c,h] of [[.501,-1.123,0x1c2133,.151],[.469,-1.04,0xd09142,.025],[.452,-1.022,0x3d3033,.02],[.39,-.998,0x0c1224,.027]]){
    batch.add(g,c,V(1.647,y,1.079),V(r,h,r*.71));
  }
  g.dispose();
  cut(0x111321,1.383,[[1.57,-1.015],[1.671,-1.03,1.659,-1.126,1.73,-1.194],
    [1.699,-1.03,1.758,-1.024,1.766,-1.01]],0);
  stroke(0xfeaf5f,1.413,.005,[[1.294,-1.018],[1.27,-1.057,1.512,-1.103,1.56,-1.061]]);
  for(let i=0;i<13;i++)disc(0x101322,1.623+rng()*.36,-1.224-.023*rng(),1.406,.007+.024*rng(),.004);
  // 后面的书叠只露薄薄纸边，绕过去才看得到每卷的青丝。
  for(let i=0;i<7;i++){
    const x=3.137+.164*rng(),y=-1.199+.193*i;
    const c=[0x455357,0x153540,0x6e2521][i%3];
    batch.box(c,x,y,-.182,1.89,.19,.951);
    batch.box(0xa36d3b,x+.01,y,-.153,1.874,.157,.963);
    for(let j=0;j<16;j++)batch.box(0xf9b465,x+rng()*1.41-.822,y+rng()*.13-.07,.33,rng()*.29+.11,.002,.009);
    batch.box(c,x-.679,y,.337,.167,.19,.017);
    disc(0xcc8b4a,x-.679,y,.354,.023);
  }
  return finish(root,m);
}

function blind(root,m,side){
  const {batch,disc,stroke,finish}=paper();
  const rng=random(813+side);
  const z=1.964;
  for(let k=0;k<34;k++){
    const x=side*(k*.084-.0038*k*k/13);
    batch.box(k%3?0x40252a:0x562e25,x,0,z,.071,12,.048);
    batch.box(k%4?0x8b5334:0xcf7b35,x-side*.033,0,z+.027,.006,12,.004);
    for(let j=-4;j<=4;j++){
      const y=.96*j+.463;
      batch.box(0x20151e,x,y,z+.029,.083,.039,.024);
      batch.box(0x764427,x,y+.093,z+.029,.083,.016,.014);
    }
  }
  // 在最里面一根竹竿上打结，垂下来几束丝。
  batch.beam(0x812b24,V(-side*.123,3.106,z+.118),V(-side*.123,1.021,z+.118),.016);
  for(let k=0;k<9;k++)disc(k===4?0xef9347:0x923028,-side*.123,1.004+k*.04,z+.135,k===4?.092:.054,.047);
  for(let k=0;k<39;k++){
    const delta=rng()-.5;
    const x=-side*.123+delta*.08;
    stroke(k%7?0x9b2a23:0xe7a049,z+.14,.005,[[x,1.014],[x+.02,.821,x+.105*delta,.636,x+.177*delta,.29+.257*rng()]]);
  }
  return finish(root,m);
}

const mix=T.MathUtils.lerp;
export function* pavilion(ctx,glass,onBuild){
  const {layer,u,camera}=glass;
  const root=new T.Group();root.visible=false;
  layer.add(root);
  onBuild(root);
  const time={value:0},sun={value:V(.79,1.889,-10.4)},breeze={value:1},blinds={value:1};
  const mat=new T.RawShaderMaterial({
    glslVersion:T.GLSL3,uniforms:{...u,time,sun,breeze,blinds},side:T.DoubleSide,
    vertexShader:vertex,fragmentShader:paintPaper
  });
  const human=yield* scholar(root,mat);
  hills(root,mat,ctx.quality.detail);
  yield;
  const branch=boughs(root,mat,12837);
  yield;
  windowFrame(root,mat);
  yield;
  desk(root,mat);
  yield;
  const insect=yield* swallowtail(ctx,root,u);
  const curtains=[blind(root,mat,-1),blind(root,mat,1)];
  yield;
  root.visible=true;
  const ready=rehearse(ctx,root,layer,{target:glass.target});
  root.visible=false;
  yield;
  while(ctx.warming&&ready&&!ready())yield;
  yield* warmLayers(ctx,root,camera,glass.target);
  const point=V(),look=V(),view=V(),claw=V(),tipScreen=V(),faceScreen=V();
  let blur=0,open=0,breath=-100;
  function frame(t,now,hand,choice){
    glass.clear();
    root.visible=true;
    time.value=now;
    breeze.value=ctx.motion;
    const height=smooth(sleep+.19,sleep+2.29,t);
    const uncover=smooth(sleep+.385,sleep+1.81,t);
    const close=smooth(alight-.78,fly+.56,t);
    const track=smooth(alight+.19,fly+.27,t);
    const aspect=ctx.camera.aspect;
    const wind=ctx.motion;
    const side=choice==='hui'?1:-1;
    const sway=wind*(.163*hand.x+.032*Math.cos(now*.582));
    const tilt=wind*(.14*hand.y+.023*Math.sin(now*.673));
    point.copy(human.drift(now,wind));
    branch.rotation.z=.016*wind*Math.sin(now*.86);
    const butterfly=insect.pose(t,now,point,alight,fly,inside,wind,now-breath,hand);
    const {jump,view:follow,eyeNormal}=butterfly;
    const base=mix(1.596,4.346,height)*Math.max(1.,1.026/aspect);
    const broad=mix(base,1.926*Math.max(1.,.741/aspect),track);
    const span=mix(broad,1.337*Math.max(1.,1.123/aspect),smooth(fly-.16,fly+1.666,t));
    const H=Math.exp(mix(Math.log(span),Math.log(.023),Math.pow(follow,1.63)))
      *mix(1.,.276,smooth(inside-.366,inside+.11,t));
    const distance=H/(2.*Math.tan(Math.PI*32.1/360));
    look.set(-.65+.371*uncover+.274*height,.399-.176*height,.336);
    look.x+=.109*side*height;
    look.lerp(claw.copy(point).add(V(-.179,.191,0)),track);
    look.x+=.42*sway;look.y+=.41*tilt;
    look.lerp(butterfly.target,smooth(fly-.36,fly+1.321,t));
    view.set(sway-.122*side*(1.-track),.079+tilt-.09*track,1.).normalize();
    view.lerp(claw.set(.249,.963,.649).normalize(),smooth(fly-.32,fly+1.66,t));
    view.lerp(eyeNormal,smooth(.08,.72,follow)).normalize();
    camera.position.copy(view).multiplyScalar(distance).add(look);
    camera.up.set(.012*wind*Math.cos(now*.753),1.,0);
    camera.near=mix(.003,.00053,follow);camera.far=166;camera.fov=32.1;
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    u.u_camPos.value.copy(camera.position);
    u.u_focus.value.set(distance,mix(mix(3.11+3.33*height,.62,jump),.039,follow));
    insect.photograph(camera);
    u.u_keyDir.value.set(-.42+sway,.651,.446).normalize();
    blur=(.347+.186*(1.-height)+.297*track+.26*jump)*(1.-smooth(inside-.63,inside,t));
    u.u_unfold.value.set(smooth(inside-.819,inside+.02,t),smooth(inside-.379,inside+.06,t));
    // 影子从上下眼皮之间移开。帘子离镜头很近，按距镜头的实际深度算开口。
    open=(.127+.873*uncover)*(1.+.09*close);
    blinds.value=close;
    const depth=1.964;
    const f=Math.min(1.,Math.max(0.,(depth-look.z)/(camera.position.z-look.z)));
    const half=Math.max(.057,Math.min(2.968,.426*H*aspect)*(1.-f)*open)+.859*track;
    for(let k=0;k<2;k++){
      const sign=k*2-1;
      curtains[k].position.x=mix(look.x,camera.position.x,f)+sign*(half+.014*Math.cos(now*1.809)*wind);
      curtains[k].rotation.z=.014*sign+.009*Math.cos(now*1.006+k)*wind;
      curtains[k].visible=camera.position.z>depth-.41;
    }
    tipScreen.copy(point).project(camera);
    faceScreen.set(-.582,.414,.404).project(camera);
    u.u_exposure.value=1.;
  }
  return {
    frame,hide(){root.visible=false;},get depth(){return blur;},
    touch(now,p){
      if(!insect.near({x:p.nx,y:p.ny},ctx.camera.aspect))return false;
      breath=now;return true;
    },
    info(){return {tip:tipScreen.toArray(),face:faceScreen.toArray(),aperture:open,breath,...insect.info()};}
  };
}
