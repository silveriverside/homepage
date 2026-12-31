// 后山的近景。从当地曲面求高度，土层、草根、果实接触点和两片子叶共用一个坐标。
import * as T from 'three';
import { Batch, V, smooth, TAU, random } from '../../lib/geometry.js';

export const terrain=(x,z)=>-.008*x*x+.12*Math.sin(x*.53+z*.66)+.054*Math.cos(x*1.14+z*.13)+.093*z-.038*z*z;
export const bed=V(-.041,terrain(-.041,0)+.0031,0);

export function germination(scene,lite){
  const mound=new Batch(true),rng=random(781),aurora=new Batch(true);
  const clods=[0x844636,0x905537,0xb57546,0xc18c5d,0x5e422c,0x7e573d,0x624737];
  const disk=(a,r)=>{
    const x=bed.x+r*Math.sin(a),z=bed.z+.78*r*Math.cos(a);
    return V(x,terrain(x,z)+.00124+.0005*Math.cos(182*x+78*z),z);
  };
  // 椭圆的空地被露珠和几枚从草上掉下来的花瓣打断。
  const band=29,strips=lite?30:53;
  for(let j=0;j<band;j++)for(let i=0;i<strips;i++) {
    const v=(k,n)=>{
      const a=TAU*(k%strips)/strips, r=.16*(n/band)*(1+.23*Math.sin(a*5)-.15*Math.cos(a*11));
      return disk(a,r);
    };
    const c=new T.Color(0x845036).lerp(new T.Color(0x443522),j/band).multiplyScalar(.75+rng()*.4);
    mound.face(c,v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1));
  }
  for(let i=0;i<(lite?440:990);i++) {
    const a=rng()*TAU,r=.012+.149*Math.sqrt(rng());
    const h=disk(a,r);
    const size=.001+.0065*rng()**3;
    const c=clods[Math.floor(rng()*clods.length)];
    const col=new T.Color(c).lerp(new T.Color(0x4f6525),smooth(.075,.171,r)*rng());
    mound.rock(col,h.x,h.y,h.z,size*1.48,size*.56,size,a);
  }
  for(let i=0;i<75;i++){
    const a=TAU*rng(),r=.068+rng()*.118;
    const p=disk(a,r);
    const dx=.003+.011*rng();
    const c=i%4?0x84a140:0x7a965c;
    const dir=rng()*TAU;
    const plane=(x,h,z)=>p.clone().add(V(x*Math.cos(dir)+z*Math.sin(dir),h,z*Math.cos(dir)-x*Math.sin(dir)));
    const right=plane(dx*.49,.004,-dx);
    const left=plane(-dx*.42,.002,-dx);
    const head=plane(dx*.13,.005+rng()*.011,-1.42*dx);
    mound.face(c,p,left,head,right);
    mound.beam(0xb5954b,p,head,.00029);
    if(i%9===1){
      aurora.rock(0xd1f6df,head.x,head.y,head.z,.0021,.0021,.0021);
      aurora.rock(0xfff6b9,head.x-.0009,head.y+.0019,head.z,.0011,.0011,.0011);
    }
  }
  const medium=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const green=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x121c08});
  const glint=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  const soil=mound.mesh(scene,medium,false);
  const dew=aurora.mesh(scene,glint,false);
  const umbra=new T.Mesh(new T.PlaneGeometry(.48,.31),new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,
    uniforms:{amount:{value:0},size:{value:.01},axis:{value:new T.Vector2()}},
    vertexShader:`varying vec2 p;
      void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;
    uniform float amount,size;uniform vec2 axis;
    void main(){
      float t=clamp(dot(p,axis)/max(dot(axis,axis),1.e-7),0.,1.);
      vec2 d=p-axis*t;
      float w=.0031+.004*t;
      float longShadow=exp(-dot(d,d)/(w*w))*(1.-.48*t);
      float contact=exp(-dot(p,p)/(size*size));
      float tuft=exp(-dot(p-axis,p-axis)*372.);
      gl_FragColor=vec4(.085,.042,.027,amount*clamp(.41*longShadow+.71*contact+.22*tuft,0.,.89));
    }`
  }));
  umbra.rotation.x=-Math.PI*.5+.168;
  umbra.rotation.y=-.063;
  umbra.position.copy(bed);umbra.position.y+=.0045;
  scene.add(umbra);
  // 碎光由叶缘遮挡，避免把泥地压成一整块平面褐色。
  medium.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 soilPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nsoilPoint=position;');
    shader.fragmentShader='varying vec3 soilPoint;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=soilPoint.xz-vec2(-.041,0.);
      float noise=fract(dot(fract(p*vec2(1017.321,1290.38)),vec2(421.,1929.)));
      float f=.54+.12*sin(291.*p.y+8.*sin(160.*p.x))+.34*noise;
      float outer=smoothstep(.037,.146,length(p)+.014*sin(167.*p.x+241.*p.y));
      diffuseColor.rgb*=f*(1.-.7*outer);
    `);
  };
  // 先是两片光滑的子叶，之后才露出基生叶的齿裂。
  const stem=new T.Mesh(new T.CylinderGeometry(.0016,.0028,1,8),
    new T.MeshLambertMaterial({color:0xa9b533,emissive:0x473b08}));
  scene.add(stem);
  const sprouts=[];
  for(let i=0;i<11;i++){
    const first=i<2,side=i===0?-1:1;
    const plant=new T.Group();
    const curve=(u,v)=>{
      const cut=first?1:.77+.27*(Math.floor(22*u)%4===2?1:-.19);
      const width=(first?.029:.072)*Math.sin(Math.PI*u)**.71*cut;
      return V(u*(first?.092:.32+.013*i),
        Math.sin(u*(first?1.67:2.46))*(first?.036:.098+i*.01)
        -.34*Math.abs(v)*width+.009*Math.sin(u*5),v*width);
    };
    const patch=new Batch(true);
    for(let j=0;j<22;j++){
      const a=j/22,b=(j+1)/22;
      for(const sign of [-1,1]){
        const tone=first?(sign===side?0xbbdc41:0x91b934):(sign===1?0x558132:0x6d9536);
        patch.face(tone,curve(a,0),curve(b,0),curve(b,sign),curve(a,sign));
        if(j%2===1)patch.beam(0xb8b952,curve(a,0),curve(Math.min(1,b+.05),sign*.91),first?.00018:.00039);
      }
      patch.beam(first?0xd8e067:0xacb341,curve(a,0),curve(b,0),(first?.00065:.0021)*(1-.81*a));
    }
    patch.mesh(plant,green,false);
    const a=first?i*Math.PI+.34:i*2.41;
    plant.rotation.order='YZX';
    plant.rotation.y=a;
    scene.add(plant);
    sprouts.push(plant);
  }
  return (time,axis,age)=>{
    const inRange=time>17.39&&time<26.8;
    soil.visible=dew.visible=inRange;
    const open=smooth(20.35,21.44,time);
    const wither=1-smooth(22.31,23.47,time);
    const shoot=.062*open*wither;
    stem.visible=shoot>.00001;
    stem.position.copy(bed);stem.position.y+=shoot*.5;
    stem.scale.y=shoot;
    const rise=smooth(18.79,19.82,time);
    umbra.visible=inRange&&rise>0;
    const uniforms=umbra.material.uniforms;
    uniforms.axis.value.set(axis.x-axis.y*.23,-axis.z-axis.y*.6);
    uniforms.size.value=.013+.081*smooth(21.06,23.05,time);
    uniforms.amount.value=rise*(1-smooth(23.7,25.17,time));
    for(let i=0;i<sprouts.length;i++){
      const first=i<2,start=first?20.69+i*.22:21.34+i*.112;
      const k=smooth(start,start+(first?.89:1.49),time);
      const leaf=sprouts[i];
      leaf.position.copy(bed);leaf.position.y+=first?shoot:.003;
      leaf.visible=k>.001;
      if(!leaf.visible)continue;
      const l=first?.65+.35*wither:1;
      leaf.rotation.z=.95*(1-k)+.028*Math.sin((i+.3)*3+age*2.44);
      leaf.rotation.x=.033*Math.sin(i*17+age*1.88)+(first?-.257*Math.cos(i*3.26):0);
      leaf.scale.set(k,k,Math.pow(k,1.09)).multiplyScalar(l);
    }
    return {leaves:sprouts.filter(m=>m.visible).length,shoot};
  };
}
