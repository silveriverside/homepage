// 纸上的圈、两枚物镜、放映的太阳，依次借下一间屋子的第一个机位。
// 只在交接时取景一次。新的相机没有走钟，进门那一帧与里面看到的相同。
import * as T from 'three';
import { V } from '../../lib/geometry.js';

export function project(camera,center,radius){
  const p=center.clone().project(camera);
  const q=center.clone().add(V(radius,0,0)).project(camera);
  p.z=Math.abs(q.x-p.x)*camera.aspect;
  p.x*=camera.aspect;
  return p;
}

export function splice(ctx) {
  const {renderer,camera}=ctx,eye=camera.clone();
  const picture=new T.Scene();
  const uniform={
    plate:{value:null}, ratio:{value:1}, phase:{value:0}, pair:{value:0},
    from:{value:[V(),V()]}, to:{value:[V(),V()]}
  };
  const surface=new T.ShaderMaterial({
    depthWrite:false,depthTest:false,transparent:true,uniforms:uniform,
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
    fragmentShader:`varying vec2 p;
      uniform float ratio,pair,phase;
      uniform sampler2D plate;
      uniform vec3 from[2],to[2];
      void main(){
        vec2 span=vec2(ratio,1.);
        vec2 pos=p*span;
        float k=smoothstep(.263,.935,phase);
        // 两卷胶片共享相似变换。分别拉伸圆心连线附近的点会把圆孔挤扁。
        vec3 left=mix(from[0],to[0],k);
        vec3 right=mix(from[1],to[1],k);
        float r0=length(pos-left.xy);
        float r1=length(pos-right.xy);
        float closeUp=smoothstep(.0,.41,phase);
        float wide=smoothstep(.405,.989,phase);
        float range=length(span)*2.1;
        float rad0=left.z*(.195+.805*closeUp);
        float rad1=right.z*(.195+.805*closeUp);
        float d0=r0-mix(rad0,range,wide);
        float d1=r1-mix(rad1,range,wide);
        float d=min(d0,d1);
        float soft=.007+.026*phase+.061*wide;
        float alpha=smoothstep(.012,.247,phase)*(1.-smoothstep(-soft,soft,d));
        vec2 local=pos-left.xy;
        vec2 uv;
        if(pair>.5){
          vec2 base=right.xy-left.xy;
          vec2 finish=to[1].xy-to[0].xy;
          vec2 c=vec2(dot(finish,base),dot(finish,vec2(-base.y,base.x)))/max(.001,dot(base,base));
          uv=to[0].xy+mat2(c.x,c.y,-c.y,c.x)*local;
          if(r1<r0)local=pos-right.xy;
        } else {
          float scale=to[0].z/max(.001,left.z);
          uv=to[0].xy+local*mix(scale,1.,smoothstep(.392,.77,phase));
        }
        // 越过镜片边缘时，青红色的两次反射稍有错位。
        vec2 ray=local/(.02+length(local));
        float edge=exp(-22.*abs(d))*(1.-wide);
        uv=.5+.5*uv/span;
        vec2 delta=ray*.008*edge/span;
        vec3 c=texture2D(plate,uv).rgb;
        c.r=texture2D(plate,uv+delta).r;
        c.b=texture2D(plate,uv-delta).b;
        float rim=exp(-196.*abs(d))+.12*edge;
        float flash=(.131-.063*pair)*sin(phase*3.14159)*(1.-wide)*exp(-4.3*min(r0,r1));
        c+=vec3(1.,.56,.21)*(rim+flash);
        gl_FragColor=vec4(c,alpha);
        #include <colorspace_fragment>
      }`
  });
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),surface);
  screen.frustumCulled=false;picture.add(screen);
  const size=new T.Vector2();
  let slide,shot=-1;
  function release(){
    if(!slide)return;
    slide.dispose();slide=null;shot=-1;
    uniform.plate.value=null;
  }
  const draw=(which,phase,from,capture)=>{
    if(phase<=0){release();return;}
    renderer.getDrawingBufferSize(size);
    if(shot!==which||!slide||slide.width!==size.x||slide.height!==size.y){
      release();
      slide=new T.WebGLRenderTarget(size.x,size.y,{
        colorSpace:T.SRGBColorSpace,samples:ctx.quality.tier==='low'?0:2
      });
      eye.copy(camera);
      const prior=renderer.getRenderTarget(),shadow=renderer.shadowMap.enabled;
      try {
        renderer.shadowMap.enabled=false;
        renderer.setRenderTarget(slide);
        const at=capture(eye);
        uniform.to.value=[at[0],at[1]??at[0]];
        uniform.plate.value=slide.texture;
        shot=which;
      } finally {
        renderer.setRenderTarget(prior);
        renderer.shadowMap.enabled=shadow;
      }
    }
    uniform.phase.value=phase;
    uniform.pair.value=Number(from.length===2);
    uniform.ratio.value=camera.aspect;
    uniform.from.value=[from[0],from[1]??from[0]];
    const auto=renderer.autoClear;
    renderer.autoClear=false;
    try {renderer.render(picture,camera);}
    finally {renderer.autoClear=auto;}
  };
  draw.active=()=>shot>=0;
  draw.release=release;
  draw.dispose=()=>{release();surface.dispose();screen.geometry.dispose();};
  return draw;
}
