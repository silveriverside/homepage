// 书的右页沿书脊翻到左边。每条纬线逐段积分切向角，折到一半时纸宽仍然相同。
// 两面各自有墨，灯在原来的方向。纸鹤是入口，点开后进入 12 的完整折纸台。
import * as T from 'three';
import { envelope } from './envelope.js';
import { paperToken, pattern } from './crane.js';
import { V, smooth, TAU, random } from '../../lib/geometry.js';

function* plate(bird) {
  const canvas=document.createElement('canvas');
  canvas.width=864;canvas.height=1160;
  const c=canvas.getContext('2d'),rng=random(bird?795:496);
  const paper=c.createLinearGradient(0,0,864,221);
  const colors=bird?['#efb776','#ffdc9f','#fbe1ae','#be8750']:['#aa6837','#e4b064','#fae0ab','#eac281'];
  for (let i=0;i<4;i++) paper.addColorStop([0,.16,.75,1][i],colors[i]);
  c.fillStyle=paper;c.fillRect(0,0,864,1160);
  const indigo='#274353',sienna='#9d4b2c',ochre='#bb813f';
  const line=(x,y,xx,yy,w=1,color=indigo)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(xx,yy);c.lineWidth=w;c.strokeStyle=color;c.stroke();
  };
  const ring=(x,y,r,color=sienna,w=1,start=0,end=TAU)=>{
    c.beginPath();c.arc(x,y,r,start,end);c.lineWidth=w;c.strokeStyle=color;c.stroke();
  };
  c.lineCap=c.lineJoin='round';
  for(const m of [39,47,63]) {
    c.strokeStyle=m===47?indigo:ochre;c.lineWidth=m===47?1.7:1;
    c.strokeRect(m,m,864-2*m,1160-2*m);
    for(const x of [m,864-m])for(const y of [m,1160-m])ring(x,y,4,sienna);
  }
  const x=432,y=546;
  if(bird) {
    // 展开图和桌上的纸鹤来自同一张原纸的坐标。
    pattern(c,x,y,254);
    for(let i=0;i<5;i++){
      c.save();c.translate(177+129*i,988);
      for(const s of [-1,1]) {
        line(0,-51,s*42,-2,2);
        line(s*42,-2,0,49,2);
        line(0,49,s*(42-8*i),-2,2,sienna);
        line(s*(42-8*i),-2,0,-51,1);
        if(i>1)line(0,49,0,-51,1);
      }
      c.restore();
    }
    for(let j=0;j<8;j++) {
      c.fillStyle=j===4?sienna:indigo;
      c.beginPath();c.arc(x+(j-3.5)*37,142,2+j*.71,0,TAU);c.fill();
    }
  } else {
    // 纸上透镜与下一间的黄铜分度盘匹配。
    for(const r of [38,113,158,191,212,236,259,266,295,301,318]) ring(x,y,r,r%2?indigo:sienna,r===259?6:1.6);
    for(let i=0;i<216;i++) {
      const a=TAU*i/216;
      const ix=Math.cos(a),iy=Math.sin(a);
      const r=i%9===0?262:i%3===0?271:282;
      line(x+r*ix,y+r*iy,x+295*ix,y+295*iy,i%3===0?3:1.4);
      if(i%18===0) {
        ring(x+309*ix,y+309*iy,4,sienna,2.6);
        line(x+93*ix,y+93*iy,x+259*ix,y+259*iy,1.4,ochre);
      }
    }
    for(const s of [-1,1]) {
      for(const dx of [317,328,339]) line(x+s*dx,524,x+s*dx,901,2);
      for(const j of [1,2,3,4,6])line(x+s*308,526+j*60,x+s*347,526+j*60,2,sienna);
      line(x+s*211,908,x+s*358,908,3,sienna);
      ring(x+s*317,546,23,indigo,2);
      for(let i=0;i<23;i++){
        const a=i*.049;
        line(x+s*(235-110*Math.cos(a)),y-102+115*Math.sin(a),x+s*(210-120*Math.cos(a)),y-163+145*Math.sin(a),1.5);
      }
      line(x+s*102,140,x+s*281,140,1.6);
    }
    for(let i=0;i<81;i++){
      const a=i/80,dx=130*a;
      line(x-33-dx,1030-66*a,x-33-dx,1030+7*a,1,ochre);
      line(x+33+dx,1030-66*a,x+33+dx,1030+7*a,1,ochre);
    }
    ring(x,140,23,indigo,2);ring(x,140,32,sienna);
  }
  for(let i=0;i<47200;i++){
    if(i%4608===0)yield;
    const x=rng()*864,y=rng()*1160;
    line(x,y,x+rng()*5,y+(rng()-.5)*2,.6+rng()*1.5,i%3?'rgba(123,56,32,.088)':'rgba(255,249,221,.34)');
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

export function* openBook(ctx,previous) {
  const {pose,lake,study,foot}=previous;
  const {book,sheet,room}=study;
  const {camera}=ctx;
  // 原书分成左页、底页与正在翻的页，避免两面相互穿插。
  const n=48,m=24;
  const shape=()=>new T.PlaneGeometry(1,1,n,m);
  const under=shape(),leaf=shape();
  const uv=leaf.attributes.uv,uvBase=under.attributes.uv;
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const index=j*(n+1)+i;
    const p=sheet(i/n*2-1,j/m*2-1);
    under.attributes.position.setXYZ(index,p.x,p.y,p.z);
    uvBase.setX(index,i/n);
    uv.setX(index,.5+.5*i/n);
  }
  under.computeVertexNormals();
  const turn={value:0},flap={value:0},bird={value:0};
  const clock={value:0};
  const recto=book.material.map,verso=yield* plate(true);
  yield;
  const next=yield* plate(false);
  yield;
  const mark=paperToken(room,sheet),post=yield* envelope(ctx,room);
  yield;
  const paper=(geometry,upper)=>{
    const surface=new T.ShaderMaterial({
      side:T.DoubleSide,
      uniforms:{recto:{value:recto},verso:{value:verso},nextPage:{value:next},silhouette:{value:mark.texture},slip:post.mask,turn,flap,bird,clock},
      vertexShader:`
        varying vec2 t;varying vec3 p,n;
        void main(){
          p=position;t=uv;n=normal;
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }
      `,
      fragmentShader:`
        uniform float turn,flap,bird,clock;
        uniform vec4 slip;
        uniform sampler2D recto,verso,nextPage,silhouette;
        varying vec2 t;varying vec3 p,n;
        void main(){
          vec3 ray=normalize(vec3(-.22,-.127,-.86)-p);
          vec3 face=normalize(n);
          float d=dot(face,ray);
          float gain=.82+.25*(1.-smoothstep(.0,.49,length(p.xz-vec2(-.123,-.46)))) + .11*cos(12.*p.x);
          vec3 c;
          #ifdef UPPER
            c=gl_FrontFacing?texture2D(recto,t).rgb:texture2D(verso,vec2(2.-2.*t.x,t.y)).rgb;
            float r=gl_FrontFacing?d:-d;
            c*=.71+.49*max(r,0.)+.07*max(-r,0.);
            // 折纸被灯照出的软影。
            vec2 q=(p.xz+vec2(.257,.523))/vec2(.276,.35);
            q.y=1.-q.y;
            float s=0.;
            for(int i=0;i<12;i++) {
              float a=float(i)*2.39996;
              vec2 ker=vec2(cos(a),sin(a))*.009*sqrt(float(i)+.1);
              s+=texture2D(silhouette,q+ker).r;
            }
            vec2 core=(p.xz-vec2(-.126,-.341))*vec2(18.,26.);
            c*=1.-(.52*s/12.+.38*exp(-dot(core,core)))*bird;
          #else
            c=t.x<.5 ? texture2D(recto,t).rgb : texture2D(nextPage,vec2(t.x*2.-1.,t.y)).rgb;
            float mask=smoothstep(.0,.064,p.x)*(1.-smoothstep(.0,.048,p.x-flap));
            c*=1.-.56*mask*sin(3.14159265*turn);
            vec2 bevel=p.xz-slip.xy;
            bevel=mat2(.993,-.118,.118,.993)*bevel;
            vec2 outside=abs(bevel)-vec2(.074,.036);
            float edge=max(outside.x,outside.y);
            c*=1.-slip.w*(.41*(1.-smoothstep(-.003,.021,edge))+.36*(1.-smoothstep(-.003,.006,edge)));
            vec2 focus=(t-vec2(.75,.529))*vec2(1.47,1.);
            float inc=exp(-dot(focus,focus)*95.)*smoothstep(.74,.96,turn);
            c+=vec3(.77,.39,.14)*inc*(.62+.3*sin(clock*2.6));
          #endif
          gl_FragColor=vec4(c*gain*vec3(.98,.83,.64),1.);
          #include <colorspace_fragment>
        }
      `,
      defines:upper?{UPPER:1}:{},
    });
    const mesh=new T.Mesh(geometry,surface);
    mesh.frustumCulled=false;room.add(mesh);
    return mesh;
  };
  const turning=paper(leaf,true),table=paper(under,false);
  turning.visible=table.visible=false;
  const p=leaf.attributes.position;
  const delta=.237/n;
  function fold(open,tension,corner) {
    // 各横截面沿纸的弧长走，近角先起，远角稍慢。开合两端回到原书的曲面。
    const lift=Math.sin(open*Math.PI);
    for(let j=0;j<=m;j++) {
      const v=2*j/m-1;
      let x=0,y=0;
      for(let i=0;i<=n;i++) {
        const u=i/n;
        if(i) {
          const pinch=Math.exp(-((v-corner)**2)*1.37);
          const a=Math.PI*open+lift*(.56-1.01*u+.21*v+.204*v*u+
            tension*pinch*(u-.36)*.48);
          x+=Math.cos(a)*delta;
          y+=Math.sin(a)*delta;
        }
        const base=sheet(u,v);
        const ripple=Math.sin(11.*u-3.2*v)*.0017*tension*(u**2);
        const paperCurl=(.0038*Math.abs(tension)+ripple)*Math.exp(-((v-corner)**2)*2.7)*(u**3);
        p.setXYZ(j*(n+1)+i,x,base.y+.00086+Math.max(0,y)+lift*.011*u*v+paperCurl,base.z-.009*u*u*lift);
      }
    }
    flap.value=.237*(Math.cos(Math.PI*open)+Math.sin(Math.PI*open)*1.09);
    turn.value=open;p.needsUpdate=true;
    leaf.computeVertexNormals();
  }
  const old=new T.Quaternion(),last=V(),start=V(),focus=V();
  let fov;
  const target=V(),view=V(),tip=V(),step=V(),look=V();
  const tilt=new T.Quaternion().setFromEuler(new T.Euler(-.32,.72,-1.24));
  const position=(x,y,z)=>step.set(x,y,z).add(room.position);
  let turned=-1,lastTension=0;
  const pagePlane=new T.Plane(V(0,1,0),.38-room.position.y);
  const visiblePoint=V();
  const project=(u,v)=>visiblePoint.copy(sheet(u,v)).add(room.position).project(camera).toArray();
  return {
    project,
    capture(){
      old.copy(pose.rotation);last.copy(pose.seed);
      start.copy(previous.eye);focus.copy(previous.aim);fov=camera.fov;
    },
    get turned(){return turned;},
    seal:()=>post.project(camera),
    noteHit:ray=>post.hit(ray),
    onPage(ray){
      if(!ray.intersectPlane(pagePlane,tip))return false;
      tip.sub(room.position);
      return Math.abs(tip.x)<.257 && Math.abs(tip.z+.353)<.18;
    },
    update(time,idle,approach,draw,tension,corner,tiltPage,read,marked) {
      const pick=smooth(0,1.19,time);
      const open=smooth(.57,2.51,time);
      const lift=smooth(2.43,3.69,time);
      const narrow=1-smooth(.48,1.44,camera.aspect);
      const lean=smooth(.21,3.1,time);
      const bend=Math.sin(open*Math.PI);
      const sway=ctx.motion*Math.sin(idle*1.8);
      if(turn.value!==open || turned<0 || Math.abs(lastTension-tension)>.0001) {
        fold(open,tension,corner);
        lastTension=tension;
      }
      turned=open;bird.value=lift;clock.value=idle;
      table.visible=turning.visible=open>0;
      book.visible=open===0;
      if(draw)mark.update(lift,idle,ctx.motion,draw,tiltPage);
      post.move(smooth(.17,.37,open),idle,read,marked?1:0,tiltPage);
      // 原来的瘦果先被页角掀起来，再朝灯旁靠拢，纸面只在果实离开后才活动。
      pose.seed.copy(last).lerp(position(-.194,-.209,-.589),pick);
      pose.seed.y+=.068*Math.sin(Math.PI*pick);
      pose.seed.x-=.022*sway*pick;
      pose.rotation.copy(old).slerp(tilt,pick);
      foot.copy(pose.seed).sub(tip.set(0,lake.lead.reach*pose.scale,0).applyQuaternion(pose.rotation));
      study.update(18.24,foot,pose.seed,18.24+idle);
      lake.flower.carry(pose.seed,pose.rotation,pose.scale,idle+lake.time+18.24,0,.06);
      view.copy(start).lerp(position(.017,.116+.043*narrow,-.075),lean);
      target.copy(focus).lerp(position(0,-.376,-.352),lean);
      view.y+=.027*bend;target.x+=.017*bend;
      view.x+=.031*tiltPage*lean*ctx.motion;
      post.readCamera(view,target,read,narrow);
      const enter=smooth(0,1,approach);
      view.lerp(position(.119,-.308,-.373),enter);
      target.lerp(position(.119,-.384,-.361),enter);
      camera.position.copy(view);
      camera.lookAt(target);
      camera.fov=T.MathUtils.lerp(T.MathUtils.lerp(fov,38.6+narrow*49.2,lean),35+narrow*26,enter);
      camera.fov=T.MathUtils.lerp(camera.fov,40+narrow*33,read*(1-enter));
      camera.updateProjectionMatrix();camera.updateMatrixWorld();
    }
  };
}
