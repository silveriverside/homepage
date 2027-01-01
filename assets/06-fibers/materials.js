// 材质坐标沿原始弧长与平行移动标架流动，拖拽时不在世界坐标内滑动。
(function(root){
'use strict'
const vertex = `
uniform sampler2D frames;
uniform float sceneUnit, trace, strand, trimAfter;
uniform vec3 lead;
uniform int fanStart;
uniform bool together;
uniform vec4 advances[24];
attribute vec3 tint;
attribute vec4 spec;
varying vec3 vColor, vN, vT, vB, vPos, vWorld;
varying vec4 vUV, vKind;
vec4 fetchFrame(int k){ return texelFetch(frames,ivec2(k%1024,k/1024),0); }
void main(){
  int k=int(position.x)*4;
  vec4 c=fetchFrame(k), a=fetchFrame(k+1), b=fetchFrame(k+2), t=fetchFrame(k+3);
  float theta=position.y;
  float u=b.w; float r=c.w;
  float style=spec.x, id=spec.z;
  float v=theta*6.28318530718;
  if(style==1.&&spec.y>3.)v-=.221*u;
  float rr=r;
  float endFade=smoothstep(0.,.04,min(t.w,1.-t.w));
  vec3 n=cos(v)*a.xyz+sin(v)*b.xyz;
  vec3 B=-sin(v)*a.xyz+cos(v)*b.xyz;
  vec3 T=t.xyz;
  float tip=position.z>=1.5?0.:position.z;
  if(style==1.){
    rr*=1.045+.034*sin(7.*v+.48*u+.33*sin(.4*u+id))+.016*sin(14.*v+.39*u);
    n=normalize(n+.11*sin(7.*v+.48*u)*B);
  }else if(style>1.5){
    float f=spec.y*u*1.93;
    rr*=.962+.048*cos(3.*v+f)-.014*cos(6.*v+2.*f);
    n=normalize(n+.12*sin(3.*v+f)*B);
  }else{
    rr*=1.+.009*cos(10.*v+2.9*u)+.008*cos(10.*v-2.9*u);
  }
  vec3 radial=cos(v)*a.xyz+sin(v)*b.xyz;
  vec3 lateral=normalize(vec3(-T.y,T.x,.00001));
  float flag=floor(-spec.w+.0001);
  if(style==1.) {
    float widening=.145;
    if(flag==1.){
      widening=0.;
      vec3 centerOffset=fetchFrame(fanStart+k/4).xyz;
      radial+=centerOffset*(sin(v)*sin(v));
      vec3 across=b.xyz+centerOffset*(2.*sin(v));
      across-=dot(across,T)*T;
      n=normalize(cos(v)*a.xyz+sin(v)*across/max(.001,dot(across,across)));
    }
    if(flag==2.)widening=.435;
    if(flag==3.)widening=.91-.48*sin(t.w*3.14159265);
    if(flag==1.)rr*=.81+.32*smoothstep(.05,.53,t.w);
    radial+=widening*dot(lateral,radial)*lateral;
    n=normalize(n-dot(lateral,n)*(widening/(1.+widening))*lateral);
  }
  // 缎面针相邻的线股贴伏在布面，截面向两侧摊开。
  if(flag==5.){
    float widenBy=.155*smoothstep(.0,.85,length(T.xy));
    radial+=widenBy*dot(lateral,radial)*lateral;
    n=normalize(n-dot(lateral,n)*(widenBy/(1.+widenBy))*lateral);
  }
  if(spec.w>0. || fract(abs(spec.w))>.001){

    float f=spec.w>0.?spec.w:fract(-spec.w)*2.5;
    float wind=sin(u*.93+f*9.)*.32+sin(u*.37+f*77.)*.24;
    float phi=v+.045*wind;
    radial+=cos(phi)*a.xyz+sin(phi)*b.xyz-(cos(v)*a.xyz+sin(v)*b.xyz);
    rr*=1.+(.012+.075*pow(max(0.,sin(u*.53+f*71.)),4.))*(.7+f);
    if(style==1.)rr*=1.+.11*(1.-endFade)*f;
  }
  if(style==1. && (flag==6.||flag==2.||flag==3.)){
    float e=1.-smoothstep(.0,1.23,u);
    rr*=1.-e*.29;
  }
  vec3 pos=c.xyz+radial*rr*(1.-abs(tip));
  if(style==1. && (flag==6.||flag==2.||flag==3.)){
    float depth=1.-smoothstep(.0,1.23,u);
    pos-=T*r*depth*(.36+.085*sin(v*9.+id)+.187*cos(v*3.-id)+.056*cos(v*13.));
  }
  if(position.z>=5.5){
    // 牵伸端的短绒在轴向散开，紧密处只保留靠近表面的毛羽。
    float seed=spec.w;
    float endPart=1.-smoothstep(.0,.112,min(t.w,1.-t.w));
    float loft=position.z>6.5?1.:0.;
    float loose=loft*(1.-smoothstep(.0,.77,t.w))*step(.5,mod(id+1.,2.));
    float noiseA=sin(97.*seed+.57*u)+.54*cos(.183*u+173.*seed);
    float fly=fract(seed*211.741);
    float rise=smoothstep(.05,.95,sin(seed*467.+u*.47));
    float phi=v+.046*noiseA+.17*loft*sin(u*.287+seed*42.)+.022*u;
    float radius=r*(.957+.058*fly+.154*rise*fly+loft*.087*noiseA)+sceneUnit*loose*(.34+1.34*rise)*sqrt(fly);
    vec3 radialHair=cos(phi)*a.xyz+sin(phi)*b.xyz;
    pos=c.xyz+radius*radialHair+T*sceneUnit*(.21*noiseA+loft*(4.1*fly-1.2)*(1.+endPart*.38));
  }else if(position.z>=4.){
    float seed=spec.w,uEnd=position.z-4.;
    float variation=fract(seed*13.237);
    float reach=.47+1.37*variation+.72*fract(seed*477.01);
    float phi=v+uEnd*(.28*sin(v*4.+seed+uEnd)+.14*cos(v+id));
    float g=(.12+.88*sqrt(seed))*(1.+uEnd*(.43*variation-.21));
    vec3 dir=cos(phi)*a.xyz+sin(phi)*b.xyz;
    if(spec.y<=3.)dir+=.48*dot(lateral,dir)*lateral;
    dir+=lateral*pow(uEnd,2.)*(.31*sin(id*39.8)+.165*sin(seed*5.2));
    pos=c.xyz+g*r*dir-min(.89,r*reach)*(uEnd-.145)*T;
  }else if(position.z>=1.5){
    float uEnd=position.z-2.,seed=spec.w;
    float variation=fract(seed*192.419);
    float spread=smoothstep(.0,.95,uEnd);
    float swing=seed*1.23+.34*sin(6.3*variation+uEnd*3.42);
    float radius=(r*.79+spread*sceneUnit*.77)*sqrt(seed);
    float theta2=v+spread*(swing-.77);
    pos=c.xyz+(cos(theta2)*a.xyz+sin(theta2)*b.xyz)*radius;
    pos+=T*sceneUnit*pow(uEnd,2.)*(variation*1.43-.17);
  }
  // 束口附近的毛发向发圈轴线聚拢，发圈的中心随固定截面一同移动。
  if(style==1. && flag!=1.){
    vec4 ring=fetchFrame(fanStart+k/4);
    if(ring.w>0.){
      vec3 delta=pos-ring.xyz;
      float reach=length(delta.xz)/ring.w;
      float amount=1.-smoothstep(.17,.68,abs(delta.y));
      float fit=min(1.,(.91+.057*tanh(4.*(reach-.91)))/max(.001,reach));
      pos.xz+=delta.xz*amount*(fit-1.);
    }
  }
  if(abs(tip)>.5)n=T*sign(tip);
  // 将选中股未走到的截面收至当前端点。末圈补出锥形封口，深度与投影随之更新。
  if(trimAfter>.5){
    if(together){
      vec4 head=advances[int(id+.5)];
      if(t.w>head.w||head.w<=0.){pos=head.xyz;n=T;t.w=head.w;}
    }else if(abs(id-strand)<.25&&(t.w>trace||trace<=0.)){
      pos=lead;n=T;t.w=trace;
    }
  }
  vec4 world=modelMatrix*vec4(pos,1.);
  vWorld=world.xyz;
  vec4 eye=viewMatrix*world;
  vPos=eye.xyz;
  vN=normalMatrix*n; vT=normalMatrix*T; vB=normalMatrix*B;
  vColor=tint;
  vUV=vec4(theta,u,r,t.w);
  vKind=vec4(style,flag==4.?99.:spec.y,spec.z,a.w);
  if(position.z>=1.5){ vKind.y=11.;vUV.x=spec.w; }
  gl_Position=projectionMatrix*eye;
}`
const basicVertex=`
attribute float naturalShade;
varying vec3 vColor,vN,vT,vB,vPos,vWorld;
varying vec4 vUV,vKind;
uniform vec3 tint;
uniform float style,sceneUnit;
void main(){
  vec4 world=modelMatrix*vec4(position,1.);
  vec4 eye=viewMatrix*world;
  vPos=eye.xyz;vWorld=world.xyz;
  vN=normalMatrix*normal;
  vT=normalMatrix*vec3(0.,1.,0.);
  vB=normalMatrix*vec3(1.,0.,0.);
  vUV=vec4(uv,sceneUnit,0.);
  vKind=vec4(style,1.,-1.,0.);vColor=style>8.5?tint*naturalShade:tint;
  gl_Position=projectionMatrix*eye;
}`
const base=`
varying vec3 vColor,vN,vT,vB,vPos,vWorld;
varying vec4 vUV,vKind;
uniform float sceneUnit, shadowStep, trace, strand, diagram, heat, time, magnitude, lineCount;
uniform bool together;
uniform vec4 advances[24];
uniform vec3 lightDir;
uniform sampler2D shadowMapLocal;
uniform mat4 lightVP;
uniform int pass;
#define PI 3.141592653589793
#define TWO 6.283185307179586
float sq(float x){return x*x;}
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p) {
  vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
}
float band(float x,float harmonics){
  float w=fwidth(x)*harmonics;
  return .5+.5*cos(TWO*x*harmonics)*(1.-smoothstep(.16,.64,w));
}
float castShadow(vec3 w,vec3 n){
  vec3 proj=(lightVP*vec4(w+n*sceneUnit*.047,1.)).xyz*.5+.5;
  float bias=.00013+.00023*(1.-abs(dot(n,lightDir)));
  float shade=0.;
  float radius=max(1.3*shadowStep,sceneUnit*.0034);
  for(int j=0;j<12;j++){
    float j1=float(j)+.5;
    vec2 d=vec2(cos(j1*2.4),sin(j1*2.4))*sqrt(j1/12.);
    float closest=textureLod(shadowMapLocal,proj.xy+d*radius,0.).x;
    shade+=smoothstep(bias,bias+.00028,proj.z-closest);
  }
  return 1.-.79*shade/12.;
}
vec3 bump(vec3 n,vec3 pos,float h,float limit){
  vec3 dx=dFdx(pos), dy=dFdy(pos);
  vec3 r1=cross(dy,n),r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 grad=(dFdx(h)*r1+dFdy(h)*r2)*sign(det)/max(abs(det),1e-10);
  grad/=1.+length(grad)*limit;
  return normalize(n-grad);
}
vec3 strandColor(float k) {
  float t=mod(k,6.);
  return t<.5 ? vec3(.87,.36,.19) : t<1.5 ? vec3(.09,.53,.56) :
    t<2.5 ? vec3(.96,.69,.22) : t<3.5 ? vec3(.44,.33,.61) :
    t<4.5 ? vec3(.25,.52,.31) : vec3(.71,.22,.36);
}
`
const fragment =base+`
void main() {
  if(pass==1){gl_FragColor=vec4(1.);return;}
  float kind=vKind.x,id=vKind.z;
  vec3 col=vColor, N=normalize(vN), T=normalize(vT);
  if(!gl_FrontFacing)N=-N;
  vec3 N0=N;
  float theta=vUV.x, s=vUV.y, r=vUV.z;
  float eta=theta*6.283185;
  float height=0., detail=1.,gloss=.19,rough=32.,aniso=0.;
  float specGain=1.;
  vec2 tex=vUV.xy;
  float speckle=hash(floor(gl_FragCoord.xy));
  if(kind<.5){
    // 两族逆向的编织纱。跨格后覆盖次序翻转，纱内还有顺向纤维。
    float A=theta*10.+s*.983;
    float B=theta*10.-s*.983;
    float xa=fract(A+.5)-.5,xb=fract(B+.5)-.5;
    float va=cos(PI*A), vb=cos(PI*B);
    float top=smoothstep(-.13,.13,va*vb+.37*(abs(va)-abs(vb)));
    float q=mix(xb,xa,top);
    float broad=mix(abs(vb),abs(va),top);
    float under=mix(abs(va),abs(vb),top);
    float ridge=sqrt(max(0.,broad))*(1.-.12*(1.-under));
    float fiber=mix(band(B+.035*sin(s*2.),6.),band(A+.027*cos(s*2.51),6.),top);
    float noisy=mix(noise(vec2(B*17.,A*.99)),noise(vec2(A*17.,B*.99)),top);
    float wear=.5+.5*noise(vec2(floor(A+.5),floor(B+.5)));
    height=r*(.043*ridge+.007*fiber+.004*noisy);
    detail=.68+.28*ridge+.083*fiber+.092*noisy+.09*wear-.07;
    detail=1.+(detail-1.)*(1.-.8*smoothstep(.39,1.1,fwidth(A)+fwidth(B)));
    gloss=.235;rough=42.;
    float edge=min(vUV.w,1.-vUV.w) * max(1.,fwidth(s)/max(1e-9,fwidth(vUV.w))) * .017;
    if(edge<.022 && id>=0. && vKind.y<90.){
      float edgeW=smoothstep(.0,.003,edge)*(1.-smoothstep(.018,.022,edge));
      float groove=band(s*6.5,1.);
      height=mix(height,groove*r*.016,edgeW);
      col=mix(col,mix(col,vec3(.165,.103,.067),.73)*(.89+.22*groove),edgeW);
    }
  }else if(kind<1.5){
    // 发束的主高光由切线决定。细缕有各自的色差与弯曲相位。
    float strandUV=theta*182.+vKind.y*s*1.12+1.33*sin(eta*3.+s*.42)+.81*sin(s*.51+eta*11.);
    float fine=band(strandUV,1.);
    float coarse=noise(vec2(strandUV*.23,s*.042));
    float mid=noise(vec2(strandUV*1.7,s*.057));
    float split=.5+.5*cos(eta*13.+s*.44+1.22*coarse);
    float fade=1.-smoothstep(.33,1.22,fwidth(strandUV));
    height=r*(.008*coarse+.006*split+.0045*(.73*mid+.51*fine)*fade);
    detail=(.54+.53*coarse+.29*split)*(.67+.41*mid+.28*fine);
    detail=mix(detail,1.+(coarse-.5)*.44,.57*(1.-fade));
    aniso=.91;gloss=.287;rough=69.;
    specGain=.55+mid*.66+fine*.25;
  }else if(kind<4.5){
    // 多股合捻的棉线、织纱和光泽较强的绣线。
    float u=theta*3.+s*.307*vKind.y;
    float rib=1.-pow(1.-band(u,1.),2.);
    float thin=theta*(kind>3.5?96.:79.)+s*2.3*vKind.y+1.3*sin(u*TWO)+.37*sin(eta*13.+s);
    float a=band(thin,1.),b=noise(vec2(thin*2.,s*.7));
    float twirl=band(u+.06*cos(eta+s),6.);
    height=r*(.013*twirl+.026*sqrt(rib)+.005*(a+b));
    detail=.71+.2*sqrt(rib)+.087*a+.082*b+.099*twirl;
    aniso=kind>3.5?.58:.16;
    gloss=kind>3.5?.37:.146;rough=kind>3.5?51.:28.;
    if(kind==2.5||kind==3.25){
      float halo=noise(vec2(eta*14.3+sin(s*.9+eta*5.)+s*vKind.y,s*.74));
      float wool=band(eta*13.2+vKind.y*s*2.15+.19*cos(eta*17.+s*1.76)+.12*halo,1.);
      height+=r*(.019*halo+.008*wool);
      detail=detail*.866+.144*halo+.133*wool;
      aniso=.22;gloss=.093;rough=26.;
    }
  }else if(kind<5.5){
    float grain=noise(vec2(tex.x*171.+1.2*sin(tex.y*9.+tex.x*31.),tex.y*4.6));
    float bands=noise(vec2(tex.x*26.+.31*sin(tex.y*6.),tex.y*2.3));
    detail=.72+.24*grain+.32*bands;gloss=.12;rough=29.;
    height=sceneUnit*(.02*grain+.018*bands);
  }else if(kind<6.5){
    vec2 uv=vec2(tex.x*19.+tex.y*3.15,tex.y*8.-tex.x*6.7);
    float a=abs(cos(PI*uv.x)),b=abs(cos(PI*uv.y));
    float v=mix(a,b,smoothstep(-.14,.14,cos(PI*uv.x)*cos(PI*uv.y)));
    detail=.74+.41*sqrt(v)+.13*band(uv.x,6.);
    height=.044*r*v;gloss=.13;
  }else if(kind<7.5){
    float edge=band(tex.y*8.,1.);
    detail=.89+.22*edge;gloss=.4;rough=54.;
    height=.03*r*edge;
  }else{
    float f=tex.x*193.;
    detail=.87+.23*band(f,1.);
    height=.012*r*detail;
  }
  if(id>=0.){
    if(diagram>.5) {col=strandColor(lineCount<1.5?min(5.,floor(vUV.w*6.)):id);detail=mix(1.,detail,.35);gloss*=.49;}
    if(heat>.5){
      float f=vKind.w;
      col=mix(vec3(.79,.78,.66),f>0.?vec3(.89,.153,.077):vec3(.05,.42,.69),smoothstep(0.,1.,sqrt(abs(f)/magnitude)));
    }
    if(together){
      float edge=advances[int(id+.5)].w;
      float t=vUV.w;
      float ramp=1.-smoothstep(edge-.004,edge+.004,t);
      if(edge<1.){
        col=mix(mix(col,vec3(.675,.657,.598),.83),col,ramp);
        float strip=max(.001,.0045*max(1.,24.*fwidth(t)));
        if(edge>0.)col=mix(col,vec3(1.,.77,.23),1.-smoothstep(.1*strip,strip,abs(edge-t)));
      }
    }else if(strand>=0.){
      if(abs(strand-id)>.35)col=mix(col*vec3(.61,.69,.68),vec3(.71,.71,.66),.72);
      else{
        float x=vUV.w;
        float live=smoothstep(x-.007,x+.007,trace);
        col=mix(vec3(.45,.445,.39),mix(col,vec3(.96,.40,.106),.76),live);
        col=mix(col,vec3(1.,.85,.26),1.-smoothstep(.002,.013,abs(x-trace)));
      }
    }
  }
  N=bump(N,vPos,height,.85);
  vec3 V=vec3(0.,0.,1.),L=lightDir,H=normalize(V+L);
  float vis=castShadow(vWorld,N0);
  float baseDiff=max(.0,dot(N,L));
  float hemi=.5+.5*N.y;
  float rim=pow(1.-clamp(dot(V,N),0.,1.),3.);
  vec3 ambient=mix(vec3(.336,.297,.276),vec3(.54,.558,.603),hemi);
  vec3 diffuse=ambient+vec3(.665,.639,.598)*baseDiff*vis;
  float shine=pow(max(.0,dot(N,H)),rough);
  float dotT=dot(T,H);
  float ks=pow(max(0.,1.-sq(dotT+.117)),52.)+.48*pow(max(0.,1.-sq(dotT-.255)),29.);
  float spec=mix(shine,ks*(.32+.68*baseDiff),aniso);
  vec3 color=col*detail*diffuse+vec3(1.,.96,.875)*gloss*spec*specGain*vis;
  if(kind>.5&&kind<1.5)color+=vec3(.119,.074,.043)*pow(1.-dotT*dotT,15.)*(.35+.65*baseDiff)*vis;
  color+=(.028+.029*baseDiff)*rim;
  color+=(speckle-.5)*.026;
  gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`
const fuzz =base+`
void main(){
  if(pass==1)discard;
  float f=hash(floor(gl_FragCoord.xy));
  vec3 color=vColor*(.96+.49*f)+vec3(.04+.031*f);
  float alpha=vKind.x>.5&&vKind.x<1.5?.22:.17;
  if(vKind.x==2.5){color=vColor*(.75+.48*f)+.037;alpha=.32;}
  if(vKind.x==3.25)alpha=.225;
  if(vKind.x<1.5&&vKind.y>10.&&vKind.y<15.){
    color=vColor*(.76+.67*vUV.x)+.027*f;
    alpha=.43;
  }
  if(strand>-.5||heat>.5||diagram>.5)alpha*=.18;
  if(together&&vUV.w>advances[int(vKind.z+.5)].w)alpha*=.12;
  gl_FragColor=vec4(color,alpha);
}`

// 绣底由一根根互相穿压的纱线组成，光泽沿每根纱线的局部坐标变化。
const linen=base+`
void main(){
  if(pass==1){gl_FragColor=vec4(1.);return;}
  vec3 n=normalize(vN);
  if(!gl_FrontFacing)n=-n;
  float fiber=vUV.y*26.+vUV.x*.93+.124*sin(2.*vUV.x+vUV.y*TWO);
  float yarn=band(fiber,1.);
  float grain=noise(vec2(fiber*1.34,vUV.x*.53));
  vec3 N=bump(n,vPos,.002*yarn+.0026*grain,.9);
  float visible=castShadow(vWorld,n);
  float diff=max(0.,dot(lightDir,N));
  float color=.955+.051*yarn+.052*grain;
  float fuzz=.96+.052*pow(abs(n.z),.7);
  vec3 c=vColor*color*fuzz*(.802+.224*diff*visible);
  // 不透明通道中保留底布标记，合成时减弱微小织孔上的环境遮蔽。
  gl_FragColor=vec4(c,.949);
}`
const quad=`
varying vec2 q;
void main(){q=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const blur=`
varying vec2 q;
uniform sampler2D source;
uniform vec2 delta;
uniform bool horizontal;
void main(){
  vec2 v=vec2(0.);
  for(int i=-8;i<=8;i++){
    float x=float(i);
    vec4 t1=texture2D(source,clamp(q+delta*x,.0001,.9999));
    vec4 t2=texture2D(source,clamp(q+delta*x*.337,.0001,.9999));
    vec2 a=horizontal?vec2(t1.a,t2.a):vec2(t1.r,t2.g);
    v+=a*exp(-.5*x*x/9.);
  }
  gl_FragColor=vec4(v*.13357,0.,1.);
}`
const composite=`
varying vec2 q;
uniform sampler2D beauty,depthTex,blurTex;
uniform vec2 texel;
uniform float scale,unitPX,aoPass;
uniform vec3 paper;
uniform bool isolated,swatch;
float hash(vec2 p){
  vec3 q=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float eyeZ(vec2 u){return textureLod(depthTex,u,0.).x*scale;}
vec3 background(vec2 u,float random){
  float v=dot(u-vec2(.38,.56),u-vec2(.38,.56));
  float fade=smoothstep(0.,.12,min(min(u.x,1.-u.x),min(u.y,1.-u.y)));
  vec3 tone=paper+fade*(vec3(.013,.012,.009)-.033*v);
  tone+=(random-.5)*.009;
  vec2 offset=texel*min(unitPX,116.)*vec2(.56,-.76);
  float contact=texture2D(blurTex,clamp(u-offset*.42,.001,.999)).g;
  float soft=texture2D(blurTex,clamp(u-offset,.001,.999)).r;
  return tone*(1.-vec3(.21,.238,.255)*soft-vec3(.123,.146,.162)*contact);
}
float ao(float random){
  float z=eyeZ(q);
  if(z>scale-.01)return 1.;
  float radius=clamp(unitPX*2.42,7.,155.);
  float ax=z-eyeZ(q+vec2(texel.x,0.)),bx=eyeZ(q-vec2(texel.x,0.))-z;
  float ay=z-eyeZ(q+vec2(0.,texel.y)),by=eyeZ(q-vec2(0.,texel.y))-z;
  vec3 n=normalize(vec3(abs(ax)<abs(bx)?-ax:-bx,abs(ay)<abs(by)?-ay:-by,1.));
  float occ=0.;
  float phase=random*6.2831853;
  for(int i=0;i<18;i++){
    float u=(float(i)+.64)/18.;
    float a=phase+float(i)*2.399963;
    vec2 d=vec2(cos(a),sin(a))*max(1.3,radius*u*u);
    float dz=z-eyeZ(q+d*texel);
    vec3 v=vec3(d,dz);
    float r=length(v);
    occ+=max(0.,dot(v,n)/max(.01,r)-.09)*(1.-smoothstep(radius*.38,radius*1.35,r));
  }
  return 1.-min(.59,occ*(2.4/18.));
}
void main(){
  vec4 t=texture2D(beauty,q);
  float random=hash(gl_FragCoord.xy);
  vec3 bg=background(q,random);
  float occ=1.;
  if(t.a>.01&&aoPass>.5)occ=ao(random);
  if(swatch&&t.a>.926&&t.a<.967){occ=mix(1.,occ,.365);t.a=1.;}
  vec3 rgb=t.rgb*occ+bg*(1.-t.a);
  if(isolated)gl_FragColor=vec4(t.rgb*occ,t.a);
  else gl_FragColor=vec4(rgb,1.);
}`
root.FiberShaders={vertex,basicVertex,fragment,fuzz,linen,quad,blur,composite}
})(globalThis)
