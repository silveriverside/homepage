// 世界面。玻璃穹顶照着轨道，桥上的末班车也有自己的去向。
import * as T from 'three';
import { V, TAU, Batch, random, lamp } from '../../lib/geometry.js';

const lapis=0x18162e,clay=0x89516c,mist=0x324264,copper=0xc08567,honey=0xffdb81;
const cream=0xffecc3,ink=0x151224,wine=0x492d48;
const yAxis=V(0,1,0);
const norm=V(0,0,1);
const flat=()=>new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
const rotation=(to,from=norm)=>new T.Quaternion().setFromUnitVectors(from,to.clone().normalize());

function band(b,color,p,r,width,normal=yAxis){
  b.add(new T.TorusGeometry(r,width,4,r<.14?17:49),color,p,V(1,1,1),rotation(normal));
}

function pier(b,color,x,y,z,r,h,ratio=1){
  b.add(new T.CylinderGeometry(r*ratio,r,h,32),color,V(x,y,z),V(1,1,1));
}

function railing(b,y,r,lit=true){
  for(const dh of [0,.071,.135]){
    band(b,dh===.135&&lit?copper:lapis,V(0,y+dh,0),r,dh===0?.017:.0054);
  }
  for(let j=0;j<59;j++){
    const a=j*TAU/59;
    const x=Math.cos(a)*r,z=Math.sin(a)*r;
    b.box(j%5?lapis:clay,x,y+.067,z,.008,.14,.008);
    if(j%5===0&&lit)b.rock(j%3?copper:honey,x,y+.144,z,.014,.014,.014);
  }
}

// 灯亮在栏杆后面，部分窗格有人影、帘子或花盆挡住。
function apartments(g,x,y,z,r,levels,count,seed){
  const b=new Batch(true),rng=random(seed);
  const level=.631;
  for(let j=0;j<levels;j++){
    const floor=-level*j;
    pier(b,j%2?0x26223a:0x211e37,0,floor-.09,0,r,.68);
    const deck=r*(j?1.12:1.23);
    for(let k=0;k<count;k++){
      const a=k*TAU/count,u=Math.sin(a),v=Math.cos(a);
      const pane=r*TAU/count*.40;
      function box(c,h,depth,w,height,thickness,dx=0) {
        b.box(c,(r+depth)*u+v*dx,h+floor,(r+depth)*v-u*dx,w,height,thickness,0,a);
      }
      const c=rng()<.23?0x37384b:rng()<.8?rng()>.4?honey:0xeb925e:0x7ebedf;
      box(lapis,0,.005,pane+.065,.385,.062);
      box(c,0,.044,pane,.239,.024);
      b.add(new T.CircleGeometry(pane*.5,13),c,V((r+.056)*u,floor+.111,(r+.056)*v),
        V(1,1,1),rotation(V(u,0,v)));
      box(lapis,.074,.061,.008,.34,.008);
      for(const h of [.029,.139])box(ink,h,.061,pane+.012,.009,.01);
      box(ink,-.161,.044,pane*1.28,.046,.106);
      box(clay,-.14,.078,pane*1.32,.012,.074);
      if(rng()<.72)box(lapis,.012,.065,.031,.296,.011,pane*(rng()-.53));
      if(rng()<.33){
        box(ink,-.105,.085,.041,.074,.017,-.021);
        b.rock(0x27404a,(r+.089)*u-.02*v,floor-.042,(r+.089)*v+.02*u,.051,.055,.038);
      }
      if(rng()<.24){
        const o=(r+.068);
        box(ink,-.071,.071,.058,.105,.027,pane*.159);
        b.rock(ink,o*u+v*pane*.159,floor+.009,o*v-u*pane*.159,.033,.038,.024);
      }
      box(wine,.031,.016,.035,.59,.052,pane*.94);
      box(clay,.203,.016,.049,.139,.062,pane*.94);
    }
    pier(b,lapis,0,floor-.337,0,deck,.077);
    pier(b,mist,0,floor-.387,0,deck*.913,.058,1.07);
    band(b,clay,V(0,floor-.301,0),deck,.009);
    railing(b,floor-.279,deck*.976,j<2);
  }
  const mesh=b.mesh(g,flat(),false);
  mesh.position.set(x,y,z);
}

function observatory(root,map){
  const x=-3.49,y=2.13,z=-9.42;
  apartments(root,x,y-.279,z,.83,3,18,7891);
  const b=new Batch(true),deck=new T.Group();
  deck.position.set(x,y,z);root.add(deck);
  pier(b,0x202742,0,.13,0,.944,.32);
  pier(b,clay,0,.294,0,.976,.038);
  pier(b,ink,0,.341,0,1.077,.058);
  for(const r of [.94,.977,1.055]){
    band(b,r===.977?copper:mist,V(0,.401,0),r,.018);
  }
  for(let i=0;i<76;i++){
    const a=i*TAU/76;
    b.box(i%4?copper:cream,.951*Math.sin(a),.059,.951*Math.cos(a),.012,i%4?.074:.171,.028,0,a);
  }
  const roof=new T.Group();
  deck.add(roof);
  roof.position.y=.43;
  const metal=new Batch(true);
  // 古铜穹顶的两爿张开，中央留一道向天的缝。
  for(const sign of [-1,1]){
    function at(theta,phi,rad=1){
      return V(sign*rad*(.165+.83*Math.sin(theta)),
        rad*.87*Math.cos(theta)*Math.sin(phi),rad*Math.cos(theta)*Math.cos(phi));
    }
    for(let k=0;k<18;k++){
      const a=k*Math.PI/18,b=(k+1)*Math.PI/18;
      for(let i=0;i<13;i++){
        const s=i*TAU/52,t=(i+1)*TAU/52;
        const c=k<4?0x283052:k<7?0x444565:k>11?0x1b233a:0x3c3c5b;
        metal.face(c,at(s,a),at(s,b),at(t,b),at(t,a));
        if(k<11)metal.beam(k%4?0x765369:copper,at(s,a,1.011),at(t,a,1.011),k%4?.004:.013);
        if(i===0 || i===2 || i===6)metal.beam(i?clay:copper,at(s,a,1.011),at(s,b,1.011),.011);
      }
    }
    for(let k=0;k<15;k++){
      const a=k*Math.PI/21;
      const pos=at(.062,a,1.022);
      metal.rock(k%2?copper:cream,pos.x,pos.y,pos.z,.016,.016,.016);
    }
  }
  metal.mesh(roof,flat(),false);
  const arm=new T.Group();roof.add(arm);
  const tube=new Batch(true);
  pier(tube,0x24213d,0,1.02,0,.176,1.632,.67);
  for(const [i,h] of [.68,.77,1.09,1.25,1.53,1.72,1.78,1.836].entries()){
    pier(tube,i%2?0xcd9468:clay,0,h,0,.19-h*.024,.038);
  }
  pier(tube,0x8ee1f4,0,1.855,0,.126,.012);
  pier(tube,0x311e32,0,1.09,.165,.041,1.053);
  for(const s of [-1,1]){
    tube.beam(clay,V(s*.08,.8,.09),V(s*.08,1.66,.056),.009);
  }
  tube.mesh(arm,flat(),false);
  lamp(arm,map,V(0,1.89,.025),.73,.37,0x79dbff);
  for(const off of [-.4,.4]){
    b.beam(copper,V(off,.286,.97),V(off,.926,.97),.009);
    b.rock(cream,off,.935,.97,.026,.026,.026);
    lamp(deck,map,V(off,.942,1.),.44,.46,honey);
  }
  b.mesh(deck,flat(),false);
  return t=>{
    roof.rotation.y=1.068+.069*Math.sin(t*.6);
    arm.rotation.x=.71+.147*Math.sin(t*.5);
  };
}

// 石脚贴着窗下接到云海。
function foundation(b,x,y,z,r){
  const base=y+.014;
  pier(b,0x17172d,x,base-3.1,z,r*.84,6.24,1.13);
  pier(b,0x241b36,x,base-.184,z,r*.927,.394,1.11);
  for(let k=0;k<6;k++){
    band(b,k%2?lapis:clay,V(x,base-.078*k,z),r*(1.057-k*.034),.015);
  }
  for(let i=0;i<16;i++){
    const a=i*TAU/16,v=Math.sin(a),u=Math.cos(a);
    b.beam(i%2?0x40304a:0x27213c,V(x+u*r*1.07,base,z+v*r*1.07),
      V(x+u*r*.886,base-.882,z+v*r*.886),r*.071);
    b.beam(0x201b32,V(x+u*r*.932,base-.43,z+v*r*.932),V(x+u*r*.867,base-6.3,z+v*r*.867),r*.064);
  }
}

// 屋脊的风旗与花藤共用湖面收笔的风向。
function lodgings(root,map){
  const x=4.753,y=1.36,z=-11.216;
  apartments(root,x,y,z,.86,4,21,921);
  const b=new Batch(true),deck=new T.Group();
  deck.position.set(x,y,z);root.add(deck);
  pier(b,lapis,0,.38,0,1.3,.16,.91);
  band(b,copper,V(0,.36,0),1.286,.014);
  const rng=random(326);
  const nodes=[[1.34,.44],[1.22,.53],[.916,.63],[.731,.88],[.409,1.26],[.171,1.62],[.148,1.8],[.042,1.89]];
  const panels=22;
  function pos(a,k,y=0){
    const [r,h]=nodes[k];return V(r*Math.cos(a),h+y,r*Math.sin(a));
  }
  for(let j=0;j<panels;j++){
    const a=j*TAU/panels,d=(j+1)*TAU/panels;
    for(let k=1;k<nodes.length;k++){
      const hue=j<6?[0x634059,0x75465c,0x533651][j%3]:j===6?0x70445e:j<14?0x3b2d48:0x201d35;
      b.face(hue,pos(a,k),pos(d,k),pos(d,k-1),pos(a,k-1));
      b.beam(j%2?clay:copper,pos(a,k-1,.009),pos(a,k,.009),.0078);
      if(k===1||k===3||k===6)b.beam(j%2?copper:clay,pos(a,k),pos(d,k),.014);
    }
    if(j<6||j>9)continue;
    for(let i=0;i<15;i++){
      const a0=a+rng()*.38,dx=1.278*Math.cos(a0),dz=1.26*Math.sin(a0),h=rng()*.32;
      b.beam(0x222139,V(dx,.455,dz),V(dx+.022,.392-h,dz+.011),.009);
      for(let k=0;k<4;k++){
        const hue=rng()<.22?0xd47d88:rng()<.7?0x1d3146:0x3f5058;
        b.rock(hue,dx+rng()*.048,.456-h*k/4,dz+rng()*.028,.034,.056,.046);
      }
    }
  }
  pier(b,copper,0,2.117,0,.018,.792);
  for(const h of [1.89,2.45]) b.rock(h===1.89?copper:cream,0,h,0,.062,.084,.062);
  lamp(deck,map,V(0,2.49,0),1.03,.49,0xffeb89);
  const banner=new T.Mesh(new T.PlaneGeometry(1,.19,23,2),new T.MeshBasicMaterial({color:0xbc5352,side:T.DoubleSide}));
  deck.add(banner);banner.position.y=2.26;
  banner.frustumCulled=false;
  b.mesh(deck,flat(),false);
  return (t,wind)=>{
    const p=banner.geometry.attributes.position;
    const uv=banner.geometry.attributes.uv;
    for(let j=0;j<p.count;j++){
      const u=uv.getX(j),a=u*7.-t*3.91;
      p.setXYZ(j,-u*wind,.13*(uv.getY(j)-.5)*(1.-u*.66)+u*.093*Math.sin(a),.13*u*Math.cos(a));
    }
    p.needsUpdate=true;
  };
}

function span(root,map){
  const cars=new Batch(true),track=new Batch(true);
  const z=-13,h=-.09,w=.629;
  for(let j=-11;j<12;j++){
    const x=j*1.83;
    track.box(clay,x,h+.025,z+.24,1.83,.02,.029);
    track.box(lapis,x,h+.071,z+.244,1.83,.009,.014);
    track.box(lapis,x,h+.279,z-.173,1.83,.008,.012);
    for(let k=0;k<11;k++)track.box(lapis,x+k*1.83/11,h+.041,z+.23,.012,.084,.021);
    track.box(ink,x,h+.138,z-.169,.019,.358,.02);
    track.box(wine,x,h+.298,z-.169,.099,.051,.041);
    track.rock(honey,x,h+.34,z-.159,.02,.02,.02);
  }
  for(let i=0;i<6;i++){
    const x=-i*w;
    cars.box(ink,x,.068,0,.613,.107,.139);
    cars.box(i%2?0x693047:0x97374b,x,.132,0,.609,.137,.148);
    cars.box(ink,x,.211,0,.612,.036,.162);
    cars.box(copper,x,.236,0,.571,.012,.154);
    cars.box(clay,x,.171,.04,.646,.016,.081);
    for(let j=0;j<7;j++){
      const u=x+(j-3)*.083;
      const colour=j===5&&i%2?0x4a2a4a:(j+i)%3?honey:cream;
      cars.box(colour,u,.143,.079,.059,.072,.018);
      if((j+i)%3===1)cars.rock(ink,u-.009,.121,.091,.016,.021,.005);
    }
    for(const k of [-1,1])cars.rock(lapis,x+k*.18,.025,.054,.059,.051,.056);
    if(i%2===1){
      cars.beam(lapis,V(x,.22,0),V(x+.069,.307,0),.009);
      cars.beam(lapis,V(x+.069,.307,0),V(x-.092,.309,0),.009);
    }
  }
  cars.rock(honey,.322,.1,.063,.031,.034,.024);
  cars.rock(0xff755b,-5*w-.31,.099,.073,.021,.024,.024);
  track.mesh(root,flat(),false);
  const car=cars.mesh(root,flat(),false);
  lamp(car,map,V(.344,.103,.115),.59,.87,honey);
  lamp(car,map,V(-5*w-.351,.102,.119),.41,.6,0xee4e37);
  return t=>car.position.set((t-11.78)*1.83+1.81,h+.014,z+.09);
}

export function* nightShift(root,map){
  const stone=new Batch();
  foundation(stone,-3.49,2.13-.279-.631*2-.374,-9.42,.88);
  foundation(stone,4.753,1.36-.631*3-.374,-11.216,.91);
  stone.mesh(root,flat(),false);
  yield;
  const dome=observatory(root,map);
  yield;
  const roof=lodgings(root,map);
  yield;
  const bridge=span(root,map);
  return (t,wind)=>{
    dome(t);roof(t,wind);bridge(t);
  };
}
