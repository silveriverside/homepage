const lipScreen=`#version 300 es
precision highp float;
out vec2 uv;
void main(){
 vec2 v=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 uv=v;gl_Position=vec4(2.*v-1.,0.,1.);
}`;
const lipNoise=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 rgba;
float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.11369,.13787));
 p3+=dot(p3,p3.yzx+31.32);
 return fract((p3.x+p3.y)*p3.z);
}
float grain(vec2 v){
 vec2 i=floor(v),q=fract(v);q=q*q*(3.-2.*q);
 return mix(mix(hash(i),hash(i+vec2(1,0)),q.x),mix(hash(i+vec2(0,1)),hash(i+1.),q.x),q.y);
}
vec2 site(vec2 c){return c+.5+.81*(vec2(hash(c),hash(c+35.21))-.5);}
void main(){
 vec2 p=uv*36.;
 vec2 l=floor(p),dp=vec2(0.);float d=5.,s=5.,dd=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
   vec2 m=l+vec2(i,j);
   vec2 e=site(m)-p;
   float h=dot(e,e);
   if(h<d){s=d;d=h;dp=e;dd=hash(m+66.7);}
   else s=min(s,h);
 }
 vec2 dip=dp*min(1.,(s-d)*2.1)*(.5+.66*dd);
 float cloud=grain(uv*5.)*.48+.24*grain(uv*12.)+.15*grain(uv*31.)+.082*grain(uv*114.)+.05*grain(uv*314.);
 vec2 z=p*4.;float r=grain(z);
 vec2 f=vec2(grain(z+vec2(.2,0)),grain(z+vec2(0,.2)))-r;
 vec2 n=dip+f*.48+.19*vec2(hash(gl_FragCoord.xy)-.5,hash(gl_FragCoord.xy+61.)-.5);
 rgba=vec4(.5+n*.67,clamp(cloud,0.,1.),hash(gl_FragCoord.xy+12.));
}`;
const lipVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 flatPoint;
layout(location=3) in vec2 label;
layout(location=4) in vec3 bc;
layout(location=5) in vec2 weights;
uniform mat3 basis;
uniform vec3 center;
uniform vec2 gain;
out vec3 world,ns,bary;
out vec2 st,flags,shield;
void main(){
 vec3 q=basis*(pos-center);
 gl_Position=vec4(q.xy*gain,-q.z*.21,1.);
 ns=normal;world=pos;st=flatPoint;flags=label;bary=bc;shield=weights;
}`;
const lipDepthVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
uniform mat3 base;
void main(){
 vec3 v=base*pos;
 gl_Position=vec4(v.xy*.484375,-v.z*.25,1.);
}`;
const lipDepthFS=`#version 300 es
precision highp float;
void main(){}`;
const lipFx=`
float rnd(vec2 v){return fract(52.982*fract(.06711056*v.x+.00583715*v.y));}
vec3 tone(vec3 x){
 x=max(x,vec3(0.));
 return pow(clamp((x*(2.22*x+.085))/(x*(2.35*x+.59)+.155),0.,1.),vec3(.4545));
}
float sat(float x){return clamp(x,0.,1.);}
float sq(float n){return n*n;}
float zone(float x,float span,float feather){return 1.-smoothstep(span-feather,span+feather,abs(x));}
`;
const lipBrass=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 ns,world,bary;
in vec2 st,flags,shield;
out vec4 rgba;
uniform sampler2D grainMap;
uniform sampler2DShadow sunMap,edgeMap;
uniform mat3 sun,backFill;
uniform vec3 eye,cutN,cutOrigin;
uniform vec2 orbitLight;
uniform int mat,detail,shadowed,showGrid,cut,eco;
uniform float density,planeSpan;
`+lipFx+`
float coverage(vec3 p,float bias,sampler2DShadow depth){
 vec3 q=vec3(.5+.2421875*p.xy,.5-.125*p.z-bias);
 float k=0.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++)
   k+=texture(depth,q+vec3(float(i)*.00152,float(j)*.00152,0.));
 return k/9.;
}
float softPanel(vec3 d,vec3 n,vec3 x,vec2 size,float s){
 float m=dot(d,n);vec2 p=vec2(dot(d,x),dot(d,cross(n,x)))/max(.01,m);
 return smoothstep(.0,.4,m)*zone(p.x,size.x,s)*zone(p.y,size.y,s);
}
vec3 sheetMetal(vec3 a,float age,float shade,float flake,float face,float spot){
 if(mat==1)return mix(vec3(.84,.867,.896),vec3(.38,.44,.45),age*.3);
 if(mat==2)return mix(vec3(.129,.147,.17),vec3(.23,.195,.163),smoothstep(.33,.72,age+.23*spot));
 if(mat==3)return mix(vec3(.65,.384,.17)*.78,vec3(.109,.29,.218),smoothstep(.53,.74,age+spot*.087));
 if(mat==4)return vec3(.942,.623,.23)*(.89+.27*flake);
 if(mat==5){
   float f=dot(a,vec3(.82,.32,.2))*34.;
   float k=dot(a,vec3(-.42,.92,.19))*62.;
   float z=max(zone(fract(f)-.5,.053,.025),zone(fract(k)-.5,.12,.03));
   return mix(vec3(.275,.326,.373),vec3(.651,.664,.663),.22*flake+.58*z);
 }
 if(mat==6){
   float t=(.46*age+.3*flake+.22*spot+.105*a.y+.026*a.x)*12.;
   return .38+.31*cos(t+vec3(.0,2.12,4.10))+.05*face;
 }
 if(mat==7)return vec3(.875,.369,.202)*(.86+.3*flake);
 vec3 base=mix(vec3(.71,.239,.109),vec3(.99,.625,.309),.68*face+.24*spot);
 vec3 patina=mix(vec3(.015,.072,.067),vec3(.066,.315,.282),smoothstep(.42,.66,age+.16*spot));
 float stain=smoothstep(.507,.637,age-.12*face+.051*shade+.077*flake);
 return mix(base*(.70+.31*flake),patina,stain);
}
void main(){
 float side=dot(world-cutOrigin,cutN);
 if(cut==1&&side>.0000006)discard;
 vec3 face=normalize(cross(dFdx(world),dFdy(world)));
 float blocked=dot(ns,eye)>.0?shield.x:shield.y;
 vec3 n=normalize(ns);n=dot(n,eye)<0.?-n:n;
 if(dot(face,n)<0.)face=-face;
 float turn=abs(dot(face,n));
 float edge=1.-smoothstep(.0,.67,flags.x/max(fwidth(flags.x),.00005));
 n=normalize(mix(n,face,detail==1?.43:.042));
 vec4 m=texture(grainMap,st*.264+.5),v=texture(grainMap,st*.53+vec2(.46,.09));
 vec4 o=texture(grainMap,st*2.18+.21);
 vec4 chip=texture(grainMap,st*7.9);
 vec3 px=dFdx(world),py=dFdy(world);
 vec2 sx=dFdx(st),sy=dFdy(st);
 float hand=sign(sx.x*sy.y-sx.y*sy.x);
 vec3 t=normalize((px*sy.y-py*sx.y)*hand+vec3(1.e-14));
 vec3 b=normalize((py*sx.x-px*sy.x)*hand+vec3(1.e-14));
 float rough=mat==1?.082:mat==2?.34:mat==3?.27:mat==5?.31:mat==6?.145:.174;
 float age=.44*m.z+.24*v.z+.18*o.z+.14*chip.z-.018+blocked*.075;
 float spot=.58*o.z+.42*chip.z;
 float pat=mat==0?smoothstep(.495,.635,age+.073*spot):0.;
 float textureAmt=(mat==1?.24:1.)*(detail==1?.72:1.);
 rough+=(v.z-.5)*.158+.135*pat+(chip.w-.5)*.05;
 vec2 dents=(o.xy-.5)*.096+(v.xy-.5)*.109+(chip.xy-.5)*.055;
 n=normalize(n+textureAmt*(dents.x*t+dents.y*b));
 vec3 d=reflect(-eye,n);
 float c=orbitLight.x,s=orbitLight.y;
 d.xy=vec2(c*d.x+s*d.y,c*d.y-s*d.x);
 float f=sat(dot(n,eye)),rim=pow(1.-f,4.);
 float sh=1.,glow=1.;
 if(shadowed==1){
   sh=coverage(sun*(world+n*.004),.0008,sunMap);
   glow=coverage(backFill*(world+n*.003),.0006,edgeMap);
 }
 float dark=1.-sh*.65-glow*.35;
 vec3 F=sheetMetal(vec3(st,0.),age,dark,mix(o.z,chip.z,.58),rim,spot);
 float r=max(.066,rough);
 vec3 e=mix(vec3(.058,.051,.049),vec3(.114,.134,.141),smoothstep(-.16,.27,d.z));
 float ground=sat(-d.z);
 e+=vec3(.068,.04,.019)*ground;
 e+=vec3(1.,.922,.785)*(.12+sh*.88)*3.45*softPanel(d,normalize(vec3(-.65,-.5,.78)),normalize(vec3(-.5,.65,0.)),vec2(.88,.31),r*1.82);
 e+=vec3(.572,.807,1.)*(.11+glow*.89)*3.6*softPanel(d,normalize(vec3(.61,.67,.57)),normalize(vec3(.67,-.61,0.)),vec2(1.1,.148),r*1.27);
 e+=vec3(.99,.807,.58)*(.12+.88*sh)*1.97*softPanel(d,normalize(vec3(.92,-.47,.0)),vec3(0.,0.,1.),vec2(.56,.082),r*1.29);
 e+=vec3(.664,.87,.982)*1.37*softPanel(d,normalize(vec3(-.88,.63,.15)),normalize(vec3(.63,.88,.0)),vec2(.123,.905),r*1.64);
 e+=vec3(1.,.872,.651)*4.34*softPanel(d,normalize(vec3(.17,-.35,.96)),normalize(vec3(.35,.17,.0)),vec2(.57,.065),r*.91)*(.4+.6*sh);
 e+=vec3(.47,.41,.334)*sat(d.y+.12)*zone(d.z-.082,.142,.141+r);
 e+=vec3(.235,.131,.076)*zone(d.z+.54,.101,.095+r)*(.6+.4*sin(4.*d.x));
 e*=1.-.46*smoothstep(.24,.51,r);
 float a=sat(.5+.5*n.z)*(.23+.77*sh);
 vec3 fres=mix(F,vec3(.91),rim*.8);
 vec3 color=e*fres*(1.-.52*dark)+F*(.026+.138*a+.041*glow);
 if(mat==0)color+=pat*vec3(.008,.027,.021)*(.36+.64*a);
 color*=1.-.815*smoothstep(.0,.412,blocked);
 if(flags.x<-.05){
    color=mix(color,F*(.19+1.68*e)+vec3(.031),.81);
 }else color+=vec3(.36,.23,.157)*edge*(.26+sh*.23);
 if(detail==1){
   vec3 accent=mix(vec3(.91,.412,.172),vec3(.096,.332,.305),flags.y);
   color=mix(color,accent*(vec3(.163+.21*a)+e*.96),mat==0?.53:.12);
   if(cut==1){
     float depth=max(0.,-side/planeSpan);
     color*=.54*exp(-depth*1.65)+.123;
     color+=accent*exp(-depth*17.)*.086;
   }
 }
 vec3 display=tone(color*(detail==1?1.17:1.075));
 if(showGrid==1){
    vec3 d0=smoothstep(vec3(.22),vec3(1.22),bary/max(fwidth(bary),vec3(.000001)));
    display=mix(display,vec3(.963,.928,.789),.49*(1.-min(d0.x,min(d0.y,d0.z))));
 }
 float pix=rnd(gl_FragCoord.xy)-.5;
 display+=pix*(.008+(detail==1?.014:.025)*textureAmt);
 rgba=vec4(display,1.);
}`;
const lipFloor=`#version 300 es
precision highp float;
in vec2 uv;
out vec4 rgba;
uniform vec2 focus;
uniform float aspect,low;
uniform int detail;
void main(){
 vec2 q=uv-focus,p=q*vec2(aspect,1.);
 float t=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
 if(detail==1){
    vec3 c=mix(vec3(.034,.06,.069),vec3(.155,.203,.207),exp(-2.0*dot(p,p))*.52+.24*uv.y);
    rgba=vec4(c+t*.011,1.);
 }else{
    float shade=exp(-dot(vec2(q.x,q.y*1.14),vec2(q.x,q.y*1.14))*4.8);
    vec3 c=mix(vec3(.056,.077,.086),vec3(.215,.234,.214),shade*.64+uv.y*.24);
    float d=dot(vec2(q.x/.327,(uv.y-low)/.062),vec2(q.x/.327,(uv.y-low)/.062));
    float a=dot(vec2(q.x/.214,(uv.y-low)/.035),vec2(q.x/.214,(uv.y-low)/.035));
    c*=1.-.065*exp(-d)-.061*exp(-a);
    rgba=vec4(c+t*.012,1.);
 }
}`;
const lipLinesVS=`#version 300 es
precision highp float;
layout(location=0) in vec2 coord;
layout(location=1) in vec4 val;
out vec4 ink;
void main(){
 gl_Position=vec4(coord,0.,1.);
 ink=val;
}`;
const lipLinesFS=`#version 300 es
precision highp float;
in vec4 ink;out vec4 rgba;
void main(){rgba=ink;}`;
function shaderProgram(gl,v,f){
 const p=gl.createProgram();
 for(const [kind,code] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    const sh=gl.createShader(kind);gl.shaderSource(sh,code);gl.compileShader(sh);
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p,sh);gl.deleteShader(sh);
 }
 gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const entries={};
 for(let k=0;k<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);k++){
    const u=gl.getActiveUniform(p,k);entries[u.name]=[u.type,gl.getUniformLocation(p,u.name)];
 }
 return args=>{
   gl.useProgram(p);
   for(const key in args){
      const pair=entries[key];if(!pair)continue;
      const [kind,loc]=pair,x=args[key];
      switch(kind){
       case gl.FLOAT_MAT3: gl.uniformMatrix3fv(loc,false,[0,1,2].flatMap(i=>x.map(r=>r[i])));break;
       case gl.FLOAT_VEC3: gl.uniform3fv(loc,x);break;
       case gl.FLOAT_VEC2: gl.uniform2fv(loc,x);break;
       case gl.FLOAT: gl.uniform1f(loc,x);break;
       default: gl.uniform1i(loc,x);
      }
   }
 }
}
function bufferLayout(gl,sizes){
 const vao=gl.createVertexArray(),buf=gl.createBuffer(),width=sizes.reduce((a,b)=>a+b);
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,buf);
 let p=0;
 sizes.forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,width*4,p*4);p+=n});
 gl.bindVertexArray(null);
 return {bind(input){
    gl.bindVertexArray(vao);
    if(input){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,input,gl.DYNAMIC_DRAW)}
 }};
}
function piece(a,vertices,isDetail,time){
 const T=isDetail?a.topo.t:a.t;
 const count=vertices.length/3,limit=T.length;
 const shades=new Float32Array(count*3),data=new Float32Array((limit+(isDetail?0:a.rim.length*36))*15);
 const input=isDetail?a.input:a.positions;
 const labels=new Float32Array(count*2);
 if(!isDetail){
    for(let i=0;i<count;i++)labels[2*i]=1;
    for(const i of a.rim)labels[2*i]=0;
 }else{
    for(let i=0;i<count;i++){
       labels[i*2]=a.topo.r[i]>.9999?0:1;
       labels[i*2+1]=ease(-.85,.85,(a.topo.a[i]-132.27)-29*(a.topo.r[i]-.952));
    }
 }
 for(let i=0;i<limit;i+=3){
   const p=T[i]*3,q=T[i+1]*3,r=T[i+2]*3;
   const b0=vertices[q]-vertices[p],b1=vertices[q+1]-vertices[p+1],b2=vertices[q+2]-vertices[p+2];
   const c0=vertices[r]-vertices[p],c1=vertices[r+1]-vertices[p+1],c2=vertices[r+2]-vertices[p+2];
   const x=b1*c2-c1*b2,y=b2*c0-c2*b0,z=b0*c1-c0*b1;
   for(let j=i;j<i+3;j++){let k=T[j]*3;shades[k]+=x;shades[k+1]+=y;shades[k+2]+=z}
 }
 for(let i=0;i<count;i++){
    const k=i*3,s=1/Math.max(1e-17,Math.sqrt(shades[k]*shades[k]+shades[k+1]*shades[k+1]+shades[k+2]*shades[k+2]));
    shades[k]*=s;shades[k+1]*=s;shades[k+2]*=s;
 }
 const L=time*2,step=Math.floor(L),l=L-step;
 for(let i=0,j=0;i<limit;i++,j+=15){
   let id=T[i],k=3*id;
   for(let e=0;e<3;e++){data[j+e]=vertices[k+e];data[j+3+e]=shades[k+e]}
   data[j+6]=isDetail?input[id*2]:input[k]/a.scale;
   data[j+7]=isDetail?input[id*2+1]:input[k+1]/a.scale;
   data[j+8]=labels[id*2];data[j+9]=labels[id*2+1];data[j+10+i%3]=1;
   if(!isDetail){
      let p=(step*count+id)*2,q=((step+(l>0?1:0))*count+id)*2;
      data[j+13]=((1-l)*a.ao[p]+l*a.ao[q])/255;
      data[j+14]=((1-l)*a.ao[p+1]+l*a.ao[q+1])/255;
   }
 }
 if(!isDetail)edging(data,limit*15,vertices,shades,a,a.rim);
 return data;
}
function edging(data,count,X,N,material,border){
 const R=.00345,ring=border.length,depth=6;
 const ringSize=depth+1,points=[];
 for(let i=0;i<ring;i++){
   const k=border[i],n=get(N,k),p=get(X,k),u=get(X,border[(i+1)%ring]),v=get(X,border[(i+ring-1)%ring]);
   const out=direction(outer(direction(minus(u,v)),n));
   for(let j=0;j<ringSize;j++){
      let a=j*Math.PI/depth;
      const normal=plus(scale(n,Math.cos(a)),scale(out,Math.sin(a)));
      points.push([plus(p,scale(normal,R)),normal,k]);
   }
 }
 let j=count;
 function append(i){
    const [v,n,k]=points[i];
    for(let f=0;f<3;f++){data[j+f]=v[f];data[j+3+f]=n[f]}
    data[j+6]=material.positions[k*3]/material.scale;
    data[j+7]=material.positions[k*3+1]/material.scale;
    data[j+8]=-.5;data[j+9]=0.;
    data[j+10]=1;data[j+11]=1;data[j+12]=1;
    data[j+13]=data[j+14]=0.;j+=15;
 }
 for(let i=0;i<ring;i++)for(let l=0;l<depth;l++){
   const j=i*ringSize+l,m=((i+1)%ring)*ringSize+l;
   append(j);append(j+1);append(m);append(m);append(j+1);append(m+1);
 }
}const groundVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 p;
uniform mat3 basis;
uniform vec3 center;
uniform vec2 gain;
uniform float plane,density,span;
out float alpha;
void main(){
 float h=clamp(p.z-plane,.0,2.);
 vec3 foot=vec3(p.xy+vec2(.006+.22*h,.008+.18*h),plane-.012);
 vec3 screen=basis*(foot-center);
 gl_Position=vec4(screen.xy*gain,.0,1.);
 float width=.14+1.65*min(.91,h);
 gl_PointSize=clamp(width*density/span,1.,258.);
 alpha=.014/(width*width+.002)*exp(-2.8*h)*smoothstep(.016,.15,basis[2].z);
}`;
const groundFS=`#version 300 es
precision highp float;
uniform float profile;
in float alpha;
out vec4 rgba;
void main(){
 vec2 v=gl_PointCoord-.5;
 v.y/=max(.12,abs(profile));
 float w=exp(-24.*dot(v,v));
 rgba=vec4(.012,.011,.009,alpha*w);
}`;
function createStudio(canvas,opts={}){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:!!opts.preserve});
 if(!gl)throw Error('此设备需要启用 WebGL2');
 const dbg=gl.getExtension('WEBGL_debug_renderer_info');
 const software=dbg?/SwiftShader|llvmpipe|software raster/i.test(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)):false;
 const shade=shaderProgram(gl,lipVS,lipBrass),base=shaderProgram(gl,lipScreen,lipFloor),shadow=shaderProgram(gl,lipDepthVS,lipDepthFS);
 const ink=shaderProgram(gl,lipLinesVS,lipLinesFS),noise=shaderProgram(gl,lipScreen,lipNoise);
 const mesh=bufferLayout(gl,[3,3,2,2,3,2]),stroke=bufferLayout(gl,[2,4]);
 const foot=bufferLayout(gl,[3]),footShader=shaderProgram(gl,groundVS,groundFS);
 const size=software?512:1024;
 const fb=gl.createFramebuffer();
 function texture(unit,depth){
   const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,t);
   const bind=(k,v)=>gl.texParameteri(gl.TEXTURE_2D,k,v);
   bind(gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   bind(gl.TEXTURE_MIN_FILTER,depth?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
   bind(gl.TEXTURE_WRAP_S,depth?gl.CLAMP_TO_EDGE:gl.REPEAT);
   bind(gl.TEXTURE_WRAP_T,depth?gl.CLAMP_TO_EDGE:gl.REPEAT);
   if(depth){
      bind(gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);
      bind(gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
   }else{
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   }
   return t;
 }
 const tile=texture(0,false);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tile,0);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('纹理缓存不可用');
 gl.viewport(0,0,size,size);noise({});gl.drawArrays(gl.TRIANGLES,0,3);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,null,0);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const lights=[texture(1,true),texture(2,true)];
 const room={gl,software};
 function shadowPass(sun,back,count){
   gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.disable(gl.SCISSOR_TEST);gl.enable(gl.DEPTH_TEST);
   gl.viewport(0,0,size,size);
   for(let j=0;j<2;j++){
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,lights[j],0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('投影缓存不可用');
      gl.clear(gl.DEPTH_BUFFER_BIT);
      shadow({base:j===0?sun:back});gl.drawArrays(gl.TRIANGLES,0,count);
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 }
 room.resize=(w,h,ratio=1)=>{
    const W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
    if(canvas.width!==W||canvas.height!==H){canvas.width=W;canvas.height=H}
    room.ratio=ratio;gl.disable(gl.SCISSOR_TEST);gl.clearColor(.071,.091,.098,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
 };
 room.draw=(data,pos,cam,box,options={})=>{
    const {axes,center,span}=cam;
    const scale=room.ratio,{l,t,w,h}=box;
    const left=Math.round(l*scale),bottom=canvas.height-Math.round((t+h)*scale);
    const width=Math.round((l+w)*scale)-left,height=canvas.height-bottom-Math.round(t*scale);
    const aspect=width/height,detail=!!options.micro;
    const array=piece(data,pos,detail,options.t||0);
    mesh.bind(array);
    const lamp=radian*(options.light||0),c=Math.cos(lamp),s=Math.sin(lamp);
    const basis=v=>frameAxes(direction(spun(v,[0,0,1],lamp)),[0,0,1]);
    const sun=basis([-.65,-.5,.78]),backFill=basis([.61,.67,.57]);
    let shadowed=Number(!software&&!options.flatLight);
    if(shadowed)shadowPass(sun,backFill,array.length/15);
    gl.enable(gl.SCISSOR_TEST);gl.scissor(left,bottom,width,height);gl.viewport(left,bottom,width,height);
    gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(null);
    base({focus:[.5,.48],low:cam.ground||.2,aspect,detail:+detail});gl.drawArrays(gl.TRIANGLES,0,3);
    const gain=[2/span,2*aspect/span];
    if(!detail&&axes[2][2]>.012){
       let plane=10;for(let j=2;j<pos.length;j+=3)plane=Math.min(plane,pos[j]);
       foot.bind(pos);footShader({basis:axes,center,gain,plane,density:width,span,profile:axes[2][2]});
       gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
       gl.drawArrays(gl.POINTS,0,pos.length/3);
       gl.disable(gl.BLEND);
    }
    mesh.bind();gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
    shade({basis:axes,center,gain,eye:axes[2],cutN:cam.cutN||[0,0,1],cutOrigin:cam.cutPt||center,
           grainMap:0,sunMap:1,edgeMap:2,shadowed,sun,backFill,orbitLight:[c,s],density:scale,
           mat:options.mat||0,planeSpan:span,detail:+detail,cut:+!!options.cut,showGrid:+!!options.wire,eco:+software});
    gl.drawArrays(gl.TRIANGLES,0,array.length/15);
    gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
    const view=p=>{const k=minus(p,center);return [w/2+w*inner(k,axes[0])/span,h/2-w*inner(k,axes[1])/span]};
    if(options.lines){
      const drawing=pen(w,h);
      options.lines(drawing,view);
      if(drawing.data.length){
        stroke.bind(new Float32Array(drawing.data));
        ink({});gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLES,0,drawing.data.length/6);
        gl.disable(gl.BLEND);gl.bindVertexArray(null);
      }
    }
    return view;
 };
 room.end=()=>{gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DEPTH_TEST)};
 return room;
}
function pen(w,h){
 const data=[];
 const vert=([x,y],c)=>{data.push(2*x/w-1,1-2*y/h,c[0],c[1],c[2],c[3]??1)};
 const line=(a,b,thick,c,d=c)=>{
   const x=b[0]-a[0],y=b[1]-a[1],l=thick*.5/Math.max(.0001,Math.hypot(x,y));
   const p=[a[0]-y*l,a[1]+x*l],q=[a[0]+y*l,a[1]-x*l],r=[p[0]+x,p[1]+y],s=[q[0]+x,q[1]+y];
   vert(p,c);vert(q,c);vert(r,d);vert(q,c);vert(r,d);vert(s,d);
 };
 const dot=([x,y],r,color)=>{
   const m=Math.max(9,Math.round(r*2));
   for(let i=0;i<m;i++){
     let a=i*2*Math.PI/m,b=(i+1)*2*Math.PI/m;
     vert([x,y],color);vert([x+r*Math.cos(a),y+r*Math.sin(a)],color);vert([x+r*Math.cos(b),y+r*Math.sin(b)],color);
   }
 };
 const ring=([x,y],r,l,color,n=52)=>{
   for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n;
      line([x+r*Math.cos(a),y+r*Math.sin(a)],[x+r*Math.cos(b),y+r*Math.sin(b)],l,color);
   }
 };
 return {data,line,dot,ring};
}
function sectionLines(pen,view,body,amount=1){
 const tint=k=>mix([1.,.724,.362],[.30,.895,.833],k);
 for(let pass=0;pass<2;pass++){
   const stroke=amount*(pass===0?5.2:2.4);
   for(let [p,q,x,y] of body){
     const a=view(p),b=view(q);
     const ca=pass===0?[.009,.018,.017,.7]:tint(x),cb=pass===0?ca:tint(y);
     pen.line(a,b,stroke,ca,cb);pen.dot(a,stroke/2,ca);pen.dot(b,stroke/2,cb);
   }
 }
}
function viewModel(X,region,yaw,tilt,z=1){
 const u=yaw*radian,k=tilt*radian;
 const x=[Math.cos(u),Math.sin(u),0],eye=[Math.sin(u)*Math.cos(k),-Math.cos(u)*Math.cos(k),Math.sin(k)];
 const B=[x,direction(outer(eye,x)),eye];
 let left=10,right=-10,top=-10,bottom=10;
 for(let i=0;i<X.length;i+=3){
    const a=x[0]*X[i]+x[1]*X[i+1],b=B[1][0]*X[i]+B[1][1]*X[i+1]+B[1][2]*X[i+2];
    if(a<left)left=a;if(a>right)right=a;if(b>top)top=b;if(b<bottom)bottom=b;
 }
 const span=Math.max((right-left)*1.125,(top-bottom)*1.29*region.w/region.h)/z;
 return {axes:B,center:plus(scale(x,.5*(left+right)),scale(B[1],.5*(bottom+top))),span,
         ground:restrict(.5-.5*(top-bottom)*region.w/(span*region.h)-.01,.03,.75)};
}
function viewPart(f,region,yaw=0,tilt=0,z=1){
 const span=.181*Math.max(1,.85*region.w/region.h)/z;
 return {axes:orbit(f.axes,yaw,tilt),center:f.origin,span,cutN:f.axis,cutPt:f.origin};
}
