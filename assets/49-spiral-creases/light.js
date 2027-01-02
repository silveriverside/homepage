'use strict';
const RidgeLight=(()=>{
const common=`#version 300 es
precision highp float;
precision highp int;
uniform mat3 camera, lamp, sky;
uniform vec3 origin;
uniform float radius;
uniform vec2 span, shift;
uniform float rollLight;
uniform bool dark;
const float side=3.8;
const float depth=5.8;
const float pi=3.14159265;
float sat(float x){return clamp(x,0.,1.);}
vec3 locate(vec3 p){return (p-origin)*camera/radius;}
vec4 screen(vec3 p){return vec4(2.*(p.xy/span+shift),-p.z*2./depth,1.);}
vec4 beam(vec3 p){return vec4(p.xy*(2./side),-p.z*2./depth,1.);}
`;
const mapVS=common+`
layout(location=0) in vec3 a;
uniform int pass;
void main(){
 vec3 p=locate(a);
 gl_Position=pass==0?beam(p*lamp):pass!=2?beam(p*sky):screen(p);
}`;
const empty=`#version 300 es
precision mediump float;
void main(){}`;
const planeVS=common+`
out vec2 plane;
void main(){
 vec2 uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
 gl_Position=vec4(uv*2.-1.,1.,1.);
 plane=(uv-.5-shift)*span;
}`;
const shadows=`
uniform highp sampler2D directMap, zenithMap;
uniform bool moving;
uniform float ground;
float dither(vec2 p){return fract(52.982*(fract(.06711056*p.x+.00583715*p.y)));}
mat2 spin(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
const mat2 golden=mat2(-.737369, .67549, -.67549, -.737369);
float shadow(sampler2D tex,vec3 p,float pen,float slope,float margin,int taps){
 vec2 uv=.5+p.xy/side;
 float z=.5-p.z/depth;
 if(max(abs(uv.x-.5),abs(uv.y-.5))>.59)return 0.;
 vec2 dir=spin(6.283*dither(floor(gl_FragCoord.xy)))*vec2(1.,0.);
 float sum=0.;
 float occ=0.;
 for(int i=0;i<10;i++){
    float r=(float(i)+.25)/10.;
    float s=.002+pen*.24*r*r;
    float d=(z-texture(tex,uv+dir*(s/side)).x)*depth;
    if(d>margin+s*slope){sum+=min(d,1.8);occ+=1.;}
    dir=golden*dir;
 }
 float radiusBlur=.0018+pen*sum/max(1.,occ);
 float result=0.;
 for(int k=0;k<40;k++){
    if(k>=taps)break;
    float s=radiusBlur*sqrt((float(k)+.38)/float(taps));
    float d=(z-texture(tex,uv+dir*(s/side)).x)*depth;
    result+=smoothstep(.0,.004,d-margin-s*slope*.91);
    dir=golden*dir;
 }
 return result/float(taps);
}
`;
const planeFS=common+shadows+`
in vec2 plane;
uniform bool alphaBG;
uniform vec2 pixels;
out vec4 color;
uniform highp sampler2D underside;
float penumbra(sampler2D z,vec3 center,vec3 planeNormal,float angular,float margin,int count){
 // 按半径的对数取样，按遮挡面到桌面的高度估计每个小圆斑的投影。
 float t0=.004,rMax=.89;
 vec2 v=spin(6.28*dither(gl_FragCoord.xy))*vec2(1.,0.);
 float result=0.;
 vec2 uv=.5+center.xy/side;
 float s0=.5-center.z/depth;
 for(int k=0;k<84;k++){
    if(k>=count)break;
    float f=(float(k)+.5)/float(count);
    float s=t0*pow(rMax/t0,f);
    vec2 off=s*v;
    float pd=depth*(s0-texture(z,uv+off/side).x);
    float h=dot(planeNormal,vec3(off,pd));
    float w=margin+angular*max(.0,h);
    float a=s/w;
    float value=2.*a*a*exp(-a*a);
    if(h>-.004&&h<2.32&&pd>-.03)result+=value;
    v=golden*v;
 }
 return min(1.25,result*log(rMax/t0)/float(count));
}
void main(){
 if(alphaBG){color=vec4(0.);return;}
 vec3 up=sky[2];
 vec3 p=vec3(plane,(ground-dot(plane,up.xy))/up.z);
 vec3 A=p*sky;
 vec2 skyUV=(gl_FragCoord.xy/pixels-vec2(.29,.78))*vec2(3.4,2.9);
 float grad=exp(-.54*dot(skyUV,skyUV));
 vec3 base=dark?mix(vec3(.071,.073,.078),vec3(.217,.221,.226),grad):mix(vec3(.828,.810,.775),vec3(.993,.990,.976),grad);
 float amb=0.,ink=0.,foot=0.;
 if(length(plane)<2.49){
    vec3 q=p*lamp;
    ink=penumbra(directMap,q,up*lamp,.37,.025,moving?18:72);
    amb=penumbra(zenithMap,A,vec3(0,0,1),.65,.041,moving?16:64);
    float h=(.5-texture(underside,.5+A.xy/side).x)*depth-A.z;
    foot=smoothstep(-.028,-.001,h)*exp(-6.2*max(.0,h));
    float area=penumbra(underside,A,vec3(0,0,1),.43,.012,moving?19:60);
    foot=foot*.55+area*.45;
    amb*=1.-smoothstep(1.65,2.38,length(plane));
    ink*=1.-smoothstep(1.68,2.44,length(plane));
 }
 float wide=exp(-1.9*dot(A.xy,A.xy));
 float grain=(dither(gl_FragCoord.xy)-.5)*.009;
 vec3 shade=(.234*ink+.155*amb+.46*foot+.041*wide)*vec3(.95,.982,1.);
 base*=exp(-shade*(dark?1.45:1.));
 color=vec4(base+grain,1.);
}`;
const foldVS=common+`
layout(location=0) in vec3 a;
layout(location=1) in vec3 n;
layout(location=2) in vec2 uv;
layout(location=3) in vec3 boundary;
layout(location=4) in vec3 category;
layout(location=5) in float area;
layout(location=6) in vec3 tangent;
layout(location=7) in vec3 arc;
layout(location=8) in vec3 angle;
out vec3 pos,normal,across,edge;
out vec2 atlas;
flat out vec3 flag,bend,crease;
out float ratio;
void main(){
 pos=locate(a);
 gl_Position=screen(pos);
 normal=n*camera;
 across=tangent*camera;
 edge=boundary/radius;
 atlas=uv;
 flag=category;
 ratio=area;
 bend=arc;
 crease=angle;
}`;
const reflectors=`
uniform highp sampler2D frontMap;
uniform highp sampler2D noiseMap;
uniform float angle,exposure;
uniform int surface;
uniform bool creases,stress,mesh,difference;
float rectangle(vec3 v,vec3 axis,vec3 up,vec2 halfsize,float blur){
 float near=dot(v,axis);
 vec3 right=normalize(cross(up,axis));
 vec2 d=abs(vec2(dot(v,right),dot(v,cross(axis,right))))-halfsize*near;
 return (1.-smoothstep(-blur,blur,max(d.x,d.y)))*smoothstep(.05,.38,near);
}
vec3 studio(vec3 V,vec3 P,float r){
 // 长条反光板、留黑处、对面墙和由低处反射的暖光。
 V=normalize(V+.105*P);
 vec2 pt=spin(angle)*V.xy;
 vec3 v=vec3(pt,V.z);
 float elevation=dot(v,vec3(.0,.845,.535));
 float soft=.5+.5*elevation;
 float skirt=1.-smoothstep(-.24-r*.25,.10+r*.25,elevation);
 vec3 base=mix(vec3(.041,.054,.083),vec3(.86,.925,1.04),soft*soft);
 vec3 floorColor=mix(vec3(.115,.105,.104),vec3(.60,.528,.439),smoothstep(-.65,.05,elevation));
 base=mix(base,floorColor,skirt*(dark?.35:.80));
 base*=1.-.72*rectangle(v,normalize(vec3(.57,.1,.75)),vec3(0,1,0),vec2(.39,.95),r*1.3+.05);
 float box=rectangle(v,normalize(vec3(-.72,.55,.43)),vec3(.15,1.,-.14),vec2(.4,1.22),r+.033);
 float lid=rectangle(v,normalize(vec3(.14,.87,-.54)),vec3(-1.,.34,.19),vec2(.31,1.32),r+.09);
 float right=rectangle(v,normalize(vec3(.94,.08,-.54)),vec3(.32,.94,.27),vec2(.16,1.62),r+.035);
 float back=rectangle(v,normalize(vec3(-.18,-.22,-1.)),vec3(.1,1.,.06),vec2(.58,.12),r+.058);
 float cut=rectangle(v,normalize(vec3(-.53,-.69,.46)),vec3(-.97,.24,.3),vec2(.06,.88),r+.014);
 base+=vec3(1.0,.948,.863)*(box*3.6+back*1.95);
 base+=vec3(.86,.935,1.)*(lid*4.0+right*5.4+cut*1.46);
 base+=vec3(2.7,2.17,1.6)*pow(sat(dot(v,normalize(vec3(.52,.51,.68)))),70.);
 base+=vec3(.11,.14,.16)*smoothstep(.55,1.,abs(v.x));
 return base;
}
vec3 palette(float phase){
 vec3 a=vec3(.58,.46,.41);
 vec3 b=vec3(.42,.31,.38);
 return a+b*cos(6.283*(phase*vec3(.91,1.24,1.)+vec3(-.044,.08,.28)));
}
float contact(vec3 p,vec3 n){
 vec2 uv=.5+shift+p.xy/span;
 vec2 dir=spin(6.28*dither(gl_FragCoord.xy))*vec2(1.,0.);
 float sum=0.;
 int taps=moving?9:20;
 for(int k=0;k<20;k++){
   if(k>=taps)break;
   float s=(float(k)+.45)/float(taps);
   float r=.003+s*s*.23;
   vec2 u=uv+dir*(r/span);
   float z=(.5-texture(frontMap,u).r)*depth;
   vec3 ray=vec3(dir*r,z-p.z);
   float len=length(ray);
   sum+=sat((dot(n,ray)-.0012)/max(len,.00001))*(1.-smoothstep(.06,.52,len));
   dir=golden*dir;
 }
 return min(1.,sum*(2.4/float(taps)));
}
vec3 printColor(vec2 uv,vec3 p,vec3 n,vec3 face,vec3 t,float ridge,bool rim,inout float rough,inout float coat){
 vec4 grain=texture(noiseMap,uv*(surface==5?.62:.86));
 vec4 patina=texture(noiseMap,uv*.38+vec2(.07,.19));
 vec4 mat=texture(noiseMap,uv*2.4);
 float h=.58*patina.g+.28*grain.g+.14*mat.g;
 float fleck=grain.a-.5;
 rough=.23;
 coat=1.;
 if(surface==0){
   coat=.0;rough=.54;
   vec3 ink=gl_FrontFacing?vec3(.859,.824,.739):vec3(.67,.588,.488);
   return ink*(.965+.05*h+.070*fleck+.052*(mat.r-.5));
 }
 if(surface==1){
   rough=.133+.075*grain.g;
   return vec3(.84,.868,.89)*(.96+.062*grain.r+.05*fleck);
 }
 if(surface==2){
   rough=.28+.19*h;
   return mix(vec3(.022,.023,.027),vec3(.088,.097,.116),h*h)*(.92+.21*grain.r+fleck*.26);
 }
 if(surface==3){
   float ox=smoothstep(.538,.74,.84*h+.12*mat.b+.045*mat.r)*.92;
   rough=.255+.19*ox;
   coat=1.-.7*ox;
   return mix(vec3(.49,.255,.126)*(.69+.49*grain.g+.38*fleck),vec3(.044,.203,.168)*(.74+.52*mat.a),ox);
 }
 if(surface==4){
   rough=.185+.102*h;
   return vec3(.79,.50,.181)*(.90+.16*grain.r+.09*grain.a);
 }
 if(surface==5){
   rough=.2+.31*grain.g;
   float alloy=smoothstep(.066,.92,grain.b);
   return mix(vec3(.074,.083,.096),vec3(.40,.42,.43),alloy)*(.89+.18*patina.g+.17*fleck);
 }
 float w=.47*length(uv-vec2(.07,-.27))+.26*uv.x+.15*uv.y+.55*h+.035*grain.b+.066*ridge;
 vec3 hue=palette(w*1.2+.46);
 rough=.205+.135*h;
 return mix(vec3(.493,.477,.451),hue,.86)*(.87+.14*grain.r+.12*grain.a);
}
vec3 tone(vec3 x){
 // 压高光，保留深部颜色。
 x=max(vec3(0.),x);
 vec3 q=(x*(1.94*x+.18))/(x*(1.84*x+.73)+.217);
 return pow(clamp(q,0.,1.),vec3(.454545));
}
`;
const foldFS=common+shadows+reflectors+`
in vec3 pos,normal,across,edge;
in vec2 atlas;
flat in vec3 flag,bend,crease;
in float ratio;
out vec4 color;
void main(){
 bool rim=ratio<0.;
 float signFace=gl_FrontFacing?1.:-1.;
 vec3 normal0=normalize(normal);
 vec3 N=normal0*signFace;
 vec3 face=normalize(cross(dFdx(pos),dFdy(pos)));
 vec3 closeUp=abs(flag);
 vec3 stepLength=max(fwidth(edge),vec3(1.e-6));
 vec3 border=1.-smoothstep(vec3(.0),vec3(.0022)+stepLength*.28,edge);
 vec3 pen=1.-smoothstep(stepLength*.25,stepLength*1.43,edge);
 float ridge=max(max(border.x*abs(bend.x),border.y*abs(bend.y)),border.z*abs(bend.z));
 vec3 pushed=vec3(0.);
 for(int j=0;j<3;j++){
   vec3 gx=dFdx(pos),gy=dFdy(pos);
   vec2 dg=vec2(dFdx(edge[j]),dFdy(edge[j]));
   vec3 dir=cross(face,gx*(-dg.y)+gy*dg.x);
   float strength=border[j]*bend[j];
   pushed+=dir*strength*signFace/max(length(dir),1.e-14);
 }
 vec3 shadeNormal=normalize(N+pushed*.87);
 vec3 brush=normalize(across-N*dot(across,N));
 vec3 lateral=cross(N,brush);
 vec4 noiseA=texture(noiseMap,atlas*.861);
 vec4 noiseB=texture(noiseMap,atlas*1.726);
 float rough,coat;
 vec3 pigment=printColor(atlas,pos,N,face,brush,ridge,rim,rough,coat);
 float bump=surface==5?.079:surface==2?.067:surface==3?.052:surface==0?.037:.023;
 vec3 grain=lateral*(noiseA.r-.5)+brush*(noiseB.a-.5)*.58;
 if(surface==5)grain+=vec3(brush*(noiseA.b-.5)+lateral*(noiseB.b-.5));
 vec3 n=normalize(shadeNormal+bump*grain);
 vec3 eye=normalize(vec3(-pos.xy*.092,1.));
 vec3 light=lamp[2];
 float nl=dot(n,light),towards=sat(dot(n,eye));
 vec3 R=reflect(-eye,n);
 vec3 q=pos+face*.001;
 float shadowA=shadow(directMap,q*lamp,.21,.68,.0012,moving?8:26);
 float shadowB=shadow(zenithMap,q*sky,.27,.84,.0011,moving?6:19);
 float self=contact(pos,N);
 float skyFacing=dot(n,sky[2])*.5+.5;
 float visibility=(1.-.47*shadowB)*(1.-.76*self);
 float hit=sat(.15+.85*nl)*(1.-shadowA);
 vec3 incoming=studio(R,pos,rough);
 vec3 diffuse=(vec3(.095,.103,.125)+skyFacing*vec3(.295,.294,.29))*visibility+hit*vec3(.78,.72,.61);
 vec3 specular=mix(incoming,vec3(.55,.51,.48),rough*.31)*visibility*(1.-shadowA*(.24+.41*sat(dot(R,light))));
 vec3 F=mix(pigment,vec3(.989),.865*pow(1.-towards,4.8));
 vec3 col=mix(pigment*diffuse+.028*specular,F*specular+pigment*(.026*diffuse),coat);
 if(surface==0){col+=vec3(.13,.1,.08)*sat(-nl)*visibility;col*=.92+.14*skyFacing+.18*(nl-.58);col*=1.-.19*ridge;}
 if(rim)col*=.72;
 col+=.057*vec3(1.,.89,.72)*visibility*ridge;
 if(surface==6)col*=.77;
 col=tone(col*exposure*.78);
 if(stress&&!rim){
    float amt=sat(abs(ratio-1.)/.016);
    vec3 bg=mix(vec3(.92,.905,.838),ratio>1.?vec3(.787,.156,.078):vec3(.024,.362,.574),sqrt(amt));
    col=bg*(.72+.13*nl+.15*visibility);
 }
 if(difference&&!rim){
    float value=sat(ratio/.08);
    vec3 a=mix(vec3(.085,.354,.398),vec3(.565,.808,.738),smoothstep(0.,.28,value));
    vec3 b=mix(vec3(.973,.799,.45),vec3(.807,.201,.11),smoothstep(.54,1.,value));
    col=mix(a,b,smoothstep(.25,.55,value))*(.74+.10*nl+.16*visibility);
 }
 if(mesh&&!rim)col=mix(col,vec3(.115,.20,.227),.58*max(max(pen.x,pen.y),pen.z));
 if(creases&&!rim){
   vec3 width=smoothstep(vec3(1.),vec3(1.01),abs(flag))*pen;
   float l=sat(dot(width,vec3(1.)));
   float side=dot(width,flag);
   vec3 ink=side>0.?vec3(.906,.322,.166):vec3(.017,.605,.667);
   col=mix(col,ink,l*.94);
 }
 color=vec4(col+vec3(dither(gl_FragCoord.xy)-.5)*.006,1.);
}`;
return {mapVS,empty,planeVS,planeFS,foldVS,foldFS};
})();
