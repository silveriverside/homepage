// 在画布里合成转场，让嵌入页、离线文件、逐帧输出有相同的遮挡关系。
// 只在镜头交接的极短区间画全屏三角形，不需要额外的离屏颜色缓冲。
import * as T from 'three';

export function iris(renderer,camera) {
  const scene=new T.Scene();
  const uniforms={
    ratio:{value:1},phase:{value:0},style:{value:0},
    hue:{value:new T.Color(0x1e1721)},gold:{value:0},red:{value:0},tilt:{value:0}
  };
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float ratio,phase,style,red,gold,tilt;
    uniform vec3 hue;
    void main(){
      vec2 u=p*vec2(ratio,1.);
      float a=atan(u.y,u.x+.00001);
      float r=length(u)/length(vec2(ratio,1.));
      float edge=mod(a+.392699, .785398)-.392699;
      float q=r*cos(edge);
      float coverage=phase*1.38-.19;
      float blade=smoothstep(.86-coverage,1.19-coverage,q);
      float feather=exp(-84.*abs(q-1.027+coverage))*(1.-phase);
      vec3 tint=hue+feather*vec3(.51,.31,.15);
      if(style>.5) {
        float glare=smoothstep(.0,.89,phase*1.79-.63*r);
        float f=clamp(phase*1.84-.84*r,0.,1.);
        float trace=(r+.08*sin(5.*a+3.*r)+.016*sin(18.*a))*5.;
        float flare=.16*exp(-pow(abs(trace-3.4*phase),2.)*3.);
        tint=vec3(1.,1.-red*.985,1.-red*.994);
        tint+=vec3(1.,.89,.65)*(flare+.103*f)*(1.-red)*gold;
        blade=glare;
      }
      gl_FragColor=vec4(tint,blade);
      #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const draw=(amount,color=0x171522,red=-1)=>{
    if(amount<=0) return;
    uniforms.phase.value=Math.min(1,amount);
    uniforms.hue.value.set(color);
    uniforms.ratio.value=camera.aspect;
    uniforms.red.value=Math.max(0,red);
    uniforms.style.value=red>=0?1:0;
    uniforms.gold.value=red>=0?1:0;
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    renderer.render(scene,camera);
    renderer.autoClear=clear;
  };
  draw.dispose=()=>{mesh.geometry.dispose();mat.dispose();};
  return draw;
}
