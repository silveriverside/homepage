import * as T from 'three';
import { V, random, Batch, haloTexture } from './geometry.js';
import { depths } from './depths.js';
import { reeds } from './reeds.js';

import { basin, cells } from './waves.js';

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
  float dist = length(d-normalize(vec3(-.045,.158,-1.)));
  // 天光沿山口分开。大片积云由同一层风推动，云缝和外缘留给斜照。
  vec2 a=vec2(atan(d.x,-d.z),h);
  vec2 uv=vec2(a.x*3.8+time*.009,a.y*6.4+.47*a.x)+vec2(6.4,-1.1);
  float air=exp(-3.1*dist);
  vec3 c=mix(vec3(.233,.356,.545),vec3(.007,.035,.114),smoothstep(.0,.5,h));
  c+=vec3(.58,.43,.31)*air*exp(-h*2.3);
  vec2 strokes=uv*vec2(8.,31.);
  float brush=n(strokes+2.4*n(uv*3.3));
  float shape=fbm(uv+fbm(uv*1.77)*.85)+.057*brush;
  float edge=smoothstep(.09,.47,dist);
  float field=shape+.21*edge-.21*exp(-dist*9.);
  float mass=smoothstep(.477,.617,field);
  float light=exp(-abs(field-.54)*18.)*air;
  vec3 violet=mix(vec3(.014,.048,.10),vec3(.115,.196,.32),smoothstep(.07,.74,shape));
  violet*=.57+.6*brush+.18*n(uv*48.);
  c=mix(c,violet,mass*.85*smoothstep(.022,.11,h));
  c+=vec3(.61,.49,.384)*light;
  c+=vec3(.76,.53,.34)*exp(-dist*14.);
  c+=vec3(.17,.114,.082)*exp(-abs(dist-.033)*62.);
  c+=vec3(1.,.953,.74)*(1.-smoothstep(.024,.026,dist));
  c*=.957+.087*hash(gl_FragCoord.xy);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

// 五道远山，山脚只留松林，近处没有旁人的灯。
function wilderness(scene,lite) {
  const rng=random(515), bank=new Batch();
  const tones=[0x102739,0x1c374f,0x284866,0x435e7b,0x668296];
  for(let i=4;i>=0;i--) {
    const z=-24-i*13, color=tones[i];
    const at=(x)=>{
      const u=x/(30-z), t=u*7+4.75*i;
      const h=(.082+.031*i+.025*Math.cos(t*1.84)+.017*Math.sin(t*4.98)+.003*Math.sin(39*t)
        +.01*Math.cos(t*12.1))*(1-.63*Math.exp(-u*u*10));
      return V(x,h*(30-z)*(.91+.83*Math.min(.9,Math.abs(u)))+rng()*.23,z+.78*Math.cos(t));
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
  const shore=new Batch(lite);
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
      float brush=fbm(hill.xy*vec2(.15,.74)+hill.z*.24);
      float mistY=hill.y+3.*brush-.072*(-hill.z);
      float m=(1.-smoothstep(-2.,3.,mistY))*.29;
      float distanceZ=-hill.z;
      vec2 u=vec2((hill.x-2.)/(28.+distanceZ),hill.y/(28.+distanceZ));
      float bay=exp(-abs(u.x+.052)*5.);
      float ray=n(vec2(21.*u.x-19.*u.y,1.));
      float cliffs=n(vec2(hill.x*.81-hill.y*.61+brush*1.5,hill.y*.31));
      diffuseColor.rgb*=.67+.36*brush+.12*cliffs;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.26,.428,.544),m);
      diffuseColor.rgb+=bay*(.04+.09*pow(ray,3.)+.000018*distanceZ*distanceZ)*vec3(.85,.77,.64);
    `);
  };
  bank.mesh(scene,mist,false);
}

// 小波来自同一张高度场。浪峰过阈值后，短暂放大成能包住整座家的水体。
// 顶部先破，水脚向外奔，几何深度自然露出原地的屋脊、窗和门。
const surgeSurface=noise+`
vec3 surgeAt(vec3 pos,float t,float time,float bias){
  vec2 p=pos.xz;
  float rise=smoothstep(.0,2.09,t), fall=smoothstep(2.41,4.44,t);
  float surge=rise*(1.-fall*fall);
  vec2 q=p-vec2(bias*(1.-.87*rise)-.4,-1.1);
  float eddy=fbm(q*.35-time*vec2(.42,.18))-.48;
  float radius=length(q/vec2(1.,.82));
  float edge=radius+1.93*eddy+.42*sin(q.x*1.7+t*2.)+.26*cos(q.y*3.+q.x);
  // 高处的水先向外甩成一圈薄唇，背风侧先破。合浪的重心也决定破口的位置。
  vec2 dir=q/max(.1,length(q));
  float lean=clamp(.29*bias-.32,-.82,.62);
  float angle=atan(dir.y,dir.x+.00001);
  float sheet=5.1+rise*4.7+fall*5.2;
  float fringe=sin(5.*angle+1.4*t)+.42*cos(9.*angle-.8*t)+1.24*eddy;
  float crest=exp(-pow(abs((edge-sheet+2.)*1.17),2.));
  float crown=1.-smoothstep(.39*sheet,sheet+2.77,edge);
  float tear=smoothstep(2.36,3.89,t+lean*q.x*.14+.54*eddy+.11*fringe);
  float low=exp(-abs(edge-(sheet+1.14))*.81);
  float skirt=low*(1.13+fringe*.45);
  float wall=surge*(1.-tear*.82)*(crown*(13.18+eddy*2.8+.34*q.x*lean)
    +crest*(2.94+1.7*fringe)*smoothstep(0.,.98,rise));
  pos.xz+=surge*dir*crest*(1.22+.4*fringe);
  pos.x+=wall*lean*.21;
  pos.z+=wall*.117;
  pos.y+=wall+skirt*surge*1.87;
  return pos;
}`;
const displacement=surgeSurface+`
uniform sampler2D field;
uniform float emergence,time,bias;
varying vec3 world;
void main(){
  vec4 pos=modelMatrix*vec4(position,1.);
  vec2 p=pos.xz;
  float t=emergence;
  vec2 coord=(p-vec2(0.,4.))*3./97.+.5;
  float ripple=texture2D(field,coord).r-128./255.;
  pos.xyz=surgeAt(pos.xyz,t,time,bias);
  float radius=length((p-vec2(-.4,-1.1))/vec2(1.,.82));
  float wake=radius-8.-max(0.,t-3.3)*5.;
  float ring=smoothstep(3.3,4.4,t)*(1.-smoothstep(4.5,6.5,t));
  pos.y+=ripple*.37+ring*sin(wake*2.)*exp(-abs(wake)*.31)*.74;
  world=pos.xyz;
  gl_Position=projectionMatrix*viewMatrix*pos;
}`;

function lakeGrid(lite){
  const steps=lite ? 144 : 224;
  const mesh=new T.PlaneGeometry(2,2,steps,steps);
  const a=mesh.attributes.position;
  const span=x=>x*23+Math.sign(x)*207*Math.pow(Math.abs(x),22);
  for(let i=0;i<a.count;i++) a.setXY(i,span(a.getX(i)),span(a.getY(i)));
  return mesh;
}

const water = noise + `
varying vec3 world;
uniform sampler2D reflection, abyss, through, field;
uniform vec2 resolution;
uniform float time, glimpse, emergence;

void main(){
  vec2 uv=gl_FragCoord.xy/resolution;
  vec2 p=world.xz;
  vec3 view=normalize(cameraPosition-world);
  float stretch=smoothstep(0.,.54,view.y);
  vec2 w=p*vec2(1.6,4.8);
  float a = n(w*.66+time*.29)-.5;
  float b = n(w*2.01+vec2(time*.32,-time*.68)+a)-.5;
  float c = n(w*6.3+vec2(.1,time*.71)+a*3.)-.5;
  float swipe=n(vec2(w.x*.31+time*.37,w.y*1.7)+a*2.)-.5;
  vec2 offset=vec2(b*.004+swipe*.013,a*.018+swipe*.016+b*.008+c*.002);
  vec3 h=texture2D(field,(p-vec2(0.,4.))*3./97.+.5).rgb-128./255.;
  offset+=h.yz*vec2(.129,.19);
  float shine=smoothstep(.05,.35,length(h.yz))*(.55+.8*a);
  float wave=length((p-vec2(-.4,-1.1))*vec2(1.,1.22))-8.-max(0.,emergence-3.3)*5.;
  float impact=exp(-abs(wave)*.45)*smoothstep(3.3,4.4,emergence)*(1.-smoothstep(4.5,6.5,emergence));
  offset.y+=impact*.038*sin(wave*9.+a);
  vec2 suv = clamp(vec2(uv.x,1.-uv.y)+offset*(.48+.87*stretch),.001,.999);
  vec2 width=vec2(.0035+.014*abs(swipe),.0);
  vec3 ref=texture2D(reflection,suv).rgb*.46;
  ref+=(texture2D(reflection,suv-width).rgb+texture2D(reflection,suv+width).rgb)*.27;
  vec3 deep=mix(vec3(.017,.067,.105),vec3(.003,.016,.042),stretch);
  vec3 col=mix(deep,ref,.58-.19*stretch);
  float sun=exp(-abs(view.x-.045+swipe*.095)*23.);
  col+=vec3(.98,.68,.31)*sun*(.14+1.7*smoothstep(.32,.48,swipe+c*.18))*stretch;
  col+=vec3(.056,.111,.17)*smoothstep(.28,.49,swipe+b*.32)*stretch;
  if(glimpse>.001) {
    vec3 below=texture2D(abyss,clamp(uv+offset*.29,.001,.999)).rgb;
    float light=fbm(vec2(uv.x*42.+uv.y*3.+time*.22,uv.y*1.67));
    float shaft=fbm(vec2(uv.x*13.+uv.y*2.+time*.075,uv.y*.42-time*.01));
    float gloom=smoothstep(.18,.72,length((uv-vec2(.5,.66))*vec2(1.22,.88)));
    below*=vec3(.67,.59,.88)*(.84+.62*shaft-.71*gloom);
    below+=vec3(.045,.161,.31)*(pow(light,3.)*uv.y+pow(shaft,4.)*uv.y*1.69);
    below+=vec3(.011,.047,.072)*pow(uv.y,4.);
    vec2 q=(uv-vec2(.48+.17*sin(time*1.7),.53))*vec2(1.05,1.42);
    float hole=1.-smoothstep(-.16,.09,length(q)+.61*(fbm(p*.31+time*.32)-.5)-.28*length(h.yz)-glimpse*.59);
    col=mix(col,below,glimpse*hole*.995*(1.-smoothstep(31.,62.,length(cameraPosition-world))));
  }
  // 透过弯曲水帘看见的仍是这台相机下的房子。流纹向下，反光沿水脊移动。
  if(world.y>.03 && emergence>.001 && emergence<4.7){
    float y=world.y;
    vec3 norm=normalize(cross(dFdx(world),dFdy(world)));
    float rim=pow(1.-abs(dot(norm,view)),2.);
    vec2 track=vec2(p.x+.29*p.y,y+time*5.);
    float run=fbm(track*vec2(2.95,.25)+a*.78);
    float froth=fbm(p*1.13+vec2(y*.63+time,time*1.12));
    float curl=smoothstep(6.2,14.,y)*smoothstep(.39,.72,froth+rim*.41);
    float foam=smoothstep(.66,.86,run+.23*rim);
    float stripe=pow(max(.0,1.-abs(run-.54)*9.),3.);
    vec2 lens=vec2(norm.x*.056+(run-.5)*.095,norm.y*.035)+offset;
    vec3 room=texture2D(through,clamp(uv+lens*(1.-.82*smoothstep(2.,3.83,emergence)),.001,.999)).rgb;
    float visible=smoothstep(1.18,2.46,emergence);
    vec3 veil=mix(vec3(.005,.058,.104),vec3(.027,.202,.244),run);
    float glimmer=smoothstep(.62,.91,abs(dot(norm,normalize(vec3(.35,.51,.84)))));
    veil+=glimmer*glimmer*vec3(.16,.231,.247)*(.37+froth);
    veil+=ref*.26+vec3(.23,.42,.45)*(.74*rim+.66*foam+.23*stripe);
    veil+=vec3(1.,.71,.39)*(.52*foam+.22*stripe)*smoothstep(1.,14.,y);
    veil=mix(veil,room*vec3(.83,1.06,1.21),visible*(.74-.23*rim-.42*foam));
    veil=mix(veil,vec3(.79,.94,.98),curl*.68);
    col=mix(col,veil,smoothstep(.03,.62,y));
  }
  col+=vec3(.26,.5,.54)*shine+vec3(.96,.75,.38)*impact*.38*max(0.,a+b*1.4);
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

// 水线破开的一刻，每粒水珠只向上一次。喷出的水随后回落到原来的水面。
function droplets(scene,{emergence,bias,time}) {
  const rng=random(612);
  const spray=new T.BufferGeometry();
  const p=[],timing=[];
  for(const [x,z,r,at,span] of [[-2.9,3.7,2.29,3.91,1.09],[.75,.6,11.5,3.24,1.22],
    [-4,.21,2.59,3.93,1.18],[6,-.14,2.1,3.92,1.33],[.21,-1.84,8.67,3.26,1.31]]){
    for(let j=0;j<640;j++) {
      const a=rng()*Math.PI*2;
      p.push(x+Math.cos(a)*r,.025,z+Math.sin(a)*(r*.42+1.23));
      timing.push(at+span*rng(),1.13+3.92*rng()**2,a);
    }
  }
  // 取水膜在该粒水珠离开一刻的曲面坐标，分束向外抛，和底下的浪共用重心。
  for(let i=0;i<57;i++){
    const a=i*2.39996,at=1.21+1.47*rng(),r=6.46+1.46*rng();
    for(let j=0;j<52;j++){
      const u=a+(rng()-.5)*.141;
      p.push(-.4+Math.cos(u)*r,1.,-1.1+Math.sin(u)*r*.82);
      timing.push(at+rng()*.191,1.71+3.37*rng(),u);
    }
  }
  spray.setAttribute('position',new T.Float32BufferAttribute(p,3));
  spray.setAttribute('timing',new T.Float32BufferAttribute(timing,3));
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    uniforms:{emergence,bias,time,highlight:{value:haloTexture()}},
    vertexShader:surgeSurface+`
      attribute vec3 timing;
      uniform float emergence,time,bias;
      varying float foam;
      varying float upper;
      void main(){
        float t=max(0.,emergence-timing.x);
        vec3 pos=position+vec3(cos(timing.z)*.97,timing.y-4.91*t,sin(timing.z)*1.32)*t;
        foam=smoothstep(.02,.17,pos.y)*smoothstep(.0,.09,t);
        upper=step(.5,position.y);
        if(upper>.5){
          vec3 base=surgeAt(vec3(position.x,0.,position.z),timing.x,time-t,bias);
          vec2 speed=vec2(cos(timing.z),sin(timing.z))*(1.9+timing.y*.92);
          pos=base+t*vec3(speed.x,timing.y-4.91*t,speed.y);
          foam=.49*smoothstep(.0,.07,t)*smoothstep(4.,9.,base.y)*(1.-smoothstep(.3,1.01,t));
        }
        vec4 mv=modelViewMatrix*vec4(pos,1.);
        gl_PointSize=clamp(mix(176.,30.+timing.y*5.,upper)/(-mv.z),1.,12.);
        gl_Position=projectionMatrix*mv;
      }
    `,fragmentShader:`
      uniform sampler2D highlight;
      varying float foam;
      varying float upper;
      void main(){
        float drop=texture2D(highlight,gl_PointCoord).a;
        gl_FragColor=vec4(mix(vec3(1.,.89,.61),vec3(.6,.87,1.),upper),pow(drop,1.-.32*upper)*foam);
      }
    `
  });
  const points=new T.Points(spray,material);
  points.frustumCulled=false;
  scene.add(points);
  return points;
}

export function lake(scene, renderer, camera, house, model,lite) {
  const hdr=renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const mirror = new T.WebGLRenderTarget(1,1, {type:hdr ? T.HalfFloatType : T.UnsignedByteType});
  const abyss = new T.WebGLRenderTarget(1,1);
  const below=depths(model,lite);
  const twin=camera.clone(), size=new T.Vector2();
  const through=new T.WebGLRenderTarget(1,1);
  const waves=basin();
  const field=new T.DataTexture(waves.image,cells,cells);
  field.minFilter=field.magFilter=T.LinearFilter;
  const uniforms={
    time:{value:0},reflection:{value:mirror.texture},abyss:{value:abyss.texture},
    field:{value:field},through:{value:through.texture},bias:{value:0}, resolution:{value:size}, glimpse:{value:0},emergence:{value:0}
  };
  const surface=new T.Mesh(lakeGrid(lite),new T.ShaderMaterial({
    uniforms,vertexShader:displacement,fragmentShader:water
  }));
  surface.rotation.x=-Math.PI/2;
  const air = new T.Mesh(new T.SphereGeometry(215,48,32),new T.ShaderMaterial({
    uniforms:{time:uniforms.time},vertexShader:vertex,fragmentShader:sky,side:T.BackSide,depthWrite:false
  }));
  air.renderOrder=-1;
  scene.add(air,surface);
  wilderness(scene,lite);
  const wind=reeds(scene);
  const spray=droplets(scene,uniforms);

  let shadowReady=false;
  function render(time,progress,glimpse,push,openedAt) {
    wind(time);
    uniforms.time.value=time;
    uniforms.emergence.value=progress;
    uniforms.glimpse.value=glimpse;
    renderer.getDrawingBufferSize(size);
    const scale=lite ? .5 : .7;
    mirror.setSize(Math.ceil(size.x*scale),Math.ceil(size.y*scale));
    surface.visible=false;
    spray.visible=false;
    twin.copy(camera);
    twin.position.y*=-1;
    const forward=camera.getWorldDirection(V());
    forward.y*=-1;
    twin.lookAt(forward.add(twin.position));
    // 影子和倒影一直来自原地的建筑。只在推门时更新阴影。
    model.visible=true;
    house(progress,push,time,openedAt);
    renderer.shadowMap.autoUpdate=false;
    if(!shadowReady || push!==shadowReady.push) renderer.shadowMap.needsUpdate=true;
    shadowReady={push};
    renderer.setRenderTarget(mirror);
    renderer.render(scene,twin);
    if(glimpse>.001) {
      const detail=lite ? .75 : 1;
      abyss.setSize(Math.ceil(size.x*detail),Math.ceil(size.y*detail));
      renderer.setRenderTarget(abyss);
      renderer.render(below,camera);
    }
    if(progress>.001 && progress<4.7){
      through.setSize(mirror.width,mirror.height);
      renderer.setRenderTarget(through);
      renderer.render(scene,camera);
    }
    model.visible=progress>=2.46;
    renderer.setRenderTarget(null);
    surface.visible=true;
    spray.visible=progress>0 && progress<5.8;
  }
  function advance(t){
    const state=waves.advance(t);
    uniforms.bias.value=state.bias;
    field.needsUpdate=true;
    return state.crest;
  }
  const ripple=p=>waves.impulse(p.x,p.z,.82,2.4);
  return {render,ripple,advance,clear:waves.clear};
}
