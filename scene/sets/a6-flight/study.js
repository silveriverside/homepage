// 窗内的第一眼。以原来那扇窗为局部原点，小屋里的墙、书架、台灯和纸页有真实厚度。
// 把灯的距离、缝隙的暗部和纹理写进材质，不给整座建筑再加一轮点光源。
import * as T from 'three';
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
      float contact = 1. - desk * max(books,lampFoot) * .79 - wall * .23;
      float dark = smoothstep(.03,.39,length(surface.xz - vec2(-.22,-.86)));
      diffuseColor.rgb *= (shadow + gold) * (.79 + .21 * grain + .19 * bristle) * max(.12,contact);
      diffuseColor.rgb *= 1.-.23*dark;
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
  trim(V(x,-.408,z), V(x,-.157,z),.012);
  trim(V(x,-.409,z), V(x,-.393,z),.074,walnut);
  trim(V(x,-.39,z),V(x,-.377,z),.051);
  trim(V(x,-.39,z),V(x,-.354,z),.019);
  light.rock(0xffdda1, x, -.147, z, .045,.049,.045);
  for (let i=0;i<36;i++) {
    const a = (h,r) => loop(h,r,i), b = (h,r) => loop(h,r,i+1);
    objects.face(i%3===0 ? 0x36756a : 0x2c645b,a(-.068,.051),b(-.068,.051),b(-.141,.141),a(-.141,.141));
    light.face(0xffbb58,a(-.139,.137),b(-.139,.137),b(-.152,.137),a(-.152,.137));
    trim(a(-.14,.141),b(-.14,.141),.004);
    trim(a(-.068,.051),b(-.068,.051),.003);
  }
  trim(V(x,-.074,z), V(x,-.061,z),.052);
  trim(V(x,-.06,z), V(x,-.043,z),.013);
  trim(V(x+.09,-.113,z),V(x+.09,-.24,z),.0013);
  trim(V(x+.09,-.23,z), V(x+.09,-.249,z),.006);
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

function endpaper(trace) {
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
  // 第一颗星到最后一颗星走过的是访客在水面上画的那条线。
  const points = constellation(trace);
  g.lineJoin = g.lineCap = 'round';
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
  return map;
}

function atlas(room,trace) {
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
  binding.mesh(room,coverMaterial);
  pages.mesh(room,coverMaterial);
  const geometry=new T.PlaneGeometry(.474,.322,72,12), p=geometry.attributes.position;
  for (let i=0;i<p.count;i++) {
    const at=sheet(p.getX(i)/.237,-p.getY(i)/.161);
    p.setXYZ(i,at.x,at.y,at.z);
  }
  geometry.computeVertexNormals();
  const book=new T.Mesh(geometry,new T.MeshBasicMaterial({map:endpaper(trace),side:T.DoubleSide}));
  room.add(book);
  // 把种子投影到纸页曲面上。投影来自灯的位置，纸页法线和装订线不会被透明平面切开。
  const heel={value:V()}, head={value:V()}, density={value:0}, curl={value:0};
  book.material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms,{heel,head,density,curl});
    shader.vertexShader = 'varying vec3 page; uniform float curl;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      // 风只抬起右页的角。种子落脚处始终不动。
      transformed.y += curl * smoothstep(.093,.22,position.x) * smoothstep(-.365,-.192,position.z);
      page=transformed;
    `);
    shader.fragmentShader = 'varying vec3 page;uniform vec3 heel,head;uniform float density;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 line = head.xz-heel.xz;
      vec2 point = page.xz - heel.xz;
      float u = clamp(dot(point,line)/max(.000001,dot(line,line)),0.,1.);
      float gap = length(point-u*line);
      float contact = exp(-dot(point,point)*2800.);
      float stem = exp(-gap*gap/(.000012+.00036*u)) * (1.-u*.84);
      float crown = exp(-dot(point-line,point-line)*660.);
      float occlusion = clamp(.5*stem+.37*contact+.29*crown,0.,.76) * density;
      float halo = 1. - smoothstep(.0,.49,length(page.xz - vec2(-.123,-.46)));
      float curve = .9 + .1 * cos(12. * page.x);
      diffuseColor.rgb *= mix(vec3(.98,.83,.64),vec3(.24,.14,.18),occlusion);
      diffuseColor.rgb *= curve * (.85 + .45 * halo);
    `);
  };
  function shadow(foot, seed, amount, time) {
    heel.value.copy(foot).sub(room.position);
    head.value.copy(seed).sub(room.position);
    const h = Math.max(0, head.value.y + .39);
    head.value.x += .81 * h;
    head.value.z += 1.13 * h;
    density.value = amount;
    const gust = smooth(13.39,15.14,time) * (1-smooth(15.4,17.24,time));
    curl.value = gust * (.013 + .005 * Math.sin(time*7.2));
  }
  return {book,shadow,rest:sheet(.16667,.09375)};
}

export function createStudy(ctx, window, trace) {
  const {scene, map, quality}=ctx;
  const room=new T.Group();
  room.position.copy(window);
  room.visible=false;
  scene.add(room);
  furnish(room,map,quality.detail>0);
  const { book,shadow,rest }=atlas(room,trace);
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
    book, rest, ink:trace.length,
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
