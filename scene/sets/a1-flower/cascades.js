// 水丘裂开后，卡在弧廊、桥沿和瓦沟里的水继续下落。
// 从真实的檐口取样一排相邻起点。沿每条抛物线倒推离开建筑的时刻，粗细和断点随流走。
import * as T from 'three';
import { V, random } from '../../lib/geometry.js';

export function cascades(root,spouts,crown,lite) {
  const pos=[],face=[],guide=[],fall=[],limits=[],rng=random(571024);
  const m=lite?5:10,segments=lite?13:24;
  const landings=[];
  function veil(well,drop,width,spread,charge,at,slope) {
    const start=pos.length/3,phase=rng()*9.51;
    const breakUp=.39+rng()*1.01;
    const v=.74+rng()*1.17;
    const reach=drop/(.5*(v+Math.sqrt(v*v+19.62*drop)));
    const span=.61+1.175*charge+.871*rng();
    const lip=well(0);
    // 一股水只在正下方确实是湖面时传回波纹网格。上层挑台与石阶会先接走其余的水。
    if(lip.y-drop<.128){
      const start=at+.074*phase+.11*Math.sin(phase)+.062*Math.cos(3.87*phase);
      const side=T.MathUtils.clamp(lip.x*.149,-1,1);
      landings.push(turn=>{
        const hits=[];
        const first=start-side*(turn*.41+.086);
        for(let j=0;j<6;j++) {
          const age=.19+j*(.27+.033*Math.cos(7.41*phase));
          const feed=charge*(1-T.MathUtils.smoothstep(age,.56,span));
          if(feed<.16)break;
          const pulse=.36+.41*feed;
          const rush=1-T.MathUtils.smoothstep(age,.134,1.35);
          const drift=.21*Math.sin((first+age)*6.49+phase)+.11*Math.cos((first+age)*.761+phase);
          const x=lip.x+reach*(slope+.16*turn+.61*drift*spread);
          const z=lip.z+reach*(spread*(.42+.51*rush)+.094*drift)+.069*Math.sin(phase+age);
          hits.push({x,z,time:first+age+reach,pulse});
        }
        return hits;
      });
    }
    for(let i=0;i<=m;i++){
      const x=i/m*2-1;
      const p=well(x*width*.51);
      const loss=.11*Math.sin(5.353*x+phase)+.062*Math.cos(x*7.1-3.87*phase);
      for(let j=0;j<=segments;j++){
        const u=j/segments;
        pos.push(p.x,p.y,p.z);
        guide.push(x,u,phase,width);
        fall.push(reach,v,spread,slope);
        limits.push(at+.074*phase+loss,span,charge,breakUp);
        if(i&&j) {
          const n=start+i*(segments+1)+j;
          face.push(n-segments-2,n-segments-1,n,n,n-1,n-segments-2);
        }
      }
    }
  }
  // 大屋的四角先淌，矮屋的窗前留一小块不受遮挡的空隙。
  for(const {point:p,near} of spouts) {
    const right=p.x>-2.85;
    if(near&&Math.abs(p.x+2.85)<.43)continue;
    if(rng()<(near?.36:.21))continue;
    const width=near?.079+rng()*.148:.21+rng()*.43;
    const drop=Math.min(p.y-.04,near?1.69+rng()*.45:1.79+rng()*3.12);
    const reach=near?.435:.89;
    veil(u=>V(p.x+u,p.y+.021,p.z+.016),drop,width,reach,.51+.43*rng(),near?3.06:2.64, (right?1:-1)*(.071+.11*rng()));
  }
  // 低处大拱前的木排、两道挑出来的阳台、石阶尽头。
  for(const [x,y,z,w,d] of [[-.61,3.48,1.907,.54,3.39],[.36,3.46,1.92,.24,3.38],
    [1.87,3.47,1.914,.55,3.378],[2.71,3.47,1.92,.311,3.37],
    [-4.22,6.77,1.226,.693,1.34],[-5.81,6.77,1.22,.217,3.42],[-4.58,5.468,2.28,.34,2.54],
    [-5.9,4.98,1.294,.426,1.56],[-1.42,5.46,2.285,.557,2.81],
    [3.54,1.24,1.93,.646,1.18],[6.16,1.24,1.93,.81,1.18],[-5.7,1.58,2.24,.32,1.54]]) {
    veil(u=>V(x+u,y,z),d,w,.71,.99,2.81,(rng()-.53)*.34);
  }
  for(const item of crown) {
    const {at,width,drop,tilt}=item;
    veil(at,drop,width,.53+.81*rng(),.39+.45*rng(),2.239,tilt);
  }
  const g=new T.BufferGeometry();
  const attribute=(key,list,size)=>g.setAttribute(key,new T.Float32BufferAttribute(list,size));
  attribute('position',pos,3);attribute('guide',guide,4);attribute('fall',fall,4);
  attribute('limits',limits,4);g.setIndex(face);
  const uniforms={clock:{value:0},turn:{value:0}};
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 guide,fall,limits;
      uniform float clock,turn;
      varying vec3 pixel;
      varying vec4 strip;
      varying vec3 wet;
      void main(){
        float x=guide.x, u=guide.y, phase=guide.z;
        float flight=u*fall.x;
        float born=clock-flight;
        float age=born-limits.x+clamp(position.x*.149,-1.,1.)*(turn*.41+.086);
        float supply=limits.z*smoothstep(.03,.24,age)*(1.-smoothstep(.56,limits.y,age));
        float rush=(1.-smoothstep(.134,1.35,age));
        float drift=.21*sin(born*6.49+phase)+.11*cos(x*5.91+born*.761+phase);
        vec3 p=position;
        float lead=guide.w*(.16+.22*rush)*.36*x;
        p.x+=flight*(fall.w+turn*.16+drift*fall.z*.61+lead*1.53);
        p.y-=flight*(fall.y+4.905*flight);
        p.z+=flight*(fall.z*(.42+.51*rush)+.094*drift)+.069*u*sin(x*3.1+phase+age);
        strip=vec4(x,u,phase,born);
        wet=vec3(supply,rush,limits.w);
        pixel=p;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      varying vec4 strip;
      varying vec3 pixel,wet;
      float hash(vec2 p){
        vec3 u=fract(p.xyx*.12971);u+=dot(u,u.yzx+67.6);
        return fract((u.x+u.z)*u.y);
      }
      float value(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,.0)),f.x),
          mix(hash(i+vec2(.0,1.)),hash(i+vec2(1.)),f.x),f.y);
      }
      void main(){
        float x=strip.x, u=strip.y, seed=strip.z, v=strip.w;
        float supply=wet.x, rush=wet.y;
        float ray=sin(x*23.+seed+v*3.73);
        vec2 p=vec2(x,v*2.41)+seed;
        float surge=value(p*vec2(3.24,1.34));
        float blade=value(p*vec2(11.,1.41)+.69*surge);
        float glint=value(p*vec2(21.,6.1)+.63*blade);
        float dots=value(p*vec2(26.12,16.1)+.41*blade);
        float pulses=smoothstep(.41,.84,.71*surge+.32*dots+.19*glint+.09*ray);
        float water=.27*blade+.38*surge+.23*glint+.12*dots+.374*supply;
        float holes=.59+.203*u*wet.z+.124*(1.-rush);
        float strands=smoothstep(holes-.129,holes+.139,water);
        float contact=1.-smoothstep(.38,.99,abs(x));
        float foot=1.-smoothstep(.71,.998,u+.09*surge);
        float opacity=smoothstep(.023,.353,supply)*strands*contact*foot;
        float edge=smoothstep(.519,.79,glint)*smoothstep(.43,.77,blade);
        float stripe=smoothstep(.138,.71,.41*glint+.494*blade+.22*dots);
        vec3 tint=mix(vec3(.013,.042,.071),vec3(.14,.34,.41),stripe);
        float window=(1.-smoothstep(.41,1.96,length(pixel.xy-vec2(-2.85,1.53))));
        vec3 light=mix(vec3(.53,.73,.793),vec3(1.,.547,.285),window+.41*smoothstep(8.,11.73,pixel.y));
        tint+=light*(.086*pulses+.49*edge+.103*smoothstep(.51,.88,dots));
        tint=mix(tint,vec3(1.,.89,.64),.39*window);
        gl_FragColor=vec4(tint,opacity*(.126+.126*rush+.21*stripe+.32*edge+.23*pulses));
        #include <colorspace_fragment>
      }
    `
  });
  material.forceSinglePass=true;
  const drops=new T.Mesh(g,material);
  drops.renderOrder=-1.811;
  drops.frustumCulled=false;
  drops.visible=false;
  root.add(drops);
  const update=(t,turn,inside)=>{
    drops.visible=!inside&&t>2.42&&t<8.41;
    uniforms.clock.value=t;uniforms.turn.value=turn;
  };
  update.contacts=turn=>landings.flatMap(locate=>locate(turn)).sort((a,b)=>a.time-b.time);
  return update;
}
