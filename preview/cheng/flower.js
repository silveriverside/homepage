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
    V(-.45,-1.8,0),V(.13,-.69,0),V(0,0,0)),20,.032,9),green.clone());
  stem.material.depthTest=false;
  // 微距竖屏时把茎延伸到画外，后山的植株仍用从叶心长起的原长。
  const lower=new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(
    V(-.445,-1.791,0),V(-.92,-2.7,0),V(-.43,-4.22,.15)),20,.032,9),green.clone());
  lower.material.depthTest=false;
  lower.material.depthWrite=false;
  lower.renderOrder=-1;
  lower.position.copy(group.position);
  scene.add(lower);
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
    const axes=[];
    for(let i=0;i<count;i++) {
      const h=1-(i+.5)/count*1.9,r=Math.sqrt(1-h*h),a=i*2.399963;
      const out=count===1 ? V(0,1,0) : V(r*Math.cos(a),h,r*Math.sin(a));
      axes.push(out);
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
    return axes;
  }
  // 绒球内部的每一粒用同一个位移驱动果实、绒丝和末梢，离开焦平面后逐渐缩小。
  const axes=cluster(head,105);
  const scatter={value:new T.Vector3()};
  for(const part of head.children) {
    const instanced=part.isInstancedMesh;
    const stride=instanced ? 1 : part.geometry.attributes.position.count/axes.length;
    const offsets=[];
    for(const v of axes) for(let j=0;j<stride;j++) offsets.push(...v);
    const Attribute=instanced ? T.InstancedBufferAttribute : T.BufferAttribute;
    part.geometry.setAttribute('axis',new Attribute(new Float32Array(offsets),3));
    part.frustumCulled=false;
    part.material.onBeforeCompile=shader=>{
      shader.uniforms.scatter=scatter;
      shader.vertexShader='attribute vec3 axis; uniform vec3 scatter;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float delay=.42*(1.-axis.y)+.28*abs(axis.z);
        float age=max(0.,scatter.x-delay*(1.-scatter.y*.71));
        float d=age*age*(.72+.69*scatter.y);
        vec3 motion=vec3(scatter.z*(.93+.54*axis.z)+axis.x*.57,
                         .93+.56*axis.y+.14*axis.x,-.58+.43*axis.z);
        motion+=vec3(.11*sin(age*5.+axis.z*4.),0.,.14*cos(age*4.+axis.x*3.));
        float shrink=1.-.98*smoothstep(.19,1.58,age);
        vec3 shift=d*motion;
        #ifdef USE_INSTANCING
          transformed=transformed*shrink+inverse(mat3(instanceMatrix))*shift;
        #else
          vec3 base=axis*.201;
          transformed=base+(transformed-base)*shrink+shift;
        #endif
      `);
    };
  }
  cluster(seed,1);
  lamp(seed,map,V(0,.64,0),1.1,.47,0xfff0cc);
  // 微距下焦外的草坡、光斑，随种子离开逐渐显出湖岸。
  const backdrop=new T.Mesh(new T.PlaneGeometry(52,26),new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false, uniforms:{amount:{value:1},time:{value:0},again:{value:0}},
    vertexShader:`varying vec2 tex;
      void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 tex;
      uniform float amount,time,again;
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
        // 回访时，焦外远处的窗一直亮着。草叶只随风偏过很小的角度。
        vec2 q=p-vec2(.225,-.037);
        float pane=(1.-smoothstep(.01,.022,abs(q.x)))*(1.-smoothstep(.014,.026,abs(q.y)));
        c+=again*vec3(1.,.51,.11)*(pane+.71*exp(-25.*length(q)));
        for(int i=0;i<16;i++){
          float f=float(i), h=hash(vec2(f,16.));
          float y=p.y+.52+.16*h;
          float blade=p.x-.129*f+1.+y*(.83*h-.42)+y*y*.21*sin(f+time+again);
          float m=(1.-smoothstep(.003,.039,abs(blade)))*(1.-smoothstep(.18,.28+.17*h,y));
          c=mix(c,vec3(.045,.13,.048)*(.44+h),m*.61);
        }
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
    lower.visible=group.visible=t<4.4;
    head.rotation.z=.042*Math.sin(2*t)+(returning ? .084 : 0);
    backdrop.visible=t<4.43;
    backdrop.material.uniforms.amount.value=1-smooth(2.48,4.43,t);
    backdrop.material.uniforms.time.value=t;
    backdrop.material.uniforms.again.value=returning ? 1 : 0;
    lower.material.opacity=backdrop.material.uniforms.amount.value;
    stem.material.opacity=lower.material.opacity;
    scatter.value.set(t-2.21,gesture,heading);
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
    return !release && free[0].tuft.visible;
  }
  move.wind=(strength=0,dir=1)=>{
    gesture=T.MathUtils.clamp(strength,0,1);
    heading=dir;
  };
  move.group=group;
  move.seed=seed;
  return move;
}
