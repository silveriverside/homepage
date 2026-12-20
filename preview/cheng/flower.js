import * as T from 'three';
import { V, TAU, smooth, random, lamp } from './geometry.js';

// 参考 assets/02-dandelion/NOTES.md 的 130 粒斐波那契分布、150° 冠毛、每束 32 根。
// 这里用弯折线段分出梗、绒丝和绒丝末端，离开花球的一粒单独保留。
export function flower(scene,map) {
  const rng=random(72);
  const group=new T.Group(), seed=new T.Group(), head=new T.Group();
  group.add(head);
  scene.add(group,seed);
  group.position.set(-1.03,1.68,24);
  const green=new T.MeshStandardMaterial({color:0x698744,transparent:true});
  const stem=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(
    V(-.45,-1.8,0),V(.13,-.69,0),V(0,0,0)),20,.032,9),green);
  const core=new T.Mesh(new T.SphereGeometry(.146,24,16),green);
  group.add(stem,core);
  function cluster(root,count) {
    const positions=[],colors=[],tips=[],fruits=new T.InstancedMesh(new T.SphereGeometry(.021,8,6),
      new T.MeshStandardMaterial({color:0x896338,transparent:true}),count);
    fruits.renderOrder=-1;
    root.add(fruits);
    function segment(a,b,color,opacity,fade) {
      positions.push(...a,...b);
      const c=new T.Color(color);
      colors.push(c.r,c.g,c.b,opacity,c.r,c.g,c.b,fade);
    }
    for(let i=0;i<count;i++) {
      const h=1-(i+.5)/count*1.9,r=Math.sqrt(1-h*h),a=i*2.399963;
      const out=count===1 ? V(0,1,0) : V(r*Math.cos(a),h,r*Math.sin(a));
      const q=new T.Quaternion().setFromUnitVectors(V(0,1,0),out);
      const radius=.57+rng()*.09;
      const base=out.clone().multiplyScalar(radius);
      segment(out.clone().multiplyScalar(.24),base,0xffe2a8,.57,.95);
      const basePosition=out.clone().multiplyScalar(.201);
      fruits.setMatrixAt(i,new T.Matrix4().compose(basePosition,q,V(.82,4.26,.82)));
      for(let j=0;j<32;j++) {
        const angle=TAU*(j+rng()*.75)/32;
        const spread=(70+rng()*10)*Math.PI/180;
        const len=.155+rng()*.083;
        const dir=V(Math.sin(spread)*Math.cos(angle),Math.cos(spread),Math.sin(spread)*Math.sin(angle));
        const end=dir.applyQuaternion(q).multiplyScalar(len).add(base);
        const mid=V().lerpVectors(base,end,.45).addScaledVector(out,.029);
        segment(base,mid,0xfff4d7,.87,.58);
        segment(mid,end,0xfffdf2,.58,.14);
        if(j%3===1) tips.push(...end);
      }
    }
    const g=new T.BufferGeometry(), dots=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
    g.setAttribute('color',new T.Float32BufferAttribute(colors,4));
    dots.setAttribute('position',new T.Float32BufferAttribute(tips,3));
    root.add(new T.LineSegments(g,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false})));
    root.add(new T.Points(dots,new T.PointsMaterial({map,color:0xfff9df,transparent:true,opacity:.86,
      blending:T.AdditiveBlending,depthWrite:false,size:.077})));
  }
  // 一百余粒近似静止，外层的二十四粒单独响应触碰和风。
  cluster(head,105);
  cluster(seed,1);
  lamp(seed,map,V(0,.64,0),1.1,.47,0xfff0cc);
  // 微距下焦外的草坡、光斑，随种子离开逐渐显出湖岸。
  const backdrop=new T.Mesh(new T.PlaneGeometry(52,26),new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false, uniforms:{amount:{value:1},time:{value:0}},
    vertexShader:`varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 tex;
      uniform float amount,time;
      float hash(vec2 p){return fract(sin(dot(p,vec2(111.11,54.13)))*4219.14);}
      vec3 disk(vec2 p,float s){
        vec2 g=p*s, k=floor(g);
        float h=hash(k);
        float d=length(fract(g)-.5+.29*vec2(sin(h*84.+time*.17),cos(hash(k+12.5)*50.)));
        return (1.-smoothstep(h*.145,.06+h*.21,d))*h*vec3(.54,.39,.17);
      }
      void main(){
        vec2 p=(tex-.5)*vec2(6.,3.);
        vec3 c=mix(vec3(.009,.047,.035),vec3(.147,.28,.24),smoothstep(-.17,.31,p.y+.13*p.x));
        c+=vec3(.72,.53,.21)*exp(-length(p-vec2(.156,.172))*7.);
        c+=disk(p,5.)*.36+disk(p,12.)*.31+disk(p,28.)*.124;
        gl_FragColor=vec4(c,amount);
        #include <colorspace_fragment>
      }`
  }));
  backdrop.position.set(-1,1.6,20);
  backdrop.renderOrder=-2;
  for (const m of [stem,core]) m.renderOrder=-1;
  scene.add(backdrop);
  const free=Array.from({length:24},(_,i)=>{
    const tuft=seed.clone();
    tuft.children.at(-1).visible=i===0;
    if(i===0) tuft.children.at(-1).material=tuft.children.at(-1).material.clone();
    const v=1-(i+.5)/24*1.9, r=Math.sqrt(1-v*v);
    const axis=V(r*Math.cos(i*2.4),v,r*Math.sin(i*2.4));
    const angle=new T.Quaternion().setFromUnitVectors(V(0,1,0),axis);
    const drift=V(.32+rng()*.83,.48+rng()*.81,-.26-rng()*.43);
    scene.add(tuft);
    return {tuft,angle,axis,drift,delay:rng()*.77};
  });
  let gesture=0, heading=1;
  const start=V(-1.02,1.68,24.09);
  const path=new T.CatmullRomCurve3([start,V(-.42,2.06,24.13),V(.84,2.58,23.07),
    V(-.24,3.84,19.86),V(.55,3,15.54),V(-.7,1.32,11.94),V(0,-.17,10.3)]);
  function move(t,returning=false,release=false){
    group.visible=t<4.4;
    head.rotation.z=.042*Math.sin(2*t)+(returning ? .084 : 0);
    backdrop.visible=t<4.43;
    backdrop.material.uniforms.amount.value=1-smooth(2.48,4.43,t);
    backdrop.material.uniforms.time.value=t;
    seed.visible=t<6.96;
    const k=smooth(2.18,6.88,t);
    seed.position.copy(path.getPoint(k));
    seed.scale.setScalar(1+.75*Math.sin(k*3.14)-.81*smooth(5.57,6.87,t));
    seed.rotation.set(.28*Math.sin(t*2),t*.5,-.67+.14*Math.sin(t*3)+k*.86);
    for(const [i,{tuft,angle,drift,axis,delay}] of free.entries()) {
      if(i===0) tuft.children.at(-1).material.opacity=(returning && !release) ? .64 : .09;
      const left=i===0 && !release;
      const age=Math.max(0,t-2.21-delay*(1-gesture*.75));
      const distance=left ? 0 : age*age*(.64+gesture*.75);
      tuft.visible=t<4.43;
      if(!tuft.visible) continue;
      tuft.position.copy(group.position).addScaledVector(axis,.034);
      tuft.position.x+=distance*(drift.x*heading+axis.x*.43);
      tuft.position.y+=distance*drift.y;
      tuft.position.z+=distance*drift.z;
      tuft.quaternion.copy(angle);
      if(left) tuft.rotateZ(.18);
      else {
        tuft.quaternion.slerp(new T.Quaternion(),smooth(0,1.1,age)*.87);
        tuft.rotateZ(.37*Math.sin(t*4+i)*smooth(0,.73,age));
      }
      tuft.scale.setScalar(left ? 1 : (1-.5*smooth(0,2,age))*(1-smooth(4.08,4.43,t)));
    }
  }
  move.wind=(strength=0,dir=1)=>{
    gesture=T.MathUtils.clamp(strength,0,1);
    heading=dir;
  };
  move.group=group;
  move.seed=seed;
  return move;
}
