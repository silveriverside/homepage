// 两扇物镜初次陈列原作的 preview.png。内部没有模拟副本或额外滤镜，点击后交还全视口。
import { scrap } from './scrap.js';
import { memoryDial, orrery } from './memory-dial.js';
import { project } from './splice.js';
import * as T from 'three';
import { V, TAU, Batch, smooth, random, lamp } from '../../lib/geometry.js';

const gold=0xd19b58, bronze=0x795035, edge=0xa97c48, ivory=0xf5d497, black=0x1d161b;
const plane = new T.PlaneGeometry(1,1);
function ring(group, r, width, tint, x=0, y=0, z=0, scale=1) {
  group.add(new T.TorusGeometry(r,width,6,r>.29?86:28),tint,V(x,y,z),V(1,scale,1));
}
function dial(batch,r,count,z,long,short,phase=0,minor=bronze) {
  for (let n=0;n<count;n++) {
    const angle=TAU*(n/count+phase), co=Math.cos(angle), si=Math.sin(angle);
    const l=n%6?short:long;
    batch.box(n%6?minor:ivory,(r-l/2)*co,(r-l/2)*si,z,l,n%6?.003:.008,.004,angle);
  }
}
function shade(root,map,x,y,z,w,h,alpha,angle=0) {
  const shadow = new T.Mesh(plane,new T.MeshBasicMaterial({
    map,color:0x020308,transparent:true,opacity:alpha,depthWrite:false
  }));
  shadow.scale.set(w,h,1);
  shadow.position.set(x,y,z);
  shadow.rotation.x=angle;
  root.add(shadow);
  return shadow;
}
function vignette(){
  const page=document.createElement('canvas');page.width=page.height=96;
  const g=page.getContext('2d');
  const fall=g.createRadialGradient(48,48,0,48,48,48);
  fall.addColorStop(0,'rgba(0,0,0,1)');fall.addColorStop(.43,'rgba(0,0,0,.64)');fall.addColorStop(1,'rgba(0,0,0,0)');
  g.fillStyle=fall;g.fillRect(0,0,96,96);
  return new T.CanvasTexture(page);
}

function wall(root,wood,metal) {
  const oak=new Batch(), fittings=new Batch(), rng=random(2175);
  oak.box(black,0,2.84,-2.41,11,5,.22);
  // 背墙向内退，抽屉沿三组木框排开。亮边只留在把手、磨损的边和几道包角。
  const tints=[0x492326,0x753730,0x612c24,0x683022,0x3c2125,0x783f2c];
  for(let j=0;j<7;j++) for(let i=-5;i<=5;i++){
    if (j>=1 && j<=3 && Math.abs(i)<=1) continue;
    const x=i*.886,y=1.291+j*.54, z=-1.37+.028*rng()+(rng()>.92?.09:0);
    const color=tints[Math.floor(tints.length*rng())];
    oak.box(0x231719,x,y,z-.407,.861,.524,.84,0,0,.35);
    oak.box(color,x,y,z+.021,.822,.468,.049,0,0,.44);
    oak.box(0x321b20,x,y,z+.056,.735,.379,.033);
    oak.box(color,x,y-.009,z+.075,.692,.333,.024);
    oak.box(0x9b5634,x,y+.208,z+.057,.81,.012,.013);
    const tint=rng()>.6?bronze:edge;
    fittings.box(tint,x,y,z+.093,.23,.108,.022);
    fittings.box(0x3e2724,x,y,z+.106,.181,.069,.012);
    for(const sign of [-1,1]) fittings.rock(gold,x+sign*.099,y,z+.109,.009,.009,.008);
    fittings.rock(tint,x,y+.023,z+.135,.046,.04,.051);
    ring(fittings,.065,.009,tint,x,y-.039,z+.164,.84);
    if(rng()>.81) {
      const c=rng()>.43 ? 0x8b3527 : 0x30505c;
      oak.box(c,x-.216,y-.033,z+.096,.087,.258,.007,.03);
      fittings.box(gold,x-.218,y+.056,z+.102,.049,.014,.004);
    }
  }
  for(let i=-5;i<=5;i++) if(i!==-1 && i!==0){
    const x=(i+.5)*.886;
    oak.box(0x372126,x,2.77,-1.221,.046,3.47,.09);
    fittings.box(0x865031,x-.009,2.77,-1.169,.009,3.46,.014);
  }
  for(const s of [-1,1]) {
    oak.box(0x321a22,1.335*s,2.39,-1.7,.092,1.78,1.16);
    oak.box(0x89452c,1.335*s,2.39,-1.116,.119,1.78,.1);
    fittings.box(bronze,1.335*s,2.39,-1.056,.031,1.77,.02);
    for(const y of [1.655,3.125]) {
      fittings.box(bronze,1.216*s,y,-1.07,.308,.062,.072);
      fittings.box(gold,1.21*s,y,-1.026,.019,.048,.016);
      fittings.box(0x52322b,1.26*s,y,-1.055,.013,.286,.061);
      fittings.rock(gold,1.335*s,y,-1.01,.026,.026,.026);
    }
  }
  for(const y of [1.55,3.185]) {
    oak.box(0x51231e,0,y,-1.61,2.66,.101,1.18);
    oak.box(0x9d5632,0,y,-1.036,2.81,.064,.093);
    fittings.box(gold,0,y+.016,-.982,2.71,.009,.009);
  }
  oak.box(0x15202a,0,2.36,-2.17,2.62,1.57,.084);
  oak.mesh(root,wood,false);
  fittings.mesh(root,metal,false);
}

// 用原件的取景做圆形小像。龟甲的取样范围在原图输入栏上方，进场后保留完整控件。
const pictures=new Map();
function pictureOf(kind) {
  if(pictures.has(kind))return pictures.get(kind);
  const warm=kind==='turtle';
  const picture=window.__CHENG_PLATES?.[kind] ??
    '../assets/'+(warm?'03-turtle-shell':'04-quantum-field')+'/preview.png';
  const texture=new T.Texture();
  const ready=new Promise(resolve=>{
    new T.ImageLoader().load(picture,image=>{
      texture.image=image;texture.needsUpdate=true;
      resolve();
    },undefined,resolve);
  });
  const result={texture,ready};
  pictures.set(kind,result);return result;
}
export function loadPlates(){
  return Promise.all(['turtle','quantum'].map(k=>pictureOf(k).ready));
}
function glass(kind,radius,refresh) {
  const warm=kind==='turtle';
  const {texture,ready}=pictureOf(kind);
  ready.then(refresh);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=4;
  // 采样只取相同比例的圆，无拉伸。页面没有在贴图里重画。
  const ratio=warm?1.6:1.5625;
  const span=warm?.865:.998;
  texture.repeat.set(span/ratio,span);
  texture.offset.set((warm?.506:.49)-span/(2*ratio),warm?.134:.001);
  const mesh=new T.Mesh(new T.CircleGeometry(radius,96),new T.MeshBasicMaterial({map:texture}));
  return mesh;
}

function objective(kind,root,metal,glow,map,ready) {
  const warm=kind==='turtle';
  const hub=new T.Group(), flange=new Batch(), marks=new Batch(), post=new Batch();
  const r=warm?.383:.336;
  const x=warm?-.6:.612;
  const axle=r+.142;
  const dark=warm?0x673427:0x273646, rim=warm?0xf6c778:0xeac7a8;
  const face=glass(kind,r,ready);
  const frame=new T.Mesh(new T.CylinderGeometry(r+.11,r+.106,.094,80),metal.clone());
  frame.material.vertexColors=false;frame.material.color.set(dark);
  frame.rotateX(Math.PI*.5);frame.position.z=-.052;
  hub.add(frame,face);
  ring(flange,r+.01,.018,rim,0,0,.012);
  ring(flange,r+.034,.008,black,0,0,.001);
  ring(flange,r+.078,.005,gold,0,0,.008);
  ring(flange,r+.095,.012,bronze,0,0,.002);
  ring(flange,r+.11,.0055,edge,0,0,-.008);
  dial(marks,r+.073,144,.012,.032,.018,0,edge);
  for(let j=0;j<8;j++) {
    const a=j*TAU/8, l=r+.095, co=Math.cos(a), si=Math.sin(a);
    flange.rock(black,l*co,l*si,.008,.023,.023,.017,a);
    flange.rock(rim,l*co,l*si,.018,.018,.018,.021,a);
    flange.box(0x3a2322,l*co,l*si,.029,.018,.0038,.004,a+.31);
  }
  for (const side of [-1,1]) {
    const gap=r+.117;
    flange.box(gold,side*gap,0,-.052,.063,.083,.077);
    flange.box(bronze,side*(gap+.023),0,-.056,.031,.129,.125);
    flange.rock(edge,side*(gap+.018),0,-.003,.031,.032,.028);
    flange.beam(bronze,V(side*(gap-.02),0,-.055),V(side*(axle+.037),0,-.055),.022);
    post.box(0x4e2a1c,side*axle,-.46,0,.052,.921,.076);
    post.box(bronze,side*axle,-.46,.039,.028,.921,.017);
    for (const h of [-.085,-.31,-.44]) post.box(gold,side*axle,h,.002,.061,.031,.09);
    post.box(dark,side*axle,-.029,0,.078,.114,.083);
    ring(post,.039,.012,gold,side*axle,0,.04);
    post.rock(edge,side*axle,0,.061,.029,.029,.012);
    post.box(black,side*axle,0,.075,.033,.005,.003,.47);
  }
  marks.box(rim,0,r+.066,.021,.029,.022,.003,.785);
  flange.mesh(hub,metal,false);
  const index=marks.mesh(hub,glow,false);
  const memory=memoryDial(kind,hub,r,face);
  const light=lamp(hub,map,V(warm?-.19:.089,.072,.027),.95,warm?.15:.11,warm?0xffbd63:0x85d5ff);
  root.add(hub);
  const mount=post.mesh(root,metal,false);
  // 支座套在滑槽里，底端随镜片展开伸缩。转轴始终停在黄铜的圆心上。
  const pivot=V();
  const base=V();
  const slider=new Batch();
  for(const side of [-1,1]) {
    const dx=side*axle;
    slider.box(black,dx,.011,0,.094,.029,.182);
    slider.box(edge,dx,.038,0,.082,.029,.169);
    slider.box(bronze,dx,.079,0,.078,.067,.106);
    slider.box(gold,dx,.113,0,.085,.011,.115);
  }
  const shoe=slider.mesh(root,metal,false);
  const poster=new T.Vector3(), outer=new T.Vector3();
  const button=document.querySelector('[data-piece="'+kind+'"]');
  function pose(t,lift,pull,camera,age,motion,active) {
    const tilt=smooth(.35,2.21,t);
    hub.position.set(x,1.992+(warm?.276:.36)*tilt+.044*lift,-1.42+1.581*pull+.071*lift);
    hub.rotation.x=-1.09*(1-tilt)-.14+.027*lift;
    hub.rotation.y=(warm?1:-1)*(.195-.086*lift);
    pivot.set(0,0,-.055).applyQuaternion(hub.quaternion).add(hub.position);
    base.set(pivot.x,1.714,pivot.z);
    mount.rotation.y=shoe.rotation.y=hub.rotation.y;
    mount.position.copy(pivot);
    mount.scale.y=(pivot.y-base.y-.049)/.92;
    shoe.position.copy(base);
    light.material.opacity=.057+.024*Math.sin(age*2+x)*motion;
    memory.update(tilt,lift);
    index.rotation.z=(warm?1:-1)*(.61*(1-tilt)+.073*lift);
    hub.updateWorldMatrix(true,false);
    // 点击区域跟随镜头投影，最小 44 像素，外缘仍交给立体命中。
    poster.set(0,0,0).applyMatrix4(hub.matrixWorld).project(camera);
    outer.set(r+.052,0,0).applyMatrix4(hub.matrixWorld).project(camera);
    const size=Math.max(44,Math.abs(outer.x-poster.x)*innerWidth);
    const left=(poster.x+1)*innerWidth*.5, top=(1-poster.y)*innerHeight*.5;
    button.style.transform='translate('+left.toFixed(2)+'px,'+top.toFixed(2)+'px) translate(-50%,-50%)';
    button.style.width=button.style.height=size.toFixed(2)+'px';
    button.hidden=t<.45 || !active;
  }
  const volume=new T.Sphere(hub.position,r+.092);
  return {pose, memory,circle:camera=>project(camera,hub.position,r),hit:ray=>!button.hidden && ray.intersectsSphere(volume)};
}

export function cabinet(root,map,wood,glow,redraw) {
  const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.39,metalness:.29,side:T.DoubleSide});
  wall(root,wood,metal);
  const clock=orrery(root,glow);
  const shadow=vignette(), tray=new T.Group(), body=new Batch(), trim=new Batch();
  root.add(tray);
  const paper=scrap(tray,shadow);
  // 同一只长屉托起两枚物镜。前沿、衬布、导轨、转轴互相遮挡。
  body.box(0x3d2120,0,1.61,-.481,2.48,.123,1.104);
  body.box(0x14242c,0,1.685,-.437,2.25,.058,.922);
  body.box(0x512820,0,1.728,.07,2.506,.274,.119);
  body.box(0x803623,0,1.72,.145,2.326,.186,.046);
  body.box(0x673027,0,1.72,.172,2.27,.144,.017);
  trim.box(0xab7240,0,1.856,.141,2.489,.022,.023);
  trim.box(0xa0683f,0,1.625,.136,2.471,.013,.027);
  for(const s of [-1,1]){
    body.box(0x6d3625,s*1.203,1.75,-.442,.078,.241,1.077);
    trim.box(gold,s*1.203,1.873,-.442,.032,.015,1.072);
    trim.box(bronze,s*1.208,1.738,.137,.094,.258,.042);
    for (const y of [1.65,1.811]) trim.rock(ivory,s*1.208,y,.157,.016,.015,.019);
    trim.box(gold,s*.65,1.711,.188,.63,.009,.009);
    trim.box(edge,s*.65,1.737,.188,.73,.011,.009);
    trim.box(gold,s*.306,1.725,.192,.052,.052,.009,.7854);
    trim.rock(edge,s*.996,1.719,.193,.027,.027,.027);
  }
  trim.box(bronze,0,1.74,.196,.261,.151,.037);
  trim.box(gold,0,1.74,.216,.216,.129,.012);
  trim.box(black,0,1.74,.224,.192,.106,.01);
  trim.rock(gold,0,1.757,.261,.037,.036,.066);
  ring(trim,.096,.014,gold,0,1.666,.3);
  body.mesh(tray,wood,false);trim.mesh(tray,metal,false);
  const surround=new Batch();
  surround.box(0x17131c,0,.514,-2.944,14,12,.24);
  surround.box(0x24151c,0,.448,1.124,11,.915,.991);
  // 另一节木作接住竖屏上下沿。避免近处桌板后面露出渲染器的清屏色。
  for(let i=0;i<9;i++) {
    const y=4.772+i*.502;
    surround.box(i%2?0x331d25:0x542428,0,y,-1.45,11,.493,.208);
  }
  for(const y of [4.721,4.79,4.94]){
    surround.box(0x4c291f,0,y,-1.05,11,.129,.19);
    surround.box(bronze,0,y-.012,-.94,11,.017,.036);
  }
  surround.mesh(root,wood,false);
  const turtle=objective('turtle',root,metal,glow,map,redraw);
  const quantum=objective('quantum',root,metal,glow,map,redraw);
  const side=new T.PointLight(0xffaa48,4.6,3.7), sky=new T.PointLight(0x89befe,2.3,3.94);
  const gleam=new T.PointLight(0xffbe70,1.8,2.58);
  root.add(side,sky,gleam);
  shade(root,shadow,0,1.81,-1.79,3.6,1.52,.51);
  const pool=shade(root,shadow,0,1.031,-.591,4.64,2.37,.86,-Math.PI*.5);
  shade(tray,shadow,0,1.723,-.49,2.89,1.07,.96,-Math.PI*.5);
  for (const s of [-1,1]) {
    const halo=lamp(root,map,V(.62*s,2.35,-.57),2,.28,s<0?0xff9d43:0x569fff);
    halo.scale.set(2.12,1.36,1);
  }
  const eye=V(),target=V();
  return {
    paper,
    remember:(kind,state,shot)=>(kind==='turtle'?turtle:quantum).memory.remember(state,shot),
    state:()=>({turtle:turtle.memory.state(),quantum:quantum.memory.state()}),
    release:()=>quantum.memory.release(),
    circles:camera=>[turtle.circle(camera),quantum.circle(camera)],
    hit(ray) {
      if(turtle.hit(ray))return 'asset:turtle';
      if(quantum.hit(ray))return 'asset:quantum';
      return false;
    },
    update(t,camera,age=0,motion=0,active=false){
      const pull=smooth(.37,2.04,t), lift=smooth(1.47,2.78,t);
      const push=smooth(.52,4.37,t);
      const narrow=1-smooth(.44,1.44,camera.aspect);
      tray.position.z=-1.17+1.761*pull;
      pool.position.z=-.68+.48*pull;
      side.position.set(-.79,2.58,-.32+1.03*pull);
      sky.position.set(.65,2.45,-.32+1.11*pull);
      gleam.position.set(-1.8,2.94,-.12);
      side.intensity=.97+1.12*lift;
      sky.intensity=.73+.84*lift;
      eye.set((-.56+.82*push)*(1-narrow),2.652+.131*push,3.68-.97*push+1.03*narrow);
      target.set(.041*(1-narrow),2.241+.016*lift,-.96+1.15*pull);
      camera.position.copy(eye);
      camera.lookAt(target);
      const depth=eye.z-(-1.42+1.581*pull+.071*lift);
      const horizontal=(2.81+.76*(1-push))/(2*depth);
      camera.fov=Math.max(42-8.26*push,T.MathUtils.radToDeg(2*Math.atan(horizontal/camera.aspect)));
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
      clock(pull,age,motion);
      paper.pose(camera,pull,age,motion,active);
      turtle.pose(t,lift,pull,camera,age,motion,active);
      quantum.pose(t,lift,pull,camera,age,motion,active);
    }
  };
}
