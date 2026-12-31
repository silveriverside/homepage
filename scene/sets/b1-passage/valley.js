import * as T from 'three';
import { Batch, V, random, TAU, smooth } from '../../lib/geometry.js';

// 谷口两边的台地来自同一套砂岩。每层保留相同的裂隙，只有冲蚀程度不同。
// 湖边的家是唯一亮窗，大的负形留给日轮、飞絮和远去的水道。
export function* valley(scene,lite,reverse=false){
  const rng=random(829),rock=new Batch(true),garden=new Batch(true);
  const ink=[],strata=[],streams=new Batch();
  function pen(a,b,fine=false){
    (fine ? strata : ink).push(...a,...b);
  }
  const basic=()=>new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true});
  // 左右山壁之间留出几条交错的天际线，远处岩层染成杏色。
  for(let i=0;!reverse&&i<4;i++){
    const z=-56-17*i;
    const edge=x=>{
      const b=Math.abs(x*.021-.193);
      const cliffs=Math.sin(x*.136+i*2.1)+.49*Math.cos(.4*x+i*.34);
      const notch=smooth(-.28,.03,cliffs);
      return V(x,-5.+i*2.31+Math.min(1.49,b)*(5.1+i*2.1)+
        (1.6+i*.4)*notch+.31*Math.sin(x*2+i)+.16*rng(),z);
    };
    let a=edge(-131);
    const colour=[0x6790a4,0x8589ad,0xb499b0,0xd3aba6][i];
    for(let j=1;j<=970;j++){
      const b=edge(-131+j*.27);
      rock.face(colour,a,V(a.x,-35,z),V(b.x,-35,z),b);
      if(j%6!==1) pen(a,b,true);
      a=b;
    }
  }
  function mesa(x,z,h,r,seed){
    // 飞升朝另一面看。身后的石柱不会入画，远山由第一幕原来的画板接上。
    if(reverse && (z < -39 || x < -27 || x===-18 || x===-21 || x>22))return;
    const count=lite ? 35 : 55,rand=random(seed);
    const radii=Array.from({length:count},()=>rand());
    const tilt=(rand()-.5)*1.39;
    const ledge=rand()*.6;
    const layers=[[0,1.44],[.19,1.14],[.22,1.15],[.25,1.06],[.46,.82],[.47,.91],[.52,.91],[.53,.84],
      [.75,.69],[.8,.75],[.805,.7],[.91,.87],[.914,.97],[.945,1],[.96,1.025],[.965,1.02],[.99,1],[1,.88]];
    const surf=(j,v,radius)=>{
      const a=TAU*j/count;
      const f=1+.183*Math.sin(a*3+seed)+.039*Math.cos(a*7+v)+.085*radii[j%count];
      return V(x+Math.cos(a)*r*f*radius+tilt*r*(v-1)+.15*r*Math.sin(v*7.),
        -5.5+(h+5.5)*v+r*(.062*Math.sin(a*3+seed)+.031*Math.cos(7*a)+.034*radii[j%count])+.68*ledge*Math.sin(5.*v+a+seed),
        z+Math.sin(a)*r*f*radius*.84);
    };
    for(let j=0;j<count;j++){
      const a=TAU*(j+.5)/count;
      const sun=Math.cos(a+2.84)+.66*(radii[j]-radii[(j+1)%count]);
      const stone=sun>.71 ? 0xf4d394 : sun>.19 ? 0xd49b84 : sun>-.29 ? 0xa47682 : 0x626090;
      for(let i=1;i<layers.length;i++){
        const l=surf(j,...layers[i-1]),m=surf(j+1,...layers[i-1]);
        const p=surf(j,...layers[i]),q=surf(j+1,...layers[i]);
        const cap=i>=16;
        const col=cap ? (i===16 ? 0x35757c : 0x92aa68) :
          i===15 ? 0xffdc91 : [3,7,10,13].includes(i) ? 0x815975 : stone;
        rock.face(new T.Color(col).multiplyScalar(.79+.22*rand()),l,m,q,p);
        if([2,5,9,12,15,17].includes(i)) pen(p,q,i<14);
        if(!lite && [4,8,11].includes(i) && sun<.63 && j%3===1){
          for(let k=0;k<6;k++){
            const start=l.clone().lerp(m,k/7),end=p.clone().lerp(q,(k+1)/7);
            pen(start.clone().lerp(end,.12*rand()),start.clone().lerp(end,.35+rand()*.54),true);
          }
        }
        if((rand()<.22 || radii[j]<.045) && i>4) pen(l,p,true);
        if(i===17) garden.face(0xa2b565,p,q,V(x,h,z));
      }
      const b=surf(j,1,.885);
      for(let k=0;k<4;k++){
        const u=b.clone().add(V((rand()-.5)*r*.22,.03,(rand()-.5)*r*.2));
        const size=r*(.057+.096*rand());
        garden.rock([0x395878,0x267478,0x467969,0x89a453][k],u.x,u.y,u.z,size,size*(.56+rand()),size);
      }
      if(Math.sin(a)>.08 && rand()<.52){
        const vine=surf(j,.991,1.064);
        const drop=vine.clone().add(V(-.09,-r*(.22+rand()*.68),.035));
        garden.beam(rand()<.42 ? 0x99488c : 0x28746d,vine,drop,.012*r);
        for(let k=0;k<13;k++){
          const u=vine.clone().lerp(drop,rand());
          garden.rock(k%3 ? 0xce78aa : 0xefacc9,u.x+.17*(rand()-.5),u.y,u.z,.043*r,.054*r,.042*r);
        }
      }
    }
  }
  // 右崖高，左崖近。远景露出小小的石柱群。
  for(const m of [[15.9,-22,8.95,4.39,12],[21,-24,7.53,3.48,27],[12.5,-25,3.55,1.85,18],
      [30,-28,15.84,8.3,16],[28,-35,20,2.21,41],[10.1,-38,4.92,2.24,14],
      [-22.9,-23,5.61,4.21,23],[-30,-29,10.63,7.7,46],[-26,-30,7.97,2.24,37],[-32,-39,4.2,9.4,73],[-18,-25,-.69,4.41,48],[-21,-23,-1.2,5.5,57],[17,-34,1.6,8.28,39],[31,-35,-.21,8.88,44],
      [-33.2,-25,16.3,3.92,44],[-30,-53,9.75,3.82,86],[-25,-52,7.3,1.47,75],
      [-12,-59,5.25,3.6,21],[-7,-56,3.11,1.06,37],[24,-53,10.7,2.55,15]]) {mesa(...m);yield;}
  // 跨过断谷的渡槽。桥拱留空，顶面间断，断端仍不断有水落下。
  function aqueduct(from,to,n,depth){
    const point=(t,y,d=0)=>V(from.x+(to.x-from.x)*t,from.y+(to.y-from.y)*t+y,from.z+(to.z-from.z)*t+d);
    for(let j=0;j<n;j++){
      const l=j/n,r=(j+1)/n;
      rock.beam(0xe5b18b,point(l,.1),point(r,.1),.17,.42);
      pen(point(l,.26,.19),point(r,.26,.19));
      for(let k=0;k<13;k++){
        const arch=u=>point(l+u/n,-depth*(1-Math.sqrt(Math.max(0,1-(2*u-1)**2)))-.28,.07);
        const a=k/13,b=(k+1)/13;
        rock.face(k%4 ? 0xca8981 : 0xdda286,point(l+a/n,.04),point(l+b/n,.04),arch(b),arch(a));
        pen(arch(a),arch(b));
      }
      const base=point(l,-depth);
      rock.beam(0x956c81,base,point(l,-from.y-5),.23,.31);
      rock.box(0xe2a580,base.x,base.y,base.z,.47,.25,.4);
      pen(base,point(l,-from.y-5),true);
    }
  }
  aqueduct(V(8.99,4.48,-38.5),V(15,4.95,-23.85),5,1.77);
  if(reverse) aqueduct(V(-18.4,5.61,-23.9),V(10.2,4.58,-39.65),8,2.07);
  else aqueduct(V(-11,4.89,-59.5),V(10.2,4.58,-39.65),7,1.89);
  // 半埋在高花台里的古老观天环，外弧的洞口透出背后的天空。
  const wheel=(a,r,d=0)=>V(16.18+r*Math.cos(a),9.01+r*Math.sin(a),-22.9+1.06*Math.cos(a)+d);
  for(let j=0;j<102;j++){
    const a=-.12+j*.034,b=a+.034;
    if(j>63 && j<67) continue;
    for(const [r,w] of [[3.78,.11],[4.24,.29],[4.77,.044]]){
      rock.face(j%8===2 ? 0x885571 : 0xfac284,wheel(a,r),wheel(b,r),wheel(b,r+w),wheel(a,r+w));
      rock.face(0x824568,wheel(a,r),wheel(a,r,-.61),wheel(b,r,-.61),wheel(b,r));
      pen(wheel(a,r),wheel(b,r));
    }
    if(j%3===0) rock.beam(0x9a6260,wheel(a,3.78),wheel(a,4.83),.043);
    if(j%12===0) rock.beam(0x9a6260,wheel(a,4.83),wheel(a,5.47),.044);
  }
  function falls(x,y,z,width){
    for(let k=0;k<18;k++){
      const dx=(rng()-.5)*width;
      const high=y+.06*rng();
      const run=v=>V(x+dx-.17*v+.11*Math.sin(v*2),high-(high+3.58)*v*v,z+1.65*v+dx*.12);
      const thick=width*(.025+.053*rng());
      for(let i=0;i<12;i++){
        const l=run(i/12),m=run((i+1)/12);
        streams.face(k%4===1 ? 0xffefce : k%3===2 ? 0x6eabba : 0xade7dc,l,m,
          m.clone().add(V(thick,0,0)),l.clone().add(V(thick,0,0)));
      }
    }
  }
  falls(14.91,9.09,-17.62,.91);
  falls(16.03,9.04,-17.67,.26);
  falls(-22.34,5.47,-19.05,.63);
  falls(9.78,4.79,-36.01,.54);
  // 花树逐层探入画面，分叉顺着山风生长，枝下能看到崖壁。
  function grove(x,y,z,r,seed){
    const rand=random(seed),wood=0x523752;
    const trunk=V(x,y,z),crown=trunk.clone().add(V(-r*.53,1.94*r,.21*r));
    garden.beam(wood,trunk,crown,.138*r);
    for(let j=0;j<11;j++){
      const side=(j%2===0 ? -1 : 1),span=r*(.46+rand()*.83);
      const a=trunk.clone().lerp(crown,.21+rand()*.53);
      const b=a.clone().add(V(span*side,.42*r,span*(rand()-.5)));
      const d=b.clone().add(V(.38*r*side,r*(.34+rand()),.37*r));
      garden.beam(wood,a,b,r*.071);garden.beam(wood,b,d,r*.06);
      for(let k=0;k<29;k++) {
        const u=rand()*TAU,v=r*(.23+rand()*.49);
        const p=d.clone().add(V(v*Math.sin(u),r*(.19*rand()-.2*v/r),v*Math.cos(u)));
        const size=(.14+rand()*.31)*r;
        garden.rock(k%3 ? 0xc15785 : 0x9b4a83,p.x,p.y,p.z,size,size*.66,size);
        garden.rock(k%4 ? 0xff92af : 0xffceb6,p.x,p.y+.18*r,p.z,size*.87,size*.42,size);
      }
    }
  }
  grove(14.51,8.86,-21,1.19,6);
  grove(-21,5.63,-22.7,1.36,13);
  grove(-24.21,5.37,-22,.85,47);
  grove(12.37,3.42,-24,.72,61);
  if(!reverse) for(let i=0;i<860;i++){
    const x=rng()*80-40,z=-43-rng()*7;
    const r=.21+rng()*1.28,y=-3.56+1.5*Math.sin(.28*x)+.6*Math.sin(1.41*x);
    garden.rock(i%3 ? 0x328484 : 0x537891,x,y,z,r,r*1.7,r);
  }
  yield;
  rock.mesh(scene,basic(),false);
  yield;
  garden.mesh(scene,basic(),false);
  const water=basic(),clock={value:0};
  water.onBeforeCompile=s=>{
    s.uniforms.clock=clock;
    s.vertexShader='uniform float clock;varying float streak;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float a=position.y*2.+position.x*9.+clock*7.;
      transformed.x+=.044*cos(a);
      streak=.89+.23*cos(a);
    `);
    s.fragmentShader='varying float streak;\n'+s.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.rgb*=streak;');
  };
  streams.mesh(scene,water,false);
  for(const lines of [ink,strata]){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(lines,3));
    scene.add(new T.LineSegments(g,new T.LineBasicMaterial({
      color:0x392847,transparent:true,opacity:lines===ink ? .64 : .32,depthWrite:false
    })));
  }
  // 小群纸鸢有高有低。弦线与尾穗沿着同一股风往后拖。
  const flight=new T.Group();
  const kites=new Batch();
  for(const [x,y,z,r] of [[-20,14,-41,1.06],[-14.3,12.4,-44,.52],[-23.8,12.8,-39,.33]]){
    const p=(a,b,d=0)=>V(x+r*a,y+r*b,z+d*r);
    kites.face(0xf88653,p(-1.31,.29),p(.44,.74),p(.06,-.24));
    kites.face(0xad415b,p(.06,-.24),p(1.14,.39),p(.44,.74));
    kites.face(0xffebaa,p(-1.31,.29),p(.13,.32),p(1.14,.39),p(.06,-.24));
    kites.beam(0x583d56,p(.44,.74),p(-.16,-.52),.025);
    for(let j=0;j<24;j++){
      const at=u=>p(-.14-u*3.4,-.48-u-.14*Math.sin(u*11),u*.19);
      kites.beam(j%6 ? 0x92475d : 0xffcb87,at(j/24),at((j+1)/24),.021*r);
    }
  }
  kites.mesh(flight,basic(),false);
  scene.add(flight);
  return t=>{
    clock.value=t;
    flight.position.set(.76*(t-15),.38*Math.cos(t*1.23),0);
    if(reverse)flight.position.add(V(9,-3.4,21));
  };
}
