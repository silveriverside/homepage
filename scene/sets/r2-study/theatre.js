import * as T from 'three';
import { V, Batch, random, lamp } from '../../lib/geometry.js';
import { disc } from './projector.js';

// 加高的剧场。窄屏看得见吊顶的放射线、格栅后的弧窗和桌下的踏板。
export function proscenium(root,map,wood,lit,metal) {
  const back=new Batch(),faces=new Batch(),trim=new Batch(),glints=[];
  const rng=random(98);
  const gold=0xce924c,black=0x241624;
  back.box(0x281724,0,1.12,-2.57,27,24,.34);
  back.box(0x402133,0,-2.81,-1.94,21,7.26,.22);
  back.box(0x572d23,0,.612,1.274,7.66,.56,.18);
  back.box(0x271921,0,-1,1.029,7.9,3.84,.227);
  for(let j=0;j<8;j++){
    const y=.844-j*.046;
    trim.box(j%3?0x6c452c:gold,0,y,1.379,7.56,.008,.023);
  }
  for(let i=-53;i<=53;i++){
    const x=i*.072,h=Math.cos(i*.16)*.081;
    back.box(i%3?0x50262a:0x492125,x,-1.126,1.162,.029,3.06+h,.052);
    trim.box(0x91664a,x,.347,1.18,.007,.13,.033);
    trim.box(0x8a5942,x,-.145+h,1.196,.016,.075,.042);
  }
  for(const s of [-1,1]){
    const x=s*1.93;
    for(let i=0;i<8;i++){
      const y=.09-.14*i;
      back.box(i%2?0x291618:0x67332a,x,y,1.41,.349,.141,.117);
      trim.box(0xc38d51,x,y+.076,1.42,.381,.012,.159);
    }
    for(let i=0;i<31;i++){
      const y=-.699-i*.028;
      const half=.06+.12*Math.sin(i*.13)**2;
      trim.box(0x83532e,x,y,1.424,half,.022,.103);
    }
  }
  for(let k=-1;k<=1;k++){
    const x=k*.192;
    back.beam(0x36202a,V(x,-.64,1.176),V(1.23*x,-.83,1.72),.044,.059);
    trim.beam(0xc0964d,V(1.23*x,-.83,1.68),V(1.23*x,-.838,2.013),.055,.107);
    trim.rock(0xf2c783,1.23*x,-.831,2.021,.056,.032,.074);
  }
  // 放映幕的外沿、手摇机的暗花格。
  for(const s of [-1,1]){
    for(const y of [2.91+s*1.42,2.91+s*1.48]){
      trim.box(gold,0,y,-1.47,4.67,.013,.041);
    }
    for(const x of [s*2.309,s*2.364])trim.box(gold,x,2.88,-1.47,.033,2.95,.04);
    for(let i=0;i<16;i++) {
      const y=1.21+.219*i;
      disc(trim,0x604126,s*2.33,y,-1.109,.048,.046);
      faces.rock(i%2?0xfad596:0xf7bb6e,s*2.33,y,-1.078,.025,.033,.021);
      if(i%3===2)glints.push(lamp(root,map,V(s*2.33,y,-1.031),.52,.52,0xff8747));
    }
  }
  const fan=(a,r,z)=>V(Math.cos(a)*r,4.54+Math.sin(a)*r,z);
  for(let layer=0;layer<5;layer++){
    const radius=1.85-layer*.412;
    for(let j=0;j<64;j++){
      const a=j/64*Math.PI,b=(j+1)/64*Math.PI;
      back.face([0x242233,0x263248,0x4d4056,0x673e36,0x62352c][layer],
        fan(a,radius,-1.64),fan(b,radius,-1.64),fan(b,radius-.426,-1.64),fan(a,radius-.426,-1.64));
      trim.beam(layer%2?0x89624c:gold,fan(a,radius,-1.62),fan(b,radius,-1.62),.007);
      if(j%4===0)trim.beam(0x916746,fan(a,radius,-1.62),fan(a,radius-.415,-1.62),.012);
      if(j%8===3){
        const p=fan(a,radius-.132,-1.59);
        faces.rock([0xb6cdbb,0xffbf71,0x739aa9][layer%3],p.x,p.y,p.z,.017,.041,.011);
      }
    }
  }
  const crest=lamp(root,map,V(0,4.72,-1.41),3.22,.47,0xffab5a);
  for(let i=0;i<319;i++){
    const x=(rng()-.5)*8,y=4.68+rng()*7,r=.002+rng()**4*.017;
    faces.rock(i%3===1?0xc48957:0xffdfaa,x,y,-2.28,r,r*1.4,.009);
  }
  for(const s of [-1,1]){
    for(let k=0;k<13;k++){
      const length=2.83+k*.23;
      const x=s*(1.83+.1*k);
      const color=k%3?0x413240:0x594352;
      back.beam(color,V(x,4.4,-1.904),V(s*(.36+.13*k),4.5+length,-1.904),.05,.06);
      trim.beam(honey(k),V(x+.029,4.4,-1.86),V(s*(.36+.13*k),4.5+length,-1.86),.0057);
    }
  }
  function honey(i){return i%2?0x89654e:0xc89353;}
  for(const y of [4.41,4.47,4.53]){
    trim.beam(honey(Math.floor(y*100)),V(-5.5,y,-1.55),V(5.5,y,-1.55),.018);
  }
  for(let i=0;i<21;i++){
    const x=-2.1+i*.21;
    const y=4.438-.071*Math.cos(4.22*x);
    trim.box(i%5?0xb57743:gold,x,y,-1.487,.029,.076,.005,.778);
    if(i%5===0)glints.push(lamp(root,map,V(x,y,-1.382),.69,.34,0xffb86c));
  }
  faces.mesh(root,lit,false);trim.mesh(root,metal,false);back.mesh(root,wood,false);
  return (time,power)=>{
    crest.material.opacity=.43+.17*power;
    for(const [i,bulb] of glints.entries())bulb.material.opacity=.52+.19*Math.sin(i*1.82+time*1.57)*power;
  };
}

export function clothMaterial() {
  const m=new T.MeshStandardMaterial({color:0x931e30,roughness:.68,side:T.DoubleSide});
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec2 silk;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsilk=uv;');
    s.fragmentShader='varying vec2 silk;\n'+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 q=silk;
      float moire=sin(q.x*193.+sin(q.y*272.))*cos(q.y*314.+q.x*97.);
      float nap=.016*sin(632.*q.x+73.*q.y)+.037*moire;
      float seam=1.-smoothstep(.001,.0021,abs(q.x-.034));
      seam+=1.-smoothstep(.0004,.0019,abs(q.x-.011));
      seam+=1.-smoothstep(.0004,.0017,abs(q.x-.124));
      float weave=1.-smoothstep(.011,.029,abs(length(vec2(.5)-fract(q*vec2(12.,91.)))-.36));
      float embroidery=smoothstep(.02,.04,q.x)*(1.-smoothstep(.1,.13,q.x));
      float damask=sin(48.*q.x+21.*q.y+sin(q.x*33.)*3.)*sin(132.*q.y-22.*q.x);
      diffuseColor.rgb*=.88+nap+.083*damask;
      diffuseColor.rgb+=vec3(.43,.218,.054)*clamp(seam+embroidery*weave*.61,.0,1.);
      diffuseColor.rgb+=vec3(.018,.003,.012)*(.65+.35*moire);
    `);
  };
  return m;
}
