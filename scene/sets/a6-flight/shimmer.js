// 两次近看同一片瓦。底片从 3D 场景取，保留线性色；微距层已经经过 01 的调色。
import * as T from 'three';

export function shimmer(ctx){
  const {renderer}=ctx;
  const size=new T.Vector2(),quad=new T.Scene(),camera=new T.Camera();
  const back=new T.WebGLRenderTarget(2,2);
  const u={
    a:{value:null},b:{value:null},linearA:{value:true},linearB:{value:false},
    phase:{value:0},ratio:{value:1},edge:{value:0},centre:{value:new T.Vector2(.5,.5)}
  };
  const material=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms:u,
    vertexShader:`varying vec2 p;void main(){p=.5+.5*position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      varying vec2 p;
      uniform sampler2D a,b;
      uniform bool linearA,linearB;
      uniform float phase,ratio,edge;
      uniform vec2 centre;
      vec3 readFrame(sampler2D src,vec2 v,bool linear){
        vec3 c=texture2D(src,v).rgb;
        return linear?c:mix(pow((c+.055)/1.055,vec3(2.4)),c/12.92,lessThanEqual(c,vec3(.04045)));
      }
      void main(){
        vec2 d=(p-centre)*vec2(ratio,1.);
        float r=length(d)/length(vec2(ratio,1.));
        float stroke=sin(d.x*18.+d.y*7.3+sin(d.y*8.))*sin(5.7*d.y+.91);
        float f=phase*1.57-.36-r*.67+.031*stroke;
        float mixBy=smoothstep(-.27,.39,f);
        float band=exp(-48.*f*f)*smoothstep(.0,.1,phase)*(1.-smoothstep(.86,1.,phase));
        vec2 bend=d*(.017*band*edge)/vec2(ratio,1.);
        vec3 near=readFrame(a,p+bend,linearA);
        vec3 far=readFrame(b,p-bend,linearB);
        vec3 c=mix(near,far,mixBy)+band*vec3(.111,.09,.062)*edge;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);
  mesh.frustumCulled=false;
  quad.add(mesh);
  function store(scene=ctx.scene,eye=ctx.camera,target=back){
    renderer.getDrawingBufferSize(size);
    if(target.width!==size.x||target.height!==size.y)target.setSize(size.x,size.y);
    const prior=renderer.getRenderTarget();
    try{
      renderer.setRenderTarget(target);
      renderer.render(scene,eye);
    }finally{renderer.setRenderTarget(prior);}
    return target.texture;
  }
  function blend(a,b,t,la=true,lb=false,energy=1,x=.5,y=.5){
    u.a.value=a;u.b.value=b;
    u.phase.value=t;u.ratio.value=ctx.camera.aspect;u.edge.value=energy*ctx.motion;
    u.linearA.value=la;u.linearB.value=lb;u.centre.value.set(x,y);
    renderer.render(quad,camera);
  }
  return {store,blend,quad,
    dispose(){back.dispose();u.a.value=u.b.value=null;mesh.geometry.dispose();material.dispose();}
  };
}
