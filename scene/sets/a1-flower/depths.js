import * as T from 'three';
import { archipelago } from './archipelago.js';
import { V, Batch, TAU, random, lamp } from '../../lib/geometry.js';

// 远处复用澄 codex/cheng-tide @ c6e2a25 的六类房屋。保留进深，改为从近岸平视，
// 减少远处椽条，并让最早那扇窗成为唯一一处暖光。

// 湖底和湖面共用一台相机。没有沿岸天际线，每户都悬在不同深度。
export function depths(house, map, lite) {
  const s=new T.Scene(), rng=random(938), shell=new Batch(lite), lights=new Batch();
  s.background=new T.Color(0x071f30);
  s.fog=new T.FogExp2(0x0e3341,.031);
  const hemi=new T.HemisphereLight(0x9edbff,0x225773,1.02);
  const key=new T.DirectionalLight(0xc3edff,2.12);
  key.position.set(12,19,1);
  s.add(hemi,key);
  const slate=0x254056, green=0x438781, pale=0x97b2af, stone=0x587080;
  const dome = new T.SphereGeometry(1,16,8,0,TAU,0,Math.PI*.5);
  function ruin(x,y,z,size,type) {
    // 轻量模式仍保留每一户的原位置、轮廓和灯，只省略远处的椽条与穹顶肋骨。
    const distant=lite || z < -4 || Math.abs(x)>15 || size<.65;
    const angle=(rng()-.5)*2.13, c=Math.cos(angle), a=Math.sin(angle);
    const roll = .18 * Math.sin(x*4.9+z) * Math.min(1,Math.abs(y)*.19);
    const pos=(u,v,w)=>V(x+size*(u*c+w*a-v*roll),y+size*(v+u*roll),z+size*(w*c-u*a));
    function block(color,u,v,w,l,h,d,batch=shell) {
      const p=pos(u,v,w);
      batch.box(color,p.x,p.y,p.z,l*size,h*size,d*size,roll,angle,.4);
    }
    function rows(n,h,width,deep,base=0) {
      for(let i=0;i<n;i++) {
        for(let j=-1;j<=1;j++) {
          const lit=rng()>.87;
          block(lit ? 0x6b9899 : slate,j*width*.28,base+(i+.52)*h/n,deep*.53,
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

  ruin(-9.35,-4.52,4.8,1.18,5);
  ruin(13.34,-5.53,2.88,1.05,2);

  // 与湖上建筑共用几何。窗扇停留在合拢的位置。只借几何，不从岸上带来光源和落水。
  const memory=new T.Group();
  memory.position.set(3.08,-5.37,4.2);
  memory.rotation.set(-.13,.08,0);
  memory.scale.setScalar(.31);
  const patina=new T.MeshLambertMaterial({vertexColors:true,color:0xa2d5dd,emissive:0x12272d,side:T.DoubleSide});
  const tile=new T.MeshLambertMaterial({color:0x448881,emissive:0x112d38,side:T.DoubleSide});
  const ember=new T.MeshBasicMaterial({color:0xffc05d,vertexColors:true,fog:false});
  const unlit=new T.MeshBasicMaterial({color:0x173e47,side:T.DoubleSide});
  for(const group of house.children) {
    for(const mesh of group.children) {
      if(mesh.name==='旧窗扇') {
        const leaf=new T.Group();
        leaf.position.copy(mesh.position);
        for(const part of mesh.children){
          if(part.isMesh)leaf.add(new T.Mesh(part.geometry,part.material.isMeshBasicMaterial?ember:patina));
        }
        memory.add(leaf);
        continue;
      }
      if(!mesh.isMesh || mesh.isInstancedMesh || mesh.position.lengthSq()>0) continue;
      const model=new T.Mesh(mesh.geometry,mesh.material.isMeshBasicMaterial ? unlit : mesh.material.name==='琉璃瓦' ? tile : patina);
      model.position.copy(mesh.position);
      model.rotation.copy(mesh.rotation);
      model.scale.copy(mesh.scale);
      memory.add(model);
    }
  }
  const glow=lamp(memory,map,V(-2.85,1.66,4.58),7.42,.73,0xffb96e);
  glow.material.depthTest=false;
  s.add(memory);
  shell.rock(slate,3.08,-5.7,4.2,2.66,.61,1.56);
  for(let j=0;j<11;j++) {
    const x=Math.sin(j*2.4);
    shell.rock(stone,3.08+x*1.62,-5.95,4.2+Math.cos(j*2.4)*.53,.53,1.87-.93*Math.abs(x),.7,j);
  }
  ruin(-5.94,-7.13,-2.06,1.03,2);
  ruin(15.2,-3.4,-5.42,1.31,3);
  ruin(-1.77,-2.67,1.52,.58,5);
  ruin(-12.62,-3.62,.04,1.06,4);
  ruin(-6.36,-7.57,10.2,.63,4);
  for(let i=0;i<116;i++){
    const x=(rng()-.5)*64+3, y=-5.24-rng()*15, z=8-rng()*49;
    if (Math.abs(x-2)<15 && y>-8.5 && z>-9) continue;
    if (Math.abs(x-3)<4.5 && z>2) continue;
    ruin(x,y,z,.41+rng()*.61,i%6);
  }
  // 俯身时向下多看到几户。更深处只剩错开的屋檐。
  for (const [x,y,z,k,t] of [[-.39,-10.16,10.63,.62,5],[2.47,-12.25,9.28,.83,2],[5.11,-14.82,8.52,.81,4],[3.94,-11.76,5.2,.72,0],[-1.21,-13.26,6.95,.73,1],[.42,-11.58,6.24,.62,4],[6.22,-12.77,6.29,.8,5]])ruin(x,y,z,k,t);
  dome.dispose();
  const current = { value: 0 };
  const stonework = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  stonework.onBeforeCompile = shader => {
    shader.uniforms.current = current;
    shader.vertexShader = 'varying vec3 deep;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n deep=(modelMatrix*vec4(position,1.)).xyz;');
    shader.fragmentShader = 'varying vec3 deep; uniform float current;\n' + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 plane = deep.xz + deep.y * vec2(.62, .19);
      float light = sin(plane.x * 1.27 + plane.y * .73 + current * .64 + .51 * sin(plane.y * 3. + current));
      float height = smoothstep(-13.,-1., deep.y);
      float shard = sin(plane.x * 8.37 - plane.y * 3.7 + light);
      // 沿墙和瓦上色。光斑随时间掠过，底下的釉裂、层岩与刷痕留在原处。
      vec2 bank=vec2(deep.x+.51*deep.z,deep.y-.14*deep.x+.116*deep.z);
      vec2 grain=floor(bank*vec2(15.,48.)+2.6*vec2(sin(bank.y*48.),cos(bank.x*12.)));
      float scratch=fract(52.982*fract(dot(grain,vec2(.06711,.00583))))-.5;
      float fade=1.-smoothstep(.024,.128,length(fwidth(deep)));
      float drag=sin(bank.y*47.+.82*sin(bank.x*8.)+.24*sin(bank.y*5.));
      float pigment=fade*(.29*scratch+.086*drag);
      float net=sin(plane.x*2.73+2.*sin(plane.y*1.6-current*.3)+current*.69)
        +sin(plane.y*5.3+sin(plane.x*4.5+.2*current)-current*.62);
      float fold=1.-smoothstep(.04,.28,abs(.21*light+net));
      float lit=height*clamp(.6+.39*light,0.,1.);
      diffuseColor.rgb *= (.31 + .48 * height + .18 * light + .062 * shard + pigment) * vec3(.89,.95,1.);
      diffuseColor.rgb*=1.+.69*fold*lit;
      totalEmissiveRadiance += vec3(.014,.049,.074) * (pow(max(0., light), 8.) * height+.84*fold*lit);
      // 只有水擦到的轮廓带一线银边。
      float rim=pow(1.-min(1.,abs(dot(normalize(vNormal),normalize(vViewPosition)))),4.);
      totalEmissiveRadiance+=vec3(.048,.13,.156)*rim*lit;
    `);
  };
  patina.onBeforeCompile=tile.onBeforeCompile=stonework.onBeforeCompile;
  const near=archipelago();
  const city=shell.mesh(s,stonework,false);
  const high=near.b.mesh(s,stonework,false);
  const glass=near.w.mesh(s,new T.MeshBasicMaterial({vertexColors:true}),false);
  const glints=lights.mesh(s,new T.MeshBasicMaterial({vertexColors:true}),false);
  const particles=[];
  for(let i=0;i<4100;i++) particles.push((rng()-.5)*44,-rng()*11,23-rng()*37);
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(particles,3));
  const motes=new T.Points(dust,new T.PointsMaterial({size:.124,transparent:true,opacity:.69,color:0xbafcfd, map, depthWrite:false}));
  s.add(motes);
  return {
    scene: s,
    update(t) {
      current.value = t;
      motes.position.set(.16*Math.sin(.84*t),.17*Math.cos(.42*t),0);
      glow.material.opacity=.55+.15*Math.sin(t*2.7);
    },
    dispose(){
      for (const mesh of [city,glints,high,glass,motes]) {
        mesh.geometry.dispose();
        if(mesh!==high)mesh.material.dispose();
      }
      glow.material.dispose();
      patina.dispose();tile.dispose();ember.dispose();
      unlit.dispose();
      s.clear();
    },
  };
}
