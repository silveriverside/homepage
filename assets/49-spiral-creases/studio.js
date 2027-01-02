'use strict';
const SpiralStudio=((S,G,L)=>{
const {add,mul,scale,unit,dot,sub,cross,rad,clamp}=S;
const {min,max,sin,cos,PI,floor,abs}=Math;
const ok=(q,why)=>{if(!q)throw Error(why)};
function frame(az,elev,roll=0){
 const a=az*rad,b=elev*rad,w=roll*rad;
 const R=[cos(a),sin(a),0],V=[sin(a)*cos(b),-cos(a)*cos(b),sin(b)],U=cross(V,R);
 return [scale(mul(R,cos(w)),U,sin(w)),scale(mul(U,cos(w)),R,-sin(w)),V];
}
function from(eye){
 const V=unit(eye),R=unit(cross([0,1,0],V));
 return [R,cross(V,R),V];
}
function shader(gl,vs,fs){
 const prog=gl.createProgram();
 for(const [kind,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
    const s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);
    ok(gl.getShaderParameter(s,gl.COMPILE_STATUS),gl.getShaderInfoLog(s));
    gl.attachShader(prog,s);gl.deleteShader(s);
 }
 gl.linkProgram(prog);
 ok(gl.getProgramParameter(prog,gl.LINK_STATUS),gl.getProgramInfoLog(prog));
 const n=gl.getProgramParameter(prog,gl.ACTIVE_UNIFORMS),params=[];
 for(let i=0;i<n;i++){
    let {name,type}=gl.getActiveUniform(prog,i),u=gl.getUniformLocation(prog,name);
    let key=type===gl.FLOAT?'1f':type===gl.FLOAT_VEC2?'2fv':type===gl.FLOAT_VEC3?'3fv':type===gl.FLOAT_MAT3?'m':'1i';
    params.push([name,u,key]);
 }
 return values=>{
    gl.useProgram(prog);
    for(let [k,u,t] of params){
       ok(values[k]!==undefined,'缺参数 '+k);
       if(t==='m')gl.uniformMatrix3fv(u,false,values[k]);
       else gl['uniform'+t](u,values[k]);
    }
 };
}
function depthTexture(gl,w,h){
 const fb=gl.createFramebuffer(),tex=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,w,h);
 for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
 for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
 gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,tex,0);
 gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
 ok(gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE,'阴影贴图未就绪');
 return {fb,tex,w,h};
}
let grainMap;
function noiseData(){
 if(grainMap)return grainMap;
 const size=768;
 const a=new Uint8Array(size*size*4);
 const buffer=new Float32Array(size*size);
 let key=151352;
 const rand=()=>{key=(Math.imul(1664525,key)+1013904223)>>>0;return key/4294967296};
 const curve=x=>x*x*(3.-2.*x);
 function octave(W,H,A){
   let f=Float32Array.from({length:W*H},()=>2*rand()-1);
   for(let j=0;j<size;j++){
     let y=j*H/size,n=floor(y),v=curve(y-n),ya=n*W,yb=((n+1)%H)*W;
     for(let i=0;i<size;i++){
       let x=i*W/size,k=floor(x),l=(k+1)%W,u=curve(x-k);
       let p=f[ya+k]*(1-u)+u*f[ya+l],q=f[yb+k]*(1-u)+u*f[yb+l];
       buffer[j*size+i]+=A*(p*(1-v)+q*v);
     }
   }
 }
 function transfer(c,f){for(let i=0;i<size*size;i++)a[i*4+c]=Math.round(255*clamp(f(buffer[i],i)));buffer.fill(0)}
 octave(5,512,.29);octave(18,346,.23);octave(2,130,.09);octave(62,550,.12);
 transfer(0,x=>x+.5);
 for(let i=0;i<8;i++)octave(3*2**i,3*2**i,.162*.88**i);
 transfer(1,x=>.5+x);
 // 从同一材料平面读交错的晶带。每组取向有自己的间距、粗细、截断位置和窄边。
 const bands=[[9,5],[3,-14],[14,-5],[7,9]].map(([u,v],j)=>{
    const rows=Array.from({length:23},()=>[.12+.72*rand(),(.029+.31*rand()**2)*(j===3?.57:1.),rand(),.32+.61*rand(),rand()]);
    return (x,y,out)=>{
       const h=u*x+v*y,dist=u*y-v*x,id=floor(h);
       const a=rows[(id+69)%23];
       const local=h-id-a[0];
       const d=abs(local);
       const width=a[1];
       if(d>width+.028)return;
       const rank=width*2.9+.23*a[2]+.16*cos(2.1*dist+11.3*a[2]);
       if(rank<out[0])return;
       let metal=a[3]+(local>0?.04:-.028)*a[4];
       if(d>width-.014)metal=d>width?.098:.93;
       else if(abs(local-width*.4)<.013)metal-=.08;
       out[0]=rank;out[1]=metal;
    };
 });
 const score=[0,0];
 transfer(2,(z,i)=>{
    const x=i%size/size,y=floor(i/size)/size;
    score[0]=0;score[1]=.224+.14*(a[4*i+1]/255)-.15*(a[4*i]/255);
    for(let b of bands)b(x,y,score);
    return score[1];
 });
 transfer(3,()=>rand());
 grainMap={a,size};return grainMap;
}
function pattern(gl){
 const {a,size}=noiseData(),tex=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,a);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 return tex;
}
class Room{
 constructor(canvas,density=1){
   this.canvas=canvas;
   const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'});
   ok(gl,'此处需要 WebGL2');
   this.map=shader(gl,L.mapVS,L.empty);this.plane=shader(gl,L.planeVS,L.planeFS);this.final=shader(gl,L.foldVS,L.foldFS);
   this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
   this.buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);
   let off=0;
   [3,3,2,3,3,1,3,3,3].forEach((n,k)=>{
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k,n,gl.FLOAT,false,G.stride*4,off*4);off+=n;
   });
   const size=max(512,Math.round(1536*density));
   this.direct=depthTexture(gl,size,size);
   this.zenith=depthTexture(gl,size,size);
   this.under=depthTexture(gl,size,size);
   this.front=depthTexture(gl,size,size);
   this.grain=pattern(gl);
   this.va=null;
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindVertexArray(null);
 }
 draw(s,X,view={}){
   const gl=this.gl;
   const {x=0,y=0,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,el=53,az=3,roll=0,light=-12,
    shift=[0,0],surface=4,marks=false,stress=false,grid=false,alpha=false,moving=false,dark=false,ev=1}=view;
   if(!w||!h)return;
   const [R,U,V]=frame(az,el,roll);
   const world=view.world||s.blank;
   const radius=world.r;
   const origin=world.center;
   const angle=light*rad;
   const lamp=from([-.69*cos(angle)+.52*sin(angle),.69*sin(angle)+.52*cos(angle),.62]);
   const sky=from(view.plan?[0,0,1]:[0,.594,.804]);
   const spanY=view.height||2.53*max(1,h/w);
   const span=[spanY*w/h,spanY];
   const up=add(mul(U,sky[2][1]),mul(V,sky[2][2]));
   let ground=1e4;
   for(let i=0;i<X.length;i+=3)ground=min(ground,dot(up,[X[i],X[i+1],X[i+2]]));
   const params={camera:[...R,...U,...V],lamp:lamp.flat(),sky:sky.flat(),angle,origin,radius,span,shift,
      moving,dark,alphaBG:alpha,ground:(ground-dot(up,origin))/radius-.004,
      directMap:0,zenithMap:1,frontMap:2,pixels:[gl.drawingBufferWidth,gl.drawingBufferHeight],noiseMap:3,underside:4,surface,exposure:ev,creases:marks,mesh:grid,stress,difference:!!view.errors};
   gl.disable(gl.SCISSOR_TEST);gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);
   gl.depthMask(true);gl.depthFunc(gl.LESS);
   gl.bindVertexArray(this.vao);
   if(this.last!==X||this.sheet!==s||this.errors!==view.errors||view.reload){
     this.last=X;this.sheet=s;
     this.errors=view.errors;
     this.va=G.update(s,X,this.va,this.errors);
     gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);
     gl.bufferData(gl.ARRAY_BUFFER,this.va,gl.DYNAMIC_DRAW);
   }
   const n=this.va.length/G.stride;
   for(const [pass,map] of [this.direct,this.zenith,this.front,this.under].entries()){
      gl.bindFramebuffer(gl.FRAMEBUFFER,map.fb);gl.viewport(0,0,map.w,map.h);
      gl.clearDepth(pass===3?0:1);gl.depthFunc(pass===3?gl.GREATER:gl.LESS);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      this.map({...params,pass});
      gl.drawArrays(gl.TRIANGLES,0,n);
   }
   gl.depthFunc(gl.LESS);gl.clearDepth(1);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);
   gl.viewport(x,y,w,h);gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,w,h);
   for(let [k,tex] of [this.direct.tex,this.zenith.tex,this.front.tex,this.grain,this.under.tex].entries()){
     gl.activeTexture(gl.TEXTURE0+k);gl.bindTexture(gl.TEXTURE_2D,tex);
   }
   gl.clear(gl.DEPTH_BUFFER_BIT);
   gl.bindVertexArray(null);gl.disable(gl.DEPTH_TEST);
   this.plane(params);gl.drawArrays(gl.TRIANGLES,0,3);
   gl.bindVertexArray(this.vao);gl.enable(gl.DEPTH_TEST);
   this.final(params);gl.drawArrays(gl.TRIANGLES,0,n);
   gl.disable(gl.SCISSOR_TEST);gl.bindVertexArray(null);
   return p=>{
     const q=sub(p,origin);
     return [x+w*(.5+shift[0]+dot(q,R)/radius/span[0]),gl.drawingBufferHeight-y-h*(.5+shift[1]+dot(q,U)/radius/span[1]),dot(q,V)];
   };
 }
}
return {Room,frame};
})(ScrollSheet,SpiralMesh,RidgeLight);
