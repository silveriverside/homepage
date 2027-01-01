// 湖底近处的人家。一座屋子只留下一件还在等主人的东西。
// 用同一片水下的光和雾，远看先辨得出来屋顶的年代与用途。
import { Batch, V, TAU, random } from '../../lib/geometry.js';
import * as T from 'three';
const ink=0x263d55, iron=0x385567, elm=0x786664, sandstone=0xbea989, jade=0x438e8a;
const lichen=0x849677, glass=0x428393, gilt=0xc59e72, frost=0xa3c8bf, slate=0x395669;
const {sin,cos}=Math;
function island(b,w,x,y,z,size,turn,roll) {
  const q=new T.Quaternion().setFromEuler(new T.Euler(0,turn,roll,'YXZ'));
  const base=V(x,y,z);
  const p=(a,c,d)=>V(a,c,d).applyQuaternion(q).multiplyScalar(size).add(base);
  const plate=(tint,a,c,d,l,h,k,wall=b)=>wall.box(tint,...p(a,c,d).toArray(),l*size,h*size,k*size,roll,turn,.3);
  const line=(tint,a,c,r)=>b.beam(tint,a,c,r*size);
  const point=(tint,a,c,d,l,h,k)=>b.rock(tint,...p(a,c,d).toArray(),size*l,size*h,size*k,turn);
  function tube(tint,r1,r2,y1,y2,n=16,l=0,d=0){
    for(let j=0;j<n;j++){
      const side=(a,h,r)=>p(l+r*cos(a*TAU/n),h,d+r*sin(a*TAU/n));
      b.face(tint,side(j,y1,r1),side(j,y2,r2),side(j+1,y2,r2),side(j+1,y1,r1));
    }
  }
  function string(tint,n,pos,r){
    let a=pos(0);
    for(let j=1;j<=n;j++){
      const c=pos(j/n);
      line(tint,a,c,r);
      a=c;
    }
  }
  // 树根、断桩和悬垂的旧绳方向跟重力走，和屋面的倾角不同。
  const r=random(2047+Math.round(965*x));
  function skirt(radius,drop,tone=iron){
    const count=19;
    const edge=[];
    for(let j=0;j<count;j++){
      const a=j*TAU/count,rim=radius*(.87+.23*r());
      const u=cos(a)*rim,v=sin(a)*rim*.82,t=drop*(.65+r()*.55);
      const at=p(u*.62,-t*.53,v*.62);
      edge.push([p(u,.015,v),p(u*.91,-.25*t,v*.91),at,p(u*.18,-t,v*.18)]);
      if(j%2){
        const a=p(u,-.02,v),l=drop*(.62+r()*.87);
        string(j%3?ink:elm,5,f=>a.clone().add(V(f*.15*sin(6.8*f+a.z),-l*f,-.25*f).multiplyScalar(size)),.014);
      }
    }
    for(let j=0;j<count;j++)for(let k=0;k<3;k++){
      const a=edge[j],c=edge[(j+1)%count];
      b.face(k===0&&j%3?slate:k===1?tone:ink,a[k],c[k],c[k+1],a[k+1]);
    }
  }
  function tree(u,v,d,k,s=1){
    const limb=p(u,v,d),top=p(u+.15*s*k,v+.93*k,d-.13*k);
    line(ink,limb,top,.06*k);
    for(let i=0;i<9;i++){
      const j=i*2.4,angle=i/11;
      const tip=V().lerpVectors(limb,top,.2+angle);
      const a=u+k*((.27+cos(j)*(.54-.39*angle))*s);
      const c=v+k*(.61+.62*angle+.19*r()),e=d+.38*k*sin(j);
      line(ink,tip,p(a,c,e),(.021-.009*angle)*k);
      // 枝叶拆成团簇，尖端跳出几片，保留枝杈之间透进来的水光。
      const w=k*(.19+.16*r());
      for(let j=0;j<19;j++){
        const at=j*2.4,rad=w*Math.sqrt((j+.2)/19),v=a+rad*1.2*cos(at),g=e+rad*sin(at);
        const h=c+w*(.36*r()-.3*rad/w);
        const col=j<5?lichen:j%3?0x587d71:0x365c56;
        const d=w*(.28+.18*r());
        // 水里的叶子仍有深浅两面。
        const start=p(v-d,h,g);
        const crest=p(v-.23*d,h+d*.59,g+d*.13);
        const end=p(v+d,h+d*.2,g);
        b.face(col,start,p(v,h,g+d),end,crest);
        b.face(j%2?jade:0x41575c,start,crest,end,p(v,h-d*.26,g-d));
        if(j>11){
          const tip=p(v+rad*.62*cos(at),h+w*.25*r(),g+.57*rad*sin(at));
          const left=V().lerpVectors(crest,tip,.56).add(V(.031*k,-.031*k,.043*k));
          b.face(j%2?0x9e986a:0x70876a,crest,left,tip);
        }
      }
    }
  }
  return {p,plate,line,point,tube,string,skirt,tree,b,w};
}

function pagoda(b,w) {
  const {p,plate,point,tube,string,skirt,tree}=island(b,w,-1.92,-5.27,7.39,.879,-.1,.064);
  skirt(1.14,1.78);
  tube(iron,1.21,1.04,-.14,.12,8);
  tube(sandstone,1.07,1.05,.12,.19,8);
  for(let tier=0;tier<4;tier++){
    const radius=1.39-.193*tier,y=.74+tier*.635,R=radius*.48;
    const end=(j,r,h)=>p(r*cos(j*TAU/6),y+h,r*sin(j*TAU/6));
    tube(ink,R,R,y-.6,y+.19,6);
    tube(elm,R*1.16,R*1.16,y-.47,y-.37,6);
    for(let i=0;i<6;i++) {
      const at=(u,f)=>{
        const peak=tier===3?.91:.54;
        const arch=(.19*u**4-.048)*radius;
        const a=V().lerpVectors(end(i,radius,0),end(i+1,radius,0),u);
        a.lerp(end(0,0,0),1.-f);
        return a.add(end(0,0,peak*(1.-f)**1.96+arch*f+.216*(1.-f)+.19*radius*(1.-u)**4*f).sub(end(0,0,0)));
      };
      const lanes=tier===3?[1,.61,.35,.11]:[1,.7,.42];
      for(let k=0;k<4;k++) {
        const left=k*.25,right=left+.25;
        for(let j=1;j<lanes.length;j++){
          const a=lanes[j-1],d=lanes[j];
          b.face(k%2?0x447479:0x406b73,at(left,a),at(left,d),at(right,d),at(right,a));
        }
      }
      string(frost,4,u=>at(u,1),.018);
      string(0x87ada3,4,u=>at(0,1-u*(tier===3?.91:.58)),.024);
      const tip=at(0,1),tail=end(i,radius*1.05,.29);
      b.beam(gilt,tip,tail,.025);
      if(i===1||i===2){
        b.beam(gilt,tip,tip.clone().add(V(0,-.21,0)),.012);
        b.rock(gilt,tip.x,tip.y-.22,tip.z,.039,.068,.03);
      }
      b.beam(elm,end(i,R*1.14,-.58),end(i,R*1.14,.065),.062);
      if(i<3){
        for(let j=0;j<3;j++){
          const pane=(n,h)=>V().lerpVectors(end(i,R*1.048,h),end(i+1,R*1.048,h),n/3);
          const lo=j+.15,hi=j+.91;
          const batch=i===1&&(tier===2||tier===0&&j===0)?w:b;
          batch.face(batch===w?0x739497:glass,pane(lo,-.37),pane(hi,-.37),pane(hi,-.052),pane(lo,-.052));
        }
      }
    }
  }
  tube(iron,.16,.01,3.51,4.47,8);
  for(let j=0;j<4;j++)point(gilt,0,3.68+.124*j,0,.134-j*.014,.072,.13-j*.012);
  tree(-.81,.11,.31,.95,-1);
  for(let j=0;j<8;j++)plate(slate,.22,.153-.073*j,.81+.086*j,.73,.084,.16);
}

function wharf(b,w){
  const {p,line,plate,string,tree}=island(b,w,-.69,-5.91,11.05,.74,-.27,.044);
  for(let i=0;i<9;i++)plate(i%2?elm:sandstone,0,0,1.18-.256*i,2.62,.114,.236);
  for(const h of [-.92,.86])for(const x of [-1,0,1]){
    line(ink,p(x,-1.24-.16*h,h),p(x,.11,h),.068);
    if(x<1)line(elm,p(x,-1.01,h),p(x+1,-.09,h),.041);
  }
  plate(elm,-.19,.53,-.15,1.63,1.07,1.24);
  plate(ink,.14,.52,.49,.48,.96,.04);
  for(let j=0;j<4;j++){
    const tint=j===2?0x85a39a:glass;
    plate(tint,-.84+j*.15,.64,.513,.121,.47,.023,j===2?w:b);
  }
  for(const side of [-1,1]){
    b.face(sandstone,p(-1,1.03,.65*side-.16),p(.63,1.03,.65*side-.16),p(-.18,1.85,.65*side-.16));
    for(let j=0;j<9;j++){
      const a=(t,z)=>p(-.18+side*t*.126,1.86-.1*t+.045*sin(t*.65),z);
      b.face(j%2?iron:slate,a(j,.766),a(j+1,.766),a(j+1,-1.012),a(j,-1.012));
      line(frost,a(j,.766),a(j+1,.766),.027);
    }
  }
  tree(-1.1,.03,-.66,.77,-1);
  // 竹梢被压弯，四角吊着一方网。
  line(elm,p(.98,.02,.61),p(.98,1.87,.61),.05);
  const crown=p(1.81,1.81,.98);
  line(sandstone,p(.46,1.02,.36),crown,.046);
  const net=(i,j)=>p(1.8+.68*i,.055+.29*(i*i+j*j)+.22*i,.94+.61*j);
  for(const i of [-1,1])for(const j of [-1,1]){
    const tip=net(i,j);
    const mid=tip.clone().lerp(crown,.7).add(V(.146*i,.16,.04*j));
    line(frost,crown,mid,.016);line(sandstone,mid,tip,.016);
  }
  for(let j=-3;j<=3;j++){
    string(j%3?iron:lichen,5,t=>net(t*2-1,j/3),.0125);
    string(j%3?iron:lichen,5,t=>net(j/3,t*2-1),.0125);
  }
  for(let j=0;j<5;j++)plate(slate,-.54,-.13-j*.11,1.31+.14*j,.63,.1,.27);
}

// 平台上有高出屋顶的树和一座细长的晾衣架。
function promenade(b,w){
  const {p,plate,line,skirt,tree,string}=island(b,w,6.55,-5.77,11.24,.73,.32,-.05);
  skirt(1.38,1.58);
  for(const x of [-.73,.47])for(const z of [-.44,.44])plate(iron,x,.32,z,.15,.78,.12);
  plate(ink,-.21,.36,-.32,.92,.72,.46);
  for(let j=0;j<3;j++){
    const h=.56+j*.676,x=j===2?-.42:j===1?.38:0,span=j===2?1.34:2.04;
    plate(ink,x,h+.3,-.14,span,.59,1.16);
    const r=span*.5;
    const spanAt=t=>p(x+r*t,h,.591);
    for(let i=-3;i<=3;i++){
      plate(i===-1?jade:glass,x+span*i*.13,h+.32,.467,span*.117,.41,.022,i===1&&j===1?w:b);
      line(iron,spanAt(i*.31),spanAt(i*.31).add(V(0,.239,0)),.011);
    }
    line(frost,p(x-r,h+.23,.591),p(x+r,h+.23,.591),.014);
    plate(frost,x,h,0,span+.49,.068,1.79);
    plate(slate,x,h-.067,0,span+.445,.075,1.71);
    plate(sandstone,x-.86*r,h+.26,.516,.091,.59,.1);
    if(j===2)plate(frost,x,h+.62,-.11,span+.2,.078,1.406);
    else plate(iron,x-.61,h+.48,-.66,.21,1.17,.27);
  }
  for(let j=0;j<7;j++)plate(slate,-.56,.51-j*.096,1+.112*j,.72,.074,.13);
  tree(1.12,1.27,-.41,.97,1);
  for(const i of [-1,1])line(elm,p(-.44+i*.55,2.49,.26),p(-.44+i*.55,3.11,.26),.014);
  string(frost,6,u=>p(-.99+1.1*u,3.11-.07*sin(u*Math.PI),.26),.0083);
  for(const [u,v,c]of [[-.81,.24,frost],[-.54,.34,0xa47173],[-.16,.17,sandstone]]){
    b.face(c,p(u,3.04,.26),p(u+.171,3.04,.26),p(u+.26,3.04-v,.267),p(u+.12,3.04-v,.275));
  }
}

function orrery(b,w){
  const {p,tube,line,skirt,tree,string,point}=island(b,w,9.02,-4.95,3.77,1.05,-.22,-.109);
  skirt(1.46,1.93);
  tube(slate,1.46,1.24,-.1,.41,20);
  tube(ink,.83,.91,.31,1.36,20);
  for(const y of [.31,1.29]){
    tube(sandstone,1.29,1.29,y,y+.087,20);
    tube(iron,1.29,.92,y+.095,y+.095,20);
  }
  for(let i=0;i<20;i++){
    const at=(t,r,h)=>p(cos(t*TAU/20)*r,h,sin(t*TAU/20)*r);
    line(i%3?sandstone:frost,at(i,1.076,.29),at(i,1.076,1.39),.044);
    line(gilt,at(i,1.076,.33),at(i,1.076,.51),.068);
    string(gilt,6,f=>at(i+f,1.078,1.131+.14*sin(Math.PI*f)),.029);
    if(i%2)w.face(0x547783,at(i,.935,.56),at(i+.61,.935,.56),at(i+.61,.935,1.056),at(i,.935,1.056));
  }
  // 穹顶上留着倾斜的黄道圈和垂直穿过它的星盘。
  for(let j=0;j<12;j++){
    const at=(a,t)=>p(1.1*cos(a*TAU/12)*cos(t),1.37+.93*sin(t),1.1*sin(a*TAU/12)*cos(t));
    for(let k=0;k<7;k++){
      const a=k*.217,d=(k+1)*.217;
      b.face(j%3?jade:0x599389,at(j,a),at(j,d),at(j+1,d),at(j+1,a));
      line(gilt,at(j,a),at(j,d),.021);
    }
  }
  tube(iron,.21,.143,2.21,2.49,10);
  const star=p(0,2.81,0);
  const orbit=(j,t)=>p(j===1?.41*cos(t)+.51*sin(t):1.03*cos(t),2.81+(j===1?.644*sin(t):j===0?.741*sin(t):.35*cos(t)-.21*sin(t)),(j===1?.55*cos(t)-.14*sin(t):j===0?-.16*sin(t):.99*sin(t)));
  for(let j=0;j<3;j++)string(j?0x81aea3:gilt,28,t=>orbit(j,t*TAU),.027);
  for(const sign of [-1,1]){
    line(sandstone,p(sign*.67,1.95,0),star,.038);
    line(gilt,star,p(.39*sign,2.81+sign*.97,.14*sign),.026);
  }
  point(sandstone,0,2.81,0,.124,.121,.118);
  tree(-1.17,.27,.38,.68,-1);
}

function mill(b,w){
  const {p,plate,line,string,tree,skirt,tube}=island(b,w,3.38,-6.16,12.17,.81,-.21,-.042);
  skirt(1.32,1.11);
  plate(iron,-.16,.18,0,2.19,.41,1.66);
  for(let j=0;j<2;j++){
    const h=j===0?1.64:1.04,cx=j===0?-.49:.53;
    plate(j===0?sandstone:elm,cx,h*.5+.18,-.1,1.11,h,1.14);
    for(let k=-1;k<=1;k++)plate(k===0?glass:ink,cx+k*.28,h-.14,.509,.184,.45,.029);
    for(const i of [-1,1]){
      const ridge=p(cx,h+.844,.72),tip=p(cx+i*.771,h+.1,.72);
      b.face(iron,ridge,tip,p(cx+i*.771,h+.1,-.892),p(cx,h+.844,-.892));
      b.face(elm,p(cx,h+.844,.51),p(cx+i*.666,h+.14,.51),p(cx,h+.14,.51));
      line(frost,ridge,tip,.04);
      for(let m=0;m<6;m++)line(slate,p(cx,h+.844,.71-m*.24),p(cx+i*.746,h+.13,.71-m*.24),.025);
    }
  }
  tube(iron,.17,.107,1.81,3.07,8,-.84,-.56);
  tube(gilt,.157,.157,2.82,2.97,8,-.84,-.56);
  tree(-1.17,.25,.12,.93,-1);
  plate(elm,-.409,.69,.492,.799,.686,.08);
  for(let j=0;j<9;j++)plate(j%2?elm:ink,-.76+j*.089,.66,.549,.071,.65,.043);
  for(let j=0;j<3;j++)plate(elm,-.46,.297+j*.746,.575,1.09,.091,.072);
  for(let j=0;j<2;j++)plate(iron,-.836+j*.814,.956,.55,.062,1.93,.086);
  line(sandstone,p(-.733,.341,.581),p(-.088,.927,.581),.031);
  plate(gilt,-.561,.65,.616,.08,.081,.041);
  const unit=.808;
  const at=(t,r,z)=>p(.59+r*unit*cos(t),.56+r*unit*sin(t),z);
  for(const z of [.76,1.19]){
    for(const r of [.889,1.])string(z===1.19?gilt:slate,32,t=>at(t*TAU,r,z),.038);
    for(let i=0;i<20;i++){
      const t=i*TAU/20;
      if(i%2)line(elm,at(t,0,z),at(t,1.01,z),.041);
      if(z<1)b.face(i%2?elm:iron,at(t,.89,z),at(t,1.13,z),at(t,1.13,1.19),at(t,.89,1.19));
    }
  }
  line(iron,at(0,0,.45),at(0,0,1.37),.14);
  line(gilt,at(0,0,1.12),at(0,0,1.421),.095);
  for(let j=0;j<5;j++)plate(j%2?slate:elm,-.68,.31-j*.109,1+j*.21,.75,.099,.22);
}

function terraces(b,w){
  const {p,plate,line,skirt,tree,tube,point}=island(b,w,10.79,-6.47,11.34,1.13,-.52,.079);
  skirt(2.041,2.46,elm);
  for(const [x,y,z,l,c]of [[.4,1.6,-.61,1.4,elm],[-1,1.37,-.46,1.3,sandstone],[-.67,.82,.71,1.34,slate],[.65,1.14,.66,1.12,sandstone],[1.56,.79,.077,.72,elm]]){
    plate(c,x,y*.5,z,l,y,1.19);
    plate(iron,x,y-.025,z,l+.119,.1,1.27);
    for(const j of [-1,0,1]){
      plate(j?ink:glass,x+j*l*.25,y-.35,z+.601,.131,.255,.031);
      plate(slate,x+j*l*.25,y+.041,z+.571,.176,.18,.121);
    }
    if(y>1.23){
      tube(frost,.43,.37,y,y+.35,12,x,z);
      tube(jade,.38,.19,y+.35,y+.58,12,x,z);
      tube(jade,.19,.012,y+.58,y+.661,12,x,z);
      line(gilt,p(x,y+.48,z),p(x,y+.83,z),.028);
    }
  }
  for(const [x,z,h]of [[-.063,.21,3.89],[1.43,-.31,2.61]]){
    tube(sandstone,.25,.148,.74,h,8,x,z);
    for(const j of [.53,.81]){
      tube(gilt,.22,.33,h*j,h*j+.15,8,x,z);
      tube(iron,.334,.33,h*j+.153,h*j+.217,8,x,z);
    }
    tube(jade,.21,.03,h-.17,h+.41,8,x,z);
    point(gilt,x,h+.4,z,.06,.086,.066);
  }
  tree(-1.49,.61,.35,1.37,-1);
  for(let j=0;j<7;j++)plate(slate,.014,.44-j*.081,1.111+j*.121,.482,.1,.166);
}

export function archipelago(){
  // 细杆按四面做，整片人家合成两个批次。竖屏也保留提网和水车的辐条。
  const b=new Batch(true),w=new Batch(true);
  pagoda(b,w);
  wharf(b,w);
  mill(b,w);
  orrery(b,w);
  promenade(b,w);
  terraces(b,w);
  return {b,w};
}
