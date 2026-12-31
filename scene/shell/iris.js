// 在画布里合成转场，让嵌入页、离线文件、逐帧输出有相同的遮挡关系。
// 只在镜头交接的极短区间画全屏三角形，不需要额外的离屏颜色缓冲。
import * as T from 'three';

export function iris(renderer,camera) {
  const scene=new T.Scene();
  const uniforms={
    ratio:{value:1},phase:{value:0},style:{value:0},
    hue:{value:new T.Color(0x1e1721)},cuts:{value:Array.from({length:4},()=>new T.Vector3())},red:{value:0}
  };
  const mat=new T.ShaderMaterial({
    uniforms,transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float ratio,phase,style,red;
    uniform vec3 cuts[4];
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
        // 亮线从门向周围推开，保留两侧门扇的轮廓直到进光。
        float glare=smoothstep(.0,.97,phase*1.77-.67*r);
        float ring=length(u-vec2(.01,.083));
        float caustic=abs(ring-(.23+phase*.95));
        vec3 lit=vec3(1.,.976,.816)+vec3(.046,.043,.203)*smoothstep(.07,.93,phase);
        lit+=vec3(.0,.113,.25)*exp(-16.*caustic);
        tint=lit;
        blade=glare;
        if(style>1.5){
          float ridge=0.,area=0.,line=0.;
          for(int i=0;i<4;i++){
            vec3 tip=cuts[i];
            vec2 uv=u-tip.xy;
            vec2 dir=normalize(vec2(tip.z,1.));
            float h=-dot(uv,dir);
            float d=abs(dot(uv,vec2(dir.y,-dir.x))+.035*h*h);
            float w=clamp(h*.094,0.,.138)+.014;
            float stroke=smoothstep(-.06,.19,h);
            float edge=smoothstep(-.031,.01,w-d)*stroke;
            line=max(line,exp(-47.*d)*stroke);
            ridge=max(ridge,exp(-36.*abs(d-w))*stroke);
            area=max(area,edge);
          }
          float slash=smoothstep(.019,.251,phase);
          float gradient=dot(u,normalize(vec2(.42,1.)))/length(vec2(ratio,1.));
          float relief=.024*sin(14.*gradient+1.9*area)+.014*cos(63.*gradient);
          float sweep=smoothstep(.0,1.,phase*2.39-.824-.551*gradient+.18*area);
          blade=max(sweep,slash*(.61*area+.48*ridge+.29*line));
          // 越过爪尖以后整张画布始终不透明。亮处先沿最后的刃口透出，再向外漫。
          blade=clamp(blade,0.,1.);
          float cover=smoothstep(.86,.993,phase);
          blade=mix(blade,1.,cover);
          float bloom=1.-red;
          vec3 lacquer=vec3(.879+.136*area+.079*line-.151*gradient+relief,
             .012+.018*ridge+.011*area,.02+.027*ridge+.016*area);
          float lead=(1.56*bloom+.061*line+.149*area-.113*gradient-.057*r);
          float glint=smoothstep(.102,.873,lead);
          float core=exp(-134.*abs(lead-.32));
          float ember=exp(-13.9*abs(ring-1.913*bloom))*.212*smoothstep(.03,.315,bloom);
          vec3 copper=vec3(.997,.892,.762)+core*vec3(1.,.489,.289);
          tint=mix(lacquer,copper,glint);
          tint.gb+=vec2(.41,.53)*ember;
          tint=mix(tint,vec3(1.),smoothstep(.49,.96,bloom));
        }
      }
      gl_FragColor=vec4(tint,blade);
      #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),mat);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const draw=(amount,color=0x171522,red=-1,cuts=null)=>{
    if(amount<=0) return;
    uniforms.phase.value=Math.min(1,amount);
    uniforms.hue.value.set(color);
    uniforms.ratio.value=camera.aspect;
    uniforms.red.value=Math.max(0,red);
    uniforms.style.value=cuts?2:red>=0?1:0;
    if(cuts)uniforms.cuts.value=cuts;
    const clear=renderer.autoClear;
    renderer.autoClear=false;
    renderer.render(scene,camera);
    renderer.autoClear=clear;
  };
  draw.dispose=()=>{mesh.geometry.dispose();mat.dispose();};
  return draw;
}
