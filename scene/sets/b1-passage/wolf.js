// 门后的一匹狼。头、口鼻、鬃毛和前掌各有体积，视线先从门缝里探出来。
// 大束毛沿颅骨截面长，细的断笔跟着表面转向。只给逆光中的几束染上朱色。
import * as T from 'three';
import { V, Batch, smooth, random, lamp, TAU } from '../../lib/geometry.js';

const shadow=0x100e1c,ink=0x090914,face=0x242238,ear=0x592e3a,ochre=0x9b5250;
const pale=0x89849b,blue=0x464461,blush=0x614051;
const sphere=new T.SphereGeometry(1,28,18);
const lookAt=(rx=0,ry=0,rz=0)=>new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'));
function pigment(fur) {
  return new T.ShaderMaterial({
    side:T.DoubleSide,vertexColors:true,
    uniforms:{heat:{value:0},rim:{value:0},fibre:{value:fur?1:0}},
    vertexShader:`
      varying vec3 tint,p,n,v;
      void main(){
        tint=color;
        p=position;n=normalMatrix*normal;
        vec4 w=modelViewMatrix*vec4(position,1.);
        v=-w.xyz;
        gl_Position=projectionMatrix*w;
      }`,
    fragmentShader:`
      varying vec3 tint,p,n,v;
      uniform float heat,rim,fibre;
      float noise(vec2 uv){
        vec3 t=fract(uv.xyx*.1139);t+=dot(t,t.yzx+31.941);
        return fract((t.x+t.z)*t.y);
      }
      void main(){
        vec3 N=normalize(n),eye=normalize(v);
        if(dot(N,eye)<0.)N=-N;
        float depth=dot(eye,N);
        float left=dot(N,normalize(vec3(-.81,.43,.34)));
        float right=dot(N,normalize(vec3(.83,.51,.07)));
        float roll=pow(max(.0,1.-depth),1.71);
        vec2 d=vec2(abs(p.x),p.y+sin(13.*p.x+7.*p.z)*.007);
        vec2 brush=vec2(d.y+.24*d.x+.24*p.z+.013*sin((d.x+d.y)*31.),d.x);
        float ink=noise(floor(mix(brush*vec2(281.,32.),d*vec2(194.,281.),1.-fibre)));
        float cool=.29+.48*smoothstep(-.64,.64,left)+.37*smoothstep(.58,.86,left);
        float warm=.11+.76*smoothstep(.31,.96,right);
        vec3 base=tint*vec3(cool+.3*warm,cool*.93,cool*1.17);
        float fur=mix(.78,1.22,ink)*(.93+.07*cos(brush.x*82.));
        vec3 col=base*mix(1.,fur,fibre);
        col+=vec3(.37,.081,.053)*rim*roll*smoothstep(.02,.88,right)*(.29+.63*ink);
        col+=vec3(.11,.19,.38)*roll*smoothstep(.04,.9,left)*(.06+.11*ink);
        col+=vec3(.58,.061,.031)*heat*(.46*warm+.03)*(1.-.32*depth);
        float lift=.18+.82*rim;
        gl_FragColor=vec4(col*lift*mix(.285,1.,smoothstep(-1.46,-.53,p.y+.194*p.z)),1.);
        #include <colorspace_fragment>
      }`
  });
}

// 每圈由中心高度、半宽、上缘、下缘、前伸距离给出。眼窝在截面上挖进去。
function skull(batch) {
  const head=[
    [.08,.29,.44,.56,-.83],[.028,.79,.997,.99,-.55],[.04,.945,1.017,1.089,-.24],
    [.075,.978,.923,1.008,.036],[.063,.83,.859,.98,.32],[.029,.728,.719,.836,.47],
    [-.023,.612,.536,.703,.568],[-.167,.441,.39,.571,.68],[-.25,.335,.27,.418,.837],
    [-.339,.319,.238,.316,1.074],[-.39,.302,.191,.28,1.218],[-.393,.234,.155,.211,1.328],
    [-.392,.165,.11,.183,1.383]
  ];
  const section=(j,u,out)=>{
    const [y,w,high,low,z]=head[j];
    const dx=Math.sin(u),dy=Math.cos(u);
    const x=w*dx,h=y+(dy>0?high:low)*dy;
    const hollow=.146*Math.exp(-(((Math.abs(x)-.46)/.217)**2+((h-.099)/.19)**2+((z-.51)/.34)**2));
    return out.set(x,h,z-hollow);
  };
  const n=40,g=new T.BufferGeometry(),p=[],index=[],v=V();
  for(let j=0;j<head.length;j++)for(let i=0;i<n;i++){
    section(j,i*TAU/n,v);
    p.push(v.x,v.y,v.z);
    if(j){
      const a=(j-1)*n+i,b=(j-1)*n+(i+1)%n;
      index.push(a,a+n,b,b,a+n,b+n);
    }
  }
  g.setIndex(index);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();
  batch.add(g,face,V(),V(1,1,1));
  batch.add(sphere,0x34233a,V(0,-.411,1.337),V(.157,.139,.066));
  return g;
}


// 几何和毛根共用同一组横截面，避免转头时额头露出一片光秃的底。
function coatOnSkull(data,rand,lite) {
  const mesh=data.geometry,vert=mesh.attributes.position,axis=mesh.attributes.normal;
  const pick=(a,b)=>V().fromBufferAttribute(a,b);
  const point=(i,j,u,v)=>{
    const x=i*40+j,y=i*40+(j+1)%40;
    return pick(vert,x).lerp(pick(vert,y),u).lerp(pick(vert,x+40).lerp(pick(vert,y+40),u),v);
  };
  const fur=new Batch();
  for(let k=0;k<(lite?5200:11300);k++){
    const i=1+Math.floor(10.86*rand());
    const j=Math.floor(40*rand()),u=rand(),v=rand();
    const p=point(i,j,u,v),h=p.y,x=Math.abs(p.x);
    if(h<-.68||h<-.22&&x>.53||h<-.46&&p.z>1.14)continue;
    const sign=p.x<0?-1:1;
    if(Math.pow((x-.428)/.216,2)+Math.pow((h-.128)/.165,2)<1.01)continue;
    const factor=1-smooth(.47,1.33,p.z);
    const n=pick(axis,i*40+j).normalize();
    if(n.dot(p)<0)n.negate();
    p.addScaledVector(n,.004+.024*rand());
    const direction=point(i-1,j,u,v).sub(p);
    const col=rand();
    direction.x+=sign*(.016+.34*x)*(.86*rand()+.41);
    direction.y+=.02+.038*factor;
    const patch=1.-smooth(.023,.125,Math.abs(x-.17-.13*h));
    const tip=p.clone().addScaledVector(direction.normalize(),(.041+.121*factor)*(.51+.82*rand()));
    tip.addScaledVector(n,.021+.063*rand()*factor);
    const dark=p.z>.63&&h>-.26?0x302d44:0x312844;
    const pale=p.z>.73&&h<-.319?0x957278:0x695168;
    const c=col<.12*patch+.029?pale:col<.39?dark:col<.71?0x201c33:shadow;
    filament(fur,p,tip,(.004+.008*factor)*(.46+rand()),c,sign*.009*rand());
  }
  return fur;
}

function filament(batch,start,end,span,c,twirl=.019){
  const half=start.clone().lerp(end,.45);half.x+=twirl;
  const tangent=V(end.y-start.y,start.x-end.x,0).normalize().multiplyScalar(span);
  const a=start.clone().addScaledVector(tangent,.24),b=start.clone().addScaledVector(tangent,-.24);
  tangent.multiplyScalar(.77);
  half.z+=.012;
  const l=half.clone().add(tangent),r=half.clone().sub(tangent);
  batch.face(c,b,a,l,r);batch.face(c,r,l,end);
}
function earTuft(head,s,random) {
  const group=new T.Group(),shade=new Batch();
  const start=V(s*.48,.726,-.127);
  // 耳背的折线围住暖色的耳窝，轮廓上单独加分叉的毛。
  const shape=[[-.2,.02,-.04],[-.091,.32,-.02],[.14,.6,.03],[.329,.746,-.051],
    [.411,.621,.06],[.462,.45,.025],[.468,.16,-.014],[.418,-.28,.0],[.01,-.141,.13]];
  const at=i=>{const [x,y,z]=shape[i];return V(s*x,y,z);};
  const center=V(s*.155,.205,.179);
  for(let i=0;i<shape.length;i++){
    const a=at(i),b=at((i+1)%shape.length);
    shade.face(i>3?shadow:blue,a,b,center);
    shade.face(ink,a,b,V(s*.09,.12,-.19));
    if(i>5)continue;
    for(let j=0;j<23;j++){
      const u=random(),p=a.clone().lerp(b,u);
      p.z+=.012;
      const q=p.clone().add(V(s*(i>2?1:-1)*(.019+random()*.065),.054+random()*.083,-.011));
      filament(shade,p,q,.004+.013*random(),random()>.78?blush:shadow,.013*s);
    }
  }
  const crest=V(s*.153,.194,.246);
  for(const [u,v]of [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]]) {
    const a=at(u).lerp(crest,.246),b=at(v).lerp(crest,.246);
    a.z+=.046;b.z+=.046;
    shade.face(v<4?ear:deepRed,a,b,crest);
  }
  for(let j=0;j<115;j++){
    const p=V(s*(-.004+random()*.401),-.105+random()*.263,.127+random()*.13);
    const q=V(s*(-.046+.29*random()),p.y+.119+random()*.257,.263);
    filament(shade,p,q,.006+random()*.012,j%8?shadow:blush,.013*s);
  }
  shade.mesh(group,pigment(true),false);
  group.position.copy(start);
  head.add(group);
  return group;
}
const deepRed=0x321828;

// 眉、颧、两颊和胸鬃的走向分开。越靠外毛束越长；短笔只挑亮根部，不给整脸描边。
function mane(batch,rand,s,lite) {
  const tone=(palette,v)=>palette[Math.floor(Math.min(.999,v)*palette.length)];
  const fur=[0x1a192b,0x252238,0x242037,0x37334f,0x201d33,0x423b51,0x363048];
  const cheek=[0x544359,0x675460,0x363049,0x4a415b,0x493e55,0x887380];
  // 身后的颈毛从耳下到锁骨。背光的少数毛尖露出暗红。
  for(let i=0;i<(lite?470:1050);i++){
    const u=rand(),v=rand(),span=(.09+.16*rand())*(1.1-.37*u);
    const x=.496+.375*Math.sin(Math.PI*u)+.117*rand();
    const p=V(s*x,.72-1.771*u,-.365+.48*v);
    const q=p.clone().add(V(s*(.251*rand()+.237+.089*Math.sin(4.85*u)),-.161-.67*u-rand()*.32,-.07));
    const c=i%17? tone(fur,rand()):s>0?ear:blue;
    filament(batch,p,q,span*(i%3 ? .22:.51),c,.064*s*rand());
  }
  for(let i=0;i<(lite?590:1460);i++){
    const u=rand(),v=rand();
    const height=.56-1.19*u;
    const x=.27+(.34+.245*Math.sin(u*3.1))*v;
    const z=.706-.41*v**2-.19*Math.abs(height+.055)+.017*rand();
    if(((x-.447)/.211)**2+((height-.129)/.155)**2<1.1)continue;
    const p=V(s*x,height,z);
    const shade=1-smooth(.09,.43,Math.abs(height+.32-.043*v));
    const c=tone(rand()<shade*.57?cheek:fur,rand());
    const q=p.clone().add(V(s*(.069+.253*v)*(.57+rand()*.88),.062-.47*u-.138*rand(),-.127-.112*v));
    filament(batch,p,q,(i%4 ? .006:.023)*(.39+rand()),c,(.024+.032*v)*s);
  }
  // 额心的暗线到额角再分流。另一束浅毛绕过眼下，接回鼻梁。
  for(let i=0;i<(lite?340:820);i++){
    const x=rand()**1.36*.72,h=.123+.79*rand();
    const y=h+.136*x;
    if(y>.97-.41*x*x||h<.28&&x>.195&&x<.68)continue;
    const z=.677-.51*x*x-.73*h*h;
    const p=V(s*x,y,z+.061*rand());
    const q=p.clone().add(V(s*(.048+.22*x)*rand(),.083+rand()*.161,-.16-.08*x));
    const palette=x>.27&&h<.33?cheek:fur;
    filament(batch,p,q,i%5 ? .004:.014,x<.078?shadow:tone(palette,rand()),-.008*s);
  }
  for(let j=0;j<(lite?277:515);j++){
    const u=rand(),v=rand(),k=rand();
    const p=V(s*(.154+.191*u),-.16-.228*u-.181*v,.82+.46*v-.171*u);
    const q=p.clone().add(V(s*(.097+.13*u),-.054-.122*k,-.131));
    filament(batch,p,q,.0045+.012*rand(),tone(cheek,k),.012*s);
  }
}


// 颈毛从头后往胸前披下，肩线向廊下的暗处收。用二层分叉，不把领圈削成圆弧。
function neck(batch,s,rand,lite) {
  for(let i=0;i<(lite?655:1680);i++){
    const u=rand(),h=rand();
    const x=.027+(.833+.423*h)*u;
    const y=.57-h*(2.3-.74*u)-.49*u;
    const z=.35-.65*u**3-.198*h+.17*rand();
    const l=.13+.43*rand()+u*.36;
    const v=.36-Math.abs(.441-h);
    const fall=.09+l*rand();
    const p=V(x*s,y,z);
    const q=V((x+l*v+.073*u)*s,y-fall,z-.104-.031*rand());
    const c=rand()>.43?shadow:0x212034;
    const k=rand()>.53?0x151622:ink;
    const tint=h<.72&&rand()<.068?0x393449:h<.45?c:k;
    filament(batch,p,q,i%3 ? .032:.104,tint,-.056*s);
    if(i%4===0){
      const a=q.clone().add(V(-.063*s,.117,.034));
      filament(batch,p,a,.006,rand()>.354?0x373046:blush,-.033*s);
    }
  }
}

function mask(batch,s,rand,lite){
  // 眼下留一道暗泪沟，前额顺着鼻梁走。沿着截面再补一层短毛，遮住大笔的齐根。
  for(let j=0;j<(lite?271:682);j++){
    const t=rand(),a=rand();
    const x=(.069+.17*t)*Math.sqrt(a),y=.458-t*.684-.039*rand();
    const z=.62+.588*t**2.78-.186*a*t-.27*y*y+.04*rand();
    const p=V(x*s,y,z);
    const q=p.clone().add(V(s*(.031+.018*a),.061+.089*rand(),-.103));
    filament(batch,p,q,.004+rand()*.011,j%5===0?blue:j%7===0?blush:0x27233b,.012*s);
  }
  for(let j=0;j<(lite?165:357);j++){
    const u=rand(),k=rand();
    const x=.27+u*.418,h=.173+.117*u+.114*k;
    const z=.689-.12*u*u-.047*k+.051*rand();
    const p=V(x*s,h,z);
    const q=p.clone().add(V(s*(.06+rand()*.13),.009+.134*k,-.036-.066*u));
    filament(batch,p,q,rand()*.011+.004,j%4===0?0x574456:j%13===0?0x7e6269:shadow,.014*s);
  }
  for(let j=0;j<(lite?195:430);j++){
    const u=rand(),k=rand(),x=.257+u*.492;
    const y=.038+.09*u-.21*k-.059*Math.sin(3*u);
    const z=.657-.106*u*u+.053*k+.053*rand();
    const p=V(s*x,y,z);
    const q=p.clone().add(V(s*(.056+.083*rand()),-.061-.111*rand(),-.106));
    filament(batch,p,q,.007+.006*rand(),j%7?shadow:0x493447,-.014*s);
  }
}

function iris(head,s,map) {
  const local=new T.Group();
  local.position.set(.434*s,.125,.636);
  local.rotation.z=.245*s;
  local.rotation.y=.138*s;
  const orbit=new Batch();
  orbit.add(sphere,ink,V(),V(.206,.107,.074));
  const lashes=new Batch(true);
  for(const sign of [-1,1])for(let j=0;j<24;j++){
    const point=(i,w)=>{
      const q=i/24,u=2*q-1,r=Math.max(0,1-u*u)**.79;
      return V(.226*u,sign*(.084*r+w),.12-.082*u*u);
    };
    lashes.face(sign<0?shadow:ink,point(j,.0),point(j+1,0),point(j+1,.034),point(j,.034));
  }
  orbit.mesh(local,new T.MeshBasicMaterial({vertexColors:true,fog:false}),false);
  lashes.mesh(local,new T.MeshBasicMaterial({vertexColors:true,fog:false,side:T.DoubleSide}),false);
  const disk=new T.ShaderMaterial({
    uniforms:{gaze:{value:new T.Vector2()},light:{value:1}},
    vertexShader:`varying vec2 at;
      void main(){
        at=uv*2.-1.;
        vec3 p=position;
        p.z+=.117-.083*at.x*at.x;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform vec2 gaze;uniform float light;
      varying vec2 at;
      void main(){
        vec2 p=(at-gaze)*vec2(1.92,1.);
        float a=atan(p.y,p.x+.0001),r=length(p);
        float lid=pow(max(.0,1.-at.x*at.x),.79);
        if(abs(at.y)>.776*lid)discard;
        float sparkle=.06*sin(a*53.)+.027*sin(a*152.-r*11.)+.04*cos(16.*a+5.*r);
        vec3 amber=mix(vec3(.991,.58,.09),vec3(.71,.106,.037),smoothstep(.17,.91,r+sparkle));
        vec3 iris=mix(amber,vec3(.16,.037,.026),smoothstep(.75,1.017,r));
        vec3 col=mix(vec3(.006,.004,.01),iris,smoothstep(.388,.439,r));
        col+=vec3(1.,.95,.68)*smoothstep(.89,1.,1.-length(p-vec2(-.144,.339))*.56);
        col+=vec3(.61,.31,.06)*smoothstep(.93,1.,1.-length(p-vec2(.29,.144))*.82);
        col*=.39+.71*(1.-smoothstep(.36,.9,at.y));
        gl_FragColor=vec4(col*light,1.);
        #include <colorspace_fragment>
      }`
  });
  const eye=new T.Mesh(new T.PlaneGeometry(.45,.219,28,3),disk);
  local.add(eye);
  head.add(local);
  const glare=lamp(local,map,V(0,0,.127),.96,.19,0xff6228);
  return (focus,heat,blink)=>{
    local.scale.y=.816-.51*blink;
    disk.uniforms.gaze.value.set(focus-s*.087,-.079);
    disk.uniforms.light.value=.52+.64*heat;
    glare.material.opacity=.087+.16*heat;
  };
}

// 黑鼻占住最前面的轮廓。下颌藏在长吻后，近身时才低头和张口。
function snout(head,batch,surface,rand) {
  const jaw=new T.Group(),lip=new Batch();
  jaw.position.set(0,-.364,.294);
  head.add(jaw);
  lip.add(sphere,shadow,V(0,-.273,.382),V(.414,.232,.631),lookAt(.123));
  lip.add(sphere,0x100817,V(0,-.188,.515),V(.373,.141,.517));
  lip.add(sphere,0x6f2431,V(0,-.175,.63),V(.29,.088,.413),lookAt(.034));
  for(const s of [-1,1]){
    lip.add(sphere,0x392f41,V(s*.156,-.329,.723),V(.17,.104,.253),lookAt(.21,-s*.203));
    const tooth=new T.ConeGeometry(.037,.179,13);
    batch.add(tooth,0xb89b86,V(s*.245,-.64,1.087),V(1.,1.17,.95),lookAt(2.93,s*.14,.1*s));
    lip.add(tooth,0x81625f,V(s*.22,-.112,.864),V(.971,1.11,.88),lookAt(-.33,-.07,.11*s));
    for(let k=0;k<4;k++){
      const x=.027+.058*k;
      batch.add(tooth,0x927066,V(s*x,-.626,1.126-.13*x),V(.734,.473,.66),lookAt(3.14,.09));
    }
    batch.add(sphere,0x4c4257,V(s*.149,-.412,1.074),V(.19,.174,.274),lookAt(.23,-s*.196,-s*.122));
    // 唇边极短的毛覆盖在上颌和犬齿根部。须根跟着两侧的圆弧收进鼻端。
    const lipHair=random(s===1?477:619);
    for(let i=0;i<454;i++){
      const a=lipHair()*.46*Math.PI,r=Math.sqrt(lipHair());
      const x=.055+.22*r*Math.cos(a),y=-.422-.131*r*Math.sin(a);
      const z=1.362-.21*x-.68*(x-.147)**2-.977*(y+.419)**2;
      const p=V(s*x,y,z),q=V(s*(x+.022+.071*lipHair()),y-.062*lipHair(),z-.017-.029*lipHair());
      filament(batch,p,q,.003+.007*lipHair(),i%15?i%3?0x443448:0x594459:0x786076,.016*s);
    }
    for(let i=0;i<16;i++){
      const x=.154+rand()*.113,y=-.389-rand()*.106;
      const z=1.377-.217*x-.633*(x-.147)**2-.811*(y+.419)**2;
      const p=V(s*x,y,z);
      batch.add(sphere,ink,p,V(.004,.004,.005));
      if(i%3===0){
        const q=V(s*(x+.349+rand()*.16),y-.059-rand()*.18,z+.053);
        filament(batch,p,q,.0022,0x70637c,.006*s);
      }
    }
  }
  lip.mesh(jaw,surface,false);
  const nose=new Batch();
  nose.add(sphere,0x140f1c,V(0,-.296,1.325),V(.214,.151,.128),lookAt(-.069));
  nose.add(sphere,ink,V(0,-.37,1.362),V(.104,.116,.068));
  for(const s of [-1,1]){
    nose.add(sphere,0x070612,V(s*.101,-.321,1.427),V(.064,.028,.024),lookAt(.13,.38*s,.41*s));
    const crest=V(s*.141,-.264,1.42);
    nose.beam(0x40273e,crest,V(s*.071,-.268,1.451),.0034);
    nose.beam(0x64314a,crest,V(s*.151,-.27,1.411),.0045);
    for(let j=0;j<18;j++){
      const x=.19*rand(),y=-.251+.093*rand();
      const z=1.325+.128*Math.sqrt(Math.max(0,1.-(x/.214)**2-((y+.296)/.151)**2));
      nose.add(sphere,0x382737,V(s*x,y,z),V(.006,.003,.002));
    }
    nose.beam(0x1a1222,V(0,-.472,1.391),V(.006*s,-.57,1.23),.012);
    nose.beam(0x29192d,V(0,-.59,1.243),V(.22*s,-.571,1.214),.013);
  }
  nose.mesh(head,surface,false);
  return jaw;
}

// 四趾各沿弧线收尖，迎面时先见角质边缘，随后是趾垫。残光跟随爪尖在镜头前划过的轨迹。
function forepaw(root,rand,camera) {
  const paw=new T.Group(),fur=new Batch(),claws=new Batch(),pads=new Batch();
  const red=0xfa1a2e,vermilion=0xb50f2d;
  const tips=[],cuts=[],v=V(),prev=V(),early=new T.Matrix4();
  root.add(paw);
  fur.add(sphere,0x561527,V(0,-.437,-.122),V(.76,.68,.39),lookAt(.31,-.1,.05));
  fur.add(sphere,0x351125,V(-.12,-1.14,-.55),V(.564,1.22,.57),lookAt(.58,.06,-.19));
  pads.add(sphere,0x92182d,V(.0,-.498,.202),V(.49,.423,.156));
  for(let j=0;j<4;j++) {
    const s=j-1.5,u=.42*s,y=.066-.209*Math.abs(s),z=.082-.04*Math.abs(s);
    fur.add(sphere,0x84172a,V(u,y,z),V(.223,.326,.214),lookAt(.37,.079,-s*.116));
    pads.add(sphere,vermilion,V(u,y,z+.162),V(.143,.184,.093));
    const r=.122-.011*Math.abs(s);
    const curve=new T.CatmullRomCurve3([
      V(u,y+.112,z+.1),V(u+.033*s,y+.324,z+.21),V(u+.062*s,y+.493,z+.408),
      V(u+.092*s,y+.61,z+.568),V(u+.123*s,y+.66,z+.76)
    ]);
    tips.push(curve.getPoint(1));cuts.push(V());
    // 双脊，向上推起的面更亮，向掌心的面更暗。尖部连续收束。
    const at=(t,a)=>{
      const p=curve.getPoint(t),v=curve.getTangent(t);
      const width=r*(1.021-t**1.29)*(1+.028*Math.sin(t*12));
      return p.addScaledVector(V(1,0,0),width*Math.cos(a)*.76)
        .addScaledVector(V(0,v.z,-v.y).normalize(),width*Math.sin(a)*1.26);
    };
    for(let k=0;k<18;k++)for(let i=0;i<16;i++) {
      const a=TAU*i/16,b=TAU*(i+1)/16;
      const u=k/18,v=(k+1)/18;
      const hue=i===4||i===14?0xff8751:i===10||i===9?0x85031a:i===7||i===15?0xff6d43:red;
      claws.face(hue,at(u,a),at(v,a),at(v,b),at(u,b));
    }
    for(let k=0;k<292;k++){
      const a=rand()*TAU;
      const p=V(u+(.148+.083*rand())*Math.cos(a),y+.241*Math.sin(a),z+.1*rand());
      const q=p.clone().add(V((.029+.064*rand())*Math.cos(a),.065*Math.sin(a)-.127*rand(),-.028));
      filament(fur,p,q,.011*rand(),k%4?0x891229:0xcd1c2f,.017*s);
    }
  }
  for(let k=0;k<840;k++){
    const a=rand()*TAU,u=rand();
    const p=V(.68*Math.cos(a)*u,-.51+.62*Math.sin(a)*u,.195-.099*u);
    const q=p.clone().add(V(.041+.204*u*Math.cos(a),.163*Math.sin(a)-.197*rand(),.013));
    filament(fur,p,q,.041*rand(),k%5?0x600b21:0xaa0e29,.046*u);
  }
  const redMetal=pigment(false);
  redMetal.uniforms.rim.value=.77;
  const gradient=pigment(true);
  claws.mesh(paw,redMetal,false);
  pads.mesh(paw,redMetal,false);
  fur.mesh(paw,gradient,false);
  const pose=t=>{
    const a=smooth(7.824,8.567,t);
    const k=smooth(7.86,8.54,t);
    paw.rotation.set(-.057-.198*a,-.14+.37*k,-.78+.114*k);
    paw.position.set(-1.051+1.462*k,-.693+2.582*k,-31.39+2.24*a+.166*smooth(8.073,8.237,t));
    const s=.58+.417*a;
    paw.scale.setScalar(s);
    paw.updateMatrix();
    return a;
  };
  const swipe=t=>{
    // 由当前爪尖和三十分之一秒前的爪尖求屏上运动方向。
    // 越过镜头的瞬间固定投影，升起的白光沿这几个切面展开。
    const stop=Math.min(t,8.355);
    pose(stop-.033);
    early.copy(paw.matrix);
    pose(stop);
    for(let i=0;i<4;i++){
      v.copy(tips[i]).applyMatrix4(paw.matrix).project(camera);
      prev.copy(tips[i]).applyMatrix4(early).project(camera);
      const slope=T.MathUtils.clamp(camera.aspect*(v.x-prev.x)/Math.max(.021,v.y-prev.y),-.74,1.11);
      cuts[i].set(v.x*camera.aspect,v.y,slope);
    }
    const a=pose(t);
    paw.visible=a>.001;
    gradient.uniforms.rim.value=a;
    gradient.uniforms.heat.value=.15+.63*a;
    redMetal.uniforms.heat.value=.27+.33*a;
    return a;
  };
  swipe.cuts=cuts;
  return swipe;
}

export function* wolf(root,map,lite,camera) {
  const head=new T.Group(),shadowBody=new Batch(),rand=random(8764);
  const shoulders=new T.Group(),brow=new Batch(),colors=pigment(true),surface=pigment(false);
  root.add(head,shoulders);
  const pupils=[],ears=[];
  const base=skull(brow);
  yield;
  coatOnSkull({geometry:base},rand,lite).mesh(head,colors,false);
  base.dispose();
  const mouth=snout(head,brow,surface,rand);
  for(const s of [-1,1]){
    yield;
    pupils.push(iris(head,s,map));
    ears.push(earTuft(head,s,rand));
    shadowBody.add(sphere,0x0c0c19,V(s*.462,-.692,-.896),V(.632,1.238,.68),lookAt(-.34,-.06,s*.43));
    // 胸廓的阴面一直连到地上。一只前肢先抵住门槛，另一只离地。
    shadowBody.add(sphere,0x11101b,V(s*.45,-1.244,-.58),V(.368,.824,.493),lookAt(.097,-.12,-.12*s));
    shadowBody.add(sphere,0x0f0c15,V(s*.51,-1.846,-.31),V(.287,.179,.43),lookAt(.06,-.14*s));
    const pelt=new Batch();
    neck(pelt,s,rand,lite);
    mane(pelt,rand,s,lite);
    mask(pelt,s,rand,lite);
    pelt.mesh(head,colors,false);
  }
  yield;
  brow.mesh(head,surface,false);
  shadowBody.mesh(shoulders,surface,false);
  const paw=new T.Group();
  root.add(paw);
  const swipe=forepaw(paw,rand,camera);
  const state={wolf:false,paw:0,breath:0,cuts:swipe.cuts};
  const hide=()=>{state.wolf=false;state.paw=0;state.breath=0;head.visible=shoulders.visible=paw.visible=false;};
  hide();
  return (t,sg,age,look,motion)=>{
    if(sg||t<6.35||t>=8.72){hide();return state;}
    state.wolf=true;
    head.visible=shoulders.visible=paw.visible=true;
    const bend=smooth(7.19,7.84,t),leap=smooth(7.81,8.39,t);
    const twist=smooth(7.23,7.74,t);
    const breath=Math.sin(4.2*age+1.2)*.024*motion;
    state.breath=breath;
    const size=1.01+.16*leap-.062*(1-smooth(.41,1.47,camera.aspect));
    head.position.set(.582-.694*bend+.261*leap,1.861+breath-.082*bend+.17*leap,-32.85+1.09*bend+.37*leap);
    head.rotation.set(.121+.076*bend-.221*leap,-.261+.478*twist-.414*leap,-.123+.151*twist-.096*leap);
    head.scale.setScalar(size);
    shoulders.position.copy(head.position);
    shoulders.position.y=1.708+.096*leap;
    shoulders.rotation.y=.18*head.rotation.y;
    mouth.rotation.x=.031+.45*smooth(7.48,8.19,t)+breath;
    ears[0].rotation.z=.102+.119*leap-.038*motion*Math.cos(age*8.14);
    ears[1].rotation.z=-.236-.24*leap;
    const pulse=smooth(7.22,7.6,t),rise=smooth(7.962,8.37,t);
    const rim=.11+.76*pulse;
    for(const mat of [colors,surface]){
      mat.uniforms.rim.value=rim;
      mat.uniforms.heat.value=.151*rise;
    }
    for(const group of ears)group.children[0].material.uniforms.rim.value=rim;
    for(const pupil of pupils) pupil(.153-.28*twist+.124*leap+.073*look.x,pulse,.3*leap);
    state.paw=swipe(t);
    return state;
  };
}
