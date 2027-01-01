// 鲦鱼。胸鳍、背鳍、腹鳍、臀鳍和分叉的尾鳍都系在脊柱上。
// 在鳃盖和尾柄之间，微距里那一张错位格逐片卷成鱼身。眼球是凸出的另一层，
// 走到近处才看见虹膜里的纤维、瞳孔里的桥和镜面上掠过的亮斑。
import * as T from 'three';
import { V } from '../../lib/geometry.js';
import { caustic, meridian, depthPass } from './meridian.js';

const body=`precision highp float;
in vec3 position;
uniform mat4 viewMatrix,projectionMatrix;
${meridian}
out vec3 p;
out vec3 q;
out vec3 local;
out vec3 n;
float bell(float x){return exp(-x*x);}
vec3 skin(float s,float angle,float plate){
  float x=s;
  vec3 P;
  if(plate==0.){
    // 首尾两端加密。嘴向上开，颌线在眼下收回来。
    x=-.85-6.41*cos(s*3.14159265);
    P=mount(x,angle);
    float fin=smoothstep(5.26,5.56,x);
    P.yz=mix(P.yz,vec2(contour(x).x,0.),.97*fin);
    P.y+=(.113+.115*sin(angle))*bell((x+7.28)*2.61);
    P.z*=1.-.071*bell((x+6.94)*5.1);
    P.x-=.19*bell((x+7.19)*6.)*smoothstep(-.48,.15,sin(angle));
  }else{
    // 鳃盖后缘围着一处铰点张合。第一道深，第二道只在斜面上反光。
    float lip=1.-abs(angle)*.47;
    float edge=-4.23+.41*lip-.32*(angle-.31)*(angle-.31);
    if(plate==2.)edge-=.41;
    x=mix(-5.33+.11*sin(angle),edge,s);
    float pulse=.5+.5*sin(3.85*u_swim+1.8);
    float tilt=smoothstep(.06,.94,s)*(.084+.084*pulse)*(plate==2.?.29:1.);
    P=mount(x,angle);
    P.yz+=vec2(sin(angle),cos(angle))*(tilt+.025);
    P.x-=.048*pulse*s;
  }
  return P;
}
void main(){
  float s=position.x, a=position.y, k=position.z;
  local=skin(s,a,k);
  q=position;
  p=sweep(local);
  vec3 u=sweep(skin(s+(s>.999?-.0007:.0007),a,k))-p;
  vec3 v=sweep(skin(s,a+.001,k))-p;
  n=normalize(cross(u,v))*(s>.999?-1.:1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const lustre=`precision highp float;
in vec3 p,q,n,local;
uniform float u_swim;
${depthPass}
${caustic}
float grain(vec2 p){
  vec3 p3=fract(p.xyx*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yxz+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float grit(vec2 xy){
  vec2 u=floor(xy),a=fract(xy);
  a=a*a*(3.-2.*a);
  return mix(mix(grain(u),grain(u+vec2(1.,0.)),a.x),mix(grain(u+vec2(0.,1.)),grain(u+1.),a.x),a.y);
}
float pen(float a,float w){
  float aa=max(.001,fwidth(a)*.82);
  return 1.-smoothstep(w-aa,w+aa,abs(a));
}
void main(){
  vec3 V=normalize(u_camPos-p),N=normalize(n);
  vec3 L=normalize(vec3(-.45,.83,.34));
  float sharp=pool(p,u_swim),up=sin(q.y);
  float x=local.x,y=local.y;
  float milt=1.-smoothstep(-.87,.61,up);
  float back=smoothstep(.48,.87,up);
  vec3 shade=mix(vec3(.004,.04,.057),vec3(.398,.535,.422),milt);
  shade=mix(shade,vec3(.002,.024,.035),back*.86);
  float cheek=exp(-3.1*dot(vec2(x+5.26,y+.13),vec2(x+5.26,y+.13)));
  vec3 pearl=vec3(.431,.245,.104);
  shade=mix(shade,pearl,cheek*.57);
  float ao=1.;
  vec3 lines=vec3(0.);
  float socket=length((local.xy-vec2(-5.92,.463))*vec2(1.,.94));
  vec2 uv=local.xy+local.z*vec2(.079,.31);
  float daub=grit(uv*vec2(9.8,26.1))+.42*grit(uv*vec2(23.,41.));
  vec2 warped=uv+.039*vec2(daub,grit(uv*16.))+.0021*sin(local.yx*66.);
  float pepper=grit(warped*vec2(96.,126.));
  float freckle=grit(warped*vec2(26.,39.));
  float gloss=grit(warped*vec2(87.,181.)+daub);
  float pin=smoothstep(.72,.95,gloss)*smoothstep(.52,1.13,daub);
  shade*=.884+.195*daub+.134*pepper;
  shade+=vec3(.17,.121,.042)*pin;
  lines+=vec3(.063,.104,.103)*smoothstep(.73,.94,freckle);
  if(q.z<.5){
    float swimLine=local.y-.089+.044*sin(local.x*.53);
    float ink=exp(-swimLine*swimLine*24.);
    float arc=length((local.xy-vec2(-6.15,.43))*vec2(.53,.94));
    shade*=1.-.62*ink;
    shade+=vec3(.21,.126,.059)*pen(arc-1.02,.026)*smoothstep(-6.11,-4.73,x);
    // 下颌、上颌、口角的折光；鼻凹不从眼上穿过。
    float dx=x+7.32;
    float mouth=y-.29+.38*dx-.14*dx*dx+.08*smoothstep(.42,.93,dx);
    float smile=1.-smoothstep(.38,.737,dx);
    shade+=smile*(.16*pen(mouth+.032,.024)+.107*pen(mouth-.054,.039))*vec3(.87,.49,.22);
    shade=mix(shade,vec3(.006,.019,.021),smile*pen(mouth,.031-.021*smoothstep(.0,.74,dx)));
    float pit=length((local.xy-vec2(-6.782,.53))*vec2(.74,1.69));
    shade=mix(shade,vec3(.006,.032,.032),1.-smoothstep(.025,.058,pit));
    shade+=vec3(.111,.161,.154)*pen(pit-.064,.012);
    ao*=.68+.32*smoothstep(.468,.751,socket);
    shade=mix(shade,vec3(.001,.019,.024),.9*(1.-smoothstep(.43,.54,socket)));
    lines+=vec3(.49,.348,.163)*pen(socket-.528,.018);
    lines+=vec3(.056,.137,.17)*pen(socket-.563,.007);
    lines+=vec3(.46,.35,.188)*pen(socket-.447,.022);
    shade*=.69+.31*smoothstep(.38,.51,socket);
    // 鳞列下的侧线与细点。
    shade*=.943+.057*smoothstep(.5,1.,abs(sin(17.5*local.x+2.34*up)));
    shade+=(.404*smoothstep(.57,.86,freckle)+.147*pepper)*vec3(.031,.061,.051);
    float teeth=sin(socket*211.+1.37*daub);
    float ridge=pen(socket-.56-.009*daub,.049);
    lines+=vec3(.108,.114,.059)*(.48+.42*teeth)*ridge;
    float fleck=pen(socket-.694-.091*sin(.61+5.1*local.y),.011);
    lines+=vec3(.046,.077,.069)*fleck*daub;
  }else{
    float g=sin(11.*q.x+sin(8.*q.y)*.43);
    float rim=smoothstep(.825,.98,q.x);
    float edge=pen(q.x-.963,.012);
    float outer=pen(q.x-.995,.008);
    float arc=pen(q.x-.818,.008)*smoothstep(-.52,.13,up);
    float satin=pow(max(0.,dot(N,normalize(L+V))),15.);
    shade=mix(shade,vec3(.176,.267,.31),.41*(g*.5+.5));
    shade+=.7*satin*vec3(.77,.45,.25);
    shade*=1.-.88*rim;
    lines+=vec3(.66,.38,.069)*(edge+.59*arc)+vec3(.21,.53,.54)*outer;
    shade*=.38+.62*smoothstep(.0,.96,q.x);
    shade=mix(shade,vec3(.015,.097,.11),.46*smoothstep(-.34,.78,up));
    if(q.z>1.5)shade*=.64;
  }
  float scale=1.-smoothstep(.97,1.,abs(up));
  float facing=max(dot(N,V),0.);
  float fres=pow(1.-facing,4.)*.28;
  vec3 sheen=vec3(.37,.72,.71)*fres;
  float l=.52+.62*max(dot(N,L),0.)+.62*sharp;
  vec3 c=shade*l*ao+lines+sheen;
  c+=vec3(.11,.072,.03)*pepper*pepper*scale*.38;
  c+=vec3(.18,.43,.39)*pow(max(0.,dot(N,normalize(V+L))),39.);
  paint(c,p,1.);
}`;

// 角膜前面反射的亮窗会随着视角滑动。瞳孔留黑，把更远的梦藏在里面。
const eye=`precision highp float;
in vec3 position;
uniform mat4 projectionMatrix,viewMatrix;
${meridian}
out vec2 uv;
out vec3 p;
void main(){
  float a=position.x*6.2831853;
  uv=vec2(cos(a),sin(a))*position.y;
  vec3 lens=vec3(-5.92,.463,.756)+vec3(.461*uv.x,.453*uv.y,.397*sqrt(max(0.,1.-dot(uv,uv))));
  lens.z+=.171*uv.x-.079*uv.y;
  p=sweep(lens);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const iris=`precision highp float;
in vec3 p;
in vec2 uv;
uniform float u_swim,inside;
uniform vec2 regard;
${depthPass}
float fleck(float x){
  vec3 s=fract(vec3(x,x,x)*vec3(.1031,.103,.0973));
  s+=dot(s,s.yzx+33.33);
  return fract((s.x+s.y)*s.z);
}
float radial(vec2 v,float scale){
  float d=atan(v.y,v.x)*.159154943+.5;
  float t=d*scale;
  return mix(fleck(floor(t)),fleck(floor(t)+1.),smoothstep(0.,1.,fract(t)));
}
float rim(float d,float c,float w){return 1.-smoothstep(w*.12,w+fwidth(d),abs(d-c));}
void main(){
  vec3 V=normalize(u_camPos-p);
  vec2 look=vec2(-.113,.02)+(.054*regard+.04*sin(u_swim*1.77)*vec2(1.,.32))*(1.-inside);
  vec2 e=(uv-look)*vec2(1.,.944);
  float d=length(e);
  float a=atan(e.y,e.x+.0001);
  float r=length(uv);
  float pupil=.511+.024*cos(u_swim*2.47)+inside*.125;
  float w=radial(e+.014*sin(16.*e.yx),115.)*.7+radial(e,377.)*.3;
  float foliate=radial(e+.0021*sin(69.*e.yx),282.);
  w=clamp(w+.21*foliate-.115,0.,1.);
  float wave=sin(68.*d+3.*sin(14.*a)+w*4.);
  vec3 amber=mix(vec3(.208,.062,.021),vec3(1.12,.525,.108),w);
  amber=mix(amber,vec3(.191,.505,.391),.62*smoothstep(-.13,.61,e.y));
  vec3 c=amber*(.85+.22*wave+.74*w);
  c*=1.-.84*smoothstep(.79,.944,r);
  c+=vec3(1.53,.73,.135)*(.86*rim(d,pupil+.064*w,.044)+.48*rim(r,.827,.026));
  c+=vec3(.57,.52,.33)*rim(r,.931,.018);
  c+=vec3(.27,.16,.064)*rim(d,.727+.027*foliate,.016);
  c*=.69+.36*foliate;
  c*=.51+.49*smoothstep(-.57,.84,-uv.y);
  vec3 dark=vec3(.0017,.0037,.008)+vec3(.022,.06,.055)*smoothstep(.07,.67,d);
  c=mix(dark,c,smoothstep(pupil-.016,pupil+.046*w,d));
  vec2 glass=uv-.366*V.xy;
  float lid=smoothstep(.077,.96,glass.y)*(1.-smoothstep(.77,.93,r));
  vec3 sky=vec3(.083,.31,.382)*(.6+.4*sin(12.*glass.x+u_swim*.52));
  float arch=(glass.y-.59+.43*glass.x*glass.x+.018*sin(24.*glass.x));
  float strut=smoothstep(.93,.99,cos(glass.x*52.))*(1.-smoothstep(.02,.19,abs(arch)));
  c+=sky*lid*(1.-.92*max(strut,rim(arch,0.,.062)))*(1.-inside);
  float curl=rim(arch+.1,.0,.012);
  c+=vec3(.191,.261,.198)*curl*lid*(1.-inside);
  vec2 b=(glass-vec2(-.318,.337))*vec2(1.52,2.78);
  float gleam=exp(-27.*dot(b,b))+.16*exp(-5.*dot(b,b));
  float flash=exp(-220.*dot(glass-vec2(-.143,.234),glass-vec2(-.143,.234)));
  float crescent=rim(r,.78,.047)*smoothstep(.38,.76,-glass.y);
  c+=vec3(.89,1.,.92)*(gleam*3.71+flash*.877+crescent*.71)*(1.-inside);
  c*=1.-.61*smoothstep(.96,1.,r);
  paint(c,p,1.);
}`;

// 鳍条先从肉质的根长出，离开根部才分叉。薄膜只在两条鳍条之间透出后面的水。
const ribbon=`precision highp float;
in vec3 position;
uniform mat4 viewMatrix,projectionMatrix;
${meridian}
out vec3 p;
out vec3 q;
out float stream;
void main(){
  q=position;
  float u=position.x,v=position.y;
  float k=abs(position.z),side=sign(position.z);
  float time=u_swim;
  float pulse=3.12*time-.91*v;
  float s=2.*v-1.;
  float fluted=.011*cos(6.283185*16.*v)*u;
  float r=smoothstep(.03,1.,u);
  vec3 base,tip;
  if(k<1.5){
    // 尾柄和两叶尾鳍。中间短，上下两尖随摆幅交替张开。
    base=vec3(5.02+.21*s*s,.16+.387*s,0.);
    float b=pow(abs(s),1.31);
    float fray=.024*sin(92.*v)+.007*cos(147.*v);
    float flex=.93+.075*sin(2.79*time+1.71*s);
    tip=vec3(6.23+1.612*b-.24*b*b+fray,.11+s*(1.65+.36*b+.12*s)*flex,.164*sin(pulse+4.32*s));
    vec3 loc=mix(base,tip,vec3(u,r,u));
    loc.y+=.31*sin(3.1415926*u)*s;
    loc.z+=.18*u*sin(pulse-.56*u)*s+fluted;
    p=sweep(loc);
    stream=32.;
  }else if(k<2.5){
    // 背鳍
    base=mount(-1.01+1.87*v,1.57);
    base.y-=.14;
    tip=vec3(.172+1.83*v,1.89+.977*pow(1.-v,1.89)+.116*sin(5.*v),.12*sin(pulse+.37));
    tip.x+=.32*sin(v*3.142);
    tip.y+=.046*sin(v*59.4);
    vec3 loc=mix(base,tip,u);
    loc.x-=.212*sin(3.14*u);
    loc.z+=fluted;
    p=sweep(loc);
    stream=15.;
  }else if(k<3.5){
    // 胸鳍
    base=mount(-3.81+.59*v,-.25-.42*v);
    base.z=(base.z+.04)*side;
    tip=vec3(-1.07-.47*v-.349*v*v,-.789-1.06*v,.4*side);
    tip.z=(1.48+.423*sin(pulse*.87+side))*side;
    vec3 loc=mix(base,tip,u);
    loc.z+=side*(.14*sin(u*3.14159)+fluted);
    loc.x+=.267*sin(v*3.14)*u;
    loc.y-=u*(.21*sin(pulse+.5*side)+.037*cos(59.*v));
    p=sweep(loc);
    stream=12.;
  }else{
    float count;
    if(k<4.5){
      base=mount(-.976+.81*v,-1.57+side*.54);
      base.y+=.14;
      tip=vec3(.121+1.269*v,-2.41+.72*v,.829*side);
      count=11.;
    }else{
      base=mount(1.49+1.776*v,-1.57);
      base.y+=.19;
      tip=vec3(2.26+1.64*v,-1.84+.998*v,0.);
      count=17.;
    }
    tip.x+=.252*sin(v*3.14);
    tip.y+=.03*cos(57.3*v);
    vec3 loc=mix(base,tip,u);
    loc.z+=.15*u*sin(pulse)+fluted;
    p=sweep(loc);
    stream=count;
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const silk=`precision highp float;
in vec3 p,q;
in float stream;
uniform float u_swim;
${depthPass}
${caustic}
float line(float x,float halfWidth){
  float d=fwidth(x)*.73;
  return 1.-smoothstep(halfWidth-d,halfWidth+d,x);
}
void main(){
  float u=q.x,v=q.y,k=abs(q.z);
  float x=v*stream;
  float spine=line(abs(fract(x+.5)-.5),.063-.034*u);
  float split=abs(abs(fract(x+.5)-.5)-.18*smoothstep(.28,.84,u));
  float vein=line(split,.03)*smoothstep(.22,.69,u);
  float rib=max(spine,vein);
  float stripe=.43+.34*sin(x*3.14159+1.23)+.23*sin(x*2.11);
  float riblet=.5+.5*cos(47.*u+.88*sin(v*18.));
  float border=1.-smoothstep(.007,.092,min(v,1.-v));
  float fringe=smoothstep(.88,.99,u);
  float thick=.8*(1.-smoothstep(.12,.68,u))+.73*border+.36*fringe;
  float light=pool(p,u_swim);
  float wet=.67+.43*light+.27*stripe+.12*riblet;
  vec3 fern=mix(vec3(.026,.123,.136),vec3(.052,.321,.38),stripe);
  if(k>2.)fern=mix(fern,vec3(.33,.142,.06),.46);
  vec3 shell=mix(vec3(.29,.416,.38),vec3(.769,.285,.069),smoothstep(.37,.95,u));
  vec3 c=mix(fern,shell,max(.27*thick,.57*rib))*wet;
  c+=vec3(.524,.274,.112)*rib*(.33+.54*stripe);
  c+=vec3(.62,.32,.118)*(fringe*.38+.544*border);
  c+=vec3(.21,.384,.36)*light*.5;
  float a=.176+.22*stripe+.616*rib+.59*thick;
  paint(c,p,clamp(a,.21,.982));
}`;

function grid(g,columns,rows,pick){
  const start=g.p.length/3;
  for(let i=0;i<=columns;i++)for(let j=0;j<=rows;j++){
    g.p.push(...pick(i/columns,j/rows));
    if(i&&j){
      const v=start+i*(rows+1)+j;
      g.index.push(v-rows-2,v-1,v, v-rows-2,v,v-rows-1);
    }
  }
}

export function* minnow(school,shared){
  const focus={...shared,regard:{value:new T.Vector2()},inside:{value:0}};
  const fresh=()=>({p:[],index:[]});
  function cover(g,vertexShader,fragmentShader,order=0){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(g.p,3));geo.setIndex(g.index);
    const sheet=new T.RawShaderMaterial({
      glslVersion:T.GLSL3,uniforms:focus,side:T.DoubleSide,vertexShader,fragmentShader,
      transparent:!!order,forceSinglePass:true,depthWrite:!order
    });
    const mesh=new T.Mesh(geo,sheet);
    mesh.frustumCulled=false;mesh.renderOrder=order;
    school.add(mesh);
  }
  let g=fresh();
  grid(g,156,88,(u,v)=>[u,(2*v-1)*Math.PI,0]);
  for(const plate of [1,2])grid(g,52,63,(u,v)=>[u,-1.28+v*2.57,plate]);
  cover(g,body,lustre);
  yield;
  g=fresh();
  grid(g,120,62,(u,v)=>[u,Math.sin(v*1.57079632679),0]);
  cover(g,eye,iris);
  yield;
  for(const [ks,priority] of [[[-3,-4],3],[[1,2,5],4],[[4,3],5]]){
    g=fresh();
    for(const k of ks)grid(g,28,k===1?92:63,(u,v)=>[u,v,k]);
    cover(g,ribbon,silk,priority);
  }
  yield;
  function look(time,strength,aim,near){
    focus.regard.value.set(aim.x,aim.y);
    focus.inside.value=near;
    // 眼内的镜头跟随同一根脊柱。即使摆得最远，视线也穿过瞳孔。
    const a=(.054*aim.x+.04*Math.sin(time*1.77))*(1-near)-.113;
    const b=(.054*aim.y+.0128*Math.sin(time*1.77))*(1-near)+.02;
    const x=-5.92+.461*a;
    const y=.463+.453*b;
    const z=.756+.397*Math.sqrt(1-a*a-b*b)+.171*a-.079*b;
    const bend=x=>(.066+1.95*Math.pow(Math.max(0,(x+6.41)/14.94),3))*strength*Math.sin(3.62*time-.563*x);
    const slope=(bend(x+.015)-bend(x))/.015,cs=1/Math.hypot(1,slope);
    const lift=(.018+.047*Math.pow(Math.max(0,(x+6.41)/14.94),2))*Math.sin((3.62*time-.563*x)*.88+.77);
    return V(x-slope*cs*z,y+lift,z*cs+bend(x));
  }
  return {look};
}
