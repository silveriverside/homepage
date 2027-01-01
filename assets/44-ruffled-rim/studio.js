const TAU=Math.PI*2,rad=Math.PI/180;
const add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const mul=(a,k)=>[k*a[0],k*a[1],k*a[2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const {sin,cos,abs,sqrt,min,max,round,floor,hypot}=Math;
const unit=a=>mul(a,1/max(1.e-12,sqrt(dot(a,a))));
const vec=(a,i)=>[a[3*i],a[3*i+1],a[3*i+2]];
const project=(R,v)=>[dot(R[0],v),dot(R[1],v),dot(R[2],v)];
const transpose=R=>R[0].map((_,i)=>R.map(v=>v[i]));
const mix=(x,y,t)=>x+(y-x)*t;
function eye(yaw,pitch,roll=0){
 const a=yaw*rad,e=pitch*rad,c=roll*rad;
 const right=[cos(a),sin(a),0],toward=[cos(e)*sin(a),-cos(e)*cos(a),sin(e)],up=cross(toward,right);
 return [add(mul(right,cos(c)),mul(up,sin(c))),sub(mul(up,cos(c)),mul(right,sin(c))),toward]
}
function makeProgram(gl,v,f){
 const p=gl.createProgram();
 for(const [type,source]of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
   const s=gl.createShader(type);
   gl.shaderSource(s,'#version 300 es\n'+source);
   gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
   gl.attachShader(p,s);gl.deleteShader(s)
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const slots={};
 const loc=name=>slots[name]??(slots[name]=gl.getUniformLocation(p,name));
 return {p,use:()=>gl.useProgram(p),vec:(k,v)=>gl['uniform'+v.length+'fv'](loc(k),v),mat:(k,a)=>gl.uniformMatrix3fv(loc(k),false,transpose(a).flat()),
    num:(k,n)=>gl.uniform1f(loc(k),n),int:(k,n)=>gl.uniform1i(loc(k),n),loc}
}
function unpack(s,T=Float32Array){return new T(Uint8Array.from(atob(s),x=>x.charCodeAt(0)).buffer)}
function pointsNormal(x,indices){
 const N=new Float32Array(x.length);
 for(let q=0;q<indices.length;q+=3){
   const i=3*indices[q],j=3*indices[q+1],k=3*indices[q+2];
   const a=x[j]-x[i],b=x[j+1]-x[i+1],c=x[j+2]-x[i+2];
   const u=x[k]-x[i],v=x[k+1]-x[i+1],w=x[k+2]-x[i+2];
   const nx=b*w-c*v,ny=c*u-a*w,nz=a*v-b*u;
   for(let j0=q;j0<q+3;j0++){
      const t=indices[j0]*3;
      N[t]+=nx;N[t+1]+=ny;N[t+2]+=nz
   }
 }
 for(let i=0;i<N.length;i+=3){
    const inv=1/max(1.e-17,sqrt(N[i]**2+N[i+1]**2+N[i+2]**2));
    N[i]*=inv;N[i+1]*=inv;N[i+2]*=inv
 }
 return N
}

'use strict';
const plates=new Map(),pending=new Map();
const clamp=(a,l,h)=>max(l,min(h,a));
const interpolate=(a,b,f)=>a+(b-a)*f;
const smooth=(lo,hi,t)=>{const u=clamp((t-lo)/(hi-lo),0,1);return u*u*(3-2*u)};
async function inflate(s){
 if(typeof DecompressionStream!=='function')throw Error('浏览器缺少解压支持，请使用新版 Chrome、Edge、Firefox 或 Safari。');
 const raw=unpack(s,Uint8Array);
 const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate'));
 return new Uint8Array(await new Response(stream).arrayBuffer())
}
async function decode(s,n,scale){
 const bytes=await inflate(s),size=n*3,len=bytes.length/4,frames=len/size;
 if(!Number.isInteger(frames)||!([145,45].includes(frames)))throw Error('运动数据长度不符');
 const x=new Int32Array(len);
 for(let a=0;a<3;a++){
   let j=a;
   for(let i=a*len/3,h=i+len/3;i<h;i++,j+=3){
      const u=bytes[i]|(bytes[i+len]<<8)|(bytes[i+len*2]<<16)|(bytes[i+len*3]<<24);
      x[j]=(u>>>1)^-(u&1)
   }
 }
 for(let level=2;level>=0;level--){
   for(let k=(level+1)*size;k<len;k++)x[k]+=x[k-size]
 }
 const positions=new Float32Array(len);
 for(let i=0;i<len;i++)positions[i]=x[i]/scale;
 return Array.from({length:frames},(_,k)=>positions.subarray(k*size,(k+1)*size))
}
function packTriangles(m){
 const t=m.tri,x=m.blank;
 const a0=new Float32Array(t.length/3);
 for(let j=0;j<t.length;j+=3){
   const u=3*t[j],v=3*t[j+1],w=3*t[j+2];
   a0[j/3]=abs((x[v]-x[u])*(x[w+1]-x[u+1])-(x[w]-x[u])*(x[v+1]-x[u+1]))
 }
 return a0
}
function areaField(m,x){
 // 以初始面积加权的邻面面积比变化。正表示扩张，负表示压缩。
 const t=m.tri,z=new Float32Array(m.count),a=new Float32Array(m.count);
 for(let j=0;j<t.length;j+=3){
   const u=3*t[j],v=3*t[j+1],w=3*t[j+2];
   const a0=m.a0[j/3],ax=x[v]-x[u],ay=x[v+1]-x[u+1],az=x[v+2]-x[u+2];
   const bx=x[w]-x[u],by=x[w+1]-x[u+1],bz=x[w+2]-x[u+2];
   const d=sqrt((ay*bz-az*by)**2+(az*bx-ax*bz)**2+(ax*by-ay*bx)**2)-a0;
   for(let q=j;q<j+3;q++){const i=t[q];z[i]+=d;a[i]+=a0}
 }
 for(let k=0;k<z.length;k++)z[k]/=(a[k]*.23);
 return z
}
function sampleRow(data,k){
 const i=clamp(floor(k),0,data.length-1),j=min(i+1,data.length-1),t=clamp(k-i,0,1);
 return t===0?data[i]:data[i].map((x,u)=>interpolate(x,data[j][u],t))
}
function stateFor(m,idx,t,paint=false){
 const k=clamp((t-(idx>=2?50:0))*2,0,m.X[idx].length-1);
 const position=sampleRow(m.X[idx],k);
 return {position,field:paint?areaField(m,position):null,idx,k}
}
function track(m,key){
 if(m.X[key])return Promise.resolve(m.X[key]);
 if(!m.jobs[key])m.jobs[key]=decode(m.x[key],m.count,m.scale).then(x=>{
    m.X[key]=x;m.x[key]=null;return x
 });
 return m.jobs[key]
}
async function sourceInit(d){
 const m={...d,tri:unpack(d.faces,Uint16Array),border:unpack(d.rim,Uint16Array),rub:unpack(d.mark),blank:unpack(d.uv),X:[],jobs:[]};
 m.a0=packTriangles(m);
 const fv=await inflate(d.force);m.forces=new Int16Array(fv.buffer,fv.byteOffset,fv.length/2);
 if(m.forces.length!==2*113*m.forceIds.length*3)throw Error('加载向量数量不符');
 return m
}
window.rimEntry=d=>{
 const entry=pending.get(d.id);
 if(!entry)return;
 sourceInit(d).then(m=>{
    plates.set(d.id,m);pending.delete(d.id);
    // 顺序浏览五件时，只暂存最近两件的解压数组。
    if(plates.size>2)plates.delete(plates.keys().next().value);
    entry.resolve(m)
 }).catch(entry.reject)
};
function loadPlate(id){
 if(plates.has(id))return Promise.resolve(plates.get(id));
 if(pending.has(id))return pending.get(id).wait;
 const o={};
 o.wait=new Promise((resolve,reject)=>Object.assign(o,{resolve,reject}));
 pending.set(id,o);
 const tag=document.createElement('script');
 tag.src='plate'+id+'.js';
 tag.onload=()=>tag.remove();
 tag.onerror=()=>{tag.remove();pending.delete(id);o.reject(Error('找不到 plate'+id+'.js，请完整保留素材目录。'))};
 document.head.append(tag);
 return o.wait
}
function sampleForce(m,route,t){
 if(t>=56||route>=2)return null;
 const n=m.forceIds.length*3,k=clamp(t*2,0,112),i=floor(k),f=k-i;
 const a=(route*113+i)*n,o=new Float32Array(n);
 for(let j=0;j<n;j++)o[j]=interpolate(m.forces[a+j],m.forces[a+j+n],f)*m.peak/32766;
 return o
}
function splitMesh(indices,border,flat){
 const n=flat.length/3,edges=new Map(),pairs=[],subFaces=[],band=[];
 function half(a,b){
   const id=a<b?n*a+b:n*b+a;
   if(!edges.has(id)){edges.set(id,n+pairs.length/2);pairs.push(a,b)}
   return edges.get(id)
 }
 for(let i=0;i<indices.length;i+=3){
    const a=indices[i],b=indices[i+1],c=indices[i+2],i0=half(a,b),i1=half(b,c),i2=half(c,a);
    subFaces.push(a,i0,i2,i0,b,i1,i1,c,i2,i0,i1,i2)
 }
 for(let i=0;i<border.length;i++){
    const k=border[i],l=border[(i+1)%border.length];band.push(k,half(k,l))
 }
 const L=n+pairs.length/2;
 function refine(x,dim,N){
    const y=new Float32Array(L*dim);y.set(x);
    let q=n*dim;
    for(let j=0;j<pairs.length;j+=2){
       const a=pairs[j]*dim,b=pairs[j+1]*dim;
       if(N&&dim===3){
          const u=x[b]-x[a],v=x[b+1]-x[a+1],w=x[b+2]-x[a+2];
          const s=.121*(u*N[a]+v*N[a+1]+w*N[a+2]),t=.121*(u*N[b]+v*N[b+1]+w*N[b+2]);
          for(let k=0;k<3;k++)y[q++]=.5*(x[a+k]+x[b+k])+t*N[b+k]-s*N[a+k]
       }else{
          for(let k=0;k<dim;k++)y[q++]=.5*(x[a+k]+x[b+k])
       }
    }
    return y
 }
 return {L,indices:Uint32Array.from(subFaces),border:Uint32Array.from(band),flat:refine(flat,3),refine}
}
function surface(model,detail=1){
 const d=model,half=detail?splitMesh(d.tri,d.border,d.blank):null;
 const {indices,border,flat}=half||{indices:d.tri,border:d.border,flat:d.blank};
 const n=flat.length/3,m=border.length,K=6,N=2*n+m*(K+1);
 const elem=new Uint32Array(2*indices.length+m*K*6);
 elem.set(indices);
 let p=indices.length;
 for(let k=0;k<indices.length;k+=3){
   elem[p++]=n+indices[k];elem[p++]=n+indices[k+2];elem[p++]=n+indices[k+1]
 }
 for(let l=0;l<m;l++)for(let i=0;i<K;i++){
    const a=2*n+l*(K+1)+i,b=2*n+(l+1)%m*(K+1)+i;
    elem[p++]=a;elem[p++]=a+1;elem[p++]=b;
    elem[p++]=b;elem[p++]=a+1;elem[p++]=b+1
 }
 const note=model.rub;
 const contact=note&&half?half.refine(note,1):note;
 const attr=new Float32Array(12*N);
 for(let i=0;i<2*n;i++){
    const j=i%n,k=i*12;
    attr[k+6]=flat[3*j];attr[k+7]=flat[3*j+1];attr[k+8]=i<n?1:-1;attr[k+11]=contact?contact[j]:0
 }
 for(let l=0;l<m;l++)for(let i=0;i<=K;i++){
    const a=12*(2*n+l*(K+1)+i),b=3*border[l];
    attr[a+6]=flat[b];attr[a+7]=flat[b+1];attr[a+8]=0;attr[a+11]=contact?contact[border[l]]:0
 }
 const work=(frame,thick=.008)=>{
    const x0=frame.position,field=frame.field;
    const x=half?half.refine(x0,3,pointsNormal(x0,d.tri)):x0;
    const z=field&&half?half.refine(field,1):field;
    const normals=pointsNormal(x,indices);
    const curve=new Float32Array(n),weight=new Float32Array(n);
    for(let k=0;k<indices.length;k+=3)for(let l=0;l<3;l++){
       const i=indices[k+l],j=indices[k+(l+1)%3];
       const a=3*i,b=3*j;
       const u=x[b]-x[a],v=x[b+1]-x[a+1],w=x[b+2]-x[a+2];
       const r=(u*(normals[b]-normals[a])+v*(normals[b+1]-normals[a+1])+w*(normals[b+2]-normals[a+2]))/(u*u+v*v+w*w+1e-10);
       curve[i]+=r;curve[j]+=r;weight[i]++;weight[j]++
    }
    for(let i=0;i<n;i++)curve[i]/=max(1,weight[i]);
    const h=thick*.5;
    for(let i=0;i<2*n;i++){
       const j=i%n,t=i<n?1:-1,a=12*i,b=3*j;
       for(let k=0;k<3;k++){
          const v=normals[b+k]*t;
          attr[a+k]=x[b+k]+v*h;attr[a+3+k]=v
       }
       attr[a+9]=curve[j]*t;attr[a+10]=z?z[j]:0
    }
    for(let l=0;l<m;l++){
       const j=border[l],normal=vec(normals,j),loc=vec(x,j);
       const tan=unit(sub(vec(x,border[(l+1)%m]),vec(x,border[(l+m-1)%m])));
       const outward=unit(cross(tan,normal));
       for(let i=0;i<=K;i++){
          const a=12*(2*n+l*(K+1)+i),c=cos(Math.PI*i/K),s=sin(Math.PI*i/K);
          for(let k=0;k<3;k++){
             const v=normal[k]*c+outward[k]*s;
             attr[a+k]=loc[k]+h*v;attr[a+3+k]=v
          }
          attr[a+9]=20;attr[a+10]=z?z[j]:0
       }
    }
    return attr
 };
 return {elem,work,attr,n,indices,border}
}
function vaoFor(gl,s){
 const vao=gl.createVertexArray(),vb=gl.createBuffer(),ib=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,vb);
 gl.bufferData(gl.ARRAY_BUFFER,s.attr.byteLength,gl.DYNAMIC_DRAW);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,s.elem,gl.STATIC_DRAW);
 for(let i=0;i<4;i++){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,48,i*12)
 }
 return {
   update:(frame,h)=>{gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferSubData(gl.ARRAY_BUFFER,0,s.work(frame,h))},
   draw:()=>{gl.bindVertexArray(vao);gl.drawElements(gl.TRIANGLES,s.elem.length,gl.UNSIGNED_INT,0);gl.bindVertexArray(null)},
   dispose:()=>{gl.deleteBuffer(vb);gl.deleteBuffer(ib);gl.deleteVertexArray(vao)}
 }
}

const vSurface=`precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in vec3 n;
layout(location=2) in vec3 uvf;
layout(location=3) in vec3 aux;
uniform mat3 cam;
uniform vec2 offset,scale;
out vec3 N; out vec3 P; out vec3 F; out vec3 K;
void main(){
 vec3 r=cam*p;
 gl_Position=vec4(scale*r.xy+offset,-r.z*.255,1.);
 N=n;P=p;F=uvf;K=aux;
}`;
const vDepth=`layout(location=0) in vec3 pos;
uniform mat3 source;
void main(){vec3 p=source*pos;gl_Position=vec4(p.xy/2.36,-p.z/2.85,1.);}`;
const vScreen=`out vec2 v;
void main(){
 v=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.;
 gl_Position=vec4(v,0.,1.);
}`;
const sharedFS=`precision highp float;
uniform mat3 cam,sun[4];
uniform vec2 scale,offset;
uniform sampler2D shade;
uniform float beam;
uniform int detail;
out vec4 frag;
const float tau=6.283185307;
float sat(float a){return clamp(a,0.,1.);}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))))-.5;}
float getZ(vec2 f,int slot){
 if(any(greaterThan(abs(f),vec2(.498))))return -3.;
 vec2 start=.25+.5*vec2(slot%2,slot/2);
 return (.5-texture(shade,start+.5*f).r)*5.7;
}
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float see(vec3 p,vec3 n,int slot,float softness){
 vec3 s=sun[slot]*p;
 vec2 x=s.xy/4.72;
 float bend=abs((sun[slot]*n).z);
 float bias=.0058+.008*(1.-bend);
 vec3 start=sun[slot]*(p+.004*n);
 if(detail==0)return step(getZ(start.xy/4.72,slot),start.z+bias);
 float a=0.,cnt=0.;
 vec2 arm=vec2(.62,.05);
 for(int j=0;j<8;j++){
    vec2 q=x+arm*softness*(.25+.103*float(j));
    float dz=getZ(q,slot)-s.z;
    float bias2=bias+4.72*length(q-x)*min(5.,(1.-bend*bend)/max(.10,bend));
    a+=smoothstep(bias2,bias2+.020,dz);
    cnt+=1.;
    arm=mat2(-.73737,.67549,-.67549,-.73737)*arm;
 }
 return 1.-a/cnt;
}
vec3 tone(vec3 c){
 c=max(c,vec3(0.));
 return pow(clamp((c*(1.65*c+.17))/(c*(1.64*c+.60)+.18),0.,1.),vec3(.455));
}`;
const fScreen=sharedFS+`
in vec2 v;
uniform vec3 foot;
uniform float dark;
uniform vec4 base;
uniform vec2 size0;
float penumbra(vec3 p,int k,float radius,float angle){
 vec3 z=sun[k]*p;
 if(max(abs(z.x),abs(z.y))>2.6)return 0.;
 vec2 uv=z.xy/4.72;
 float best=max(0.,getZ(uv,k)-z.z);
 vec2 v0=turn(angle)*vec2(1.,0.);
 int n=detail==1?22:8;
 float total=0.;
 for(int i=0;i<n;i++){
    float t=(float(i)+.5)/float(n);
    vec2 off=v0*sqrt(t);
    float h=getZ(uv+off*radius,k)-z.z;
    total+=smoothstep(.002,.018,h)*(.48+.52*min(1.,h/(7.*radius+.025)));
    v0=mat2(-.73737,.67549,-.67549,-.73737)*v0;
 }
 return total/float(n);
}
void main(){
 vec2 whole=2.*gl_FragCoord.xy/size0-1.;
 float rnd=grain(gl_FragCoord.xy),halo=exp(-.66*dot(whole*vec2(.95,1.3),whole));
 vec3 day=mix(vec3(.712,.681,.625),vec3(.891,.867,.825),.42+.32*halo+.26*whole.y);
 vec3 night=mix(vec3(.035,.044,.053),vec3(.171,.192,.205),(.13+.88*halo)*(.9+.10*whole.y));
 vec3 color=mix(day,night,dark);
 vec3 look=transpose(cam)*vec3(0,0,1),o=transpose(cam)*vec3((v-offset)/scale,0.);
 float h=look.z,s=0.;
 if(h>.035){
    vec3 p=o-look*((o.z-base.z)/h);
    float r=length(p.xy-foot.xy);
    if(r<3.5){
       float near=exp(-dot(p.xy-base.xy,p.xy-base.xy)/(base.w*base.w+.03));
       float a=tau*rnd;
       s+=.33*penumbra(p,0,.051,a)+.201*penumbra(p,2,.115,a+1.);
       s+=.55*near+.128*exp(-1.5*r*r);
       s+=.322*exp(-dot(p.xy-foot.xy,p.xy-foot.xy)/(base.w*base.w*.55+.004));
       s=min(.981,s);
       s*=smoothstep(.035,.32,h)*(1.-smoothstep(2.,3.19,r));
    }
 }
 vec3 loss=mix(vec3(.91,.94,.97),vec3(.89,.86,.84),dark);
 s*=1.-smoothstep(.793,.989,max(abs(v.x),abs(v.y)));
 color*=1.-loss*s;
 color+=rnd*(.009+.004*dark);
 frag=vec4(color,1.);
}
`;
const fSurface=sharedFS+`
in vec3 N;in vec3 P;in vec3 F;in vec3 K;
uniform sampler2D speck;
uniform int metal,work,paint;
uniform float finish;
vec4 field(vec2 p){return texture(speck,(p+.5)/512.);}
float noise(vec2 p){return field(p).x;}
float fbm(vec2 p){
 const mat2 M=mat2(1.68,1.09,-1.09,1.68);
 return .52*noise(p)+.255*noise(M*p)+.136*noise(M*M*p)+.089*noise(M*M*M*p);
}
float rect(vec3 r,vec3 light,float w,float h,float b){
 vec3 tangent=normalize(cross(light,vec3(.014,.005,1.)));
 vec3 up=cross(light,tangent);
 float z=dot(r,light);
 vec2 q=abs(vec2(dot(r,tangent),dot(r,up)));
 vec2 edge=smoothstep(-vec2(b),vec2(b),vec2(w,h)*z-q);
 return sat(4.*z)*edge.x*edge.y;
}
vec3 studio(vec3 r,float rough,float key,float fill,float top,float under){
 vec3 d=r;d.xy=turn(-beam)*r.xy;
 float a=rough*rough;
 float f=.034+1.22*a;
 vec3 sky=mix(vec3(.163,.139,.113)*(.22+.78*under),vec3(.047,.069,.092)*(.12+.88*top),smoothstep(-.22,.16,d.z));
 sky*=.44+.56*smoothstep(-.032,.11+f,abs(d.z+.24));
 sky*=1.-.78*rect(d,normalize(vec3(-.28,-1.,.13)),1.48,.36,f);
 sky+=vec3(.067,.088,.125)*smoothstep(.05,1.,d.z)*top;
 float mainlight=rect(d,normalize(vec3(-.76,-.44,.77)),.32,.40,f);
 float bar=rect(d,normalize(vec3(-.27,.77,.63)),1.04,.127,f);
 float strip=rect(d,normalize(vec3(.85,.38,.26)),.091,.79,f);
 float second=rect(d,normalize(vec3(.8,-.86,.25)),.38,.49,f*1.48);
 float spot=pow(max(0.,dot(d,normalize(vec3(.16,.7,.70)))),33./(.17+3.*a));
 float warm=rect(d,normalize(vec3(-.87,.55,.03)),.072,.91,f);
 sky+=vec3(3.55,3.45,3.22)*key*mainlight/(1.+2.*a);
 sky+=vec3(3.22,3.32,3.72)*bar*top/(1.+4.*a);
 sky+=vec3(4.2,3.24,2.4)*strip*fill/(1.+7.*a);
 sky+=vec3(.84,.88,1.04)*second*(.5+.5*fill);
 sky+=vec3(2.8,1.9,1.27)*warm*key/(1.+15.*a);
 sky+=vec3(5.,4.68,4.1)*spot*top;
 sky*=.54+.46*smoothstep(-.07,.41,d.x+.2*d.z);
 sky*=1.-.71*rect(d,normalize(vec3(.11,-.89,-.29)),.63,.386,f);
 float rim=rect(d,normalize(vec3(-.63,.78,-.04)),.338,.13,f);
 float white=rect(d,normalize(vec3(.14,.55,.89)),.128,.24,f);
 float foot=rect(d,normalize(vec3(.15,-1.,-.83)),.77,.23,.26+f);
 float side=rect(d,normalize(vec3(-.81,-.72,-.04)),.299,.086,f);
 sky+=vec3(1.8,1.46,1.25)*rim/(1.+6.*a)+vec3(1.58,1.57,1.4)*white*top;
 sky+=vec3(.27,.32,.33)*foot+vec3(1.47,1.48,1.5)*side;
 return .007+1.01*sky;
}
// 利用四个深度方向估算一次反射是否回到同一块金属。
// 若取样前后穿过同一张深度图表层，在较暗处保留染色的反照。
float occlude(vec3 p,vec3 n,vec3 r,int k){
 vec3 v=sun[k]*r,u=sun[k]*(p+n*.007);
 float t=.026;
 float o=0.;float last=0.;
 for(int j=0;j<13;j++){
    vec3 z=u+v*t;
    float q=z.z-getZ(z.xy/4.72,k);
    float edge=.011+.21*t;
    if(j!=0&&q*last<0.&&abs(q-last)<edge*2.7)o=max(o,(.45+.55*exp(-1.7*t))*(1.-smoothstep(.4*edge,2.7*edge,abs(q-last))));
    last=q;
    t=t*1.39+.003;
 }
 return o;
}
float selfBounce(vec3 p,vec3 n,vec3 r){
 float a=0.;
 if(detail>0){
    a=max(occlude(p,n,r,2),occlude(p,n,r,0));
    a=max(a,occlude(p,n,r,1));
 }
 return a;
}
float line(vec2 p,vec2 a,vec2 b){
 vec2 v=b-a;
 return length(p-a-v*sat(dot(p-a,v)/dot(v,v)));
}
float ramp(vec2 p,vec2 center,vec2 scale){
 vec2 z=(p-center)/scale;return exp(-dot(z,z));
}
vec2 cells(vec2 p){
 vec2 key=floor(p),q=fract(p);
 float d1=5.,d2=5.;
 for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 b=vec2(i,j);
    vec2 pt=b+.14+.72*texelFetch(speck,ivec2(mod(key+b+174.,512.)),0).rg;
    float d=distance(q,pt);
    if(d<d1){d2=d1;d1=d;}
    else if(d<d2){d2=d;}
 }
 return vec2(d1,d2-d1);
}
float tri(vec2 p,vec2 a,vec2 b,vec2 c){
 vec2 y=b-a,z=c-a,x=p-a;
 float den=y.x*z.y-y.y*z.x;
 float u=(x.x*z.y-x.y*z.x)/den,v=(y.x*x.y-y.y*x.x)/den;
 return smoothstep(-.12,.034,min(1.-u-v,min(u,v)));
}
float forks(vec2 p){
 float a=tri(p,vec2(.052,.385),vec2(-.717,1.077),vec2(-.024,1.275));
 float b=tri(p,vec2(-.232,-.075),vec2(-1.26,-.21),vec2(-.92,-.82));
 float c=tri(p,vec2(.276,-.068),vec2(1.24,.438),vec2(1.25,-.244));
 return max(a,max(b,c));
}
vec3 enamel(float m,float fine,float copper,float rim,float concave,float back,float wed,float glint,vec2 p,float pit){
 vec3 c;
 float r=length(p);
 float haze=sat(.5+1.35*(m-.5)+.58*fine);
 float edge=smoothstep(1.,1.55,r);
 if(work==3){
    float indigo=ramp(p,vec2(-.38,.817),vec2(.45,.56))+ramp(p,vec2(.455,.26),vec2(.33,.44))+.8*ramp(p,vec2(-.73,.42),vec2(.32,.22));
    float rust=ramp(p,vec2(-.17,.20),vec2(.358,.291))+.77*ramp(p,vec2(-.39,.254),vec2(.16,.24));
    vec3 blue=mix(vec3(.007,.027,.076),vec3(.015,.11,.32),.12+.83*haze);
    vec3 teal=mix(vec3(.008,.047,.049),vec3(.044,.277,.184),sat(.14+.71*haze+.27*edge+.16*fine));
    c=mix(teal,blue,smoothstep(.21,.72,indigo+.66*(m-.5)+.55*fine));
    c=mix(c,vec3(.385,.056,.032),smoothstep(.26,.88,rust+.72*fine+.46*(copper-.5)));
    c=mix(c,vec3(.294,.253,.135),smoothstep(.76,.91,copper+.33*fine+.27*concave));
    c*=.86+.57*pit;
 }else if(work==4){
    vec3 green=mix(vec3(.027,.147,.056),vec3(.068,.43,.174),sat(.3+.72*haze));
    float amber=smoothstep(.35,1.03,r+.57*(m-.5)+.3*fine);
    c=mix(green,vec3(.595,.297,.049),amber);
    c=mix(c,vec3(.47,.104,.013),smoothstep(.845,1.19,r+.36*(copper-.5)+.13*fine));
    c=mix(c,vec3(.093,.026,.011),smoothstep(1.033,1.171,r+.124*fine+.041*m));
    vec3 pocket=mix(vec3(.052,.017,.005),vec3(.607,.376,.147),glint);
    c=mix(c,pocket,wed);
    c*=.89+.46*fine;
 }else{
    float spot=work==1?ramp(p,vec2(-.83,-.54),vec2(.58,.52)):ramp(p,vec2(.71,-.18),vec2(.35,.28));
    float seabed=work==1?ramp(p,vec2(.27,.18),vec2(.92,.21)):ramp(p,vec2(.66,.42),vec2(.4,.31))+.54*ramp(p,vec2(-.54,.36),vec2(.4,.55));
    vec3 teal=mix(vec3(.015,.036,.023),vec3(.098,.261,.137),sat(.07+.96*haze+.32*fine));
    vec3 amber=mix(vec3(.144,.068,.024),vec3(.573,.31,.085),sat(.03+.90*haze+.42*fine));
    float place=copper+.17*fine-.31*seabed+.21*spot+.09*edge;
    c=mix(teal,amber,smoothstep(.272,.58,place));
    c=mix(c,vec3(.54,.143,.023),smoothstep(.53,.86,spot+.48*(copper-.5)+.31*fine));
    c=mix(c,vec3(.067,.022,.019),smoothstep(.49,.68,m+.34*fine+.20*rim+.12*concave-.23*spot)*(.27+.73*edge));
    c=mix(c,vec3(.138,.171,.157),smoothstep(.55,.83,1.-copper+.32*concave+.2*fine)*.47);
    c*=1.03+.57*pit;
 }
 vec3 outc=mix(vec3(.022,.044,.043),vec3(.059,.18,.163),sat(.31+1.68*(copper-.38)+.58*fine));
 outc=mix(outc,vec3(.037,.013,.008),smoothstep(.611,.722,m+.537*fine+.09*edge));
 vec2 holes=cells(p*24.+.56*haze);
 outc*=1.-.79*(1.-smoothstep(.097,.174,holes.x))*smoothstep(.52,.69,m+.31*fine);
 c=mix(c,outc,back*(work==4?.42:1.));
 c*=1.-.47*edge*edge;
 return c;
}
// 相互截断的三组片状晶带。所有纹样都在原片位置取样。
vec3 lattice(vec2 p,float angle,float bands,float seed){
 vec2 u=turn(angle)*p;
 u.x*=bands;
 float i=floor(u.x);
 vec4 a=texelFetch(speck,ivec2(mod(vec2(i,seed)+201.,512.)),0);
 float v=u.y*1.93+a.y*14.;
 vec4 b=texelFetch(speck,ivec2(mod(vec2(i+seed*2.,floor(v)+177.),512.)),0);
 float edge=abs(fract(u.x)-.31-.38*a.z);
 float taper=smoothstep(.01,.41,min(fract(v),1.-fract(v)));
 float width=(.026+.273*a.x)*(.27+.73*taper);
 float e=max(.007,.5*fwidth(u.x));
 float strength=(1.-smoothstep(width-e,width+e,edge))*smoothstep(.26,.64,b.w);
 float n=abs(fract(6.*u.x+.3*b.y)-.5);
 float line=1.-smoothstep(e,1.64*e,abs(edge-width));
 float inside=(.58+.47*b.x+.24*a.z+.074*n)*(1.-.32*line);
 return vec3(strength,inside,(.15+.80*a.w)*strength);
}
vec3 iron(vec2 p,float n){
 vec3 a=lattice(p,.37,16.8,96.);
 vec3 b=lattice(p,-.78,20.3,73.);
 vec3 c=lattice(p,1.51,26.2,141.);
 float weight=.31+a.x+b.x+c.x;
 float l=(.23+dot(vec3(a.x,b.x,c.x),vec3(a.y,b.y,c.y)))/weight;
 float bright=max(max(a.z,b.z),c.z);
 l=mix(l,.44+.63*bright,.48);
 float lo=sat(.58+(l-.80)*1.43+.41*(n-.5)+.06*(noise(p*130.)-.5));
 return mix(vec3(.088,.099,.112),vec3(.455,.502,.541),lo);
}
vec3 heatTint(vec2 p,float oxide,float lineF,float roughSpot){
 vec2 z=turn(-.31)*p;
 float a=length(vec2(z.x+.1*sin(z.y*3.1)-.36,.37*z.y+.19));
 float b=length(vec2(z.x+.78,.50*z.y-.34));
 float temperature=.11+.77*exp(-5.8*a*a)+.65*exp(-11.*b*b)+.043*lineF;
 temperature+=.308*(oxide-.5)+.051*roughSpot+.032*sin(23.*a+7.*b);
 vec3 tint=mix(vec3(.451,.371,.255),vec3(.62,.293,.071),smoothstep(.12,.24,temperature));
 tint=mix(tint,vec3(.459,.116,.047),smoothstep(.23,.35,temperature));
 tint=mix(tint,vec3(.238,.074,.162),smoothstep(.35,.47,temperature));
 tint=mix(tint,vec3(.078,.110,.315),smoothstep(.45,.55,temperature));
 tint=mix(tint,vec3(.055,.190,.269),smoothstep(.54,.74,temperature));
 tint=mix(tint,vec3(.149,.214,.244),smoothstep(.74,.84,temperature));
 return tint;
}
void main(){
 vec3 v=transpose(cam)*vec3(0.,0.,1.);
 vec3 n=normalize(N);
 if(dot(v,n)<0.)n=-n;
 vec2 p=F.xy;
 float side=1.-step(.6,abs(F.z)),reverse=step(F.z,-.6);
 vec3 pos=P;
 vec4 q=field(3.4*p+vec2(9.,31.));
 vec2 displace=(q.yz-.5)*.4;
 float large=fbm(2.5*p+displace+vec2(15.,work));
 float medium=fbm(6.1*p+displace+1.82*large);
 float fleck=fbm(42.*p+vec2(11.,2.)-1.4*medium);
 float dots=field(106.*p).a;
 float f=fleck-.5;
 vec4 hammer=field(23.*p+.37*q.zy);
 float slope=clamp(abs(K.x)*.067,0.,1.);
 float groove=smoothstep(3.,26.,-K.x);
 float layer=smoothstep(.57,.94,length(p)*.69);
 float oxide=fbm(3.1*p+24.*q.x*.035+vec2(94.,9.))+.08*(dots-.5)+.16*f;
 float wed=0.,shine=0.,mark2=0.;
 if(work==4){
    vec2 v0=turn(.594)*p;
    vec2 h=cells(7.3*v0+q.xy*.57+field(v0*9.).zw*.11);
    h.y=min(h.y,.89-h.x*1.22);
    wed=forks(p);
    shine=smoothstep(.014,.249,h.y+.137*f-.051*(q.y-.5));
    mark2=mix(.023*smoothstep(.07,.32,cells(19.*p).y)*smoothstep(.4,.61,medium),.501*smoothstep(.01,.36,h.y)-.43*h.x,wed);
 }
 vec3 copper=vec3(.90,.383,.166),base=copper;
 float rough=.31,coat=0.,texturePower=.057;
 if(metal==0||metal==1){
    base=mix(copper,vec3(.50,.225,.165),smoothstep(.22,.66,oxide));
    base=mix(base,vec3(.304,.174,.119),smoothstep(.44,.68,large+.172*f));
    base=mix(base,vec3(.125,.144,.126),smoothstep(.48,.66,medium+f*.25-.12*reverse));
    base*=.85+.65*f+.32*q.x+.17*(dots-.5);
    rough=.332+.174*f+.132*(oxide-.5);
    if(metal==0&&work==0){
       float stain=smoothstep(.38,.61,.75*medium+.25*oxide+.25*f+.17*groove);
       base=mix(base,vec3(.192,.173,.133),stain*(1.-reverse)*finish);
       base=mix(base,vec3(.71,.132,.047),smoothstep(.47,.76,large+.40*f+.10*reverse)*finish*.68);
    }
    if(metal==0){
       vec3 rolled=vec3(.765,.316,.152)*(.87+.56*f+.17*(medium-.5));
       base=mix(rolled,base,.32+.68*finish);
       rough=mix(.32+.07*f,rough,.25+.75*finish);
    }
    if(metal==0&&work!=0){
       vec3 glaze=enamel(large,f,oxide,layer,groove,reverse,wed,shine,p,dots);
       float mixin=finish*(1.-side);
       base=mix(base,glaze*(.7+.44*hammer.w+.63*f),mixin);
       rough=mix(rough,.204+.085*hammer.x+.215*f+.123*reverse-.092*wed,mixin);
       coat=mixin*(.172+.103*hammer.x)*(1.-.81*reverse);
       texturePower=work==4?.058:.072;
    }
 }else if(metal==2){
    base=vec3(.961,.958,.909);rough=.153+.077*medium;texturePower=.022;
 }else if(metal==3){
    base=mix(vec3(.054,.064,.073),vec3(.133,.142,.147),sat(.41+1.45*f));
    rough=.392+.118*large;texturePower=.093;
 }else if(metal==4){
    base=mix(vec3(.422,.246,.084),vec3(.366,.149,.054),medium);
    base=mix(base,vec3(.025,.176,.129),smoothstep(.47,.684,oxide+.33*f+.08*groove+.089*(large-.5)));
    rough=.34+.19*f;texturePower=.077;
 }else if(metal==5){
    base=mix(vec3(.75,.498,.16),vec3(1.,.71,.29),medium);
    rough=.236+.087*large;texturePower=.039;
 }else if(metal==6){
    base=iron(p+.0019*f,medium);rough=.384+.1*oxide-.32*base.r;texturePower=.065;
 }else{
    base=heatTint(p,oxide,sat(abs(K.z)),f);rough=.264+.079*medium;texturePower=.032;
 }
 float trail=sat(abs(K.z));
 float hollow=smoothstep(.32,.94,trail+.14*f);
 float salt=trail*(1.-smoothstep(.41,.67,trail+.04*f));
 float wear=hollow*sat(.19+.48*hammer.x+abs(K.x)*.078);
 if(metal==0){
    if(work<4){
       float cold=work==0?.5:.77;
       vec3 oxideDark=mix(vec3(.045,.014,.009),vec3(.032,.073,.04),medium);
       base=mix(base,oxideDark,finish*sat(.71*hollow+1.78*salt+.33*groove)*cold);
       vec3 crest=mix(vec3(.601,.327,.151),vec3(.799,.602,.45),.21+.63*hammer.x);
       base=mix(base,crest,wear*.285*finish);
       rough=mix(rough,.144+f*.11,wear*finish);
       coat+=finish*(.076*wear+.052*groove);
    }else{
       base*=1.-.66*hollow*finish;
       base=mix(base,vec3(.098,.047,.006),sat(1.14*salt)*finish);
    }
 }
 float edge=smoothstep(3.,21.,K.x);
 base=mix(base,(metal==0||metal==1)?copper:base*1.35,.78*side+.24*edge);
 rough=mix(rough,.205,.88*side+.24*edge);
 vec3 bx=normalize(dFdx(pos)+vec3(1.e-7)),by=normalize(dFdy(pos)+vec3(1.e-7));
 float mark=.32*hammer.x+.37*hammer.y+.31*fleck+3.87*mark2*finish;
 float dx=dFdx(mark),dy=dFdy(mark);
 float sc=max(.044,29.*(.5*length(dFdx(p))+.5*length(dFdy(p))));
 float scratch=(field(mat2(1.,-.26,.26,1.)*p*vec2(6.,253.)).x-.5);
 vec3 bump=bx*(dx/sc+.18*(hammer.y-.5))+by*(dy/sc+.121*scratch);
 vec3 ns=normalize(n-texturePower*bump*(1.-.78*side)*(.90+.30*wear));
 rough=clamp(rough+.034*scratch,.075,.62);
 float lam=see(P,n,0,.0093),fill=see(P,n,1,.0135),top=see(P,n,2,.0092),under=see(P,n,3,.008);
 float sun0=lam*sat((sun[0]*n).z),sun1=fill*sat((sun[1]*n).z),sky0=top*sat((sun[2]*n).z);
 float ambient=.18+.205*lam+.205*fill+.295*top+.115*under;
 float shadeK=mix(.36,1.,1.-groove);
 float nv=sat(dot(ns,v));
 vec3 ray=reflect(-v,ns);
 vec3 env=studio(ray,rough,lam,fill,top,under);
 float inside=selfBounce(pos,n,reflect(-v,n));
 vec3 fres=mix(base,vec3(1),pow(1.-nv,5.)*.71);
 env=mix(env,vec3(.058,.044,.038)+.149*base,inside*.84);
 vec3 c=fres*env*(.35+.59*ambient)+base*(.039+.129*sun0+.041*sun1+.049*sky0);
 c+=coat*studio(reflect(-v,normalize(mix(n,ns,.42))),.094,lam,fill,top,under)*(.32+.85*pow(1.-nv,3.));
 c*=shadeK*(.33+.73*ambient)*(.97-.04*inside);
 if(metal==0&&work>0){
    float angle=clamp(dot(n,normalize(vec3(.16,-.87,.38))),0.,1.);
    vec3 bloom=mix(vec3(.156),vec3(.50,.68,.642),reverse);
    c+=base*(bloom+vec3(.008))*finish*(.37+.47*angle)*(.37+.57*ambient);
    c+=coat*sun0*pow(max(0.,dot(reflect(-v,ns),normalize(vec3(.18,.81,.49)))),32.)*2.04;
    c=mix(c,.12*c+vec3(.34,.167,.065),.31*side);
 }
 if(metal==0&&work>0)c*=mix(vec3(1.),vec3(.78,.67,.58),.19*reverse);
 if(metal==0&&work==4)c*=1.+.21*wed*shine;
 c+=side*((metal==0||metal==1)?vec3(.223,.092,.043):base*.21)+.009*pow(1.-nv,2.);
 if(metal==0&&work>0){
   float pin=pow(max(0.,dot(ray,normalize(vec3(.13,.76,.63)))),218.);
   c+=vec3(2.71,2.49,2.34)*finish*pin*top;
 }
 if(paint>0){
    vec3 cool=vec3(.15,.52,.75),warm=vec3(1.,.314,.119),neutral=vec3(.70,.705,.65);
    if(paint==2){cool=vec3(.36,.26,.61);warm=vec3(.15,.78,.65);}
    vec3 map=mix(neutral,K.y<0.?cool:warm,sat(abs(K.y)));
    c=map*map*(.18+.5*sun0+.15*sun1+.34*sky0+.17*ambient)+.028*env;
 }
 frag=vec4(tone(c)+grain(gl_FragCoord.xy)*.005,1.);
}`;

const vForce=`precision highp float;
layout(location=0) in vec3 p;
layout(location=1) in float intensity;
uniform mat3 cam;
uniform vec2 offset,scale;
out float strength;
void main(){
 vec3 v=cam*p;
 strength=intensity;
 gl_Position=vec4(v.xy*scale+offset,-v.z*.255,1.);
}`;
const fForce=`precision highp float;
in float strength;
out vec4 frag;
void main(){frag=vec4(mix(vec3(.052,.458,.51),vec3(1.,.321,.033),strength),1.);}`;
function vectorDisplay(gl){
 const p=makeProgram(gl,vForce,fForce);
 const vao=gl.createVertexArray(),b=gl.createBuffer();
 gl.bindVertexArray(vao);
 gl.bindBuffer(gl.ARRAY_BUFFER,b);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,16,0);
 gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,1,gl.FLOAT,false,16,12);
 gl.bindVertexArray(null);
 return (m,x,frame,R,mag,shift,unitPx)=>{
    const force=sampleForce(m,frame.idx,frame.k*.5);
    if(!force)return;
    const stream=[],sample=m.forceIds;
    const ring=Array.from({length:6},(_,i)=>[cos(i*TAU/6),sin(i*TAU/6)]);
    const px=clamp(1./unitPx,.00065,.009);
    for(let k=0;k<sample.length;k++){
       const f=vec(force,k),s=sqrt(dot(f,f)),h=s/m.ref;
       if(h<.016)continue;
       const hot=clamp(sqrt(h),0,1);
       const push=unit(f),point=vec(x,sample[k]);
       const side=unit(cross(push,abs(push[2])<.8?[0,0,1]:[0,1,0])),up=cross(push,side);
       const shaft=.029+.16*min(1.55,sqrt(h)),tip=add(point,mul(push,-.005));
       const base=add(tip,mul(push,-min(shaft*.57,.027+3.9*px)));
       const bottom=add(tip,mul(push,-shaft));
       const head=clamp(.006+2.52*px,.0085,.023),rod=head*.244;
       const edge=(i,r)=>add(mul(side,r*ring[i][0]),mul(up,r*ring[i][1]));
       const emit=(a,b,c,shade)=>stream.push(...a,shade,...b,shade,...c,shade);
       for(let i=0;i<ring.length;i++){
          const j=(i+1)%ring.length,l=add(base,edge(i,head)),r=add(base,edge(j,head));
          const q=add(base,edge(i,rod)),v=add(base,edge(j,rod)),aa=add(bottom,edge(i,rod)),bb=add(bottom,edge(j,rod));
          const shade=hot*(.86+.14*ring[i][1]);
          emit(tip,l,r,shade);emit(base,l,r,shade);emit(q,v,aa,hot);emit(v,bb,aa,hot);
          emit(bottom,aa,bb,hot)
       }
    }
    if(!stream.length)return;
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,b);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(stream),gl.DYNAMIC_DRAW);
    p.use();p.mat('cam',R);p.vec('scale',mag);p.vec('offset',shift);
    gl.drawArrays(gl.TRIANGLES,0,stream.length/4);gl.bindVertexArray(null)
 }
}
function studio(canvas,quality=1){
 const gl=canvas.getContext('webgl2',{alpha:false,antialias:true,preserveDrawingBuffer:true});
 if(!gl)throw Error('请使用支持 WebGL2 的浏览器');
 const shell=makeProgram(gl,vSurface,fSurface);
 const shadow=makeProgram(gl,vDepth,'precision highp float;void main(){}');
 const backdrop=makeProgram(gl,vScreen,fScreen);
 const arrows=vectorDisplay(gl);
 const n=quality?896:512;
 const fbo=gl.createFramebuffer(),depth=gl.createTexture();
 gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,depth);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,n*2,n*2,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 for(let p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depth,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('深度缓冲不可用');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const grain=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,grain);
 const noise=new Uint8Array(512*512*4);
 let s=1273;for(let k=0;k<noise.length;k++){s^=s<<13;s^=s>>>17;s^=s<<5;noise[k]=(s>>>12)&255}
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,512,512,0,gl.RGBA,gl.UNSIGNED_BYTE,noise);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.activeTexture(gl.TEXTURE0);
 const pool=new Map();
 function draw(m,frame,opt={}){
   let resource=pool.get(m);
   if(!resource){
      if(pool.size>=4){const k=pool.keys().next().value;pool.get(k).gpu.dispose();pool.delete(k)}
      const geo=surface(m,quality);
      resource={gpu:vaoFor(gl,geo)};pool.set(m,resource)
   }
   const {gpu}=resource,x=frame.position,thickness=opt.thick??.0091;
   if(resource.data!==frame||resource.thickness!==thickness){
      gpu.update(frame,thickness);
      resource.data=frame;resource.thickness=thickness
   }
   const {yaw=0,elev=25,roll=0,lamp=0,material=0,j=0,finish=1,dark=0,paint=0}=opt;
   const R=eye(yaw,elev,roll),view=opt.box||[0,0,canvas.width,canvas.height];
   const cams=[eye(lamp-60,44),eye(lamp+113,20),eye(lamp+160,84),eye(lamp-27,-64)];
   gl.bindFramebuffer(gl.FRAMEBUFFER,fbo);gl.bindTexture(gl.TEXTURE_2D,null);
   gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.DEPTH_BUFFER_BIT);
   shadow.use();
   for(let k=0;k<4;k++){
      gl.viewport(k%2*n,floor(k/2)*n,n,n);
      shadow.mat('source',cams[k]);gpu.draw()
   }
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,depth);
   gl.viewport(...view);
   gl.disable(gl.DEPTH_TEST);gl.clear(gl.DEPTH_BUFFER_BIT);
   let low=Infinity,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,px=0,py=0,ct=0,r0=0.;
   for(let k=0;k<x.length;k+=3){
      const xk=x[k],yk=x[k+1],zk=x[k+2];
      const u=R[0][0]*xk+R[0][1]*yk+R[0][2]*zk,v=R[1][0]*xk+R[1][1]*yk+R[1][2]*zk;
      low=min(low,zk);x0=min(x0,u);x1=max(x1,u);y0=min(y0,v);y1=max(y1,v)
   }
   for(let k=0;k<x.length;k+=3){
      const a=max(0,1.-(x[k+2]-low)/.132)**2;
      px+=x[k]*a;py+=x[k+1]*a;r0+=(x[k]*x[k]+x[k+1]*x[k+1])*a;ct+=a
   }
   px/=ct;py/=ct;
   const foot=sqrt(max(.017,r0/ct-px*px-py*py));
   const unit=opt.pxu||min(view[2]/max(.2,x1-x0),view[3]/max(.2,y1-y0))*(opt.span??.845);
   const mag=[unit*2/view[2],unit*2/view[3]],shift=opt.shift||[-mag[0]*(x0+x1)*.5,-mag[1]*(y0+y1)*.5+.026];
   const pass=p=>{
      p.use();p.mat('cam',R);p.vec('scale',mag);p.vec('offset',shift);
      p.num('beam',lamp*rad);p.int('detail',opt.simple?0:quality);p.int('shade',0);
      cams.forEach((M,k)=>p.mat('sun['+k+']',M))
   };
   pass(backdrop);backdrop.vec('size0',[canvas.width,canvas.height]);backdrop.num('dark',dark);
   backdrop.vec('base',[px,py,low-thickness*.503,foot*1.18]);backdrop.vec('foot',[px,py,low]);
   gl.bindVertexArray(null);gl.drawArrays(gl.TRIANGLES,0,3);
   pass(shell);shell.int('metal',material);shell.int('work',j);shell.num('finish',finish);
   shell.int('paint',paint);shell.int('speck',1);
   gl.enable(gl.DEPTH_TEST);gpu.draw();
   if(opt.forces)arrows(m,x,frame,R,mag,shift,unit);
   return {R,mag,shift,unit,low,foot:[px,py],bounds:[x0,x1,y0,y1],error:gl.getError()}
 }
 return {draw,gl}
}
