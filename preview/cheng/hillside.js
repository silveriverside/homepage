import * as T from 'three';
import { Batch, V, smooth, random, TAU, lamp, haloTexture } from './geometry.js';

const sky = `
varying vec3 direction;
uniform float light;
uniform vec3 sun;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
  q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
float n(vec2 p){
  vec2 i=floor(p),s=fract(p);s=s*s*(3.-2.*s);
  return mix(mix(hash(i),hash(i+vec2(1,0)),s.x),mix(hash(i+vec2(0,1)),hash(i+1.),s.x),s.y);
}
float fbm(vec2 p){
  return .51*n(p)+.25*n(p*2.08)+.134*n(p*4.2)+.07*n(p*8.36)+.032*n(p*17.4);
}
void main(){
  vec3 d=normalize(direction);
  float h=smoothstep(-.047,.47,d.y);
  vec3 c=mix(vec3(1.,.81,.62),vec3(.121,.476,.686),h);
  vec2 pos=vec2(atan(d.x,-d.z)*2.6,d.y*9.1);
  float cl=fbm(pos+fbm(pos*.81)*.91);
  float r=length(sun-d);
  float clear=smoothstep(.112,.32,r);
  float bank=smoothstep(.505,.558,cl)*smoothstep(.02,.11,d.y)*clear;
  float ink=1.-smoothstep(0.,.0009+.52*fwidth(cl),abs(cl-.533));
  c=mix(c,mix(vec3(.53,.61,.67),vec3(1.,.942,.897),smoothstep(.42,.675,cl)),bank);
  c+=.094*ink*smoothstep(.02,.13,d.y)*clear;
  float disc=1.-smoothstep(.047,.049,r);
  vec3 flare=vec3(.93,.57,.22)*(.36*exp(-r*5.)+.44*exp(-r*16.));
  c+=flare+vec3(1.)*disc;
  c+=vec3(.13,.066,.026)*exp(-abs(r-.081)*35.);
  c=mix(c,vec3(1.,.979,.911),light);
  c*=.96+.073*hash(gl_FragCoord.xy);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

function meadow(scene,lite) {
  const rng=random(616),bank=new Batch(),petals=new Batch();
  const y=(x,z)=>-.008*x*x+.12*Math.sin(x*.53+z*.66)+.054*Math.cos(x*1.14+z*.13)+.093*z-.038*z*z;
  const surface=(x,z)=>V(x,y(x,z),z);
  for(let j=0;j<60;j++) {
    const z=5-j*.31;
    for(let i=0;i<80;i++){
      const x=(i-40)*.33;
      bank.face(0x365c44,surface(x,z),surface(x+.33,z),surface(x+.33,z-.31),surface(x,z-.31));
    }
  }
  for(let i=0;i<35100;i++){
    const x=(rng()-.5)*22,z=4-rng()*13;
    const v=surface(x,z);
    const height=.6+.39*Math.sin(x*1.32+.72*z)+.19*Math.cos(z*1.66);
    const near=1-smooth(.05,.87,Math.abs(x-.11))*smooth(-1,1.8,z);
    const scale=(.049+rng()**2*.24)*(.68+height*.57)*(.22+.9*smooth(.3,1.38,Math.hypot(x,z)))*
      (1-.47*near*smooth(.03,2.11,z));
    const lean=scale*(-.12+.36*Math.sin(z*3+x*.6)+rng()*.61);
    const tip=v.clone().add(V(lean,scale,0));
    const middle=v.clone().add(V(lean*.26,scale*.6,.016));
    const w=.004+rng()*.009;
    const color=new T.Color().setHSL(.195+rng()*.158,.48,.175+rng()*.228);
    if(!lite || i%2===0 || (Math.abs(x)<2.6 && z> -2)) {
      bank.face(color,v.clone().add(V(-w,0,0)),v.clone().add(V(w,0,0)),
        middle.clone().add(V(w*.66,0,0)),middle.clone().add(V(-w*.66,0,0)));
      bank.face(color.clone().multiplyScalar(1.39),middle.clone().add(V(-w*.66,0,0)),middle.clone().add(V(w*.66,0,0)),tip);
    }
    if(i%68===0 && Math.abs(x)>.49 && z<2.41) {
      const c=rng()>.37 ? 0xffdf83 : 0xfffbe8;
      tip.y+=.037;
      for(let k=0;k<6;k++){
        const a=TAU*k/6, b=a+.98, size=.016+rng()*.021;
        petals.face(c,tip,tip.clone().add(V(size*Math.cos(a),size*Math.sin(a),0)),
          tip.clone().add(V(size*Math.cos(b),size*Math.sin(b),.021)));
      }
    }
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const clock={value:0};
  mat.onBeforeCompile=shader=>{
    shader.uniforms.clock=clock;
    shader.vertexShader='uniform float clock;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float root=-.008*position.x*position.x+.12*sin(position.x*.53+position.z*.66)+
        .054*cos(position.x*1.14+position.z*.13)+.093*position.z-.038*position.z*position.z;
      transformed.x+=max(0.,position.y-root)*(.21+.14*sin(clock*2.+position.z*1.13)+.28*sin(position.x*.62+clock*2.3));
    `);
  };
  bank.mesh(scene,mat,false);
  petals.mesh(scene,mat,false);
  const ridges=new Batch(),paths=new Batch();
  for (let j=0;j<5;j++) {
    const z=-18-j*18;
    const at=x=>V(x,-3.6+j*1.27+(j+1.12)*(.38*Math.sin(x*.21+j*4)+.148*Math.cos(x*.56+j*2))+
      rng()*.22+Math.abs(x)*.107,z);
    let a=at(-110);
    for(let x=-109.5;x<=110;x+=.5) {
      const b=at(x);
      const hue=[0x37614e,0x3a756b,0x46727a,0x67749a,0x475c83][j];
      ridges.face(hue,a,V(a.x,-30,z),V(b.x,-30,z),b);
      if(j>0) {
        // 远山的坡面只取几段等高线，空出山口，让远屋最先被看见。
        if(Math.cos(x*.18+j)>.19) paths.beam(0x354863,a,b,.04+.009*j);
        const offset=.61+.37*Math.sin(x*.13+j);
        if(Math.sin(x*.38+j)>.42){
          const at=(v,u)=>V(v.x-.6*u,v.y-u,z+.019);
          paths.beam(0x716776,at(a,offset*.5),at(b,offset*.5),.023*j);
          paths.beam(0x536682,at(a,.08),at(a,offset),.017*j);
        }
      }
      a=b;
    }
  }
  // 近山的松林挡住旧屋底座，溪谷向两边延展。
  for(let i=0;i<1900;i++) {
    const x=rng()*65-32.5, z=-14-rng()*4.4;
    const h=-2.42+.33*Math.sin(x*.61)+.36*Math.cos(x*.21)+rng()*.46;
    const r=.078+rng()*.13;
    const col=i%2 ? 0x284842 : 0x305041;
    ridges.face(col,V(x-.44,-14,z),V(x+.44,-14,z),V(x+.28,h-.37,z),V(x-.28,h-.37,z));
    for(let k=0;k<3;k++){
      const w=r*(1-k*.22),base=h-.56+k*.15;
      ridges.face(col,V(x-w,base,z),V(x+w,base,z),V(x,base+.35,z));
    }
  }
  const haze=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  haze.onBeforeCompile=s=>{
    s.vertexShader='varying float elevation;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n elevation=position.y;');
    s.fragmentShader='varying float elevation;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      diffuseColor.rgb+=vec3(.059,.078,.065)*(1.-smoothstep(-4.,2.,elevation));
    `);
  };
  ridges.mesh(scene,haze,false);
  paths.mesh(scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,opacity:.29,fog:false}),false);
  return t=>{ clock.value=t; };
}

export function hillside(scene,camera,house,flower,lite) {
  scene.fog=new T.FogExp2(0xffeedf,.0145);
  const hemi=new T.HemisphereLight(0xfff5df,0x82a595,1.86);
  const key=new T.DirectionalLight(0xffe1b2,2.44);
  key.position.set(-6,11,4);
  scene.add(hemi,key);
  // 同一座家退到山谷里，保留一扇最早的灯。
  const oldHome=house.clone();
  oldHome.position.set(-14.4,-3.58,-34);
  oldHome.scale.setScalar(.56);
  oldHome.rotation.y=.24;
  oldHome.traverse(o=>{
    if(o.isSprite) o.visible=false;
    if(o.isMesh) {
      o.castShadow=o.receiveShadow=false;
      if(o.material.isMeshBasicMaterial) o.material=new T.MeshBasicMaterial({color:0x334552,side:T.DoubleSide});
    }
  });
  for(const g of oldHome.children) { g.position.y=0;g.visible=true; }
  scene.add(oldHome);
  const map=haloTexture();
  lamp(oldHome,map,V(-2.85,1.51,4.31),6.44,1,0xffaf59);
  const window=new T.Mesh(new T.PlaneGeometry(.96,.89),new T.MeshBasicMaterial({color:0xffed84,fog:false}));
  window.position.set(-2.85,1.51,4.08);
  oldHome.add(window);
  // 湖面收进远景，轻微的水纹把屋脚、窗光和天光连起来。
  const lakeClock={value:0};
  const lake=new T.Mesh(new T.PlaneGeometry(110,29),new T.ShaderMaterial({
    uniforms:{clock:lakeClock},vertexShader:`
      varying vec2 p;
      void main(){
        vec4 v=modelMatrix*vec4(position,1.);
        p=v.xz;
        gl_Position=projectionMatrix*viewMatrix*v;
      }`,fragmentShader:`
      uniform float clock;
      varying vec2 p;
      void main(){
        float ripple=sin(2.7*p.y+2.3*p.x+clock*2.1)+sin(p.y*1.3+1.8*sin(p.x+clock*1.7));
        float glints=pow(max(0.,ripple*.5),4.);
        float shadow=exp(-abs(p.x+14.4)*.36-abs(p.y+33.)*.14);
        float streak=exp(-abs(p.x+.474*(6.-p.y)+ripple*.26)*2.-abs(p.y+29.)*.21);
        vec3 c=mix(vec3(.185,.33,.32),vec3(.32,.45,.36),.42+.14*ripple);
        c=mix(c,vec3(.1,.15,.145),shadow);
        c+=vec3(.91,.59,.21)*streak*(.6+.5*ripple);
        c+=vec3(.31,.22,.14)*glints;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }));
  lake.rotation.x=-Math.PI/2;
  lake.position.set(0,-3.53,-30.4);
  scene.add(lake);
  const wind=meadow(scene,lite);
  const sun=V(.184,.286,-1).normalize();
  const material=new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{light:{value:0},sun:{value:sun}},
    vertexShader:`varying vec3 direction;void main(){
      direction=position;
      gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);
    }`,fragmentShader:sky
  });
  scene.add(new T.Mesh(new T.SphereGeometry(180,48,32),material));
  const seed=flower.seed.clone(), plant=flower.group.clone();
  const stem=plant.children[1];
  stem.material=stem.material.clone();
  stem.material.depthTest=true;
  stem.material.opacity=1;
  plant.traverse(o=>{
    if(o.isInstancedMesh) o.material=o.material.clone();
    if(o.isPoints || o.isLineSegments) {
      o.material=o.material.clone();
      o.material.opacity=o.isPoints ? .48 : .68;
      if(o.isPoints) o.material.size=.029;
    }
  });
  scene.add(seed,plant);
  // 前镜头的白光就是太阳。相机从直视太阳到俯视山坡，光圈沿光轴移动。
  const flares=[];
  for(const [r,pos,opacity,color] of [[.27,1,.4,0xffce77],[.21,-.54,.22,0x67bede],[.08,-1,.31,0xef7234],[.36,-1.83,.2,0xd896de]]) {
    const sprite=lamp(scene,map,V(),r,opacity,color);
    flares.push({sprite,pos,opacity});
  }
  const blade=new Batch();
  for(let j=0;j<13;j++) {
    const a=TAU*j/13,length=.33+.24*Math.sin(42*j)**2, height=.105+.13*Math.cos(j*23)**2;
    const at=(r,k)=>V(Math.cos(a)*length*r-Math.sin(a)*k,
      height*Math.sin(2.28*r)-.22*Math.abs(k),Math.sin(a)*length*r+Math.cos(a)*k);
    for(let i=0;i<15;i++) {
      const r=i/15,b=(i+1)/15;
      const w=u=>.075*Math.sin(u*Math.PI)*(.64+.49*(Math.round(u*15)%3===2));
      for(const s of [-1,1]) blade.face(s<0?0x406d23:0x608426,at(r,0),at(r,s*w(r)),at(b,s*w(b)),at(b,0));
      blade.beam(0x8da73e,at(r,0),at(b,0),.005*(1-r));
    }
  }
  const leaves=blade.mesh(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
  leaves.position.set(0,.078,0);
  const glint=lamp(scene,map,V(0,.132,0),.76,.42,0xffe5a1);
  const drift = new T.CatmullRomCurve3([V(-.94,4.31,3.03),V(-.32,4.21,2.05),V(.64,3.96,1.7),
    V(1.2,3.37,.86),V(.03,2.69,.47),V(-.78,2.13,-.14),V(.16,1.57,.2),V(.5,.84,-.11),V(0,.11,0)]);
  return t=>{
    wind(t);
    lakeClock.value=t;
    const arrival=smooth(9.79,12.75,t);
    const reveal=smooth(10.34,15.43,t), down=smooth(14.32,18.58,t);
    const close=smooth(18.4,21.9,t);
    material.uniforms.light.value=1-arrival;
    const portrait=1-smooth(.46,1.27,camera.aspect);
    oldHome.position.x=-14.4+portrait*3.1;
    oldHome.scale.setScalar(.421-.072*portrait);
    camera.fov=7.6+reveal*(43.4+portrait*26)-close*(12-portrait*7);
    camera.updateProjectionMatrix();
    camera.position.set(0,2.6,7.8).lerp(V(.62,1.59,5.49),reveal).lerp(V(.31,1.22,3.67),down);
    camera.position.lerp(V(.21,1.03,3.21),close);
    // 保留最后半拍给新绒球，放大到与开篇相近的尺寸和位置。
    const match=smooth(21.06,22.48,t)*(1-portrait);
    camera.position.lerp(V(.24,1.03,2.19),match);
    const direction=sun.clone().lerp(V(.001,.112,-1),reveal).lerp(V(-.083,-.212,-1),down).lerp(V(-.084,-.032,-1),close);
    direction.x-=.091*portrait*reveal;
    direction.lerp(V(.036,-.015,-1),match);
    camera.lookAt(camera.position.clone().add(direction));
    camera.updateMatrixWorld();
    const projected=camera.position.clone().addScaledVector(sun,75).project(camera);
    for(const {sprite,pos,opacity} of flares){
      sprite.position.set(projected.x*pos,projected.y*pos,.931).unproject(camera);
      sprite.material.opacity=opacity*(1-smooth(.7,1.6,projected.y));
    }
    const flight=smooth(10.1,18.44,t);
    seed.visible=t>=10.1 && t<18.61;
    seed.position.copy(drift.getPoint(flight));
    seed.position.x*=1-.51*portrait;
    seed.rotation.set(.15*Math.cos(3.2*t),t,-.39+.58*Math.sin(2*t));
    seed.scale.setScalar((.39+.44*reveal)*(1-smooth(17.42,18.61,t)));
    // 种子先从光晕边缘飘过，视角拉远后再切到同一粒的山坡轨迹。
    if(t<14.5) {
      const u=smooth(10.3,14.41,t);
      const px=-1.26+Math.sqrt(u)*1.19+.068*Math.sin(3.3*t);
      const py=.18*Math.sin(2.93*t)+.05;
      const v=V(px,py,.985).unproject(camera).sub(camera.position).normalize()
        .multiplyScalar(3.5).add(camera.position);
      const w=smooth(13.12,14.5,t);
      seed.position.lerp(v,1-w);
      seed.scale.setScalar(T.MathUtils.lerp(.19+.41*u,seed.scale.x,w));
    }
    glint.material.opacity=.97*smooth(17.99,18.59,t)*(1-smooth(18.7,19.8,t));
    const growth=smooth(18.54,21.24,t);
    leaves.scale.setScalar(smooth(18.07,19.72,t));
    plant.visible=growth>.002;
    plant.position.set(.16*growth,.088+.94*growth,0);
    plant.scale.set(.538*Math.pow(growth,1.7),.538*growth,.538*Math.pow(growth,1.7));
    plant.children[0].scale.setScalar(smooth(19.95,21.59,t));
    plant.rotation.z=.029*Math.sin(1.53*t);
  };
}
