import * as T from 'three';
import { V, Batch, TAU, random, lamp, haloTexture } from './geometry.js';

// 湖底和湖面共用一台相机。没有沿岸天际线，每户都悬在不同深度。
export function depths(house,lite) {
  const s=new T.Scene(), rng=random(938), shell=new Batch(lite), lights=new Batch();
  s.background=new T.Color(0x062438);
  s.fog=new T.FogExp2(0x062438,.032);
  const hemi=new T.HemisphereLight(0x9edbff,0x225773,1.02);
  const key=new T.DirectionalLight(0x9efcee,3.98);
  key.position.set(-11,16,-3);
  s.add(hemi,key);
  const slate=0x254056, green=0x438781, pale=0x97b2af, stone=0x587080;
  const dome = new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI*.5);
  function ruin(x,y,z,size,type) {
    // 轻量模式仍保留每一户的原位置、轮廓和灯，只省略远处的椽条与穹顶肋骨。
    const distant=lite && (y< -14 || z< -9 || Math.abs(x)>12 || size<.78);
    const angle=(rng()-.5)*2.13, c=Math.cos(angle), a=Math.sin(angle);
    const pos=(u,v,w)=>V(x+size*(u*c+w*a),y+v*size,z+size*(w*c-u*a));
    function block(color,u,v,w,l,h,d,batch=shell) {
      const p=pos(u,v,w);
      batch.box(color,p.x,p.y,p.z,l*size,h*size,d*size,0,angle,.4);
    }
    function rows(n,h,width,deep,base=0) {
      for(let i=0;i<n;i++) {
        for(let j=-1;j<=1;j++) {
          const lit=rng()>.78;
          block(lit ? 0xffd595 : slate,j*width*.28,base+(i+.52)*h/n,deep*.53,
            width*.12,h/n*.53,.018,lit ? lights : shell);
        }
      }
    }
    function eaves(level,r,height) {
      for(let i=0;i<4;i++) {
        const p=(j,t)=>pos(Math.cos(j*TAU/4+.785)*r*t,level+(1-t)*height,Math.sin(j*TAU/4+.785)*r*t);
        shell.face(green,p(i,1),p(i+1,1),p(i+1,.39),p(i,.39));
        shell.beam(pale,p(i,1),p(i+1,1),.023*size);
        if(!distant) for(let j=1;j<=5;j++) {
          const edge=V().lerpVectors(p(i,1),p(i+1,1),j/6);
          const ridge=V().lerpVectors(p(i,.39),p(i+1,.39),j/6);
          shell.beam(0x487071,edge,ridge,size*.012);
        }
        const v=p(i,1);
        shell.beam(pale,v,v.clone().add(V(0,.146*size,0)),size*.024);
      }
    }
    if(type===0) {
      // 重檐木塔
      for(let j=0;j<5;j++) {
        const r=1.15-j*.14;
        block(pale,0,j*.63+.28,0,r,.63,r);
        rows(1,.59,r,r,j*.63);
        eaves(j*.63+.52,r*1.42,.52);
      }
      shell.beam(pale,pos(0,3,0),pos(0,4.08,0),size*.052);
    } else if(type===1) {
      // 柱廊和半球穹顶
      block(stone,0,.44,0,2,.88,1.67);
      block(pale,0,1.99,0,2.23,.2,1.91);
      for(let j=-3;j<=3;j++) for(const side of [-1,1]) {
        shell.beam(pale,pos(j*.31,.87,side*.8),pos(j*.31,1.93,side*.8),.076*size);
      }
      block(slate,0,1.41,0,1,1,1.22);
      rows(1,.85,1,1.26,.96);
      if(!distant) for(let k=0;k<16;k++) {
        const a=TAU*k/16;
        const at=t=>pos(.968*Math.cos(a)*Math.cos(t),2.08+.97*Math.sin(t),.968*Math.sin(a)*Math.cos(t));
        for(let j=0;j<8;j++) shell.beam(stone,at(j*.19635),at((j+1)*.19635),size*.019);
      }
      for(let j=0;j<5;j++) block(pale,0,-.02-j*.069,1+.18*j,1.29,.1,.22);
      shell.add(dome,green,pos(0,2.08,0),V(.95,.95,.95).multiplyScalar(size));
      shell.beam(pale,pos(0,2.9,0),pos(0,3.46,0),size*.056);
      rows(1,.85,1.96,1.67);
    } else if(type===2) {
      // 退台高楼
      block(stone,0,1.65,0,1.32,3.3,1.22);
      rows(9,3.3,1.32,1.22);
      for(let j=0;j<3;j++) block(pale,0,3.5+j*.34,0,1.17-j*.33,.37,1-j*.29);
      for(let j=-2;j<=2;j++) block(pale,(j+.5)*.29,1.64,.64,.05,3.32,.11);
      shell.beam(pale,pos(0,4.29,0),pos(0,5.48,0),size*.032);
    } else if(type===3) {
      // 横向展开的现代住宅
      for(let i=0;i<3;i++) {
        const dx=i%2 ? -.47 : .36;
        block(slate,dx,.32+i*.7,0,2.65,.63,1.42);
        block(pale,dx,.68+i*.7,0,3.01,.15,1.78);
        block(green,dx+.71,.34+i*.7,.76,.61,.5,.14);
      }
      rows(3,2,1.5,1.52);
    } else if(type===5) {
      // 砖烟囱、锯齿天窗和长排车间
      block(stone,0,.52,0,2.4,1.12,1.52);
      rows(1,1.12,2.4,1.52);
      for(let j=0;j<4;j++) {
        const u=j*.6-1.2;
        shell.face(green,pos(u,1.08,.79),pos(u,1.08,-.79),pos(u+.6,1.52,-.79),pos(u+.6,1.52,.79));
        shell.face(pale,pos(u,1.08,.78),pos(u+.6,1.08,.78),pos(u+.6,1.52,.78));
        block(pale,u+.59,1.3,0,.026,.45,1.54);
      }
      shell.beam(stone,pos(-.86,.98,-.46),pos(-.86,2.93,-.46),size*.13);
      shell.beam(pale,pos(-.86,2.81,-.46),pos(-.86,2.95,-.46),size*.161);
    } else {
      block(pale,0,.66,0,1.68,1.34,1.54);
      rows(2,1.32,1.68,1.54);
      for(const side of [-1,1]) {
        shell.face(slate,pos(0,2.4,.92),pos(side*.99,1.22,.92),pos(side*.99,1.22,-.92),pos(0,2.4,-.92));
        shell.face(stone,pos(-.85,1.33,side*.78),pos(.85,1.33,side*.78),pos(0,2.4,side*.78));
      }
      for(let j=0;j<5;j++) {
        block(slate,0,.16-j*.06,1.05+j*.16,.86,.086,.2);
        const top=pos(0,2.43,.92-j*.42);
        for (const s of [-1,1]) shell.beam(stone,top,pos(s*1.01,1.24,.92-j*.42),.033*size);
      }
      block(stone,-.54,1.97,-.28,.24,.89,.26);
    }
    block(stone,0,-.11,0,2,.24,1.91);
    block(pale,0,-.03,0,2.15,.11,2.06);
    for(let i=0;i<6;i++) {
      const u=rng()*1.8-.9,w=rng()*1.8-.9;
      shell.beam(slate,pos(u,-.25,w),pos(u,-.46-rng()*2,w),.017*size);
    }
    for(let i=0;i<4;i++) {
      shell.rock(slate,x+(rng()-.5)*size,y-size*(.45+rng()*.36),z,(.66+rng()*.6)*size,size*rng()*1.45,.81*size,i);
    }
  }
  ruin(-6.91,-8.13,6.22,1.5,0);
  ruin(6.72,-7.6,6.44,1.47,1);
  // 在水底也能认出第一扇窗和弧廊。与水上的家共用几何，只留最早那间屋的灯。
  const memory=house.clone();
  memory.position.set(.49,-10.95,2.25);
  memory.rotation.set(-.24,.08,0);
  memory.scale.setScalar(.283);
  const patina=new T.MeshLambertMaterial({vertexColors:true,color:0x92cede,emissive:0x0f3137,side:T.DoubleSide});
  const unlit=new T.MeshBasicMaterial({color:0x173e47,side:T.DoubleSide});
  memory.traverse(o=>{
    if(o.isSprite) o.visible=false;
    if(!o.isMesh) return;
    o.castShadow=o.receiveShadow=false;
    o.material=o.material.isMeshBasicMaterial ? unlit : patina;
  });
  for(const g of memory.children) {g.visible=true;g.position.y=0;}
  const window=new T.Mesh(new T.PlaneGeometry(.99,.85),new T.MeshBasicMaterial({color:0xffba58,fog:false}));
  window.position.set(-2.85,1.51,3.98);
  memory.add(window);
  const glow=lamp(memory,haloTexture(),V(-2.85,1.66,4.58),6.6,.93,0xffb96e);
  glow.material.depthTest=false;
  s.add(memory);
  shell.rock(slate,.34,-11.59,2.25,2.66,.9,1.51);
  for(let j=0;j<13;j++) {
    const x=Math.sin(j*2.4);
    shell.rock(stone,.34+x*1.62,-11.81,2.25+Math.cos(j*2.4)*.53,.53,1.87-.93*Math.abs(x),.7,j);
  }
  ruin(-3.35,-12.4,-3.4,1.33,2);
  ruin(7.63,-9.46,-6.32,1.42,3);
  ruin(1.9,-4.46,13.46,.69,3);
  ruin(-10.22,-4.57,11.49,.81,4);
  for(let i=0;i<310;i++){
    const x=(rng()-.5)*66, y=-5-rng()*31, z=14-rng()*49;
    if (Math.abs(x)<11 && y>-17 && z>-8) continue;
    ruin(x,y,z,.43+rng()*.78,i%6);
  }
  shell.mesh(s,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),false);
  lights.mesh(s,new T.MeshBasicMaterial({vertexColors:true}),false);
  const particles=[];
  for(let i=0;i<5400;i++) particles.push((rng()-.5)*54,-rng()*26,17-rng()*43);
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(particles,3));
  s.add(new T.Points(dust,new T.PointsMaterial({size:.065,transparent:true,opacity:.81,color:0xa6efff})));
  return s;
}
