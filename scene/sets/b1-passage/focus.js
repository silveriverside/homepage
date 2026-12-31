// 近焦时先把背景画到带深度的底片，按视距取弥散圆。恢复深度再画绒丝，
// 避免透明的细线因为后面的天空很远而跟着山谷一起模糊。
import * as T from 'three';
import { rehearse } from '../../shell/backstage.js';

export function lens(renderer,camera,lite) {
  const tape=new T.WebGLRenderTarget(1,1,{depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  const front=new T.Scene(),screen=new T.Scene(),dimensions=new T.Vector2();
  const focal={
    image:{value:tape.texture},depth:{value:tape.depthTexture},
    viewport:{value:dimensions},focus:{value:1},plane:{value:new T.Vector2()},amount:{value:0}
  };
  const shader=new T.ShaderMaterial({
    uniforms:focal,depthFunc:T.AlwaysDepth,depthTest:true,depthWrite:true,
    defines:{TAPS:lite?13:27},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D image,depth;
      uniform vec2 plane,viewport;
      uniform float focus,amount;
      float z(float d){return plane.x*plane.y/(plane.y-d*(plane.y-plane.x));}
      void main(){
        float depthHere=texture2D(depth,p).r;
        float distanceHere=z(depthHere);
        float confusion=clamp(1.-focus/distanceHere,-1.34,1.);
        float radius=amount*smoothstep(.067,.69,abs(confusion));
        vec3 sum=texture2D(image,p).rgb;
        float total=1.;
        if(radius>.42){
          vec2 v=vec2(.0,1.);
          vec2 spread=radius/viewport;
          for(int i=0;i<TAPS;i++){
            v=mat2(-.737369,.67549,-.67549,-.737369)*v;
            vec2 q=p+v*spread*sqrt((float(i)+.5)/float(TAPS));
            vec3 colour=texture2D(image,q).rgb;
            float dz=z(texture2D(depth,q).r);
            float weight=.25+.75*smoothstep(.0,.23,abs(1.-focus/dz));
            weight*=.71+.58*max(colour.r,max(colour.g,colour.b));
            sum+=weight*colour;total+=weight;
          }
        }
        vec3 c=sum/total;
        gl_FragColor=vec4(c,1.);
        gl_FragDepth=depthHere;
        #include <colorspace_fragment>
      }`
  });
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),shader);
  plane.frustumCulled=false;screen.add(plane);
  let active=false;
  const objects=[];
  function track(o) {
    if(o.isLight) front.add(o.clone());
    else objects.push(o);
  }
  function focusLayer(scene,overlay) {
    if(overlay===active)return;
    active=overlay;
    // 同一世界坐标的主体在第二遍绘制。跳帧也要把主体还给原场景。
    for(const o of objects)(active?front:scene).add(o);
  }
  function draw(scene,amount,distance) {
    const overlay=amount>.024;
    focusLayer(scene,overlay);
    if(!active) {
      renderer.render(scene,camera);
      return;
    }
    const saved=renderer.getRenderTarget(),clear=renderer.autoClear;
    renderer.getDrawingBufferSize(dimensions);
    tape.setSize(dimensions.x,dimensions.y);
    focal.plane.value.set(camera.near,camera.far);
    focal.focus.value=distance;
    focal.amount.value=Math.min(10.5,dimensions.y*.0129)*amount;
    try {
      renderer.setRenderTarget(tape);
      renderer.render(scene,camera);
      renderer.setRenderTarget(saved);
      renderer.render(screen,camera);
      renderer.autoClear=false;
      renderer.render(front,camera);
    } finally {
      renderer.setRenderTarget(saved);renderer.autoClear=clear;
    }
  }
  function prepare(ctx,scene,plant){
    rehearse(ctx,scene,scene,{target:tape,shadow:false});
    rehearse(ctx,plant,front,{shadow:false});
    rehearse(ctx,screen);
  }
  return {prepare,track,draw,restore:scene=>focusLayer(scene,false),dispose(){tape.dispose();plane.geometry.dispose();shader.dispose();}};
}
