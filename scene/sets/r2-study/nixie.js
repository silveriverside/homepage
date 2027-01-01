// 一排辉光管。每管各有灯丝、云母、蜂窝栅和玻璃高光，寄出后只显示数字的变化。
// 三个数、三条路线均取自策划案第 4.4.1 节。
import * as T from 'three';
import { V, Batch, TAU, lamp } from '../../lib/geometry.js';
import { disc, rimAt, contact, patina } from './projector.js';

const numbers={alpha:'0.571024',beta:'1.143688',sg:'1.048596'};
const step=.174,center=V(-.018,1.761,.173);
const yAxis=V(0,1,0);

function filaments(){
  const film=document.createElement('canvas'),size=176;
  film.width=11*size;film.height=306;
  const c=film.getContext('2d');
  c.font='218px "Consolas","DejaVu Sans Mono",monospace';
  c.lineJoin='round';c.lineCap='round';
  c.textBaseline='middle';c.textAlign='center';
  for(let i=0;i<11;i++){
    const ch=i<10?String(i):'.';
    c.save();c.translate((i+.5)*size,162);c.scale(.946,1.115);
    c.globalCompositeOperation='source-over';
    c.shadowColor='#ff5806';
    c.shadowBlur=32;c.fillStyle='#ff6100';c.fillText(ch,0,0);
    c.shadowBlur=17;c.fillStyle='#ff9f18';c.fillText(ch,0,0);
    c.shadowBlur=4;c.fillStyle='#fff5ad';c.fillText(ch,0,0);
    c.shadowBlur=0;c.strokeStyle='#fc9342';c.lineWidth=7;c.strokeText(ch,0,0);
    c.restore();
  }
  const atlas=new T.CanvasTexture(film);
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=8;
  return atlas;
}

function glass(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.FrontSide,
    vertexShader:`varying vec3 N,eye;varying vec2 film;void main(){
      vec4 v=modelViewMatrix*vec4(position,1.);
      N=normalMatrix*normal;eye=-v.xyz;film=uv;
      gl_Position=projectionMatrix*v;
    }`,
    fragmentShader:`varying vec3 N,eye;varying vec2 film;void main(){
      vec3 norm=normalize(N),light=normalize(eye);
      float f=pow(1.-max(.0,dot(light,norm)),3.);
      float line=exp(-132.*abs(norm.x+.573+.044*norm.y))*smoothstep(.04,.21,film.y);
      float signet=exp(-38.*abs(norm.x-.33))*.21;
      float shine=pow(max(.0,dot(norm,normalize(vec3(-.46,.63,.62)))),83.);
      float a=.032+.66*line+.34*signet+.43*f+.72*shine;
      vec3 tint=mix(vec3(.171,.117,.102),vec3(1.,.846,.57),clamp(1.1*f+line+signet+shine,.0,1.));
      gl_FragColor=vec4(tint,a);
      #include <colorspace_fragment>
    }`
  });
}
export function tubes(root,map) {
  const deck=new T.Group(),mount=new Batch(),metal=new Batch(),grid=new Batch(true);
  root.add(deck);deck.position.copy(center);
  const cup=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,metalness:.21,roughness:.47});
  const atlas=filaments(),digits=[];
  const up=new T.MeshBasicMaterial({map:atlas,color:0xffffff,depthWrite:false,transparent:true});
  const tube=glass();
  const profile=[[-.159,.065],[-.148,.077],[-.125,.078],[.088,.078],[.118,.074],[.143,.053],[.151,.021],[.176,.006],[.179,.0006]];
  const globe=new T.LatheGeometry(profile.map(([y,x])=>new T.Vector2(x,y)),36);
  mount.box(0x2c1821,0,-.216,0,1.52,.119,.308);
  mount.box(0x191820,0,-.132,-.088,1.493,.474,.094);
  mount.box(0x141018,0,.057,-.124,1.57,.12,.082);
  for(const s of [-1,1]){
    mount.box(0x2a1920,s*.655,-.485,-.112,.072,.51,.111);
    metal.box(0x946143,s*.655,-.314,-.112,.093,.036,.138);
    metal.box(0x966b44,s*.748,-.094,-.036,.052,.359,.241);
    metal.box(0xd9ae75,s*.75,-.094,.088,.011,.32,.005);
    for(const y of [-.228,.033])disc(metal,0xffcd89,s*.75,y,.1,.012,.01);
  }
  for(let i=0;i<8;i++) {
    const x=(i-3.5)*step;
    const shadow=new T.Mesh(globe,tube);shadow.position.x=x;
    shadow.renderOrder=6;deck.add(shadow);
    disc(metal,0x65422b,x,-.137,0,.082,.035,yAxis);
    disc(mount,0x241822,x,-.121,0,.075,.011,yAxis);
    for(const y of [-.103,.091]){
      rimAt(metal,x,y,0,.059,.0026,0x8f6c46,yAxis);
      rimAt(metal,x,y+.007,0,.043,.0015,0xd7b985,yAxis);
    }
    for(const s of [-1,1]) {
      metal.beam(0x926133,V(x+s*.051,-.127,0),V(x+s*.051,.118,0),.0023);
      metal.beam(0x806457,V(x+s*.034,-.152,.024),V(x+s*.034,-.09,.024),.0021);
    }
    // 阴极背后的几圈极细暗线在亮字边上可见。
    for(const y of [-.041,.034]){
      grid.add(new T.TorusGeometry(.033,.0015,5,25),0x733827,V(x,y,-.031),V(1,1.21,1));
    }
    for(let row=0;row<13;row++)for(let j=0;j<6;j++){
      const a=x+(j-2.7+.5*(row%2))*.0199,y=-.091+.0145*row;
      if(Math.abs(a-x)>.052)continue;
      for(let k=0;k<3;k++){
        const u=TAU*(k/6)+Math.PI/6, v=u+Math.PI/3;
        grid.beam(0x784730,V(a+.011*Math.cos(u),y+.0097*Math.sin(u),.031),
          V(a+.011*Math.cos(v),y+.0097*Math.sin(v),.031),.00041);
      }
    }
    const geo=new T.PlaneGeometry(.146,.248);
    const digit=new T.Mesh(geo,up.clone());
    digit.position.set(x,.002,.019);digit.renderOrder=4;deck.add(digit);
    const light=lamp(deck,map,V(x,.002,.09),.5,.41,0xfc6c12);
    digits.push({digit,light,was:-1,uv:geo.attributes.uv});
  }
  metal.box(0xcf9c59,0,-.168,.15,1.481,.009,.018);
  metal.box(0xbf925a,0,-.264,.15,1.501,.011,.018);
  for(let i=0;i<40;i++)metal.box(0x9a6246,(i-19.5)*.034,-.211,.154,.007,.038,.005);
  const dark=new T.MeshBasicMaterial({vertexColors:true});
  mount.mesh(deck,cup,false);metal.mesh(deck,patina(),false);grid.mesh(deck,dark,false);
  contact(root,center.x,1.031,.14,1.71,1.11,.7);
  let word='',until=-1,previous=0;
  return (world,time,sent)=>{
    const current=numbers[world];
    // 访客换句话，仍回到原来的数。每一封都走完收束，哪怕目标数字没有改变。
    if(word!==current||sent!==previous) {
      previous=sent;
      until=word?time:time-1.83;
      word=current;
    }
    let turning=false;
    for(const [i,slot] of digits.entries()){
      const age=time-until;
      const roll=i!==1&&age<.24+.104*i;
      const id=roll?Math.floor(78*age+i*3)%10:i===1?10:+current[i];
      if(roll)turning=true;
      if(id!==slot.was){
        const uv=slot.uv;
        for(let n=0;n<4;n++)uv.setX(n,(id+(n%2))/11);
        uv.needsUpdate=true;
        slot.was=id;
      }
      slot.digit.material.opacity=.94+.043*Math.sin(time*62+i);
      slot.light.material.opacity=(roll?.85:.54)*(.9+.14*Math.sin(23*time+i*41));
    }
    return {number:current,turning};
  };
}
