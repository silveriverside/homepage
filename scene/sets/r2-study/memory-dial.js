// 折回奇物柜，镜圈旁的指针记住最后一次翻面或调参。下次进原件时仍由原件自己决定初态。
import * as T from 'three';
import { V, TAU, Batch, random } from '../../lib/geometry.js';
import { patina } from './projector.js';

const gold=0xe4b666, edge=0xb57a48, brass=0x784734, dark=0x251820,verdigris=0x256363;
const arc=(b,r,d,c,x,y,z,start=0,span=TAU)=>{
  const n=Math.max(12,Math.ceil(span*r*19));
  const count=span===TAU?Math.max(n,26):n;
  b.add(new T.TorusGeometry(r,d,5,count,span),c,V(x,y,z),V(1,1,1),
    new T.Quaternion().setFromAxisAngle(V(0,0,1),start));
};
const tooth=(b,r,n,start,span,x,y,z,depth,width,c)=>{
  for(let i=0;i<n;i++) {
    const a=start+i*span/n;
    b.box(c,x+r*Math.cos(a),y+r*Math.sin(a),z,depth,width,.008,a);
  }
};

// 一只齿轮，一枚偏心月。两只表的加力方向相反。
function ratchet(warm,hub,r,metal){
  const s=warm?1:-1;
  const b=new Batch(), dial=new Batch(), back=new Batch(), pointers=new Batch();
  const lat=r+.116,x=-s*.14,y=-Math.sqrt(lat**2-x*x)-.025;
  arc(back,.079,.008,brass,x,y,-.032);
  arc(back,.043,.027,dark,x,y,-.032);
  for(const hand of [-1,1]) {
    const to=V(x+hand*.078,y-.034,-.04),from=V(x+hand*.119,y+.092,-.036);
    back.beam(brass,to,from,.019,.014);
    back.beam(edge,V(x,y-.059,-.044),to,.009);
    back.rock(edge,to.x,to.y,to.z,.013,.013,.016);
  }
  back.mesh(hub,metal,false);
  arc(b,.058,.01,warm?edge:verdigris,0,0,.001);
  arc(b,.041,.004,gold,0,0,0);
  tooth(b,.072,26,0,TAU,0,0,.001,.019,.009,edge);
  tooth(b,.023,7,0,TAU,0,0,.006,.042,.009,brass);
  b.rock(0xeeda99,-.024,.01,.004,.013,.013,.006);
  b.rock(edge,0,0,.018,.018,.018,.012);
  const drive=b.mesh(hub,metal,false);drive.position.set(x,y,.018);
  // 细牙压进镜圈，反光只在外沿和铆钉上。
  for(const q of [-1,1]){
    const angle=q<0?3.545:.256;
    tooth(dial,r+.02,27,angle,1.02,0,0,.023,.01,.0036,q<0?0xfbce96:gold);
    for(const a of [angle,angle+1]) {
      const dx=(r+.02)*Math.cos(a),dy=(r+.02)*Math.sin(a);
      dial.rock(dark,dx,dy,.022,.011,.011,.005);
      dial.rock(gold,dx,dy,.024,.008,.008,.006);
    }
  }
  dial.mesh(hub,metal,false);
  const gem=warm?0xe58b53:0x71cde3;
  pointers.box(dark,0,r+.06,.028,.019,.104,.008);
  for(const hand of [-1,1]){
    pointers.beam(gold,V(0,r+.009,.037),V(hand*.018,r+.084,.037),.0034);
    pointers.beam(edge,V(hand*.018,r+.084,.037),V(0,r+.109,.037),.0034);
  }
  pointers.rock(gem,0,r+.076,.044,.012,.021,.01);
  arc(pointers,.024,.004,edge,0,r+.074,.039);
  for(const h of [.029,.039,.049])pointers.box(gold,0,r+h,.041,.009,.004,.005);
  const needle=pointers.mesh(hub,metal,false);
  const scale=new Batch();
  for(let i=0;i<24;i++){
    const a=i*TAU/24;
    const p=V((r+.068)*Math.cos(a),(r+.068)*Math.sin(a),.026);
    scale.rock(0xffdfac,p.x,p.y,p.z,.005,.005,.004);
  }
  scale.mesh(hub,metal,false);
  return (tilt,lift,angle)=>{
    const a=s*(.021+1.84*(1.-tilt)-.44*lift);
    const dir=a+angle;
    needle.rotation.z=dir;
    drive.rotation.z=.031-dir*(r+.031)/.07;
  };
}

export function memoryDial(kind,hub,r,face){
  const warm=kind==='turtle';
  const spin=ratchet(warm,hub,r,patina(.32));
  const original=face.material.map;
  let angle=0,echo=null,seen=null;
  function release(){
    if(!echo)return;
    face.material.map=original;
    echo.dispose();echo=null;
  }
  function remember(detail,source){
    release();
    if(warm){
      angle=(detail.face?Math.PI:0)+detail.tilt-.091*detail.cracks-.452;
    }else{
      angle=1.79-(detail.mass+1)/1.5*4.56+(detail.real?.52:0);
      if(source) {
        echo=new T.CanvasTexture(source);
        echo.colorSpace=T.SRGBColorSpace;
        echo.anisotropy=4;
        face.material.map=echo;
      }
    }
    seen=detail;
    if(echo)original.dispose();
  }
  return {
    update:(tilt,lift)=>spin(tilt,lift,angle),
    remember,release,
    state:()=>seen?{...seen,surface:!!echo}:null
  };
}

// 被抽屉遮住的小行星仪。黄铜后面有一小片星图。
// 抽屉的走程带动轮子，手离开之后由小飞轮接着走。这是仪器装饰，没把星位当历表。
export function orrery(root,glow){
  const core=new T.Group(),wheel=new T.Group(),ring=new Batch(),sweep=new Batch(),teeth=new Batch();
  core.position.set(0,2.373,-2.086);
  core.add(wheel);
  root.add(core);
  const metal=patina(.5),seed=random(3792);
  // 刻在纸上的等高线、极轴和星点。
  const plate=document.createElement('canvas');
  plate.width=1704;plate.height=980;
  const ink=plate.getContext('2d');
  ink.translate(852,490);
  const fall=ink.createRadialGradient(0,0,12,0,0,880);
  fall.addColorStop(0,'#214550');fall.addColorStop(.56,'#132d39');fall.addColorStop(1,'#180f1b');
  ink.fillStyle=fall;ink.fillRect(-852,-490,1704,980);
  for(let k=0;k<3240;k++){
    const x=seed()*1704-852,y=seed()*980-490;
    ink.fillStyle=seed()>.58?'#f2c3892a':'#06162647';ink.fillRect(x,y,seed()*4+1,seed()*1.4+1);
  }
  function ellipse(x,y,w,h,roll,col,width=1.4){
    ink.beginPath();ink.ellipse(x,y,w,h,roll,0,TAU);ink.lineWidth=width;ink.strokeStyle=col;ink.stroke();
  }
  for(const side of [-1,1]){
    ink.beginPath();
    for(let i=0;i<7;i++){
      const x=side*(550+117*Math.sin(i*.4)),y=-92-i*35+55*Math.sin(i*1.1);
      ellipse(x,y,6,6,0,'#f6d6a4',3);
      ink.beginPath();ink.moveTo(x,y);
      if(i<6) {
        const xi=i+1;ink.lineTo(side*(550+117*Math.sin(xi*.4)),-92-xi*35+55*Math.sin(xi*1.1));
        ink.strokeStyle='#f0c4859b';ink.stroke();
      }
    }
    for(let k=0;k<8;k++)ellipse(782*side,416,200+k*11,860-k*8,side*.23,'#bc8a573d');
  }
  for(let i=0;i<23;i++)ellipse(0,0,111+i*13,388,i*.128,'#65a5a348',1.8);
  for(let i=0;i<12;i++)ellipse(0,-303+i*55,Math.sqrt(388**2-(-303+i*55)**2),17,0,'#bf996d70',1.8);
  for(let i=0;i<414;i++){
    const x=seed()*1704-852,y=seed()*980-490,h=1+4*seed()**12;
    ink.fillStyle=h>4?'#ffcf87':'#ffdf9e9b';ink.beginPath();ink.arc(x,y,h,0,TAU);ink.fill();
    if(h>4){ink.fillRect(x-h*2.3,y-1,h*4.6,2);ink.fillRect(x-1,y-2*h,2,4*h);}
  }
  const atlas=new T.CanvasTexture(plate);atlas.colorSpace=T.SRGBColorSpace;
  const disk=new T.Mesh(new T.PlaneGeometry(2.605,1.529),new T.MeshBasicMaterial({map:atlas}));
  disk.position.z=-.032;core.add(disk);
  for(const r of [.418,.518,.562,.649,.704])arc(ring,r,r===.649?.016:.005,brass,0,0,0);
  tooth(ring,.668,144,0,TAU,0,0,.019,.024,.006,edge);
  tooth(ring,.537,48,0,TAU,0,0,.007,.031,.009,brass);
  tooth(ring,.669,12,0,TAU,0,0,.029,.047,.011,gold);
  for(let i=0;i<12;i++){
    const a=i*TAU/12,x=.601*Math.cos(a),y=.601*Math.sin(a);
    arc(ring,.021,.005,edge,x,y,.018);
    ring.rock(i%3?gold:0x60a197,x,y,.019,.014,.014,.012);
  }
  ring.mesh(core,metal,false);
  // 分日与月的针、游丝和月相窗。
  arc(sweep,.476,.009,edge,0,0,.051);
  arc(sweep,.355,.007,brass,0,.089,.077);
  arc(sweep,.331,.004,gold,0,.079,.08);
  tooth(sweep,.464,87,0,TAU,0,0,.061,.027,.004,edge);
  for(const k of [-1,1]){
    const tip=V(k*.213,k*.548,.069);
    sweep.beam(edge,tip,V(0,0,.065),.011);
    sweep.rock(gold,tip.x,tip.y,.069,.023,.023,.023);
    sweep.beam(brass,V(k*.351,k*-.317,.073),V(0,0,.069),.008);
    sweep.rock(verdigris,k*.351,k*-.317,.086,.037,.037,.037);
  }
  sweep.beam(edge,V(.308,.361,.072),V(0,0,.065),.008);
  arc(sweep,.079,.009,edge,.308,.361,.109);
  sweep.rock(0xb48950,.308,.361,.098,.064,.064,.064);
  sweep.mesh(wheel,metal,false);
  teeth.rock(0xe2ba76,0,0,.146,.063,.063,.041);
  tooth(teeth,.107,18,0,TAU,0,0,.127,.046,.008,edge);
  arc(teeth,.076,.012,edge,0,0,.137);
  const sun=teeth.mesh(core,glow,false);
  return (pull,age,motion)=>{
    const angle=pull*2.34+.32;
    wheel.rotation.z=angle-.059*age*motion;
    sun.rotation.z=-1.7*angle+.17*age*motion;
  };
}
