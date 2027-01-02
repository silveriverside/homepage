'use strict';
const CupRenderer=((G,S)=>{
const {sin,cos,PI,max,min,sqrt}=Math;
const {unit,cross,add,sub,mul,dot,inc,middle}=G;
const rad=PI/180;
function basis(yaw,elev,roll=0){
 const a=yaw*rad,b=elev*rad,w=roll*rad;
 const x=[-sin(a),cos(a),0],v=[cos(a)*cos(b),sin(a)*cos(b),sin(b)],y=cross(v,x);
 return [inc(mul(x,cos(w)),y,sin(w)),inc(mul(y,cos(w)),x,-sin(w)),v];
}
function view(position,aspect=1){
 const {yaw,el,roll=0,origin=[0,0,0],height=4,shift=[0,0]}=position;
 const basis3=basis(yaw,el,roll),[R,U,V]=basis3;
 const width=aspect*height;
 const anchor=inc(inc(origin,R,-shift[0]*width),U,shift[1]*height);
 const inv=[2/width,2/height,-1/9];
 function project(p){
    const delta=sub(p,anchor);
    return [.5+dot(delta,R)/width,.5-dot(delta,U)/height,dot(delta,V)];
 }
 return {anchor,basis3,inv,project};
}
function addShader(gl,kind,code){
 const a=gl.createShader(kind);
 gl.shaderSource(a,code);gl.compileShader(a);
 if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(a));
 return a;
}
function program(gl,v,f){
 const p=gl.createProgram();
 for(let s of [addShader(gl,gl.VERTEX_SHADER,v),addShader(gl,gl.FRAGMENT_SHADER,f)]){
    gl.attachShader(p,s);gl.deleteShader(s);
 }
 gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
 const q={};
 for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){
    const u=gl.getActiveUniform(p,i);
    const a=gl.getUniformLocation(p,u.name);
    const put=({
       [gl.INT]:x=>gl.uniform1i(a,x),
       [gl.SAMPLER_2D]:x=>gl.uniform1i(a,x),
       [gl.FLOAT]:x=>gl.uniform1f(a,x),
       [gl.FLOAT_VEC2]:x=>gl.uniform2fv(a,x),
       [gl.FLOAT_VEC3]:x=>gl.uniform3fv(a,x),
       [gl.FLOAT_MAT3]:x=>gl.uniformMatrix3fv(a,false,x.flat())
    })[u.type];
    if(!put)throw Error(u.name);
    q[u.name]=put;
 }
 return params=>{
    gl.useProgram(p);
    for(let k in params)if(q[k])q[k](params[k]);
 };
}
function buffer(gl,depth,size){
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 const filter=depth?gl.NEAREST:gl.LINEAR;
 const wrap=depth?gl.CLAMP_TO_EDGE:gl.REPEAT;
 for(let p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,wrap);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,depth?gl.NEAREST:gl.LINEAR_MIPMAP_LINEAR);
 if(depth)gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,size,size,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
 else gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,depth?gl.DEPTH_ATTACHMENT:gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 if(depth){gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE)}
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('深度图初始化失败');
 return {t,fb,size};
}
class Studio{
 constructor(canvas,hi=1024){
    const gl=this.gl=canvas.getContext('webgl2',{antialias:true,alpha:false,preserveDrawingBuffer:false,powerPreference:'high-performance'});
    if(!gl)throw Error('此设备未启用 WebGL2');
    this.canvas=canvas;
    this.shade=program(gl,S.vertex,S.metal);
    this.depth=program(gl,S.vertex,S.blank);
    this.base=program(gl,S.full,S.backdrop);
    this.sheet=new G.Mesh();
    const gen=program(gl,S.full,S.noise);
    const noise=this.noise=buffer(gl,false,1024);
    gl.viewport(0,0,1024,1024);gen({});
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.generateMipmap(gl.TEXTURE_2D);
    const ext=gl.getExtension('EXT_texture_filter_anisotropic');
    if(ext)gl.texParameterf(gl.TEXTURE_2D,ext.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    this.shadow=buffer(gl,true,hi);
    this.front=buffer(gl,true,hi);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    const vao=this.vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.vertices=gl.createBuffer();this.indices=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vertices);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.indices);
    for(let [i,a,b] of [[0,3,0],[1,3,3],[2,2,6],[3,4,8]]){
       gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,a,gl.FLOAT,false,4*G.width,4*b);
    }
    gl.bindVertexArray(null);
 }
 viewport(w,h){
    const c=this.canvas;
    if(c.width!==w)c.width=w;
    if(c.height!==h)c.height=h;
 }
 upload(a,opt={}){
    const gl=this.gl;
    const mesh=G.build(this.sheet,a,opt);
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vertices);
    gl.bufferData(gl.ARRAY_BUFFER,mesh.v.subarray(0,mesh.top*G.width),gl.DYNAMIC_DRAW);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.i.subarray(0,mesh.ptr),gl.DYNAMIC_DRAW);
    return mesh;
 }
 draw(a,cam,options={},rect=null){
    const gl=this.gl;
    const m=options.keep?this.sheet:this.upload(a,options);
    if(typeof cam==='function')cam=cam(m);
    const [x,y,W,H]=rect||[0,0,gl.drawingBufferWidth,gl.drawingBufferHeight];
    if(W*H<1)return;
    const frame=view(cam,W/H),{anchor,basis3:[R,U,V],inv}=frame;
    const angle=(options.light||0)*rad;
    const light=unit(inc(mul(V,.62),add(mul(R,-.55*cos(angle)-.69*sin(angle)),mul(U,.69*cos(angle)-.55*sin(angle))),1));
    const lx=unit(cross(U,light)),ly=cross(light,lx);
    const lamp=[lx,ly,light];
    const mid=middle(...m.extent,.5);
    const size=m.ptr>m.sheetCount?3.86:Math.max(1.72,G.len(sub(m.extent[0],m.extent[1]))*.54);
    const invLight=[1/size,1/size,-1/size];
    const geometry={frame:frame.basis3,anchor,inv};
    gl.disable(gl.SCISSOR_TEST);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    const pass=(map,data)=>{
       gl.bindFramebuffer(gl.FRAMEBUFFER,map.fb);
       gl.viewport(0,0,map.size,map.size);
       gl.clear(gl.DEPTH_BUFFER_BIT);
       this.depth(data);
       gl.drawElements(gl.TRIANGLES,m.ptr,gl.UNSIGNED_INT,0);
    };
    pass(this.shadow,{frame:lamp,anchor:mid,inv:invLight});
    pass(this.front,geometry);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.viewport(x,y,W,H);
    gl.enable(gl.SCISSOR_TEST);gl.scissor(x,y,W,H);
    gl.disable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindVertexArray(null);
    this.base({aspect:W/H,center:[.49,.47]});
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    for(let [i,b] of [this.noise,this.shadow,this.front].entries()){
       gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,b.t);
    }
    this.shade({...geometry,lampFrame:lamp,lampCenter:mid,shadowSize:size,
       surfaceMap:0,shadowMap:1,frontMap:2,
       backlight:options.depth??(a.stage===7?min(1,Math.hypot(a.b,a.G)*1.4):0),lightAngle:angle,illum:options.illum??1.,grid:options.grid??0,finish:options.finish||0});
    gl.drawElements(gl.TRIANGLES,m.ptr,gl.UNSIGNED_INT,0);
    gl.disable(gl.SCISSOR_TEST);
    frame.rect=[x,y,W,H];
    return frame;
 }
}
return {Studio,view,basis};
})(CupMesh,CupLight);
