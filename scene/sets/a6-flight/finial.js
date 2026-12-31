// 望台前的一片彩瓦。按第一幕 canopy 的曲面求每片瓦的落点和斜率，
// 远处只有釉面随视角亮起，推近才分出同心生长纹、脊和片与片的重叠。
import * as T from 'three';
import { V, smooth, lamp, random } from '../../lib/geometry.js';
import { dismantle } from '../../shell/backstage.js';
import { assembly, attributes, shellForm, facet } from './lamella.js';
import { pigment, structuralColour, vertexFrame } from './pigment.js';

const vertexShader=`${attributes}
uniform mat4 viewMatrix,projectionMatrix;
uniform float u_time,u_pick;
${vertexFrame}
${shellForm}
void main(){
  vec2 ab=i_ab;
  float x=ab.x/2.12;
  float dy=1.13*(1.-ab.y)*(1.-ab.y)+.22*x*x*x*x*ab.y;
  float slope=(-2.26*(1.-ab.y)+.22*x*x*x*x)/1.89;
  vec3 n=normalize(vec3(-.88*x*x*x*ab.y/2.12,1.,-slope));
  vec3 ay=normalize(vec3(.083*sin(ab.x*3.)+i_ang.y,slope,1.));
  vec3 ax=normalize(cross(ay,n));
  float tilt=i_ang.x+.022*sin(ab.x*2.7+u_time*2.)*u_pick;
  vec3 ay2=ay*cos(tilt)+n*sin(tilt);
  vec3 az2=n*cos(tilt)-ay*sin(tilt);
  vec3 center=vec3(.58+ab.x,8.515+dy,-.46+ab.y*1.89)+n*i_geo.w;
  ${facet}
  gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`;
const fragmentShader=`${structuralColour}
uniform float u_pick,u_near,u_active;
out vec4 outColor;
void main(){
  vec3 c=pearl();
  float a=length(vec2((v_ab.x-.32)*.49,(v_ab.y-.58)*1.82));
  float glint=exp(-11.*abs(a-.11-.22*sin(u_time*2.71)));
  float f=.43+1.31*glint*(1.+u_pick);
  float rim=smoothstep(.67,1.,length(v_uv));
  vec3 dusk=mix(vec3(.022,.05,.122),vec3(.057,.13,.18),v_uv.y*.5+.5);
  float band=smoothstep(.04,.97,v_ao);
  vec3 paint=mix(dusk*(.68+.32*band),c*f,.4+.31*u_pick+.19*glint);
  paint+=vec3(.36,.16,.07)*rim*band*glint;
  paint=mix(paint,c,.68*u_near);
  outColor=vec4(paint,u_active);
  // 只有直出画布的这道釉色需要编码。镜头过渡的底片由合成器统一编码。
  #ifdef SCREEN
  outColor.rgb=mix(1.055*pow(max(outColor.rgb,0.),vec3(1./2.4))-.055,12.92*outColor.rgb,lessThanEqual(outColor.rgb,vec3(.0031308)));
  #endif
}`;

// 另一面的风掀起一两片釉。蝶翼在这里先留下一道视线会跟上的痕迹。
export function finial(ctx){
  const root=new T.Group();root.visible=false;
  ctx.scene.add(root);
  const aim=V(.90,8.515+1.13*.42*.42,-.46+.58*1.89);
  const media={...pigment(),u_active:{value:0},u_pick:{value:0},u_near:{value:0}};
  const make=screen=>new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:media,
    vertexShader,fragmentShader,defines:screen?{SCREEN:1}:{},side:T.DoubleSide,transparent:true,forceSinglePass:true});
  const tile=make(true),under=make(false);
  const list=[],rand=random(493);
  const R=(a,b)=>a+rand()*(b-a);
  for(let i=0;i<19;i++){
    for(let j=0;j<12;j++){
      const x=(i-9+.49*(j%2))*.212;
      const y=.078+.076*j;
      const len=.141*R(.96,1.04);
      const tilt=R(.17,.22);
      list.push({ab:[x,y],L:len,W:.149*R(.96,1.04),T:.014,lift:.85*len*Math.sin(tilt),
        tilt,flowOff:R(-.05,.05),dome:R(.03,.07),bend:R(-.015,.05),keel:R(0,.03),taper:R(.30,.5),
        seed:[rand(),rand(),rand(),rand()],und:R(.008,.02),tipSharp:R(.3,.60),skew:R(-.05,.05),film:0,level:0});
    }
  }
  const scales=new T.Mesh(assembly(list,ctx.quality.detail?6:9),tile);
  scales.renderOrder=-1.82;
  scales.frustumCulled=false;
  root.add(scales);
  // 主机位与镜像机位不同。倒影也要折向另一种颜色。
  scales.onBeforeRender=(renderer,scene,cam)=>{
    media.u_camPos.value.copy(cam.position);
  };
  const glow=lamp(root,ctx.map,aim,1.24,.9,0xffdf96);
  const star=lamp(root,ctx.map,aim,.44,.9,0xffeac8);
  const beam=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{time:media.u_time,pick:media.u_pick,amount:{value:0}},
    vertexShader:`varying vec2 p;void main(){
      p=position.xy; vec4 m=modelViewMatrix*vec4(0.,0.,0.,1.);
      m.xy+=position.xy; gl_Position=projectionMatrix*m;
    }`,
    fragmentShader:`varying vec2 p;uniform float amount,time,pick;
    void main(){
      vec2 d=p*(1.16-.26*pick);
      float a=atan(d.y,d.x+.00001)+.23*sin(time*.73);
      float r=length(d);
      float rays=pow(.5+.5*cos(a*4.),21.)*.82+pow(.5+.5*cos(a*6.),32.)*.42;
      gl_FragColor=vec4(mix(vec3(1.,.87,.65),vec3(.47,.79,1.),smoothstep(.04,.42,r)),amount*rays*(1.-smoothstep(.02,.89,r))*exp(-r*3.));
    }`
  }));
  beam.frustumCulled=false;root.add(beam);
  const project=V();let radius=0,hovered=0;
  const p=aim.clone().add(V(0,.128,.05));
  const change=(hot)=>{hovered=hot?1:0;};
  const hit=({nx,ny,w,h})=>root.visible && radius>0 &&
    Math.hypot((nx-project.x)*w/2,(ny-project.y)*h/2)<radius;
  function update(t,dt,enter,opened){
    const {camera,canvas}=ctx;
    const fresh=smooth(5.82,6.34,t)*(1-smooth(12.71,13.42,t));
    root.visible=fresh>0;
    if(!root.visible){radius=0;return;}
    media.u_active.value=fresh;
    media.u_time.value=t+enter;
    media.u_pick.value+=(hovered-media.u_pick.value)*(1-Math.exp(-dt*7));
    media.u_near.value=enter;
    const hot=media.u_pick.value;
    const glint=smooth(6.06,7.04,t)*(1-smooth(11.64,12.17,t))*(1-smooth(.09,.61,enter));
    const light=(opened?0:1)*glint*(.74+.34*hot+.31*Math.cos(4.48*t));
    beam.position.copy(p);beam.material.uniforms.amount.value=light*1.41;
    glow.position.copy(p);star.position.copy(p);
    glow.material.opacity=.86*light;star.material.opacity=.94*light;
    glow.scale.setScalar(2.01+hot*.93);
    star.scale.setScalar(.71+.36*hot);
    if(!opened&&enter<.02){
      project.copy(p).project(camera);
      const span=.91*canvas.clientHeight/(2*p.distanceTo(camera.position)*Math.tan(camera.fov*Math.PI/360));
      radius=glint>.1&&Math.abs(project.x)<1&&Math.abs(project.y)<1?Math.max(31,span):0;
    }else radius=0;
    scales.material=under;
  }
  return {root,aim,hit,change,update,
    screen(direct=true){scales.material=direct?tile:under;},
    target(){return radius?[project.x,project.y,radius]:null;},
    dispose(){dismantle(ctx,root);under.dispose();tile.dispose();}
  };
}
