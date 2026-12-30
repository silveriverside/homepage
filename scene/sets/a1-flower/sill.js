// 镜头擦过的窗台。陶釉、花瓣和纸边共用一盏侧灯，把暗面留给湖的冷光。
// 旋成器皿的截面按高度排列，所有小物件一起提交，近处才画。
import * as T from 'three';
import { Batch, V, random, TAU } from '../../lib/geometry.js';

export function turned(batch,center,rows,n=32) {
  const [x,y,z] = center.toArray();
  const at = (row,i) => V(x+row[1]*Math.cos(i*TAU/n), y+row[0], z+row[1]*Math.sin(i*TAU/n));
  for(let j=1;j<rows.length;j++) {
    const a=rows[j-1],b=rows[j];
    for(let i=0;i<n;i++) batch.face(b[2],at(a,i),at(b,i),at(b,i+1),at(a,i+1));
  }
}

function flowers(batch,c,heights,lite) {
  const rng=random(1165), jade=0x225253, rim=0xc3944a, olive=0x466343;
  turned(batch,c,[
    [0,.044],[.008,.05,0x2c2524],[.012,.05,rim],[.021,.054,jade],
    [.041,.069,0x367470],[.062,.073,0x347167],[.092,.068,0x428579],
    [.106,.062,0x387572],[.109,.06,rim],[.117,.052,0x35615f],
    [.13,.033,0x347269],[.145,.029,jade],[.154,.034,rim],[.158,.035,0xdaab62],
    [.159,.027,rim],[.119,.024,0x122c27],
  ],lite?16:36);
  for(let j=0;j<5;j++) {
    const direction=TAU*j/5+.67;
    const stem = (u)=>c.clone().add(V(
      (.056*(j-2)+.013*Math.sin(direction))*u**1.42+.025*Math.sin(3.1*u+direction)*u,
      .135+(heights[j]-.135)*u+.034*u*(1-u),
      .064*Math.sin(direction)*u*u));
    const center=stem(1);
    for(let i=0;i<7;i++) batch.beam(olive,stem(i/7),stem((i+1)/7),.0029);
    // 弯曲的窄叶，叶脉把天空一面和灯光一面分开。
    for(let i=0;i<4;i++) {
      const start=stem(.11+.146*i),a=direction+2.1*i;
      const len=(.046+.051*rng())*(1-i*.071);
      const leaf=(u,s)=>{
        const w=.014*Math.sin(Math.PI*u)*s;
        return start.clone().add(V(len*u*Math.cos(a)-w*Math.sin(a),len*(1.1*u-.91*u*u)+.42*w,len*u*Math.sin(a)+w*Math.cos(a)));
      };
      for(let k=0;k<5;k++) {
        const u=k/5,v=(k+1)/5;
        for(const s of [-1,1])batch.face(s<0?0x45654a:0x83914a, leaf(u,0),leaf(v,0),leaf(v,s),leaf(u,s));
      }
    }
    const facing=V((j-2)*.32,.78+.25*Math.cos(direction),.49+.83*Math.sin(direction)).normalize();
    const across=V(0,0,1).cross(facing).normalize(), along=facing.clone().cross(across);
    const radius=.029+rng()*.016;
    const point=(r,a,h)=>center.clone().addScaledVector(facing,h*radius)
      .addScaledVector(across,Math.cos(a)*r*radius).addScaledVector(along,Math.sin(a)*r*radius);
    // 六片错层的透光薄瓣。花盏向不同方向张开，逆光边缘只留一圈极细的暖色。
    for(let i=0;i<6;i++) {
      const turn=TAU*i/6+direction, lift=.41+.47*rng();
      const petal=(u,s)=>{
        const wave=.036*Math.sin(11*s+21*u+i);
        const edge=(1-.24*s*s)*u;
        return point(.07+(edge+wave)*(.69+.17*(i%2)),turn+.65*s*(1.22-.27*u),
          .07+lift*u+.29*Math.sin(u*3.1)+s*s*.18*u+wave);
      };
      const n=lite ? 3 : 6;
      for(let k=0;k<n;k++) {
        const s=k*2/n-1,t=(k+1)*2/n-1;
        for(let u=0;u<4;u++) {
          const color=[[0x701f19,0x8a2620],[0xbe301b,0xe4491b],[0xe75121,0xfa6821],[0xfb7627,0xff9846]][u][(i+j)%2];
          batch.face(color,petal(u/4,s),petal((u+1)/4,s),petal((u+1)/4,t),petal(u/4,t));
        }
        batch.face(0xffc253,petal(.98,s),petal(1.033,s),petal(1.033,t),petal(.98,t));
      }
    }
    for(let i=0;i<9;i++) {
      const a=TAU*i/9;
      const anther=point(.22,a,.59+.2*rng());
      batch.beam(0x492319,center,anther,.0012);
      batch.rock(0xffcc58,anther.x,anther.y,anther.z,.0029,.0024,.0027);
    }
  }
}

export function sill(parent,x,y,z,heights,lite) {
  const objects=new Batch(lite);
  const position=V(x,y,z);
  flowers(objects,V(-.28,0,.139),heights,lite);
  // 窗边的书页，书脊从前向后微错，灯光在烫金上断开。
  const binding=[0x71302c,0x294546,0x504057], gold=0xe8ac57;
  for(let i=0;i<3;i++) {
    const u=.253+.025*Math.sin(i*4.6), h=.0215+i*.044, v=.133+i*.009;
    const w=.307-i*.025, color=binding[i];
    objects.box(0xf0cf94,u,h,v,w-.008,.032,.155);
    for (const s of [-1,1]) objects.box(color,u,h+s*.0184,v,w,.006,.165);
    if (i!==1) {
      objects.box(color,u,h,v+.083,w,.034,.011);
      for (const s of [-1,1]) {
        for (let j=0;j<2;j++) objects.box(gold,u+s*(w*.5-.021-j*.008),h,v+.089,.0026,.032,.002);
        objects.box(gold,u,h+s*.011,v+.089,w*.63,.0015,.001);
      }
      objects.box(0x512725,u-.012,h,v+.09,.072,.017,.0014);
    } else {
      for(let j=0;j<8;j++) objects.box(j%2?0xbc8843:0xc89c61,u,h-.014+.004*j,v+.078,w-.012,.0008,.001);
      objects.box(0xbf4c21,u+.057,h-.006,v+.09,.016,.002,.032);
    }
  }
  const material=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vLocal, facet;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vLocal=position;
      facet=normal;
    `);
    shader.fragmentShader='varying vec3 vLocal, facet;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 light=normalize(vec3(-.22,.21,-.86)-vLocal);
      vec3 n=normalize(facet) * (gl_FrontFacing ? 1.:-1.);
      float halo=max(dot(n,light),0.);
      float sky=max(dot(n,normalize(vec3(.37,.71,.68))),0.);
      float s=max(0.,dot(n,normalize(vec3(.64,.56,.44))));
      float edge=pow(s,15.);
      float stain=.94+.06*cos(690.*vLocal.y+3.*sin(vLocal.x*108.+vLocal.z*91.));
      float floorlight=smoothstep(0.,.064,vLocal.y);
      vec3 lamp=vec3(.91,.54,.26);
      vec3 ambient=vec3(.105,.159,.267);
      vec3 petals=vec3(.59,.39,.24)*smoothstep(.153,.22,vLocal.y);
      diffuseColor.rgb *= (ambient + (.14+.46*sky)*vec3(.63,.83,1.) + lamp*halo + petals)*stain*(.52+.48*floorlight);
      diffuseColor.rgb+=vec3(.51,.29,.112)*edge*(.54+.31*floorlight);
    `);
  };
  const mesh=objects.mesh(parent,material);
  mesh.position.copy(position);
  return mesh;
}
