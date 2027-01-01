// 一扇小窗看完整座屋。相邻的格子借不同方向看，隔几格又绕回来。
// 取景只在入梦以后发生，主线的种子、湖面时间和门窗都不挪动。
import * as T from 'three';
import { V, smooth } from '../../lib/geometry.js';

export const lens=31.73;
export const releaseEye=35.97;
export const wakeAt=38.72;

export function album(ctx,glass,lake){
  const n=ctx.quality.detail?176:304;
  const plate=new T.WebGLRenderTarget(n*4,n*3);
  const mirror=new T.WebGLRenderTarget(n,n);
  const eye=new T.PerspectiveCamera(41.1,1,.19,310);
  eye.layers.set(1);
  let frame=0;
  function pose(i){
    // 中间一眼近似来路。左侧、屋后、低处和屋脊上方各停在不同高度。
    const theta=[.084,.54,-.71,1.32,-1.26,2.51,-.397,1.81,-2.49,.33,-1.82,3.04][i];
    const pitch=[.316,.61,.127,.26,.579,.354,.748,.831,.189,.093,.371,.573][i];
    const H=25.35+.914*Math.sin(i*3.71);
    const d=H*.5/Math.tan(eye.fov*Math.PI/360);
    const aim=V(4.73,5.746,-.541);
    eye.position.copy(aim).add(V(Math.sin(theta)*Math.cos(pitch),Math.sin(pitch),Math.cos(theta)*Math.cos(pitch)).multiplyScalar(d));
    eye.lookAt(aim);
    eye.updateMatrixWorld(true);
    plate.viewport.set((i%4)*n,Math.floor(i/4)*n,n,n);
    plate.scissor.copy(plate.viewport);
    plate.scissorTest=true;
    lake.portrait(eye,plate,mirror);
  }
  function expose(all){
    if(frame>=12)return;
    do {pose(frame++);} while(all&&frame<12);
    if(frame===12){
      mirror.dispose();
      glass.u.u_album.value=plate.texture;
    }
  }
  return {expose,dispose(){mirror.dispose();plate.dispose();},get count(){return frame;}};
}

export const lattice=`
vec4 cell(vec2 p){
  vec2 w=vec2(1.7320508,1.);
  vec2 u=mod(p+.5*w,w)-.5*w;
  vec2 v=mod(p,w)-.5*w;
  vec2 f=dot(u,u)<dot(v,v)?u:v;
  return vec4(f,p-f);
}
float hex(vec2 v){
  vec2 k=abs(v);return max(k.y,dot(k,vec2(.8660254,.5)));
}
uniform sampler2D u_album;
uniform vec2 u_unfold;
uniform vec2 u_size;
vec4 windowOnScreen(){
  vec2 p=(gl_FragCoord.xy-u_size*.5)/u_size.y;
  p*=1.48*max(1.,.761*u_size.y/u_size.x);
  float bend=1.-u_unfold.y;
  float mag=mix(3.04,1.,u_unfold.y);
  vec4 q=cell(p.yx*(1.+bend*.214*dot(p,p))*mag/.333);
  return q.yxwz;
}
vec3 memory(vec2 lens, vec2 origin, float gloss){
  // 斜行编号。四周不同的房间留在同一个小切面上，不把整张画平铺再切碎。
  float row=floor(origin.y*1.15470054+.5);
  float col=floor(origin.x-.5*mod(row,2.)+.5);
  float id=mod(4.*row+col,12.);
  vec2 shift=vec2(mod(id,4.),floor(id/4.));
  float edge=hex(lens.yx);
  float roi=clamp(edge*2.,0.,1.);
  vec2 uv=clamp(.5+lens*(.952+.133*dot(lens,lens)),.009,.991);
  vec3 c=texture(u_album,(uv+shift)/vec2(4.,3.)).rgb;
  float shiftCold=sin(4.473*id);
  float ratio=.16+.049*cos(id*2.67);
  vec3 sky=vec3(.014,.07,.074)*(.65+.35*shiftCold);
  vec3 dusk=vec3(.117,.038,.014);
  vec3 veils=mix(sky,dusk,.5+.5*shiftCold);
  c=c*vec3(.958-.18*shiftCold,1.208,1.563+.564*shiftCold)+veils*.102;
  c+=vec3(.007,.024,.021)*(.4+.6*gloss);
  c*=1.-.794*smoothstep(.66,1.03,roi);
  float rim=smoothstep(.951,.983,roi)*(1.-smoothstep(.976,1.,roi));
  float ray=clamp(.57+.52*lens.y-.54*lens.x,0.,1.);
  c+=mix(vec3(.029,.266,.188),vec3(.684,.366,.126),gloss)*rim*ray*.61;
  c+=vec3(.42,.594,.418)*exp(-48.*dot(lens-vec2(-.19,.33),lens-vec2(-.19,.33)))*ratio;
  c+=vec3(.634,.411,.184)*.068*pow(ray,6.);
  return c;
}`;

// 镜头穿过复眼以后，保留刚才每一格的来处，六棱面从同一个顶点阵列逐渐弯下去。
// 顶点的圆盘参数来自瓦片本身，最后形成真正有厚度的上下表面和边缘。
export const tessera=`
out vec2 glassUV,glassId;
void meet(inout vec3 wp,vec2 uv,float side,vec2 ab,float crystal,float layer){
  // 错位的原件格距为 .26/.36。先消掉随机错位，再在折回屋面时还给它。
  float row=floor(ab.y/.26+.5);
  float col=floor(ab.x/.36-.5*mod(row,2.)+.5);
  vec2 id=vec2(col+.5*mod(row,2.),.8660254*row);
  vec2 v=abs(uv);
  float k=max(v.x,.5*v.x+.8660254*v.y);
  // 瓦面的两条局部轴都朝着画面负方向。六棱面的绕序也要相同，否则中途会折成一点。
  vec2 lens=-uv*.514*length(uv)/max(.00001,k);
  glassId=id;
  glassUV=lens;
  vec3 cap=vec3(.333*(id+lens),.009*(1.-dot(uv,uv))+.003*side-.308*layer);
  wp=mix(wp,cap,crystal);
}`;

// 用上一帧真正的成像平面找出按住的那一格。放大之后即使手指没挪，
// 画面中心也已经移过来了，不能再根据此刻手指的位置二次选取。
export function inspect(glass,hand,selected){
  const ray=new T.Raycaster();
  ray.setFromCamera(hand,glass.camera);
  const hit=ray.ray.intersectPlane(new T.Plane(V(0,0,1),-.012),V());
  if(!hit)return;
  const x=hit.x/.333,y=hit.y/.333;
  let best=Infinity;
  const mid=Math.round(y/.8660254);
  for(let r=mid-1;r<=mid+1;r++){
    const off=(r&1)*.5;
    const cx=Math.round(x-off)+off,cy=.8660254*r;
    const d=(cx-x)**2+(cy-y)**2;
    if(d<best){best=d;selected.set(cx*.333,cy*.333,.012);}
  }
}

export function aperture(glass,t,now,aspect,hand,zoom,selected){
  const v=smooth(releaseEye-.433,wakeAt-.433,t);
  const expand=smooth(lens+.071,lens+1.442,t);
  const w=T.MathUtils.lerp(1.48,1.04,expand);
  const h=Math.max(1.,.761/aspect);
  const span=T.MathUtils.lerp(w*h,2.66,v)*T.MathUtils.lerp(1.,.49,zoom);
  const follow=smooth(lens,lens+1.402,t)*(1.-v);
  const x=T.MathUtils.lerp(follow*.136*hand.x*aspect,selected.x,zoom);
  const y=T.MathUtils.lerp(follow*.136*hand.y,selected.y,zoom);
  glass.focus(1.81+.72*now,{
    x,y,yaw:hand.x*.093*v,pitch:T.MathUtils.lerp(1.57074,1.318,v),
    dist:span/(2.*Math.tan(35.*Math.PI/360)),tile:1,px:hand.x,py:hand.y,ripple:100
  });
  glass.u.u_crystal.value=1.-v;
}
