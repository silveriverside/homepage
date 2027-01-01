// 微距段专用。来源 assets/01-scales/index.html 的后期光路。
// 一个景深附件、五层柔光、28 点弥散圆与色差。单独使用时可直接画到屏幕，
// 进入鱼身或复眼时返回已经过调色的画面，避免套用第二遍曲线。
import * as T from 'three';
import { rehearse } from '../../shell/backstage.js';

const vertexShader=`precision highp float;in vec3 position;
out vec2 v_uv;
void main(){v_uv=.5+.5*position.xy;gl_Position=vec4(position.xy,0.,1.);}`;
const prefilter=`precision highp float;
in vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_texel; out vec4 o;
void main(){
  vec3 c = texture(u_tex, v_uv + u_texel*vec2(-0.5,-0.5)).rgb + texture(u_tex, v_uv + u_texel*vec2(0.5,-0.5)).rgb
         + texture(u_tex, v_uv + u_texel*vec2(-0.5,0.5)).rgb + texture(u_tex, v_uv + u_texel*vec2(0.5,0.5)).rgb;
  c *= 0.25;
  float br = max(c.r, max(c.g, c.b));
  float knee = 0.4, thr = 0.85;
  float soft = clamp(br - thr + knee, 0.0, 2.0*knee);
  soft = soft*soft/(4.0*knee + 1e-4);
  o = vec4(c*max(soft, br - thr)/max(br, 1e-4), 1.0);
}`;
const down=`precision highp float;
in vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_texel; out vec4 o;
void main(){
  vec3 c = texture(u_tex, v_uv).rgb*4.0;
  c += texture(u_tex, v_uv + u_texel*vec2(-1.,-1.)).rgb + texture(u_tex, v_uv + u_texel*vec2(1.,-1.)).rgb
     + texture(u_tex, v_uv + u_texel*vec2(-1.,1.)).rgb  + texture(u_tex, v_uv + u_texel*vec2(1.,1.)).rgb;
  o = vec4(c/8.0, 1.0);
}`;
const up=`precision highp float;
in vec2 v_uv; uniform sampler2D u_tex; uniform vec2 u_texel; out vec4 o;
void main(){
  vec2 t = u_texel;
  vec3 c = texture(u_tex, v_uv + t*vec2(-1.,-1.)).rgb + texture(u_tex, v_uv + t*vec2(1.,-1.)).rgb
         + texture(u_tex, v_uv + t*vec2(-1.,1.)).rgb  + texture(u_tex, v_uv + t*vec2(1.,1.)).rgb;
  c += 2.0*(texture(u_tex, v_uv + t*vec2(-2.,0.)).rgb + texture(u_tex, v_uv + t*vec2(2.,0.)).rgb
           + texture(u_tex, v_uv + t*vec2(0.,-2.)).rgb + texture(u_tex, v_uv + t*vec2(0.,2.)).rgb);
  c += 4.0*texture(u_tex, v_uv).rgb;
  o = vec4(c/16.0, 1.0);
}`;
const composite=`precision highp float;
in vec2 v_uv;
uniform sampler2D u_scene; uniform sampler2D u_bloom; uniform sampler2D u_aux;
uniform float u_aspect; uniform float u_bloomAmt; uniform float u_sat;
uniform vec2 u_texel; uniform float u_maxCoc;
out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
void main(){
  // 微距景深：按弥散圆做圆盘采样；只收集「自身也够糊」的样本，避免清晰物体渗进虚化区
  float coc0 = abs(texture(u_aux, v_uv).r);
  float rad = coc0*u_maxCoc;
  vec4 acc = texture(u_scene, v_uv);
  float wsum = 1.0;
  if (rad > 0.6) {
    for (int i=0;i<28;i++){
      float fi = float(i);
      float a = fi*2.39996323, rr = sqrt((fi + 0.5)/28.0);
      vec2 off = vec2(cos(a), sin(a))*rr*rad*u_texel;
      float cs = abs(texture(u_aux, v_uv + off).r);
      float cover = clamp(cs*u_maxCoc - rr*rad + 1.0, 0.0, 1.0);
      acc += texture(u_scene, v_uv + off)*cover;
      wsum += cover;
    }
  }
  vec4 s = acc/wsum;
  vec3 c = s.rgb + texture(u_bloom, v_uv).rgb*u_bloomAmt;      // 柔光扩散
  vec2 p = (v_uv - 0.5)*vec2(u_aspect, 1.0);
  float r = length(p);
  vec3 bg = mix(vec3(0.026,0.030,0.052), vec3(0.004,0.005,0.010), smoothstep(0.05, 0.95, r));
  bg += vec3(0.014,0.024,0.046)*exp(-r*r*4.0);
  c += bg*(1.0 - s.a);
  c = aces(c*1.05);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, u_sat), 0.0);
  o = vec4(pow(c, vec3(1.0/2.2)), 1.0);
}`;
const final=`precision highp float;
in vec2 v_uv;
uniform sampler2D u_tex; uniform float u_aspect; uniform float u_time; uniform float u_light;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
void main(){
  vec2 d = v_uv - 0.5;
  float r2 = dot(d, d);
  vec2 ca = d*r2*0.014;                                   // 镜头色差：越靠边缘越明显
  vec3 c;
  c.r = texture(u_tex, v_uv + ca).r;
  c.g = texture(u_tex, v_uv).g;
  c.b = texture(u_tex, v_uv - ca).b;
  // 调色：暗部偏冷、亮部偏暖，轻微 S 曲线，暗部略微抬起
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(c, c*vec3(0.93, 0.98, 1.09), (1.0 - smoothstep(0.0, 0.5, l))*0.55);
  c = mix(c, c*vec3(1.05, 1.00, 0.94), smoothstep(0.5, 1.0, l)*0.5);
  c = mix(c, c*c*(3.0 - 2.0*c), 0.30);
  c = c*0.985 + 0.012;
  float r = length(d*vec2(u_aspect, 1.0));
  c *= 1.0 - 0.45*smoothstep(0.35, 1.05, r);              // 暗角
  float g = hash(floor(gl_FragCoord.xy*0.5) + fract(u_time)*91.7) - 0.5;
  c += g*0.02*(1.0 - 0.5*l);                              // 颗粒
  o = vec4(mix(vec3(.019,.036,.052),c,u_light), 1.0);
}`;

// 等待驱动返回支持的采样数会清空命令队列，避免留到用户点瓦片时询问。
const buffers=new WeakMap();
export function profile(ctx) {
  if(buffers.has(ctx.renderer))return buffers.get(ctx.renderer);
  const {renderer}=ctx;
  const gl=renderer.getContext();
  const hdr=renderer.extensions.has('EXT_color_buffer_float');
  const type=hdr?T.HalfFloatType:T.UnsignedByteType;
  const options=ctx.quality.detail?[]:gl.getInternalformatParameter(gl.RENDERBUFFER,hdr?gl.RGBA16F:gl.RGBA8,gl.SAMPLES);
  const samples=ctx.quality.detail?0:(Array.from(options??[]).find(n=>n<=4)??0);
  const result={hdr,type,samples};
  buffers.set(renderer,result);
  return result;
}

export function optics(ctx) {
  const {renderer}=ctx;
  const {hdr,type,samples}=profile(ctx);
  const scene=new T.WebGLRenderTarget(2,2,{type,count:2,samples,resolveDepthBuffer:false});
  const mips=Array.from({length:5},()=>new T.WebGLRenderTarget(2,2,{depthBuffer:false,type}));
  const ldr=new T.WebGLRenderTarget(2,2,{depthBuffer:false});
  const output=new T.WebGLRenderTarget(2,2,{depthBuffer:false});
  const size=new T.Vector2(),black=new T.Color();
  const film=new T.Scene(),eye=new T.Camera();
  const tri=new T.BufferGeometry();
  tri.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0, 3,-1,0, -1,3,0],3));
  const setup=fragmentShader=>{
    const uniforms={
      u_scene:{value:scene.textures[0]},u_aux:{value:scene.textures[1]},u_bloom:{value:mips[0].texture},
      u_tex:{value:null},u_texel:{value:new T.Vector2()},
      u_light:{value:1},u_aspect:{value:1},u_maxCoc:{value:0},u_bloomAmt:{value:.48},u_sat:{value:1.08},u_time:{value:0}
    };
    const mat=new T.RawShaderMaterial({
      glslVersion:T.GLSL3,uniforms,vertexShader,fragmentShader,depthWrite:false,depthTest:false,
      transparent:fragmentShader===up,blending:fragmentShader===up?T.CustomBlending:T.NoBlending,
      blendSrc:T.OneFactor,blendDst:T.OneFactor
    });
    return mat;
  };
  const materials=[prefilter,down,up,composite,final].map(setup);
  const p=new T.Mesh(tri,materials[0]);
  p.frustumCulled=false;film.add(p);
  function resize(){
    renderer.getDrawingBufferSize(size);
    const w=Math.max(2,size.x),h=Math.max(2,size.y);
    if(scene.width===w && scene.height===h)return;
    scene.setSize(w,h);ldr.setSize(w,h);
    mips.forEach((m,i)=>m.setSize(Math.max(2,w>>(i+1)),Math.max(2,h>>(i+1))));
    for(const k of [3,4])materials[k].uniforms.u_aspect.value=w/h;
  }
  function pass(index,src,target){
    p.material=materials[index];
    const u=p.material.uniforms;
    u.u_texel.value.set(1/src.width,1/src.height);
    u.u_tex.value=src.texture;
    renderer.setRenderTarget(target);
    renderer.render(film,eye);
  }
  function expose(layer,camera,time,direct=false,depth=1,light=1){
    resize();
    const saved=renderer.getRenderTarget(),clear=renderer.autoClear,alpha=renderer.getClearAlpha();
    renderer.getClearColor(black);
    try{
      renderer.setClearColor(0,0);
      renderer.autoClear=false;
      renderer.setRenderTarget(scene);
      renderer.clear();
      renderer.render(layer,camera);
      pass(0,scene,mips[0]);
      for(let i=1;i<5;i++)pass(1,mips[i-1],mips[i]);
      for(let i=4;i>0;i--)pass(2,mips[i],mips[i-1]);
      materials[3].uniforms.u_maxCoc.value=.012*scene.height*depth;
      pass(3,scene,ldr);
      materials[4].uniforms.u_time.value=time;
      materials[4].uniforms.u_light.value=light;
      if(!direct)output.setSize(scene.width,scene.height);
      pass(4,ldr,direct?saved:output);
      return output.texture;
    } finally{
      renderer.autoClear=clear;
      renderer.setClearColor(black,alpha);
      renderer.setRenderTarget(saved);
    }
  }
  return {expose,scene,hdr,samples,
    *warm(){
      const ready=[];
      for(const m of materials){
        if(!ctx.warming)return;
        p.material=m;
        ready.push(rehearse(ctx,film,film,{target:ldr}));
        yield;
      }
      if(!ctx.warming)return;
      // 真实的输出目标在第一次绘制时才分配，不把屏幕大小的显存借给没有进梦的访客。
      for(const [i,source,dest]of [[0,scene,mips[0]],[1,mips[0],mips[1]],[2,mips[1],mips[0]],[3,scene,ldr],[4,ldr,output]]){
        if(!ctx.warming)return;
        while(ctx.warming&&ready[i]&&!ready[i]())yield;
        if(!ctx.warming)return;
        const prior=renderer.getRenderTarget();
        try{
          pass(i,source,dest);
        }finally{renderer.setRenderTarget(prior);}
        yield;
      }
    },
    dispose(){
      for(const t of [scene,ldr,output,...mips])t.dispose();
      for(const m of materials)m.dispose();
      tri.dispose();
    }
  };
}

// 部分驱动在第一条真实绘制指令里才准备顶点布局、上传网格、确定多附件输出。
// 只在空闲帧中把每种材质画到几像素的底片上。使用原网格和材质，但不触碰原物件的父节点和相机。
export function* warmLayers(ctx,scope,view,frame){
  if(!ctx.warming)return;
  const {renderer}=ctx;
  const single=new T.Scene();
  const list=[],memo=new Set();
  scope.traverse(child=>{
    if(!child.isMesh||Array.isArray(child.material)||child.isInstancedMesh||memo.has(child.material))return;
    memo.add(child.material);
    const mesh=new T.Mesh(child.geometry,child.material);
    mesh.frustumCulled=false;
    mesh.matrixAutoUpdate=false;
    list.push(mesh);
  });
  // 不在生成器跨帧暂停时持有渲染器状态或额外的帧缓存。
  // 每批前让上一组命令出队。驱动仍忙时不在主线程请求编译日志。
  const gl=renderer.getContext();
  for(const mesh of list){
    if(!ctx.warming)return;
    const g=mesh.geometry;
    const {start,count}=g.drawRange;
    const instances=g.instanceCount;
    const previous=renderer.getRenderTarget();
    const target=new T.WebGLRenderTarget(3,3,{
      type:frame.texture.type,count:frame.textures.length,samples:frame.samples,resolveDepthBuffer:false
    });
    let fence;
    try{
      if(g.isInstancedBufferGeometry)g.instanceCount=1;
      g.setDrawRange(start,Math.min(count,12));
      single.add(mesh);
      renderer.setRenderTarget(target);
      renderer.render(single,view);
      fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
    }finally{
      renderer.setRenderTarget(previous);
      if(g.isInstancedBufferGeometry)g.instanceCount=instances;
      g.setDrawRange(start,count);
      single.remove(mesh);
      target.dispose();
    }
    try{
      yield;
      while(fence&&ctx.warming&&gl.clientWaitSync(fence,0,0)===gl.TIMEOUT_EXPIRED)yield;
    }finally{if(fence)gl.deleteSync(fence);}
  }
}
