import * as T from 'three';
import { V, TAU, smooth } from './geometry.js';

// 铜币的两面。只在主币上刻「世界 / 我」，其余两枚留作有方向的纹样。
function die(face,main) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=384;
  const ctx=canvas.getContext('2d');
  ctx.translate(192,192);
  const glow=ctx.createRadialGradient(-48,-83,6,0,0,220);
  glow.addColorStop(0,'#ffe59c');
  glow.addColorStop(.4,'#ce8641');
  glow.addColorStop(.74,'#996133');
  glow.addColorStop(1,'#f7ba5e');
  ctx.fillStyle=glow;ctx.fillRect(-192,-192,384,384);
  for(const r of [137,143,176,186]){
    ctx.beginPath();ctx.arc(0,0,r,0,TAU);
    ctx.strokeStyle='#683e22';ctx.lineWidth=3;ctx.stroke();
  }
  for(let k=0;k<60;k++){
    ctx.beginPath();ctx.moveTo(0,-151);ctx.lineTo(0,-167);
    ctx.strokeStyle='#744121';ctx.lineWidth=k%5 ? 3 : 6;ctx.stroke();
    ctx.rotate(TAU/60);
  }
  if(main) {
    ctx.rotate(-Math.PI/2);
    ctx.font='bold 95px SimSun,serif';
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.fillStyle='#ffe499';ctx.fillText(face,0,6);
    ctx.fillStyle='#553422';ctx.fillText(face,0,1);
  } else if(face==='月'){
    ctx.fillStyle='#543324';
    ctx.beginPath();ctx.arc(0,0,111,0,TAU);ctx.fill();
    ctx.fillStyle='#ffe2a0';
    ctx.beginPath();ctx.arc(0,0,96,0,TAU);ctx.fill();
    ctx.fillStyle='#543324';
    ctx.beginPath();ctx.arc(22,-15,76,0,TAU);ctx.fill();
    for(let i=0;i<8;i++){
      ctx.fillStyle='#ffe2a0';ctx.fillRect(-5,-44,10,27);ctx.rotate(TAU/8);
    }
  } else {
    for(let i=0;i<8;i++){
      ctx.fillStyle='#eed17f';
      ctx.fillRect(-21,-118,42,7);
      ctx.fillRect(-19,-100,15,5);
      ctx.fillRect(4,-100,15,5);
      ctx.rotate(TAU/8);
    }
    ctx.fillStyle='#39261e';
    ctx.fillRect(-44,-44,88,88);
    ctx.strokeStyle='#d9bb66';ctx.lineWidth=4;ctx.strokeRect(-47,-47,94,94);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  return new T.MeshStandardMaterial({map:texture,metalness:.26,roughness:.5,emissive:0x653715,emissiveIntensity:.28});
}

// 用离散碰撞解算升降。首次掷起后，两枚先落定，主币靠边缘支撑，直到被触碰或留下悬念。
function toss(v) {
  const dt=1/180, heights=[];
  let y=0;
  for(let i=0;i<720;i++){
    heights.push(y);
    v-=9.81*dt;
    y+=v*dt;
    if(y<0){ y=0;v=Math.abs(v)<.28 ? 0 : -v*.42; }
  }
  return t=>heights[Math.min(heights.length-1,Math.max(0,Math.floor(t/dt)))];
}

export function coins(root) {
  const symbols=die('',false),lunar=die('月',false);
  const bronze=new T.MeshStandardMaterial({color:0xbe8145,roughness:.47,metalness:.31});
  const main=[bronze,die('世界',true),die('我',true)];
  const stack=[-1,0,1].map((s,i)=>{
    const radius=s ? .25 : .39;
    const mesh=new T.Mesh(new T.CylinderGeometry(radius,radius,.056,64),s ? [bronze,symbols,lunar] : main);
    if(!s) {
      const ridges=new T.InstancedMesh(new T.BoxGeometry(.009,.042,.011),bronze,96);
      for(let i=0;i<96;i++) {
        const a=i*TAU/96;
        const m=new T.Matrix4().makeRotationY(a);
        m.setPosition(Math.sin(a)*radius,0,Math.cos(a)*radius);
        ridges.setMatrixAt(i,m);
      }
      mesh.add(ridges);
    }
    const shadow=new T.Mesh(new T.CircleGeometry(radius,32),new T.MeshBasicMaterial({
      color:0x160e15,transparent:true,opacity:.62,depthWrite:false}));
    shadow.rotation.x=-Math.PI/2;
    root.add(mesh,shadow);
    return {mesh,shadow,radius,s,arc:toss(3.54+i*.28)};
  });
  let stop=null;
  function touch(t,ray) {
    if(t<1.68 || t>6.38 || stop) return false;
    // 用币缘包围球作容差，侧面对着镜头时也能接住它。
    if(!ray.intersectsSphere(new T.Sphere(stack[1].mesh.position,.39))) return false;
    land(t);
    return true;
  }
  function land(t){
    const spin=6.14*t;
    // 铜币顶面是「世界」，随镜头看向左墙，底面为「我」，看向右墙。
    const side=Math.cos(spin)<0 ? 1 : -1;
    stop={side,time:t,spin};
  }
  function update(t,[phase,wind],pick) {
    // 审片时复用正常触碰的时刻与落定过程。
    const at=pick==='world' ? 4.1 : pick==='self' ? 4.63 : Infinity;
    if(!stop && t>=at) land(at);
    for(const {mesh,shadow,radius,s,arc} of stack){
      const age=Math.max(0,t-(s+1)*.091);
      const settle=smooth(.68,1.57,age);
      let roll=(1-settle)*(age*TAU*2.6);
      let yaw=(1-settle)*age*6.14;
      const landing=stop ? smooth(stop.time,stop.time+.77,t) : 0;
      if(s) {
        const flip=s<0 ? phase : Number(wind<0);
        roll+=flip*Math.PI*settle;
        yaw+=s*.33*settle;
      } else {
        const tilt=Math.PI*.5+.15*Math.sin(t*11.6);
        roll+=settle*T.MathUtils.lerp(tilt,stop?.side===1?Math.PI:0,landing);
        const resting=stop && stop.side===1 ? Math.PI : 0;
        yaw=stop ? T.MathUtils.lerp(stop.spin,resting+TAU*Math.round((stop.spin-resting)/TAU),landing) : 6.14*t;
      }
      const height=radius*Math.abs(Math.sin(roll))+.028*Math.abs(Math.cos(roll));
      mesh.rotation.set(roll,yaw,0,'YXZ');
      mesh.position.set(s*(.48+.38*settle),1.035+height+arc(age),.5+Math.abs(s)*.14);
      shadow.position.set(mesh.position.x,1.036,mesh.position.z);
      shadow.scale.set(1,.27+Math.abs(Math.cos(roll))*.69,1);
      shadow.material.opacity=.57*(1-.75*arc(age));
    }
    return stop?.side ?? 0;
  }
  return {touch,update,landed:()=>stop?.time ?? Infinity,reset:()=>{stop=null;}};
}
