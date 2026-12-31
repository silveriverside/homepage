// 放映室。银幕里是一片会被琴键扰动的海，浪头把斑光送回缎幕和木器。
import * as T from 'three';
import { V, TAU, Batch, smooth, random, lamp } from '../../lib/geometry.js';

const numbers={alpha:'0.571024',beta:'1.143688',sg:'1.048596'};

function emulsion() {
  const impulses=Array.from({length:8},()=>new T.Vector2(0,-50));
  const material=new T.ShaderMaterial({
    uniforms:{time:{value:0},impulses:{value:impulses},wind:{value:0},ratio:{value:1}},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float time,wind,ratio;
    uniform vec2 impulses[8];
    float H(vec2 p) {
      vec3 b=fract(p.xyx*vec3(.117,.149,.189));
      b+=dot(b,b.yzx+18.31);
      return fract((b.x+b.y)*b.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
      return mix(mix(H(i),H(i+vec2(1,0)),f.x),mix(H(i+vec2(0,1)),H(i+1.),f.x),f.y);
    }
    float hill(vec2 p){
      float n=0.,a=.48;
      for(int i=0;i<5;i++){
        n+=a*noise(p);
        p=mat2(1.75,1.24,-1.25,1.72)*p+vec2(11.,81.);
        a*=.47;
      }
      return n;
    }
    void main(){
      vec2 q=(p-.5)*vec2(ratio,1.);
      float t=time*.34;
      vec2 sun=q-vec2(.155,.078);
      float d=length(sun);
      float y=q.y+.092;
      float lamp=exp(-d*4.);
      vec3 c=mix(vec3(.9,.37,.14),vec3(.019,.054,.132),smoothstep(.0,.54,y));
      c+=vec3(1.,.42,.15)*lamp;
      float n=hill(vec2(q.x*2.3-t*.058,q.y*6.2));
      float streak=hill(vec2(q.x*4.-t*.07,n*.54+q.y*17.));
      vec3 cloud=mix(vec3(.168,.115,.263),vec3(.98,.61,.34),smoothstep(.43,.26+.34,1.-n)*lamp);
      c=mix(c,cloud,smoothstep(.43,.478,n*.55+streak*.45)*smoothstep(.0,.16,y)*.94);
      c+=vec3(1.,.44,.18)*exp(-abs(n*.55+streak*.45-.44)*95.)*lamp*2.;
      c+=vec3(1.,.87,.58)*(1.-smoothstep(.093,.095,d));
      vec2 star=floor(q*vec2(288.,220.));
      c+=vec3(1.,.87,.71)*smoothstep(.9975,1.,H(star))*smoothstep(.18,.48,y);
      for(int i=0;i<3;i++){
        float k=float(i);
        float h=(.16-.039*k)*hill(vec2(q.x*(3.3+1.61*k)+k*32.,-k))
          *smoothstep(.04,.48,abs(q.x-.155));
        c=mix(c,mix(vec3(.65,.262,.171),vec3(.046,.093,.146),.32+.28*k),1.-smoothstep(h-.014*k,h-.014*k+.002,y));
      }
      float storm=wind*wind;
      float depth=-y+.031;
      float pulse=0.,crest=0.;
      for(int i=0;i<8;i++){
        float age=max(.0,time-impulses[i].y);
        float r=length(vec2((p.x-impulses[i].x)*.8,(depth-.162)*1.9));
        float ripple=exp(-165.*pow(abs(r-.42*age),2.))*exp(-2.1*age);
        pulse+=ripple*sin((r-.5*age)*105.);crest+=ripple;
      }
      float wave=hill(vec2(q.x*4.-t*1.42,q.y*25.+t*2.2));
      float flow=hill(vec2(q.x*11.+t*.68,q.y*63.+wave*2.82-t*.39));
      float ridge=.031*wind*sin(q.x*12.-time*3.)-.046*storm*(wave-.5)+pulse*.018;
      if(y<ridge) {
        float edge=wave+flow*.36;
        vec3 glitter=vec3(1.,.67,.31)*exp(-abs(sun.x-.34*(wave-.49))*11.);
        vec3 sea=mix(vec3(.007,.029,.062),vec3(.04,.328,.379),smoothstep(.29,.76,edge+.16*pulse));
        sea+=vec3(.13,.38,.43)*smoothstep(.68,.695,edge+.21*pulse)*wind;
        sea+=glitter*(.15+1.51*smoothstep(.59,.769,edge));
        sea+=vec3(1.,.92,.68)*smoothstep(.79,.806,edge+.26*pulse+.078*storm);
        c=sea;
      }
      c+=crest*vec3(.86,.65,.39);
      // 放映机的遮幅、银盐颗粒和片门晃动。按下时投影偏亮。
      c*=.65+.35*smoothstep(.0,.158,min(1.-abs(q.x)*2./ratio,1.-abs(q.y)*2.));
      c*=.95+.083*H(floor(gl_FragCoord.xy)+floor(19.*time))+.014*cos(time*76.);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  });
  return material;
}

function tubes(root,brass,light) {
  const display=document.createElement('canvas');
  display.width=1024;display.height=192;
  const g=display.getContext('2d'),map=new T.CanvasTexture(display);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  const digits=new T.Mesh(new T.PlaneGeometry(1.34,.257),new T.MeshBasicMaterial({map}));
  root.add(digits);
  digits.position.set(-.04,1.63,.32);
  const bezel=new Batch();
  bezel.box(0x402527,-.04,1.63,.21,1.53,.36,.21);
  for(const s of [-1,1]) {
    bezel.box(0xc7955c,-.04,1.63+s*.154,.308,1.47,.012,.033);
    bezel.rock(0xc28d5d,-.04+s*.719,1.63,.317,.016,.016,.014);
    for(const y of [1.53,1.73])bezelDot(bezel,s,y);
  }
  bezel.mesh(root,brass,false);
  let was='';
  return (world,time)=>{
    const copy=numbers[world];
    if(was===copy) return;
    was=copy;
    const lamp=world==='sg'?'#ffd984':world==='beta'?'#a6d9f4':'#ff994a';
    g.fillStyle='#160e12';g.fillRect(0,0,1024,192);
    for(const [i,d] of [...copy].entries()){
      const x=64+i*128;
      g.shadowBlur=0;
      g.fillStyle='#321c16';g.fillRect(x-52,14,104,164);
      g.fillStyle='#4d3025';g.fillRect(x-49,16,3,141);
      for(let t=0;t<16;t++){g.fillStyle='#3d271e';g.fillRect(x-52,20+t*10,103,2);}
      g.textAlign='center';g.textBaseline='middle';
      g.font='140px Consolas,monospace';
      g.fillStyle='#503123';g.fillText('8',x,103);
      g.shadowColor=lamp;g.shadowBlur=24;
      g.fillStyle=lamp;g.fillText(d,x,103);g.fillText(d,x,103);
    }
    map.needsUpdate=true;
  };
}
function bezelDot(b,s,y){b.rock(0xf7cd8d,-.04+s*.718,y,.316,.009,.009,.011);}

export function cinema(root,map,material,lit,story) {
  const rng=random(141);
  const brass=0xe4a84e, dark=0x20151d, oak=0x824426, edge=0xc08049, paper=0xfee5af;
  const circle=(r,w)=>new T.TorusGeometry(r,w,8,64);
  const props=new Batch(),bulbs=new Batch();
  const sheets=[];
  for(const side of [-1,1]) {
    const cloth=new T.Mesh(new T.PlaneGeometry(1,1,96,32),new T.MeshStandardMaterial({
      color:0x732739,roughness:.72,side:T.DoubleSide}));
    root.add(cloth);
    const pos=cloth.geometry.attributes.position;
    cloth.frustumCulled=false;
    sheets.push((t,open,wind)=>{
      for(let j=0;j<=32;j++) {
        const v=j/32;
        const knee=Math.sin(Math.PI*v)*.21*open;
        const start=Math.max(.0,open*2.04+knee-.018);
        for(let i=0;i<=96;i++){
          const u=i/96;
          const phase=TAU*(u*9.16+.15*v+.11*Math.sin(3.*u+v*4.));
          const swell=Math.sin(t*3.4+u*3.1+v*4.1)*wind;
          const flutter=.16*v*v*(.45+.55*Math.cos(u*11.+side))*swell;
          const x=side*(start+u*(5.-start)+flutter);
          const y=5.4-4.41*v+.078*Math.sin(phase)*v*v+.062*flutter;
          const z=-1.32+.12*Math.sin(phase)+.036*Math.cos(2.*phase)+.75*flutter+.31*v*v*wind;
          pos.setXYZ(j*97+i,x,y,z);
        }
      }
      pos.needsUpdate=true;cloth.geometry.computeVertexNormals();
    });
    for(let j=0;j<12;j++)bulbs.rock(0xffbe5b,side*2.26,1.17+j*.283,-1.024,.029,.029,.033);
    props.beam(0x533333,V(side*2.26,1,-1.06),V(side*2.26,4.69,-1.06),.056);
  }
  props.box(dark,0,2.49,-2.14,10,5,.28);
  props.box(brass,0,2.89,-1.66,4.61,2.78,.12);
  const film=new T.Mesh(new T.PlaneGeometry(4.53,2.72),emulsion());
  film.material.uniforms.ratio.value=4.53/2.72;
  film.position.set(0,2.89,-1.56);
  root.add(film);
  const display=tubes(root,material);
  const reels=[];
  for(let i=0;i<2;i++){
    const r=new T.Group(),spokes=new Batch();
    for(const radius of [.09,.33,.364]) spokes.add(circle(radius,.022),brass,V(),V(1,1,1));
    for(let j=0;j<6;j++){
      const a=TAU*j/6;
      spokes.beam(edge,V(),V(.34*Math.cos(a),.34*Math.sin(a),0),.037);
    }
    spokes.mesh(r,material,false);
    r.position.set(-1.98+i*.78,2.09,.2);
    root.add(r);
    reels.push(r);
  }
  props.box(dark,-1.56,1.48,.2,1.12,.74,.73);
  props.box(oak,-1.56,1.49,.55,.92,.53,.061);
  props.beam(brass,V(-1.16,1.54,.25),V(-.71,1.54,.25),.23);
  bulbs.rock(0xffeaa1,-.71,1.54,.25,.068,.16,.16);
  lamp(root,map,V(-.66,1.54,.27),1.91,.74);
  const glow=new T.PointLight(0xffa955,3.4,4.5);
  glow.position.set(-.63,1.63,.92);
  root.add(glow);

  const ivory=new T.MeshStandardMaterial({color:paper,roughness:.31});
  const ebony=new T.MeshStandardMaterial({color:dark,roughness:.28});
  const keys=[],hammers=[];
  const length=1.85;
  const stops=new T.Group();
  stops.position.set(.84,1.21,.421);
  root.add(stops);
  for(let i=0;i<21;i++) {
    const step=length/21,x=-length*.5+step*(i+.5);
    const key=new T.Mesh(new T.BoxGeometry(step*.958,.087,.582),ivory);
    key.position.set(x,0,0);stops.add(key);
    keys.push(key);hammers.push(-10);
    if(![2,6].includes(i%7)) {
      const sharp=new T.Mesh(new T.BoxGeometry(.043,.057,.31),ebony);
      sharp.position.set(x+step*.5,.075,-.13);stops.add(sharp);
    }
  }
  props.box(0x241722,.84,1.107,.37,2.08,.14,.78);
  props.box(brass,.84,1.127,.766,2.095,.014,.019);
  props.box(dark,.84,1.333,.04,2.09,.334,.18);
  for(const s of [-1,1]) {
    props.box(0x452334,.84+s*.973,1.205,.36,.089,.24,.76);
    props.box(brass,.84+s*.973,1.327,.36,.071,.008,.712);
  }
  const petals=[];
  const velvet=new T.MeshStandardMaterial({color:0xa82841,roughness:.64,side:T.DoubleSide});
  for(let i=0;i<28;i++){
    const a=2.4*i,r=.011+.117*Math.sqrt(i/27);
    const m=new T.Mesh(new T.SphereGeometry(.076,10,7,0,TAU,0,1.86),velvet);
    m.scale.set(.97,.39,1.22);
    m.position.set(1.605+r*Math.cos(a),1.615-.017*i/10,.052+r*Math.sin(a));
    m.rotation.set(.17*Math.sin(a),-a,-.84+.5*i/27);
    petals.push([m,m.position.clone()]);root.add(m);
  }
  props.mesh(root,material,false);
  bulbs.mesh(root,lit,false);
  const bounce=new T.PointLight(0xff985c,2.38,7);
  bounce.position.set(.54,2.74,-.73);root.add(bounce);
  const cursor=new T.Vector2();
  let last=-12,count=0,dropped=-1,age=0,burst=-30,hold=false,lastKey=-1;
  const p=V(),world=new T.Vector3();
  function knock(i) {
    if(i===lastKey&&age-last<.18) return;
    last=age;lastKey=i;
    hammers[i]=age;
    const point=film.material.uniforms.impulses.value[count%8];
    point.set((i+.5)/21,age);
    count++;
  }
  function touch(ray,drag) {
    const button=ray.intersectObjects(keys,false)[0];
    if(button) {knock(keys.indexOf(button.object));return 'key';}
    if(drag) return;
    if(ray.ray.intersectsSphere(new T.Sphere(V(1.63,1.59,.05),.24))) {dropped=age;return 'flower';}
    if(ray.ray.intersectsBox(new T.Box3(V(-.8,1.44,.1),V(.72,1.82,.36)))) return 'letter';
    burst=age;return 'storm';
  }
  return {
    touch,
    count:()=>count,pitch:()=>lastKey,
    key:knock,
    update(t,camera,elapsed,motion){
      age=elapsed;
      const portrait=1-smooth(.46,1.29,camera.aspect);
      const push=smooth(0,4,t);
      const wind=Math.max(smooth(.97,2.9,t)*(1-smooth(3.67,5.69,t)),
        Math.exp(-.74*Math.max(0,age-last)),smooth(0,.52,age-burst)*(1-smooth(2.4,4.49,age-burst)));
      for(const change of sheets) change(elapsed,smooth(.12,1.98,t),wind*motion);
      for(const reel of reels) reel.rotation.z=elapsed*1.18;
      display(story.world,elapsed);
      const swell=Math.sin(age*2.12)*wind*motion;
      stops.rotation.z=.023*swell;
      bounce.intensity=3.8+3.11*wind+Math.sin(elapsed*2)*.6;
      glow.intensity=2.91+1.19*swell;
      for(const [i,[m,start]] of petals.entries()){
        if(dropped<0||i%4!==0) continue;
        const u=smooth(0,1.44,age-dropped-i*.033);
        m.position.copy(start);m.position.y-=.518*u*u;
        m.position.x+=u*.37+.117*Math.sin(7*u+i)*u;
        m.position.z+=u*(.42+.28*Math.sin(i*14));m.rotation.y=6*u+i;
      }
      for(const [i,key] of keys.entries()) {
        const x=age-hammers[i];
        const tilt=.088*smooth(0,.064,x)*(1-smooth(.071,.34,x));
        key.rotation.x=tilt;key.position.y=-.22*tilt;
      }
      film.material.uniforms.time.value=elapsed;
      film.material.uniforms.wind.value=wind;
      camera.position.set(-.29+.16*push,2.33+.32*push,4.35-.59*push+2.43*portrait);
      camera.lookAt(.19*push,1.994+.049*swell,.01);
      camera.rotateZ(.018*swell);
      camera.fov=48+23*portrait;
    }
  };
}
