// 浪头离水以后。每一片薄水沿着连续的一小截弧线发射，顶和底用不同的离水时刻。
// 飞行中的水片受重力拉长、穿孔，碎掉以后只留下几滴水。全部从同一张水面取样。
import * as T from 'three';
import { random } from '../../lib/geometry.js';

export function breakers(scene, uniforms, surface, lite) {
  const { time,emergence,home,bias,turn,arrival }=uniforms;
  const cols=lite?13:24,rows=lite?5:9;
  const rng=random(5657),points=[],flags=[],timing=[],index=[];
  const total=lite?44:73;
  for(let i=0;i<total;i++){
    const kind=i%6,low=kind>=4;
    const start=low?3.24+rng()*.84:1.214+rng()*1.67;
    const side=i%2?1:-1;
    const ang=low?.09+2.86*rng():(side<0?Math.PI:0)+side*(rng()*1.11-.22);
    const width=(low?.15:.18)*(.27+.94*rng());
    const r=low?10.7+rng()*1.66:4.57+rng()*1.071;
    const speed=.66+rng()*.51;
    const seed=13.9*rng();
    const duration=.078+.158*rng();
    const pace=low?1.9+rng()*1.5:1.74+rng()*2.25;
    const base=points.length/3;
    for(let j=0;j<=rows;j++){
      for(let k=0;k<=cols;k++){
        const x=2*k/cols-1;
        const a=ang+width*x;
        const reach=r+.231*Math.sin(3.1*x+seed)+.059*Math.sin(x*7);
        points.push(Math.cos(a)*reach,low?1:0,Math.sin(a)*reach*.82);
        flags.push(x,j/rows,speed,seed);
        timing.push(start+.047*Math.sin(x*4.713+seed)+.029*x,duration,pace);
        if(k&&j){
          const n=base+j*(cols+1)+k;
          index.push(n-cols-2,n-cols-1,n,n-cols-2,n,n-1);
        }
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('strip',new T.Float32BufferAttribute(flags,4));
  geometry.setAttribute('timing',new T.Float32BufferAttribute(timing,3));
  geometry.setIndex(index);
  const material=new T.ShaderMaterial({
    uniforms:{time,emergence,home,bias,turn,arrival},
    transparent:true,side:T.DoubleSide,depthWrite:false,
    vertexShader:surface+`
      uniform float time,emergence,bias;
      uniform vec2 home;
      attribute vec4 strip;
      attribute vec3 timing;
      varying vec3 site,coord;
      varying vec2 life;
      void main(){
        float x=strip.x,u=strip.y,speed=strip.z,seed=strip.w;
        float low=position.y;
        float start=timing.x+.38*low*(.5+.5*turn*sign(-position.x));
        float age=emergence-start;
        if(age<-.17||age>.91){
          coord=vec3(.0);life=vec2(.0);site=vec3(.0);
          gl_Position=vec4(2.,2.,2.,1.);return;
        }
        float tail=start+timing.y;
        vec2 dir=normalize(position.xz);
        float vertical=1.-x*x;
        float born=mix(start,min(tail,max(start,emergence)),u);
        float flight=max(0.,emergence-born);
        float arc=sin(2.87*x+seed*.92);
        vec3 p=vec3(home.x+position.x-.4,.042,home.y+position.z-.935);
        vec3 v=vec3(dir.x,.0,dir.y);
        v*=speed*(low>.5?3.5:2.26)+.28*arc;
        if(low<.5){
          vec3 past=surgeAt(p,born-.026,time-flight-.026,bias,home);
          p=surgeAt(p,born,time-flight,bias,home);
          vec3 kick=(p-past)*38.46;
          v+=clamp(kick*vec3(.29,.446,.29),vec3(-1.,-3.1,-1.),vec3(1.,1.97,1.));
        }
        float rag=.31*sin(8.12*x+seed*7.)+.17*sin(16.1*x-seed*.8);
        v.x+=.74*turn+.196*rag;
        v.z+=.38*vertical;
        v.y+=timing.z*(.66+.34*vertical)+arc*.41+rag-u*.67;
        site=p+flight*(v-vec3(0.,flight*4.905,0.));
        site.y-=flight*.47*max(0.,-v.y);
        site.y+=.093*flight*sin(21.8*x+seed*9.);
        site.xz+=.19*flight*arc*vec2(-dir.y,dir.x);
        coord=vec3(x,u,seed);
        life=vec2(max(0.,age),flight);
        gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
      }
    `,
    fragmentShader:`
      varying vec3 site,coord;
      varying vec2 life;
      float salt(vec2 p){vec3 v=fract(p.xyx*.1298);v+=dot(v,v.yzx+56.67);return fract((v.x+v.y)*v.z);}
      float tide(vec2 p){
        vec2 f=fract(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return mix(mix(salt(i),salt(i+vec2(1.,0.)),f.x),
           mix(salt(i+vec2(0.,1.)),salt(i+1.),f.x),f.y);
      }
      void main(){
        float age=life.x,flight=life.y;
        float seed=coord.z;
        vec2 p=vec2(coord.x,coord.y);
        vec3 normal=cross(dFdx(site),dFdy(site));
        normal*=inversesqrt(.0000000001+dot(normal,normal));
        vec3 eye=normalize(cameraPosition-site);
        float rim=pow(1.-clamp(abs(dot(eye,normal)),0.,1.),1.91);
        vec2 q=vec2(7.461,1.79)*p+seed;
        float stripe=tide(q+vec2(flight*.24,-age*.77));
        float curl=tide(q*1.97+stripe*.39);
        float grit=tide(q*vec2(4.17,3.26)+.51*curl);
        float thinning=smoothstep(.027,.69,flight);
        float power=(1.-smoothstep(.51,1.,abs(p.x)))*smoothstep(.002,.148,age)*
          (1.-smoothstep(.148,.482,age))*smoothstep(.0,.14,site.y);
        float ligament=.42*stripe+.29*curl+.29*grit-thinning*.73;
        float edge=exp(-69.*p.y)*(1.-thinning);
        float land=smoothstep(.231,.53,ligament+edge*.12)*(1.-smoothstep(.39,.96,p.y-.14*grit));
        float bright=pow(max(0.,abs(dot(normal,normalize(vec3(.23,.37,.64))))),13.);
        vec3 blue=mix(vec3(.021,.151,.219),vec3(.39,.77,.81),.13+.76*rim);
        float foam=edge+.38*bright+.56*smoothstep(.57,.91,grit+.24*stripe);
        vec3 color=blue+mix(vec3(.21,.57,.58),vec3(1.,.79,.46),smoothstep(.03,.78,normal.x))*foam;
        gl_FragColor=vec4(color,power*land*(.27+.19*rim+.41*foam));
        #include <colorspace_fragment>
      }
    `
  });
  material.forceSinglePass=true;
  const spray=new T.Mesh(geometry,material);
  spray.visible=false;
  spray.frustumCulled=false;
  spray.renderOrder=-1.94;
  scene.add(spray);
  return spray;
}
