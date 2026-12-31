// 书里夹着的便笺。手一抬起，纸张先跨过封口再翻下来，字才在灯下露出来。
// 拆过的蜡留在信封上。回放路线和用手打开走同一组关节。
import * as T from 'three';
import { V, random, smooth, TAU } from '../../lib/geometry.js';

export const firstLine='别那么阴沉。';

function* paperMap(text){
  const c=document.createElement('canvas');
  c.width=1152;c.height=554;
  const g=c.getContext('2d'),rng=random(961);
  const tint=g.createLinearGradient(0,5,1152,538);
  tint.addColorStop(0,text?'#ffe9b3':'#ceb180');
  tint.addColorStop(.46,text?'#fff4d1':'#f4deac');
  tint.addColorStop(1,text?'#ecc893':'#bd9360');
  g.fillStyle=tint;g.fillRect(0,0,1152,554);
  for(let i=0;i<33600;i++){
    if(i%4096===0)yield;
    const x=rng()*1152,y=rng()*554;
    g.fillStyle=rng()>.41?'rgba(122,63,23,.077)':'rgba(255,253,222,.22)';
    g.save();g.translate(x,y);g.rotate(.12+rng()*.76);
    g.fillRect(0,0,.44+2.12*rng(),.76+3.12*rng());g.restore();
  }
  for(let k=0;k<4;k++){
    g.strokeStyle=k%2?'#7437175b':'#ffefd1';
    const a=k<2?18+k:34+k;
    g.lineWidth=2;g.strokeRect(a,a,1152-2*a,554-2*a);
  }
  if(text){
    for(let j=1;j<5;j++){
      g.lineWidth=1;g.strokeStyle='#81594742';g.beginPath();
      g.moveTo(80,43+j*96);g.lineTo(1070,43+j*96);g.stroke();
    }
    g.save();g.translate(190,307);g.rotate(-.029);
    g.font='124px "STKaiti", "KaiTi","Kaiti SC","Songti SC",SimSun,serif';
    g.textBaseline='middle';
    let x=0;
    for(let glyph of text) {
      g.save();g.translate(x,rng()*9-4);g.rotate(-.033+.066*rng());g.transform(1,0,-.044,1,0,0);
      g.fillStyle='#3b2722';g.fillText(glyph,0,0);
      g.fillStyle='#2617197c';g.fillText(glyph,1.14,-1.06);
      g.restore();x+=136+rng()*4;
    }
    g.restore();
    g.strokeStyle='#aa5c4063';g.lineWidth=3;
    g.beginPath();g.moveTo(583,48);g.lineTo(574,510);g.stroke();
    g.strokeStyle='#fff9e6b5';g.beginPath();g.moveTo(586,48);g.lineTo(578,510);g.stroke();
  }
  // 信纸角上用同一粒种壳做压花。
  if(text){
    g.save();g.translate(980,421);g.rotate(.64);
    g.lineWidth=3;g.strokeStyle=text?'#a8653b':'#876231';g.beginPath();g.moveTo(0,71);g.lineTo(0,0);
    for(let i=-10;i<=10;i++){
      const a=i*.13,r=44+rng()*23;
      g.moveTo(0,0);g.lineTo(r*Math.sin(a),-r*Math.cos(a));
    }
    g.stroke();g.fillStyle='#975227';g.beginPath();g.ellipse(0,67,4,16,0,0,TAU);g.fill();
    g.restore();
  }
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}

const W=.146,H=.071;

function folds(root,points,color,texture){
  const p=[],uv=[],i=[];
  for(const [x,y,z] of points) {p.push(x*W,y*H,z);uv.push(x+.5,y+.5);}
  for(let k=1;k<points.length-1;k++)i.push(0,k,k+1);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.setIndex(i);
  const obj=new T.Mesh(g,new T.MeshBasicMaterial({map:texture,side:T.DoubleSide,color}));
  root.add(obj);return obj;
}

function seal(root){
  const c=document.createElement('canvas');c.width=c.height=384;
  const g=c.getContext('2d');
  g.translate(192,192);g.scale(1,-1);
  const r=g.createRadialGradient(-48,77,11,0,0,178);
  ['#a43b1e','#9b2c1a','#992e11','#56100b','#cf6237','#871b0d'].forEach((tone,i)=>r.addColorStop([0,.27,.57,.83,.94,1][i],tone));
  g.fillStyle=r;g.beginPath();
  for(let i=0;i<121;i++){
    const a=i*TAU/120,d=171+Math.sin(a*9)*4+Math.cos(a*4)*9+5*Math.sin(3*a);
    g.lineTo(d*Math.cos(a),d*Math.sin(a));
  }
  g.fill();
  for(let i=0;i<2;i++){
    g.save();g.translate(i*2,-i*4);g.lineWidth=9;g.lineCap='round';
    g.strokeStyle=i?'#f49959':'#591511';g.beginPath();g.arc(0,0,111,0,TAU);g.stroke();
    g.beginPath();
    g.moveTo(0,20);g.lineTo(0,-79);
    for(let j=-5;j<=5;j++){
      const a=j*.255;
      g.moveTo(0,20);g.lineTo(63*Math.sin(a),20+57*Math.cos(a));
    }
    g.stroke();g.restore();
  }
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(.032,.032),
    new T.MeshBasicMaterial({map,transparent:true,alphaTest:.3,side:T.DoubleSide}));
  mesh.position.set(0,-.011,.0029);
  root.add(mesh);return mesh;
}

export function* envelope(ctx,room) {
  const holder=new T.Group(),sealPivot=new T.Group(),joint=new T.Group();
  const paper=yield* paperMap(),note=yield* paperMap(firstLine);
  holder.visible=false;
  room.add(holder);holder.add(joint,sealPivot);
  const left=[-.5,.5,.0006],right=[.5,.5,.0006];
  folds(holder,[left,right,[.5,-.5,-.001],[-.5,-.5,-.001]],0x856447,paper);
  for(const sign of [-1,1]){
    folds(holder,[[sign*.5,-.5,.0013],[sign*.5,.5,.0014],[0,-.097,.0016]],sign>0?0xcfac85:0xefdaaf,paper);
    folds(holder,[[sign*.5,.5,.00162],[sign*.48,.5,.00162],[0,-.073,.00174]],0x8a592d,paper);
  }
  folds(holder,[[-.5,-.5,.0017],[-.5,-.445,.0018],[-.08,.081,.002],[.08,.081,.002],[.5,-.445,.0018],[.5,-.5,.0017]],0xffefd5,paper);
  joint.position.set(0,H*.5,.00214);
  folds(joint,[[-.5,0,0],[.5,0,0],[.034,-.679,.00013],[-.034,-.679,.00013]],0xca9f76,paper);
  folds(joint,[[-.5,0,.00022],[.5,0,.00022],[.031,-.642,.00028],[-.031,-.642,.00028]],0xfef1d8,paper);
  // 纸片从信封背板和两个斜折角之间出来。上半段先越过封口，再向镜头弯。
  const geom=new T.PlaneGeometry(.139,.067,36,18),attr=geom.attributes.position;
  const original=attr.array.slice();
  const card=new T.Mesh(geom,new T.MeshBasicMaterial({map:note,side:T.DoubleSide}));
  card.frustumCulled=false;holder.add(card);
  const wax=seal(sealPivot);
  // 松开后有一小片沿封口折线留在另一面，边缘有粉末。
  const chip=new T.Group(),rng=random(387);
  for(let i=0;i<14;i++){
    const r=i===0?.00385:.00038+rng()*.00082;
    const chunk=new T.Mesh(new T.DodecahedronGeometry(r,0),new T.MeshBasicMaterial({color:i%3===1?0x912e17:0xab4419}));
    chunk.position.set(rng()*.011,.007*rng(),.00037);
    chunk.scale.set(1.07,.67,.21);
    chunk.rotation.z=rng()*2;
    chip.add(chunk);
  }
  chip.position.set(-.005,-.043,.00081);
  joint.add(chip);
  const at=V(.135,-.375,-.24),read=V(.097,-.274,-.245);
  const unit=V(),beam=V();
  const mask={value:new T.Vector4()};
  const pos=[0,0,0];
  let last=-1;
  function move(reveal,age,open,smudge,tilt) {
    const rise=smooth(.08,.58,open);
    const pull=smooth(.3,.98,open);
    holder.visible=reveal>.003;
    if(!holder.visible){mask.value.w=0;return;}
    holder.position.copy(at).lerp(read,rise);
    holder.position.y+=.0041*rise*Math.sin(age*2.4)*ctx.motion;
    holder.position.y-=.008*(1-reveal);
    holder.rotation.set(-1.552+.38*rise+.036*rise*tilt,-.033*rise,-.118+.171*rise,'XYZ');
    holder.scale.setScalar(1);
    const angle=smooth(0,.441,open);
    joint.rotation.x=-3.32*angle;
    chip.visible=smudge>.5;
    wax.position.y=-.007-.008*angle-.005*smudge;
    wax.rotation.z=.183-.16*angle-.336*smudge;
    wax.position.x=.002+.005*smudge;
    wax.material.color.setRGB(1,.96-.32*smudge,.95-.34*smudge);
    card.position.y=.084*pull-.002;
    card.position.z=.00087+.0101*smooth(.77,.99,pull);
    if(last!==pull){
      for(let j=0;j<attr.count;j++){
        const x=original[j*3],y=original[j*3+1];
        const d=Math.max(0,y+card.position.y-.035);
        const bend=1-Math.exp(-28*d);
        const flare=d*(.26+.09*Math.cos(20*x));
        const depth=flare*bend+(.002-.023*Math.abs(x))*bend;
        attr.setXYZ(j,x,y-.048*d,depth);
      }
      last=pull;attr.needsUpdate=true;
    }
    const f=holder.position;
    mask.value.set(f.x+.006+rise*.053,f.z+.006+rise*.046,.118*holder.scale.x,reveal*(1-.73*rise));
  }
  function project(camera) {
    holder.updateWorldMatrix(true,true);
    unit.copy(wax.position).applyMatrix4(sealPivot.matrixWorld).project(camera).toArray(pos);
    return pos;
  }
  function readCamera(view,target,open,narrow){
    const k=smooth(.17,.96,open);
    if(!k)return;
    holder.updateMatrix();
    beam.set(0,.052,.014).applyMatrix4(holder.matrix).add(room.position);
    unit.copy(beam).add(V(-.008,.249+narrow*.042,.119));
    view.lerp(unit,k);target.lerp(beam,k);
  }
  const inv=new T.Matrix4(),test=new T.Ray();
  const area=new T.Box3(V(-W*.5,-H*.5,-.001),V(W*.5,H*.5,.004));
  function hit(ray) {
    if(!holder.visible)return false;
    holder.updateWorldMatrix(true,false);
    return test.copy(ray).applyMatrix4(inv.copy(holder.matrixWorld).invert()).intersectsBox(area);
  }
  return {move,project,hit,readCamera,mask};
}
