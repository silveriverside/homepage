// 湖上的城堡：最早的小屋与码头、后来的房间、楼梯、桥和高处的弧廊。
// 来源：澄 preview/cheng/house.js（codex/cheng-tide @ c6e2a25）。
// 沿用整座建筑。第一间屋子用真窗洞和内墙，窗扇由穿堂风推动。
import * as T from 'three';
import { sill, windBell } from './sill.js';
import { cascades } from './cascades.js';
import { createFoliage } from './foliage.js';
import { Batch, V, random, lamp, smooth, TAU } from '../../lib/geometry.js';

// 用世界坐标把同一堵墙的石灰斑驳接起来。瓦面色彩只随视角和法向改变。
// 参考 assets/01-scales/NOTES.md 的粉质、错半格、尺寸 ±4% 和统一材料。
// 远景用角度配色近似，保留每片瓦的弯曲与搭接。
function surface(drain,roof = false) {
  const m = new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, roughness:roof ? .71 : .87, metalness:roof ? .06 : 0
  });
  m.customProgramCacheKey = () => roof ? 'shell' : 'plaster';
  m.onBeforeCompile = shader => {
    shader.uniforms.runoff=drain;
    shader.vertexShader = 'varying vec3 vStone;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', '#include <begin_vertex>\n vStone=position;');
    shader.fragmentShader = `
      uniform float runoff;
      varying vec3 vStone;
      float hash(vec2 p) {
        vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      float fleck(vec2 p){
        vec2 i=floor(p), f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>', `
      #include <color_fragment>
      vec2 coord = vStone.xy + vStone.z*vec2(.61,.78);
      float washes=fleck(coord*vec2(2.7,4.1));
      float grain=mix(.5,hash(floor(coord*182.)),1.-smoothstep(.002,.008,max(fwidth(coord.x),fwidth(coord.y))));
      float grit=fleck(coord*7.)*.17+fleck(coord*vec2(13.,34.))*.23+grain*.13;
      float gouge=sin(154.*coord.x+123.*coord.y+6.*washes);
      float hatch=smoothstep(.66,.93,gouge)*(1.-smoothstep(.008,.037,fwidth(coord.x)));
      diffuseColor.rgb*=.54+grit+.39*washes-.17*hatch*(1.-washes);
    ` + (roof ? `
      float a = abs(dot(normalize(vViewPosition),normalize(vNormal)));
      vec3 glaze = mix(vec3(.06,.36,.42),vec3(.27,.23,.52),smoothstep(.15,.83,a));
      glaze = mix(glaze,vec3(.65,.38,.5),smoothstep(.84,1.,a));
      diffuseColor.rgb *= glaze + .36 * pow(1.-a,3.);
    ` : `
      float damp = 1.-smoothstep(.1,1.8,vStone.y+.28*fleck(coord*3.));
      diffuseColor.rgb *= mix(vec3(1.), vec3(.37,.59,.55), damp);
      // 旧屋的窗台和侧墙随镜头靠近。窄缝遮光，透明处和铜边吃到屋里的灯光。
      vec3 ledge = vStone - vec3(-2.85,1.065,3.9);
      float closeWood = 1.-smoothstep(.0024,.012,max(fwidth(ledge.x),fwidth(ledge.z)));
      float room = 1.-smoothstep(.78,1.36,length(ledge.xz));
      if(room > .001) {
        float top = room * (1.-smoothstep(.001,.013,abs(ledge.y))) * (1.-smoothstep(.6,.63,abs(ledge.x)));
        float cup = max(0.,length(ledge.xz-vec2(-.28,.139))-.04);
        vec2 bound = max(vec2(0.),abs(ledge.xz-vec2(.253,.133))-vec2(.15,.073));
        vec2 atlas = max(vec2(0.),abs(ledge.xz-vec2(0.,-.353))-vec2(.247,.177));
        float dark = max(exp(-cup*cup*352.), max(exp(-dot(atlas,atlas)*1380.),exp(-dot(bound,bound)*1790.)));
        diffuseColor.rgb *= 1.-.81 * dark * top;
        // 锯出的纹理沿着窗沿，积水在迎风的一边。两只器物压住反光，往里到摊开的书就干了。
        vec2 wood = ledge.xz * vec2(7.1,23.);
        float swale = fleck(wood*.37) + .17*fleck(wood*1.79);
        float oak = fleck(vec2(wood.x,wood.y*7.1+5.4*swale));
        float edge = smoothstep(-.062,.14,ledge.z);
        float puddle = smoothstep(.46,.68,swale+.17*oak-.11) * edge * (1.-dark);
        float ridge = smoothstep(.058,.23,ledge.z) * fleck(wood * vec2(3.9,2.4));
        vec2 lampSpot = (ledge.xz - vec2(-.184,.098)) * vec2(6.77,2.32);
        float angle = pow(1.-min(1.,abs(dot(normalize(vViewPosition), normalize(vNormal)))),3.);
        float light = exp(-dot(lampSpot,lampSpot)) * (.33+.67*oak);
        float oil = smoothstep(.67,.92,ridge+.19*oak);
        vec3 honey = vec3(.99,.58,.16) * light + vec3(.128,.216,.304)*(.14+angle);
        float board = top * (1.-dark);
        float varnish = closeWood*(.5*oil+.83*puddle);
        diffuseColor.rgb *= 1.-top*(.28*varnish+.32*(.89-oak)*closeWood);
        totalEmissiveRadiance += board * honey * (.18 + .8*varnish);
        vec3 shift=ledge-vec3(-.22,.29,-.86);
        float direct = max(0.,1.-length(shift)*.91);
        float beam = smoothstep(-.1,.22,ledge.y) * (1.-smoothstep(.42,.88,ledge.y));
        totalEmissiveRadiance += vec3(.59,.214,.051) * board * (.079+.35*direct) * (.61+.43*oak);
        // 不规则的退水线。墙脚有溅上去的水斑，两侧窗框留着深色的水痕。
        float wall = room * smoothstep(-.13,-.024,ledge.z) * (1.-smoothstep(.042,.1,ledge.z));
        float ran = fleck(vec2(ledge.x*55.,ledge.y*4.3+runoff*.28));
        float base = 1.-smoothstep(-.29,-.11,ledge.y+.062*ran);
        diffuseColor.rgb *= 1.-wall*(.31*base+.19*smoothstep(.61,.91,ran));
        totalEmissiveRadiance += vec3(.05,.037,.028)*room*max(0.,.62-abs(ledge.x))*smoothstep(.47,.99,ledge.y);
        totalEmissiveRadiance += vec3(.15,.046,.016)*room*beam*max(.0,.87-abs(ledge.x)) * .81;
      }
      // 台阶刚从水底露出来。高处分散成小水珠，低处一洼一洼映着窗和岸灯。
      float closeUp = 1.-smoothstep(.0075,.035,length(fwidth(vStone)));
      float shore = (1.-smoothstep(1.86,2.53,abs(ledge.x))) * smoothstep(-.12,.11,ledge.z);
      shore *= smoothstep(.06,2.7,runoff);
      if (shore * closeUp > .001 && ledge.z < 3.27 && ledge.y < -.302) {
        vec3 face = normalize(vNormal)*mat3(viewMatrix);
        vec3 sight = normalize(vViewPosition)*mat3(viewMatrix);
        vec2 stone = vStone.xz;
        float wear = fleck(stone*vec2(7.4,9.2)+vStone.y*3.77);
        float scratch = fleck(stone*vec2(12.,99.)+vec2(.2,.84)*wear);
        float broken = fleck(stone*vec2(29.,23.));
        float tread = smoothstep(.76,.96,abs(face.y)) * shore * closeUp;
        float lake = smoothstep(.56,.73,wear+.19*scratch+.13*broken);
        float pool = tread * (.031+.66*lake);
        float lip = pow(1.-clamp(abs(sight.y),0.,1.),3.);
        float glint = smoothstep(.59,.91,scratch+.21*wear);
        float along = clamp((vStone.z-4.32)*.44,0.,1.);
        // 把两束光拉到凹下去的石面，随着眼睛的左右移动缓缓交错。
        vec2 mirror = vStone.xz - sight.xz * (.31+along*.44);
        vec2 bulb = (mirror-vec2(-1.62,4.28))*vec2(5.,.94);
        vec2 windowLight = (mirror-vec2(-2.93,3.98))*vec2(2.96,.91);
        float honey = exp(-dot(bulb,bulb)) + .54*exp(-dot(windowLight,windowLight));
        vec3 warm = vec3(.79,.42,.155) * honey * (.27+.47*glint);
        vec3 cold = vec3(.051,.111,.16)*(.37+.73*lip) * (.48+.49*scratch+.74*glint);
        diffuseColor.rgb *= 1.-tread*(.13+.31*lake+.18*wear);
        totalEmissiveRadiance += pool*(warm+cold);
        // 迎水的石阶前缘有细砂和苔色，吃光的地方仍要暗。
        float moss = shore*closeUp*(1.-smoothstep(.21,.61,abs(face.y)));
        float seam = fleck(vStone.xy*vec2(26.,4.2) + vStone.z*3.4);
        diffuseColor.rgb *= mix(vec3(1.),vec3(.46,.68,.59),moss*smoothstep(.43,.96,seam+.13*wear));
        // 石缝吸住一层水。暖面里的砂粒偶尔接住冷光。
        float crack = .5-abs(fract((ledge.x+.28*floor(vStone.z*4.52))/.61+.007*wear)-.5);
        float crossJoint = .5 - abs(fract(vStone.z*4.52)-.5);
        float joint = (1.-smoothstep(.0028,.011,min(crack,crossJoint)))*tread*(1.-smoothstep(.74,1.24,ledge.z));
        totalEmissiveRadiance *= 1.-.74*joint;
        diffuseColor.rgb *= 1.-.69*joint;
      }
      // 百叶单片的上唇朝天，流到下沿的薄水留下长短不等的亮线。
      float slats = abs(abs(ledge.x)-.733);
      float wing = 1.-smoothstep(.133,.156,slats);
      wing *= (1.-smoothstep(.39,.46,abs(ledge.y-.445))) * smoothstep(.115,.18,ledge.z);
      if (wing*closeUp > .001) {
        float row = (ledge.y-.445+.4094)/.089;
        float border = fract(row+.5)-.5;
        float channel = fleck(vec2(ledge.x*39.,floor(row+.5)*4.1));
        float slip = fleck(vec2(ledge.x*11.+channel,row*.28+.061*runoff));
        float gleam = smoothstep(.079,.175,border) * (1.-smoothstep(.19,.22,border));
        float ridges = gleam*mix(.23,1.,smoothstep(.37,.72,slip+.15*channel));
        float oil = fleck(vec2(ledge.x*36.,ledge.y*390.+2.1*slip));
        vec3 beam = mix(vec3(.097,.239,.316),vec3(.78,.43,.17),.41*pow(1.-smoothstep(.57,.93,abs(ledge.x)),2.));
        totalEmissiveRadiance += beam*wing*closeUp * (.009+.037*oil+.24*ridges)*(.09+.83*slip);
      }
    `) + `
      // 檐下的细流在凹槽内分叉、聚滴，逐渐收窄。近景仍能看到门板的水痕。
      float x=vStone.x+vStone.z*.37;
      float y=vStone.y;
      float trail=fleck(vec2(x*33.+.8*fleck(vec2(x*7.,y*2.)),y*.86));
      float rush=y+runoff*(1.55+fleck(vec2(floor(17.*x),.1))*.87);
      float line=fleck(vec2(x*48.,rush*3.4));
      float wet=1.-smoothstep(4.,9.+trail*7.,runoff);
      float film=wet*smoothstep(.73,1.08,trail+.22*line);
      float glint=film*pow(line,9.)*(1.-smoothstep(.003,.032,fwidth(x)));
      glint*=.27 + .73 * (1. - abs(normalize(vNormal).y));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.39,.62,.74),film);
      totalEmissiveRadiance+=vec3(.18,.44,.57)*film*(.022+.075*line)+vec3(.73,.82,.76)*glint*.58;
    `);
    // 将朝阳瓦片密集的镜面亮点收进釉色，窗光保持全亮。
    if (roof) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight = outgoingLight / (1. + 1.95 * max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
      #include <opaque_fragment>`);
  };
  return m;
}

export function buildHouse(scene, halo, lite, { gate: withGate = true } = {}) {
  const rng = random(402);
  const foliage = createFoliage(lite);
  const drain={value:0};
  const lips = [],crown=[];
  const stone=surface(drain),tile=surface(drain,true);
  tile.name='琉璃瓦';
  const glass = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
  glass.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 pane;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n pane=position;');
    shader.fragmentShader='varying vec3 pane;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float first=1.-smoothstep(.49,.61,length(pane.xy));
      float silhouette=smoothstep(.0,1.,abs(sin(pane.x*3.35+1.6*pane.y)));
      diffuseColor.rgb*=mix(vec3(.58,.42,.34)*(.61+.45*silhouette),vec3(1.,.91,.68),first);
    `);
  };
  // 只调节首窗的透光。灯芯本身不会跟窗扇转动。
  const wetGlass = {value:0};
  const warmPane = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,transparent:true});
  warmPane.onBeforeCompile = shader => {
    shader.uniforms.wetGlass = wetGlass;
    shader.vertexShader='varying vec3 glazing;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n glazing = position;');
    shader.fragmentShader=`varying vec3 glazing;
      uniform float wetGlass;
      float mottled(vec2 p) {
        vec3 h=fract(p.xyx*vec3(.1031,.1030,.0973));
        h+=dot(h,h.yzx+33.33);
        return fract((h.x+h.y)*h.z);
      }
      // 水只落在外表面，随着窗扇一起转动。较大的水珠逐渐下滑，留一段亮痕。
      vec3 glassDrop(vec2 st, float t) {
        vec2 cell=floor(st), q=fract(st)-.5;
        float k=mottled(cell);
        float age=fract(t*(.076+.039*k)+17.*k);
        float wake=smoothstep(.62,.95,age);
        q.x-=(mottled(cell+13.)-.5)*.58;
        q.y-=(mottled(cell+7.)-.5)*.18+.24-.55*wake;
        float s=(.027+.115*k*k)*(.64+.36*smoothstep(.1,.49,age));
        q.x*=1.+.21*age;
        float show=smoothstep(.04,.17,age)*(1.-smoothstep(.91,1.,age))*smoothstep(.15,.64,k);
        float d=length(q);
        float w=max(.007,fwidth(d));
        float bead=(1.-smoothstep(s-.5*w,s+.5*w,d))*show;
        float thread=(1.-smoothstep(.006,.018+w,abs(q.x)))*smoothstep(0.,.04,q.y)
            *(1.-smoothstep(.0,.38*wake+.003,q.y))*show*wake;
        vec2 ball=q/s;
        float light=1.-smoothstep(.08,.52+w/s,length(ball-vec2(-.32,.46)));
        float ring=smoothstep(.46,1.,d/s)*(.5-.45*ball.y);
        return vec3(bead, bead*(light+.55*ring), thread);
      }
    ` + shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float rim = smoothstep(.11,.41,abs(glazing.y));
      float streak = sin(glazing.x * 222. + .9 * sin(glazing.y * 21.));
      diffuseColor.rgb *= 1. - .4 * rim + .018 * streak;
      // 微小偏角打破水痕整齐的行列。
      vec2 uv = glazing.xy * vec2(12.5,8.7);
      float detail = 1.-smoothstep(.08,.34,length(fwidth(uv)));
      uv.y += 2.6*mottled(vec2(floor(uv.x),.4));
      vec3 film=glassDrop(uv,wetGlass);
      film+=glassDrop(uv*vec2(1.87,2.32)+.63,wetGlass*.54)*.46;
      film *= detail * step(-.008,glazing.z);
      float sky=smoothstep(-.37,.24,glazing.y);
      float oblique=1.-opacity;
      diffuseColor.rgb *= 1.-.36*film.x;
      diffuseColor.rgb += vec3(.55,.76,1.) * (.19*sky*oblique + .87*film.y + .21*film.z);
      diffuseColor.a = clamp(diffuseColor.a + .66*film.x + .24*film.z,0.,1.);
    `);
  };
  const chalk = 0xc1bdb6, sand = 0xaaa4a3, old = 0x766b69, mortar = 0x494556;
  const green = 0x225057, gold = 0xc58a48, wood = 0x623737, dark = 0x231e2a;
  const picks = a => a[Math.floor(rng()*a.length)];
  let wall, pane, roof, root;
  const outside = [];
  function part(build) {
    const distant = !!root;
    root = new T.Group();
    if (distant) outside.push(root);
    wall = new Batch(lite); pane = new Batch(); roof = new Batch();
    build();
    // 先让近屋写入深度，遮挡后面的高廊。透明玻璃与灯在原来的顺序绘制。
    const plaster=wall.mesh(root,stone);
    if (!distant) plaster.renderOrder=-1;
    pane.mesh(root,glass,false);
    roof.mesh(root,tile);
    scene.add(root);
  }
  function line(a,b,c,r) { wall.beam(c,a,b,r); }
  function fence(x,y,z,w,h = .38) {
    for (const f of [.21,1]) wall.box(f===1 ? gold : green,x,y+h*f,z,w,.032,.046);
    const n = Math.ceil(w/.24);
    for (let i=0;i<=n;i++) {
      wall.box(green,x+w*(i/n-.5),y+h*.5,z,i%4 ? .024 : .054,h,.04);
    }
  }
  function vines(x,y,z,w,size = 1) {
    for (let j=0;j<w*7;j++) {
      const xx=x+(rng()-.5)*w, len=(.12+rng()**2*1.4)*size;
      const a=V(xx,y,z+.02), b=V(xx+.05*Math.sin(j),y-len,z+.12);
      line(a,b,0x484429,.0048);
      for (let i=0;i<8;i++) {
        const pos=V().lerpVectors(a,b,i/8), r=(.07+rng()*.07)*(1-i*.084);
        const color=picks([0x576839,0x89904e,0x335b53,0x92a146]);
        pos.x+=.34*r*Math.sin(i*4);
        foliage.ivy(pos,r,i%2?-1:1,color);
      }
    }
  }
  // 生长方向偏向湖心，树冠留出透光的空隙。
  function tree(x,y,z,s, lean) {
    const base=V(x,y,z), fork=V(x+lean*.22*s,y+.88*s,z);
    // 透过枝隙能看到长向与分叉。露台上给根留一圈石砌的土。
    const joint=base.clone().lerp(fork,.52).add(V(-.09*s*lean,0,.047*s));
    const bark=0x442a28;
    line(base,joint,bark,.106*s);
    line(joint,fork,wood,.075*s);
    for (let u=0;u<7;u++) {
      const a=u*2*Math.PI/7;
      const anchor=V(.242*Math.cos(a)*s,0,.211*Math.sin(a)*s).add(base);
      line(anchor,base.clone().lerp(joint,.46),bark,.025*s);
    }
    if(y>3) {
      wall.box(0x45302c,x,y+.053,z,.613,.17,.57);
      for(const u of [-1,1]) {
        wall.box(0x736966,x,y+.138,z+.3*u,.69,.109,.079);
        wall.box(0x665258,x+.3*u,y+.137,z,.078,.11,.551);
      }
    }
    for(let j=0;j<9;j++) {
      const a=j*2.4, r=(.38+rng()*.58)*s;
      const tip=fork.clone().add(V(Math.cos(a)*r+lean*.28*s,(.32+rng()*.7)*s,Math.sin(a)*r*.83));
      const bend=V().lerpVectors(fork,tip,.6);
      bend.y-=.13*s;
      line(fork,bend,dark,.045*s);
      line(bend,tip,wood,.024*s);
      for(let i=0;i<28;i++) {
        const p=tip.clone().add(V(rng()-.5,(rng()-.5)*.56,rng()-.5).multiplyScalar(.78*s));
        const size=(.05+rng()*.15)*s;
        const side=(p.x-fork.x)*.38+(p.y-fork.y)-.26*(p.z-fork.z);
        const light=smooth(-.03*s,1.38*s,side);
        const pigment=picks([0xa14b29,0xc95120,0xb7531b,0xe27925,0xe89e3f]);
        foliage.mass(p,size,pigment,light,lean);
        if(i%5===0) line(tip,p,0x45252a,.009*s);
        for(let j=0;j<10;j++) {
          const l=p.clone().add(V(rng()-.5,rng()-.4,rng()-.5).multiplyScalar(.47*s));
          const k=(.034+rng()*.089)*s;
          const angle=Math.atan2((rng()-.5)*1.9,lean);
          // 两档取色次数相同，保证后面的窗灯和树木落在原处。
          const tint=picks([0x963827,0xc44a22,0xdf6827,0xe17b24,0xf6ae40,0xffda6e]);
          if(!lite || j%2===0) foliage.leaf(l,k,angle,tint,light);
        }
      }
    }
  }
  const hinges = [];
  let swingBell;
  let sillGlow, bowl;
  function windowAt(x,y,z,w,h,lit, hero = false) {
    const frame=hero ? dark : green;
    if (!hero) wall.box(dark,x,y,z,w+.1,h+.12,.1);
    const light=lit ? picks([0xffb74d,0xffdc7d,0xff963f]) : 0x233c46;
    const panel=lit ? pane : wall;
    if (!hero) panel.box(light,x,y,z+.058,w,h,.03,0,0,.52);
    for (const s of [-1,1]) {
      wall.box(frame,x+s*w*.5,y,z+.08,.046,h+.11,.066);
      wall.box(hero ? wood : sand,x,y+s*(h*.5+.05),z+.075,w+.18,.078,.19);
    }
    if (!hero) {
      wall.box(frame,x,y,z+.08,.026,h,.048);
      wall.box(frame,x,y+.19*h,z+.08,w,.03,.048);
    } else {
      for (const s of [-1, 1]) {
        // 两片窗扇往屋里开。窗格、玻璃和插销共用铰链，种子经过中间的开口。
        const leaf = new T.Group(), sash = new Batch(), glazing = new Batch();
        leaf.name='旧窗扇';
        leaf.position.set(x + s * w * .5, y, z + .059);
        hinges.push({ leaf, s });
        const mid = -s * w * .25;
        glazing.box(0xffe699, mid, 0, -.014, w * .5 - .015, h - .011, .013, 0, 0, .44);
        for (const a of [0, .5, 1]) sash.box(wood, -s * w * .5 * a, 0, .01, .019, h, .036);
        for (const a of [-.5, .19, .5]) sash.box(wood, mid, a * h, .016, .51, .024, .037);
        for (const a of [-1,1]) sash.box(gold, -.053*s, a*.31, .039, .092,.024,.011);
        sash.box(gold,-.46*s,-.11,.04,.02,.084,.014);
        for(const yPin of [-.31,.31]) {
          for (const d of [-1,1]) sash.rock(0xf5c76f,(-.05+d*.024)*s,yPin,.045,.0052,.0049,.0049);
          sash.beam(0xd59b48,V(0,yPin-.034,.04),V(0,yPin+.034,.04),.009);
        }
        sash.beam(0xefbc66,V(-.46*s,-.116,.04),V(-.46*s,-.116,.066),.0068);
        sash.beam(0xbd8947,V(-.46*s,-.12,.064),V(-.46*s,-.079,.065),.006);
        for(const k of [0,1]) sash.box(0x976337,-s*(.017+.476*k),0,.0288,.0024,.86,.002);
        for(const k of [-1,1]) sash.box(0x754838,mid,h*.19+k*.017,.031,.49,.004,.004);
        sash.mesh(leaf,stone,false);
        glazing.mesh(leaf,warmPane,false);
        root.add(leaf);
        const shutter=x+s*w*.719;
        wall.box(green,shutter,y,z+.12,w*.34,h,.05,0,-s*.23);
        for(let i=0;i<10;i++) {
          const at = y+h*(i/10-.46);
          const zLou = z+.169;
          wall.box(i%4 ? 0x347378:0x376968,shutter,at,zLou,w*.309,.041,.044,0,-s*.23);
          wall.box(0x639796,shutter,at+.017,zLou+.021,w*.306,.004,.008,0,-s*.23);
          wall.box(0x143632,shutter,at-.019,zLou+.013,w*.31,.007,.024,0,-s*.23);
        }
      }
      sillGlow = lamp(root,halo,V(x,y,z+.24),3.5,.78);
      wall.box(wood,x,y-h*.5-.04,z-.23,1.31,.062,.98);
      wall.box(gold,x,y-h*.5-.045,z+.261,1.196,.005,.004);
      for(const s of [-1,1]) {
        const p=V(x+.56*s,y-h*.5-.062,z+.202);
        line(p,p.clone().add(V(0,-.123,-.174)),wood,.025);
        wall.box(gold,p.x,p.y-.002,p.z,.064,.019,.064);
        const shutter=x+s*w*.719;
        for (const a of [-1,1]) {
          wall.box(0x204841,shutter+a*s*.16,y,z+.172+a*.037,.026,h,.068,0,-s*.23);
          wall.box(0x427168,shutter+a*s*.16,y,z+.207+a*.037,.019,h,.004,0,-s*.23);
        }
        for (const side of [-1,1]) {
          const at=y+side*.387;
          wall.box(wood,shutter,at,z+.211,.347,.042,.029,0,-s*.23);
          wall.box(0x94612f,shutter,at,z+.226,.346,.018,.004,0,-s*.23);
          for(let j=0;j<3;j++) {
            const t=(j-1)*.137, u=shutter+t*s, v=z+.228+t*.234;
            wall.rock(0xd1a161,u,at,v,.007,.006,.009,t);
          }
        }
        for(const hPin of [-.31,.31]) {
          const at=x+.532*s;
          wall.box(0x865e3d,at,y+hPin,z+.127,.096,.035,.009);
          wall.box(0xd8a55b,at,y+hPin,z+.132,.078,.008,.004);
          line(V(at,y+hPin-.037,z+.139),V(at,y+hPin+.037,z+.139),gold,.012);
        }
      }
      // 窗楣的老铜条与窗台两端磨光的包角。水只挂在下唇。
      for (const s of [-1,1]) {
        const u=x+s*.579;
        wall.box(0xa46e35,u,y-h*.5-.039,z+.228,.045,.062,.071);
        wall.box(0xeab769,u,y-h*.5-.039,z+.264,.02,.016,.006);
        for(const a of [-1,1]) {
          const dy=y+h*.5+.051;
          wall.box(0x945836,u,dy+a*.028,z+.172,.088,.009,.014);
          wall.rock(gold,u,dy+a*.025,z+.182,.006,.007,.008);
        }
      }
      wall.box(0x86532e,x,y+h*.5+.045,z+.172,1.12,.009,.011);
      wall.box(0x3e2522,x,y+h*.5+.015,z+.151,1.27,.013,.044);
      wall.box(0x99714b,x,y-h*.5-.006,z-.22,1.21,.012,.96);
      const heights=Array.from({length:5},()=>.22+rng()*.15);
      bowl=sill(root,x,y-h/2,z,heights,lite);
    }
    if (!hero && lit && rng()>.74) lamp(root,halo,V(x,y,z+.12),w*3,.53);
  }

  // 弧形屋面，朝湖的一面缓缓垂下，檐口两端向上兜。
  function canopy(x,y,z,w,d,h) {
    const cols=Math.ceil(w/.22), rows=Math.ceil(d/.32);
    const point=(u,v,s,lift=0)=>V(x+u*w*.5, y+h*(1-v)**2+.22*u**4*v+lift, z+s*d*.5*v);
    for (const s of [-1,1]) {
      for (let i=0;i<cols;i++) {
        const u=i/cols*2-1, next=u+2/cols;
        for (let j=0;j<rows;j++) {
          const t=j/rows, b=(j+1)/rows;
          wall.face(green,point(u,t,s),point(u,b,s),point(next,b,s),point(next,t,s));
          const u0=u-(j%2)/cols, u1=u0+2/cols;
          const a=Math.max(-1,u0), e=Math.min(1,u1), mid=(a+e)*.5;
          const off=.032+rng()*.014, tip=b+(.1+rng()*.08)/rows;
          const p=point(a,t,s,.017), q=point(e,t,s,.017);
          const left=point(a,b,s,off), right=point(e,b,s,off);
          const ridge=point(mid,t,s,.024), end=point(mid,tip,s,off+.023);
          // 真实檐口的瓦尖就是滴水的出发点。前窗隔几片瓦留一股水，远处只留长檐的几处。
          if (s > 0 && j === rows - 1 && (z === 2.96 || (i%3 === 1 && z > -2.2))) {
            lips.push({ point: end, near: z === 2.96 });
          }
          roof.face(0xffffff,p,left,end,ridge);
          roof.face(0xffffff,ridge,end,right,q);
        }
        line(point(u,1,s),point(next,1,s),gold,.036);
      }
      for(const u of [-1,1]) {
        for(let j=0;j<rows;j++) {
          const a=point(u,j/rows,s), b=point(u,(j+1)/rows,s);
          wall.face(wood,a,b,V(b.x,y-.1,b.z),V(a.x,y-.1,a.z));
          line(a,b,gold,.042);
        }
      }
    }
    wall.box(gold,x,y+h+.024,z,w+.15,.075,.103);
    wall.box(wood,x,y-.08,z,w-.22,.16,d-.22);
  }
  function hall(x,y,z,w,h,d,floors, color=chalk, top=0) {
    wall.box(color,x,y+h*.5,z,w,h,d,0,0,.37);
    const dz=z+d*.5, count=Math.max(1,Math.floor(w/.86));
    for(let j=0;j<floors;j++) {
      const base=y+h*j/floors, cy=base+h*.51/floors;
      wall.box(old,x,base+.06,z,w+.18,.14,d+.18);
      wall.box(chalk,x,base+.15,z,w+.25,.06,d+.25);
      for(let i=0;i<count;i++) {
        const a=x+w*((i+.5)/count-.5);
        windowAt(a,cy,dz,w/count*.46,h/floors*.49,rng()>.5);
      }
      for (const s of [-1,1]) {
        for(let i=0;i<Math.floor(d);i++) {
          const b=z+d*((i+.5)/Math.floor(d)-.5);
          wall.box(green,x+s*w*.5,cy,b,.06,h/floors*.56,.43);
          if(rng()>.4) pane.box(0xffbc69,x+s*(w*.5+.03),cy,b,.02,h/floors*.46,.31);
        }
        wall.box(wood,x+s*(w*.5-.06),cy,dz,.085,h/floors,.14);
      }
    }
    wall.box(wood,x,y+h,z,w+.22,.15,d+.2);
    if(top) canopy(x,y+h+.12,z,w+.73,d+.76,top);
    else fence(x,y+h,z+d*.5,w);
  }
  // 石拱两侧的砖楔和拱腹都是真几何，水面和远山能穿过拱眼。
  function arch(x,y,z,r,spring,d, color=chalk) {
    const edge = r*.19, top=y+spring+r+edge;
    for (const s of [-1,1]) {
      const dx=x+s*(r+edge*.52);
      wall.box(color,dx,y+spring*.5,z,edge*1.1,spring,d);
      wall.box(old,dx,y+.14,z,edge*1.7,.3,d+.12);
      wall.box(sand,dx,y+spring,z,edge*1.53,.13,d+.17);
    }
    const at=(a,length,offset)=>V(x+Math.cos(a)*length,y+spring+Math.sin(a)*length,z+offset);
    for(let i=0;i<26;i++) {
      const a=Math.PI*i/26,b=Math.PI*(i+1)/26;
      const stoneColor = i%2 ? color : sand;
      const u=at(a,r,d*.5), v=at(b,r,d*.5);
      wall.face(old,u,v,at(b,r,-d*.5),at(a,r,-d*.5));
      for(const s of [-1,1]) {
        const az=s*d*.5;
        const p=at(a,r+edge,az), q=at(b,r+edge,az);
        wall.face(color,p,q,V(q.x,top,q.z),V(p.x,top,p.z));
        wall.face(stoneColor,at(a,r,az),at(b,r,az),q,p);
        line(p,q,gold,.022);
      }
    }
    wall.box(color,x,top,z,(r+edge)*2+.11,.13,d+.18);
  }
  function pier(x,y,z,w,d) {
    wall.box(mortar,x,y*.5-.21,z,w,y+.42,d);
    const rows=Math.ceil(y/.22), cols=Math.ceil(w/.56);
    for(let j=0;j<rows;j++) {
      for(let i=0;i<=cols;i++) {
        const a=Math.max(0,i-(j%2)*.5), b=Math.min(cols,i+1-(j%2)*.5);
        if(a===b) continue;
        wall.box(picks([old,0x977866,0x82716a,0xb09878]),x+w*((a+b)/cols*.5-.5),y*(j+.5)/rows,z+d*.5,
          w*(b-a)/cols-.013,y/rows-.013,.07+rng()*.064);
      }
    }
    wall.box(sand,x,y,z,w+.18,.12,d+.18);
    for(let j=0;j<w*6;j++) {
      const a=x+(rng()-.5)*w, r=.08+rng()*.29;
      wall.rock(picks([mortar,green,0x42554c]),a,.04,z+d*.5+rng()*.48,r*1.4,r*.93,r,j);
    }
  }
  function stair(x,y,z,w,n,h,d) {
    for(let i=0;i<n;i++) {
      wall.box(i%4 ? sand : old,x,y+h*i,z-i*d,w,h+.024,d+.015);
      wall.box(wood,x,y+h*i-.078,z-i*d,w-.05,.05,d*.88);
    }
    for(const s of [-1,1]) {
      const a=V(x+s*w*.48,y,z), b=V(a.x,y+(n-1)*h,z-(n-1)*d);
      line(a,b,wood,.064);
      a.y+=.46; b.y+=.46;
      line(a,b,gold,.024);
      for(let i=0;i<n;i+=2) wall.box(wood,a.x,y+i*h+.23,z-i*d,.047,.5,.047);
    }
  }
  // 从高廊往下看，拱桥上铺着维修过的木排。让拼接、湿色和铜钉都有落脚处。
  const boards=random(8728), plank=[0x693f35,0x613834,0x77503a,0x764638,0x663834,0x523437];
  function deck(z,front) {
    const shade = front ? 3.469 : 3.449;
    wall.box(dark,.94,shade-.062,z-1.145,4.115,.102,2.289);
    for(let k=0;k<12;k++){
      const x=.94+(k-5.5)*.341;
      const split=.73+boards()*.91;
      for(const [a,b] of [[0,split],[split,2.29]]){
        const h=shade+.004*boards();
        wall.box(plank[Math.floor(boards()*plank.length)],x,h,z-(a+b)*.5,.333,.07,b-a-.009);
        if(!lite) {
          for(const dx of [-.105,.105]) wall.box(0xa07550,x+dx,h+.037,z-a-.049,.016,.005,.016);
          const length=.06+boards()*.45;
          const p=V(x+(boards()-.5)*.24,h+.036,z-a-.11);
          wall.face(0x93604a,p,p.clone().add(V(.012,0,-length)),p.clone().add(V(-.003,0,-length*.74)));
        }
      }
    }
    for(const side of [-1,1]) {
      const x=.94+side*1.935;
      wall.box(0x5c4438,x,shade+.072,z-1.145,.234,.117,2.29);
      wall.box(0xb48546,x,shade+.14,z-1.145,.029,.017,2.29);
      for(let i=0;i<4;i++) {
        const p=V(x,shade+.11,z-i*.5725);
        line(p,p.clone().add(V(0,.32,0)),green,i?.018:.043);
      }
      for(const y of [.19,.42]) line(V(x,shade+y,z),V(x,shade+y,z-2.29),y>.3 ? gold : dark,.021);
    }
    for(const off of [-1.05,1.05]) wall.box(gold,.94+off,shade+.044,z-1.145,.022,.013,2.289);
  }
  function post(x,y,z,s=1,sillLamp=false) {
    wall.box(dark,x,y+.4*s,z,.06,.85*s,.06);
    wall.box(green,x,y+.075*s,z,.13,.209*s,.128);
    wall.box(gold,x,y+.172*s,z,.148,.045*s,.142);
    wall.box(gold,x,y+.77*s,z,.184,.025*s,.179);
    for(const dx of [-.064,.064])for(const dz of [-.064,.064])wall.box(wood,x+dx,y+.9*s,z+dz,.012,.26*s,.012);
    pane.box(0xffec9a,x,y+.9*s,z,.136,.25*s,.136);
    wall.box(gold,x,y+1.04*s,z,.21,.045,.21);
    if (sillLamp) {
      // 近窗这盏灯看得见叠边、铆钉和提环，远处灯的轮廓不变。
      for (const side of [-1,1]) {
        const a=x+side*.069;
        wall.box(0x87502a,a,y+.902,z+.07,.01,.28,.013);
        wall.box(0xf1ca7a,a+side*.004,y+.902,z+.077,.0027,.261,.0027);
        for (let j=0;j<2;j++) wall.rock(0xf3cc81,a,y+.771+j*.274,z+.107,.0054,.0054,.003);
        const edge=V(x+side*.11,y+1.07,z+.105);
        line(edge, V(x+side*.048,y+1.11,z+.051),0xcf9945,.009);
        line(edge, V(x+side*.11,y+1.07,z-.104),0xd9973c,.008);
      }
      for (let k=0;k<2;k++) {
        wall.box(0x72431f,x,y+.786+k*.229,z,.157,.009,.163);
        wall.box(0xffbf61,x,y+.79+k*.22,z+.083,.153,.003,.005);
        wall.box(0x5c3a25,x,y+.288+k*.395,z,.089,.018,.09);
        wall.box(0xc59349,x,y+.293+k*.395,z,.093,.006,.095);
      }
      // 小灯罩做成折面的铜盖，盖顶留一个提环。
      const trim=V(x,0,z);
      for (let j=0;j<4;j++) {
        const corner=(k,l)=>V((k===0||k===3?-1:1)*l,0,k<2?l:-l);
        const a=i=>trim.clone().add(corner(i%4,.11)).add(V(0,y+1.069,0));
        const b=i=>trim.clone().add(corner(i%4,.04)).add(V(0,y+1.112,0));
        wall.face([0x824c21,0xab7436,0x694028,0xc58838][j],a(j),a(j+1),b(j+1),b(j));
      }
      wall.box(gold,x,y+1.112,z,.083,.013,.083);
      const ring=u=>V(x+.029*Math.cos(u),y+1.139+.029*Math.sin(u),z);
      for (let i=0;i<14;i++)line(ring(TAU*i/14),ring(TAU*(i+1)/14),gold,.0038);
    }
    lamp(root,halo,V(x,y+.92*s,z+.1),1.21*s,.62);
  }

  // 桥的背面原来只有一条屋脊。让木排通到临水平台，栏杆在缺口处分开。
  // 浑仪的三层铜圈与书上的轨道互相照应。保留中心的空隙，从湖面仍看得到弧廊里的天光。
  function landing() {
    const x = .94, z = -15.13;
    for (const s of [-1, 1]) {
      for (let i=0;i<3;i++) post(x + s*1.85, 3.48, -7.78-i*3.03,.68);
      for (let i=0;i<2;i++) {
        const a = x+s*(1.39+i*.38);
        wall.box(old,a,3.7,z-.52,.53,.57,1.35);
        wall.box(wood,a,4,z-.52,.54,.067,1.38);
        for (let j=0;j<4;j++) {
          const b = z-.93+j*.28;
          const h = .29+.32*Math.sin(5.6*j+a)**2;
          const p = V(a,4.03,b), q = V(a+s*.18,4.01+h,b-.084);
          line(p,q,green,.019);
          for (let k=0;k<4;k++) {
            const base = p.clone().lerp(q,.18+.13*k);
            const side = k%2 ? 1 : -1;
            const tip = base.clone().add(V(side*.09,.11,(.023*k-.06)));
            wall.face(k%2 ? 0x4d6044 : 0x887344,base,tip,tip.clone().add(V(.028,-.12,.027)));
          }
        }
      }
      fence(x+s*1.52,3.51,z,.96,.54);
      post(x+s*1.03,3.49,z,.91);
      const o = x+s*1.66;
      wall.box(old,o,3.68,z+1.54,.39,.37,1.21);
      for (let j=0;j<3;j++) wall.box(wood,o+s*(j-1)*.129,3.89,z+1.54,.121,.053,1.26);
    }
    for(let j=0;j<5;j++) {
      wall.box(j%2?old:sand,x,3.51+.066*j,z+.58-j*.19,1.63,.074,.2);
      wall.box(gold,x,3.55+.066*j,z+.678-j*.19,1.63,.023,.029);
    }
    const center=V(x,4.69,z-.37);
    for(const [h,r] of [[3.86,.46],[3.92,.37],[4.01,.224]]) wall.box(h>3.9 ? wood : old,x,h,z-.37,r*2,.095,r*2);
    line(V(x,3.94,z-.37),center,green,.094);
    for (let j=0;j<3;j++) {
      const tilt = new T.Euler(.16+j*.83,.22+.32*j,.3-.57*j);
      const at = (a,r)=>V(Math.sin(a)*r,Math.cos(a)*r,0).applyEuler(tilt).add(center);
      const r=.72-.109*j;
      for (let i=0;i<36;i++) {
        const a=i*Math.PI/18;
        line(at(a,r),at(a+Math.PI/18,r),j===1 ? green : gold,.026);
        if(!j && i%3===0)line(at(a,r),at(a,r+.078),gold,.019);
      }
    }
    for(const k of [-1,1]) line(center,center.clone().add(V(k*.24,k*.83,0)),gold,.024);
    wall.rock(gold,x,4.69,z-.37,.132,.134,.126);
    for(let i=0;i<56;i++) {
      const a=i*Math.PI/28, r=1.42;
      const p=t=>V(x+r*Math.cos(t),3.52,-9.42+r*Math.sin(t));
      line(p(a),p(a+Math.PI/28),i%8===0?green:gold,.012);
      if(i%7===0) line(p(a),V(x+1.2*Math.cos(a),3.52,-9.42+1.2*Math.sin(a)),gold,.018);
    }
  }

  // 码头、矮屋与窗从头到尾固定在原地。
  part(()=>{
    pier(-2.94,.68,3,4.68,2.68);
    // 四边围出原来那扇窗的位置，窗台后的书房留空。背墙、侧墙和天花板封住从窗洞看出去的缝。
    const plaster = 0xe3bd92;
    for (const s of [-1, 1]) {
      wall.box(plaster,-2.85+s*.9,1.5,3.84,.78,1.61,.1);
      wall.box(plaster,-2.85+s*1.24,1.5,2.94,.1,1.61,1.82);
    }
    wall.box(plaster,-2.85,.88,3.84,1.02,.37,.1);
    wall.box(plaster,-2.85,2.13,3.84,1.02,.35,.1);
    wall.box(wood,-2.85,1.5,2.085,2.53,1.61,.095);
    wall.box(dark,-2.85,2.248,2.96,2.58,.1,1.86);
    for (const s of [-1,1]) {
      wall.box(wood,-2.85+1.23*s,1.47,3.91,.134,1.64,.15);
      wall.box(wood,-2.85,1.47+s*.73,3.91,2.58,.114,.15);
    }
    windowAt(-2.85,1.51,3.90,1.02,.89,true,true);
    canopy(-2.85,2.31,2.96,3.32,2.66,.85);
    wall.box(old,-3.86,2.72,2.75,.34,1.2,.42);
    wall.box(sand,-3.86,3.32,2.75,.45,.11,.51);
    stair(-1.1,.035,5.52,.83,6,.118,.25);
    fence(-4.67,.75,4.36,1.08);
    post(-1.62,.74,4.28,1,true);
    vines(-4.37,.77,4.35,1.18,.51);
    vines(-1.82,2.44,4.3,.71,.43);
    tree(-4.93,.76,3.53,1.27,-1);
    for(let i=0;i<12;i++) {
      const x=-2.88+(i-5.5)*.12;
      wall.box(i%3 ? old : wood,x,.19,5.68,.115,.11,2.54);
    }
    for(const z of [4.63,5.69,6.77]) for(const x of [-3.55,-2.2]) wall.box(wood,x,.146,z,.103,.56,.115);
    stair(-2.88,.26,5.04,1.12,4,.123,.18);
    post(-3.55,.3,6.77,.7);
    // 进门前的磨损、补过的板和晾起的布。只在近处看得见。
    const detail=random(911);
    for(let j=0;j<96;j++){
      const x=-2.85+(detail()-.5)*1.09;
      const z=5.09+detail()*1.83;
      line(V(x,.247,z),V(x+.006,.247,z-.085*detail()),dark,.002);
    }
    for(const s of [-1,1]) {
      for(let i=0;i<7;i++) {
        const a=V(-2.85+s*1.212,.94+i*.152,3.995);
        line(a,a.clone().add(V(s*.017,.109,0)),dark,.004);
      }
    }
    // 从檐梁向外伸出的一段铜钩，末端正好是风铃的支点。
    line(V(-1.88,2.18,4.04),V(-1.88,2.173,4.285),gold,.008);
    line(V(-1.88,2.173,4.285),V(-1.88,2.12,4.285),gold,.005);
    swingBell=windBell(root,lite);
  });
  part(()=>{
    pier(-5.16,1.53,.34,5.75,3.79);
    pier(-8.15,.68,.17,2.04,2.89);
    hall(-5.83,1.58,.32,3.21,1.69,3.34,1,sand);
    stair(-5.85,.79,4.68,1.01,7,.13,.37);
    fence(-6.89,1.61,2.38,1.02);
    tree(-8.31,.71,.26,1.38,-1);
    vines(-7.36,1.65,2.28,1.61);
    // 拱洞一路通向背面。前面留空，暗处的窗越走近越清楚。
    for (let i=0;i<4;i++) {
      const z=1.38-i*2.29;
      arch(.94,-.21,z,1.72,1.48,.75,i ? old : chalk);
      post(2.43,3.41,z,.9);
      if(i<3) {
        deck(z,true);
        for(const x of [-.95,2.84]) wall.box(old,x,.22,z-1.18,.48,.4,2.32);
        line(V(.94,2.98,z),V(.94,2.67,z),wood,.025);
        pane.box(0xffcf81,.94,2.67,z,.11,.23,.11);
        wall.box(gold,.94,2.82,z,.19,.047,.19);
        wall.box(wood,.94,2.54,z,.14,.03,.14);
        for(const s of [-1,1]) {
          const dx=.94+s*1.58;
          line(V(dx,.61,z),V(dx,.61,z-2.3),gold,.016);
          line(V(dx,.36,z),V(dx,.66,z),wood,.049);
          vines(dx,3.12,z+.46,.47,.72);
          if(i%2 || s===1) {
            post(dx,.33,z-.79,.71);
            wall.box(wood,dx,.31,z-.79,.31,.17,.37);
          }
        }
        lamp(root,halo,V(.94,2.64,z+.17),1.27);
      }
    }
    fence(.94,3.41,1.89,4.03);
    vines(2.11,3.46,1.87,1.36,.69);
    // 走到拱下，细小的窗、上锁的门和倒影一直延伸到最里侧。
    for (let i=4;i<8;i++) {
      const z=1.38-i*2.29;
      arch(.94,-.21,z,1.72,1.48,.71,mortar);
      deck(z+2.29,false);
      for(const s of [-1,1]) {
        const dx=.94+s*1.87;
        wall.box(old,dx,1.59,z+1.11,.26,3.28,2.4);
        pane.box(i%2 ? 0xffbd66 : 0x588383,dx-.14*s,1.34,z+1.04,.042,1.2,.9);
        wall.box(wood,dx-.17*s,1.34,z+1.04,.061,1.3,.06);
        wall.box(dark,dx-.17*s,1.61,z+1.04,.061,.047,.99);
        wall.box(mortar,dx,.06,z+1.04,.67,.38,2.33);
      }
      line(V(.94,2.92,z),V(.94,2.56,z),wood,.02);
      pane.rock(0xffcf74,.94,2.51,z,.093,.15,.093);
      lamp(root,halo,V(.94,2.51,z+.15),1.89);
    }
    hall(.94,.11,-16.62,4.28,3.32,1.14,2,mortar,.26);
    landing();
    wall.box(wood,.94,1.21,-15.91,1.34,2.42,.195);
    wall.box(dark,.94,1.21,-15.79,1.21,2.34,.06);
    pane.box(0xffdc91,.94,1.15,-15.745,.033,2.31,.02);
    lamp(root,halo,V(.94,1,-15.7),3.31);
    hall(-2.73,.12,-1.22,3.34,3.56,4.64,2,chalk);
    pier(5.51,1.24,-.88,5.1,5.42);
    pier(8.49,.63,-1.53,1.79,4.28);
    hall(4.77,1.31,.19,3.43,2.04,2.92,1,old,.75);
    stair(6.87,.11,4.12,1.17,9,.14,.28);
    tree(7.65,1.32,.1,1.34,1);
    vines(4.22,1.35,1.91,1.64);
    post(3.12,1.29,1.92);
    post(7.65,1.31,1.87);
    arch(9.95,-.32,-1.32,1.04,.54,.57,sand);
    fence(9.95,1.53,-1,2.6,.27);
    pier(11.38,1.48,-1.32,.91,1.43);
    post(11.39,1.53,-.99,.7);
  });
  part(()=>{
    hall(-4.27,3.42,-.88,3.51,4.88,3.02,3,chalk,1.13);
    hall(-6.45,3.27,-.52,1.94,3.28,2.61,2,old,.66);
    hall(-3.23,3.6,1.01,2.95,1.72,1.75,1,sand);
    hall(-5.13,3.26,1.23,1.49,2.52,1.62,2,chalk,.67);
    for(const [x,y,z,w] of [[-4.24,6.69,1.01,4.02],[-3.19,5.38,2.04,3.71],[-6.52,4.91,1.09,2.33]]) {
      wall.box(wood,x,y,z-.29,w,.16,.95);
      wall.box(sand,x,y+.08,z-.29,w+.13,.07,.99);
      fence(x,y+.12,z+.19,w);
      vines(x-w*.29,y+.17,z+.2,1.08,.86);
    }
    tree(-2.83,5.48,1.39,1.04,1);
    const cord=u=>V(-6.57+3.31*u,6.91+.21*u-.23*Math.sin(u*Math.PI),1.52);
    for(let j=0;j<22;j++) line(cord(j/22),cord((j+1)/22),dark,.009);
    for(const [u,c,h] of [[.11,0xe1cda8,.34],[.27,0x4e8893,.44],[.5,0x689488,.27],[.68,0xdbbb86,.52]]) {
      for(let j=0;j<8;j++){
        const top=k=>cord(u+k*.011);
        const hem=k=>top(k).add(V(.076,-h+.012*Math.cos(k),.11+.028*Math.sin(k*2.8)));
        wall.face(c,top(j),top(j+1),hem(j+1),hem(j));
      }
    }
    stair(-1.61,3.45,1.93,.78,14,.147,.22);
    wall.box(old,-1.58,5.47,-1.42,1.76,.18,1.34);
    wall.box(old,-1.57,4.31,-1.66,.74,2.21,.82);
    post(-1.05,5.57,-1.16);
    hall(5.65,3.4,-2.21,3.34,1.72,2.25,1,chalk);
    hall(7.25,1.27,-2.47,1.64,4.29,2.73,3,sand,.75);
    hall(5.96,5.13,-2.28,1.97,1.32,1.84,1,old,.58);
    vines(4.63,5.18,-1.06,1.26);
    tree(4.3,5.18,-1.8,.81,-1);
    // 从两边房间通往中间的细桥，让高处仍看得见最早的屋子。
    const span = u=>V(-1.4+5.49*u,5.49-.33*u-.65*Math.sin(u*Math.PI),-1.76);
    for(const x of [.06,.19,.43,.53,.62,.71,.816,.861]){
      crown.push({at:d=>span(x+d/5.49).add(V(0,0,.465)),width:.129+.11*x,drop:1.33+.61*x,tilt:.13*x});
    }
    for(let i=0;i<32;i++) {
      const a=span(i/32), b=span((i+1)/32);
      wall.beam(wood,a,b,.15,.82);
      for (const d of [-.39,.39]) {
        const p=a.clone().add(V(0,.096,d)), q=b.clone().add(V(0,.096,d));
        line(p,q,d<0?dark:wood,.035);
        if (d<0) {
          line(p,p.clone().add(V(0,.358,0)),green,.019);
          line(p.add(V(0,.369,0)),q.add(V(0,.369,0)),gold,.021);
        }
      }
      a.z+=.38; b.z+=.38;
      line(a,a.clone().add(V(0,.43,0)),green,.02);
      line(a.add(V(0,.45,0)),b.add(V(0,.45,0)),gold,.025);
    }
    for(let i=0;i<3;i++) {
      const a=span(.38+i*.1);
      line(a,a.clone().add(V(0,-.44,0)),green,.012);
      a.y-=.49;
      pane.rock(0xffd074,a.x,a.y,a.z,.07,.12,.07);
      lamp(root,halo,a,1.2);
    }
  });
  part(()=>{
    // 高廊绕过一片空天。内弧、彩瓦、分段窗棂和外侧的细轨共用一条空间曲线。
    const arc=(u,r,d=0)=>{
      const a=(.977-1.018*u)*Math.PI;
      return V(.32+r*Math.cos(a),4.45+r*Math.sin(a),-2.71+1.29*Math.sin(3.9*u)+d);
    };
    const n=108;
    for(let j=0;j<n;j++) {
      const a=(r,d)=>arc(j/n,r,d), b=(r,d)=>arc((j+1)/n,r,d);
      for(const d of [-.55,.55]) {
        wall.face(j%7===0 ? old : chalk,a(6.65,d),b(6.65,d),b(6.91,d),a(6.91,d));
        const panel = rng()<.30 ? pane : wall;
        panel.face(panel===pane ? picks([0xf78839,0xffbf6d]) : green,
          a(6.91,d),b(6.91,d),b(7.51,d),a(7.51,d));
        wall.beam(j%5 ? sand : chalk,a(6.8,d),a(7.64,d),j%5 ? .049 : .117,.115);
        line(a(6.91,d),b(6.91,d),gold,.035);
        line(a(7.39,d),b(7.39,d),gold,.017);
        wall.face(wood,a(7.51,d),b(7.51,d),b(7.61,d),a(7.61,d));
        roof.face(0xffffff,a(7.63,d*1.35),b(7.63,d*1.35),b(7.95,0),a(7.95,0));
        line(a(7.63,d*1.36),b(7.63,d*1.36),gold,.04);
      }
      wall.face(old,a(6.65,-.55),b(6.65,-.55),b(6.65,.55),a(6.65,.55));
      line(a(7.99,0),b(7.99,0),gold,.053);
      line(a(6.22,.35),b(6.22,.35),gold,.021);
      line(a(8.46,-.3),b(8.46,-.3),gold,.018);
      if(j%5===0) {
        line(a(6.22,.35),a(6.68,.35),old,.041);
        line(a(7.92,0),a(8.46,-.3),gold,.028);
        line(a(6.68,-.59),a(6.68,.59),sand,.11);
      }
      if([27,29,32,38,71,72,76,85].includes(j)) {
        const p=a(6.57,.26);
        const below=p.clone().add(V(0,-.72-rng()*2.11,0));
        line(p,below,gold,.011);
        pane.rock(0xffd78c,below.x,below.y,below.z,.071,.14,.071);
        lamp(root,halo,below,1.32,.88);
      }
      if([23,36,64,79,82].includes(j)) {
        const p=a(6.82,.63);
        vines(p.x,p.y,p.z,1,.98);
      }
    }
    // 只有前沿外挑的一段会在空中垂水。不同破口有不同的宽度和落差。
    for(const [j,w,drop] of [[25,.54,3.47],[31,.26,3.67],[37,.59,4.34],[43,.27,3.78],
      [47,.21,1.69],[58,.47,3.23],[62,.232,4.68],[65,.51,4.371],[71,.375,3.76],[78,.48,3.56],[86,.28,1.91]]) {
      const center=j/n;
      crown.push({at:d=>arc(center+d/24,7.613,.787),width:w,drop,tilt:Math.sin(center*9.3)*.39});
    }
    // 高处的望台偏向一边，收尾留低。
    hall(-4.69,8.84,-1.9,1.69,2.29,1.54,1,sand,.61);
    wall.box(gold,-4.68,11.89,-1.88,.043,2.1,.05);
    wall.rock(gold,-4.68,12.99,-1.88,.08,.11,.08);
    for(let i=0;i<31;i++) {
      const pos=(u,lower)=>V(-4.68-u*2.6,12.81-.38*u+.14*Math.sin(7*u)-lower*(1-u**3)*.44,-1.88+.21*Math.sin(10*u));
      wall.face(0xc73e21,pos(i/31,0),pos(i/31,1),pos((i+1)/31,1),pos((i+1)/31,0));
    }
  });
  // 2026-12-29，入口改为旧窗。拱下仍留一扇关着的门。
  const stir = foliage.finish(scene);
  const open=withGate ? gate(scene,stone) : ()=>{};
  const runoff = eaveWater(scene, lips, lite);
  const hanging = cascades(scene, lips, crown, lite);
  const cold=new T.Color(0x597783);
  // 从下面看，只有最早那扇窗里有灯。其余的暮色沿着退水逐渐亮起来。
  const lanterns = [], white = new T.Color(0xffffff), evening = new T.Color(0x0c1d2b);
  scene.traverse(obj => {
    if (obj.isSprite && obj !== sillGlow) lanterns.push([obj.material, obj.material.opacity]);
  });
  const update=(progress,push,time,openedAt,air=0,inside=false,motion=1,turn=0)=>{
    swingBell(time,air,inside,motion);
    stir(time,inside);
    bowl.visible = !inside;
    for (const block of outside) block.visible = !inside;
    for (const {leaf,s} of hinges) leaf.rotation.y = -s * air * (s > 0 ? 1.47 : 1.56);
    const dusk = smooth(2.71, 5.95, progress);
    glass.color.copy(evening).lerp(white, dusk);
    for (const [material, glow] of lanterns) material.opacity = glow * dusk;
    sillGlow.material.opacity = .78 * (1 - smooth(0,.75,air));
    warmPane.color.set(0xfff7e1).lerp(cold, smooth(.03,.87,air));
    warmPane.opacity = 1 - .78 * smooth(.03,.91,air);
    wetGlass.value = Math.max(0,progress-2.46);
    drain.value=Math.max(0,progress-2.46);
    runoff(progress, inside);
    hanging(progress,turn,inside);
    open(push,time,openedAt);
  };
  update.contacts=hanging.contacts;
  return update;
}

// 两扇旧木门沿拱洞里的立轴转动。门环、铜箍和门钉与门板共用转轴。
function gate(scene,stone){
  const rng=random(1469),leaves=[];
  for(const sign of [-1,1]){
    const leaf=new T.Group(),wood=new Batch();
    leaf.position.set(.94+sign*1.69,0,-.82);
    const brass=new T.MeshStandardMaterial({color:0xc58241,roughness:.26,metalness:.36});
    for(let j=0;j<14;j++){
      const x=(j+.5)*.12,h=1.29+Math.sqrt(1.7**2-(1.69-x)**2);
      wood.box(j%3===1 ? 0x704338 : 0x533434,x,h/2,0,.118,h,.11);
      for(let i=0;i<13;i++){
        const u=x+(rng()-.5)*.112,y=h*rng();
        wood.beam(i%4 ? 0x352228 : 0x905239,V(u,y,.056),V(u+.005,Math.max(0,y-rng()*.55),.056),.003);
      }
    }
    for(const x of [.06,1.62]) wood.box(0x331f26,x,x<.1 ? .83 : 1.5,.07,.11,x<.1 ? 1.66 : 2.96,.047);
    for(const y of [.36,1.65,2.14]){
      const x=y>2 ? .34 : .08;
      wood.box(0x291f28,(1.64+x)*.5,y,.078,1.64-x,.086,.067);
      wood.box(0xb46a3f,(1.64+x)*.5,y+.033,.114,1.64-x,.008,.01);
      for(let k=x+.048;k<1.63;k+=.195) wood.rock(0xb37144,k,y,.12,.02,.022,.015);
    }
    wood.box(0x342433,1.43,1.19,.086,.21,.37,.03);
    wood.rock(0xeeae62,1.43,1.24,.12,.065,.078,.068);
    const ring=new T.Mesh(new T.TorusGeometry(.112,.017,10,40),brass);
    ring.position.set(1.43,1.135,.175);
    leaf.add(ring);
    wood.mesh(leaf,stone);
    leaf.scale.x=-sign;
    scene.add(leaf);
    leaves.push({leaf,sign,ring});
  }
  // 水先从钉头分两路沿环爬到下缘。离开铜环后只保留离手时的速度。
  const drops=ringWater(scene);
  return (amount,t,openedAt)=>{
    drops.begin();
    for(const {leaf,sign,ring} of leaves){
      leaf.rotation.y=turn(sign,amount);
      ring.rotation.x=swing(amount);
      drops.trace(sign,t,openedAt);
    }
    drops.end();
  };
}

const turn=(sign,q)=>-sign*1.43*smooth(sign<0 ? .09 : 0,sign<0 ? 1 : .89,q);
const swing=q=>-.08-Math.sin(q*Math.PI*3)*.34*(1-q);

// 水线越过每一道檐口之后，先是急落的短串，近窗的一两股拖到最后才脱离。
// 屋瓦的落点、挂滴处的鼓起与下落都用同一处坐标。飞进窗以后不再计算。
function eaveWater(root, lips, lite) {
  const rng = random(11342);
  const sources = lips.map(({point,near}) => ({
    point, near, radius: near ? .0052 + .0047*rng() : .018 + .013*rng(),
    lag: .21*rng(), phase: rng(), rate: 1.32 + .87*rng(),
    end: near ? 18.1 + rng()*3 : 7.1 + rng()*3.4,
    floor: near ? .75 : Math.max(0, point.y - 1.45 - 2.63*rng()),
  }));
  // 横着的铜包边聚水，滴子依次离开窗台底部。和瓦上同一份时钟、同一套落体。
  for(const offset of [-.53,-.33,-.284,-.132,.076,.155,.42,.521]) {
    sources.push({point:V(-2.85+offset,.994,4.155),near:true,radius:.0048+.003*rng(),
      lag:rng()*.26,phase:rng(),rate:.76+.46*rng(),end:20.1+rng()*1.9,floor:.75});
  }
  // 百叶朝两侧轻转，滴子挂在每一片的低唇，落下不过下一片的宽度。
  const caught = [];
  for (const s of [-1,1]) for (let row=1;row<10;row++) {
    const y=1.51+.89*(row/10-.46)-.022;
    for(let j=0; j<3; j++) {
      if (rng()>.76) continue;
      const u=.094*(j-1)+.066*(rng()-.5);
      const p=V(-2.85+s*1.02*.719+u-.005*s,y,4.092+u*s*.234);
      caught.push({ p, r:.0017+.0036*rng(), phase:rng(), rate:.073+.26*rng() });
    }
  }
  const drops = ringWater(root, sources.length * 8 + caught.length, lite);
  const p = V();
  return (progress, inside) => {
    drops.begin();
    if (!inside && progress > 2.51) {
      if(progress>3.5) {
        const wet=smooth(3.5,4.51,progress);
        for(const {p:point,r,phase,rate} of caught) {
          const v=(progress*rate+phase)%1;
          const mass=smooth(0,.88,v), fall=smooth(.92,1.,v);
          const radius=r*wet*(.31+.69*mass)*(1.-.86*fall*fall);
          p.copy(point);
          p.y-=radius*(.91+.49*mass)+.035*fall*fall;
          p.z+=.014*fall;
          drops.bead(p,radius,radius*(1.+.43*mass+1.54*fall));
        }
      }
      for (const {point,near,radius,lag,phase,rate,end,floor} of sources) {
        const age = progress - (3.9 - .101 * point.y) - lag;
        if (age < 0 || age >= end) continue;
        const wet = smooth(0,.36,age) * (1 - smooth(end - 2.1,end,age));
        const rush = 1 - smooth(.12,2.64,age);
        // 前一阵流得快，此后水珠在瓦沿越挂越久。用周期积分避免变速时跳帧。
        const cycles = u => phase + rate * (.58*u + 2.31*(1-Math.exp(-u*1.31)));
        const clock = cycles(age), current = Math.floor(clock);
        const mass = smooth(.06,.91,clock - current);
        const size = radius * wet * (.77 + .59*rush);
        p.copy(point);
        // 先让椭球的顶端咬住铜边或瓦尖。离开时沿用最后一次饱满的长度与落点。
        const length = size * (.66 + 1.69 * mass);
        p.y -= length * .86;
        drops.bead(p, size * (.49 + .51 * mass), length);
        for (let j = 0; j < 3; j++) {
          const cycle = current - j;
          if (cycle <= phase || cycles(Math.max(0,age-1)) > cycle) continue;
          let birth = age;
          for (let i = 0; i < 4; i++) {
            birth -= (cycles(birth)-cycle) / (rate * (.58 + 3.0261 * Math.exp(-1.31*birth)));
            birth = Math.max(0,birth);
          }
          const dt = Math.max(0, age-birth);
          const fall = (near ? .14 : .27) + .95*rush;
          for (let k = 0; k < 2; k++) {
            const t = dt - .049*k;
            if (t < 0 || (k && rush < .083)) continue;
            p.copy(point);
            p.x += t * (.031 + .13*rush) * Math.sin(25*phase + cycle);
            p.y -= size*2.021 + (4.905*t + fall)*t;
            p.z += (.073 + .26*rush) * t;
            if (p.y < floor) continue;
            const r = size * (1-.56*k) * smooth(0,.15,p.y-floor);
            drops.bead(p, r, r * (1.46 + .92*t + 3.21*rush));
          }
        }
      }
    }
    drops.end();
  };
}

function ringWater(root, capacity=48, lite=false){
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`varying vec3 n;
      void main(){
        // 椭球的法线按三个主轴的倒数缩放。
        vec3 size=vec3(instanceMatrix[0].x,instanceMatrix[1].y,instanceMatrix[2].z);
        n=normalMatrix*normalize(normal/max(size,vec3(.00001)));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`varying vec3 n;
      void main(){
        vec3 u=normalize(n);
        float edge=pow(max(0.,1.-abs(u.z)),2.);
        float glint=pow(max(0.,dot(u,normalize(vec3(-.52,.65,1.)))),12.);
        vec3 c=mix(vec3(.009,.037,.054),vec3(.47,.81,.99),edge);
        c+=vec3(1.,.89,.66)*(2.1*glint+.43*smoothstep(.49,.94,-u.y));
        gl_FragColor=vec4(c,.39+.36*edge+.57*glint);
        #include <colorspace_fragment>
      }`
  });
  const beads=new T.InstancedMesh(new T.SphereGeometry(1,lite ? 5 : 8,lite ? 4 : 6),mat,capacity);
  beads.frustumCulled=false;
  root.add(beads);
  const m=new T.Matrix4();
  function bead(p,r,h){
    if(r<.0007) return;
    m.makeScale(r,h,r).setPosition(p);
    beads.setMatrixAt(beads.count++,m);
  }
  function trace(sign,t,openedAt){
    const onRing=(when,a)=>{
      const q=smooth(0,1.72,when-openedAt);
      return V(.122*Math.sin(a),-.122*Math.cos(a),.014).applyAxisAngle(V(1,0,0),swing(q))
        .add(V(1.43,1.135,.175)).multiply(V(-sign,1,1))
        .applyAxisAngle(V(0,1,0),turn(sign,q)).add(V(.94+sign*1.69,0,-.82));
    };
    const period=sign<0 ? 1.14 : 1.33;
    const phase=(t+(sign<0 ? .24 : .61))%period;
    for(const s of [-1,1]) for(let i=0;i<6;i++){
      const k=(phase/period+.13*i+(s+1)*.16)%1;
      const a=s*3.1*(1-smooth(0,1,k));
      const r=.004+.007*k;
      bead(onRing(t,a),r,r*1.32);
    }
    const mass=smooth(.09,period,phase);
    const p=onRing(t,0);
    p.y-=mass*.027;
    bead(p,.023*mass,.041*mass);
    if(phase<.52){
      const when=t-phase,release=onRing(when,0);
      const velocity=release.clone().sub(onRing(when-.01,0)).multiplyScalar(100);
      for(const lag of [0,.041,.082]){
        const dt=phase-lag;
        if(dt<0) continue;
        const q=release.clone().addScaledVector(velocity,dt);
        q.y-=.027+4.905*dt*dt;
        const r=.021*(1-lag*9);
        if(q.y>0) bead(q,r,r*(1.36+dt*1.53));
      }
    }
  }
  return {begin(){beads.count=0;},trace,bead,end(){
    beads.visible = beads.count > 0;
    if (beads.visible) beads.instanceMatrix.needsUpdate=true;
  }};
}
