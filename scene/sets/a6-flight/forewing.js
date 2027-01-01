// 振翅时的局部坐标与斑纹。翅膜和覆在上面的两层鳞使用同一套轮廓和时间。
export const flap=`
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform float lift,slow,phase,side,bend;
vec3 flit(vec2 ab,float hind){
  float h=ab.y;
  float x=ab.x;
  float wave=phase-.611*h+.168*x-.37*hind;
  float roll=lift+slow*(.54*sin(wave)+.144*sin(wave+.827));
  float fold=.028*hind+.092*x+.093*h*h-.072*hind*h+.109*bend*h*h;
  roll+=.161*hind+.191*slow*x+.11*bend*h;
  // 翼尖在下拍折回，前缘先到。后翅小尾还会再多留一点角速度。
  float sweep=.13*h*h*sin(wave)*slow;
  float cosA=cos(roll),sinA=sin(roll);
  return vec3(x+sweep,h*cosA-fold*sinA,side*(h*sinA+fold*cosA));
}`;

export const band=`
uniform float shimmer;
float spot(vec2 x,vec2 scale){return 1.-smoothstep(.78,1.07,length(x/scale));}
float imprint(vec2 ab,vec3 mark,out float powder){
  float u=mark.x,r=mark.y,h=mark.z;
  float stretch=mix(u*14.6,u*12.,h);
  float shift=.31*sin(r*5.02+1.82*u)+.152*sin(ab.x*2.73);
  float rib=abs(fract(stretch+shift+.5)-.5);
  float w=.049+.13*(1.-smoothstep(.11,.86,r));
  float a=.023+min(.036,fwidth(stretch)*.27);
  float veins=1.-smoothstep(w-a,w+a,rib);
  float trunk=mix(ab.x-.259*ab.y,ab.x+.55*ab.y,h);
  float junction=abs(r-.485-.45*trunk);
  veins=max(veins,(1.-smoothstep(.003,.016,junction))*(1.-smoothstep(.04,.36,abs(trunk))));
  float taper=smoothstep(.06,.155,r)*(1.-smoothstep(.64,.838,r));
  float stripe=1.-smoothstep(.087,.161,abs(r-.54-.105*sin(4.*u+1.01)));
  powder=(.4+.6*stripe)*taper;
  powder*=smoothstep(.02,.13,u)*(1.-smoothstep(.826,.998,u));
  float oval=spot(vec2((rib-.47)*.771,r-.901+.018*sin(25.*u)),vec2(.191,.035));
  float teeth=smoothstep(.936,.989,r)*(.14+.859*pow(.5-.5*cos(TAU2*stretch),4.));
  float cream=oval*(1.-smoothstep(.27,.723,u))+.31*teeth;
  return mix(cream+powder,0.,veins*.93);
}

vec3 pattern(vec2 ab,vec3 mark,float speck,vec3 glint,float factor,vec3 N){
  float h=mark.z;
  float powder=0.;
  float mask=imprint(ab,mark,powder);
  vec3 V=vec3(.003,.007,.018);
  vec3 silk=mix(vec3(.006,.183,.286),vec3(.039,.39,.294),smoothstep(.039,.7,ab.y-.231*ab.x));
  silk=mix(silk,vec3(.047,.113,.352),smoothstep(.05,.69,-ab.x));
  vec3 mosaic=V+(vec3(.214,.711,.979)*min(glint,vec3(2.1))*(.27+.684*factor)+silk)*powder;
  vec3 c=mix(V,mosaic,clamp(mask*1.218,0.,1.));
  c+=vec3(1.,.676,.287)*max(0.,mask-.97*powder)*.881;
  c+=vec3(.154,.257,.283)*glint*.048*factor;
  c+=vec3(.013,.025,.043)*pow(.5+.5*N.y,2.);
  // 前翅象牙斑、后翅橘红月牙与小眼斑。
  if(h<.5){
    float cloud=spot(ab-vec2(.34,.88),vec2(.038,.054))
      +spot(ab-vec2(.227,.904),vec2(.027,.04))
      +spot(ab-vec2(.069,.794),vec2(.034,.064))
      +spot(ab-vec2(.122,.83),vec2(.011,.028));
    c=mix(c,vec3(.87,.764,.408),.94*cloud);
  }else{
    vec2 d=ab-vec2(-.521,.429);
    float a=length(d*vec2(1.11,.934));
    float eye=1.-smoothstep(.098,.123,a);
    c=mix(c,vec3(.921,.34,.039),eye);
    c=mix(c,V,1.-smoothstep(.067,.082,length(d-vec2(.007,.022))));
    c+=vec3(.07,.332,.39)*spot(d-vec2(.024,.012),vec2(.033));
    c+=vec3(.937,.631,.213)*spot(d-vec2(.007,.036),vec2(.012));
    float crescent=spot(ab-vec2(-.44,.263),vec2(.056,.049))+spot(ab-vec2(-.273,.129),vec2(.048,.021));
    c=mix(c,vec3(.911,.11,.071),.95*crescent);
    c+=vec3(.49,.378,.108)*spot(ab-vec2(-.935,.645),vec2(.039,.016));
  }
  c*=.716+.47*speck+.051*shimmer;
  float rim=smoothstep(.971,1.,mark.y);
  c+=vec3(.529,.286,.11)*rim*rim;
  return c;
}`;
