// 室内的金属只受廊灯、玻璃上的天光和手边那一点火影响。
// 在视空间里给拱窗的反射留两道细高光。磨痕以物件本身的坐标落在铜上。
import * as T from 'three';
import {V,TAU,Batch,lamp,random,smooth} from '../../lib/geometry.js';

const brass=0xb06931, edge=0xf3b960, black=0x281827, middle=0x694031, deep=0x522832;
const disc=new T.CylinderGeometry(1,1,1,40);
const face=new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI*.5);
function band(batch,r,width,y,color){
  batch.add(new T.TorusGeometry(r,width,6,48),color,V(0,y,0),V(1,1,1),face);
}
function lathe(batch,profile,tint,n=48){
  batch.add(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),
    tint,V(),V(1,1,1));
}
function ring(batch,r,width,z,color){
  batch.add(new T.TorusGeometry(r,width,7,68),color,V(0,0,z),V(1,1,1));
}
export function metal(){
  return new T.ShaderMaterial({
    vertexColors:true,side:T.DoubleSide,
    uniforms:{glow:{value:.71},fire:{value:0}},
    vertexShader:`
      varying vec3 tint,place,n,v;
      void main(){
        tint=color;
        place=position;
        vec4 p=modelViewMatrix*vec4(position,1.);
        v=-p.xyz;n=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }
    `,
    fragmentShader:`
      varying vec3 tint,place,n,v;
      uniform float glow,fire;
      void main(){
        vec3 N=normalize(n)*(gl_FrontFacing?1.:-1.);
        vec3 V=normalize(v),R=reflect(-V,N);
        float z=clamp(dot(N,V),.0,1.);
        vec2 grain=floor(vec2(place.x*1517.+place.y*319.,place.y*3286.+place.z*717.));
        vec3 a=fract(grain.xyx*.1099);a+=dot(a,a.yzx+33.73);
        float rust=fract((a.x+a.y)*a.z);
        float orbit=sin(836.*length(place.xy)+rust*.73);
        float key=max(.0,dot(N,normalize(vec3(-.34,.82,.56))));
        float glint=pow(max(.0,dot(R,normalize(vec3(-.21,.78,.29)))),18.);
        float glint2=pow(max(.0,dot(R,normalize(vec3(.49,-.11,.63)))),49.);
        float strip=exp(-14.*abs(abs(R.x)-.61))*(.61+.24*R.y);
        float patina=clamp(.87+.18*rust+.046*orbit,.0,1.);
        vec3 ox=mix(vec3(.26,.35,.57),vec3(1.,.69,.34),smoothstep(-.33,.32,R.y));
        vec3 col=tint*patina*(.24+.83*key+.31*strip)*vec3(1.07,1.04,1.);
        col+=ox*(.48*strip+.75*glint+glint2*.55+.3*pow(1.-z,3.))*(.38+.62*tint.r)*patina;
        col*=glow;
        col+=fire*(.36+.72*key)*tint*vec3(1.,.4,.14)*(1.-smoothstep(.08,.43,length(place.xy)));
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }
    `
  });
}

function glass(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    uniforms:{fire:{value:0},glow:{value:1}},
    vertexShader:`varying vec3 N,v;varying vec2 tex;
      void main(){
        N=normalMatrix*normal;v=-(modelViewMatrix*vec4(position,1.)).xyz;tex=uv;
        gl_Position=projectionMatrix*vec4(-v,1.);
      }`,
    fragmentShader:`varying vec3 N,v;varying vec2 tex;uniform float fire,glow;
      void main(){
        vec3 vp=normalize(v),n=normalize(N);
        float f=1.-clamp(dot(n,vp),.0,1.);
        vec3 r=reflect(-vp,n);
        float line=exp(-23.*abs(r.x+.58))*(.65+.34*r.y);
        float ray=exp(-95.*abs(r.x-.416))*(.68-.16*r.y);
        float soft=pow(max(.0,dot(r,normalize(vec3(.29,.43,.94)))),13.);
        float w=glow*(.29*line+.39*ray+.54*f*f+.13*soft);
        vec3 col=mix(vec3(.54,.69,.82),vec3(1.,.76,.41),.46*fire+.397*ray);
        float amber=fire*.18*pow(max(.0,1.-.46*abs(n.x)-.39*abs(n.y)),3.);
        gl_FragColor=vec4(mix(col,vec3(1.,.32,.047),amber*4.),clamp(.02+w+amber,.0,.77));
        #include <colorspace_fragment>
      }`
  });
}

function canvasTexture(canvas){
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

function enamel() {
  const c=document.createElement('canvas');c.width=c.height=640;
  const g=c.getContext('2d'),rng=random(347);
  g.translate(320,320);
  const ivory=g.createRadialGradient(-57,-34,62,0,0,312);
  for(const [k,col]of [[0,'#fff3cc'],[.59,'#f9e3bb'],[.92,'#ecd29f'],[1,'#75472d']])ivory.addColorStop(k,col);
  g.fillStyle=ivory;g.fillRect(-320,-320,640,640);
  const line=(color,w,x,y,a,b)=>{
    g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(a,b);g.stroke();
  };
  const circle=(color,w,x,y,r)=>{
    g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.arc(x,y,r,0,TAU);g.stroke();
  };
  for(let j=0;j<4300;j++){
    const x=(rng()-.5)*628,y=(rng()-.5)*628;
    line('#6c33092b',.8,x,y,x+2,y+2);
  }
  for(let j=0;j<6500;j++){
    g.fillStyle='#fff1cb6b';g.fillRect(rng()*628-314,rng()*628-314,1,1);
  }
  const dark='#331d2a',warm='#8e5031';
  for(const [r,w] of [[300,5],[288,1],[251,3],[239,1],[170,2],[164,1],[152,4],[16,3],[10,2]])circle(warm,w,0,0,r);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle=dark;
  for(let j=0;j<60;j++){
    g.save();
    g.rotate(j*TAU/60);
    line(dark,j%5?3:7,0,-283,0,j%5?-268:-254);
    if(j%5===0){
      g.font='bold 47px Georgia,serif';
      g.fillText(['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI'][j/5],0,-207);
      line('#bd7d37',4,-7,-244,8,-244);
    }
    g.restore();
  }
  for(const s of [-1,1]) {
    g.save();g.scale(s,1);
    g.beginPath();g.moveTo(0,-114);g.bezierCurveTo(31,-118,38,-79,77,-95);
    g.bezierCurveTo(43,-75,33,-109,12,-91);g.fillStyle='#893f23';g.fill();
    g.restore();
  }
  return canvasTexture(c);
}

function gear(pivot,x,y,r,metalN,n,direction){
  const pins=new Batch(true);
  for(const [q,w]of [[1,.088],[.72,.066],[.26,.038]])ring(pins,r*q,r*w,0,edge);
  for(let j=0;j<n;j++){
    const a=j*TAU/n;
    const at=(h,d)=>V(Math.sin(a)*h*r,Math.cos(a)*h*r,d);
    pins.beam(brass,at(.893,0),at(1.17,0),r*.141,r*.15);
    if(!(j%3))pins.beam(brass,at(.19,.002),at(.78,.002),r*.12,r*.078);
  }
  pins.add(disc,edge,V(0,0,.001),V(.21*r,r*.37,.21*r),face);
  const cog=pins.mesh(pivot,metalN,false);
  cog.position.set(x,y,.0257);
  return value=>{cog.rotation.z=direction*value;};
}

// 表壳和链条分开摆动。秒针的减速和擒纵轮相连，停下脚步后小摆轮仍继续。
export function watch(root){
  const pivot=new T.Group(),chassis=new Batch(),hands=new Batch(),filigree=new Batch();
  const metalN=metal(),crystal=glass();
  chassis.add(disc,middle,V(),V(.214,.047,.214),face);
  for(const [r,w,h,color] of [[.216,.019,.003,brass],[.196,.012,.012,edge],[.182,.005,.018,black],[.187,.004,.022,edge],
    [.221,.004,.019,edge],[.209,.004,.02,deep],[.056,.005,.011,brass]])ring(chassis,r,w,h,color);
  for(let j=0;j<120;j++) {
    const a=TAU*j/120;
    const tip=r=>V(Math.cos(a)*r,Math.sin(a)*r,.02);
    chassis.beam(j%2?brass:edge,tip(.201),tip(.218),.003,.006);
  }
  for(let i=0;i<7;i++)chassis.add(disc,i%2?edge:middle,V(0,.23+i*.004,0),V(.021,.004,.021));
  chassis.add(new T.TorusGeometry(.034,.006,8,23),brass,V(0,.282,0),V(1,1,1));
  const dial=new T.Mesh(new T.CircleGeometry(.19,88),new T.MeshBasicMaterial({map:enamel()}));
  dial.position.z=.024;pivot.add(dial);
  chassis.add(disc,black,V(0,-.068,.0251),V(.051,.002,.051),face);
  chassis.add(new T.TorusGeometry(.05,.0045,6,44),brass,V(0,-.068,.029),V(1,1,1));
  const fast=gear(pivot,.018,-.067,.024,metalN,18,1);
  const small=gear(pivot,-.023,-.058,.015,metalN,12,-1.5);
  const pendulum=gear(pivot,-.011,-.086,.014,metalN,12,.94);
  for(const [a,l,h]of [[2.28,.103,.038],[.32,.141,.041]]){
    const tip=(r,offset=0)=>V(Math.cos(a)*r+Math.sin(a)*offset,Math.sin(a)*r-Math.cos(a)*offset,h);
    hands.face(black,tip(-.027),tip(l*.52,.012),tip(l),tip(.55*l,-.011));
    hands.beam(black,tip(0),tip(l),.003);
    hands.beam(edge,tip(.025),tip(l*.72),.0019);
  }
  hands.add(disc,edge,V(0,0,.049),V(.011,.012,.011),face);
  const seconds=new T.Group();
  filigree.beam(0xaa282b,V(0,-.049,.047),V(0,.174,.047),.0022);
  filigree.add(new T.TorusGeometry(.01,.0018,6,16),deep,V(0,-.043,.047),V(1,1,1));
  filigree.mesh(seconds,metalN,false);
  hands.mesh(pivot,metalN,false);
  chassis.mesh(pivot,metalN,false);
  const lens=new T.Mesh(new T.SphereGeometry(.184,44,22,0,TAU,0,Math.PI/2),crystal);
  lens.scale.y=.053;lens.position.z=.053;lens.rotation.x=Math.PI/2;
  pivot.add(seconds,lens);root.add(pivot);
  const chain=new Batch();
  const segment=new T.TorusGeometry(.015,.0036,4,13);
  for(let i=0;i<41;i++){
    const y=.325+i*.026;
    chain.add(segment,i%2?edge:brass,V(-.008*Math.sin(y*4.2),y,0),V(.74,1,1),
      new T.Quaternion().setFromAxisAngle(V(0,1,0),i%2?1.08:.22));
  }
  const links=chain.mesh(pivot,metalN,false);
  const offset=V();
  let angle=1.09;
  return (camera,time,dt,age,mood,held,motion)=>{
    const appear=smooth(2.37,3.27,time)*(1-smooth(6.1,6.92,time));
    pivot.visible=appear>.001;
    if(!pivot.visible)return 0;
    angle+=dt*1.29*(1-smooth(3.38,6.29,time));
    seconds.rotation.z=-angle;
    small(angle*2.4);fast(angle*2.4);pendulum(.47*Math.sin(14.2*age));
    metalN.uniforms.glow.value=.4+.71*mood+.183*held;
    dial.material.color.set(0xffebd1).multiplyScalar(.17+.78*mood+.31*held);
    crystal.uniforms.glow.value=.36+.58*mood;
    const narrow=1-smooth(.5,1.32,camera.aspect);
    const ext=Math.tan(camera.fov*Math.PI/360)*1.29;
    const sway=motion*(.096*Math.sin(3.27*age)+.019*Math.sin(8.91*time));
    pivot.scale.setScalar(ext*(.72-.156*narrow));
    pivot.quaternion.copy(camera.quaternion);
    pivot.rotateZ(-.087+sway);pivot.rotateY(.16+.12*Math.sin(time*1.47));
    links.rotation.z=-.84*sway;
    links.position.x=-.272*Math.sin(.84*sway);
    offset.set((-.713+.11*narrow+.028*sway)*camera.aspect,.518+.088*narrow+.71*(1-appear),0).multiplyScalar(ext);
    offset.z=-1.29;
    pivot.position.copy(offset).applyQuaternion(camera.quaternion).add(camera.position);
    return angle;
  };
}

function wick(){
  const geo=new T.SphereGeometry(1,24,20),p=geo.attributes.position;
  for(let i=0;i<p.count;i++){
    const h=p.getY(i)*.5+.5,k=1.1-h*.94;
    p.setXYZ(i,p.getX(i)*.055*k,.195*h-.111,p.getZ(i)*.046*k);
  }
  return new T.Mesh(geo,new T.ShaderMaterial({
    uniforms:{t:{value:0}},
    vertexShader:`varying vec3 local;
      uniform float t;
      void main(){
        local=position;
        vec3 p=position;
        float y=position.y+.11;
        p.x+=y*y*(.65*sin(11.*t+19.*y)+.32*sin(t*23.-11.*y));
        p.y+=y*(.076*sin(23.*t)+.11*sin(9.4*t));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying vec3 local;
      void main(){
        float h=(local.y+.11)*5.;
        vec3 flame=mix(vec3(.62,.42,.94),vec3(1.,.94,.52),smoothstep(.0,.13,h));
        flame=mix(flame,vec3(1.,.28,.022),smoothstep(.12,.86,h+13.*abs(local.x)));
        gl_FragColor=vec4(flame,1.);
        #include <colorspace_fragment>
      }`
  }));
}
export const words='此后如竟没有了炬火，我便是唯一的光';
function panel(){
  const c=document.createElement('canvas');c.width=960;c.height=300;
  const g=c.getContext('2d');
  const fade=g.createLinearGradient(0,0,c.width,168);
  for(const [k,color]of [[0,'#481e19'],[.27,'#a56a38'],[.76,'#66311f'],[1,'#390e13']])fade.addColorStop(k,color);
  g.fillStyle=fade;g.fillRect(0,0,c.width,c.height);
  const rng=random(815);
  for(let i=0;i<5200;i++){
    g.fillStyle=rng()>.37?'#43151846':'#ffd96652';
    g.fillRect(rng()*960,rng()*300,7*rng(),1.81);
  }
  for(const p of [6,22]){
    g.strokeStyle='#efb25f';g.lineWidth=p===6?8:3;
    g.strokeRect(p,p,960-2*p,300-p*2);
  }
  g.font='bold 86px KaiTi,STKaiti,SimSun,serif';g.textAlign='center';g.textBaseline='middle';
  for(const [j,line]of words.split('，').entries()) {
    const y=97+j*111;
    g.fillStyle='#27141f';g.fillText(line,478,y-5);
    g.fillStyle='#fff1bf';g.fillText(line,481,y);
  }
  const map=canvasTexture(c);
  const strip=new T.Mesh(new T.CylinderGeometry(.188,.188,.114,46,1,true,-1.09,2.18),new T.MeshBasicMaterial({map}));
  strip.position.y=-.257;
  return strip;
}
export function handLight(scene,camera,map) {
  const holder=new T.Group(),casework=new Batch(),metalN=metal();
  lathe(casework,[[.001,-.341],[.14,-.341],[.183,-.327],[.185,-.195],[.142,-.169],
    [.069,-.16],[.045,-.141],[.001,-.14]],brass);
  lathe(casework,[[.001,.142],[.188,.155],[.183,.192],[.114,.208],[.104,.256],
    [.07,.287],[.042,.291],[.005,.295]],middle);
  for(const [y,r,t,tint] of [[-.331,.177,.012,black],[-.32,.185,.008,edge],[-.195,.186,.008,edge],
    [-.18,.159,.011,deep],[-.144,.071,.012,brass],[-.122,.06,.006,edge],[.163,.187,.011,black],
    [.19,.179,.008,edge],[.214,.116,.007,brass],[.258,.108,.009,edge],[.283,.072,.005,brass]])band(casework,r,t,y,tint);
  for(let i=0;i<64;i++){
    const a=TAU*i/64;
    const at=(r,h,k=a)=>V(Math.sin(k)*r,h,Math.cos(k)*r);
    if(i%2===0){
      casework.beam(i%4?brass:black,at(.114,.22),at(.11,.245),.011,.012);
      casework.beam(black,at(.161,-.184),at(.145,-.172),.007,.012);
    }
    if((i+8)%16===0){
      const foot=at(.167,-.19),top=at(.16,.171);
      casework.beam(brass,foot,top,.009);
      for(const y of [-.163,-.123,.114,.153])casework.add(disc,edge,at(.164,y),V(.014,.024,.014));
      for(const s of [-1,1]){
        const first=at(.16,.104),mid=at(.163,.139,a+s*.14);
        casework.beam(black,first,mid,.004);
        casework.beam(brass,mid,at(.16,.181,a+s*.19),.004);
      }
    }
    if(i%8===0)casework.beam(edge,at(.187,.175),at(.112,.217),.006);
  }
  casework.add(new T.TorusGeometry(.081,.011,7,48),brass,V(0,.373,0),V(1,.99,1));
  casework.add(disc,brass,V(0,.299,0),V(.029,.044,.029));
  casework.add(disc,black,V(0,-.098,0),V(.012,.048,.012));
  casework.add(disc,brass,V(0,-.137,0),V(.051,.024,.051));
  casework.mesh(holder,metalN,false);
  const jar=glass(),globe=new T.Mesh(new T.LatheGeometry([
    [.089,-.162],[.116,-.141],[.137,-.081],[.139,-.021],[.124,.045],[.087,.113],[.087,.18]
  ].map(([x,y])=>new T.Vector2(x,y)),44),jar);
  const fire=wick();
  const bulb=new T.PointLight(0xff963b,0,5.73);
  const badge=panel();
  bulb.position.set(0,.022,-.11);
  holder.add(globe,badge,fire,bulb);
  const light=lamp(holder,map,V(0,.011,.17),1.32,.0,0xff9635);
  const ember=lamp(holder,map,V(0,-.084,.04),.153,.42,0xfb7443);
  scene.add(holder);
  // 点中时认投影后的提梁、灯身与底座，给指尖留最小直径。
  const point=V();
  const coords=[0,0,0,0];
  function move(t,on,age,study,motion){
    const available=smooth(2.93,3.49,t)*(1-smooth(6.31,6.95,t));
    holder.visible=available>.002;
    if(!holder.visible) return null;
    const flicker=(.86+.077*Math.sin(21*age)+.064*Math.sin(37*age)+.04*Math.sin(9*age))*on;
    const aspect=camera.aspect,narrow=1-smooth(.5,1.11,aspect);
    const d=1.31;
    const ext=Math.tan(camera.fov*Math.PI/360)*d;
    const sway=(.084*Math.sin(age*3.41)+.053*Math.sin(age*1.28))*(1-.87*study)*motion;
    const x=(.652-.15*narrow-.081*on+.066*sway)*(1-.984*study)*aspect;
    const y=T.MathUtils.lerp(-.554+.108*narrow+.146*on-.88*(1-available),-.012,study)+.047*sway;
    holder.position.set(x*ext,y*ext,-d).applyQuaternion(camera.quaternion).add(camera.position);
    holder.quaternion.copy(camera.quaternion);
    holder.rotateY((-.24+Math.sin(age*1.16)*.16)*(1-.95*study));
    holder.rotateX(-.137-.079*study);
    holder.rotateZ(sway);
    const size=T.MathUtils.lerp(.72+.086*on-.091*narrow,Math.min(2.01-.31*narrow,3.45*aspect),study);
    holder.scale.setScalar(size*ext);
    metalN.uniforms.glow.value=.58+.45*on+.41*study;
    metalN.uniforms.fire.value=.85*flicker;
    jar.uniforms.glow.value=.61+.46*on;
    jar.uniforms.fire.value=flicker;
    badge.material.color.setScalar(.165+.21*on+.635*study);
    light.material.opacity=.42*flicker;ember.material.opacity=.61-.5*on+.16*Math.sin(5.13*age);
    bulb.intensity=2.14*flicker*available*(1.-.41*study);
    fire.visible=flicker>.015;
    fire.material.uniforms.t.value=age;
    fire.scale.set(.49+.48*on,on,.49+.48*on);
    fire.position.y=-.073*(1-on);
    point.copy(holder.position).project(camera);
    coords[0]=point.x;coords[1]=point.y;
    coords[2]=.239*size/aspect;coords[3]=.406*size;
    return coords[1]<-.97 ? null : coords;
  }
  move.locus=holder.position;
  return move;
}
