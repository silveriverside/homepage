// 桌面之上。按秒求圆柱的高度和朝向，手指拿住时可在任一瞬间停住。
// 抛出段是重力下的自由飞行，碰撞和倒向哪一面受编排，末段是有意拉长的立转。
const {sin,cos,abs,PI,min,max,pow}=Math;
const turn=2*PI;
const clamp=x=>min(1,max(0,x));
const ease=x=>clamp(x)**2*(3-2*clamp(x));
export const tableY=1.028;
export const mainRadius=.39;
export const halfWidth=.028;
export const startTurn=1.68;
export const endTurn=6.38;
export const spinAt=t=>6.14*t+.17*sin(3.13*t);
const tiltAt=t=>PI*.5+.197*sin(8.2*t+.58*sin(t*5.1));
const rSide=.228;
const duration=1.02;
// 显式列出碰撞时刻，防止快进或屏幕帧率不同导致落币声提早。
const hops=[0,.216,.344,.418,.462];
const taps=[.29,.552,.743,.87,.949,.995];
const first=[.823,.984,1.122];
const pop=[.116,.13,.198];
const strikes=[];
for(let i=0;i<3;i++){
  for(const [k,h] of hops.entries())strikes.push([first[i]+h,i,k]);
}
export const impacts=strikes.sort((a,b)=>a[0]-b[0]);
export const ticks=taps;

function support(r,a){
  return r*abs(sin(a))+halfWidth*abs(cos(a));
}

function hop(t) {
  for(let i=1;i<hops.length;i++){
    if(t<hops[i])return 4.905*max(0,t-hops[i-1])*(hops[i]-t);
  }
  return 0;
}

// 越接近桌面，接触点绕一圈的时间越短。币面随进动反向自转，
// 抵消几乎躺平时的滑动，同时保留读者按下时的朝向。
function settle(t,start,tilt,flip,head){
  const u=clamp(t/duration);
  const end=flip*PI;
  const a=1-u;
  const q=1-pow(a,.53);
  const precession=turn*(.37*u+2.83*q*q);
  const rest=(flip?PI:0)+head;
  const yaw=start+precession;
  const toward=rest-start-turn*Math.round((rest-start)/turn);
  const roll=end+(tilt-end)*a**1.72*(1+.108*sin(q*turn*5.3));
  const drift=(1-abs(cos(roll)))**1.35;
  const twist=(flip?-1:1)*(toward*ease(u*1.25)-precession*(1-drift));
  return {roll,yaw,twist};
}

export function orientation(t,index,flip,stop=null){
  const s=index-1;
  const r=s?rSide:mainRadius;
  const elapsed=t-first[index];
  const flight=first[index]-pop[index];
  const u=clamp(1+elapsed/flight);
  const drift=ease((elapsed+.06)/.72);
  const yaw0=spinAt(first[index]);
  const tilt0=s?PI*.5:tiltAt(first[index]);
  let pose;
  if(elapsed<0){
    const roll=tilt0+(index===0?-1:1)*turn*2*(u-1);
    const yaw=s?yaw0-(1-u)*1.84:spinAt(t);
    pose={roll,yaw,twist:0};
  } else if(s){
    pose=settle(elapsed*1.16,yaw0,tilt0,flip,s*.45);
  } else if(stop&&t>=stop.time) {
    pose=settle(t-stop.time,stop.spin,tiltAt(stop.time),Number(stop.side>0),-.049);
  } else {
    pose={roll:tiltAt(t),yaw:spinAt(t),twist:0};
  }
  const {roll,yaw}=pose;
  const up=support(r,roll);
  // c 为最靠近桌面的点与中轴的水平距离。平躺时逐步让整个币面承重。
  const c=(r*cos(roll)*Math.sign(sin(roll))-
    halfWidth*Math.tanh(17*cos(roll))*sin(roll))*ease(abs(sin(roll))/.26);
  const balance=(s ? .21 : .42)*ease(elapsed/.213);
  const fall=s?elapsed*1.16:stop?t-stop.time:-1;
  const decay=ease((fall-.03)/duration);
  const dx=-c*sin(yaw)*balance,dz=-c*cos(yaw)*balance;
  const x=s*(.683+.097*u+.032*drift)+dx*(1-decay*.47);
  const z=.5+abs(s)*(.207-.113*u+.04*drift)+dz*(1-decay*.47);
  const fly=support(r,tilt0)+4.905*flight*flight*u*(1-u);
  const h=elapsed<0?max(up,fly):up+hop(elapsed);
  return {...pose,x,z,h,c,r,clearance:h-up,flat:abs(cos(roll)),locked:fall>=duration};
}
