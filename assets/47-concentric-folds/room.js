'use strict';
const FoldRoom=(()=>{
const pi=Math.PI,tau=2*pi,rad=pi/180;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=v=>Math.sqrt(dot(v,v));
const scale=(v,x)=>[v[0]*x,v[1]*x,v[2]*x];
const unit=v=>scale(v,1/Math.max(norm(v),1.e-18));
const get=(X,i)=>[X[i*3],X[i*3+1],X[i*3+2]];
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const axis=(yaw,pitch,roll=0)=>{
  const x=yaw*rad,y=pitch*rad,z=roll*rad;
  const u=[Math.cos(x),Math.sin(x),0];
  const w=[Math.sin(x)*Math.cos(y),-Math.cos(x)*Math.cos(y),Math.sin(y)];
  const v=cross(w,u);
  return [add(scale(u,Math.cos(z)),scale(v,Math.sin(z))),sub(scale(v,Math.cos(z)),scale(u,Math.sin(z))),w];
};
const local=(v,b)=>[dot(v,b[0]),dot(v,b[1]),dot(v,b[2])];
const column=b=>[b[0][0],b[1][0],b[2][0],b[0][1],b[1][1],b[2][1],b[0][2],b[1][2],b[2][2]];
const meshCache=new WeakMap();
const stride=16;
function build(p){
 const {n,nr,gap,split,radii:r,folds}=p;
 const count=n+(gap==null?0:1),m=r.length,N=m*count;
 const UV=[],flat=[],T=[],map=[],rim=[],L=[],cl=[],ridges=[];
 const span=tau-(gap||0)*rad;
 const ridge=folds[0],a=i=>(gap||0)*rad*.5+i*span/n;
 for(let j=0;j<count;j++){
    const u=a(j),C=Math.cos(u),S=Math.sin(u);
    for(let i=0;i<m;i++){
       UV.push([C*r[i],S*r[i]]);
       flat.push([C*r[i],S*r[i],0]);
    }
    ridges.push(j*m+ridge);
 }
 function triangle(a,b,c,i){
    T.push([a,b,c]);
    const k=folds.reduce((k,s)=>k+(s<=i?1:0),0);
    map.push(k);
    L.push(norm(cross(sub(flat[b],flat[a]),sub(flat[c],flat[a]))));
 }
 for(let j=0;j<n;j++){
    let q=j*m,s=((j+1)%count)*m;
    for(let i=0;i<m-1;i++){
       const a=q+i,b=a+1,d=s+i,c=d+1;
       if(split==='back'||split==='check'&&(i+j)%2||split==='radial'&&i%2){
          triangle(a,b,d,i);triangle(b,c,d,i);
       }else{
          triangle(a,b,c,i);triangle(a,c,d,i);
       }
       if(!i)rim.push([d,a,0]);
       if(i===m-2)rim.push([b,c,folds.length]);
       const k=folds.reduce((k,x)=>k+(x<=i),0);
       if(gap!=null&&j===0)rim.push([a,b,k]);
       if(gap!=null&&j===n-1)rim.push([c,d,k]);
    }
 }
 const marks=[0,...folds,m-1];
 for(let i=0;i<m;i++){
    let j=1;
    while(marks[j]<i)j++;
    const lo=r[marks[j-1]],hi=r[marks[j]];
    cl.push(j-1+(r[i]-lo)/(hi-lo));
 }
 return {p,n,m,count,N,UV,T,map,rim,L,cl,ridges,
         work:new Float32Array(stride*(T.length*3+rim.length*6))};
}
function mesh(p){
 if(!meshCache.has(p))meshCache.set(p,build(p));
 return meshCache.get(p);
}

function vertexData(m,X,flip=1,thick=.0011){
 const {p,N,T,rim,UV,work,L,map}=m;
 const a=new Array(N),normal=new Array(N*(p.folds.length+1)),corner=new Array(N);
 let floor=8,top=-8;
 for(let i=0;i<N;i++){
   const q=get(X,i);q[2]*=flip;
   a[i]=q;floor=Math.min(floor,q[2]);top=Math.max(top,q[2]);
   corner[i]=[0,0,0];
 }
 const stretch=new Float32Array(T.length);
 for(let j=0;j<T.length;j++){
   const [u,v,w]=T[j],k=N*map[j];
   const e=cross(sub(a[v],a[u]),sub(a[w],a[u]));
   stretch[j]=norm(e)/L[j]-1.;
   const f=unit(e);
   for(let i of T[j]){
      normal[k+i]=normal[k+i]?add(normal[k+i],e):e;
      corner[i]=add(corner[i],f);
   }
 }
 for(let j=0;j<normal.length;j++)if(normal[j])normal[j]=unit(normal[j]);
 for(let j=0;j<N;j++){
   const u=p.folds.indexOf(j%m.m);
   corner[j]=u>=0?unit(add(normal[u*N+j],normal[(u+1)*N+j])):unit(corner[j]);
 }
 let ptr=0;
 const put=(i,n,crease,S,offset=0,side=0)=>{
    const q=a[i],r=i%m.m;
    const off=offset*thick*.5;
    work[ptr++]=q[0]+off*crease[0];work[ptr++]=q[1]+off*crease[1];work[ptr++]=q[2]+off*crease[2];
    work[ptr++]=n[0];work[ptr++]=n[1];work[ptr++]=n[2];
    work[ptr++]=crease[0];work[ptr++]=crease[1];work[ptr++]=crease[2];
    work[ptr++]=UV[i][0];work[ptr++]=UV[i][1];
    work[ptr++]=m.cl[r];work[ptr++]=r/(m.m-1);
    work[ptr++]=Math.floor(i/m.m)/m.n;work[ptr++]=S;work[ptr++]=side;
 };
 for(let j=0;j<T.length;j++){
   const k=N*map[j];
   for(let i of T[j])put(i,normal[k+i],corner[i],stretch[j]);
 }
 if(thick>0)for(let [u,v,k] of rim){
    const n=unit(cross(sub(a[v],a[u]),add(normal[k*N+u],normal[k*N+v])));
    let j=-1;
    for(let i of [u,v,u,u,v,v]){ /* 两个三角形分别盖住纸边的两半。 */
       j++;
       put(i,n,corner[i],0,(j===0||j===1||j===4)?1:-1,1);
    }
 }
 return {data:work.subarray(0,ptr),a,normal,corner,floor,top};
}

const screen=`#version 300 es
precision highp float;
out vec2 v;
void main(){
  v=2.*vec2(gl_VertexID==1?1.:0.,gl_VertexID==2?1.:0.);
  gl_Position=vec4(v*2.-1.,0.,1.);
}`;
const noiseFS=`#version 300 es
precision highp float;
in vec2 v;
out vec4 rgba;
float random2(vec2 uv){
   vec3 l=fract(vec3(uv.xyx)*vec3(.1099,.1393,.1371));
   l+=dot(l,l.yzx+16.48);return fract((l.x+l.y)*l.z);
}
float cn(vec2 a,vec2 size){
   vec2 p=a*size,cell=floor(p),h=fract(p);
   h=h*h*(3.-2.*h);
   return mix(mix(random2(mod(cell,size)),random2(mod(cell+vec2(1.,0.),size)),h.x),
              mix(random2(mod(cell+vec2(0.,1.),size)),random2(mod(cell+1.,size)),h.x),h.y);
}
void main(){
   vec2 a=v;
   vec2 h=vec2(a.x+a.y,a.x-2.*a.y);
   float pulp=.15*cn(h,vec2(32.,66.))+.48*cn(a,vec2(160.,338.))+.37*random2(floor(v*1024.));
   float thread=cn(vec2(a.x*2.+a.y,a.y-a.x),vec2(30.,380.));
   float tuft=cn(a,vec2(828.,55.));
   float fibers=.28*thread+.42*tuft+.30*cn(a.yx,vec2(290.,50.));
   float cloud=.56*cn(a,vec2(6.,5.))+.27*cn(a,vec2(16.,18.))+.17*cn(h,vec2(22.,19.));
   rgba=vec4(pulp,fibers,cloud,thread);
}`;
const depthVS=`#version 300 es
layout(location=0) in vec3 aP;
uniform mat3 beam;
void main(){gl_Position=vec4((beam*aP)*vec3(.67,.67,-.62),1.);}`;
const depthFS=`#version 300 es
precision highp float;
out vec4 rgba;
void main(){rgba=vec4(1.);}`;
const shadeVS=`#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aN;
layout(location=2) in vec3 aM;
layout(location=3) in vec2 aUV;
layout(location=4) in vec4 aDetail;
layout(location=5) in float aSide;
uniform mat3 basis;
uniform vec3 center;
uniform vec2 gain,shift;
uniform float lens;
out vec3 P,N,B,bary;
out vec2 uv;
out vec4 detail;
flat out float side;
void main(){
    P=aPos;N=aN;B=aM;uv=aUV;detail=aDetail;side=aSide;
    vec3 q=basis*(P-center);
    int i=gl_VertexID%3;
    bary=vec3(i==0?1.:0.,i==1?1.:0.,i==2?1.:0.);
    float w=1.-q.z*lens;
    gl_Position=vec4(q.xy*gain+shift*w,-q.z*.33,w);
}`;

const common=`
uniform highp sampler2D grainMap,mapA,mapB;
uniform mat3 beam,topView,basis;
uniform int quality;
uniform float lens;
uniform vec3 center;
float saturate(float x){return clamp(x,0.,1.);}
float noise(vec2 uv){return fract(52.982*fract(dot(uv,vec2(.06711056,.00583715))));}
float shadow(vec3 p,mat3 L,sampler2D dmap,float bias,float spread,int n){
    if(quality==0)return 0.;
    vec3 q=L*p*vec3(.335,.335,-.31)+.5;
    if(any(lessThan(q.xy,vec2(-.08)))||any(greaterThan(q.xy,vec2(1.08))))return 0.;
    float ang=noise(floor(gl_FragCoord.xy))*6.283185;
    vec2 v=vec2(cos(ang),sin(ang));
    const mat2 turn=mat2(-.737369,.67549,-.67549,-.737369);
    float strength=0.,normW=0.;
    float inn=spread>.03?.00042:.0014;
    for(int j=0;j<n;j++){
        float l=(float(j)+.5)/float(n);
        vec2 u=q.xy+v*(inn+spread*l*l);
        v=turn*v;
        float t=textureLod(dmap,clamp(u,0.,1.),0.).r;
        float delta=t>.99998?-.001:q.z-bias-t;
        float r=clamp(delta*.25,.002,spread);
        float weight=1.-smoothstep(r*.12,r*1.76,inn+spread*l*l);
        float w=1.2-l*.65;
        float atten=spread>.03?1./(1.+9.*max(0.,delta)+78.*delta*delta):1.;
        strength+=w*weight*smoothstep(0.,.00061,delta)*max(.0,atten);
        normW+=w;
    }
    return strength/max(.001,normW);
}
`;
const shadeFS=`#version 300 es
precision highp float;
in vec3 P,N,B,bary;
in vec2 uv;
in vec4 detail;
flat in float side;
out vec4 rgba;
uniform int mat,showGrid,stress;
uniform vec3 face,dye;
uniform float crease,trim,gap,foldCount,contrast,focus;
`+common+`
float box(vec3 r,vec3 w,vec3 axis,vec2 size,float blur){
   vec3 c=normalize(w);
   float d=dot(c,r);
   vec3 a=normalize(cross(axis,c)),b=cross(c,a);
   vec2 f=abs(vec2(dot(a,r),dot(b,r)))-size*d;
   return (1.-smoothstep(-blur,blur,max(f.x,f.y)))*smoothstep(.08,.42,d);
}
vec3 studio(vec3 r,vec3 key,float blur){
   vec3 h=vec3(0.,0.,1.);
   vec3 b=normalize(cross(h,key));
   vec3 col=mix(vec3(.041,.029,.044),vec3(.225,.29,.36),smoothstep(-.38,.48,r.z));
   col+=vec3(.84,.865,1.)*box(r,-.94*key+.72*h,h,vec2(.85,.25),blur);
   col+=vec3(.4,.7,1.)*box(r,b+.64*h,h,vec2(.6,.6),blur);
   col+=vec3(2.8,2.66,2.41)*box(r,key,h+b*.17,vec2(1.15,.29),blur);
   col+=vec3(1.4,1.385,1.31)*box(r,key+.67*h-.49*b,h,vec2(.54,.105),blur*.7);
   col+=vec3(.84,1.03,1.26)*box(r,-b+.06*h,h,vec2(.18,.83),blur*.65);
   col+=vec3(.285,.21,.17)*smoothstep(.05,.31,-r.z);
   return col;
}
void main(){
   vec3 eye=normalize(transpose(basis)*vec3(0,0,1)-lens*(P-center));
   vec3 n=normalize(N),mid=normalize(B);
   vec3 key=transpose(beam)*vec3(0,0,1);
   vec3 rim=normalize(vec3(-key.xy,.395));
   vec4 paper=texture(grainMap,uv*.65);
   vec4 fine=texture(grainMap,mat2(.8,.6,-.6,.8)*uv*2.9);
   float smallF=.7*paper.r+.3*fine.g-.5;
   float pulp=smallF+.53*(paper.g-.5)+.39*(paper.b-.5)+.24*(fine.r-.5);
   float id=clamp(floor(detail.x+.5),1.,foldCount);
   float measure=abs(detail.x-id),aa=max(fwidth(detail.x),.00005);
   float crown=(1.-smoothstep(.0,.022+.45*aa,measure))*(1.-side);
   float lineShape=(1.-smoothstep(.002,.008+aa,measure))*(1.-side);
   n=normalize(mix(n,mid,.83*crown));
   float sense=dot(n,eye)>=0.?1.:-1.;
   n*=sense;
   n=normalize(n+(mat==1?.045:.015)*vec3(paper.g-.5,smallF,fine.r-.5));
   float nv=saturate(dot(eye,n));
   float nk=dot(n,key);
   float self=shadow(P,beam,mapA,.00024+.0012*(1.-abs(nk)),.0102,14);
   float below=shadow(P,topView,mapB,.001,.02,9);
   float cavity=1.-.22*exp(-measure*10.)*crease*sense*mix(1.,-1.,mod(id+1.,2.));
   vec3 tint=sense>0.?face:dye;
   vec3 R=reflect(-eye,n);
   vec3 sheet=tint*(1.+(mat==1?.27:.102)*pulp);
   float F=pow(1.-nv,4.);
   float fill=(.265+.135*max(0.,n.z))*(1.-.39*below);
   float diff=.94*max(0.,nk)+.097*max(0.,dot(n,rim));
   float subsurface=(mat==0?.15:.05)*max(0.,-nk)*(1.-.6*below);
   vec3 al=vec3(.895,.916,1.09)*fill*sheet+sheet*vec3(1.1,1.,.948)*diff*(1.-.88*self)
         +sqrt(sheet)*subsurface;
   al*=cavity;
   if(mat==1){
       float textureFold=clamp(dot(n,normalize(key+eye)),.0,1.);
       al+=vec3(.076,.079,.078)*pow(textureFold,16.)+.052*F;
       al+=.033*sqrt(sheet)*smoothstep(.48,.95,dot(n,rim));
   }else{
       vec3 env=studio(R,key,mat==0?.123:.077+.081*paper.b);
       if(mat==0){
          al=al*(.95-.31*F)+env*(.063+F*.36)*(1.-.68*self)+sqrt(tint)*F*.18;
          al+=vec3(.12,.215,.315)*smoothstep(.035,.4,nk)*pow(1.-nv,.56)*(1.-self);
          al+=vec3(.17,.25,.316)*pow(max(0.,dot(R,rim)),7.)*(.58+.42*paper.g);
          al+=vec3(.09,.09,.11)*crown;
       }else{
          vec3 metal=tint;
          if(mat==3){
              float burn=1.55*uv.y+.49*sin(uv.x*4.+uv.y*2.)+.31*paper.b+.16*nv;
              metal=mix(tint,vec3(.364,.279,.342)+vec3(.30,.214,.246)*cos(vec3(1.,1.14,1.22)*5.97*burn+vec3(1.25,2.18,3.87)),smoothstep(-.67,.34,burn));
          }
          al=metal*(.058+.91*env*(1.-.86*self))*(.94+.13*paper.g)*cavity+.14*F*env;
          al+=crown*vec3(.12,.103,.087);
       }
   }
   al=mix(al,al*(.76+.08*pulp)+.13*sqrt(tint),side);
   vec3 ink=mix(vec3(.865,.272,.054),vec3(.022,.32,.425),mod(id+1.,2.));
   if(stress!=0){
      vec3 c=detail.w<0.?vec3(.011,.24,.48):vec3(.81,.126,.029);
      al=mix(vec3(.8,.8,.69),c,smoothstep(0.,.004*contrast,abs(detail.w)))*(.8+.22*max(0.,nk));
   }
   if(trim>.001)al=mix(al,ink,.98*trim*lineShape);
   if(focus>0.&&abs(id-focus)<.49){
       float power=1.-smoothstep(.006,.023+aa*1.24,measure);
       al+=vec3(.93,.47,.05)*exp(-measure*18.);
       al=mix(al,vec3(1.,.785,.32),power);
   }
   if(showGrid!=0){
      vec3 v=bary/max(fwidth(bary),vec3(.0001));
      al*=.53+.47*smoothstep(.0,.9,min(min(v.x,v.y),v.z));
   }
   al=max(vec3(0.),al);
   vec3 film=mat<=1?al/(vec3(.86)+.324*al):al/(vec3(.72)+.63*al);
   vec3 srgb=pow(max(film,vec3(.00001)),vec3(.454545));
   rgba=vec4(srgb+(noise(gl_FragCoord.xy)-.5)/220.,1.);
}`;
const floorFS=`#version 300 es
precision highp float;
in vec2 v;
out vec4 rgba;
uniform vec2 gain,shift;
uniform float floorZ;
uniform vec3 bg,base;
uniform vec4 frame;
uniform int masking;
`+common+`
void main(){
    vec3 r=transpose(basis)*vec3((v*2.-1.-shift)/gain,0.);
    vec3 dr=transpose(basis)*vec3(0,0,1)-lens*r;
    float pitch=dr.z;
    float t=(floorZ-center.z-r.z)/max(.0001,pitch);
    vec3 p=center+r+t*dr;
    float ed=smoothstep(.002,.14,pitch)*(1.-smoothstep(1.55,3.,length(p.xy)));
    vec2 f=v-vec2(.51,.54);
    float glow=1.-smoothstep(.02,.79,length(f*vec2(.86,1.)));
    vec3 col=mix(base,bg,smoothstep(.78,.98,v.y)*.38+.34*(1.-glow));
    float paper=(texture(grainMap,v*vec2(2.,1.25)).b-.5)*.018;
    float ground=1.-smoothstep(-1.6,1.,t);
    col+=.022*glow*base-.023*bg*ground;
    if(ed>0.&&quality>0){
       float a=shadow(p,beam,mapA,.00005,.068,22);
       float b=shadow(p,topView,mapB,.00004,.069,17);
       float strength=ed*(.82*a+.83*b);
       col*=1.-min(vec3(.65),vec3(1.,.95,.82)*strength);
    }
    float alpha=1.;
    if(masking==1){
       float h=gl_FragCoord.y;
       float gate=smoothstep(frame.x,frame.y,h)*(1.-smoothstep(frame.z,frame.w,h));
       alpha=1.-gate;
       if(alpha<.001)discard;
    }
    float d=(noise(gl_FragCoord.xy)-.5)*.010;
    rgba=vec4(col+paper+d,alpha);
}`;

function create(canvas,preserve=false){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:!!preserve,depth:true});
 if(!gl)throw Error('浏览器未能启动 WebGL2');
 const ext=gl.getExtension('WEBGL_debug_renderer_info');
 const graphics=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'WebGL 2';
 const low=/SwiftShader|llvmpipe|Software|Basic Render|WARP/i.test(graphics);
 function compile(type,source){
   const q=gl.createShader(type);gl.shaderSource(q,source);gl.compileShader(q);
   if(!gl.getShaderParameter(q,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(q));
   return q;
 }
 function program(a,b){
   const p=gl.createProgram();
   const v=compile(gl.VERTEX_SHADER,a),f=compile(gl.FRAGMENT_SHADER,b);
   gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);
   gl.deleteShader(v);gl.deleteShader(f);
   if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
   const loc={};
   for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
      const u=gl.getActiveUniform(p,i);
      loc[u.name]=[gl.getUniformLocation(p,u.name),u.type];
   }
   return values=>{
      gl.useProgram(p);
      for(const name in loc){
         let value=values[name];
         if(value===undefined)throw Error('缺少参数 '+name);
         const [l,t]=loc[name];
         if(t===gl.INT||t===gl.SAMPLER_2D)gl.uniform1i(l,value);
         else if(t===gl.FLOAT)gl.uniform1f(l,value);
         else if(t===gl.FLOAT_VEC2)gl.uniform2fv(l,value);
         else if(t===gl.FLOAT_VEC3)gl.uniform3fv(l,value);
         else if(t===gl.FLOAT_VEC4)gl.uniform4fv(l,value);
         else if(t===gl.FLOAT_MAT3)gl.uniformMatrix3fv(l,false,column(value));
         else throw Error('未知参数 '+name);
      }
   };
 }
 const depth=program(depthVS,depthFS),noise=program(screen,noiseFS),floor=program(screen,floorFS),paper=program(shadeVS,shadeFS);
 const tex=gl.TEXTURE_2D,fbo=gl.FRAMEBUFFER;
 function target(size,shadow){
    const t=gl.createTexture(),f=gl.createFramebuffer();
    gl.bindTexture(tex,t);
    gl.texImage2D(tex,0,shadow?gl.DEPTH_COMPONENT24:gl.RGBA8,size,size,0,shadow?gl.DEPTH_COMPONENT:gl.RGBA,shadow?gl.UNSIGNED_INT:gl.UNSIGNED_BYTE,null);
    gl.texParameteri(tex,gl.TEXTURE_MAG_FILTER,shadow?gl.NEAREST:gl.LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_MIN_FILTER,shadow?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_S,shadow?gl.CLAMP_TO_EDGE:gl.REPEAT);
    gl.texParameteri(tex,gl.TEXTURE_WRAP_T,shadow?gl.CLAMP_TO_EDGE:gl.REPEAT);
    gl.bindFramebuffer(fbo,f);
    gl.framebufferTexture2D(fbo,shadow?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,tex,t,0);
    if(shadow){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
    if(gl.checkFramebufferStatus(fbo)!==gl.FRAMEBUFFER_COMPLETE)throw Error('创建光照贴图失败');
    gl.bindFramebuffer(fbo,null);
    return {f,t,size};
 }
 const noiseTex=target(1024,false),sunTex=target(1536,true),skyTex=target(1024,true);
 gl.bindFramebuffer(fbo,noiseTex.f);gl.viewport(0,0,noiseTex.size,noiseTex.size);
 noise({});gl.drawArrays(gl.TRIANGLES,0,3);
 gl.bindTexture(tex,noiseTex.t);gl.generateMipmap(tex);gl.bindFramebuffer(fbo,null);
 const vao=gl.createVertexArray(),vbo=gl.createBuffer();
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
 let ptr=0;
 [3,3,3,2,4,1].forEach((n,i)=>{
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,4*stride,4*ptr);ptr+=n;
 });
 gl.bindVertexArray(null);
 gl.clearDepth(1.);gl.depthFunc(gl.LEQUAL);
 function draw(p,X,o={}){
    const {yaw=253,pitch=18,roll=-.3,lens=.18,flip=1,thick=.0025,center=[0,0,0],span=3.2,
      shift=[0,0],trim=0,grid=false,stress=false,quality=low?0:1,crease=1,sun=93,alt=38,
      mat=0,face=[.58,.108,.175],dye=[.42,.081,.138],bg=[.738,.785,.84],base=[.87,.87,.887],
      rect=[0,0,canvas.width,canvas.height]}=o;
    const [x,y,w,h]=rect;
    const m=mesh(p),s=vertexData(m,X,flip,thick);
    const basis=axis(yaw,pitch,roll),beam=axis(sun,alt),topView=axis(0,90);
    const gain=[2/span,2*w/(h*span)],floorZ=s.floor-.0012;
    const uniforms={basis,beam,topView,center,gain,shift,lens,grainMap:0,mapA:1,mapB:2,
      floorZ,quality,mat,foldCount:p.folds.length,focus:o.focus||0,contrast:o.contrast??1,frame:o.frame||[0,1,2,3],masking:0,face,dye,bg,base,trim,crease,gap:p.gap||0,showGrid:+grid,stress:+stress};
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vbo);
    gl.bufferData(gl.ARRAY_BUFFER,s.data,gl.DYNAMIC_DRAW);
    const count=s.data.length/stride;
    if(quality>0){
      gl.enable(gl.DEPTH_TEST);
      for(let [q,b] of [[sunTex,beam],[skyTex,topView]]){
         gl.bindFramebuffer(fbo,q.f);gl.viewport(0,0,q.size,q.size);
         gl.clear(gl.DEPTH_BUFFER_BIT);depth({beam:b});gl.drawArrays(gl.TRIANGLES,0,count);
      }
    }
    gl.bindFramebuffer(fbo,null);
    gl.viewport(x,canvas.height-h-y,w,h);
    gl.enable(gl.SCISSOR_TEST);gl.scissor(x,canvas.height-h-y,w,h);
    [noiseTex,sunTex,skyTex].forEach((q,i)=>{
       gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(tex,q.t);
    });
    gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null);
    floor(uniforms);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(vao);
    paper(uniforms);gl.drawArrays(gl.TRIANGLES,0,count);
    gl.bindVertexArray(null);
    if(o.frame){
       gl.disable(gl.DEPTH_TEST);gl.enable(gl.BLEND);
       gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
       floor({...uniforms,masking:1,quality:0});
       gl.drawArrays(gl.TRIANGLES,0,3);
       gl.disable(gl.BLEND);
    }
    gl.disable(gl.SCISSOR_TEST);
    const view=P=>{
       const v=local(sub(P,center),basis);
       return [x+(1+shift[0]+v[0]*gain[0]/(1.-v[2]*lens))*w*.5,
               y+(1-shift[1]-v[1]*gain[1]/(1.-v[2]*lens))*h*.5,v[2]];
    };
    return {m,s,view,basis,rect};
 }
 return {gl,graphics,low,draw};
}
return {axis,add,sub,dot,cross,norm,unit,scale,mesh,vertexData,create,clamp,get,rad};
})();
