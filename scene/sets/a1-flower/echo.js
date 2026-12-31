// 只在这一趟体验的内存里保存访客在湖上画的一笔；长廊里会重放它。
// 来源：澄 preview/cheng/echo.js（codex/cheng-tide @ c6e2a25），增加纸上笔迹的只读副本。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';

// 只在这一趟体验的内存里保存一笔。相机移动不改变访客在屏幕上画过的折返。
export function echo() {
  let points=[],candidate=[];
  let start=0;
  function begin() {
    points=[];
    draft();
  }
  function draft(stamp=performance.now()) {
    start=stamp;
    candidate=[];
  }
  function record(x,y,p,stamp=performance.now()) {
    const last=candidate.at(-1);
    const t=Math.max(0,stamp-start)/1000;
    if(last && Math.hypot(x-last.x,y-last.y)<.003 && t-last.t<.11) return;
    if(candidate.length>=640) return false;
    candidate.push({x,y,t,p:p.clone()});
    // 水滴仍会激起涟漪，只有新笔画真的铺开了才撤掉上一笔。
    if(candidate.length>=3 && Math.hypot(x-candidate[0].x,y-candidate[0].y)>.015) points=candidate;
    return points===candidate;
  }
  function path(root, color, radius) {
    const group=new T.Group();
    const mat=new T.MeshBasicMaterial({color,transparent:true,opacity:1,depthWrite:false,fog:false});
    root.add(group);
    const base=new T.CylinderGeometry(1,1,1,6);
    const bars=new T.InstancedMesh(base,mat,640);
    bars.frustumCulled=false;
    bars.count=0;
    group.add(bars);
    const axis=V(0,1,0), matrix=new T.Matrix4(), rot=new T.Quaternion();
    return (coords,opacity)=>{
      group.visible=opacity>.003 && coords.length>1;
      mat.opacity=opacity;
      if(!group.visible) return;
      for(let i=1;i<coords.length;i++) {
        const a=coords[i-1], b=coords[i], h=b.distanceTo(a);
        if(h===0) rot.identity();
        else rot.setFromUnitVectors(axis,V().subVectors(b,a).normalize());
        matrix.compose(V().lerpVectors(a,b,.5),rot,V(radius,h+.002,radius));
        bars.setMatrixAt(i-1,matrix);
      }
      bars.count=coords.length-1;
      bars.instanceMatrix.needsUpdate=true;
    };
  }
  // 只在续画时更新纹理。水上的暖光可以散去，最后一笔仍留在纸上。
  function onLake(home) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1024;
    const g = canvas.getContext('2d');
    const map = new T.CanvasTexture(canvas);
    map.flipY = false;
    g.lineCap = g.lineJoin = 'round';
    let brush = points, used = 0;
    function paint() {
      if (brush === points && used === points.length) return;
      brush = points;
      used = points.length;
      g.clearRect(0,0,1024,1024);
      g.beginPath();
      for (let i=0; i<points.length; i++) {
        const {p} = points[i], next = points[i+1]?.p ?? p;
        const x = 512 + (p.x-home.x)*32, y = 512 + (p.z-home.z-12)*32;
        if (!i) g.moveTo(x,y);
        else g.quadraticCurveTo(x,y,x+(next.x-p.x)*16,y+(next.z-p.z)*16);
      }
      for (const [size,opacity] of [[9,.064],[3.9,.184],[1.48,.9]]) {
        g.lineWidth = size;
        g.strokeStyle = 'rgba(255,255,255,'+opacity+')';
        g.stroke();
      }
      map.needsUpdate = true;
    }
    return {map,paint};
  }
  // 横向折返和停下的间隔沿用湖上那一笔。地面坐标只求一次，相机跨过去就留在身后。
  function inHall(root) {
    const ink=path(root,0xffdf92,.014),glow=path(root,0xe59852,.046);
    const trail=points.slice(0,Math.max(0,points.length-Math.max(1,Math.ceil(.09*points.length))));
    if(trail.length<2) return ()=>0;
    const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
    const xc=(Math.min(...xs)+Math.max(...xs))*.5, yc=(Math.min(...ys)+Math.max(...ys))*.5;
    const scale=Math.min(3.51/Math.max(.26,Math.max(...xs)-Math.min(...xs)),2.88/Math.max(.17,Math.max(...ys)-Math.min(...ys)));
    const route=trail.map(({x,y})=>V((x-xc)*scale,.035,-7.26+(y-yc)*scale));
    const duration=Math.min(2.1,Math.max(.89,points.at(-1).t));
    const start=trail[0].t;
    const span=trail.at(-1).t-start;
    const tip=V(),coords=[];
    let done=false;
    return (time,z)=>{
      if(done) return 0;
      if(z < -10.9) {
        done=true;ink([],0);glow([],0);
        return 0;
      }
      const f=smooth(.31,.31+duration,time);
      let i=0;
      coords.length=0;
      const stamp=k=>span>1e-5 ? (trail[k].t-start)/span : k/(trail.length-1);
      while(i<route.length && stamp(i)<=f) coords.push(route[i++]);
      if(i&&i<route.length) coords.push(tip.lerpVectors(route[i-1],route[i],(f-stamp(i-1))/(stamp(i)-stamp(i-1))));
      const alpha=smooth(.28,.71,time)*(1-smooth(2.65,3.54,time));
      ink(coords,alpha);glow(coords,alpha*.17);
      return coords.length;
    };
  }
  // 收笔的位置和方向只改变两枚小币的初始朝向。
  function bearings(){
    if(!points.length) return [0,1];
    const end=points.at(-1);
    return [Number(end.y>.5),end.x>points[0].x ? 1 : -1];
  }
  // 纸上留下折返，但不把水下的三维坐标、时间或可写引用交给画笔。
  const trace = () => points.map(({x,y}) => [x,y]);
  return {begin,draft,record,onLake,inHall,bearings,trace,count:()=>points.length};
}
