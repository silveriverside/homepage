import * as T from 'three';
import { smooth } from '../../lib/geometry.js';
import { die, edgeLetter } from './engraving.js';
import { tableY, halfWidth, spinAt, orientation, startTurn, endTurn } from './toss.js';

function shade(root,r) {
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{strength:{value:.61},soft:{value:.5}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float strength,soft;
      void main(){
        float d=length(p);
        float a=1.-smoothstep(.67-.61*soft,.89+.11*soft,d);
        gl_FragColor=vec4(.019,.006,.012,strength*a);
      }`
  }));
  plane.rotation.x=-Math.PI/2;
  root.add(plane);
  return (x,z,yaw,span,depth,density,soft)=>{
    plane.position.set(x,tableY+.002,z);
    plane.rotation.z=yaw;
    plane.scale.set(r*span,r*depth,1);
    plane.material.uniforms.strength.value=density;
    plane.material.uniforms.soft.value=soft;
  };
}

function* piece(root,i) {
  const large=i===1,r=orientation(0,i,0).r,depth=halfWidth*2;
  const bronze=new T.MeshStandardMaterial({color:large?0xe3b769:0xb8905e,roughness:.34,metalness:.43});
  const mats=[large?edgeLetter():bronze];
  if(large)yield;
  mats.push(yield* die(i,false));yield;
  mats.push(yield* die(i,true));yield;
  const mesh=new T.Mesh(new T.CylinderGeometry(r,r,depth,large?172:88),mats);
  root.add(mesh);
  for(const sign of [-1,1]) {
    const lip=new T.Mesh(new T.TorusGeometry(r-.0038,.0038,7,large?136:80),bronze);
    lip.rotation.x=Math.PI/2;
    lip.position.y=sign*(halfWidth-.0038);
    mesh.add(lip);
  }
  return {mesh,r,contact:shade(root,r),penumbra:shade(root,r)};
}

export function* coins(root) {
  const stack=[];
  for(let i=0;i<3;i++){
    stack.push(yield* piece(root,i));
    yield;
  }
  const center=stack[1].mesh.position;
  const bounds=new T.Sphere(center,.455);
  let stop=null,angle=0;
  const state=[];
  function land(t,spin=angle){
    if(stop||t<startTurn||t>=endTurn)return false;
    const side=Math.cos(spin)<0 ? 1 : -1;
    stop={side,time:t,spin};
    return true;
  }
  function update(t,[phase,wind],inspect,turn,anchor) {
    angle=spinAt(t);
    for(const [i,item] of stack.entries()){
      const {mesh,contact,penumbra}=item;
      const onHand=i===1?inspect:0;
      const pose=orientation(t,i,i===0?phase:Number(wind<0),stop);
      const {x,z,h,c,flat,clearance,twist}=pose;
      const roll=pose.roll*(1-onHand);
      // 取最近一圈，不让指尖按下的瞬间突然多转几圈。
      const yaw=pose.yaw+onHand*(turn+anchor-pose.yaw);
      const above=T.MathUtils.lerp(h,.494,onHand);
      mesh.position.set(x*(1-onHand),tableY+above,z+(.5-z)*onHand);
      // 自转必须绕已经倾斜的币面法线。用局部 Z 会二次倾斜，落地后把半枚币切进桌子。
      mesh.rotation.set(roll,yaw,0,'YXZ');
      mesh.rotateY(twist);
      const a=clearance+onHand*.67, intensity=Math.exp(-2.1*a);
      const px=x+c*Math.sin(yaw),pz=z+c*Math.cos(yaw);
      const soft=smooth(.015,.35,a);
      const flatness=smooth(.78,.9999,flat);
      contact(px,pz,yaw,.42+.78*flatness,.099+1.12*flatness,
        .68*Math.exp(-42*a),.31+.42*(1-flatness));
      const push=(h-halfWidth)*.32;
      penumbra(x-push,z-.65*push,yaw,1.63+soft,.61+.95*flat+soft,
        .69*intensity,.96);
      const m=mesh.quaternion;
      const normal=1-2*(m.x*m.x+m.z*m.z);
      const lowest=above-item.r*Math.sqrt(Math.max(0,1-normal*normal))-halfWidth*Math.abs(normal);
      state[i]={...pose,lowest,normal};
    }
    return stop?.side??0;
  }
  return {
    land,update,center,
    hit:ray=>ray.intersectsSphere(bounds),
    angle:()=>angle,landed:()=>stop?.time??Infinity,
    debug:()=>state.map(({h,clearance,locked,lowest,normal})=>({h,clearance,locked,lowest,normal}))
  };
}
