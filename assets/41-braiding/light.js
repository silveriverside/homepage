// 头发用沿丝向的两层高光。法线控制漫反射与背光，丝向控制高光带。
(function(W,T){
'use strict'
const vertexShader=`
varying vec2 st;
varying vec3 P,N,T;
varying vec4 S;
attribute vec3 flow;
uniform mat4 sun;
void main(){
  P=(modelMatrix*vec4(position,1.)).xyz;
  N=normalize(mat3(modelMatrix)*normal);
  T=normalize(mat3(modelMatrix)*flow);
  st=uv;
  S=sun*vec4(P,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
const fragmentShader=`
uniform vec3 pigment;
uniform vec3 eye;
uniform float kind,freq,accent;
uniform sampler2D shade;
varying vec2 st;
varying vec4 S;
varying vec3 P,N,T;
float hash(float n){return fract(sin(mod(n,4000.)*127.1)*43758.545);}
float noise(float x){
  float j=floor(x),t=fract(x);
  return mix(hash(j),hash(j+1.),smoothstep(0.,1.,t));
}
float shadow(float nl){
  vec3 uv=S.xyz*.5+.5;
  float sum=0.;
  float a=2.4;
  for(int i=0;i<10;i++){
    float r=(float(i)+.5)/10.;
    vec2 u=uv.xy+vec2(cos(a),sin(a))*r*.0028;
    float d=texture2D(shade,u).x;
    sum+=smoothstep(.0009,.0034,uv.z-d-(1.-nl)*.0018);
    a+=2.4;
  }
  return 1.-.076*sum;
}
float glow(vec3 t,vec3 h,float shift,float w){
  float d=dot(t,h)-shift;
  return exp(-w*d*d);
}
void main(){
  vec3 e=normalize(eye),l=normalize(vec3(-.52,.67,.72));
  vec3 n=normalize(N);if(dot(n,e)<0.)n=-n;
  vec3 h=normalize(l+e);
  float nl=max(0.,dot(n,l)),nv=max(0.,dot(n,e)),rim=pow(1.-nv,3.);
  float vis=shadow(nl);
  vec3 c=pigment;
  float grain=hash(gl_FragCoord.y+gl_FragCoord.x*21.2)-.5;
  if(kind<1.5){
    vec3 t=normalize(T);
    float a=st.x*freq,b=st.y;
    float id=a+.63*sin(11.*b+a*.091)+.31*sin(24.*b+a*.24);
    float m=noise(id*.13),s=noise(id*1.92),r=noise(id*.047+8.);
    float fiber=(m-.5)*.46+(r-.5)*.29+(s-.5)*.33+(noise(id*5.13)-.5)*.108;
    vec3 lightB=normalize(vec3(.84,.51,.1));
    float cut=dot(n,t);
    t=normalize(t+n*(.075*fiber-.58*cut+.032*sin(a*1.32)+.049*(m-.5)));
    float f1=glow(t,h,.075,43.)*.63+glow(t,h,-.12,12.)*.5;
    float f2=glow(t,normalize(lightB+e),-.13,25.);
    float silk=clamp(.72+fiber*.96,.16,1.56);
    float anis=pow(max(.001,1.-pow(abs(dot(t,l)),2.)),.55);
    c*=mix(.52,.91,anis)*(.61+.49*nl+.17*nv)*(.58+vis*.42)*(.99+fiber);
    c+=vis*silk*f1*vec3(.41,.354,.313)*(.27+.73*nl);
    c+=silk*f2*vec3(.398,.281,.205)*max(.0,dot(n,lightB))*.86;
    c+=vec3(.32,.185,.094)*rim*(.43+vis)*silk;
    c+=vec3(.105,.053,.024)*smoothstep(.80,.98,s)*silk;
    c=mix(c,c+vec3(.27,.175,.074)*(.68+rim),accent);
    if(kind>.5)c=c*1.13+vec3(.038,.024,.01);
  }else if(kind<2.5){
    c*=vec3(.63,.53,.54)+vis*(.18+.33*nl);
    c+=vec3(.068,.041,.031)*rim+grain*.019;
  }else if(kind<3.5){
    vec2 q=st*vec2(86.,122.);
    float silk=pow(max(0.,dot(n,h)),22.);
    float stitch=.003*(sin(6.28*q.x)+sin(6.28*q.y))+.041*grain;
    c*=.53+.52*nl*vis+.2*nv;
    c+=vec3(.1,.15,.14)*silk*vis+vec3(.11,.136,.128)*rim+stitch;
  }else{
    float spec=pow(max(0.,dot(h,n)),46.);
    c*=.54+.29*vis+.29*nl;
    c+=vis*vec3(.58,.49,.34)*spec+rim*.17;
    if(kind>4.5)c+=vec3(.15)*pow(max(0.,dot(n,h)),8.);
  }
  gl_FragColor=vec4(c,1.);
}`
// 用实际可见深度做小范围接触遮蔽，背景由页面透出。
const post=`
uniform sampler2D pic,depthMap;
uniform vec2 px;
uniform float scale;
varying vec2 st;
void main(){
  vec4 c=texture2D(pic,st);
  if(c.a<.1){gl_FragColor=vec4(0.);return;}
  float z=texture2D(depthMap,st).x;
  float occ=0.;
  float a=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))*6.28;
  for(int i=0;i<14;i++){
    float r=.068+float(i)*.096;
    vec2 delta=vec2(cos(a),sin(a))*px*(1.+r*scale);
    float v=texture2D(depthMap,st+delta).x;
    float d=(z-v)*190.;
    occ+=smoothstep(.04+r*.15,.3+r*.68,d)*(1.-smoothstep(1.3,4.,d));
    a+=2.4;
  }
  vec4 nearColor=(texture2D(pic,st+px*.68)+texture2D(pic,st-px*.68)+texture2D(pic,st+vec2(px.x,-px.y)*.68)+texture2D(pic,st-vec2(px.x,-px.y)*.68))*.25;
  gl_FragColor=vec4(mix(c.rgb,nearColor.rgb/max(.001,nearColor.a),.41)*(1.-occ*.036),1.);
}`
function setup(canvas){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:true})
  renderer.setClearColor(0,0)
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,1,191)
  const light=new T.OrthographicCamera(-36,36,36,-36,1,191)
  light.position.set(-52,57,72);light.lookAt(0,-10,0);light.updateMatrixWorld()
  const sun=new T.Matrix4().multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse)
  function target(n){
    const t=new T.WebGLRenderTarget(n,n,{depthTexture:new T.DepthTexture(n,n,T.UnsignedIntType)})
    t.depthTexture.minFilter=t.depthTexture.magFilter=T.NearestFilter
    return t
  }
  const image=target(16),shadow=target(1536)
  const eye=new T.Vector3(0,0,1)
  const materials=[]
  function material(kind,rgb,freq=1){
    const uniforms={kind:{value:kind},sun:{value:sun},shade:{value:shadow.depthTexture},pigment:{value:new T.Vector3(...rgb)},freq:{value:freq},eye:{value:eye},accent:{value:0}}
    const m=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide})
    m.defaultAttributeValues.flow=[0,1,0]
    materials.push(m)
    return m
  }
  const flat=new T.ShaderMaterial({vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'void main(){gl_FragColor=vec4(1.);}',side:T.DoubleSide})
  const final=new T.Scene()
  const uniforms={pic:{value:image.texture},depthMap:{value:image.depthTexture},scale:{value:12},px:{value:new T.Vector2()}}
  const mat=new T.ShaderMaterial({uniforms,vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:post,depthTest:false,depthWrite:false})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),mat)
  quad.frustumCulled=false;final.add(quad)
  function size(w,h){
    const ratio=Math.min(2,Math.sqrt(2450000/(w*h)),Math.max(1.25,window.devicePixelRatio))
    const W=Math.round(w*ratio),H=Math.round(h*ratio)
    renderer.setSize(W,H,false);image.setSize(W,H);uniforms.px.value.set(1/W,1/H)
  }
  function render(view){
    const {cx,cy,height,yaw,pitch}=view
    const width=height*canvas.width/canvas.height
    const y=Math.sin(pitch),x=Math.sin(yaw)*Math.cos(pitch),z=Math.cos(yaw)*Math.cos(pitch)
    eye.set(x,y,z)
    const aim=new T.Vector3(0,cy,9)
    camera.position.copy(aim).addScaledVector(eye,93);camera.lookAt(aim)
    Object.assign(camera,{left:-width*cx,right:width*(1-cx),bottom:-height*.5,top:height*.5})
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    uniforms.scale.value=canvas.height/height
    renderer.setRenderTarget(shadow);scene.overrideMaterial=flat;renderer.render(scene,light);scene.overrideMaterial=null
    renderer.setRenderTarget(image);renderer.render(scene,camera)
    renderer.setRenderTarget(null);renderer.render(final,camera)
  }
  return {renderer,scene,camera,material,size,render}
}
Object.assign(W,{setup})
})(Wan,THREE)
