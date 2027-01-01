// 斜看时能看到边缘的厚度。笔锋和衣褶都留在各自的纸面上。
import * as T from 'three';
import { Batch, V } from '../../lib/geometry.js';

const identity=new T.Quaternion();
const unit=V(1,1,1);
export function paper(){
  const batch=new Batch();
  // 第一对数定笔尖，之后每一笔依次为直线、二次和三次贝塞尔。
  function draw(strokes,closed=false){
    const path=closed?new T.Shape():new T.Path();
    path.moveTo(...strokes[0]);
    for(let i=1;i<strokes.length;i++){
      const s=strokes[i];
      if(s.length===2)path.lineTo(...s);
      else if(s.length===4)path.quadraticCurveTo(...s);
      else path.bezierCurveTo(...s);
    }
    if(closed)path.closePath();
    return path;
  }
  function cut(color,z,strokes,thickness=.016,bevel=0){
    const shape=draw(strokes,true);
    const g=thickness>0?new T.ExtrudeGeometry(shape,{
      depth:thickness,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,
      bevelSegments:2,curveSegments:10,steps:1
    }):new T.ShapeGeometry(shape,13);
    batch.add(g,color,V(0,0,z-thickness),unit,identity);
    g.dispose();
  }
  function stroke(color,z,width,strokes,tail=.06,start=.26){
    const path=draw(strokes);
    const count=Math.max(strokes.length*6,Math.min(67,Math.ceil(path.getLength()*33)));
    let a,b;
    for(let i=0;i<=count;i++){
      const t=i/count;
      const p=path.getPoint(t),s=path.getTangent(t);
      const w=width*(start*(1-t)+tail*t+(1-start*.5-tail*.5)*Math.pow(Math.sin(Math.PI*t),.65));
      const c=V(p.x-s.y*w,p.y+s.x*w,z),d=V(p.x+s.y*w,p.y-s.x*w,z);
      if(i>0)batch.face(color,a,b,d,c);
      a=c;b=d;
    }
  }
  function disc(color,x,y,z,r,h=r,tilt=0,n=33){
    const cos=Math.cos(tilt),sin=Math.sin(tilt);
    const point=i=>{
      const a=i*2*Math.PI/n;
      return V(x+cos*r*Math.cos(a)-sin*h*Math.sin(a),y+sin*r*Math.cos(a)+cos*h*Math.sin(a),z);
    };
    const mid=V(x,y,z);
    for(let i=0;i<n;i++)batch.face(color,mid,point(i),point(i+1));
  }
  function finish(root,m){
    const mesh=batch.mesh(root,m,false);
    mesh.frustumCulled=false;
    return mesh;
  }
  return {batch,cut,stroke,disc,finish};
}
