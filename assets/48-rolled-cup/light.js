'use strict';
const CupLight=(()=>{
const full=`#version 300 es
precision highp float;
out vec2 st;
void main(){
 vec2 v=vec2(gl_VertexID<<1 & 2,gl_VertexID & 2);
 st=v;
 gl_Position=vec4(v*2.-1.,0.,1.);
}`;
const noise=`#version 300 es
precision highp float;
in vec2 st;
out vec4 frag;
float hash(vec2 p){
 vec3 s=fract(p.xyx*vec3(.1631,.1801,.1893));
 s+=dot(s,s.yzx+19.117);
 return fract((s.x+s.y)*s.z);
}
float value(vec2 p,vec2 n){
 vec2 a=floor(p*n),b=fract(p*n);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(mod(a,n)),hash(mod(a+vec2(1,0),n)),b.x),
            mix(hash(mod(a+vec2(0,1),n)),hash(mod(a+1.,n)),b.x),b.y);
}
float veins(vec2 uv,float k){
 float v=0.;
 for(int i=0;i<7;i++){
    float j=float(i);
    v+=(value(uv+.127*j,vec2(k))-.5)*exp2(-.52*j);
    k*=2.;
 }
 return .5+v*.72;
}
void main(){
 vec2 uv=st;
 float p=veins(uv,5.);
 float q=veins(uv.yx*.9999999+.384,11.);
 float grain=hash(floor(gl_FragCoord.xy));
 float a=value(uv,vec2(8,871));
 float b=value(uv+.203,vec2(5,414));
 float c=value(uv,vec2(32,192));
 float scratch=.47*a+.27*b+.16*c+.10*grain;
 frag=vec4(p,q,scratch,grain);
}`;
const vertex=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 coord;
layout(location=3) in vec4 flags;
uniform mat3 frame;
uniform vec3 anchor,inv;
out vec3 P,N;
out vec2 uv;
out vec4 data;
void main(){
 P=pos;
 N=normal;
 uv=coord;
 data=flags;
 gl_Position=vec4(((pos-anchor)*frame)*inv,1.);
}`;
const blank=`#version 300 es
precision highp float;
void main(){}`;
const backdrop=`#version 300 es
precision highp float;
in vec2 st;
uniform float aspect;
uniform vec2 center;
out vec4 frag;
void main(){
 vec2 p=(st-center)*vec2(aspect,1.);
 float l=exp(-2.85*dot(p,p));
 vec3 base=vec3(.042,.047,.055)+vec3(.064,.066,.069)*l;
 base+=vec3(.023,.011,.004)*exp(-3.*dot(p+vec2(.28,-.23),p+vec2(.28,-.23)));
 float v=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 frag=vec4(base+v*.009,1.);
}`;
// 影棚采用方向渐变和有限矩形柔光板。板宽与粗糙度共同控制高光宽度。
const metal=`#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 P,N;
in vec2 uv;
in vec4 data;
uniform sampler2D surfaceMap,shadowMap,frontMap;
uniform vec3 anchor,inv,lampCenter;
uniform mat3 frame,lampFrame;
uniform float shadowSize,lightAngle,illum,grid,backlight;
uniform int finish;
out vec4 frag;
float sat(float a){return clamp(a,0.,1.);}
float sq(float a){return a*a;}
float power5(float a){return a*a*a*a*a;}
vec3 aces(vec3 x){
 return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);
}
float sky(vec3 d,vec3 z,vec3 x,vec2 size,float blur){
 vec3 y=cross(z,x);
 float c=dot(z,d);
 vec2 p=abs(vec2(dot(x,d),dot(y,d)))/max(.0001,c);
 vec2 a=smoothstep(-vec2(blur),vec2(blur),size-p);
 return a.x*a.y*smoothstep(0.,.18,c);
}
vec3 room(vec3 D,float rough){
 vec3 d=D*frame;
 float c=cos(lightAngle),s=sin(lightAngle);
 d.xy=mat2(c,-s,s,c)*d.xy;
 float w=.025+rough*rough*.92;
 vec3 dark=vec3(.021,.023,.031);
 vec3 m=dark+vec3(.08,.091,.123)*smoothstep(-.12,.66,d.y);
 m+=vec3(.195,.156,.121)*(1.-smoothstep(-.86,.19,d.y));
 float floorTint=exp(-sq((d.y+.42)/(w+.13)));
 m+=vec3(.18,.144,.112)*floorTint;
 float band=.66+.35*cos(4.*d.x+1.1)*sin(d.z*6.);
 m+=vec3(.48,.455,.45)*pow(sat(dot(d,normalize(vec3(-.35,.77,.51)))),3.)*band;
 // 单边长灯，右上开口，后背亮线。
 vec3 a=normalize(vec3(-.87,.18,.54)),ax=normalize(cross(vec3(.2,1,0),a));
 vec3 b=normalize(vec3(.57,.79,.15)),bx=normalize(cross(vec3(0,1,-.3),b));
 vec3 g=normalize(vec3(.93,-.26,-.48)),gx=normalize(cross(vec3(-.11,1,0),g));
 vec3 h=normalize(vec3(-.36,.82,-.65)),hx=normalize(cross(vec3(.1,1.,0.),h));
 float peak=1./(1.+rough*rough*5.);
 m+=vec3(3.3,3.06,2.76)*sky(d,a,ax,vec2(.28,1.01),w+.18)*peak;
 m+=vec3(3.1,2.85,2.5)*sky(d,normalize(a-ax*.25),ax,vec2(.043,.93),w)*peak;
 m+=vec3(2.6,2.63,2.75)*sky(d,b,bx,vec2(.64,.25),w+.18)*peak;
 m+=vec3(6.7,7.7,8.65)*sky(d,g,gx,vec2(.079,1.32),w+.055)*peak;
 m+=vec3(5.1,4.6,4.2)*sky(d,h,hx,vec2(1.18,.16),w+.09)*peak;
 m+=vec3(.62,.63,.72)*sky(d,normalize(vec3(.12,-.87,.52)),vec3(1,0,0),vec2(.69,.20),w+.27)*peak;
 m+=vec3(2.3,1.9,1.54)*exp(-sq((d.y+.08)/(w+.035)))*sat(-d.z-.22)*peak;
 return m;
}
float keyVisibility(vec3 n){
 vec3 z=.5+.5*((P-lampCenter)*lampFrame*vec3(1,1,-1))/shadowSize;
 vec3 q=n*lampFrame;
 vec2 slope=q.xy/(sign(q.z)*max(abs(q.z),.04)+.000001);
 vec2 dim=vec2(textureSize(shadowMap,0));
 float bias=.00017+.16*length(slope)/dim.x;
 // 先在光源所见的面上搜寻遮挡，再按遮挡距离展开取样盘。
 vec2 w=vec2(.1145,.9934);
 mat2 rotate=mat2(-.7374,.6755,-.6755,-.7374);
 float gap=0.,count=0.;
 for(int i=0;i<10;i++){
   vec2 p=(floor((z.xy+w*(float(i)+.7)*.006)*dim)+.5)/dim;
   float delta=z.z+dot(p-z.xy,slope)-texture(shadowMap,p).r;
   if(delta>bias+.0009){
     gap+=min(delta,.22);count+=1.;
   }
   w=rotate*w;
 }
 float blur=(1.4/dim.x+.42*gap/(count+.001))*(1.-smoothstep(1.3,5.,length(slope)));
 float visibility=0.;
 vec2 axis=vec2(.18254,.9832);
 for(int i=0;i<21;i++){
   float r=sqrt((float(i)+.5)/21.)*blur;
   vec2 p=(floor((z.xy+axis*r)*dim)+.5)/dim;
   float dz=texture(shadowMap,p).r-z.z-dot(p-z.xy,slope)+bias;
   float eps=.00015+blur*.65;
   visibility+=smoothstep(-eps,eps*.06,dz);
   axis=rotate*axis;
 }
 return mix(.66,visibility/21.,smoothstep(.035,.19,abs(q.z)));
}
// 在可见深度上查局部遮挡，抑制内凹折缝处的环境光。
float ambient(vec3 n){
 vec3 org=(P-anchor)*frame;
 vec3 d=org*inv;
 vec3 q=n*frame;
 float a=0.;
 vec2 w=vec2(.89,.456);
 vec2 lo=vec2(.002),hi=vec2(.998);
 for(int i=0;i<12;i++){
   float r=.007+sq(float(i)/11.)*.39;
   vec2 s=w*r;
   vec2 p=.5+.5*(d.xy+s*inv.xy);
   float v=texture(frontMap,p).r;
   vec3 ray=vec3(s,(2.*v-1.)/inv.z-org.z);
   float dist=max(.0001,length(ray));
   if(all(greaterThan(p,lo))&&all(lessThan(p,hi))){
      a+=sat((dot(q,ray)-.002)/dist-.062)/(1.+sq(dist*3.2));
   }
   w=mat2(-.7374,.6755,-.6755,-.7374)*w;
 }
 return 1.-min(.78,a*.185);
}
float plate(vec2 p,float count){
 float k=p.y*count;
 float m=floor(k);
 float f=fract(k);
 float o=fract(sin(m*8.19)*415.33);
 float r=smoothstep(.015,.07,f)-smoothstep(.75,.94,f);
 float a=sin(p.x*6.+m*5.);
 return (.16+.84*r)*step(.28,o)*(.49+.51*a*a);
}
float alignLine(float v,float w){
 float d=abs(fract(v-.5)-.5);
 return 1.-smoothstep(.0,w*fwidth(v)+.0001,d);
}
float lattice(vec2 p){
 float d=alignLine(p.x,1.)+alignLine(p.y,1.);
 return sat(d)*(1.-smoothstep(.21,.53,max(fwidth(p.x),fwidth(p.y))));
}
vec3 markings(int j){
 if(j==0)return vec3(.95,.36,.14);
 if(j==1)return vec3(.19,.66,.64);
 if(j==2)return vec3(.91,.65,.23);
 return vec3(.23,.49,.89);
}
void main(){
 bool tool=data.w>.5;


 vec3 V=frame[2],n=normalize(N);
 if(dot(V,n)<0.)n=-n;
 vec2 t=tool?vec2(uv.y*.62,uv.x*2.):uv*.526+.473;
 vec4 F=texture(surfaceMap,t),G=texture(surfaceMap,mat2(.87,.49,-.49,.87)*t*2.97+.23);
 vec4 J=texture(surfaceMap,t*6.13);
 float lengthway=max(abs(uv.x),abs(uv.y));
 vec2 qHeat=vec2(uv.x-uv.y*.67,2.46*lengthway+uv.x*.15);
 vec4 hot=texture(surfaceMap,qHeat*.61+.175+vec2(F.r,F.g)*.072);
 vec4 temper=texture(surfaceMap,qHeat*1.5+.244+vec2(G.r,F.g)*.109);
 float por=(F.x-.5),spark=J.a-.5,grain=F.a-.5;
 float streak=F.b-.5,coarse=G.g-.5;
 float wear=sat(.54+por*.5+coarse*.35+spark*.18);
 float edge=tool?0.:sat(data.z);
 float joint=abs(abs(uv.x)-abs(uv.y));
 float rim=1.-max(abs(uv.x),abs(uv.y));
 float seam=1.-smoothstep(.0,.074,joint);
 float line=1.-smoothstep(.002,.021+fwidth(joint),joint);
 float lip=1.-smoothstep(.0,.024,rim);
 float oxide=smoothstep(.44,.73,.23*F.r+.16*F.g+.24*hot.x+.185*hot.g+.12*temper.x+.10*J.g+.16*seam+.22*lip+.072*grain);
 int j=int(floor(data.x+.5));
 float heat=.18*F.r+.16*G.g+.32*hot.r+.21*temper.g+.185*seam+.17*lip+.012*J.r;
 vec3 color=vec3(.84,.305,.133),albedo=vec3(.14,.04,.012);
 float rough=.41,hammer=.023,brush=.028,kd=.14;
 if(tool){
    color=data.w>1.5?vec3(.165,.19,.224):vec3(.59,.627,.68);
    float stripe=alignLine(uv.x*24.,1.25)*smoothstep(1.102,1.139,abs(uv.y));
    float ring=alignLine(data.x*49.,.45);
    float tick=ring*smoothstep(1.168,1.172,abs(uv.y));
    color*=1.-.5*sat(stripe*smoothstep(.23,.32,data.x)+tick*.54);
    color*=.91+F.b*.18;
    hammer=.001;brush=.033;kd=.06;rough=.30;
    albedo=color*.1;
 }else if(finish==8){
    float dotty=.03*grain+.03*por+.05*coarse+.012*streak;
    color=vec3(.062,.054,.044)+dotty*.14;albedo=vec3(.9,.806,.65)+dotty;
    rough=.91;hammer=.008;brush=.001;kd=.85;
 }else if(finish==0){
    // 退火铜。大块氧化、细小退色、抛亮的折脊和口沿分别处理。
    vec3 patina=mix(vec3(.22,.108,.102),vec3(.24,.253,.284),hot.r);
    color=mix(vec3(.86,.242,.089)*(.78+.35*hot.g),patina,oxide*.91);
    albedo=mix(vec3(.21,.041,.012),vec3(.042,.015,.006),oxide);
    rough=.395+oxide*.27+por*.12+coarse*.10;hammer=.063;brush=.041;kd=.47;
    color=mix(color,vec3(.94,.463,.218),edge*.5);
 }else if(finish==1){
    color=vec3(.91,.925,.951);albedo=vec3(.28,.31,.36);
    rough=.219+.046*coarse;hammer=.017;brush=.039;kd=.084;
 }else if(finish==2){
    color=vec3(.128,.138,.156)*(.88+.22*F.g);
    color=mix(color,vec3(.5,.51,.54),edge*.74);
    albedo=vec3(.028,.031,.043);rough=.49+.12*coarse;hammer=.053;brush=.06;kd=.15;
 }else if(finish==3){
    float rust=smoothstep(.42,.61,.37*hot.r+.17*F.g+.22*temper.r+.10*G.r+.18*J.r+grain*.12+seam*.105-.2*edge);
    color=mix(vec3(.48,.234,.082),vec3(.048,.12,.09),rust);
    albedo=mix(vec3(.088,.032,.009),vec3(.036,.176,.133),rust);
    rough=.398+.37*rust;hammer=.071;brush=.059;kd=.47+.42*rust;
 }else if(finish==4){
    color=vec3(.997,.645,.197)*(.91+.13*F.g-.12*oxide);
    albedo=vec3(.154,.084,.021);
    rough=.298+.101*coarse;hammer=.019;brush=.046;kd=.18;
 }else if(finish==5){
    vec2 q=t+vec2(por,coarse)*.003;
    mat2 R=mat2(.575,.818,-.818,.575);
    float x=plate(q,31.),y=plate(R*q,45.),z=plate(R*R*q,37.);
    float stria=max(x,max(y,z));
    float offset=alignLine(q.y*255.,.6)*x+alignLine((R*q).y*260.,.6)*y;
    color=mix(vec3(.145,.142,.165),vec3(.646,.661,.659),stria)+vec3(.174)*offset;
    albedo=vec3(.091,.077,.068);rough=.454-.21*stria+.08*por;hammer=.038;brush=.041;kd=.22;
 }else if(finish==6){
    float hue=heat*1.76+.197*uv.x-.24*uv.y-.16*dot(n,V);
    vec3 b=vec3(.5)+.5*cos(6.283185*(hue+vec3(.05,.335,.57)));
    color=mix(vec3(.69,.456,.194),vec3(.082,.073,.131)+b*b*vec3(.691,.512,.77),smoothstep(.15,.51,heat));
    rough=.27+.19*F.g;hammer=.042;brush=.039;kd=.19;
    albedo=color*.24;
 }else{
    color=markings(j);
    albedo=color*.6;rough=.49;hammer=.008;brush=.01;kd=.68;
 }
 float bright=tool?0.:max(0.,max(line,lip)*.48+edge*.59);
 color=mix(color,mix(color,vec3(.99,.86,.69),.5),bright);
 rough=clamp(rough-bright*.2,.086,.82);
 vec3 T=normalize(cross(abs(n.z)<.97?vec3(0,0,1):vec3(0,1,0),n));
 vec3 B=cross(n,T);
 float crack=pow(sat(abs(streak)*2.36),4.);
 float jag=.32*por+.32*coarse+.36*(J.r-.5);
 vec3 NN=normalize(n+T*(hammer*(.65*por+coarse+.43*grain)+brush*streak)+B*(hammer*(G.r-.5+.4*por)+brush*(F.b-.5+grain)));
 float vis=keyVisibility(n),ao=ambient(n);
 float nv=sat(dot(NN,V)),fr=power5(1.-nv);
 vec3 refl=reflect(-V,NN);
 vec3 fres=mix(color,vec3(.96),fr*(1.-.54*rough));
 vec3 env=room(refl,rough);
 float cosine=sat(dot(NN,lampFrame[2]));
 float l=.52+.33*vis+.29*cosine;
 vec3 value=env*fres*l*(.95-.39*rough)+albedo*kd*(.49+.77*cosine*vis);
 value+=vec3(.09,.077,.071)*pow(cosine,2.)*vis;
 value*=ao*(.5+.5*ao)*(.96+.12*F.a+.10*jag);
 value+=mix(vec3(1.,.76,.58),fres,.55)*sq(bright)*(.17+.88*pow(1.-nv,2.)+.43*cosine);
 value+=fres*((1.-ao)*.044+crack*.08);
 if(!tool&&grid>0.){
   float radial=alignLine(atan(uv.y,uv.x)*7.6394,.79);
   float line=max(lattice(uv*8.),radial*.58);
   value=mix(value,vec3(.92,.784,.51),grid*line*.42);
 }
 float cavity=tool?0.:backlight*smoothstep(-.2,.8,data.y);
 float pool=1.-.825*(1.-pow(lengthway,.78));
 value*=mix(1.,pool*pool,cavity);
 vec3 outColor=pow(aces(max(value*illum,vec3(.0))),vec3(.45454545));
 float dither=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 frag=vec4(outColor+dither*.004,1.);
}`;
return {full,noise,vertex,blank,backdrop,metal};
})();
