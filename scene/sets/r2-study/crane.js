// 同一张朱砂纸。薄层只留原件的显示偏移。摊开最后一道翼折时绕纸心转动，
// 纸尖、喙和书上的投影都用这组顶点。点进折纸台后由完整原作接手。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';
import { points, panels } from './crane-layout.js';

export function pattern(c,x,y,r){
  c.save();c.translate(x,y);c.rotate(-.16);
  const seen=new Set();
  c.lineCap='round';
  for(const [, ,...ids] of panels){
    for(let i=0;i<ids.length;i++){
      const a=points[ids[i]],b=points[ids[(i+1)%ids.length]];
      const key=[ids[i],ids[(i+1)%ids.length]].sort().join(',');
      if(seen.has(key)) continue;
      seen.add(key);
      const frame=Math.abs(a[3]+b[3])===200000||Math.abs(a[4]+b[4])===200000;
      const bias=a[3]*b[4]-a[4]*b[3];
      c.strokeStyle=frame?'#814b36':bias>0?'#984b36':'#2c586c';
      c.setLineDash(frame?[]:bias>0?[8,5]:[3,5]);
      c.lineWidth=frame?2:bias>0?1.42:1.17;
      c.beginPath();c.moveTo(a[3]*r*1e-5,a[4]*r*1e-5);
      c.lineTo(b[3]*r*1e-5,b[4]*r*1e-5);c.stroke();
    }
  }
  c.restore();
}

const vertexShader=`attribute vec3 crease;
varying vec2 paper;
varying vec3 location,plane;
varying float edge;
void main(){
  location=position;
  plane=normal;
  paper=uv;
  edge=crease.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(location,1.);
}`;
const fragmentShader=`varying vec2 paper;
varying vec3 location,plane;
varying float edge;
uniform vec3 lamp;
float cell(vec2 p){
  vec3 w=fract(p.xyx*vec3(.1031,.103,.0973));
  w+=dot(w,w.yzx+33.33);
  return fract((w.x+w.y)*w.z);
}
float n(vec2 p){
  vec2 g=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(cell(g),cell(g+vec2(1,0)),f.x),mix(cell(g+vec2(0,1)),cell(g+1.),f.x),f.y);
}
void main(){
  vec3 N=normalize(plane)*(gl_FrontFacing?1.:-1.);
  vec3 L=normalize(lamp-location);
  float key=max(.0,dot(N,L));
  float ear=pow(clamp(N.y+.17,.0,1.),2.);
  float wash=n(paper*31.);
  float pulp=n(paper*vec2(67.,253.));
  float dust=cell(floor(paper*538.));
  vec2 q=paper*5.;
  float print=length(fract(q+.5)-.5);
  float star=(1.-smoothstep(.009,.035,abs(print-.33)))*smoothstep(.39,.73,cell(floor(q+.5)));
  vec3 red=vec3(.72,.049,.024);
  vec3 color=mix(red,vec3(.98,.194,.058),.12+.39*wash+.13*star);
  color*=.71+.32*pulp+.125*dust;
  float turn=.34+.72*key+.27*ear;
  turn*=.86+.27*smoothstep(-.19,.19,N.z);
  float occlusion=1.-.42*exp(-abs(location.x+.117)*54.)*(1.-ear);
  float hairline=1.-smoothstep(.00016,.00087+fwidth(edge),edge);
  float fleck=smoothstep(.55,.86,wash)*smoothstep(.51,.94,pulp)*step(.68,dust);
  color=mix(color,vec3(.97,.63,.19),fleck);
  color*=turn*occlusion*vec3(1.22,1.,.89);
  color+=vec3(.79,.43,.13)*hairline*(.22+.14*key)+vec3(.034,.006,.002);
  gl_FragColor=vec4(color,1.);
  #include <colorspace_fragment>
}`;

export function paperToken(room,sheet) {
  const at=sheet(-.49,.05),pivot=new T.Group();
  const lamp=V(-.22,-.127,-.86);
  const shapes=[],uv=[],edge=[],sides=[];
  const base=points.map(p=>V(...p.slice(0,3)).multiplyScalar(1e-5));
  for(const [wing,rank,...ids] of panels) {
    const verts=ids.map(i=>base[i].clone());
    const center=verts.reduce((s,p)=>s.add(p),V()).divideScalar(verts.length);
    const u=ids.reduce((s,i)=>s+points[i][3]*1e-5,0)/ids.length;
    const v=ids.reduce((s,i)=>s+points[i][4]*1e-5,0)/ids.length;
    const w=wing+1;
    for(let i=0;i<ids.length;i++) {
      const j=(i+1)%ids.length,p=verts[i],q=verts[j];
      const d=q.clone().sub(p).normalize();
      const length=center.clone().sub(p).cross(d).length();
      for(const vec of [center,p,q]) {
        shapes.push(vec.x,vec.y,vec.z+.000155*rank);sides.push(w);
      }
      const a=points[ids[i]],b=points[ids[j]];
      uv.push(u,v,a[3]*1e-5,a[4]*1e-5,b[3]*1e-5,b[4]*1e-5);
      edge.push(length,0,0,0,0,0,0,0,0);
    }
  }
  const geometry=new T.BufferGeometry();
  const attr=new T.Float32BufferAttribute(shapes,3);
  geometry.setAttribute('position',attr);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('crease',new T.Float32BufferAttribute(edge,3));
  const mat=new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{lamp:{value:lamp}},vertexShader,fragmentShader
  });
  const mark=new T.Mesh(geometry,mat);
  mark.frustumCulled=false;
  mark.visible=false;
  pivot.add(mark);room.add(pivot);
  const shadow=document.createElement('canvas');shadow.width=320;shadow.height=400;
  const c=shadow.getContext('2d');
  const texture=new T.CanvasTexture(shadow);
  c.fillStyle='black';c.fillRect(0,0,320,400);
  texture.generateMipmaps=false;
  texture.minFilter=T.LinearFilter;
  const axis=V(1,0,0),point=V(),rot=new T.Euler(0,0,0,'YXZ'),q=new T.Quaternion();
  const wings=[new T.Quaternion(),new T.Quaternion(),new T.Quaternion()];
  let nextInk=-Infinity;
  function imprint(){
    // 点光源下的投影，平面取左页纸面切线。弯折区与最靠近书脊的地方只取近似。
    c.fillStyle='black';c.fillRect(0,0,320,400);
    c.fillStyle='white';c.beginPath();
    for(let i=0;i<attr.count;i++){
      point.fromBufferAttribute(attr,i);
      const s=(lamp.y+.381)/(lamp.y-point.y);
      const u=(lamp.x+(point.x-lamp.x)*s+.257)/.276;
      const v=(lamp.z+(point.z-lamp.z)*s+.523)/.35;
      if(i%3===0)c.moveTo(u*320,v*400);else c.lineTo(u*320,v*400);
      if(i%3===2){c.closePath();c.fill();c.beginPath();}
    }
    texture.needsUpdate=true;
  }
  function update(raise,age,motion,draw,tilt) {
    mark.visible=raise>.0001;
    if(!mark.visible)return;
    const breeze=motion*.031*Math.sin(age*2.95)*Math.pow(raise,3);
    const roll=smooth(0,.86,raise);
    const spread=smooth(.19,1,raise);
    const turn=(1.37+breeze+.014*tilt)*spread;
    wings[0].setFromAxisAngle(axis,-turn);
    wings[2].setFromAxisAngle(axis,turn+.5*breeze);
    q.setFromEuler(rot.set(-1.51+1.355*roll+breeze,.16+.68*roll+tilt*.112,breeze*.43-.079,'YXZ'));
    const size=.111*(.03+.97*smooth(0,.39,raise));
    let floor=Infinity;
    for(let i=0;i<attr.count;i++){
      point.fromArray(shapes,i*3).applyQuaternion(wings[sides[i]]).applyQuaternion(q);
      point.multiplyScalar(size).add(at);
      floor=Math.min(floor,point.y);
      attr.setXYZ(i,point.x,point.y,point.z);
    }
    const height=at.y+.0021-floor+.008*Math.sin(raise*Math.PI);
    for(let i=0;i<attr.count;i++)attr.setY(i,attr.getY(i)+height);
    attr.needsUpdate=true;geometry.computeVertexNormals();
    if(draw&&(raise<1||age>=nextInk)){
      nextInk=age+.07;
      imprint();
    }
  }
  return {update,texture};
}
