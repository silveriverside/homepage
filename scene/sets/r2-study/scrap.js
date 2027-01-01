// 几张写坏的星图压在屉口。纹理里没有访客的字，扎线只表示存着一张。
import * as T from 'three';
import { V, Batch, TAU, random, smooth } from '../../lib/geometry.js';
import { patina } from './projector.js';

function stock(){
  const sheet=document.createElement('canvas');
  sheet.width=798;sheet.height=503;
  const g=sheet.getContext('2d'),rng=random(471),w=sheet.width,h=sheet.height;
  const fold=g.createLinearGradient(0,0,w,69);
  for(const [p,c] of [[0,'#8b4a33'],[.146,'#da9860'],[.47,'#f0ce96'],[.527,'#b17750'],
    [.55,'#efd896'],[.91,'#f7dfa2'],[1,'#d29154']])fold.addColorStop(p,c);
  g.fillStyle=fold;g.fillRect(0,0,w,h);
  g.lineWidth=2;
  for(let i=0;i<18;i++){
    g.beginPath();g.ellipse(67,-88,i*20,97+i*17,.73,0,TAU);
    g.strokeStyle=i%5===0?'#84472abd':'#97553763';g.stroke();
  }
  for(let i=0;i<2;i++){
    g.beginPath();g.arc(67,-88,224+i*15,0,TAU);
    g.strokeStyle='#263d51cf';g.lineWidth=4;g.stroke();
  }
  g.lineWidth=3;
  for(let j=0;j<72;j++){
    const a=TAU*j/72,r=j%4?262:283;
    g.beginPath();g.moveTo(67+239*Math.cos(a),-88+239*Math.sin(a));
    g.lineTo(67+r*Math.cos(a),-88+r*Math.sin(a));g.stroke();
  }
  g.strokeStyle='#68433988';g.lineWidth=2;
  for(let i=0;i<4;i++){
    g.beginPath();g.moveTo(47,402-i*73);g.lineTo(732,402-i*73);g.stroke();
  }
  g.save();g.translate(664,92);g.rotate(-.219);
  for(const r of [64,53]){g.beginPath();g.arc(0,0,r,0,TAU);g.strokeStyle='#993f227d';g.lineWidth=4;g.stroke();}
  g.font='62px KaiTi,STKaiti,serif';g.textAlign='center';g.fillStyle='#952514b5';g.fillText('后',0,20);
  g.restore();
  for(let i=0;i<11800;i++){
    const x=w*rng(),y=h*rng();
    g.fillStyle=rng()>.54?'#5635271f':'#fff9dc4a';g.fillRect(x,y,rng()*5+1,1.7);
  }
  const face=new T.CanvasTexture(sheet);face.colorSpace=T.SRGBColorSpace;face.anisotropy=4;
  return face;
}
function tear(seed,width,height){
  const rng=random(seed);
  const n=68,m=19,mesh=new T.PlaneGeometry(1,1,n,m);
  const pos=mesh.attributes.position;
  for(let i=0;i<=n;i++){
    const u=i/n-.5;
    for(let j=0;j<=m;j++){
      const v=.5-j/m;
      const x=u+(i===0||i===n?(.027*rng()-.013):0);
      const y=v+(j===m?.026*Math.sin(39*u)+.067*rng():j===0?-.039*rng():0);
      const z=.034*u*u+.009*Math.abs(2*u-.1)+.009*Math.cos(u*9+.63)+.032*v*v+
        .011*Math.sin(v*5.4+3*u)+.033*smooth(.12,.57,-v+u*.15);
      pos.setXYZ(j*(n+1)+i,x*width,y*height,z);
    }
  }
  mesh.computeVertexNormals();return mesh;
}
function pencil(parent) {
  const stem=new T.Group(),lead=new Batch(),etch=new Batch();
  const axial=new T.Quaternion().setFromAxisAngle(V(0,0,1),-Math.PI*.5);
  const part=(c,a,b,r1,r2=r1,sides=6)=>{
    lead.add(new T.CylinderGeometry(r2,r1,b-a,sides),c,V((a+b)/2,0,0),V(1,1,1),axial);
  };
  part(0xa34121,-.124,.091,.019);
  part(0xdca05a,.091,.132,.019,.006);
  part(0x272334,.132,.146,.006,.0018,9);
  part(0x513426,-.128,-.091,.0193,.0193,18);
  part(0xa68056,-.132,-.124,.0186,.0185,16);
  part(0x363037,-.134,-.132,.006,.006,12);
  for(let i=0;i<9;i++)part(i%3?0xdebb74:0x624229,-.123+i*.004,-.121+i*.004,.02,.0197,18);
  for(let j=0;j<6;j++){
    const a=TAU*j/6;
    const y=.0185*Math.sin(a),z=.0185*Math.cos(a);
    lead.beam(j%2?0xefb652:0xe49242,V(-.087,y,z),V(.091,y,z),.0019);
    lead.beam(0x59281d,V(.081,y,z),V(.096,y*.868,z*.851),.0021);
  }
  for(let i=0;i<6;i++)etch.box(0xc69961,-.04+.014*i,.004,.017,.006,.003+i%3*.001,.001,-.24);
  lead.mesh(stem,new T.MeshStandardMaterial({vertexColors:true,roughness:.71}),false);
  etch.mesh(stem,patina(),false);
  stem.position.set(.047,-.032,.076);stem.rotation.z=.24;
  stem.rotation.y=-.09;parent.add(stem);
}
export function scrap(tray,shadow) {
  const root=new T.Group(),paper=new T.Group();
  const metal=patina(.4),press=new Batch();
  const face=stock(),rng=random(526);
  const button=document.querySelector('[data-piece=future]');
  tray.add(root);root.add(paper);root.position.set(-.009,1.941,.165);
  root.rotation.x=-.58;root.rotation.y=.083;
  const shade=new T.Mesh(new T.PlaneGeometry(.62,.28),new T.MeshBasicMaterial({
    map:shadow,color:0x140606,depthWrite:false,transparent:true,opacity:.71
  }));
  shade.position.set(-.004,-.106,.018);root.add(shade);
  for(let i=0;i<3;i++){
    const slip=new T.Mesh(tear(78+i,.352-.011*i,.216),new T.MeshStandardMaterial({
      color:[0x947655,0xaf9070,0xfff4c8][i],map:face,side:T.DoubleSide,roughness:.93
    }));
    slip.rotation.z=[.138,-.193,-.057][i];
    slip.position.set((rng()-.5)*.048,.006*i,.016*i-.018);
    paper.add(slip);
  }
  const line=Array.from({length:19},(_,i)=>{
    const t=i/18;return V(-.146+.293*t,-.03+.032*Math.sin(Math.PI*t)-.025*t,.052+.052*Math.sin(Math.PI*t));
  });
  for(let i=1;i<line.length;i++){
    press.beam(0x82261d,line[i-1],line[i],.0046);
    if(i%2===0)press.beam(0xff9966,line[i-1].clone().add(V(0,.002,.003)),line[i].clone().add(V(0,.002,.003)),.001);
  }
  for(const side of [-1,1]){
    const x=.146*side;
    const start=line[side<0?0:18];
    const end=V(side*.182,-.113,.013);
    press.beam(0x8b3121,start,end,.0048);
    press.rock(0xdfae62,end.x,end.y,.022,.016,.016,.017);
    press.beam(0xdca763,V(x,-.087,.014),end,.006);
  }
  press.mesh(root,metal,false);pencil(paper);
  const cord=new Batch(),lace=[];
  for(let i=0;i<=23;i++){
    const a=TAU*i/23;
    lace.push(V(.134+.028*Math.cos(a),.066+.047*Math.sin(a),.072+.015*Math.sin(a*2)));
    if(i>0)cord.beam(0xa62520,lace[i-1],lace[i],.004);
  }
  cord.beam(0x941f20,lace[17],V(.143,-.061,.074),.004);
  const tied=cord.mesh(paper,metal,false);
  const contact=new T.Mesh(new T.PlaneGeometry(.33,.05),new T.MeshBasicMaterial({
    map:shadow,color:0x2c0a03,transparent:true,opacity:.78,depthWrite:false
  }));
  contact.position.set(.043,-.045,.051);contact.rotation.z=.24;paper.add(contact);
  const focus=V(),edge=V();
  let filled=false,when=-99;
  return {
    mark(value){filled=value;},
    keep(saved,age){filled=saved;when=age;},
    pose(camera,pull,age,motion,active){
      tied.visible=filled;
      const elapsed=Math.max(0,age-when);
      const wave=Math.exp(-3.37*elapsed)*Math.sin(11*elapsed)*motion;
      const lean=button.matches(':hover,:focus-visible')?.014:0;
      paper.rotation.z=-.023+.012*Math.sin(age*1.57)*motion+.14*wave;
      paper.position.y=lean+.034*wave;
      paper.position.z=lean*.4+.062*wave;
      button.hidden=!active||pull<.83;
      if(button.hidden)return;
      root.updateWorldMatrix(true,true);
      focus.set(.006,.013,.053).applyMatrix4(paper.matrixWorld).project(camera);
      edge.set(.191,.013,.053).applyMatrix4(paper.matrixWorld).project(camera);
      const x=(1+focus.x)*innerWidth*.5,y=(1-focus.y)*innerHeight*.5;
      const w=Math.max(46,Math.abs(edge.x-focus.x)*innerWidth);
      button.style.width=w+'px';
      button.style.height=Math.max(44,w*.51)+'px';
      button.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
    }
  };
}
