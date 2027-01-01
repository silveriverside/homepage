// 濠梁的上下两面。抬头见桥洞，升到水上再从栏边看见那条鱼。
// 场景相对游动的鱼向右后方退让，石面短笔、桥墩的水线和叶子留在河岸坐标里。
import * as T from 'three';
import { V, Batch, random } from '../../lib/geometry.js';
import { caustic, depthPass } from './meridian.js';

const silt=`
float grain(vec2 p){
  vec3 s=fract(p.xyx*vec3(.1031,.1030,.0973));
  s+=dot(s,s.yxz+33.33);
  return fract((s.x+s.y)*s.z);
}
float pigment(vec2 point){
  vec2 id=floor(point);
  vec2 f=fract(point);f=f*f*(3.-2.*f);
  return mix(mix(grain(id),grain(id+vec2(1.,0.)),f.x),mix(grain(id+vec2(0.,1.)),grain(id+1.),f.x),f.y);
}
float dab(vec2 p){
  float a=pigment(p);
  float b=pigment(p*vec2(1.57,4.44)+.67*a);
  return a*.52+.48*b;
}
float scallop(float d,float w){
  return 1.-smoothstep(.06*w,w+fwidth(d),abs(d));
}
`;

const water=`
uniform float t,level,age;
uniform vec2 drop;
vec3 suspended(vec3 p,vec3 rgb,float sand){
  float z=length(u_camPos-p);
  vec3 s=p-u_camPos;
  vec3 dir=normalize(s);
  float slope=dir.y;
  float deep=max(0.,level-p.y);
  float route=z;
  if(u_camPos.y>level&&p.y<level)route*=deep/(u_camPos.y-p.y);
  if(p.y>=level)route*=clamp((level-u_camPos.y)/max(.1,p.y-u_camPos.y),0.,1.);
  float mist=1.-exp(-.029*max(0.,route-1.2));
  float light=.42+.58*smoothstep(-.51,.22,slope);
  float shaft=pow(max(0.,.5+.5*sin(.34*p.x+.37*p.y+.89*t+sin(p.x*.57)+.05*p.z)),3.);
  float sun=smoothstep(-21.,-4.,-abs(p.x+6.+p.y*.72))*light;
  vec3 blue=mix(vec3(.001,.024,.045),vec3(.005,.15,.148),light);
  blue=mix(blue,vec3(.142,.312,.199),sun*.75+.13*shaft);
  blue*=.57+.53*light;
  vec3 paint=mix(rgb,rgb*vec3(.56,.925,.96),smoothstep(0.,11.,deep));
  vec3 wet=mix(paint,blue,mist*(.62+.33*sand))+.024*shaft*sun*vec3(1.,1.,.67);
  float vapor=(1.-smoothstep(-67.,-32.,p.z));
  return mix(wet,vec3(.121,.276,.226),.77*vapor);
}
float ring(vec2 q){
  float d=distance(q,drop),g=d-3.9*age;
  return exp(-age*1.21-.42*g*g)*cos(g*7.);
}
float surface(vec2 q){
  return .119*sin(q.x*.63+.36*q.y-.93*t)+.089*sin(.69*q.y+t)+.05*cos(q.x*1.6+.71*q.y+1.24*t)
    +.041*cos(1.39*q.x-2.71*q.y-.94*t)+.21*ring(q);
}
`;

const farScene=`precision highp float;
in vec3 position;
uniform mat4 projectionMatrix,viewMatrix;
out vec3 ray;
void main(){
  vec4 q=vec4(position.xy,0.,1.);
  ray=transpose(mat3(viewMatrix))*vec3(position.x/projectionMatrix[0][0],position.y/projectionMatrix[1][1],-1.);
  gl_Position=vec4(position.xy,.999999,1.);
}`;

const wash=`precision highp float;
in vec3 ray;
${depthPass}
${silt}
${water}
void main(){
  vec3 n=normalize(ray);
  vec2 q=n.xy/max(.05,-n.z);
  vec2 v=q*vec2(3.,6.);
  float sun=length((q-vec2(-.31,.196))*vec2(1.,1.22));
  float band=exp(-2.64*sun);
  float airy=dab(v*vec2(3.,11.));
  float hill=pigment(vec2(v.x*2.34,2.73))*.29+.14*pigment(vec2(v.x*4.7,9.81));
  float pass=smoothstep(.16,.48,abs(v.x+.8));
  float ridge=.028+hill*(.33+.54*pass);
  vec3 cream=mix(vec3(.099,.37,.321),vec3(.865,.648,.326),band);
  cream+=vec3(.17,.094,.055)*airy;
  vec3 light=vec3(1.25,.73,.256)*exp(-12.*sun);
  float rough=.03*(dab(v*vec2(21.,12.))-.5);
  vec3 land=mix(vec3(.02,.096,.132),vec3(.157,.285,.21),.16+.718*band);
  vec3 paint=mix(cream+light,land,1.-smoothstep(-.005,.01,q.y-ridge-rough));
  float path=.057+pigment(vec2(v.x*1.64,1.71))*.057+rough;
  vec3 faded=mix(vec3(.008,.042,.063),vec3(.074,.225,.166),airy);
  paint=mix(paint,faded,1.-smoothstep(-.01,.003,q.y-path));
  vec3 deep=vec3(.0017,.017,.029);
  vec3 cyan=mix(vec3(.002,.059,.087),vec3(.027,.243,.237),band+.36*airy);
  float sunbeam=.53+.47*dab(vec2(q.x*27.+q.y*13.+.37*t,q.y*2.1));
  paint=mix(deep,paint,smoothstep(-.49,.05,q.y));
  vec3 pool=mix(deep,cyan+light*.37,smoothstep(-.76,.29,q.y+.17)*sunbeam);
  paint=mix(paint,pool,(1.-smoothstep(level-5.42,level+.77,u_camPos.y))*.69);
  outColor=vec4(paint,1.);
  outAux=vec4(.84,0.,0.,1.);
}`;

const walls=`precision highp float;
in vec3 position,color,normal;
uniform mat4 viewMatrix,projectionMatrix,modelMatrix;
out vec3 p,rgb,n,pos;
void main(){
  pos=position;p=(modelMatrix*vec4(pos,1.)).xyz;rgb=color;n=mat3(modelMatrix)*normal;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const ink=`precision highp float;
in vec3 p,rgb,n,pos;
${depthPass}
${caustic}
${silt}
${water}
void main(){
  vec3 N=normalize(n);
  float above=smoothstep(level-.22,level+.21,p.y+.083*sin(.76*p.x+.52*p.z));
  vec3 L=normalize(vec3(-.55,.73,.24));
  vec2 brush=pos.xy+.46*pos.z*vec2(-1.,1.);
  float grit=dab(brush*vec2(1.7,4.8)+.65*pigment(brush));
  float dotLight=max(0.,dot(N,L));
  float sky=.54+.46*N.y;
  float light=.21+.77*dotLight+.35*sky;
  vec3 c=rgb*.88;
  float night=step(.769,rgb.r)*step(.065,rgb.g)*step(rgb.b,.034);
  c*=mix(vec3(.61,.79,1.06),vec3(1.68,1.141,.64),(.4+.6*grit)*sky);
  c*=.74+.46*grit;
  vec3 stone=c*light;
  float rim=pow(1.-min(1.,abs(dot(normalize(u_camPos-p),N))),3.);
  stone+=vec3(.329,.141,.036)*rim*max(.0,-N.x)*max(.0,N.y);
  float scatter=pool(p,t);
  vec3 ice=vec3(.0026,.016,.019)+c*(.24+.36*sky+.44*scatter);
  ice+=vec3(.026,.092,.089)*scatter*sky;
  vec3 patina=mix(ice,stone,above);
  patina*=1.-.48*scallop(level+.22-p.y,.36);
  patina+=vec3(.128,.062,.031)*scallop(level+.41-p.y,.061);
  patina+=night*vec3(.71,.31,.14)*(.67+.37*grit);
  patina=suspended(p,patina,.66);
  paint(patina,p,1.);
}`;

const floorVertex=`precision highp float;
in vec3 position;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
out vec3 p;
void main(){
  p=(modelMatrix*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const shoal=`precision highp float;
in vec3 p;
${depthPass}
${caustic}
${silt}
${water}
uniform float flow;
void main(){
  vec3 point=p-vec3(flow,0.,0.);
  vec2 v=point.xz;
  float q=dab(v*.22);
  float sand=grain(floor((v+.74*q)*13.4));
  float s=cos(v.y*2.1+.87*sin(v.x*.63)+2.31*sin(.27*v.y+.64*v.x)+2.*q);
  float glass=pool(point*.86,t);
  float sun=pow(max(0.,.5+.5*sin(.44*v.x+.12*v.y+1.87*q+1.)),2.);
  float wake=1.-smoothstep(.09,.71,length((p.xz-vec2(1.37,-2.41))*vec2(.098,.34)));
  vec3 basin=mix(vec3(.003,.035,.056),vec3(.057,.134,.113),q);
  vec3 gold=mix(vec3(.018,.061,.066),vec3(.282,.294,.132),q*.74);
  vec3 c=mix(basin,gold,sun*(.73+.27*s));
  c+=vec3(.052,.042,.024)*(.122*sand+.58*q*max(0.,s));
  c*=.71+.12*s+.17*sand+.32*q;
  c+=vec3(.13,.21,.149)*glass*(.31+.62*sun);
  c*=1.-.63*wake;
  c*=.46+.49*smoothstep(-26.,2.,v.y);
  paint(suspended(p,c,.14),p,1.);
}`;

const rippleVertex=`precision highp float;
in vec3 position;
uniform mat4 viewMatrix,projectionMatrix;
uniform vec3 u_camPos;
${water}
out vec3 p;
void main(){
  p=vec3(position.x,level,position.y);
  p.y+=surface(p.xz);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

const skin=`precision highp float;
in vec3 p;
${depthPass}
${water}
${silt}
${caustic}
void main(){
  vec3 sight=normalize(u_camPos-p);
  vec2 q=p.xz;float sparkle=surface(q);
  vec2 slope=(vec2(surface(q+vec2(.055,0.)),surface(q+vec2(0.,.055)))-sparkle)/.055;
  vec3 n=normalize(vec3(-slope.x,1.,-slope.y));
  vec3 sky=reflect(-sight,n);
  float sun=smoothstep(-.76,.72,dot(sky,normalize(vec3(-.58,.22,-.78))));
  float shine=pow(max(0.,dot(sky,normalize(vec3(-.64,.57,-.78)))),76.);
  float det=pool(p,t);
  float tangle=dab((q+sparkle)*vec2(.356,1.47));
  float edge=pow(1.-min(1.,abs(dot(n,sight))),4.);
  float r=ring(q);
  float air=smoothstep(level-.4,level+.36,u_camPos.y);
  float w=pow(max(0.,.5+.5*cos(q.x*.41+q.y*.27+3.47*tangle+sparkle)),3.);
  float wave=length(slope);
  vec3 tarnish=mix(vec3(.003,.049,.063),vec3(.078,.284,.249),tangle);
  vec3 light=vec3(.48,.61,.348);
  vec3 c=mix(tarnish,light,w*.56+.19*sun);
  c+=vec3(.25,.322,.271)*det*(.21+1.65*edge);
  c+=vec3(.97,.461,.115)*smoothstep(.19,.52,wave)*edge;
  c+=vec3(1.94,1.37,.73)*shine;
  c*=.63+.53*air;
  c+=vec3(.48,.84,.56)*max(0.,r);
  float spot=length(q*vec2(.088,.14));
  float clear=(1.-smoothstep(.13,1.43,spot))*.49;
  float alpha=.057+.37*edge+.062*w+.15*det+.38*shine+.68*abs(r);
  alpha=alpha*(1.-clear)+.083*(1.-air);
  alpha*=smoothstep(.09,1.69,distance(u_camPos,p));
  paint(c,p,min(.91,alpha));
}`;

// 游丝两端受流，根留在砾石缝里。
const reed=`precision highp float;
in vec3 position;
in vec4 base,stalk,leaf;
uniform mat4 projectionMatrix,viewMatrix,modelMatrix;
uniform float t;
out vec3 p,ink;
out vec2 uv;
out float seed;
void main(){
  uv=position.xy;
  float v=uv.y;
  seed=leaf.w;
  float width=stalk.z*sqrt(max(.002,v*(1.-v)))*(.88+.12*cos(v*9.+seed));
  float turn=stalk.x+stalk.y*v+.34*cos(t*.87+seed+v*3.11);
  vec3 point=base.xyz+vec3(stalk.w*v*v,base.w*v,0.);
  point.x+=v*v*.83*sin(t*.87+seed+v*5.01);
  point.z+=v*v*.66*cos(t*.66+seed+v*3.7);
  point.xz+=uv.x*width*vec2(cos(turn),sin(turn));
  point.z+=.44*width*(1.-uv.x*uv.x);
  ink=leaf.xyz;
  p=(modelMatrix*vec4(point,1.)).xyz;
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

const grassPaint=`precision highp float;
in vec3 p,ink;
in vec2 uv;
in float seed;
${depthPass}
${silt}
${water}
${caustic}
void main(){
  float line=.5+.5*cos(26.*uv.y+uv.x*5.+seed);
  float top=smoothstep(.22,.98,uv.y);
  float spine=scallop(uv.x,.062);
  float rim=smoothstep(.86,1.,abs(uv.x));
  float s=pool(p,t);
  vec3 c=ink*(.32+.71*uv.y+.35*s+.21*line);
  c+=vec3(.158,.248,.088)*(rim*.49+.22*spine)*(.18+.87*top);
  paint(suspended(p,c,.32),p,1.);
}`;

const drifting=`precision highp float;
in vec3 position;
in vec4 origin;
in vec3 life;
uniform mat4 viewMatrix,projectionMatrix;
uniform float level,t,flow;
out vec3 p;
out vec2 uv;
out float alpha,style,focus,lit;
uniform vec2 u_focus;
void main(){
  uv=position.xy;style=life.y;lit=life.z;
  vec3 v=origin.xyz;
  v.x+=flow*.74+sin(t*.72+v.z)*.79;
  v.y=-6.6+fract((v.y+t*life.x)/11.7)*11.7;
  float a=fract(t*.143+.239*v.z);
  alpha=sin(a*3.14159)*smoothstep(-6.5,-2.,v.y)*(1.-smoothstep(level-1.,level,v.y));
  vec4 eye=viewMatrix*vec4(v,1.);
  float disco=abs(eye.z+u_focus.x)/max(u_focus.y,1.);
  focus=smoothstep(.29,1.16,disco);
  eye.xy+=uv*origin.w*(1.+2.64*focus);
  gl_Position=projectionMatrix*eye;
  p=v;
}`;

const bubbles=`precision highp float;
in vec2 uv;
in vec3 p;
in float alpha,style,focus,lit;
${depthPass}
void main(){
  float r=length(uv);
  float ring=1.-smoothstep(.026,.167,abs(r-.78));
  float d=length(uv-vec2(-.27,.44));
  float spark=1.-smoothstep(.0,.28,d);
  float pearl=max(0.,dot(uv,vec2(-.51,.8)));
  float bubble=ring*(.23+.47*pearl)+spark;
  float fragment=exp(-r*r*4.);
  float a=mix(bubble,fragment,max(step(.36,style),focus));
  vec3 c=mix(vec3(.119,.474,.432),vec3(.962,.663,.251),lit);
  c+=vec3(.71,.71,.69)*spark;
  a*=alpha*(.93-.71*focus);
  paint(c,p,a);
}
`;

// 桥券在石块自己的坐标里建，内弧、外弧和桥面保持同一个斜率。
function pier(rng,rocks,x,y,z,rise,span,side){
  const R=(a,b)=>a+(b-a)*rng();
  const pal=[0x505651,0x6b6962,0x6d756e,0x394949,0x7d776c,0x7c7565,0x6a675f];
  const pick=()=>pal[Math.floor(rng()*pal.length)];
  const tile=(d,offset)=>V(x+Math.cos(d)*span*(1.+offset),y+Math.sin(d)*rise*(1.+offset),z);
  const parts=33;
  const ink=0x20282a;
  for(let j=0;j<parts;j++){
    let step=Math.PI/parts;
    const a=j*step,b=a+step*.994;
    const p=tile(a,0),q=tile(b,0);
    const center=tile((a+b)/2,.013);
    const angle=Math.atan2(q.y-p.y,q.x-p.x);
    const w=p.distanceTo(q);
    const radius=-Math.cos(angle);
    const c=pick();
    for(let k=0;k<3;k++){
      const dx=(k-1)*w*.282;
      const base=tile(a+(b-a)*(.5+dx/w),.013);
      const path=tile(a+(b-a)*(.5+dx/w),.079);
      rocks.beam(c,base,path,.347*w,5.92);
    }
    const path=tile((a+b)/2,.105);
    rocks.beam(c,center,path,w*1.02,6.04);
    rocks.box(ink,center.x,center.y,z+.03,w+.06,.241,5.892,angle);
    for(const s of [-1,1]){
      const stripe=tile((a+b)/2,.093);
      rocks.box(0xc0a17f,stripe.x,stripe.y,z+s*3.05,w,.122,.21,angle);
      const base=tile((a+b)/2,-.007);
      rocks.box(0x958168,base.x,base.y,z+s*2.99,w,.195,.21,angle);
    }
    {
      const upper=tile((a+b)/2,.132);
      const top=y+rise+2.231-2.67*Math.pow((upper.x-x)/span,2);
      if(top>upper.y)rocks.box(c,upper.x,(upper.y+top)*.5-.35,z,1.89,top-upper.y+.71,5.48);
    }
    if(radius>0&&rng()<.36)rocks.rock(0x393d22,p.x,p.y,z+3.04,.611,.076,.239,angle);
  }
  // 两岸各自砌台阶，石块沿着水的方向错缝。
  for(const dir of [-1,1]){
    for(let i=0;i<14;i++){
      const s=span+1.44-.26*Math.cos(1.62*i);
      rocks.box(pick(),x+dir*s,y-9.9+i*.886,z,3.38,.87,6.28);
    }
  }
  const arch=t=>V(x+(t-.5)*2.41*span,y+rise+2.396-2.619*(2.41*(t-.5))**2,z+3.12);
  const count=32;
  for(let i=0;i<count;i++){
    const a=arch(i/count),b=arch((i+1)/count);
    const m=a.clone().lerp(b,.5);
    const l=a.distanceTo(b);
    const roll=Math.atan2(b.y-a.y,b.x-a.x);
    rocks.box(pick(),m.x,m.y-.522,z,l*1.039,1.35,6.22,roll);
    rocks.box(0x837565,m.x,m.y,z+.11,l*1.02,.287,6.46,roll);
    rocks.box(0x362c27,m.x,m.y-.297,z,l*1.02,.129,6.48,roll);
    for(const s of [1,-1]){
      const f=z+s*2.68;
      rocks.box(0x4a261d,m.x,m.y+1.347,f,l*1.043,.239,.29,roll);
      rocks.box(0x87402b,m.x,m.y+.51,f,l*1.032,.132,.236,roll);
      rocks.box(0x9d673a,m.x,m.y+1.466,f,l*1.042,.05,.309,roll);
      if(i%2===0){
        rocks.box(0x432720,a.x,a.y+.78,f,.31,1.84,.34);
        rocks.box(0xc49054,a.x,a.y+1.67,f,.36,.099,.38);
        rocks.rock(0x75402c,a.x,a.y+1.95,f,.168,.254,.17);
        if(s===1&&side&&i%8===4){
          const q=V(a.x+.071,a.y+2.01,f);
          const tip=V(a.x+.073,a.y+4.04,f);
          rocks.beam(ink,q,tip,.066);
          rocks.beam(ink,tip,V(a.x+.93,a.y+4.04,f),.079);
          rocks.box(ink,a.x+.75,a.y+3.42,f,.034,1.25,.034);
          rocks.rock(0xe4541b,a.x+.75,a.y+3.11,f,.44,.581,.411,.323);
          rocks.box(ink,a.x+.75,a.y+3.6,f,.667,.09,.631);
          rocks.box(ink,a.x+.75,a.y+2.58,f,.52,.113,.477);
          rocks.box(0xc44c17,a.x+.75,a.y+2.18,f,.081,.723,.07);
        }
      }
      rocks.beam(0x703528,V(a.x,a.y+.54,f),V(b.x,b.y+1.32,f),.064,.16);
      rocks.beam(0x703528,V(b.x,b.y+.54,f),V(a.x,a.y+1.32,f),.064,.16);
    }
    // 细草生在缝里，长度不超过石券。
    if(side&&rng()>.31)for(let j=0;j<3;j++){
      const c=R(-.55,.55),h=R(.23,1.68);
      rocks.beam(0x4d6125,V(a.x+c,a.y-.11,z+3.446),V(a.x+c+.17,a.y-h,z+3.322),R(.062,.125));
    }
  }
}


// 用有前后层次的叶簇压住桥脚。笔触跟树冠一起退，倒过来看仍有叶尖、飞白和枝杈。
function ochre(root,trees,ctx,make){
  const rng=random(146629);
  const R=(a,b)=>a+(b-a)*rng();
  const patches=[],tint=[],angle=[];
  for(const {tip:centre,c} of trees){
    for(let i=0;i<(ctx.quality.detail?12:23);i++){
      const q=R(0,6.283),r=Math.sqrt(rng());
      const x=centre.x+r*Math.cos(q)*2.79,y=centre.y+R(-.74,.84)+1.38*(1.-r),z=centre.z+r*Math.sin(q)*3.61;
      const light=R(.59,1.05)+.43*(1.-r);
      const col=new T.Color(c).multiplyScalar(light);
      if(i%7===0)col.lerp(new T.Color(0xffb44a),.23);
      patches.push(x,y,z,R(.71,1.83));
      tint.push(col.r,col.g,col.b);
      angle.push(R(-.61,.61),R(.36,.81),rng()*44.);
    }
  }
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  for(const [name,list,size] of [['cluster',patches,4],['leaf',tint,3],['ink',angle,3]]){
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(list),size));
  }
  g.setIndex([0,1,2,0,2,3]);g.instanceCount=patches.length/4;
  const m=new T.Mesh(g,make(`precision highp float;
    in vec3 position,leaf,ink;
    in vec4 cluster;
    uniform float t;
    uniform mat4 viewMatrix,modelMatrix,projectionMatrix;
    out vec3 p,c;
    out vec2 spot;
    out float seed;
    void main(){
      spot=position.xy;c=leaf;seed=ink.z;
      float a=ink.x+.061*cos(t+seed+cluster.x*.64);
      vec2 stroke=vec2(position.x,position.y*ink.y)*cluster.w;
      p=(modelMatrix*vec4(cluster.xyz,1.)).xyz;
      vec4 gaze=viewMatrix*vec4(p,1.);
      gaze.xy+=mat2(cos(a),sin(a),-sin(a),cos(a))*stroke;
      gl_Position=projectionMatrix*gaze;
    }`,`precision highp float;
    in vec3 p,c;
    in vec2 spot;
    in float seed;
    ${depthPass}
    ${silt}
    ${water}
    void main(){
      vec2 q=spot*vec2(5.6,7.8)+seed;
      float tooth=dab(q*.89);
      float wet=dab(q*vec2(3.2,2.1));
      float r=length(spot);
      float matte=.41+tooth*.631+wet*.19;
      if(r>matte||wet+tooth*.31<.29)discard;
      vec3 hue=c*(.63+spot.y*.23+.58*tooth+.41*wet);
      float rim=smoothstep(.81,.87,r/matte);
      hue+=vec3(.258,.085,.016)*max(0.,spot.y*.95-spot.x*.7)*rim;
      hue=mix(hue,vec3(.041,.125,.141),.46*(1.-smoothstep(-55.,-9.,p.z)));
      paint(suspended(p,hue,.4),p,1.);
    }`));
  m.frustumCulled=false;
  root.add(m);
}

function islands(batch,rng){
  const trees=[];
  for(const dir of [-1,1]){
    for(let i=0;i<138;i++){
      const x=dir*(16+rng()*34)+Math.sin(i)*4.4,z=rng()*43-32;
      const y=-8+rng()*5+Math.max(0.,Math.abs(x)-14)*.38;
      const h=1.3+4.1*rng(),w=2.91+4.14*rng();
      batch.rock(i%3===0?0x284d4b:0x364a44,x,y,z,w,h,2.35+rng()*5.24);
      batch.rock(i%3?0x556546:0x778451,x,y+h*.643,z,w*.811,h*.47,3.04);
    }
    for(let i=0;i<17;i++){
      const x=dir*(15+rng()*16),y=2.83+rng()*5.8,z=-21-rng()*27;
      const root=V(x,y-4.8,z),high=root.clone().add(V(rng()*1.81,6.88+rng()*6.4,rng()*2.44));
      batch.beam(0x352b27,root,high,.128+rng()*.28);
      for(let j=0;j<10;j++){
        const a=j*2.4;
        const tip=high.clone().add(V(Math.cos(a)*4.78,rng()*2.93-.67,Math.sin(a)*4.87));
        batch.beam(0x372821,high,tip,.122);
        const c=[0x636531,0xc09635,0x772f1e,0x4f683c,0x748643,0x6b6829][(i*4+j)%6];
        trees.push({tip,c});
        batch.rock(c,tip.x,tip.y,tip.z,1.28+rng()*1.33,.64+rng()*.54,1.94);
      }
    }
  }
  return trees;
}
function forest(group,make,rng,brief){
  const g=new T.InstancedBufferGeometry();
  const [base,stalk,leaves]=[[],[],[]];
  const sample=(a,b)=>a+rng()*(b-a);
  const p=[],index=[];
  for(let k=0;k<=16;k++){
    for(let i=-1;i<=1;i++){
      p.push(i,k/16,0);
      if(k>0&&i>-1){
        const a=k*3+1+i;
        index.push(a-4,a-1,a,a-4,a,a-3);
      }
    }
  }
  for(let j=0;j<(brief?101:176);j++){
    const place=j%7===0;
    const dir=j%2?1:-1;
    const x=place?sample(-16,16):dir*sample(9.6,24.);
    const z=place?sample(-21,-5.4):sample(-22,16.);
    const size=sample(.41,1.12)*(z>3?.73:1);
    for(let k=0;k<7;k++){
      const green=new T.Color([0x258370,0x168074,0xa2b955,0x6a943d,0xaa8038,0x79913c,0x4c7b38][k]);
      const w=sample(.31,.82)*size;
      const height=sample(1.79,7.82)*size;
      base.push(x+sample(-.62,.62),-6.95,z+sample(-.73,.73),height);
      stalk.push(sample(-2.93,2.48),sample(-2.,2.),w,sample(-2.,3.36)*size);
      leaves.push(green.r,green.g,green.b,sample(-3.14,3.14));
    }
  }
  g.setIndex(index);
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  for(const [name,data] of [['base',base],['stalk',stalk],['leaf',leaves]]){
    g.setAttribute(name,new T.InstancedBufferAttribute(new Float32Array(data),4));
  }
  g.instanceCount=base.length/4;
  const m=new T.Mesh(g,make(reed,grassPaint));
  m.frustumCulled=false;group.add(m);
}
function moteLayer(group,make,rng){
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
  g.setIndex([0,1,2,0,2,3]);
  const org=[],flow=[];
  for(let k=0;k<923;k++){
    const speck=rng();
    org.push(-31.+54.*rng(),11.7*rng(),27.*rng()-13.82,(.024+.098*rng())*(speck<.36?1:.62));
    flow.push(.21+rng()*(speck<.36?1.14:.53),speck,rng());
  }
  g.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(org),4));
  g.setAttribute('life',new T.InstancedBufferAttribute(new Float32Array(flow),3));
  g.instanceCount=flow.length/3;
  const m=new T.Mesh(g,make(drifting,bubbles,{transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  m.renderOrder=8;m.frustumCulled=false;
  group.add(m);
}

export function* riverbanks(ctx,root,shared){
  const retreat=new T.Group();
  root.add(retreat);
  const rng=random(3897416);
  const u={...shared,t:{value:0},flow:{value:0},level:{value:4.58},drop:{value:new T.Vector2()},age:{value:190}};
  const make=(vertexShader,fragmentShader,options={})=>new T.RawShaderMaterial({
    glslVersion:T.GLSL3,vertexShader,fragmentShader,uniforms:u,side:T.DoubleSide,forceSinglePass:true,...options
  });
  const distant=new T.Mesh(new T.PlaneGeometry(2,2),make(farScene,wash,{depthWrite:false}));
  distant.frustumCulled=false;distant.renderOrder=7;root.add(distant);
  const floor=new T.Mesh(new T.PlaneGeometry(208,189),make(floorVertex,shoal));
  floor.rotation.x=-Math.PI*.5;
  floor.position.set(0,-6.81,-3.6);
  root.add(floor);
  yield;
  const surface=new T.Mesh(new T.PlaneGeometry(127,138,148,142),make(rippleVertex,skin,{transparent:true,depthWrite:false}));
  surface.renderOrder=7;surface.frustumCulled=false;
  root.add(surface);
  const rocks=new Batch();
  pier(rng,rocks,1.7,.81,-16.93,7.86,13.21,true);
  pier(rng,rocks,-11.74,1.04,-55.19,4.76,19.76,false);
  yield;
  const trees=islands(rocks,rng);
  ochre(retreat,trees,ctx,make);
  rocks.mesh(retreat,make(walls,ink),false);
  yield;
  const bed=new Batch();
  for(let i=0;i<647;i++){
    const y=-6.81+rng()*.34;
    const size=.037+.81*rng()**2;
    const c=[0xa98055,0x303f43,0x2b4f4c,0x38675c,0xc88022,0x827755][i%6];
    bed.rock(c,rng()*42.-25,y,rng()*34.-21,size,.062+.41*size,.79*size,rng()*3.);
  }
  bed.mesh(retreat,make(walls,ink),false);
  yield;
  forest(retreat,make,rng,ctx.quality.detail>0);
  yield;
  moteLayer(root,make,rng);
  function draw(time,walk,age,origin){
    const flow=-3.44+5.31*walk+.687*Math.sin(time*.612);
    retreat.position.x=flow;
    u.t.value=time;u.flow.value=flow;
    u.drop.value.copy(origin);
    u.age.value=age;
  }
  return {draw,level:u.level.value};
}
