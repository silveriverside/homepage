import * as T from 'three';
import { V, random, Batch, haloTexture } from './geometry.js';
import { depths } from './depths.js';

const noise = `
float hash(vec2 p) {
  vec3 u=fract(p.xyx*vec3(.1031,.103,.0973));
  u+=dot(u,u.yzx+33.33);
  return fract((u.x+u.y)*u.z);
}
float n(vec2 p) {
  vec2 i=floor(p), f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float fbm(vec2 p) {
  return .52*n(p)+.26*n(p*2.11)+.13*n(p*4.33)+.065*n(p*8.82)+.03*n(p*17.84);
}
`;
const vertex = `
varying vec3 world;
void main(){
  vec4 pos = modelMatrix * vec4(position,1.);
  world=pos.xyz;
  gl_Position=projectionMatrix*viewMatrix*pos;
}
`;
const sky = noise + `
varying vec3 world;
uniform float time;
void main(){
  vec3 d = normalize(world-cameraPosition);
  float h = max(d.y,0.);
  float dist = length(d-normalize(vec3(-.045,.144,-1.)));
  vec3 c = mix(vec3(1.,.59,.29),vec3(.19,.46,.62),smoothstep(.0,.34,h));
  c = mix(c,vec3(.042,.17,.29),smoothstep(.18,.62,h));
  vec2 cloud = vec2(atan(d.x,-d.z)*3.+time*.008,h*18.);
  float k = fbm(cloud+fbm(cloud*1.3)*.7);
  c = mix(c,vec3(1.,.71,.55),smoothstep(.49,.76,k)*.86*smoothstep(.01,.21,h));
  c += vec3(1.,.52,.19)*(.72*exp(-dist*6.)+.52*exp(-dist*17.));
  c += vec3(.32,.22,.09)*exp(-abs(dist-.038)*49.);
  c += vec3(1.6,1.32,.83)*(1.-smoothstep(.035,.037,dist));
  c+=.026*(hash(gl_FragCoord.xy)-.5);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

// 五道远山，山脚只留松林，近处没有旁人的灯。
function wilderness(scene) {
  const rng=random(515), bank=new Batch();
  const tones=[0x284851,0x486274,0x687e8c,0xadaaac,0xdabfa7];
  for(let i=4;i>=0;i--) {
    const z=-24-i*13, color=tones[i];
    const at=(x)=>{
      const u=x/(30-z), t=u*7+4.75*i;
      const h=(.082+.031*i+.025*Math.cos(t*1.84)+.017*Math.sin(t*4.98)+.003*Math.sin(39*t)
        +.01*Math.cos(t*12.1))*(1-.63*Math.exp(-u*u*10));
      return V(x,h*(30-z)+rng()*.37,z+.78*Math.cos(t));
    };
    let prev=at(-155);
    for(let j=1;j<=1420;j++) {
      const p=at(-155+j*310/1420);
      const a=V(prev.x,-.1,prev.z), b=V(p.x,-.1,p.z);
      const index=bank.positions.length/3;
      for (const v of [a,b,p,prev]) bank.vertex(v,V(0,0,1),color,v.y<0 ? 1.57 : .83);
      bank.indices.push(index,index+1,index+2,index,index+2,index+3);
      if(i<2) {
        const r=.25+rng()**2*.94;
        bank.face(color,V(p.x-r*.24,p.y-.42,p.z),V(p.x+r*.24,p.y-.42,p.z),V(p.x,p.y+r,p.z));
      }
      prev=p;
    }
  }
  // 岸线向两侧伸出来。松林、露出水面的浅滩和金黄的草把水边打散。
  const shore=new Batch();
  for(const side of [-1,1]) {
    for(let j=0;j<420;j++) {
      const x=side*(10+rng()*58), z=-20+rng()*10+Math.min(13,(Math.abs(x)-10)*.74);
      const height=.48+rng()**2*2.62, r=.21*height;
      const color=rng()>.5 ? 0x243e3c : 0x2e4b45;
      shore.face(color,V(x-r,0,z),V(x+r,0,z),V(x,height,z));
      for(let i=0;i<6;i++) {
        const s=i%2 ? 1 : -1, h=height*(.17+i*.107);
        shore.face(color,V(x,h,z+.07),V(x+r*s*(1-i*.084)*1.28,h-.057*height,z),V(x,h+height*.196,z+.01));
      }
      shore.rock(0x32433a,x,.12,z,r*2.84,r,r*1.88);
    }
    for(let i=0;i<2600;i++) {
      const u=rng(), x=side*(10.9+u*23+rng()*1.62), z=-11.5+u*19+Math.sin(15*u)*4+rng()*1.2;
      const h=.16+rng()*.61;
      shore.face(rng()>.5 ? 0xb3894b : 0x7f773a,V(x-.057,0,z),V(x+.064,0,z),V(x+h*.27,h,z));
      if(i%11===0) shore.rock(0x475344,x,.03,z,.6,.35,.69,i);
    }
  }
  shore.mesh(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
  const mist=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  mist.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 hill;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n hill=position;');
    s.fragmentShader=noise+'varying vec3 hill;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float mistY=hill.y+3.*fbm(hill.xy*vec2(.22,.85))-.072*(-hill.z);
      float m=(1.-smoothstep(-2.,3.,mistY))*.32;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.665,.52),m);
    `);
  };
  bank.mesh(scene,mist,false);
}

const water = noise + `
varying vec3 world;
uniform sampler2D reflection, abyss;
uniform vec2 resolution;
uniform float time, glimpse, emergence;
uniform vec3 rings[12];
void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 p=world.xz;
  vec3 view=normalize(cameraPosition-world);
  float stretch=smoothstep(0.,.54,view.y);
  vec2 w=p*vec2(1.6,4.8);
  float a = n(w*.66+time*.29)-.5;
  float b = n(w*2.01+vec2(time*.32,-time*.68)+a)-.5;
  float c = n(w*6.3+vec2(.1,time*.71)+a*3.)-.5;
  vec2 offset=vec2(b*.0022,a*.016+b*.01+c*.005);
  float shine=0.;
  for(int i=0;i<12;i++) {
    float age=time-rings[i].z;
    if(age>=0. && age<3.4){
      vec2 dir=p-rings[i].xy;
      float r=length(dir);
      float wave=r-age*2.62;
      float amp=exp(-abs(wave)*3.)*(1.-smoothstep(.2,3.4,age));
      offset+=dir/(.1+r)*amp*cos(wave*19.)*.046;
      shine+=amp*pow(.5+.5*cos(19.*wave),4.);
    }
  }
  float wave=length((p-vec2(0,1))*vec2(.59,1.))-emergence*1.39;
  float impact=exp(-abs(wave)*.72)*smoothstep(0.,.7,emergence)*(1.-smoothstep(5.,8.,emergence));
  offset.y+=impact*.038*sin(wave*9.+a);
  vec2 suv = clamp(vec2(uv.x,1.-uv.y)+offset*(.48+.87*stretch),.001,.999);
  vec3 ref = texture2D(reflection,suv).rgb;
  vec3 deep = mix(vec3(.052,.19,.21), vec3(.008,.069,.096),stretch);
  vec3 col=mix(deep,ref,.79-.25*stretch);
  float sun = exp(-abs(view.x-.045)*19.);
  col+=vec3(1.,.59,.19)*sun*(.23+2.12*smoothstep(.31,.48,b+c*.39))*stretch;
  if(glimpse>.001) {
    vec3 below=texture2D(abyss,clamp(uv+offset*.64,.001,.999)).rgb;
    float light=fbm(vec2(uv.x*42.+uv.y*3.+time*.22,uv.y*1.67));
    float shaft=fbm(vec2(uv.x*13.+uv.y*2.+time*.075,uv.y*.42-time*.01));
    float gloom=smoothstep(.18,.72,length((uv-vec2(.5,.66))*vec2(1.22,.88)));
    below*=.84+.53*shaft-.71*gloom;
    below+=vec3(.068,.27,.34)*(pow(light,3.)*uv.y+pow(shaft,4.)*uv.y*1.94);
    below+=vec3(.012,.082,.094)*pow(uv.y,4.);
    vec2 q=(uv-.5)*vec2(1.,1.07);
    float hole=1.-smoothstep(-.28,.05,length(q)+.38*(fbm(3.*p*.14)-.5)-glimpse*.93);
    col=mix(col,below,glimpse*hole*.995*(1.-smoothstep(31.,62.,length(cameraPosition-world))));
  }
  col+=vec3(.96,.75,.38)*(shine*.78+impact*.41*max(0.,a+b*1.4));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

// 水线破开的一刻，每粒水珠只向上一次。喷出的水随后回落到原来的水面。
function droplets(scene,emergence) {
  const rng=random(612);
  const spray=new T.BufferGeometry();
  const p=[],timing=[];
  for(const [x,z,r,at,span] of [[-2.9,3.7,2.29,.23,1.09],[.75,.6,7.5,1.69,1.94],
    [-4,.21,2.59,2.7,1.18],[6,-.14,2.1,2.92,1.33],[.21,-1.84,6.67,3.26,1.31]]){
    for(let j=0;j<640;j++) {
      const a=rng()*Math.PI*2;
      p.push(x+Math.cos(a)*r,.025,z+Math.sin(a)*(r*.42+1.23));
      timing.push(at+span*rng(),1.13+3.92*rng()**2,a);
    }
  }
  spray.setAttribute('position',new T.Float32BufferAttribute(p,3));
  spray.setAttribute('timing',new T.Float32BufferAttribute(timing,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{emergence,highlight:{value:haloTexture()}},
    vertexShader:`
      attribute vec3 timing;
      uniform float emergence;
      varying float foam;
      void main(){
        float t=max(0.,emergence-timing.x);
        vec3 pos=position+vec3(cos(timing.z)*.97,timing.y-4.91*t,sin(timing.z)*1.32)*t;
        foam=smoothstep(.02,.17,pos.y)*smoothstep(.0,.09,t);
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        gl_PointSize=clamp(176./(-mv.z),1.,12.);
        gl_Position=projectionMatrix*mv;
      }
    `,fragmentShader:`
      uniform sampler2D highlight;
      varying float foam;
      void main(){
        gl_FragColor=vec4(1.,.89,.61,texture2D(highlight,gl_PointCoord).a*foam);
      }
    `
  });
  const points=new T.Points(spray,material);
  points.frustumCulled=false;
  scene.add(points);
  return points;
}

export function lake(scene, renderer, camera, house, model) {
  const mirror = new T.WebGLRenderTarget(1,1, {type:T.HalfFloatType});
  const abyss = new T.WebGLRenderTarget(1,1);
  const below=depths(model);
  const twin=camera.clone(), size=new T.Vector2();
  const rings = Array.from({length:12},()=>V(0,0,-99));
  let index=0;
  const uniforms={
    time:{value:0},reflection:{value:mirror.texture},abyss:{value:abyss.texture},
    rings:{value:rings}, resolution:{value:size}, glimpse:{value:0},emergence:{value:0}
  };
  const surface=new T.Mesh(new T.PlaneGeometry(460,460),new T.ShaderMaterial({
    uniforms,vertexShader:vertex,fragmentShader:water
  }));
  surface.rotation.x=-Math.PI/2;
  const air = new T.Mesh(new T.SphereGeometry(215,48,32),new T.ShaderMaterial({
    uniforms:{time:uniforms.time},vertexShader:vertex,fragmentShader:sky,side:T.BackSide,depthWrite:false
  }));
  air.renderOrder=-1;
  scene.add(air,surface);
  wilderness(scene);
  const spray=droplets(scene,uniforms.emergence);

  let shadowReady=false, lastProgress=0;
  function render(time,progress,glimpse) {
    uniforms.time.value=time;
    uniforms.emergence.value=progress;
    uniforms.glimpse.value=glimpse;
    renderer.getDrawingBufferSize(size);
    mirror.setSize(Math.ceil(size.x*.7),Math.ceil(size.y*.7));
    surface.visible=false;
    spray.visible=false;
    twin.copy(camera);
    twin.position.y*=-1;
    const forward=camera.getWorldDirection(V());
    forward.y*=-1;
    twin.lookAt(forward.add(twin.position));
    // 水里早就有了完整的家，真正浮上来时两者重合。
    house(9);
    // 倒影和最终全景的投影一致。只在几何上升的几秒里重算第二次阴影。
    renderer.shadowMap.autoUpdate=false;
    if (!shadowReady || (lastProgress>0 && lastProgress<5.8)) renderer.shadowMap.needsUpdate=true;
    shadowReady=true;
    renderer.setRenderTarget(mirror);
    renderer.render(scene,twin);
    if(glimpse>.001) {
      abyss.setSize(size.x,size.y);
      renderer.setRenderTarget(abyss);
      renderer.render(below,camera);
    }
    house(progress);
    if(progress>0 && progress<5.8) renderer.shadowMap.needsUpdate=true;
    lastProgress=progress;
    renderer.setRenderTarget(null);
    surface.visible=true;
    spray.visible=progress>0 && progress<5.8;
  }
  function ripple(p,time) {
    rings[index++%rings.length].set(p.x,p.z,time);
  }
  function clear() {
    for(const r of rings) r.z=-99;
  }
  return {render,ripple,clear};
}
