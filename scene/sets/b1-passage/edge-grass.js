// 近处单根草用连续的六段，中脉跟着方向转。风从叶根向尖端推，留出视线和果壳的距离。
import * as T from 'three';
import { TAU, random, smooth } from '../../lib/geometry.js';
import { bed, terrain } from './germination.js';

export function nearGrass(scene,clock,lite) {
  const core=lite?4070:7440;
  const count=core+(lite?10400:18700), steps=lite?4:6;
  const pos=[],index=[],sway=[],tint=[],roots=[],form=[];
  for(let i=0;i<=steps;i++) {
    for(let j=-1;j<2;j++)pos.push(j,i/steps,0);
    if(i===0)continue;
    const k=(i-1)*3;
    for(let j=0;j<2;j++) index.push(k+j,k+j+3,k+j+1,k+j+3,k+j+4,k+j+1);
  }
  const g=new T.InstancedBufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setIndex(index);g.instanceCount=count;
  const rng=random(725);
  let used=0;
  const color=new T.Color();
  while(used<count){
    const theta=TAU*rng(),d=Math.sqrt(rng())*(used%3===0?.49:1);
    const near=used<core;
    let x=bed.x+1.094*d*Math.cos(theta),z=bed.z+.36+.948*d*Math.sin(theta);
    if(!near){
      z=-1.62+4.9*rng();
      x=(rng()-.5)*(8.49-.71*z);
      if(Math.hypot(x-bed.x,(z-.36)*1.14)<.85) continue;
    }
    const r=Math.hypot(x-bed.x,(z-bed.z)*1.12);
    if(r<.044+.033*Math.cos(58*x+11*z)) continue;
    const rim=.021*Math.sin(x*82+33*z)+.034*Math.cos(z*77-41*x);
    const hollow=smooth(.038,.14,r+rim);
    const wall=smooth(.11,.61,Math.abs(x)+.41*Math.max(0,-z));
    const strength=(.59+.33*wall)*(.28+.72*hollow)*(.76+.38*rng());
    const shoulder=smooth(.72,1.43,Math.hypot(x-bed.x,(z-.41)*1.21));
    const clump=.36*Math.sin(x*5.15+z*12.4)+.27*Math.sin(x*10.3-z*2.13)+.28*Math.sin(x*21.1+z*16.85);
    const l=(.079+.105*rng()**2)*strength*(.78+.26*Math.sin(z*14.-4.3*x))*
      (1+shoulder*(.95+.71*clump));
    const w=(.0019+.0032*rng()**2)*Math.sqrt(strength)*(1+shoulder*1.51);
    const a=rng()*TAU;
    const phase=TAU*rng();
    const k=.16+.71*rng();
    roots.push(x,terrain(x,z)-.0014,z);
    sway.push(Math.cos(a),Math.sin(a),phase,k);
    form.push(l,w,.61*rng()-.37,.11+.43*rng());
    const front=wall*.5+.5*rng();
    color.setHSL(.171+.132*rng()+.066*shoulder,.37+.21*rng(),.142+.116*front+shoulder*(clump*.055-.068));
    tint.push(color.r,color.g,color.b);
    used++;
  }
  for(const [key,array,size] of [['root',roots,3],['bend',sway,4],['shape',form,4],['pigment',tint,3]])
    g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(array),size));
  const mat=new T.ShaderMaterial({
    uniforms:{clock},side:T.DoubleSide,
    vertexShader:`uniform float clock;
    attribute vec3 root,pigment;
    attribute vec4 bend,shape;
    varying vec3 colour;varying vec2 fibre;
    void main(){
      float h=position.y,side=position.x;
      vec2 q=root.xz-vec2(-.041,0.);
      float path=(1.-smoothstep(.031,.179,abs(q.x)))*smoothstep(-.09,.19,q.y);
      float part=smoothstep(18.33,19.67,clock)*(1.-smoothstep(21.54,23.94,clock));
      float reach=part*max(path,1.-smoothstep(.092,.37,length(q)))*(.58+.42*bend.w);
      float breeze=.21*sin(1.97*clock+4.3*q.y-2.48*q.x)+.096*sin(clock*2.2+4.7*q.x)+.036*sin(clock*2.+bend.z);
      float pass=smoothstep(.75,1.43,length(q));
      float gust=sin(dot(q,vec2(3.7,-1.7))-clock*2.7);
      vec2 direction=bend.xy*bend.w+vec2(.223+breeze+pass*(.3+.21*gust),.038);
      direction+=normalize(q+vec2(.0,.0001))*(reach*.51);
      // 贴近土的最后一点下洗。逆光里两三簇细叶会挡住果实，压到地上再回弹。
      float channel=abs(q.x-.13*q.y-.004);
      float local=(1.-smoothstep(.028,.094,channel))*smoothstep(.004,.063,q.y)*(1.-smoothstep(.18,.34,q.y));
      float arrive=smoothstep(19.17,19.78,clock)*(1.-smoothstep(21.48,22.96,clock));
      float bendDown=local*arrive;
      direction.x+=.82*bendDown*tanh(81.*(q.x-.13*q.y));
      float tilt=reach*.18+.284*h*length(direction)+bendDown*.449*h;
      float breadth=shape.y*(1.-pow(h,1.46))*(.98+.17*sin(h*5.3));
      float curl=shape.z*1.6+bend.z+.51*h;
      vec2 normal=vec2(cos(curl),sin(curl));
      vec3 p=root+vec3(.0,shape.x*h*cos(tilt),.0);
      p.xz+=direction*shape.x*h*h*.52+side*normal*breadth;
      p.y-=abs(side)*shape.y*shape.w;
      p.y-=shape.x*h*(reach*.118+bendDown*.106);
      float back=.48+.52*max(0.,sin(curl-1.4));
      float light=(.25+.75*h)*(1.12+back*.53+.22*side+.15*side*sin(2.4*h));
      colour=pigment*light*vec3(1.08,1.19,1.09)+vec3(.008,.022,.023);
      colour+=pow(h,3.)*vec3(.091,.084,.027)*(.32+.68*back);
      colour*=mix(vec3(1.),vec3(.61,.75,.92)+vec3(.26,.21,.12)*smoothstep(.33,.92,gust),pass);
      fibre=position.xy;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec3 colour;varying vec2 fibre;
    void main() {
      float edge=smoothstep(.69,1.,abs(fibre.x))*.12;
      float ridge=.16*exp(-9.*abs(fibre.x));
      vec3 c=colour*(1.+ridge+edge);
      float scratch=sin(fibre.y*46.+fibre.x*87.)*.5+.5;
      c+=.032*scratch*vec3(.45,.4,.16);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  });
  const blades=new T.Mesh(g,mat);
  blades.frustumCulled=false;
  scene.add(blades);
  return blades;
}
