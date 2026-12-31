// 窗内的第一眼。以原来那扇窗为局部原点，小屋里的墙、书架、台灯和纸页有真实厚度。
// 把灯的距离、缝隙的暗部和纹理写进材质，不给整座建筑再加一轮点光源。
import * as T from 'three';
import { turned } from '../a1-flower/sill.js';
import { Batch, V, lamp, random, smooth, TAU } from '../../lib/geometry.js';

const origin = V(-.22, -.127, -.86);
const cover = 0x5f3030, brass = 0xb48142;
const paper = 0xf7dfb1, timber = 0x81492d, seam = 0x3e2826, walnut = 0x573126;
const bindings = [0x435562,0x22494c,0x73673a,0xa45632,0x75323a,0x7e4b2c,0x534451,0x956b3b];

function aged() {
  const material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 surface, facet;\n' + shader.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      surface = position;
      facet = normal;
    `);
    shader.fragmentShader = `
      varying vec3 surface, facet;
      float fibre(vec2 p) {
        vec2 cell = floor(p);
        vec3 v = fract(cell.xyx * vec3(.171,.317,.129));
        v += dot(v, v.xzy + 21.1);
        return fract(v.x * (v.y + v.z));
      }
      float stain(vec2 p) {
        vec2 a = floor(p), f = smoothstep(0.,1.,fract(p));
        return mix(mix(fibre(a),fibre(a+vec2(1.,0.)),f.x),
                   mix(fibre(a+vec2(0.,1.)),fibre(a+1.),f.x),f.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 light = vec3(-.22,-.127,-.86) - surface;
      vec3 dir = normalize(light);
      float beam = max(0.,dot(dir,normalize(facet)));
      float warmth = (.43 + .72 * beam) / (.24 + 3.3 * dot(light,light));
      float rim = smoothstep(-.42,-.13,surface.y) * (1. - smoothstep(.0,.52,surface.y));
      float grain = stain((surface.xy + surface.z*vec2(.73,.19))*vec2(17.,103.));
      float bristle = stain((surface.yz + surface.x*vec2(.23,.41))*vec2(394.,78.));
      float bounced = .55 + .45 * max(0.,facet.y);
      vec3 shadow = vec3(.23, .21, .28) * bounced;
      vec3 gold = vec3(1., .62, .31) * warmth * (.73 + .26 * rim);
      float desk = smoothstep(-.042,-.003, -abs(surface.y+.41));
      vec2 bookGap = max(vec2(0.),abs(surface.xz - vec2(.24,-.916)) - vec2(.134,.09));
      float books = exp(-dot(bookGap,bookGap)*420.);
      float base = max(0.,length(surface.xz-vec2(-.22,-.86))-.053);
      float lampFoot = exp(-base*base*760.);
      float wall = 1.-smoothstep(-1.67,-1.28,surface.z);
      vec2 penVec = vec2(.192,-.038);
      vec2 nib=surface.xz-vec2(-.135,-.73);
      float nearPen=length(nib-penVec*clamp(dot(nib,penVec)/dot(penVec,penVec),0.,1.));
      float quill=exp(-nearPen*nearPen*5700.);
      float jar=max(0.,length((surface.xz-vec2(-.05,-.845))*vec2(.85,1.))-.024);
      float bottle=exp(-jar*jar*3900.);
      float contact = 1. - desk * max(max(books,lampFoot),max(quill,bottle)) * .79 - wall * .23;
      float dark = smoothstep(.03,.39,length(surface.xz - vec2(-.22,-.86)));
      diffuseColor.rgb *= (shadow + gold) * (.79 + .21 * grain + .19 * bristle) * max(.12,contact);
      // 层板的投影贴着每一层书背落下，桌面的木纹沿着木板走。
      float row=fract((surface.y+.582)/.21);
      float under=1.-smoothstep(.39,1.,row);
      float goldLine=pow(max(0.,dot(normalize(facet),vec3(.42,.36,.82))),9.);
      float join=1.-smoothstep(.003,.066,abs(surface.y+.409));
      float bookCover=1.-smoothstep(.095,.172,abs(surface.x-.226));
      vec2 axis=vec2(surface.x*18.,surface.z*134.);
      float oak=stain(axis+vec2(0.,1.7*stain(axis*.37)));
      diffuseColor.rgb *= mix(1.,.57+.43*under,wall);
      diffuseColor.rgb *= 1.-.23*dark;
      diffuseColor.rgb *= mix(1.,.75+.34*oak,desk);
      diffuseColor.rgb *= 1.-.29*join*bookCover*max(0.,-surface.z-.39);
      vec3 lacquer=surface-vec3(-.056,-.384,-.847);
      float glass=1.-smoothstep(.027,.039,length(lacquer.xz));
      glass *= smoothstep(-.41,-.401,surface.y) * (1.-smoothstep(-.367,-.361,surface.y));
      diffuseColor.rgb+=vec3(.12,.095,.06)*glass*pow(max(dot(facet,normalize(vec3(-.4,.05,1.))),0.),24.);
      if (surface.y > .42) {
        float sky = smoothstep(.42,.61,surface.y)*smoothstep(-1.62,.08,surface.z);
        float shaft = 1. - smoothstep(.14,.62,abs(surface.x+.39*surface.z));
        float panel = .54 + .38*oak + .29*grain;
        diffuseColor.rgb += sky*panel*vec3(.016,.027,.048)*(.33 + .67*shaft);
        diffuseColor.rgb *= 1.-.23*smoothstep(.31,.61,surface.y)*wall;
      }
      diffuseColor.rgb += goldLine*vec3(.04,.015,.006)*(.12+.88*grain);
      diffuseColor.rgb += vec3(.007, .006, .012) * (1. - smoothstep(-1.6,-.3,surface.z));
    `);
  };
  return material;
}

function furnish(room, map, lite) {
  const objects = new Batch(lite), light = new Batch(), rng = random(27049);
  const trim = (a,b,w,c=brass) => objects.beam(c,a,b,w);
  // 书脊、纸页、压线和高低不同的套书。凹进书架的暗面不与正面共享亮度。
  for (let j = 0; j < 3; j++) {
    const x = (j-1)*.723;
    objects.box(seam,x,.006,-1.645,.705,1.25,.062);
    for (const s of [-1,1]) objects.box(timber,x+s*.354,.012,-1.552,.034,1.31,.226);
    for (let row=0;row<6;row++) {
      const y = -.582 + .21*row;
      objects.box(timber,x,y,-1.539,.699,.027,.225);
      objects.box(0xbb7a38,x,y+.008,-1.424,.696,.004,.004);
      let u = -.332;
      let tint = bindings[0];
      while (u<.29) {
        const width = .018 + .035 * rng(), height = .114 + .06*rng(), z=-1.47-.038*rng();
        if (rng()>.36) tint=bindings[Math.floor(rng()*bindings.length)];
        const xx=x+u+width*.5, tilt=rng()>.93 ? -.09 : 0;
        objects.box(tint,xx,y+.014+height*.5,z,width,height,.108,tilt,0,.45);
        objects.box(0xcab185,xx,y+.014+height,z,width*.79,.004,.103,tilt);
        if (!tilt && rng()>.27) {
          objects.box(0xe4b26e,xx,y+height-.012,z+.055,width*.84,.003,.002);
          objects.box(0xd9a259,xx,y+.032,z+.055,width*.84,.002,.002);
          if (rng()>.46) objects.box(0xb38756,xx,y+height-.036,z+.055,width*.44,.013,.002);
        }
        u+=width+.002;
      }
    }
  }
  // 书架上缘与屋顶之间有一小段退台，承接窗外的冷光。能看见梁底，也能看见屋内的纵深。
  for (let j=0; j<3; j++) {
    const x=(j-1)*.723;
    objects.box(walnut,x,.666,-1.504,.726,.049,.312);
    objects.box(timber,x,.671,-1.344,.729,.016,.013);
    objects.box(brass,x,.649,-1.358,.688,.003,.027);
    for (let k=0;k<11;k++) objects.box(0x7e4926,x+.0602*(k-5),.634,-1.4,.032,.018,.057);
  }
  for (let j=0;j<13;j++) {
    const x=.174*(j-6);
    objects.box(j%3===0?0x715041:0x7b5642,x,.632,-.653,.17,.026,1.27);
    if(!lite) objects.box(0x90563a,x-.072,.617,-.653,.004,.006,1.26);
  }
  for (const z of [-.209,-.804,-1.263]) {
    objects.box(walnut,0,.602,z,2.29,.074,.07);
    objects.box(timber,0,.563,z,2.24,.01,.074);
    objects.box(0xcc8741,0,.566,z+.038,2.24,.006,.005);
    for (let k=-3;k<=3;k++) {
      objects.box(0x7c4532,k*.349,.593,z,.06,.081,.081);
      objects.box(brass,k*.349,.554,z,.034,.008,.036);
    }
  }
  // 梯子、横梁和窗台后的一张长桌。
  for (const sign of [-1,1]) {
    const x=.554+sign*.097;
    trim(V(x,-.77,-1.021), V(x,.567,-1.382),.017,walnut);
    objects.box(walnut,sign*.71,.564,-.792,.058,.11,1.53);
  }
  for(let i=0;i<10;i++) trim(V(.454,-.69+.13*i,-1.043-.035*i),V(.654,-.69+.13*i,-1.043-.035*i),.013,timber);
  objects.box(timber,-.13,-.444,-.942,1.61,.068,.474);
  for (let k=0;k<2;k++) objects.box(k ? 0x5c3427 : brass,-.13,-.437-k*.017,-.702,1.604,.005,.007);
  for (const side of [-1,1]) {
    objects.box(0x784b29,side*.937,-.14,-1.228,.14,.885,.17);
    objects.box(0x53251e,side*.937,.223,-1.16,.16,.045,.186);
  }
  for (const side of [-1,1]) objects.box(walnut,-.13+.747*side,-.65,-.902,.058,.344,.067);
  for (let j=0;j<4;j++) {
    const x=.225+.017*rng(), z=-.931+rng()*.041, y=-.383+j*.046;
    objects.box(paper,x,y,z,.25,.032,.172);
    for (const side of [-1,1]) objects.box(bindings[j],x,y+.018*side,z,.259,.005,.176);
    objects.box(bindings[j],x,y,z+.09,.259,.035,.012);
    for(const s of [-1,1]) {
      for (let k = 0; k < 2; k++) objects.box(brass, x+s*(.103+k*.007), y,z+.097, .0023,.028,.001);
      objects.box(0xc18443,x,y+s*.013,z+.097,.197,.001,.001);
    }
    objects.box(j%2 ? 0x813824 : 0x253a40,x-.026,y,z+.098,.105,.023,.002);
    for (let k=0;k<3;k++) objects.rock(brass,x+.02*k-.041,y,z+.1,.003,.004,.001,j);
  }

  // 一盏深绿玻璃罩的小台灯。内沿在黄铜灯芯前挡掉一圈光。
  const x=origin.x, z=origin.z;
  const loop = (h,r,i) => V(x+Math.sin(i*TAU/36)*r, h, z+Math.cos(i*TAU/36)*r);
  const lampBase=V(x,0,z), patina=0x734424, rim=0xf1bc71;
  turned(objects,lampBase,[
    [-.41,.071],[-.406,.076,walnut],[-.403,.076,brass],[-.397,.074,patina],
    [-.394,.072,walnut],[-.39,.068,brass],[-.389,.064,rim],[-.389,.059,patina],
    [-.386,.055,0x305551],[-.384,.049,0x356a5a],[-.382,.046,brass],[-.382,.041,rim],
    [-.381,.034,walnut],[-.374,.026,brass],[-.369,.023,patina],[-.365,.021,rim],
    [-.36,.019,0xb98541],[-.352,.016,patina],[-.347,.018,brass],[-.345,.018,rim],
    [-.342,.016,brass],[-.33,.012,0x7e5128],[-.321,.009,0x6e4728],
    [-.28,.009,brass],[-.278,.012,rim],[-.275,.012,patina],[-.273,.009,brass],
    [-.206,.009,brass],[-.199,.015,patina],[-.187,.015,brass],[-.164,.01,0x865728]
  ],lite?20:42);
  // 黄铜灯柱弯到玻璃罩底下。纸上方只能看见拉绳的坠子。
  for (const sign of [-1,1]) {
    const arm=(u)=>V(x+sign*.091*Math.sin(Math.PI*u*.82),-.209+.118*u,z);
    for (let i=0;i<9;i++)trim(arm(i/9),arm((i+1)/9),.0028,patina);
  }
  turned(light,lampBase,[[-.19,.002],[-.185,.02,0xfff4ba],[-.165,.04,0xffe49b],[-.129,.035,0xffcd66],[-.116,.015,0xffc874]],24);
  for (let i=0;i<36;i++) {
    const a = (h,r) => loop(h,r,i), b = (h,r) => loop(h,r,i+1);
    const curve=(u)=>[-.068-.073*u,.051+.09*u+.011*Math.sin(Math.PI*u)];
    const teal=[0x246657,0x2f7660,0x36775a,0x26675f,0x245948,0x4d875e][i%6];
    for(let k=0;k<5;k++) {
      const u=curve(k/5), v=curve((k+1)/5);
      objects.face(teal,a(...u),b(...u),b(...v),a(...v));
      if (i%3===0) trim(a(...u),a(...v),.0016,0x714727);
    }
    for(const u of [.16,.8]) trim(a(...curve(u)),b(...curve(u)),.00125,brass);
    if (i%3===1 && !lite) {
      const peak = (h,r)=>loop(h,r,i+.5);
      const high=peak(-.106,.111), low=peak(-.137,.14);
      objects.face(0x38725a,a(-.123,.13),high,b(-.123,.13),low);
      trim(high,b(-.123,.13),.0013,brass);
      trim(b(-.123,.13),low,.0013,brass);
      trim(high,a(-.123,.13),.0013,brass);
      trim(a(-.123,.13),low,.0013,brass);
    }
    light.face(0xffbb58,a(-.139,.137),b(-.139,.137),b(-.152,.137),a(-.152,.137));
    trim(a(-.14,.141),b(-.14,.141),.004);
    trim(a(-.068,.051),b(-.068,.051),.003);
  }
  turned(objects,lampBase,[[-.076,.047],[-.068,.054,brass],[-.063,.052,rim],[-.058,.037,patina],[-.052,.014,brass],[-.047,.011,rim],[-.034,.009,patina],[-.031,.001,brass]],32);
  const weight=V(x+.09,0,z+.009);
  trim(V(weight.x,-.113,weight.z),V(weight.x,-.24,weight.z),.00096);
  for(let i=0;i<15;i++)objects.rock(rim,weight.x,-.141-.0062*i,weight.z,.00172,.00188,.00171);
  turned(objects,weight,[[-.253,.002],[-.25,.007,brass],[-.245,.008,rim],[-.238,.006,patina],[-.234,.002,brass]],18);
  // 钢笔与墨水瓶放在桌缘，给书页留下完整的亮部。
  const ink=V(-.056,0,-.847);
  turned(objects,ink,[[-.41,.024],[-.405,.029,0x101e24],[-.37,.027,0x173544],[-.363,.016,0x0f222f],[-.359,.014,0xbe924e],[-.344,.016,0x342524],[-.341,.001,brass]],24);
  const pen=(u)=>V(-.135+.192*u,-.404+.002*Math.sin(u*3.14),-.73-.038*u);
  trim(pen(.021),pen(.79),.0056,0x173743);
  trim(pen(.19),pen(.208),.0064,rim);
  trim(pen(.76),pen(.8),.0063,brass);
  trim(pen(.8),pen(.89),.0045,0x211c20);
  const nib=pen(.917);
  objects.face(rim,nib.clone().add(V(0,0,.005)),pen(1),nib.clone().add(V(0,0,-.005)),pen(.88));
  trim(pen(.052).add(V(0,.006,0)),pen(.25).add(V(0,.006,0)),.00143,brass);
  objects.rock(rim,...pen(.021).toArray(),.004,.005,.005);
  // 暖灯周围有几粒低速的纸尘。
  lamp(room,map,V(x,-.158,z+.052),.78,.72,0xffad43);
  lamp(room,map,V(x,-.141,z+.049),.27,.73,0xffe4a0);
  objects.mesh(room,aged());
  light.mesh(room,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),false);
}

// 书页上的手绘天体图。轨道不是文字，留出右页与种子的空白。
function constellation(trace) {
  if (trace.length < 3) return [[605,416],[679,384],[701,326],[781,318],[811,231],[883,188],[924,133]];
  const xx = trace.map(p=>p[0]), yy = trace.map(p=>p[1]);
  const x = (Math.max(...xx) + Math.min(...xx)) * .5;
  const y = (Math.max(...yy) + Math.min(...yy)) * .5;
  const k = Math.min(352/Math.max(.15,Math.max(...xx)-Math.min(...xx)),360/Math.max(.15,Math.max(...yy)-Math.min(...yy)));
  // 保持折返的方向和形状，点不随鼠标事件密度堆积。
  return trace.map(([u,v])=>[765+(u-x)*k,280+(v-y)*k]);
}

function endpaper() {
  const canvas=document.createElement('canvas');
  canvas.width=1024; canvas.height=640;
  const g=canvas.getContext('2d'), rng=random(906);
  const paperTone=g.createLinearGradient(0,0,1024,0);
  paperTone.addColorStop(0,'#c08043');
  paperTone.addColorStop(.24,'#f4c381');
  paperTone.addColorStop(.455,'#f9d999');
  paperTone.addColorStop(.5,'#93592e');
  paperTone.addColorStop(.532,'#e5b56b');
  paperTone.addColorStop(.67,'#f8d795');
  paperTone.addColorStop(1,'#cb9a5e');
  g.fillStyle=paperTone;g.fillRect(0,0,1024,640);
  for(let i=0;i<48000;i++) {
    g.fillStyle=rng()<.65?'rgba(109,64,36,.084)':'rgba(255,239,202,.2)';
    g.fillRect(rng()*1024,rng()*640,.91+rng()*4,.36+rng()*1.19);
  }
  const ring = (x,y,r,stroke,width=1.4) => {
    g.strokeStyle=stroke; g.lineWidth=width; g.beginPath(); g.arc(x,y,r,0,TAU); g.stroke();
  };
  const line = (x,y,w,h,stroke,width=1.6) => {
    g.strokeStyle=stroke;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(w,h);g.stroke();
  };
  const umber='#8d4c2c', indigo='#38505b';
  for(const side of [0,512]) {
    g.strokeStyle=umber;g.lineWidth=1;g.strokeRect(side+34,36,444,568);
    g.strokeStyle='#ab7c43';g.strokeRect(side+28,30,456,580);
    for(const x of [side+34,side+478])for(const y of [36,604])ring(x,y,5,umber,1);
  }
  for(const r of [34,54,87,112,147,188,194]) ring(255,302,r,umber,r===188?2:1.34);
  for(let i=0;i<120;i++) {
    const a=i/120*TAU, r=i%10===0?175:183;
    line(255+Math.cos(a)*r,302+Math.sin(a)*r,255+Math.cos(a)*194,302+Math.sin(a)*194,indigo,i%10===0?2:1);
  }
  for(const [r,a,radius] of [[54,2,4],[87,.76,7],[112,4.83,6],[147,3.72,12],[169,5.71,3]]) {
    const x=255+Math.cos(a)*r,y=302+Math.sin(a)*r;
    ring(x,y,radius,indigo,1.72);g.fillStyle=indigo;g.fill();
    g.beginPath();g.arc(x-2,y+1,radius*.67,0,TAU);g.fillStyle='#d4a864';g.fill();
  }
  g.fillStyle='#b16433';g.beginPath();g.arc(255,302,21,0,TAU);g.fill();
  for(let i=0;i<13;i++) {
    const a=TAU*i/13;
    line(255+Math.cos(a)*23,302+Math.sin(a)*23,255+Math.cos(a)*31,302+Math.sin(a)*31,umber,1.4);
  }
  for(let i=0;i<260;i++){
    const x=rng()*393+574,y=61+rng()*510;
    ring(x,y,.42+rng()*1.66,indigo,.62);
  }
  g.lineJoin = g.lineCap = 'round';
  for (const side of [0,512]) {
    for(const sign of [-1,1]) for (let j=0;j<22;j++) {
      const x=side+256+sign*(62+j*6.5);
      const r=j%5?1.7:3.6;
      for(const y of [53,588]) {
        line(x,y-r,x,y+r,umber,.8);
        if (j%5===0) ring(x,y,r+2,indigo,.75);
      }
    }
    // 干燥纸张沿边缘逐渐发暗。点状的沁色与书页一起弯。
    for (let j=0;j<161;j++) {
      const x=side+6+493*rng(), y=rng()<.5?18+19*rng():598+23*rng(), r=.6+rng()*10;
      const spill = g.createRadialGradient(x,y,0,x,y,r);
      spill.addColorStop(0,'rgba(83,42,26,.078)');spill.addColorStop(1,'rgba(83,42,26,0)');
      g.fillStyle=spill;g.fillRect(x-r,y-r,2*r,2*r);
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  // 第一颗星到最后一颗星走过的是访客在水面上画的那条线。
  function write(trace) {
    const points = constellation(trace);
    g.strokeStyle = trace.length ? '#445464' : '#7d5d41';
    g.lineWidth = trace.length ? 2.05 : 1.12;
    g.beginPath();
    for (const [x,y] of points) g.lineTo(x,y);
    g.stroke();
    let prev = null;
    for(let i=0;i<points.length;i++) {
      const [x,y] = points[i];
      const last = i === points.length-1;
      if(!last && prev && Math.hypot(x-prev[0],y-prev[1])<49) continue;
      const size = last || i===0 ? 7 : 3.7;
      if (last || i===0) {
        ring(x,y,size+3,umber,1.2);
        g.fillStyle = '#ecc178'; g.fill();
      }
      ring(x,y,size,indigo,1.55);
      line(x-size-5,y,x+size+5,y,umber,1.26);
      line(x,y-size-5,x,y+size+5,umber,1.26);
      if (trace.length) { ring(x,y,1.7,indigo); g.fillStyle = indigo;g.fill(); }
      prev=[x,y];
    }
    map.needsUpdate = true;
  }
  return {map,write};
}

function atlas(room) {
  const binding=new Batch(), pages=new Batch();
  const sheet=(u,v)=>V(.237*u, -.404+.024*Math.sin(Math.abs(u)*2.43) + .004*v*v, -.353+v*.161);
  for(const s of [-1,1]) {
    binding.box(cover,s*.124,-.4335,-.353,.2476,.022,.353);
    binding.box(0x542224,s*.123,-.432,-.175,.248,.017,.003);
    binding.box(brass,s*.123,-.432,-.173,.244,.0017,.001);
    binding.box(0x865339,s*.124,-.424,-.353,.248,.004,.347);
    const corner=s*.223;
    for(const t of [-1,1]) {
      binding.box(brass,corner,-.421,-.353+.173*t,.05,.003,.007);
      binding.box(brass,s*.245,-.421,-.353+.151*t,.007,.003,.05);
      binding.box(0xb88945,s*.245,-.432,-.353+.173*t,.006,.023,.006);
    }
    // 前后和书口都从封面铺到弯曲的末页，纸叠的厚度随书脊与书口变化。
    const edge=(u,v,j)=>{
      const p=sheet(u*s,v);
      p.y=T.MathUtils.lerp(-.423,p.y,j/17);
      p.z+=Math.sin(j*15.2)*.0009;
      p.x+=s*Math.sin(j*1.87)*.00058*u;
      return p;
    };
    for(let j=0;j<17;j++) {
      const c = [0xbd8952,0xd29a59,0xe9ba79,0xdaa35e,0xf3c07b][j%5];
      for(let i=0;i<18;i++) {
        const a=i/18,b=(i+1)/18;
        for(const v of [-1,1]) pages.face(c,edge(a,v,j),edge(b,v,j),edge(b,v,j+1),edge(a,v,j+1));
        pages.face(c,edge(1,a*2-1,j),edge(1,b*2-1,j),edge(1,b*2-1,j+1),edge(1,a*2-1,j+1));
      }
    }
  }
  // 一根褪色的红绸带从页缝垂到铜边上。
  for(let j=0;j<12;j++){
    const ribbon=(i,q)=>V(-.012+.016*q-.006*Math.sin(i*.43),-.41-.026*smooth(2,6,i)-.005*smooth(6,11,i)+.001*q,-.197+.007*i);
    binding.face(j<4?0x893538:0xa23b2c,ribbon(j,0),ribbon(j,1),ribbon(j+1,1),ribbon(j+1,0));
    for(const r of [.1,.85]){
      const a=ribbon(j,r),b=ribbon(j+1,r);
      a.y+=.0004;b.y+=.0004;
      binding.beam(0xd39654,a,b,.00048);
    }
  }
  const coverMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  // 当纸页占满画幅，先让最上面一页挡住书口、窗台和墙，再给远处的书架着色。
  binding.mesh(room,coverMaterial).renderOrder=-2;
  pages.mesh(room,coverMaterial).renderOrder=-2;
  const geometry=new T.PlaneGeometry(.474,.322,72,12), p=geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const at=sheet(p.getX(i)/.237,-p.getY(i)/.161);
    p.setXYZ(i,at.x,at.y,at.z);
  }
  geometry.computeVertexNormals();
  const {map,write}=endpaper();
  const book=new T.Mesh(geometry,new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  book.renderOrder=-3;
  room.add(book);
  // 把种子投影到纸页曲面上。投影来自灯的位置，纸页法线和装订线不会被透明平面切开。
  const heel={value:V()}, head={value:V()}, density={value:0}, curl={value:0};
  book.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{heel,head,density,curl,wick:{value:origin}});
    shader.vertexShader = 'varying vec3 page; uniform float curl;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // 风只抬起右页的角。种子落脚处始终不动。
      transformed.y += curl * smoothstep(.093,.22,position.x) * smoothstep(-.365,-.192,position.z);
      page=transformed;
    `);
    shader.fragmentShader = 'varying vec3 page;uniform vec3 heel,head,wick;uniform float density;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // 从书页上的点朝灯芯看。种壳、细喙和绒丝依次遮住光，书页自身的曲度也参与投影。
      vec3 toLamp = wick - page;
      float span = length(toLamp);
      vec3 ray = toLamp / span;
      vec3 base = heel - page;
      vec3 stalk = head - heel;
      float depth = dot(base,ray);
      float lean = dot(stalk,ray);
      vec3 offset = base - depth * ray;
      vec3 across = stalk - lean * ray;
      float u = clamp(-dot(offset,across)/max(.0000001,dot(across,across)),0.,.86);
      float along = depth + u * lean;
      vec3 edge = offset + u * across;
      // 越贴纸半影越窄。喙下端是种壳，落地后保留窄而深的接触影。
      float width = .00056 + .00258 * (1.-smoothstep(.098,.221,u));
      float blur = max(.00029,.047*along);
      float ink = exp(-dot(edge,edge)/(width*width+blur*blur));
      float stem = ink * min(1.,1.55*width/blur) * smoothstep(-.003, .001, along);
      float contact = exp(-dot(base,base)*34072.);
      // 光线穿过绒冠。只有冠芯落在灯与纸之间时才留下这一层。
      float reach = depth + lean;
      vec3 veil = offset + across;
      vec2 spread = vec2(veil.x, dot(veil.yz,vec2(ray.z,-ray.y)));
      float theta = atan(spread.y, spread.x+.000001);
      float tuft = .5 + .5 * sin(27.*theta + 2.3*cos(11.*theta) + 61.*length(spread));
      float crown = exp(-dot(veil,veil)/(.00053 + .0022*reach*reach)) * (.72+.53*tuft);
      float lit = smoothstep(0.,.016,reach) * (1.-smoothstep(.42*span,.85*span,reach));
      float occlusion = clamp(.82*stem+.49*contact+.57*crown*lit,0.,.93) * density;
      float halo = 1. - smoothstep(.0,.49,length(page.xz - vec2(-.123,-.46)));
      float curve = .9 + .1 * cos(12. * page.x);
      diffuseColor.rgb *= mix(vec3(.98,.83,.64),vec3(.24,.14,.18),occlusion);
      diffuseColor.rgb *= curve * (.85 + .45 * halo);
    `);
  };
  function shadow(foot, seed, amount, time) {
    heel.value.copy(foot).sub(room.position);
    head.value.copy(seed).sub(room.position);
    density.value = amount;
    const gust = smooth(13.39,15.14,time) * (1-smooth(15.4,17.24,time));
    curl.value = gust * (.013 + .005 * Math.sin(time*7.2));
  }
  return {book,write,shadow,sheet,curl,rest:sheet(.16667,.09375)};
}

export function createStudy(ctx, window) {
  const {scene, map, quality}=ctx;
  const room=new T.Group();
  room.position.copy(window);
  room.visible=false;
  scene.add(room);
  furnish(room,map,quality.detail>0);
  const { book,write,shadow,rest,sheet,curl }=atlas(room);
  rest.add(window);
  const rng=random(2156), specks=new Float32Array(99*3);
  for(let i=0;i<specks.length;i+=3) {
    specks[i]=rng()*1.43-.7;
    specks[i+1]=rng()*.79-.39;
    specks[i+2]=-rng()*1.28;
  }
  const dust=new T.Points(new T.BufferGeometry(),new T.PointsMaterial({
    map,color:0xffc273,size:.018,transparent:true,opacity:.62,depthWrite:false,blending:T.AdditiveBlending
  }));
  dust.geometry.setAttribute('position',new T.BufferAttribute(specks,3));
  room.add(dust);
  return {
    book, rest, sheet, room, ink:0,
    breeze(t, motion) {
      curl.value = .014 * motion * smooth(0,.49,t) * (.5+.5*Math.cos(t*2.71))**2;
    },
    hide() { room.visible=false; },
    write(trace) {
      this.ink=trace.length;
      write(trace);
    },
    update(t,foot,seed,elapsed) {
      room.visible=t>9.8;
      shadow(foot, seed, smooth(15.7,17.1,t),t);
      dust.position.y=.07*Math.sin(elapsed*.63);
      dust.position.x=.051*Math.sin(elapsed*.4);
    },
    dispose() {
      scene.remove(room);
      book.material.map.dispose();
      room.traverse(o=>{o.material?.dispose();o.geometry?.dispose();});
    },
  };
}
