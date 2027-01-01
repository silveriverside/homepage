// 蝶身朝 +x，背朝 +y。以胸部为轴，前、后翅各有一条边界曲线，向翼尖逐渐滞后。
// 上下两面保留自己的光向。表面的每一枚鳞都有独立的厚度与长轴，随翅脉一起运动。
import * as T from 'three';
import { V, TAU, Batch, random, smooth } from '../../lib/geometry.js';
import { assembly, attributes, shellForm, facet } from './lamella.js';
import { structuralColour, vertexFrame } from './pigment.js';
import { lattice } from './compound.js';
import { depthPass } from './meridian.js';

const mix=T.MathUtils.lerp;
const ink=0x0f1823,umber=0x301a29,tip=0xcd8938,honey=0xffc15b,edge=0xffec98,pollen=0xb3d268;
const outside=[
  [[.101,.027],[.226,.219],[.396,.644],[.452,.914],[.447,1.024],[.397,1.061],
    [.237,1.039],[.137,1.006],[.085,.992],[.037,.952],[-.021,.925],[-.041,.892],
    [-.113,.842],[-.127,.807],[-.18,.758],[-.194,.711],[-.25,.644],[-.28,.562],
    [-.302,.496],[-.317,.393],[-.285,.263],[-.223,.174],[-.088,.067]],
  [[.008,.168],[-.051,.407],[-.112,.579],[-.144,.678],[-.187,.736],[-.261,.757],
    [-.319,.742],[-.385,.743],[-.447,.701],[-.506,.685],[-.557,.644],
    [-.611,.609],[-.688,.596],[-.806,.635],[-.932,.673],[-1.024,.672],
    [-.948,.618],[-.839,.579],[-.704,.522],[-.663,.472],[-.655,.402],
    [-.601,.351],[-.583,.26],[-.479,.239],[-.441,.169],[-.324,.132],[-.282,.072],[-.194,.031],[-.072,.036]]
];

// 取每条翅脉和外缘的交点，靠近基部的支脉密一些。
function outline(second){
  const curve=new T.CatmullRomCurve3(outside[second].map(p=>V(...p,0)));
  const base=V(second?-.067:.037,.028,0);
  const at=u=>curve.getPointAt(u);
  const mark=(p,v)=>{
    const q=base.clone().lerp(p,v);
    q.x+=.041*Math.sin(v*Math.PI)*p.y*(second?1:-1);
    return q;
  };
  return {at,mark,base};
}

const flap=`
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform float lift,slow,phase,side,bend;
vec3 flit(vec2 ab,float hind){
  float h=ab.y;
  float x=ab.x;
  float wave=phase-.611*h+.168*x-.37*hind;
  float roll=lift+slow*(.54*sin(wave)+.144*sin(wave+.827));
  float fold=.028*hind+.092*x+.093*h*h-.072*hind*h+.109*bend*h*h;
  roll+=.161*hind+.191*slow*x+.11*bend*h;
  // 翼尖在下拍折回，前缘先到。后翅小尾还会再多留一点角速度。
  float sweep=.13*h*h*sin(wave)*slow;
  float cosA=cos(roll),sinA=sin(roll);
  return vec3(x+sweep,h*cosA-fold*sinA,side*(h*sinA+fold*cosA));
}`;

const band=`
uniform float shimmer;
float spot(vec2 x,vec2 scale){return 1.-smoothstep(.78,1.07,length(x/scale));}
float imprint(vec2 ab,vec3 mark,out float powder){
  float u=mark.x,r=mark.y,h=mark.z;
  float stretch=mix(u*14.6,u*12.,h);
  float shift=.31*sin(r*5.02+1.82*u)+.152*sin(ab.x*2.73);
  float rib=abs(fract(stretch+shift+.5)-.5);
  float w=.049+.13*(1.-smoothstep(.11,.86,r));
  float a=.023+min(.036,fwidth(stretch)*.27);
  float veins=1.-smoothstep(w-a,w+a,rib);
  float trunk=mix(ab.x-.259*ab.y,ab.x+.55*ab.y,h);
  float junction=abs(r-.485-.45*trunk);
  veins=max(veins,(1.-smoothstep(.003,.016,junction))*(1.-smoothstep(.04,.36,abs(trunk))));
  float taper=smoothstep(.06,.155,r)*(1.-smoothstep(.64,.838,r));
  float stripe=1.-smoothstep(.087,.161,abs(r-.54-.105*sin(4.*u+1.01)));
  powder=(.4+.6*stripe)*taper;
  powder*=smoothstep(.02,.13,u)*(1.-smoothstep(.826,.998,u));
  float oval=spot(vec2((rib-.47)*.771,r-.901+.018*sin(25.*u)),vec2(.191,.035));
  float teeth=smoothstep(.936,.989,r)*(.14+.859*pow(.5-.5*cos(TAU2*stretch),4.));
  float cream=oval*(1.-smoothstep(.27,.723,u))+.31*teeth;
  return mix(cream+powder,0.,veins*.93);
}

vec3 pattern(vec2 ab,vec3 mark,float speck,vec3 glint,float factor,vec3 N){
  float h=mark.z;
  float powder=0.;
  float mask=imprint(ab,mark,powder);
  vec3 V=vec3(.003,.007,.018);
  vec3 silk=mix(vec3(.006,.183,.286),vec3(.039,.39,.294),smoothstep(.039,.7,ab.y-.231*ab.x));
  silk=mix(silk,vec3(.047,.113,.352),smoothstep(.05,.69,-ab.x));
  vec3 mosaic=V+(vec3(.214,.711,.979)*min(glint,vec3(2.1))*(.27+.684*factor)+silk)*powder;
  vec3 c=mix(V,mosaic,clamp(mask*1.218,0.,1.));
  c+=vec3(1.,.676,.287)*max(0.,mask-.97*powder)*.881;
  c+=vec3(.154,.257,.283)*glint*.048*factor;
  c+=vec3(.013,.025,.043)*pow(.5+.5*N.y,2.);
  // 前翅象牙斑、后翅橘红月牙与小眼斑。
  if(h<.5){
    float cloud=spot(ab-vec2(.34,.88),vec2(.038,.054))
      +spot(ab-vec2(.227,.904),vec2(.027,.04))
      +spot(ab-vec2(.069,.794),vec2(.034,.064))
      +spot(ab-vec2(.122,.83),vec2(.011,.028));
    c=mix(c,vec3(.87,.764,.408),.94*cloud);
  }else{
    vec2 d=ab-vec2(-.521,.429);
    float a=length(d*vec2(1.11,.934));
    float eye=1.-smoothstep(.098,.123,a);
    c=mix(c,vec3(.921,.34,.039),eye);
    c=mix(c,V,1.-smoothstep(.067,.082,length(d-vec2(.007,.022))));
    c+=vec3(.07,.332,.39)*spot(d-vec2(.024,.012),vec2(.033));
    c+=vec3(.937,.631,.213)*spot(d-vec2(.007,.036),vec2(.012));
    float crescent=spot(ab-vec2(-.44,.263),vec2(.056,.049))+spot(ab-vec2(-.273,.129),vec2(.048,.021));
    c=mix(c,vec3(.911,.11,.071),.95*crescent);
    c+=vec3(.49,.378,.108)*spot(ab-vec2(-.935,.645),vec2(.039,.016));
  }
  c*=.716+.47*speck+.051*shimmer;
  float rim=smoothstep(.971,1.,mark.y);
  c+=vec3(.529,.286,.11)*rim*rim;
  return c;
}`;

const skinVS=`precision highp float;
in vec3 position,ink;
out vec3 loc,indexV;
out vec2 parts;
${flap}
void main(){
  loc=(modelMatrix*vec4(flit(position.xy,ink.z),1.)).xyz;
  parts=position.xy;
  indexV=ink;
  gl_Position=projectionMatrix*viewMatrix*vec4(loc,1.);
}`;
const skinFS=`precision highp float;
in vec3 loc,indexV;
in vec2 parts;
const float TAU2=6.283185307;
${band}
${depthPass}
void main(){
  vec3 N=normalize(cross(dFdx(loc),dFdy(loc)));
  float hash=fract(sin(dot(floor(parts*613.),vec2(26.391,42.91)))*42421.);
  vec3 c=pattern(parts,indexV,hash,vec3(0.),0.,N);
  paint(c,loc,1.);
}`;

// 鳞从翅根向外盖。用相邻两条切线给每枚鳞找出所在的那块翅膜。
const plateVS=`${attributes}
in vec4 path;
uniform float faceSide;
out vec3 indexV;
${flap}
${vertexFrame}
${shellForm}
void main(){
  vec2 ab=i_ab;
  float h=path.z;
  vec2 stepDir=vec2(cos(path.w+i_ang.y),sin(path.w+i_ang.y));
  vec3 core=flit(ab,h);
  vec3 flow=normalize(flit(ab+.0016*stepDir,h)-core);
  vec3 ax=normalize(flit(ab+.0016*vec2(stepDir.y,-stepDir.x),h)-core);
  vec3 n=normalize(cross(ax,flow))*faceSide;
  float tau=i_ang.x;
  vec3 ay2=flow*cos(tau)+n*sin(tau);
  vec3 az2=n*cos(tau)-flow*sin(tau);
  vec3 center=(modelMatrix*vec4(core+n*(.003+i_geo.w),1.)).xyz;
  ax=mat3(modelMatrix)*ax;
  ay2=mat3(modelMatrix)*ay2;
  az2=mat3(modelMatrix)*az2;
  ${facet}
  indexV=path.xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;

const plateFS=`${structuralColour}
in vec3 indexV;
const float TAU2=6.283185307;
${band}
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
void main(){
  vec3 N=normalize(v_normal);
  vec3 c=pattern(v_ab,indexV,v_seed.x,pearl(),v_ao,N);
  // 根部落在上一片的阴影里。
  c*=.92+.08*smoothstep(.06,.86,v_ao);
  outColor=vec4(c,1.);
  outAux=vec4(clamp((length(v_worldPos-u_camPos)-u_focus.x)/u_focus.y,-1.,1.),0.,0.,1.);
}`;

function skin(out,hind){
  const attr=[],path=[],idx=[];
  const n=119,m=27;
  for(let i=0;i<=n;i++){
    const u=i/n,edge=out.at(u);
    for(let j=0;j<=m;j++){
      const v=j/m,p=out.mark(edge,v);
      attr.push(p.x,p.y,0);
      path.push(u,v,hind);
      if(i&&j){
        const a=i*(m+1)+j;
        idx.push(a-m-2,a-m-1,a,a,a-1,a-m-2);
      }
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(attr,3));
  g.setAttribute('ink',new T.Float32BufferAttribute(path,3));
  g.setIndex(idx);
  return g;
}
function specks(out,hind,rng,lite){
  const list=[],path=[];
  const R=(a,b)=>a+(b-a)*rng();
  const n=lite?37:51;
  // 用外缘的弧长决定每一圈鳞的密度，靠近根部时逐渐缩短。
  for(let k=2;k<n;k++){
    const r=k/n;
    const count=Math.floor(r*n*(hind?1.934:1.68));
    for(let j=1;j<count;j++){
      const u=(j-.351*(k%2)+.12*(rng()-.5))/count,edge=out.at(u);
      const v=(k+.09*rng())/n;
      const p=out.mark(edge,v);
      const q=out.mark(edge,v+.002).sub(p);
      const tilt=R(.17,.22);
      const L=R(.92,1.09)*(.012+.014*r)*51/n;
      const w=(.91+R(.048,.089))*.029*51/n;
      const slim=hind?1.-.49*smooth(.735,.93,-p.x):1.;
      list.push({ab:[p.x,p.y],L,W:w*slim,T:.0031,lift:L*Math.sin(tilt)*.59,tilt,flowOff:R(-.057,.057),
        dome:R(.027,.073),bend:R(-.021,.054),keel:R(0,.03),taper:R(.3,.5),seed:[rng(),rng(),rng(),rng()],
        und:R(.008,.02),tipSharp:R(.3,.6),skew:R(-.049,.05),film:rng(),level:0});
      path.push(u,v,hind,Math.atan2(q.y,q.x));
    }
  }
  const g=assembly(list,lite?3:5);
  g.setAttribute('path',new T.InstancedBufferAttribute(new Float32Array(path),4));
  return g;
}

// 卷曲的喙、触角锤、跗节与胸毛。近看时视线进入右复眼，六角切面从这里开始。
const form=`precision highp float;
in vec3 position,normal,color;
out vec3 p,loc,tone,nn;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
void main(){
  loc=position;
  p=(modelMatrix*vec4(loc,1.)).xyz;
  nn=normalize(mat3(modelMatrix)*normal);
  tone=color;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const satin=`precision highp float;
in vec3 p,loc,tone,nn;
uniform vec3 u_keyDir;
${depthPass}
${lattice}
void main(){
  vec3 N=normalize(nn);
  vec3 V=normalize(u_camPos-p);
  float a=clamp(dot(N,u_keyDir),0.,1.);
  float rim=pow(clamp(1.-abs(dot(N,V)),0.,1.),2.);
  vec3 c=tone*(.58+1.12*a)+vec3(.015,.021,.041)*max(0.,N.y);
  c+=vec3(.212,.184,.143)*rim;
  if(tone.b>.961&&tone.g<.01){
    vec2 q=normalize((loc-vec3(.162,.034,.039*sign(loc.z)))/vec3(.047,.041,.039)).xy;
    vec4 g=cell(q*12.);
    g.zw=floor(g.zw*vec2(1.15470054,2.)+.5);
    float s=fract(dot(sin(g.zw*vec2(13.712,6.77)),vec2(426.,341.)));
    vec3 lens=normalize(N+vec3(g.xy*.39,0.));
    float light=pow(max(0.,dot(lens,normalize(u_keyDir+V))),87.);
    float outer=smoothstep(.361,.523,hex(g.xy));
    float sharp=1.-smoothstep(.216,.91,12.*length(fwidth(q)));
    c=mix(vec3(.019,.051,.088),vec3(.002,.013,.021),max(.0,N.z));
    c+=mix(vec3(.009,.13,.15),vec3(.086,.257,.149),s)*(.191+rim+s*.19);
    c=mix(c,c*(.451+.48*s)+vec3(.12,.241,.278)*light*.284,sharp*outer);
    c+=vec3(.979,.711,.237)*light*.979;
    c+=vec3(.511,.212,.062)*pow(rim,2.);
    if(u_unfold.x>0.){
      vec4 plane=windowOnScreen();
      vec3 wound=memory(plane.xy,plane.zw,.48+.36*cos(plane.z*1.93+plane.w*1.34));
      c=mix(c,wound,u_unfold.x)+vec3(.61,.29,.114)*light*.37*(1.-u_unfold.y);
    }
  }
  paint(c,p,1.);
}`;

function insect(body,m,rng){
  const b=new Batch(),ball=new T.SphereGeometry(1,23,16),eye=new T.SphereGeometry(1,58,42);
  const dome=(color,x,y,z,r,h,w)=>b.add(ball,color,V(x,y,z),V(r,h,w));
  // 细长的腹节。
  for(let j=0;j<12;j++){
    const x=-.067-j*.035,y=-.008-.00042*j*j;
    const r=.048-j*.0018;
    dome(j%2?ink:0x142631,x,y,0,.043,r,r*.89);
    dome(j%3?0x806035:tip,x-.018,y-.001,0,.012,r*1.028,r*.96);
    for(let s of [-1,1])dome(j%3?0xe1aa54:0x9fae6c,x-.014,y+.009,r*s*.873,.008,.005,.004);
  }
  dome(ink,0,0,0,.121,.083,.068);
  dome(0x152131,.147,.026,0,.068,.063,.065);
  dome(umber,.181,-.004,0,.031,.021,.027);
  for(const sign of [-1,1]){
    dome(0x4a3523,.156,.036,.03*sign,.049,.042,.031);
    b.add(eye,0x0000ff,V(.162,.034,.039*sign),V(.047,.041,.039));
    dome(edge,.186,.011,.022*sign,.019,.006,.007);
    let last=V(.156,.069,.019*sign);
    for(let k=1;k<=28;k++){
      const t=k/28;
      const p=V(.156+t*.296+.037*t*t,.068+.404*t-.227*t*t,sign*(.019+.133*t+.026*Math.sin(Math.PI*t)));
      b.beam(k===24?honey:ink,last,p,.0032+.004*smooth(.68,.92,t));
      last=p;
    }
    dome(honey,last.x,last.y,last.z,.011,.006,.007);
    for(let k=0;k<16;k++){
      const x=-.125+.238*rng();
      dome(k%2?honey:pollen,x,.031,sign*.06,.006,.005,.004);
    }
    // 三对足。最后一节先向笔杆收拢，离开时在脚踝处跟着折回。
    for(let k=0;k<3;k++){
      const x=(k-1)*.061;
      const a=V(x,-.04,.033*sign);
      const knee=V(x*2.12,-.064,(.059+.016*(k%2))*sign);
      const ankle=V(x*1.42,-.133,.011*sign);
      b.beam(ink,a,knee,.007);b.beam(0x4a2b16,knee,ankle,.005);
      b.beam(ink,ankle,V(ankle.x+.03,-.137,.004*sign),.0031);
      dome(tip,knee.x,knee.y,knee.z,.005,.005,.006);
    }
  }
  for(let k=1;k<=62;k++){
    const curl=i=>{
      const t=i/62,theta=t*9.6;
      return V(.201+.049*(1.-.7*t)*Math.sin(theta),-.049+.05*(1.-.733*t)*Math.cos(theta),.007*t);
    };
    b.beam(0x491e13,curl(k-1),curl(k),.0036);
  }
  for(let k=0;k<960;k++){
    const t=TAU*rng(),x=2.*rng()-1.;
    const r=Math.sqrt(1.-x*x);
    const N=V(x,r*Math.cos(t),r*Math.sin(t));
    const a=N.clone().multiply(V(.113,.081,.068));
    const p=a.clone().addScaledVector(N,.007+.018*rng());
    p.x-=.031*rng();
    const back=p.y>.038;
    const tint=k%9===0?(back?honey:0x625b4d):k%3?ink:back?0x38575f:0x23364a;
    b.face(tint,a.clone().add(V(0,.0016,0)),a.clone().add(V(.0013,-.0021,.002)),p);
  }
  eye.dispose();ball.dispose();
  b.mesh(body,m,false);
}


export function* swallowtail(ctx,root,shared){
  const rng=random(633114);
  const body=new T.Group();
  root.add(body);
  const material=(uniforms,vertexShader,fragmentShader)=>new T.RawShaderMaterial({
    glslVersion:T.GLSL3,uniforms,side:T.DoubleSide,vertexShader,fragmentShader
  });
  insect(body,material(shared,form,satin),rng);
  yield;
  const pulse={value:0},lift={value:0},phase={value:0},slow={value:0},bend={value:0};
  const shader=[-1,1].map(sign=>{
    const u={...shared,side:{value:sign},shimmer:pulse,lift,phase,slow,bend};
    return [material(u,skinVS,skinFS),
      material({...u,faceSide:{value:-sign}},plateVS,plateFS),
      material({...u,faceSide:{value:sign}},plateVS,plateFS)];
  });
  const scales=[],cover=[];
  // 和翅脉共用曲线坐标。只在按下时求局部投影，不在每帧读回像素。
  const ticks=54,steps=5;
  let total=0;
  for(let h=0;h<=1;h++){
    const out=outline(h),shroud=skin(out,h);
    const mantle=specks(out,h,rng,ctx.quality.detail>0);
    const traces=[];
    for(let i=0;i<=ticks;i++)for(let k=0;k<=steps;k++)traces.push(out.mark(out.at(i/ticks),k/steps));
    cover.push(traces);
    total+=(ctx.quality.detail?2:4)*mantle.instanceCount;
    for(let i=0;i<2;i++){
      const parts=[[shroud,shader[i][0]],[mantle,shader[i][1]]];
      if(!ctx.quality.detail)parts.push([mantle,shader[i][2]]);
      for(const [g,m] of parts){
        const mesh=new T.Mesh(g,m);
        mesh.frustumCulled=false;
        body.add(mesh);if(g===mantle)scales.push(mesh);
      }
    }
    yield;
  }
  let perched=false;
  const perch=V(),eye=V(),target=V(),eyeNormal=V(),screen=V(),heart=V(),wingScreen=V(),down=V(),step=V(),wingTip=V();
  const feet=V(.03,-.137,.004);
  let lens;
  const tooth=V();
  const size=.598;
  const pitch=.486;
  const rot=new T.Euler(0,0,0,'YZX');
  const flit=V();

  // 前足下压的瞬间速度归零，眼睛到最后仍由实际的胸部位置给出。
  function pose(t,now,tip,land,leave,through,wind,delta,hand){
    const start=land-3.02;
    const hover=smooth(start,land,t),settle=smooth(land-.53,land,t);
    const jump=smooth(leave,leave+1.76,t),away=smooth(leave+.81,through-.473,t);
    const view=smooth(through-1.823,through-.188,t);
    const energy=(1.-settle)+smooth(leave-.29,leave+.14,t)*(1.-smooth(leave+.51,through-1.,t));
    body.visible=t>=start-.33;
    const power=delta>0?Math.exp(-2.03*delta)*Math.sin(Math.min(Math.PI,6.7*delta)):0;
    const tremor=wind*Math.exp(-3.7*Math.abs(t-land))*Math.sin(17.3*(t-land));
    const approach=smooth(through-2.16,through-.93,t);
    lift.value=.811-.411*settle+.586*jump-.392*power-.731*approach;
    lift.value+=.093*Math.cos(3.7*now)*wind*(1.-approach)+.433*smooth(land+.41,leave-.42,t)*(1.-jump);
    slow.value=(.086+.937*energy+.114*power)*(.69+.31*wind);
    phase.value=now*14.26+.71*Math.sin(1.34*now);
    // 近看时翅膀跟随手指张合，回到低速的一拍。
    bend.value=(.253*Math.sin(phase.value-.52)+.243*hand.x+.14*hand.y)*wind;
    pulse.value=power;
    const depart=V(-.413,1.124,1.36);
    const yaw=-.877*(1.-hover)-.956*jump+.421*view;
    const roll=-.216*(1.-hover)+.136*jump-.062*view-.13*settle*(1.-jump);
    const bank=.197*(1.-hover)+pitch*hover-.352*jump+.078*power;
    rot.set(roll, yaw,bank+.04*energy*Math.sin(phase.value),'YZX');
    body.quaternion.setFromEuler(rot);
    // 屈身、受惊时以搭在笔尖上的跗节为支点。
    perch.copy(tip).addScaledVector(tooth.copy(feet).applyQuaternion(body.quaternion),-size);
    const s=hover;
    flit.set(.97+.487*Math.sin(TAU*s)+.973*s,1.89-.84*s-.441*s*s-.241*Math.sin(1.673*TAU*s),-1.042+2*s);
    flit.x+=.064*Math.sin(6.*now)*wind;
    flit.y+=.047*Math.cos(7.62*now)*wind;
    body.position.copy(flit).lerp(perch,smooth(.47,1.,hover));
    body.position.y+=.007*tremor;
    body.position.addScaledVector(depart,jump);
    body.position.x+=.527*away+.184*Math.sin(6.1*jump)*jump;
    body.position.y+=.426*away+.08*Math.sin(phase.value+.157)*slow.value*jump*wind;
    body.position.z+=.969*away;
    body.position.x+=.318*hand.x*jump*wind*(1.-view);
    body.position.y+=.164*hand.y*jump*wind*(1.-view);
    body.scale.setScalar(size*(.54+.46*hover)*Math.max(.001,smooth(start-.33,start+.31,t)));
    body.updateMatrixWorld(true);
    perched=t>=land&&t<leave;
    for(const mesh of scales)mesh.visible=hover>.25;
    eyeNormal.set(.416,.111,.906).applyQuaternion(body.quaternion).normalize();
    eye.set(.162,.034,.039).applyMatrix4(body.matrixWorld).addScaledVector(eyeNormal,.039*size);
    target.copy(body.position);
    target.y+=.148*size;
    target.lerp(eye,view);
    body.localToWorld(down.copy(feet));
    return {target,eye,eyeNormal,jump,away,view};
  }
  // 与 flit 的翼拍、扭转同相，粗网格只负责触碰，成像仍由完整翅面决定。
  function trace(p,hind,sign,out){
    const x=p.x,h=p.y;
    const wave=phase.value-.611*h+.168*x-.37*hind;
    const roll=lift.value+slow.value*(.54*Math.sin(wave)+.144*Math.sin(wave+.827))
      +.161*hind+.191*slow.value*x+.11*bend.value*h;
    const fold=.028*hind+.092*x+.093*h*h-.072*hind*h+.109*bend.value*h*h;
    const sweep=.13*h*h*Math.sin(wave)*slow.value;
    const c=Math.cos(roll),s=Math.sin(roll);
    return out.set(x+sweep,h*c-fold*s,sign*(h*s+fold*c)).applyMatrix4(body.matrixWorld).project(lens);
  }
  function photograph(camera){
    lens=camera;
    screen.copy(eye).project(camera);
    heart.copy(body.position).project(camera);
    step.copy(down).project(camera);
    trace(cover[0][14*(steps+1)+steps-1],0,1,wingTip);
  }
  function near(hand,aspect){
    if(!body.visible||!lens)return false;
    const r=Math.max(.052,42/Math.max(1,ctx.canvas.clientHeight));
    const hit=p=>Math.hypot((hand.x-p.x)*aspect,hand.y-p.y);
    if(hit(heart)<r+.09)return true;
    for(const sign of [-1,1])for(let i=0;i<2;i++){
      for(const p of cover[i]){
        trace(p,i,sign,wingScreen);
        if(wingScreen.z>-1&&wingScreen.z<1&&hit(wingScreen)<r+.041)return true;
      }
    }
    return false;
  }
  function info(){
    return {butterfly:body.visible,wings:total,perched,wing:heart.toArray(),facet:screen.toArray(),wrist:step.toArray(),wingTip:wingTip.toArray(),bend:lift.value};
  }
  return {pose,photograph,near,info};
}
