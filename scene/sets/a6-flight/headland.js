// 过屋脊的时候，先从湖对面看一眼结尾的山。远景按开场的画幅收短谷深。
// 渡槽、树冠、断开的铜环与那片土用后山的几何，入夜后只让轮廓透过雾气。
import * as T from 'three';
import { valley } from '../b1-passage/valley.js';
import { terrain, bed } from '../b1-passage/germination.js';
import { V, Batch, smooth, random } from '../../lib/geometry.js';
import { backstage, dismantle, rehearse } from '../../shell/backstage.js';

function* bank(land,lite){
  const turf=new Batch(true),rand=random(7129);
  const pos=(x,z)=>{
    const out=smooth(1.,7.,z);
    const y=terrain(x,z)-out*(.54+.59*Math.sin(1.02*x+z*.23)+.27*Math.sin(2.5*x-z));
    return V(x,y,z);
  };
  const rows=40,n=83;
  for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
    const x=(i-n*.5)*.84,z=j*.54-11.24;
    const a=pos(x,z),b=pos(x+.84,z),c=pos(x+.84,z+.54),d=pos(x,z+.54);
    const tint=new T.Color(0x272d41).lerp(new T.Color(0x82aa73),smooth(-3.61,.2,a.y));
    tint.multiplyScalar(.82+.22*rand());
    turf.face(tint,a,b,c,d);
  }
  yield;
  for(let i=0;i<(lite?1600:3100);i++){
    const x=(rand()-.5)*39,z=rand()*15.4-8.7;
    const y=pos(x,z).y;
    if(y< -3.51)continue;
    const mass=Math.sin(x*.54+z)+.27*Math.sin(z*.41-x*2);
    const r=.18+rand()*.48;
    const tint=mass<-.47?0xcd76a8:mass>.41?0x8475aa:rand()<.55?0xc59365:0x9dae6a;
    turf.rock(tint,x,y+.09,z,r,.073+rand()*.15,r*.55);
  }
  yield;
  // 山脚由几层砾石与野草收边，退到水里的地方留一点湿亮。
  for(let i=0;i<(lite?960:1540);i++){
    const x=(rand()-.5)*42;
    let a=1,b=12;
    for(let n=0;n<7;n++){
      const z=.5*(a+b);
      if(pos(x,z).y>-3.565)a=z;else b=z;
    }
    const z=a+(rand()-.61)*2.73,y=pos(x,z).y;
    const wet=y< -2.97,r=.054+rand()**2*.516;
    turf.rock(wet?0x4e5864:0x647057,x,y-.021,z,r*1.58,r*.87,r*.82);
    turf.rock(wet?0xb68577:0x778853,x,y+.59*r,z,r*.81,r*.44,r*.81);
    if(i%3===0) {
      const q=pos(x,a+.23);q.y=-3.53;
      turf.face(0x81afb3,q,q.clone().add(V(.37,0,.24)),q.clone().add(V(.52,0,.22)));
    }
  }
  yield;
  // 靠左还有半岛低缓的侧脊，一直沉入谷口的雾。不要在湖面铺满东西。
  const ridge=(x,k)=>V(x,-4.51+
    (2.56+.91*Math.sin(x*.253)+.32*Math.cos(x*1.2))*Math.sin(k*Math.PI),-26+.34*x+11*k);
  for(let j=0;j<152;j++){
    const x=-77+j*.41;
    for(let i=0;i<6;i++){
      const a=i/6,b=(i+1)/6;
      turf.face(i<3?0x647884:0x476170,ridge(x,a),ridge(x,b),ridge(x+.41,b),ridge(x+.41,a));
    }
    for(let k=0;k<3;k++){
      const p=ridge(x+.37*rand(),.42+rand()*.24);
      const size=.21+.51*rand(),h=.44+rand()**3*2.34;
      turf.rock(rand()<.4?0x54707c:0x547277,p.x,p.y,p.z,size,h,size);
      if(k===2)turf.rock(0x9a8076,p.x,p.y+h*.68,p.z,.36*size,.46*h,.29*size);
    }
  }
  // 暖风扫过坡顶，花树偏向一边。在近水的那一面留一道亮口。
  for(const [x,z,r] of [[-7,-1.9,1.23],[5,-2.3,.84],[6.9,-2.6,.91],[10,1,.58],[-10,-.4,.52]]){
    yield;
    const b=pos(x,z),c=b.clone().add(V(-r,2.65*r,.11));
    turf.beam(0x473440,b,c,.24*r);
    for(let i=0;i<16;i++){
      const a=i*2.4;
      const p=b.clone().lerp(c,rand()*.47+.43);
      const q=c.clone().add(V(r*(2.17*Math.sin(a)-.93),rand()*r,1.56*r*Math.cos(a)));
      turf.beam(0x652f42,p,q,.09*r);
      for(let k=0;k<11;k++){
        const w=q.clone().add(V((rand()-.5)*1.27*r,(rand()-.5)*r,(rand()-.5)*1.83*r));
        turf.rock(k%4===0?0xed9e95:k%3===0?0xc65761:0x893758,w.x,w.y,w.z,r*.64,r*.42,r*.6);
        for(let j=0;j<7;j++){
          const d=rand()*Math.PI*2,dx=.74*r*Math.cos(d),dz=.61*r*Math.sin(d);
          turf.rock(j%2 ? 0xffae7b :0xc06e83,w.x+dx,w.y+.45*r*rand(),w.z+dz,r*.29,r*.24,r*.28);
        }
      }
    }
  }
  turf.mesh(land,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}),false);
}

export function headland(ctx){
  const queue=backstage(ctx),root=new T.Group(),land=new T.Group();
  const lit={value:0};
  const hill=V(),cup=V();
  root.position.set(16.2,4.67,-44.1);
  root.rotation.y=-.13;
  root.scale.setScalar(1.31);
  // 山腰的两座崖向水边探出，地平线与镜像共用 y=0。
  land.position.set(-5,0,3.1);
  root.add(land);
  root.updateMatrixWorld();
  hill.copy(bed).applyMatrix4(root.matrixWorld);
  cup.set(16.18,9.01,-22.9).applyMatrix4(land.matrixWorld);
  let built=false,gone=false,breeze;
  const prepare=queue.add(function* (){
    const lite=ctx.quality.detail>0;
    breeze=yield* valley(land,lite,true);
    yield;
    yield* bank(root,lite);
    yield;
    const plane=new T.Plane(V(0,1,0),0);
    root.traverse(obj=>{
      if(!obj.material)return;
      const m=obj.material;
      m.clippingPlanes=[plane];
      m.transparent=true;
      m.forceSinglePass=true;
      obj.renderOrder=-3.2;
      if(obj.isLineSegments){
        m.color.set(0x17243a);
        m.opacity*=.53;
        obj.renderOrder=-3;
        return;
      }
      const initial=m.onBeforeCompile;
      m.customProgramCacheKey=()=>initial===T.Material.prototype.onBeforeCompile?'ridge':'ridge-stream';
      m.onBeforeCompile=function(shader,...args){
        initial.call(this,shader,...args);
        shader.uniforms.openHaze=lit;
        shader.vertexShader='varying vec3 remote;\n'+shader.vertexShader.replace('#include <project_vertex>',`
          #include <project_vertex>
          remote=(modelMatrix*vec4(transformed,1.)).xyz;
        `);
        shader.fragmentShader='uniform float openHaze; varying vec3 remote;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
          float h=smoothstep(.2,12.,remote.y);
          vec3 faceNormal=normalize(cross(dFdx(remote),dFdy(remote)));
          float incidence=max(.0,dot(faceNormal,normalize(vec3(.48,.85,-.27))));
          float silk=fract(52.982*fract(dot(floor(remote.xz*2.6)+remote.y,vec2(.06711,.00583))));
          vec3 shade=vec3(.004,.019,.042)+outgoingLight*vec3(.34,.33,.395)*(.43+.94*incidence);
          float gold=pow(clamp(outgoingLight.r,0.,1.),2.)*(.55+.45*h);
          shade+=vec3(.38,.114,.049)*gold;
          shade*=.93+.14*silk;
          float strata=sin(remote.y*1.43+remote.x*.18+sin(remote.x*1.17)*.44);
          float side=smoothstep(0.,.66,faceNormal.y);
          shade+=vec3(.031,.003,.003)*max(0.,strata)*(.57+.28*side);
          float water=smoothstep(.06,.97,remote.y+.21*cos(remote.x*3.81));
          shade=mix(vec3(.012,.048,.056)+shade*.51,shade,water);
          shade+=vec3(.031,.021,.012)*pow(max(0.,1.-abs(remote.y-.096)),4.);
          float mist=clamp(.31-.19*h+.54*smoothstep(62.,127.,length(cameraPosition-remote)),.15,.84);
          vec3 fog=mix(vec3(.023,.05,.076),vec3(.23,.166,.163),smoothstep(3.,21.,remote.y));
          outgoingLight=mix(shade,fog,mist);
          // 暮霭先遮着山。升高后由最上面一层树冠开始看清。
          diffuseColor.a*=smoothstep(.02,.98,openHaze+(.18-openHaze*.18)*(h-.67));
          #include <opaque_fragment>
        `);
      };
    });
    built=true;
    root.visible=false;
    ctx.scene.add(root);
    if(ctx.warming){
      const scratch=new T.WebGLRenderTarget(2,2);
      try {
        rehearse(ctx,root,ctx.scene);
        rehearse(ctx,root,ctx.scene,{target:scratch});
      } finally {scratch.dispose();}
    }
  });
  function update(t,draw){
    if(gone)return;
    lit.value=smooth(1.72,6.2,t)*(1-smooth(17.29,19.29,t));
    if(lit.value>0&&draw&&!built)prepare();
    root.visible=built&&lit.value>0;
    if(root.visible){
      breeze(t+5.31);
      root.traverse(o=>{if(o.isLineSegments)o.material.opacity=.19*smooth(.71,1,lit.value);});
    }
    if(t>19.31)dispose();
  }
  function dispose(){
    if(gone)return;
    gone=true;queue.close();dismantle(ctx,root);
  }
  return {hill,cup,update,dispose,start:queue.start};
}
