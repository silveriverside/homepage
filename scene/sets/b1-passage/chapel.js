import * as T from 'three';
import { rehearse, prepareImages } from '../../shell/backstage.js';
import { TAU, V, Batch, smooth, random, lamp, haloTexture } from '../../lib/geometry.js';

// 透过玻璃重见沿途的物件。各窗单独画，再由拱券、铅条和水面切开。
function glass(i) {
  const tile=document.createElement('canvas');
  tile.width=384; tile.height=640;
  const ctx=tile.getContext('2d'), rng=random(i*31+38);
  const ink='#101426', gold='#ffe69c';
  const palette=[
    ['#165266','#74efc0','#f09654'],['#32225a','#a694fa','#f89964'],
    ['#272768','#ff5379','#ffdf86'],['#086294','#65cbff','#efac71'],
    ['#831f50','#d44b5c','#ffdf94'],['#233068','#219899','#fffdb8']
  ];
  const [base,light,highlight]=palette[i%6];
  const wash=ctx.createLinearGradient(0,0,84,640);
  wash.addColorStop(0,base); wash.addColorStop(.49,light); wash.addColorStop(1,base);
  ctx.fillStyle=wash; ctx.fillRect(0,0,384,640);
  function disk(x,y,r,color,solid=true,line=3) {
    ctx.beginPath(); ctx.arc(x,y,r,0,TAU);
    ctx.strokeStyle=ctx.fillStyle=color; ctx.lineWidth=line;
    solid ? ctx.fill() : ctx.stroke();
  }
  function stroke(a,b,c,d,color,width=3) {
    ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(c,d);
    ctx.strokeStyle=color; ctx.lineWidth=width; ctx.stroke();
  }
  ctx.save();
  ctx.globalAlpha=.25;
  for(let k=0;k<120;k++){
    const x=rng()*384, y=rng()*640;
    disk(x,y,rng()**3*17+1,gold);
  }
  ctx.restore();
  const sun=ctx.createRadialGradient(192,290,34,192,290,191);
  sun.addColorStop(0,gold); sun.addColorStop(1,highlight+'00');
  disk(192,290,191,sun);
  disk(192,290,132,ink,false,5);
  disk(192,290,122,gold,false);
  if(i===3) {
    // 记忆里的窗、花瓶和书。隔着玻璃重见那间旧屋。
    ctx.fillStyle=ink;ctx.fillRect(41,172,302,273);
    ctx.fillStyle=gold;ctx.fillRect(53,184,278,249);
    for(let j=1;j<4;j++) stroke(53+69*j,184,53+69*j,433,ink,7);
    stroke(51,260,332,260,ink,8);
    for(let j=0;j<6;j++) {
      stroke(111,422,70+j*17,341-24*Math.sin(j),ink,4);
      disk(70+j*17,341-24*Math.sin(j),9,highlight);
    }
    disk(111,416,26,ink);
    for(let j=0;j<4;j++) stroke(209,431-j*14,290+5*Math.cos(j),431-j*14,j%2 ? highlight : ink,12);
    stroke(25,447,359,447,gold,6);
  } else if(i===4) {
    // 书桌台灯的影子。
    stroke(251,457,299,261,ink,15);stroke(299,261,194,212,ink,11);
    disk(190,247,41,gold);
    ctx.fillStyle=ink;
    ctx.beginPath();ctx.moveTo(163,140);ctx.lineTo(219,140);ctx.lineTo(286,238);
    ctx.lineTo(95,238);ctx.fill();
    stroke(69,460,315,460,ink,11);
    for(let j=0;j<4;j++) {
      stroke(75,440-14*j,167,459-14*j,gold,9);
      stroke(167,459-14*j,260,440-14*j,gold,9);
    }
  } else if(i===5) {
    for(const [x,y,r] of [[112,198,69],[255,198,69],[194,349,78]]) {
      disk(x,y,r,ink);
      disk(x,y,r-9,highlight,false,3);
      disk(x,y,r*.58,gold,false,4);
      disk(x,y,r*.2,light);
      for(let j=0;j<14;j++) {
        const a=TAU*j/14;
        disk(x+r*.72*Math.cos(a),y+r*.72*Math.sin(a),3,gold);
      }
    }
  } else if(i===0) {
    disk(192,278,85,highlight);
    for(let j=0;j<5;j++) {
      ctx.fillStyle=[base,light,base,ink,base][j];
      ctx.beginPath(); ctx.moveTo(0,660);
      for(let x=0;x<402;x+=9) ctx.lineTo(x,306+j*66+31*Math.sin(x*.023+j*4)+rng()*15);
      ctx.lineTo(400,660);ctx.fill();
    }
    for(let j=0;j<12;j++) stroke(15+j*29,597-j*11,45+j*29,597-j*11,gold,6);
  } else if(i%3===1) {
    for(let j=0;j<3;j++) {
      ctx.beginPath();
      ctx.ellipse(192,290,162,56,j*1.04,0,TAU);
      ctx.lineWidth=5;ctx.strokeStyle=ink;ctx.stroke();
      const a=1.04*j;
      disk(192+160*Math.cos(a),290+160*Math.sin(a),11,gold);
    }
    disk(192,290,36,ink);disk(192,290,27,highlight);
    stroke(192,452,192,640,ink,8);
  } else {
    stroke(192,290,139,640,ink,7);
    for(let j=0;j<68;j++){
      const angle=rng()*TAU, r=81+rng()*65;
      const x=192+r*Math.cos(angle),y=290+r*Math.sin(angle);
      stroke(192,290,x,y,ink,2);
      disk(x,y,rng()*7+2,gold);
    }
    disk(192,290,16,ink);
  }
  for (let j=0;j<32;j++) {
    const a=TAU*j/32;
    stroke(192+141*Math.cos(a),290+141*Math.sin(a),192+154*Math.cos(a),290+154*Math.sin(a),gold);
  }
  for(const x of [9,375]) stroke(x,0,x,640,gold,6);
  for(const y of [93,496,544]) stroke(0,y,384,y,ink,6);
  for(let j=0;j<6500;j++) disk(rng()*384,rng()*640,rng()*2,ink+'20');
  const tex=new T.CanvasTexture(tile);
  tex.colorSpace=T.SRGBColorSpace;
  return tex;
}

export function wolf(root,map) {
  // 门后的剪影，耳廓、颊毛和鼻梁向前错开，开门时先看见两只眼睛。
  const shadow=new Batch(),head=new T.Group(),eyes=[];
  for(const s of [-1,1]) {
    const outline=[[0,1.05],[.48,.96],[1.19,1.65],[1.04,.48],[1.37,.13],[1.17,.09],
      [1.43,-.47],[1.06,-.39],[1.1,-.82],[.57,-.68],[.21,-1.13],[0,-1.2]];
    const center=V(s*.32,.07,.58);
    for(let i=1;i<outline.length;i++) {
      const at=j=>V(s*outline[j][0],outline[j][1],0);
      shadow.face([0x131429,0x1a1b31,0x10122a][i%3],at(i-1),at(i),center);
    }
    shadow.face(0x501c25,V(s*.63,1.01,.08),V(s*1.1,1.49,.1),V(s*.94,.56,.15));
    shadow.face(0x1d1625,V(0,.58,.55),V(0,-.84,.93),V(s*.33,.01,.59));
    const iris=new T.Mesh(new T.SphereGeometry(.132,20,12),new T.MeshBasicMaterial({color:0xffac48}));
    iris.scale.set(1.29,.47,.51);
    iris.position.set(s*.48,.11,.64); iris.rotation.z=s*.34;
    head.add(iris);
    const pupil=new T.Mesh(new T.SphereGeometry(.052,12,8),new T.MeshBasicMaterial({color:0x160817}));
    pupil.position.set(s*.48,.11,.703);
    pupil.scale.set(.62,1.3,.4); head.add(pupil);
    eyes.push(lamp(head,map,V(s*.48,.11,.78),1.43,.74,0xff4d0e));
  }
  shadow.add(new T.SphereGeometry(1,12,6),0x080611,V(0,-.75,.89),V(.21,.142,.19));
  shadow.face(0x2c1b28,V(-.18,-.79,.96),V(.18,-.79,.96),V(0,-.96,.96));
  for(const s of [-1,1]) {
    shadow.face(0x171320,V(.21*s,-.76,.98),V(.12*s,-.15,.88),V(.76*s,-.64,.4));
    shadow.face(0x221520,V(.21*s,-.76,.98),V(.57*s,-.81,.32),V(0,-1.16,.14));
    shadow.face(0x281628,V(.21*s,-.76,.98),V(.31*s,-.21,.77),V(.052*s,-.64,.91));
    for(let i=0;i<12;i++) {
      const h=-.43-.031*i, dx=s*(1.31-.046*i);
      shadow.face(i%2 ? 0x0d1020 : 0x151426,V(dx,h,.03),V(dx+s*.12,h-.13,.03),V(dx-s*.32,h+.21,.21));
    }
  }
  shadow.mesh(head,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false}),false);
  head.position.set(0,2.05,-32.43);
  root.add(head);
  const claws=new T.Group();
  for(let i=0;i<4;i++) {
    const spline=new T.CatmullRomCurve3([V(-.7,-2,-.9),V(-.23,-.48,0),V(0,.13,.05),V(.03,.8,-.5)]);
    const blade=new T.TubeGeometry(spline,24,.12,9);
    const xyz=blade.attributes.position;
    for(let j=0;j<xyz.count;j++) {
      const u=blade.attributes.uv.getX(j);
      const p=V().fromBufferAttribute(xyz,j);
      p.lerp(spline.getPointAt(u),Math.pow(u,3));
      xyz.setXYZ(j,p.x,p.y,p.z);
    }
    const mesh=new T.Mesh(blade,new T.MeshBasicMaterial({color:0xff1726,fog:false}));
    mesh.position.set((i-1.5)*.42,-Math.abs(i-1.5)*.26,0);
    claws.add(mesh);
  }
  claws.rotation.z=-.59;
  root.add(claws);
  return (t,sg)=>{
    head.visible=!sg && t<8.6;
    head.position.z=-32.43+1.01*smooth(7.1,8.19,t);
    head.position.y=1.94+.17*Math.sin(t*2.1);
    for(const e of eyes) e.material.opacity=.4+.53*smooth(7.07,8.14,t);
    const k=smooth(7.87,8.68,t);
    claws.visible=!sg && k>0;
    claws.position.set(-1.38+k*1.95,-1.28+k*4.26,-31.4+k*2.79);
  };
}

// 提灯只照亮身边这一小段，走到门口时光线会被门吞没。
function handLight(scene,camera,map) {
  const holder=new T.Group(),casework=new Batch();
  for(const y of [-.227,.227]) {
    casework.add(new T.CylinderGeometry(.159,.169,.06,12),0x935129,V(0,y,0),V(1,1,1));
    casework.add(new T.CylinderGeometry(.167,.167,.011,12),0xffb850,V(0,y+.016,0),V(1,1,1));
  }
  for(const x of [-.098,.098]) for(const z of [-.098,.098]) casework.box(0xa75b26,x,0,z,.019,.45,.019);
  casework.add(new T.TorusGeometry(.113,.012,6,24),0xe59848,V(0,.363,0),V(1,1,1));
  casework.add(new T.CylinderGeometry(.083,.166,.075,12),0xa76526,V(0,.292,0),V(1,1,1));
  casework.mesh(holder,new T.MeshStandardMaterial({vertexColors:true,roughness:.34,metalness:.24}),false);
  const flame=new T.Mesh(new T.SphereGeometry(.065,16,12),new T.MeshBasicMaterial({color:0xffe580}));
  flame.position.y=-.051;
  const bulb=new T.PointLight(0xff963b,3,4.9);
  bulb.position.set(0,0,-.06);
  holder.add(flame,bulb);
  const light=lamp(holder,map,V(0,0,.16),1.07,1,0xff9635);
  scene.add(holder);
  return (t,on,age)=>{
    const available=smooth(2.82,3.37,t)*(1-smooth(6.55,7.1,t));
    const strength=available*(.73+.27*on);
    holder.visible=strength>.001;
    if(!holder.visible) return;
    const flicker=(.81+.14*Math.sin(21*age)+.05*Math.sin(37*age))*(.061+.94*on);
    const aspect=Math.min(1,camera.aspect);
    const x=.417*camera.aspect;
    holder.position.set(x,-.32-.72*(1-strength),-1.26).applyQuaternion(camera.quaternion).add(camera.position);
    holder.quaternion.copy(camera.quaternion);holder.rotateY(-.32);holder.rotateZ(.163*Math.sin(age*4.7));
    holder.scale.setScalar(.52*aspect);
    light.material.opacity=flicker;
    bulb.intensity=8.2*flicker*strength;
    flame.scale.set(1,1.95*flicker,1);
  };
}

function watch(root,map) {
  const pivot=new T.Group();
  const brass=new Batch(),dark=0x3b2421,metal=0xc08744;
  for(const [r,w,z] of [[.208,.019,0],[.184,.006,.017],[.172,.004,.019],[.048,.006,.021]]) {
    brass.add(new T.TorusGeometry(r,w,8,48),metal,V(0,0,z),V(1,1,1));
  }
  brass.add(new T.TorusGeometry(.036,.007,8,24),metal,V(0,.266,0),V(1,1,1));
  brass.box(metal,0,.222,0,.037,.041,.025);
  for(let j=0;j<60;j++) {
    const a=TAU*j/60;
    const tip=(r,z)=>V(Math.cos(a)*r,Math.sin(a)*r,z);
    brass.beam(dark,tip(j%5?.16:.132,.023),tip(.168,.023),j%5?.002:.004);
  }
  for(const [a,l] of [[2.3,.117],[5.86,.089]])brass.beam(dark,V(0,0,.024),V(l*Math.cos(a),l*Math.sin(a),.024),.008);
  brass.rock(metal,0,0,.039,.018,.018,.012);
  const seconds=new T.Group(),stem=new Batch();
  stem.beam(0x8e2124,V(0,-.044,.032),V(0,.145,.032),.003);
  const ink=new T.MeshBasicMaterial({vertexColors:true});
  stem.mesh(seconds,ink,false);
  const ivory=new T.Mesh(new T.CircleGeometry(.199,64),new T.MeshBasicMaterial({color:0xf2daa7}));
  ivory.position.z=.013;
  brass.mesh(pivot,ink,false);
  pivot.add(seconds,ivory);root.add(pivot);
  const chain=new Batch();
  for(let i=0;i<30;i++){
    const z=i*.036;
    chain.add(new T.TorusGeometry(.013,.0034,4,9),metal,V(-.057*Math.sin(z*1.8),.285+z*.57,-.04*z),V(1,1.3,1),
      new T.Quaternion().setFromAxisAngle(V(0,1,0),i%2?1.17:.34));
  }
  chain.mesh(pivot,ink,false);
  let angle=1.09;
  return (camera,time,dt,age,mood)=>{
    const appear=smooth(2.18,3.24,time)*(1-smooth(6.09,6.98,time));
    pivot.visible=appear>.001;
    if(!pivot.visible) return;
    angle+=dt*1.21*(1-smooth(3.41,6.43,time));
    seconds.rotation.z=-angle;
    ink.color.setScalar(.38+.62*mood);
    ivory.material.color.set(0xedc182).multiplyScalar(.21+.74*mood);
    pivot.scale.setScalar(.47*Math.min(1,.49+.4*camera.aspect));
    pivot.quaternion.copy(camera.quaternion);
    pivot.rotateZ(.12*Math.sin(2.4*age));pivot.rotateY(.28);
    pivot.position.set(-.371*camera.aspect,.28+.68*(1-appear),-1.21).applyQuaternion(camera.quaternion).add(camera.position);
  };
}

export function* chapel(scene,ctx,echo) {
  const {camera,renderer}=ctx;
  const map=haloTexture(), rng=random(77), masonry=new Batch(), gold=new Batch();
  const stone=0x665375, bronze=0xa46b41, dark=0x141127;
  const fog=new T.FogExp2(0x100b22,.046);
  scene.fog=fog;
  const ambient=new T.HemisphereLight(0xc7ccff,0x6b4a75,1.3);
  const key=new T.DirectionalLight(0xffc488,1.81);
  key.position.set(3,5,8);
  scene.add(ambient,key);
  const panes=[];
  for(let i=0;i<6;i++){
    panes.push(new T.MeshBasicMaterial({map:glass(i),side:T.DoubleSide}));
    yield;
  }
  // 玻璃把侧光投到浮尘上。在门前收住，保留中间的透视线。
  const shafts=new Batch();
  for(let j=0;j<9;j++){
    const side=j%2 ? 1 : -1,z=-j*3.17-.24;
    const color=[0xf4bc68,0x8bcbee,0xb2a8ff][j%3];
    for(let i=0;i<12;i++) {
      const dz=-i*.097;
      const y=3.94-.13*Math.sin(i);
      shafts.face(color,V(3.24*side,y,z+dz),V(-1.17*side,.01,z-1+dz),
        V(-1.17*side,.01,z-1.4+dz),V(3.24*side,y,z+dz-.21));
    }
  }
  const rays=new T.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.028,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide});
  rays.onBeforeCompile=shader=>{
    shader.vertexShader='varying float elevation;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n elevation=position.y;');
    shader.fragmentShader='varying float elevation;\n'+shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a*=smoothstep(.16,3.6,elevation);');
  };
  shafts.mesh(scene,rays,false);
  const glows=[];
  const pane=new T.PlaneGeometry(2.62,4.31);
  for(let j=0;j<12;j++) {
    yield;
    const z=5-j*3.17;
    for(const s of [-1,1]) {
      const x=3.19*s;
      masonry.box(dark,x*1.11,3.1,z-1.6,.24,6.39,3.23);
      masonry.box(stone,x,1.91,z,.42,3.8,.37);
      for(const y of [.27,.49,3.52,3.74]) {
        masonry.box(bronze,x,y,z,.65,.117,.57);
        gold.box(0xffa53f,x,y+.04,z,.71,.019,.59);
      }
      for(const dx of [-.14,.14]) masonry.box(bronze,x-s*.225,1.91,z+dx,.065,3.13,.062);
      const panel=new T.Mesh(pane,panes[(j+(s===1?2:0))%6]);
      panel.rotation.y=-s*Math.PI/2;
      panel.position.set(s*3.37,2.62,z-1.59);
      scene.add(panel);
      for(const y of [.41,4.86]) masonry.box(bronze,x,y,z-1.58,.35,.13,3.16);
      for(let i=0;i<3;i++) {
        gold.box(0xffbd59,s*(2.84+i*.13),.011,z-1.61,.027,.022,3.18);
        masonry.box(stone,x+s*.07,.114,z-1.59,.49,.21,3.16);
      }
      const light=lamp(scene,map,V(x*.906,2.02,z+.22),4.41,.53,j%2 ? 0xffae55 : 0x3badff);
      glows.push(light);
      gold.box(0xffe098,x*.911,2.03,z+.23,.124,.54,.136);
    }
    for(let i=0;i<30;i++) {
      const at=(k,r,d)=>V(r*Math.cos(k*Math.PI/30),3.68+r*Math.sin(k*Math.PI/30),z+d);
      masonry.beam(i%2 ? stone : bronze,at(i,3.21,0),at(i+1,3.21,0),.25,.37);
      gold.beam(0xffc065,at(i,3.044,.19),at(i+1,3.044,.19),.017);
      masonry.face(dark,at(i,3.5,0),at(i+1,3.5,0),at(i+1,3.5,-3.17),at(i,3.5,-3.17));
      if(i%3===0) masonry.beam(bronze,at(i,3.45,0),at(i,3.45,-3.17),.062);
    }
    masonry.beam(bronze,V(0,6.88,z),V(0,5.46,z),.024);
    gold.rock(0xffcd7a,0,5.41,z,.14,.27,.14,j);
    glows.push(lamp(scene,map,V(0,5.4,z+.18),2.62,.81));
  }
  // 尽头的双扇门向里打开。
  const frame=new Batch(),doors=[];
  for(const s of [-1,1]) {
    masonry.box(dark,s*2.72,2.86,-31,2.08,5.72,.46);
    frame.box(bronze,s*1.71,2.3,-30.73,.22,4.6,.24);
    frame.box(0xffb761,s*1.58,2.3,-30.68,.045,4.59,.22);
    const hinge=new T.Group(),leaf=new Batch();
    hinge.position.set(s*1.57,0,-30.72);
    leaf.box(0x2f1721,-s*.785,2.19,0,1.55,4.38,.13);
    for (const dx of [.09,.21,1.36,1.49]) leaf.box(bronze,-s*dx,2.19,.092,.043,4.37,.067);
    for(const y of [.12,1,3.33,4.27]) leaf.box(bronze,-s*.79,y,.09,1.41,.064,.066);
    leaf.rock(0xff9630,-s*1.24,1.94,.2,.084,.12,.06);
    leaf.mesh(hinge,new T.MeshStandardMaterial({vertexColors:true}),false);
    scene.add(hinge);
    doors.push({hinge,s});
  }
  masonry.box(dark,0,5.92,-31,7.34,3.06,.53);
  frame.box(bronze,0,4.43,-30.68,3.61,.18,.25);
  frame.mesh(scene,new T.MeshBasicMaterial({vertexColors:true,color:0x916348}),false);
  masonry.mesh(scene,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}),false);
  const curves=new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide});
  gold.mesh(scene,curves,false);
  const doorLight=new T.MeshBasicMaterial();
  const beyond=new T.Mesh(new T.PlaneGeometry(12,14),doorLight);
  beyond.position.set(0,4,-34);
  const sunshine=lamp(scene,map,V(0,1.91,-31.36),12,0,0xffe69c);
  scene.add(beyond);
  const threat=wolf(scene,map);
  const motes=new T.BufferGeometry(),positions=[];
  for(let i=0;i<1280;i++) positions.push((rng()-.5)*6,.12+rng()*5,-rng()*37+6);
  motes.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  const dust=new T.Points(motes,new T.PointsMaterial({color:0xffce7b,size:.023,transparent:true,opacity:.74}));
  scene.add(dust);

  const mirror=new T.WebGLRenderTarget(1,1);
  const eye=camera.clone(), res=new T.Vector2();
  const steps=Array.from({length:7},()=>new T.Vector3(0,0,-20));
  const beat=.875;
  let stepsTaken=0;
  const ripple=new T.ShaderMaterial({
    uniforms:{mirror:{value:mirror.texture},res:{value:res},time:{value:0},fade:{value:1},
      steps:{value:steps},clock:{value:0},glow:{value:0},cool:{value:0},line:{value:1}},
    vertexShader:`varying vec3 v;
      void main(){vec4 p=modelMatrix*vec4(position,1.); v=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader:`uniform sampler2D mirror; uniform float time,fade,glow,clock,cool,line; uniform vec2 res;
      uniform vec3 steps[7];varying vec3 v;
      float grain(vec2 p){vec3 q=fract(p.xyx*vec3(.107,.181,.092));q+=dot(q,q.yzx+39.33);return fract((q.x+q.y)*q.z);}
      float stripe(float n,float w){
        return 1.-smoothstep(0.,w+max(fwidth(n),.001),abs(n));
      }
      void main() {
        vec2 uv=gl_FragCoord.xy/res;uv.y=1.-uv.y;
        vec2 p=v.xz;
        float dist=distance(v,cameraPosition);
        vec2 dy=vec2(0.);
        float foam=0.;
        for(int i=0;i<7;i++){
          vec2 offset=p-steps[i].xy;
          float radius=length(offset);
          float t=clock-steps[i].z;
          float r=radius-.93*t;
          float edge=exp(-6.*abs(r))*.82+.24*exp(-4.1*abs(r+.34));
          float n=sin(34.*r)*edge*exp(-1.19*t)*step(.0,t)*(1.-smoothstep(3.,5.,t));
          dy+=n*offset/(.11+radius);
          foam+=pow(max(n,0.),1.5);
        }
        float year=length((p-vec2(.0,4.24))*vec2(.86,1.));
        float m=year*1.15+.085*sin(p.x*4.1+p.y*4.3)+.018*sin(6.8*p.x-3.1*p.y);
        float rings=stripe(fract(m)-.5,.016)*.68+stripe(fract(m-.091)-.5,.009)*.31;
        rings*=1.-smoothstep(.006,.33,fwidth(m));
        rings*=smoothstep(-.26,1.31,p.y-cameraPosition.z+3.6);
        float wavy=sin(32.*p.y+clock*2.+sin(7.*p.x))+sin(12.*p.x+21.*p.y-clock*1.6);
        uv+=vec2(wavy*.0009,wavy*.00163)+.026*dy;
        vec3 ref=texture2D(mirror,clamp(uv,.0,1.)).rgb;
        vec3 tint=mix(vec3(.084,.026,.054),vec3(.009,.019,.069),cool);
        vec3 c=ref*(.32+.28*smoothstep(3.,12.,dist))+tint*fade;
        c+=vec3(.19,.116,.042)*rings*fade+foam*vec3(.45,.56,.59)*(fade+.11);
        float cage=exp(-.33*length(v-cameraPosition-vec3(.54,0.,-1.8)));
        c+=vec3(.49,.23,.036)*glow*(cage+foam*.95)*(.67+.18*wavy);
        c+=vec3(.008,.016,.022)*(grain(floor(p*291.))-.5)*fade;
        float shore=abs(p.x)-line;
        c=mix(c,vec3(.005,.002,.014),smoothstep(.0,.034,shore));
        c+=vec3(.48,.26,.08)*stripe(shore,.011)*(.05+.85*fade)*smoothstep(1.47,4.6,year);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const floor=new T.Mesh(new T.PlaneGeometry(9,56),ripple);
  floor.rotation.x=-Math.PI/2;
  floor.position.z=-14;
  scene.add(floor);
  const trace=echo.inHall(scene);
  const lantern=handLight(scene,camera,map);

  const clock=watch(scene,map);
  const [clear,warm]=echo.bearings();
  const tint=warm<0 ? new T.Color(0x98baff):new T.Color(0xffd18d);
  yield;
  yield* prepareImages(ctx,scene);
  rehearse(ctx,scene,scene,{shadow:false});yield;
  rehearse(ctx,scene,scene,{shadow:false,target:mirror});yield;
  lantern(0,0,0);
  rehearse(ctx,scene,scene,{shadow:false});yield;
  rehearse(ctx,scene,scene,{shadow:false,target:mirror});
  let torch=0;
  const walk=(t,dt,draw,sg,side,carry,age,look,motion)=>{
    const darken=sg ? 0 : smooth(3.13,7.1,t);
    const open=smooth(6.55,7.61,t);
    const mood=1-.978*darken;
    torch=T.MathUtils.damp(torch,carry&&!sg?1:0,7.1,dt);
    const turn=1-smooth(5.94,6.88,t);
    const early=1-smooth(2.4,5.1,t);
    const narrow=1-smooth(.48,1.31,camera.aspect);
    const z=4.21-32.56*(1-(1-Math.min(1,t/8.31))**1.26)-3.74*smooth(sg ? 7.43 : 8.29,9.12,t);
    camera.position.set((.21*Math.sin(t*1.49)*motion+side*.32*early)*turn,
      1.63+motion*.039*Math.cos(7*t)-.17*Math.sin(Math.min(1,t/3.33)*Math.PI),z);
    const near=smooth(.34,1.52,t)*(1-smooth(2.41,3.37,t));
    const x=(.54*Math.sin(t*1.3)*motion+side*1.95*early+look.x*3.74)*turn;
    camera.lookAt(x,1.76-(.4*Math.sin(t*.77)+near*.76-look.y*2.34)*turn,z-5);
    camera.fov=61-11*open+narrow*(24-3*open);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    doorLight.color.set(sg ? 0xfff6bf : 0x15091b);
    sunshine.material.opacity=sg ? open*.98 : 0;
    fog.color.set(sg ? 0x472347 : 0x100b22);
    fog.density=.032+.019*clear+.049*darken;
    ambient.intensity=1.32*mood+.13;
    key.intensity=1.94*mood+.14;
    for(const {hinge,s} of doors) hinge.rotation.y=-s*1.44*open;
    for(const mat of panes) mat.color.copy(tint).lerp(new T.Color(0xffffff),.63).multiplyScalar(mood*.84);
    rays.opacity=.049*mood;
    curves.opacity=mood;
    dust.position.y=.15*Math.sin(.8*age);
    dust.material.opacity=.57*mood;
    for(const light of glows) {
      const distance=light.position.z;
      const fade=sg ? 0 : smooth(3.27-.071*distance,4.55-.071*distance,t);
      light.material.opacity=.78*(1-fade);
    }
    clock(camera,t,dt,age,mood);
    lantern(sg?0:t,torch,age);
    threat(t,sg);
    const count=trace(t,z);
    const passed=Math.max(0,Math.floor((4.21-z)/beat));
    if(passed>stepsTaken) {
      for(let k=stepsTaken;k<passed;k++){
        steps[k%steps.length].set(camera.position.x+(k%2?.172:-.172),4.21-k*beat-.73,age);
      }
      stepsTaken=passed;
    }
    const state={echo:count,z,mood,steps:stepsTaken,open,torch,clock:t>2.18&&t<6.98};
    if(!draw) return state;
    floor.visible=false;
    renderer.getDrawingBufferSize(res);
    mirror.setSize(Math.ceil(res.x*.55),Math.ceil(res.y*.55));
    eye.copy(camera);
    eye.position.y*=-1;
    const d=camera.getWorldDirection(V());
    d.y*=-1;
    eye.lookAt(d.add(eye.position));
    renderer.setRenderTarget(mirror);
    renderer.render(scene,eye);
    renderer.setRenderTarget(null);
    ripple.uniforms.time.value=t;
    ripple.uniforms.fade.value=mood;
    ripple.uniforms.clock.value=age;
    ripple.uniforms.glow.value=torch*(1-smooth(6.55,7.1,t));
    ripple.uniforms.cool.value=warm<0?.86:.24;
    ripple.uniforms.line.value=2.997-2.93*smooth(4.71,7.47,t);
    floor.visible=true;
    return state;
  };
  walk.dispose=()=>mirror.dispose();
  return walk;
}
