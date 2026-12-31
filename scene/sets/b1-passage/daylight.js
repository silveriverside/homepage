import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';

// 云的轮廓按视线方向求值，日轮始终在世界坐标里。明面留白，背光面分色排线。
const sky=`
uniform float light, time;
uniform vec3 sun;
varying vec3 direction;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float n(vec2 p){
  vec2 i=floor(p),s=fract(p);s=s*s*(3.-2.*s);
  return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
}
float fbm(vec2 p){return .5*n(p)+.25*n(p*2.13)+.13*n(p*4.47)+.07*n(p*9.35)+.04*n(p*19.8);}
float oval(vec2 p, vec2 c, vec2 s){return (length((p-c)/s)-1.)*min(s.x,s.y);}
float ink(float d,float size){return 1.-smoothstep(0.,max(.0004,fwidth(d)*size),abs(d));}
vec3 cloud(vec3 blue,vec2 p,float haze){
  float billow=fbm(p*vec2(14.,16.))-.49;
  vec2 q=p+vec2(.012,.052)*billow;
  float a=oval(q,vec2(-.54,.32),vec2(.17,.169));
  a=min(a,oval(q,vec2(-.669,.276),vec2(.165,.108)));
  a=min(a,oval(q,vec2(-.425,.252),vec2(.168,.123)));
  a=min(a,oval(q,vec2(-.299,.218),vec2(.111,.095)));
  a=min(a,oval(q,vec2(-.226,.178),vec2(.115,.066)));
  a=min(a,oval(q,vec2(-.42,.15),vec2(.464,.064)));
  a=min(a,oval(q,vec2(-.73,.2),vec2(.151,.095)));
  a=min(a,oval(q,vec2(-.24,.11),vec2(.337,.024)));
  a+=.013*(fbm(p*71.)-.54);
  float shade=a+.05*billow+.055*fbm(q*vec2(12.,61.));
  vec3 c=mix(vec3(.43,.51,.72),vec3(.83,.74,.81),smoothstep(-.107,-.061,shade));
  c=mix(c,vec3(1.,.87,.77),smoothstep(-.051,-.047,shade));
  c=mix(c,vec3(1.,.97,.848),smoothstep(-.018,-.015,shade));
  c=mix(c,vec3(1.,.985,.922),smoothstep(-.014,-.007,a));
  float hatch=.5+.5*sin((p.x-.45*p.y+.013*billow)*534.);
  c-=vec3(.12,.118,.08)*smoothstep(.76,.99,hatch)*(1.-smoothstep(-.086,-.044,shade));
  c-=vec3(.16,.17,.18)*ink(shade+.05,.71);
  c=mix(blue,c,(1.-smoothstep(-.0004,.001,a))*haze);
  return mix(c,vec3(.14,.234,.35),.54*haze*ink(a,1.13));
}
void main(){
  vec3 d=normalize(direction);
  float h=smoothstep(-.012,.53,d.y);
  vec3 c=mix(vec3(1.,.776,.544),vec3(.16,.705,.815),smoothstep(-.04,.31,d.y));
  c=mix(c,vec3(.034,.264,.53),h*.88);
  vec2 p=vec2(atan(d.x,-d.z),asin(d.y));
  vec2 q=p+vec2(.003*time,0.);
  float plume=fbm(vec2(q.x*3.,(q.y-.076*sin(q.x*3.))*44.));
  c+=vec3(.235,.181,.156)*smoothstep(.585,.782,plume);
  c=cloud(c,vec2(.44-q.x,p.y*.78-.041),.81);
  c=cloud(c,vec2(q.x-.033,p.y),1.);
  // 高空薄云与其下方一两道长而断续的风纹。
  float plume2=fbm(vec2(p.x*6.+time*.028,p.y*176.+6.*cos(p.x*2.)));
  c+=vec3(.183,.212,.177)*smoothstep(.692,.793,plume2);
  float r=length(d-sun);
  float cone=smoothstep(.063,.136,r);
  c=mix(vec3(.95,.84,.52),c,.51+.49*cone);
  c+=vec3(1.,.653,.255)*(.32*exp(-r*5.)+1.19*exp(-r*20.));
  c+=vec3(1.)*(1.-smoothstep(.046,.048,r));
  c*=.985+.029*hash(gl_FragCoord.xy);
  c=mix(c,vec3(1.,1.,.966),light);
  float inner=exp(-abs(r-.022)*480.)+.51*exp(-abs(r-.014)*800.);
  c-=vec3(.012,.079,.178)*inner*light*min(1.,(1.-light)*12.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

// 光学近似。以投影后的日心和画幅中心为轴，光斑在镜头转动时沿轴反向滑动。
// 坐标按画幅高度统一尺度，横竖屏的光环都保持圆形。
const lens=`
varying vec2 screen;
uniform vec2 source;
uniform float ratio, aperture, strength;
float streak(vec2 v,float angle,float reach){
  vec2 axis=vec2(cos(angle),sin(angle));
  float a=abs(dot(v,axis)),b=abs(dot(v,vec2(-axis.y,axis.x)));
  return exp(-a/reach)*(exp(-b*610.)+.26*exp(-b*103.));
}
float ghost(vec2 v,float radius){
  vec2 p=v/radius;
  float a=atan(p.y,p.x+1e-7)+.11;
  float shape=length(p)*cos(mod(a+.392699,.785398)-.392699);
  return (.38+.34*smoothstep(.62,.92,shape))*(1.-smoothstep(.74,1.12,shape));
}
void main(){
  vec2 p=screen*vec2(ratio,1.);
  vec2 s=source*vec2(ratio,1.);
  vec2 v=p-s;
  float r=length(v);
  float a=atan(v.y,v.x+1e-7);
  float f=clamp(aperture,.76,2.9);
  float rays=streak(v,.14,.48*f)+streak(v,1.71,.41*f)
           +.68*streak(v,.925,.34*f)+.72*streak(v,2.496,.33*f);
  float fine=pow(max(0.,cos(28.*a+.21*sin(23.*a))),12.)*exp(-r*6./f);
  float ring=(r-.314*f)/f;
  vec3 prism=exp(-abs(vec3(ring)-vec3(.014,.0,-.014))*87.);
  float arc=.55+.45*cos(3.*a-.71);
  vec3 glow=vec3(1.,.86,.52)*(.53*rays+.21*fine);
  glow+=prism*(.083+.31*arc)+vec3(.24,.18,.11)*exp(-abs(r-.198*f)*177.);
  glow+=vec3(.16,.36,.45)*exp(-abs(r-.321*f)*28.)*arc;
  float angle=smoothstep(.022,.41,length(s));
  float size=.83+.16*f;
  glow+=angle*(vec3(.21,.48,.37)*ghost(p+.44*s,.111*size)
    +vec3(.43,.11,.13)*ghost(p+.72*s,.062*size)
    +vec3(.24,.12,.32)*ghost(p+1.42*s,.167*size)
    +vec3(.14,.36,.42)*ghost(p+1.56*s,.051*size)
    +vec3(.43,.27,.09)*ghost(p-.37*s,.032*size)
    +vec3(.19,.12,.16)*exp(-abs(length(p+1.1*s)-.256)*184.));
  gl_FragColor=vec4(glow,strength);
}`;

export function daylight(scene,camera,sun){
  const atmosphere=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{light:{value:0},time:{value:0},sun:{value:sun}},
    vertexShader:`varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
      }`,fragmentShader:sky
  });
  scene.add(new T.Mesh(new T.SphereGeometry(208,64,48),atmosphere));
  const source=V();
  const uniforms={source:{value:new T.Vector2()},ratio:{value:1},strength:{value:0},aperture:{value:1}};
  const optics=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,uniforms,
    vertexShader:`varying vec2 screen;
      void main(){screen=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,fragmentShader:lens
  }));
  optics.frustumCulled=false;
  optics.renderOrder=15;
  scene.add(optics);
  return (t,exposure,reflect)=>{
    atmosphere.uniforms.light.value=1-exposure;
    atmosphere.uniforms.time.value=t;
    optics.visible=false;
    reflect(t);
    source.copy(camera.position).addScaledVector(sun,75).project(camera);
    uniforms.source.value.set(source.x,source.y);
    uniforms.ratio.value=camera.aspect;
    uniforms.aperture.value=.48/Math.tan(T.MathUtils.degToRad(camera.fov*.5));
    uniforms.strength.value=.71*exposure*smooth(12.15,13.38,t)*
      (1-smooth(.88,1.21,Math.max(Math.abs(source.x),Math.abs(source.y))))*(1-smooth(18.1,20.1,t));
    optics.visible=uniforms.strength.value>.001;
  };
}
