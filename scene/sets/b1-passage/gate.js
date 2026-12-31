// 把脚下的年轮接到木料上。门环悬在铜轴上，被门带动，再借自身的重量落下。
import * as T from 'three';
import { V, TAU, Batch, smooth } from '../../lib/geometry.js';
import { metal } from './carried.js';

const copper=0xb37444,gold=0xedb769,shadow=0x55273a,oxide=0x262536;
const cap=new T.SphereGeometry(1,10,7);
const front=new T.Quaternion().setFromAxisAngle(V(1,0,0),Math.PI*.5);
const pin=new T.CylinderGeometry(1,1,1,36);
function half(b,s,r,y,z,c,w,start=-.25,end=.25) {
  const mat=new T.TorusGeometry(r,w,5,Math.ceil((end-start)*88),TAU*(end-start));
  const q=new T.Quaternion().setFromAxisAngle(V(0,0,1),s===1?TAU*start:Math.PI+TAU*start);
  b.add(mat,c,V(-s*1.55,y,z),V(1,1,1),q);
  mat.dispose();
}
function doorSkin(){
  return new T.ShaderMaterial({
    uniforms:{light:{value:0},seam:{value:0},sun:{value:0}},
    vertexShader:`
      varying vec3 wood,n;
      void main(){
        wood=position;n=normalMatrix*normal;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 wood,n;
      uniform float light,seam,sun;
      float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.101,.131,.151));q+=dot(q,q.zxy+17.41);return fract((q.z+q.y)*q.x);}
      float noise(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      void main(){
        float x=abs(wood.x),u=(1.564-x);
        float y=wood.y-2.12;
        vec2 p=vec2(x,wood.y);
        float r=length(vec2(u,y));
        float knot=length(vec2((x-.57),.26*(y-.51)))*22.;
        float k=p.x+sin(12.*p.x+1.7*p.y)*.032+.041*noise(p*vec2(15.,3.))+.13*exp(-.62*knot);
        float grain=noise(vec2(121.*k,3.*p.y))*.77+.25*noise(vec2(k*526.,p.y*4.));
        float board=abs(fract(4.43*x-.09)-.5);
        float join=1.-smoothstep(.001,.009+fwidth(board),board);
        float frame=max(.0,1.-smoothstep(.001,.071,abs(y)-1.91));
        float ao=frame*smoothstep(.031,.19,u)*(1.-.44*join);
        float stain=.17+.83*smoothstep(.03,.73,x*(1.52-x)+.23);
        float brass=1.-smoothstep(.003,.008+fwidth(r),abs(fract(r*7.24+.049*grain)-.5));
        float shade=smoothstep(.0,.034,abs(r-1.19))*smoothstep(.0,.054,abs(r-.29))*.54+.46;
        float patina=1.-.47*exp(-17.*abs(r-.74))-.18*exp(-7.*abs(r-.36));
        vec3 lacquer=mix(vec3(.012,.008,.023),vec3(.121,.028,.022),grain);
        lacquer+=vec3(.083,.059,.018)*brass*(1.-smoothstep(.89,1.38,r));
        vec3 base=lacquer*ao*stain*shade*patina*(.94+.21*n.x)*light;
        base+=vec3(.11,.031,.019)*light*exp(-4.3*abs(x-.926))*smoothstep(.5,.92,grain);
        vec3 tint=mix(vec3(.82,.104,.02),vec3(1.,.72,.29),sun);
        base+=seam*tint*(.001+.124*exp(-7.*u)+.246*exp(-91.*u))*(.33+.88*grain);
        gl_FragColor=vec4(base,1.);
        #include <colorspace_fragment>
      }
    `
  });
}

function leaf(root,s,wood,finish) {
  const hinge=new T.Group();
  hinge.position.set(s*1.57,.0,-30.72);
  root.add(hinge);
  const base=new Batch(),b=new Batch();
  base.box(0x34182c,-s*.785,2.19,0,1.558,4.38,.12);
  base.mesh(hinge,wood,false);
  const y=2.12;
  for(const [x,w,col] of [[.071,.123,shadow],[.093,.036,copper],[.156,.011,gold],[1.524,.074,shadow],[1.556,.011,gold]]){
    b.box(col,-s*x,2.19,.085,w,4.38,.061);
  }
  for(const yy of [.104,.192,4.16,4.243]){
    b.box(copper,-s*.76,yy,.084,1.37,.037,.049);
  }
  // 两扇合起来才是一只完整表盘。小刻线在中轴内侧断开。
  for(const [r,c,w] of [[.242,shadow,.047],[.289,copper,.019],[.69,oxide,.052],[.729,copper,.016],
    [.749,gold,.006],[1.163,oxide,.056],[1.118,copper,.009],[1.204,copper,.026],[1.244,gold,.008]]) {
    half(b,s,r,y,.085,c,w);
  }
  const at=(a,r,z)=>V(-s*(1.55-r*Math.cos(a)),y+r*Math.sin(a),z);
  for(let j=-14;j<=14;j++){
    const a=TAU*j/60,hour=j%5===0;
    b.beam(hour?gold:copper,at(a,hour?.943:1.031,.083),at(a,1.11,.083),hour?.021:.008,.019);
    if(hour){
      b.add(cap,copper,at(a,.834,.095),V(.043,.043,.029));
      for(const k of [-1,1]){
        b.beam(shadow,at(a,.642,.066),at(a+k*.081,.491,.066),.018,.022);
        b.beam(copper,at(a+k*.081,.491,.066),at(a,.367,.066),.009,.024);
      }
    }
  }
  for(const sign of [-1,1]){
    const h=y+sign*1.84;
    for(let i=0;i<4;i++) {
      const u=i*.084;
      b.beam(i?0x8c5635:gold,V(-s*(1.48-u),h-sign*.064,.074),V(-s*(1.48-u),h-sign*(.417-u*.456),.074),.012,.019);
      b.beam(copper,V(-s*(.241+u),h-sign*.048,.074),V(-s*(.241+u),h-sign*(1.12-u*1.37),.074),.024,.022);
      b.beam(copper,V(-s*(.241+u),h-sign*(1.12-u*1.37),.074),V(-s*(.524+u),h-sign*(.79-u*1.37),.074),.013,.022);
    }
  }
  for(const x of [.101,1.508]){
    for(let j=0;j<13;j++) b.add(cap,j%3===0?copper:shadow,V(-s*x,.274+j*.307,.121),V(.026,.026,.02));
  }
  const lug=-s*1.296;
  for(const [r,z,c] of [[.169,.125,shadow],[.143,.148,copper],[.106,.17,oxide],[.084,.189,gold]]){
    b.add(pin,c,V(lug,y,z),V(r,.043,r),front);
  }
  b.add(cap,copper,V(lug,y,.205),V(.092,.067,.046));
  b.mesh(hinge,finish,false);
  const knocker=new T.Group(),bail=new Batch();
  knocker.position.set(lug,y,.221);
  hinge.add(knocker);
  bail.add(new T.TorusGeometry(.119,.023,8,38),copper,V(0,-.117,0),V(1,1.2,1));
  bail.add(cap,gold,V(0,-.252,0),V(.034,.027,.031));
  bail.add(cap,shadow,V(0,-.261,0),V(.059,.022,.026));
  bail.mesh(knocker,finish,false);
  return (t,sg,motion)=>{
    // 一扇先吃力，门闩弹回一点，两扇才往观众这一侧冲开。
    const a=t-(s>0?.0:.073);
    const jar=Math.sin(34.1*(a-6.68))*Math.exp(-5.4*Math.max(0,a-6.68))*smooth(6.62,6.707,a);
    const thrust=.292*smooth(6.54,6.897,a)-.039*smooth(6.904,7.038,a);
    const rush=.79*smooth(7.047,7.562,a)-.043*smooth(7.56,7.82,a);
    const open=sg?smooth(6.55,7.86,a):thrust+rush;
    const strain=sg?0:motion*jar*.033;
    hinge.rotation.y=s*(sg?-1.443*open:1.49*open+strain);
    const q=Math.max(0,a-7.32);
    const swing=.42*Math.sin(15*q)*Math.exp(-2.14*q);
    knocker.rotation.x=sg?-.168*Math.sin(open*Math.PI):-(.062+Math.abs(jar*.45+swing))*motion;
    return open;
  };
}

export function gate(root) {
  const finish=metal(),wood=doorSkin(),frame=new Batch();
  const left=leaf(root,-1,wood,finish),right=leaf(root,1,wood,finish);
  for(const s of [-1,1]){
    for(const [x,w,d,col] of [[1.71,.22,.2,shadow],[1.61,.081,.299,copper],[1.568,.023,.41,gold],
      [1.79,.062,.28,copper],[1.872,.037,.29,oxide]]){
      frame.box(col,s*x,2.283,-30.798,w,4.56,d);
    }
    for(const h of [.43,2.19,3.918]){
      frame.box(shadow,s*1.629,h,-30.61,.152,.352,.168);
      for(const k of [-1,1]){
        frame.box(copper,s*1.624,h+k*.156,-30.591,.169,.031,.164);
      }
    }
    for(let j=0;j<14;j++)frame.add(cap,copper,V(s*1.74,.295*j+.114,-30.649),V(.039,.037,.036));
  }
  frame.box(shadow,0,4.43,-30.68,3.81,.19,.25);
  frame.box(copper,0,4.359,-30.563,3.66,.032,.047);
  frame.mesh(root,finish,false);
  return (t,sg,mood,motion,torch)=>{
    const l=left(t,sg,motion),r=right(t,sg,motion),open=(l+r)*.5;
    const sun=sg?smooth(6.33,7.91,t):0;
    const rim=smooth(5.81,6.88,t)*(1-smooth(7.56,8.32,t));
    wood.uniforms.light.value=.051+.84*mood+.19*torch;
    wood.uniforms.sun.value=sg?1:0;
    wood.uniforms.seam.value=.29*rim+sun;
    finish.uniforms.glow.value=.026+.74*mood+sun*.64+rim*.112+.121*torch;
    return {open,left:l,right:r};
  };
}
