// 同一层错位格在涌动的釉面上转弯，沿着鲦鱼的背脊包起来。
// 沿身长取 x，向尾柄为正。另一维是沿着横截面量出的角。单位沿用 01 的片距。
export const meridian=`
uniform float u_swim,u_force;
vec3 contour(float x) {
  float jaw=sqrt(max(.0001,1.-pow(max(0.,(-4.07-x)/3.19),2.)));
  float breadth=1.-.051*smoothstep(-4.8,-2.6,x)-.714*smoothstep(-2.04,5.47,x)+.052*smoothstep(5.,5.91,x);
  float profile=(.91+.158*smoothstep(-6.9,-3.22,x)-.079*smoothstep(1.,5.,x))*jaw*breadth;
  float mid=.105+.071*sin(.532*x+.39)-.16*exp(-.61*(x+3.52)*(x+3.52));
  return vec3(mid,1.635*profile,1.08*profile*(1.-.27*smoothstep(1.,5.,x)));
}
vec2 beat(float x){
  float q=max(0.,(x+6.41)/14.94);
  float phase=3.62*u_swim-.563*x;
  float bend=(.066+1.95*q*q*q)*u_force;
  return vec2(bend*sin(phase),(.018+.047*q*q)*sin(phase*.88+.77));
}
vec3 sweep(vec3 v){
  vec2 w=beat(v.x);
  float s=(beat(v.x+.015).x-w.x)/.015;
  float c=inversesqrt(1.+s*s);
  return vec3(v.x-s*c*v.z,v.y+w.y,v.z*c+w.x);
}
vec3 mount(float x,float f){
  vec3 p=contour(x);
  return vec3(x,p.x+p.y*sin(f),p.z*cos(f));
}
vec3 flank(vec2 q){
  return sweep(mount(q.x,q.y/1.91));
}`;

// 指尖掠过时，波纹从鳃盖一带追到尾柄。合成的窄焦散按鱼身的位置取样。
export const caustic=`
float thread(vec2 q,float width){
  float n=sin(q.x+1.14*sin(q.y+.7*q.x))+.79*sin(q.y+.55*sin(q.y*1.37-q.x*.7));
  float a=fwidth(n);
  return 1.-smoothstep(width*.12,max(width,width+a),abs(n));
}
float pool(vec3 p,float t){
  vec2 q=vec2(p.x-.49*p.y,p.z+.427*p.y);
  q+=vec2(.277*sin(.67*q.y+.69*t),.28*cos(.9*q.x-.49*t));
  float a=thread(q*vec2(1.22,1.13)+vec2(.27*t,-.61*t),.16);
  float b=thread(vec2(q.y+q.x*.72,q.y*.81-q.x)*1.84+vec2(-.32*t,1.11*t),.103);
  return .58*a+.23*b+.42*a*b;
}`;

export const alignScale=`
  // 从流面的两条切线逐渐转向鱼身的经线和纬线。
  vec3 anchor=flank(ab);
  vec3 right=normalize(flank(ab+vec2(.012,0.))-anchor);
  vec3 up=normalize(flank(ab+vec2(0.,.012))-anchor);
  vec3 outer=normalize(cross(right,up));
  vec3 ahead=normalize(right+up*(.093*sin(ab.y*1.34+ab.x*.24)+i_ang.y));
  vec3 side=normalize(cross(ahead,outer));
  float fold=i_ang.x*.63;
  vec3 forward=ahead*cos(fold)+outer*sin(fold);
  vec3 lifted=outer*cos(fold)-ahead*sin(fold);
  vec3 size=contour(ab.x);
  float boundary=1.-smoothstep(-4.62,-3.79,ab.x);
  float span=clamp(.23+.415*size.y,.368,.985);
  float mask=(1.-.54*boundary)*(1.-.56*smoothstep(5.16,5.76,ab.x));
  anchor+=outer*(i_geo.w*.556*span-.032);
`;

export const lateral=`
uniform float u_swim,u_force;
${caustic}
vec3 scaleTone(vec3 pearlColour){
  vec3 normal=normalize(v_normal);
  pearlColour=clamp(pearlColour,0.,2.07);
  float depth=sin(v_ab.y/1.91);
  float lit=.4+.6*max(0.,dot(normal,normalize(vec3(-.45,.84,.40))));
  float light=pool(v_worldPos,u_swim);
  float speck=pow(.5+.5*sin(v_seed.x*81.),19.);
  float motes=pow(.5+.5*cos(v_seed.z*181.),2.);
  float d=depth-.045+.062*sin(.51*v_ab.x);
  float stripe=exp(-d*d*152.);
  float braid=exp(-pow(abs(d-.154)*9.6,2.));
  float flank=1.-smoothstep(-.4,.88,depth);
  float tip=smoothstep(.65,1.,length(v_uv));
  vec3 silver=mix(vec3(.012,.044,.056),vec3(.32,.413,.399),flank);
  vec3 ink=mix(vec3(.005,.026,.044),vec3(.24,.43,.45),.54*speck);
  vec3 c=mix(silver,ink,stripe*.87);
  c=mix(c,vec3(.689,.387,.116),.35*braid);
  vec3 sheen=pearlColour*(.112+.41*flank+.27*speck+.18*light)*(1.-stripe*.52);
  c=(c*(.36+.58*v_ao)+sheen)*(.54+.41*lit+.26*motes);
  c*=.94-.19*tip+.58*light;
  c+=vec3(.89,.45,.12)*tip*speck*.34;
  c+=vec3(.57,.85,.95)*pow(clamp(normal.y,0.,1.),6.)*(.14+.55*light);
  c=clamp(c*(.934-.147*depth),0.,2.93);
  return 1.15*c/(1.+.516*c);
}`;

// 远处保留在原来的水里。景深只作用于三维镜头，选择与原件的微距各用自己的光路。
export const depthPass=`
uniform vec2 u_focus;
uniform vec3 u_camPos;
layout(location=0) out vec4 outColor;
layout(location=1) out vec4 outAux;
void paint(vec3 rgb,vec3 p,float alpha){
  float dist=length(p-u_camPos);
  outColor=vec4(clamp(rgb,0.,2.83),alpha);
  outAux=vec4(clamp((dist-u_focus.x)/u_focus.y,-1.,1.),0.,0.,alpha);
}
`;
