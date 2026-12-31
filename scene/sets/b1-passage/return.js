// 花心对位，风从谷口掠过花田，左侧的家隐去之后远窗才亮。
import * as T from 'three';

export function returnLight(renderer,camera) {
  const size=renderer.getDrawingBufferSize(new T.Vector2());
  const frame=new T.WebGLRenderTarget(size.x,size.y,{samples:2});
  const screen=new T.Scene();
  const material=new T.ShaderMaterial({
    uniforms:{image:{value:frame.texture},amount:{value:1}},
    depthTest:false,depthWrite:false,transparent:true,
    vertexShader:`varying vec2 uvScreen;
    void main(){uvScreen=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 uvScreen;
    uniform sampler2D image;uniform float amount;
    void main(){
      vec3 c=texture2D(image,uvScreen).rgb;
      float f=uvScreen.x+.26*(1.-uvScreen.y)+.032*sin(7.*uvScreen.y+.5);
      float wind=f+.016*sin(44.*f+.31*sin(139.*f)+7.*uvScreen.y)+.009*sin(81.*uvScreen.y+f*7.);
      float a=smoothstep(-.154,.154,wind-mix(1.48,-.21,amount));
      gl_FragColor=vec4(c,a);
      #include <colorspace_fragment>
    }`
  });
  const plane=new T.Mesh(new T.PlaneGeometry(2,2),material);
  plane.frustumCulled=false;
  screen.add(plane);
  return {
    take(scene) {
      renderer.getDrawingBufferSize(size);
      frame.setSize(size.x,size.y);
      const save=renderer.getRenderTarget();
      renderer.setRenderTarget(frame);
      try {renderer.render(scene,camera);}
      finally {renderer.setRenderTarget(save);}
    },
    mix(amount) {
      const clear=renderer.autoClear;
      material.uniforms.amount.value=amount;
      renderer.autoClear=false;
      try {renderer.render(screen,camera);}
      finally {renderer.autoClear=clear;}
    },
    dispose() {material.dispose();frame.dispose();plane.geometry.dispose();}
  };
}
