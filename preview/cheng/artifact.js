import * as T from 'three';
import { V, smooth, lamp } from './geometry.js';

// 奇物柜的可触摸核心。龟甲和量子场都按素材的物理动作重写，避免直接嵌入素材页面。
export function cabinetArtifact(root, map, wood, lit) {
  const shell = new T.Group();
  shell.position.set(.05, 2.02, .02);
  shell.scale.setScalar(1.12);
  root.add(shell);
  const bone = new T.MeshStandardMaterial({color:0xe0b878,roughness:.7,emissive:0x3b1d0b,emissiveIntensity:.2});
  bone.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 artifactPosition;\n'+shader.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n artifactPosition=transformed;');
    shader.fragmentShader='varying vec3 artifactPosition;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`#include <color_fragment>
        float grain=sin(artifactPosition.x*19.+artifactPosition.z*27.)*.018+
          sin(artifactPosition.x*71.-artifactPosition.z*37.)*.009;
        float ridge=pow(max(0.,1.-length(artifactPosition.xz*vec2(1.18,1.7))),2.);
        diffuseColor.rgb*=1.+grain+ridge*.035;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.16,.08),
          smoothstep(.54,.84,length(artifactPosition.xz))*0.10);`);
  };
  const edge = new T.MeshStandardMaterial({color:0x6b3b26,roughness:.56,metalness:.12});
  const soot = new T.MeshBasicMaterial({color:0x24151a,transparent:true,opacity:.85});
  const body = new T.Mesh(new T.SphereGeometry(1,42,24),bone);
  body.scale.set(.82,.18,.58);
  shell.add(body);
  const rim = new T.Mesh(new T.TorusGeometry(.63,.026,10,64),edge);
  rim.rotation.x=Math.PI/2; rim.scale.x=1.25; shell.add(rim);
  const scutes = new T.Group();
  const scuteMat = new T.MeshStandardMaterial({color:0x9b7047,roughness:.8,transparent:true,opacity:.68});
  for(let row=-1;row<=1;row++) for(let col=-2;col<=2;col++) {
    if(Math.abs(col)===2&&row===0) continue;
    const ring=new T.Mesh(new T.TorusGeometry(row===0?.16:.135,.009,6,24),scuteMat);
    ring.rotation.x=Math.PI/2; ring.scale.x=1.18;
    ring.position.set(col*.205,.185+.018*(1-Math.abs(col)/2),row*.175); scutes.add(ring);
  }
  shell.add(scutes);
  const points=[];
  const holes=new T.Group();
  for(const z of [-.22,.02,.24]) for(const x of [-.31,.31]) {
    const hole=new T.Mesh(new T.CylinderGeometry(.043,.048,.008,16),soot);
    hole.rotation.x=Math.PI/2; hole.position.set(x,.192,z); holes.add(hole);
    const glow=new T.Sprite(new T.SpriteMaterial({map,color:0xff7a2b,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false}));
    glow.position.set(x,.21,z); glow.scale.setScalar(.22); holes.add(glow); points.push([x,z,glow]);
  }
  shell.add(holes);
  const crackPositions=[];
  for(const [x,z] of points) {
    crackPositions.push(x,.202,z,x+(x<0?-.07:.07),.203,z+.19,x,.203,z,x+(x<0?.1:-.1),.204,z-.12);
  }
  const crackGeometry=new T.BufferGeometry();
  crackGeometry.setAttribute('position',new T.Float32BufferAttribute(crackPositions,3));
  const cracks=new T.LineSegments(crackGeometry,new T.LineBasicMaterial({color:0x5b241c,transparent:true,opacity:0}));
  shell.add(cracks);
  const heat=new T.PointLight(0xff7030,0,1.6); shell.add(heat);

  const candle=new T.Group(); candle.position.set(-1.2,1.05,-.28);
  const wax=new T.Mesh(new T.CylinderGeometry(.075,.09,.48,18),new T.MeshStandardMaterial({color:0xf0d29b,roughness:.77}));
  wax.position.y=.24; candle.add(wax);
  const wick=new T.Mesh(new T.CylinderGeometry(.008,.008,.07,8),new T.MeshBasicMaterial({color:0x26171b}));
  wick.position.y=.51; candle.add(wick);
  const flame=lamp(candle,map,V(0,.64,0),.48,.8,0xffa445);
  const candleLight=new T.PointLight(0xffae4d,2.8,3.4); candleLight.position.y=.6; candle.add(candleLight); root.add(candle);

  const field=new T.Group(); field.position.set(1.48,2.35,-1.02); field.scale.setScalar(.86); root.add(field);
  for(const name of ['legacy-marble','legacy-orbit']) {
    const legacy=root.getObjectByName(name); if(legacy) legacy.visible=false;
  }
  const vertexShader = `varying vec2 fuv;
    uniform float time,source;
    void main(){ fuv=uv; vec3 p=position;
      p.z=.08*sin(uv.x*17.+time*.3)+.11*source*sin(time*2.+uv.y*13.);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
  const fragmentShader = `varying vec2 fuv;
    uniform float time,source,phase;
    float n(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
    void main(){
      vec2 p=fuv-.5;
      float wall=smoothstep(.08,0.,abs(p.x+.09*sin(p.y*7.+time*.18)-phase*.08));
      float well=exp(-length(p*vec2(1.5,1.2))*4.);
      vec3 c=mix(vec3(.03,.12,.28),vec3(.74,.26,.37),smoothstep(.35,.8,wall+well*.35));
      c+=vec3(.2,.36,.75)*n(fuv*17.+time*.04)*.15;
      gl_FragColor=vec4(c,1.);
    }`;
  const fieldMaterial=new T.ShaderMaterial({uniforms:{time:{value:0},source:{value:0},phase:{value:0}},side:T.DoubleSide,vertexShader,fragmentShader});
  const fieldMesh=new T.Mesh(new T.PlaneGeometry(2.55,1.42,64,32),fieldMaterial); field.add(fieldMesh);
  const frameMat=new T.MeshStandardMaterial({color:0x3a2632,roughness:.7});
  for(const [x,y,w,h] of [[0,.79,2.86,.08],[0,-.79,2.86,.08],[-1.39,0,.08,1.66],[1.39,0,.08,1.66]]) {
    const bar=new T.Mesh(new T.BoxGeometry(w,h,.08),frameMat);
    bar.position.set(x,y,-.04); field.add(bar);
  }
  const fieldGlow=lamp(field,map,V(0,0,.11),1.5,.2,0x6a83ff); fieldGlow.position.z=.09;

  let shellLit=false,fieldLit=false;
  const sphere=new T.Sphere(), box=new T.Box3();
  function touch(ray) {
    shell.updateMatrixWorld(true); field.updateMatrixWorld(true);
    sphere.center.copy(shell.getWorldPosition(V())); sphere.radius=.82; box.setFromObject(fieldMesh);
    if(ray.intersectsSphere(sphere)){shellLit=true;return true;}
    if(ray.intersectsBox(box)){fieldLit=true;return true;}
    return false;
  }
  function update(t) {
    const heatIn=smooth(.35,1.42,t), crackIn=smooth(1.08,2.08,t), flip=smooth(3.58,5.12,t);
    shell.rotation.z=.035*Math.sin(t*2.3)*(1-flip); shell.rotation.x=1.15+flip*Math.PI;
    shell.position.y=2.02+.05*Math.sin(t*2.1)*(1-flip);
    bone.emissiveIntensity=.12+(shellLit?.44*heatIn:0);
    for(const [, , glow] of points) glow.material.opacity=shellLit ? .2+.2*Math.sin(t*4) : 0;
    for(const [x, z] of points) {
      const d=Math.hypot(x-.31,z+.02);
      if(d<.42) {
        const glow=points.find(p=>p[0]===x&&p[1]===z)[2];
        glow.material.opacity=shellLit ? .5*heatIn*(1-d/.42) : 0;
      }
    }
    cracks.material.opacity=shellLit ? crackIn*(1-.5*flip) : 0;
    heat.intensity=shellLit?1.8*heatIn:0;
    heat.position.set(.31,.2,-.02); flame.scale.setScalar(.88+.12*Math.sin(t*9));
    candleLight.intensity=2.2+.8*Math.sin(t*8.1);
    fieldMaterial.uniforms.time.value=t; fieldMaterial.uniforms.source.value=fieldLit?1:0;
    fieldMaterial.uniforms.phase.value=(shellLit?.8:.1)+.14*Math.sin(t*.7);
    fieldGlow.material.opacity=.14+.12*Math.sin(t*1.3);
    for(const [, , glow] of points) glow.material.opacity=shellLit ? .2+.2*Math.sin(t*4) : 0;
    return {shell:shellLit,field:fieldLit,cracks:cracks.material.opacity};
  }
  return {
    update,
    touch,
    state:()=>({shell:shellLit,field:fieldLit,cracks:cracks.material.opacity}),
    reset(){shellLit=fieldLit=false;cracks.material.opacity=0;}
  };
}
