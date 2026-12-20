import * as T from 'three';
import { Batch, V, random, TAU, smooth } from './geometry.js';

// 岸线用可绕看的草穗压住画角。相机越过草丛时，从根部到穗尖共用一阵风。
export function reeds(scene) {
  const rng=random(172), grass=new Batch(), seeds=new Batch();
  const gold=0xb9a262, deep=0x162e31;
  function shore(x,z,w,d,h,n) {
    for(let i=0;i<n;i++){
      const u=rng(), v=rng();
      const a=x+w*(u-.5), b=z+d*(v-.5);
      const heavy=i%14===0;
      const edge=x>0 ? u : 1-u;
      const height=h*(.12+.7*edge+.19*v)*(heavy ? 1.1+rng()*.65 : .14+rng()**3*.96);
      const slant=height*(rng()*.42-.13), rad=heavy ? .022 : rng()*.061+.007;
      const color=heavy ? 0x242932 : [deep,0x101f32,0x273436,0x424432,0x44574a][i%5];
      const at=t=>V(a+slant*t*t,height*t-.045,b+.24*t);
      for(let j=0;j<4;j++){
        const p=at(j/4), q=at((j+1)/4);
        const r=rad*(1-.17*j);
        grass.face(color,p.clone().add(V(-r,0,0)),p.clone().add(V(r,0,0)),
          q.clone().add(V(r*.75,0,0)),q.clone().add(V(-r*.75,0,0)));
        if(j===3 && heavy) seeds.beam(gold,p,q,.006);
      }
      if(heavy) {
        for(let j=0;j<19;j++){
          const base=at(.84+.16*j/19), t=TAU*j*.382;
          const up=V(.076*Math.cos(t)+slant*.11,height*.081,.05*Math.sin(t));
          const tip=base.clone().addScaledVector(up,.41+.59*(1-j/19));
          grass.face(j%3 ? 0x564a37 : 0x916439,base.clone().add(V(-.026,0,0)),base.clone().add(V(.026,0,0)),tip);
          if(j%3===0) seeds.beam(0xb89966,tip,tip.clone().addScaledVector(up,.38),.004);
        }
      }
      if(i%21===0) grass.rock(0x202c38,a,-.003,b,.26,.058,.23,i);
    }
  }
  shore(-12.33,24.56,4.41,3.56,2.31,532);
  shore(2.68,26.57,2.61,3.66,2.07,317);
  shore(15.82,46.81,5.16,2.79,4.48,426);
  shore(1.82,47.36,3.64,2.61,3.48,184);
  const time={value:0};
  for(const [batch,tint] of [[grass,0x656178],[seeds,0xfbb157]]) {
    const m=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,color:tint});
    m.onBeforeCompile=s=>{
      s.uniforms.wind=time;
      s.vertexShader='uniform float wind;\n'+s.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float h=max(0.,position.y);
        transformed.x+=h*h*.024*(sin(position.z*.3+wind*1.61)+.4*sin(position.x*1.31+wind*2.73));
      `);
    };
    batch.mesh(scene,m,false);
  }
  const birds=[];
  for(let i=0;i<9;i++){
    const span=.22+rng()*.21, root=new T.Group(), pair=[];
    for(const side of [-1,1]){
      const b=new Batch();
      b.face(0x142433,V(),V(side*span*.6,span*.28,0),V(0,0,.134));
      b.face(0x142433,V(0,0,.134),V(side*span*.6,span*.28,0),V(side*span,.13*span,.11));
      pair.push(b.mesh(root,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),false));
    }
    scene.add(root);
    birds.push({root,pair,x:rng()*7,y:rng()*2.7,depth:rng()*6});
  }
  return t=>{
    time.value=t;
    for(const {root,pair,x,y,depth} of birds){
      const clock=t%44;
      root.position.set(-42+x+clock*1.79,12.4+y+.64*Math.sin(.71*t+.4*x),-20-depth);
      root.scale.setScalar(smooth(1,7,clock)*(1-smooth(38,44,clock)));
      const tilt=.18+.28*Math.sin(5.63*t+depth)*(.61+.39*Math.sin(t));
      pair[0].rotation.z=-tilt;
      pair[1].rotation.z=tilt;
    }
  };
}
