// 钱面在局部坐标里雕刻。两枚小币沿用水上收笔的两个方向。
// 清月 / 云月和舒展 / 内卷的叶子都是图案提案，仍让边缘保留给原话。
import * as T from 'three';
import { TAU, random } from '../../lib/geometry.js';

export const inscription='我可能不像科学史或者教科书里写的科学家那样想推动人类的进步，我只是想满足自己的好奇和解决自己的困扰。';
const rimWords='　◇　'+inscription+'　';
export const charStep=TAU/[...rimWords].length;

function drawSurface(canvas) {
  const g=canvas.getContext('2d',{willReadFrequently:true});
  const height=document.createElement('canvas');
  height.width=canvas.width;height.height=canvas.height;
  const d=height.getContext('2d');
  return {g,d};
}

function cast(canvas,depth,edge=false) {
  const metal=new T.CanvasTexture(canvas);
  metal.colorSpace=T.SRGBColorSpace;
  metal.anisotropy=8;
  const relief=new T.CanvasTexture(depth);
  relief.anisotropy=4;
  if(edge) metal.wrapS=relief.wrapS=T.RepeatWrapping;
  const m=new T.MeshStandardMaterial({map:metal,bumpMap:relief,bumpScale:edge?.0012:.0046,
    metalness:.49,roughness:edge?.49:.398});
  // 抛光的外沿会照到窗户，内膛是略微发灰的锤纹；反光跟随面法线转动。
  m.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 view=normalize(vViewPosition);
      vec3 mirror=reflect(-view,normal);
      float sash=pow(smoothstep(.74,.99,dot(mirror,normalize(vec3(-.47,.72,.53)))),1.3);
      float shaft=exp(-10.*abs(mirror.x-.28*mirror.y+.39));
      float glint=pow(1.-abs(dot(normal,view)),2.6);
      vec3 vault=mix(vec3(.17,.065,.031),vec3(.32,.45,.51),smoothstep(-.35,.52,mirror.y));
      outgoingLight+=diffuseColor.rgb*(vault+.21+shaft*.34+.46*sash);
      outgoingLight+=glint*vec3(.35,.19,.056)+sash*vec3(.09,.069,.047);
      #include <opaque_fragment>
    `);
  };
  return m;
}

function* wear(g,d,size,salt) {
  const rng=random(salt);
  for(let i=0;i<size*18;i++){
    if(i&&i%4608===0)yield;
    const x=(rng()-.5)*size,y=(rng()-.5)*size;
    const high=rng()>.5,r=1.6*rng()+.4;
    g.fillStyle=high?'#ffda9152':'#391d1443';
    d.fillStyle=high?'#ffffff22':'#00000022';
    g.fillRect(x,y,r,r);d.fillRect(x,y,r,r);
  }
  for(let j=0;j<87;j++){
    const x=(rng()-.5)*size,y=(rng()-.5)*size;
    const l=1+size*.069*rng(),a=j*1.422;
    for(const ctx of [g,d]){
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+l*Math.cos(a),y+l*Math.sin(a));
      ctx.lineWidth=.36+rng()*.81;
      ctx.strokeStyle=ctx===g?'#fcdfac55':'#0007';
      ctx.stroke();
    }
  }
}

export function* die(i,back) {
  const c=document.createElement('canvas');
  const main=i===1,n=main?768:432;
  c.width=c.height=n;
  const {g,d}=drawSurface(c);
  const field=main?'#bc7639':i===0?'#21344a':'#6f2d23';
  const light=i===0?'#ffeaba':'#ffda86';
  const shade=main?'#492617':'#321920';
  const text=back?'我':'世界';
  for(const p of [g,d]){
    const alt=p===d;
    const base=alt?'#777':field, glint=alt?'#f0f0f0':light,ink=alt?'#141414':shade;
    p.translate(n/2,n/2);p.scale(n/768,n/768);
    const fill=(color,x,y,r)=>{
      p.beginPath();p.arc(x,y,r,0,TAU);p.fillStyle=color;p.fill();
    };
    const line=(color,width,x0,y0,x1,y1)=>{
      p.beginPath();p.moveTo(x0,y0);p.lineTo(x1,y1);p.lineWidth=width;p.strokeStyle=color;p.stroke();
    };
    const ring=(color,width,r)=>{
      p.beginPath();p.arc(0,0,r,0,TAU);p.strokeStyle=color;p.lineWidth=width;p.stroke();
    };
    p.fillStyle=alt?'#929292':i===0?'#a08168':'#b2753a';p.fillRect(-384,-384,768,768);
    fill(base,0,0,338);
    if(!alt){
      const soft=p.createRadialGradient(-125,-219,19,-40,-69,401);
      soft.addColorStop(0,main?'#ffdc8185':'#e1ebfc2e');
      soft.addColorStop(.73,'#13162020');soft.addColorStop(1,'#130909c5');
      fill(soft,0,0,338);
    }
    ring(ink,7,352);ring(glint,3,346);ring(ink,4,337);
    for(let k=0;k<96;k++){
      const bead=k%8===0;
      if(bead) {
        fill(ink,0,-315,13);fill(glint,-1,-318,10);
        fill(base,0,-319,4);
      } else line(glint,k%4?2.6:6,0,-326,0,k%4?-307:-295);
      line(ink,4,-2,-357,1,-374);
      p.rotate(TAU/96);
    }
    ring(ink,6,284);ring(glint,2.5,280);ring(glint,1.5,271);
    p.rotate(-TAU/4);
    if(main) {
      // 与湖中那颗种子的冠毛同向。两面分别压印轨道和一颗芽。
      p.save();
      for(let j=0;j<14;j++){
        const u=j/14,a=(.57+.4*u)*Math.PI;
        for(const s of [-1,1]){
          const x=s*244*Math.sin(a),y=244*Math.cos(a);
          p.save();p.translate(x,y);p.rotate(s*(Math.PI-a));
          p.beginPath();p.ellipse(0,0,4,12,.24*s,0,TAU);p.fillStyle=glint;p.fill();
          p.restore();
        }
      }
      p.restore();
      if(!back) {
        for(let j=-1;j<2;j++){
          p.beginPath();p.ellipse(0,-156,50,20,j*.85,0,TAU);p.lineWidth=3;p.strokeStyle=ink;p.stroke();
        }
        fill(glint,0,-156,10);fill(glint,42,-144,6);
      } else {
        line(glint,3,-17,-114,8,-174);
        for(let j=-5;j<=5;j++)line(ink,j===0?4:2.4,8,-174,8+Math.sin(.232*j)*47,-174-32*Math.cos(.232*j));
      }
      for(const s of [-1,1]) {
        line(ink,3,s*29,145,s*119,145);
        line(glint,1.5,s*29,148,s*119,148);
      }
      fill(glint,0,145,9);
      p.textAlign='center';p.textBaseline='middle';
      p.font='bold '+(back?219:174)+'px KaiTi,STKaiti,SimSun,serif';
      p.fillStyle=glint;p.fillText(text,-1,18);
      p.fillStyle=ink;p.fillText(text,0,12);
    } else if(!i) {
      fill(glint,0,-16,158);
      if(back){
        fill(base,61,-56,145);
        for(const [x,y,w] of [[-55,95,131],[86,65,79],[-17,133,131],[64,9,135]]){
          line(ink,26,x-w,y,x+w,y);line(glint,9,x-w,y-4,x+w,y-4);
        }
      } else {
        for(let k=0;k<37;k++) {
          const a=k*TAU/37;
          line(glint,k%2?4:8,Math.cos(a)*185,Math.sin(a)*185-12,Math.cos(a)*216,Math.sin(a)*216-12);
        }
        fill(base,26,-57,101);fill(glint,24,-47,91);
      }
    } else {
      line(glint,8,0,-173,0,192);
      for(const s of [-1,1])for(let j=0;j<5;j++) {
        const w=back?50:181-7*(j-2)**2;
        const h=back?91:34,jy=129-j*59;
        p.beginPath();p.moveTo(0,jy);
        p.bezierCurveTo(s*31,jy-h,s*w,jy-78,s*w,jy-92);
        p.quadraticCurveTo(s*(w+17),jy+8,0,jy);
        p.fillStyle=glint;p.fill();
        line(base,3,s*16,jy-13,s*(w-6),jy-65);
      }
      fill(glint,0,-196,21);fill(base,0,-195,11);
    }
    p.resetTransform();
  }
  for(const p of [g,d])p.translate(n/2,n/2);
  yield;
  yield* wear(g,d,n,413+i);
  return cast(c,d.canvas);
}

// 字面连同边缘的磨痕一起卷绕。缩放时靠各向异性采样守住两端的撇捺。
export function edgeLetter() {
  const canvas=document.createElement('canvas');
  canvas.width=4096;canvas.height=128;
  const {g,d}=drawSurface(canvas);
  const rng=random(117);
  for(const p of [g,d]) {
    const alt=p===d;
    p.fillStyle=alt?'#989898':'#dead66';p.fillRect(0,0,4096,128);
    for(let j=0;j<3150;j++){
      p.fillStyle=alt?'#41302032':j%2?'#fdf2d934':'#35180e29';
      p.fillRect(rng()*4096,rng()*128,3+rng()**9*72,.47+rng());
    }
    for(const i of [0,9,117,125]) {
      p.fillStyle=i%3?(alt?'#ddd':'#fff1a2'):(alt?'#292929':'#573628');
      p.fillRect(0,i,4096,3);
    }
    p.font='bold 68px KaiTi,STKaiti,serif';
    p.textAlign='center';p.textBaseline='middle';
    const chars=[...rimWords];
    chars.forEach((char,i)=>{
      const x=4096*(i+.5)/chars.length;
      p.fillStyle=alt?'#ddd':'#f9d593';p.fillText(char,x,70);
      p.fillStyle=alt?'#222':'#341b11';p.fillText(char,x-1,66);
    });
  }
  return cast(canvas,d.canvas,true);
}
