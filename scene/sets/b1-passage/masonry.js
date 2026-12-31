// 同一列的壁灯、铜件和柱脚打成几批，灯光在细小的磨损处断开。
// 这些痕留在墙和玻璃上，镜头侧过来才能看见。
import * as T from 'three';
import { TAU,V,Batch,lamp } from '../../lib/geometry.js';

const slate=0x3f3651,gilt=0xffcb79,shadow=0x251a2b,brass=0x995a3e,wood=0x57313b;
const spindle=new T.CylinderGeometry(.65,1,1,10),globe=new T.SphereGeometry(1,12,9);
const body=new T.CylinderGeometry(1,1,1,10);
const keel=new T.OctahedronGeometry(1);
export function sconce(stone,light,group,map,sign,z,index) {
  const x=sign*2.87,h=2.23;
  const tint=index%2?0xffa555:0x6ac4f7;
  const hot=index%2?0xffdf83:0x9ad8eb;
  const at=(u,v,d)=>V(x-sign*u,h+v,z+d);
  const center=at(.16,0,0);
  for(const [v,t,s,w] of [
    [-.5,brass,.064,.145],[-.422,gilt,.048,.019],[-.344,shadow,.079,.113],
    [-.279,brass,.14,.033],[-.247,gilt,.116,.027],[-.213,wood,.106,.039],
    [.213,brass,.123,.056],[.24,gilt,.129,.017],[.278,wood,.116,.055],[.357,brass,.094,.125]
  ]) stone.add(v===.357?spindle:body,t,at(.16,v,0),V(s,w,s));
  stone.add(keel,gilt,at(.16,.424,0),V(.04,.078,.04));
  stone.add(keel,wood,at(.16,-.59,0),V(.041,.083,.041));
  stone.add(keel,brass,at(-.01,0,0),V(.06,.69,.105));
  stone.beam(brass,at(0,-.36,0),at(.16,-.371,0),.044,.033);
  stone.beam(brass,at(0,.37,0),at(.16,.371,0),.034,.035);
  stone.beam(gilt,at(0,.62,0),at(.171,.378,0),.013);
  light.add(globe,tint,center,V(.089,.247,.089));
  light.add(spindle,hot,at(.16,-.05,.026),V(.061,.298,.068));
  for(let j=0;j<6;j++){
    const a=j*TAU/6;
    const p=(b,v,r)=>at(.16+r*Math.cos(b),v,r*Math.sin(b));
    const top=p(a,.201,.086),mid=p(a+.22,0,.115),bottom=p(a,-.201,.086);
    stone.beam(brass,top,mid,.011);stone.beam(wood,mid,bottom,.009);
    stone.beam(brass,top,p(a+.98,.107,.099),.006);
    stone.beam(brass,bottom,p(a+.98,-.11,.094),.006);
    stone.add(keel,gilt,mid,V(.018,.041,.018));
  }
  const splash=lamp(group,map,at(.22,.022,.085),3.19,.64,tint);
  const core=lamp(group,map,at(.221,0,.106),.74,.83,hot);
  splash.userData.shine=.59;core.userData.shine=.88;
  // 捕光的细长石棱与柱头斜撑
  for(const d of [-1,1]){
    for(const u of [-.43,-.263,-.16,.012]){
      const width=u<-.29 ? .33 : u<-.2 ? .23 : .13;
      stone.box(u===-.263?brass:slate,x+sign*.19,3.73-u,z+d*width,.39,.16,width*.77);
    }
    for(let j=0;j<4;j++){
      const dx=.056*j;
      const a=at(-.036,.98+dx,.193*d),b=at(.014,1.28+dx,.271*d);
      stone.beam(j%2?gilt:brass,a,b,.018,.029);
    }
    const a=at(-.146,1.51,.191*d);
    const mid=at(-.28,1.94,1.1*d);
    stone.beam(brass,a,mid,.048);
    stone.beam(wood,mid,at(-.347,2.69,1.51*d),.054);
    for(let j=0;j<7;j++) {
      const m=at(-.002,-1.48-.055*j,.155*d);
      stone.add(j%2?spindle:body,j%2?brass:slate,m,V(.045+j*.012,.049,.045+j*.012));
    }
    stone.beam(brass,at(-.004,-1.48,.155*d),at(-.004,.98,.155*d),.017);
  }
  return [splash,core];
}

export function wallMaterial() {
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72});
  const pulse={value:0},dark={value:0};
  mat.onBeforeCompile=s=>{
    s.uniforms.pulse=pulse;s.uniforms.shadowFall=dark;
    s.vertexShader='varying vec3 stone;\n'+s.vertexShader.replace(
      '#include <begin_vertex>','#include <begin_vertex>\n stone=position;');
    s.fragmentShader='varying vec3 stone;uniform float pulse,shadowFall;\n'+s.fragmentShader.replace(
      '#include <color_fragment>',`
      #include <color_fragment>
      vec2 g=stone.zy+stone.xy*.526;
      vec2 h=floor(g*vec2(107.,293.));
      vec3 v=fract(h.xyx*.1073);v+=dot(v,v.yzx+33.);
      float stipple=fract((v.x+v.y)*v.z);
      float a=sin(8.*g.x-3.*g.y+.29*sin(13.*g.y));
      float b=sin(44.*g.x+14.*g.y+6.*a);
      diffuseColor.rgb*=.91+.067*a+.04*b+.124*(stipple-.43);
      vec3 p=stone;p.x=abs(p.x);
      float j=round((5.-p.z)/3.17);
      p.z-=5.-j*3.17;
      float d=length((p-vec3(2.71,2.22,.0))*vec3(1.,.58,1.));
      vec3 glow=mix(vec3(.167,.52,.98),vec3(.98,.366,.06),mod(j,2.));
      float on=1.-smoothstep(3.12+j*.18,4.32+j*.206,shadowFall);
      diffuseColor.rgb*=.59+.36*smoothstep(.05,.63,p.y)+.3*abs(normalize(vNormal).y);
      diffuseColor.rgb+=glow*(.65+.038*sin(pulse*5.+j))*exp(-d*2.27)*on*(.75+.48*stipple);
      // 窗里的斑纹仅投在侧边。保留了中央向门收去的直线。
      float facet=sin(4.4*p.z+3.7*p.y+sin(31.*p.z+p.x*43.)*.076)+.81*cos(4.4*p.z-3.4*p.y);
      float sun=smoothstep(-.6,1.23,facet)*smoothstep(2.19,3.16,p.x)*on;
      diffuseColor.rgb+=glow*sun*.103;
      `);
  };
  return {mat,update(time,fall){pulse.value=time;dark.value=fall;}};
}

export function ceiling(root,map,stone,gold,z) {
  const y=5.52;
  stone.beam(brass,V(0,6.88,z),V(0,y+.17,z),.025);
  for(let i=0;i<5;i++){
    const u=i*.21;
    stone.add(keel,brass,V(0,y+.36+u,z),V(.044,.082,.044));
  }
  stone.add(spindle,wood,V(0,y+.23,z),V(.25,.23,.25));
  gold.add(globe,0xffc469,V(0,y,z),V(.131,.22,.131));
  for(const h of [-.19,.14,.191]){
    stone.add(body,h<0?brass:gilt,V(0,y+h,z),V(.212,.035,.212));
  }
  for(let i=0;i<7;i++){
    const a=i*TAU/7;
    const p=(r,h)=>V(r*Math.sin(a),y+h,z+r*Math.cos(a));
    stone.beam(brass,p(.173,.173),p(.2,-.18),.016);
    stone.beam(gilt,p(.19,-.18),p(.046,-.38),.01);
    gold.add(keel,0xffc674,p(.201,-.24),V(.024,.082,.024));
  }
  return lamp(root,map,V(0,y,z+.19),2.56,.67,0xffb961);
}
