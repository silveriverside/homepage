// 放映机与它唯一的一根胶片。两个卷盘、片门、导轮共用走片长度，
// 观众可以在一格上停住，海停了，房间里亮着的灯和尘埃还在。
import * as T from 'three';
import { V, TAU, Batch, random, smooth, lamp } from '../../lib/geometry.js';

const honey=0xc4874b,ink=0x24212a,ash=0x463330,rim=0xede0ad;
const zAxis=V(0,0,1),vertical=V(0,1,0);
export function rimAt(b,x,y,z,r,w,c=honey,normal=zAxis) {
  b.add(new T.TorusGeometry(r,w,6,r>.18?64:26),c,V(x,y,z),V(1,1,1),
    new T.Quaternion().setFromUnitVectors(zAxis,normal));
}

export function disc(b,c,x,y,z,r,d,direction=zAxis) {
  const l=new T.CylinderGeometry(r,r,d,r>.14?58:23);
  b.add(l,c,V(x,y,z),V(1,1,1),new T.Quaternion().setFromUnitVectors(vertical,direction));
}

// 桌面上的落影，分开接触处的暗边和较远的半影。
export function contact(root,x,y,z,w,d,opacity=.8,slope=-Math.PI/2) {
  const shade=new T.Mesh(new T.PlaneGeometry(w,d),new T.ShaderMaterial({
    uniforms:{density:{value:opacity}},transparent:true,depthWrite:false,
    vertexShader:`varying vec2 xy;void main(){
      xy=(uv-.5)*2.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 xy;
      uniform float density;
      void main(){
        vec2 r=abs(xy);
        float d=length(max((r-vec2(.53,.25))*vec2(2.36,1.24),vec2(0.)));
        float ao=1.-smoothstep(.21,.89,d);
        float a=1.-smoothstep(.0,.99,d);
        gl_FragColor=vec4(vec3(.014,.006,.017),(.46*a+.54*ao)*density);
      }`
  }));
  shade.position.set(x,y,z);shade.rotation.x=slope;
  root.add(shade);
  return shade;
}

export function patina(rough=.39) {
  const m=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:rough,metalness:.37});
  m.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 local,localN;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      local=position;localN=normalize(normalMatrix*normal);
    `);
    shader.fragmentShader='varying vec3 local,localN;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float rings=sin(length(local.xy)*286.)*.5+.5;
      vec2 uvp=local.xy+.513*local.zy;
      float dust=fract(sin(dot(floor(uvp*974.),vec2(31.17,11.89)))*6761.);
      float skin=sin(uvp.y*241.+sin(407.*uvp.x))*sin(uvp.x*313.);
      float vein=sin(uvp.y*401.+uvp.x*67.+2.*sin(uvp.x*91.));
      diffuseColor.rgb*=.83+.11*skin+.071*vein+.17*dust+.13*rings;
      float light=.41+.55*max(.0,dot(localN,normalize(vec3(.52,.74,.12))));
      diffuseColor.rgb+=light*diffuseColor.rgb*vec3(.89,.83,.46);
      diffuseColor.rgb+=vec3(.15,.104,.08)*pow(dust,18.)*max(0.,vein);
    `);
  };
  return m;
}

function spool(r,fill,metal) {
  const unit=new T.Group(),b=new Batch();
  // 胶卷从两片薄盘之间露出来。盘面上的六个圆角长孔切到底。
  disc(b,0x20161a,0,0,0,fill,.061);
  for(let i=0;i<11;i++)rimAt(b,0,0,.033,.105+(fill-.108)*(i/10),.00146,i%3?0x694230:0xa37148);
  for(const z of [-.046,.046]){
    for(const rr of [.075,.295,.327,.349])rimAt(b,0,0,z,rr,rr>.345?.007:.0047);
    const disk=new T.Shape();
    disk.absarc(0,0,r,0,TAU);
    for(let i=0;i<6;i++){
      const a=i*TAU/6;
      const hole=new T.Path();
      hole.absarc(.202*Math.cos(a),.202*Math.sin(a),.087,0,TAU,true);
      disk.holes.push(hole);
      const c=.201*Math.cos(a),d=.201*Math.sin(a);
      rimAt(b,c,d,z+.007,.087,.0031,rim);
      const x=.316*Math.cos(a),y=.316*Math.sin(a);
      disc(b,rim,x,y,z+.007,.0068,.004);
      b.box(ash,x,y,z+.011,.008,.0018,.002,a+.73);
    }
    const diskMesh=new T.ExtrudeGeometry(disk,{depth:.009,curveSegments:15,bevelEnabled:false});
    b.add(diskMesh,z>0?0x9e7045:0x3a2b28,V(0,0,z-.005),V(1,1,1));
    for(let i=0;i<42;i++) {
      const a=i*TAU/42;
      b.box(i%7?honey:rim,.311*Math.cos(a),.311*Math.sin(a),z+.006,.018,.003,.002,a);
    }
  }
  disc(b,0x53372c,0,0,0,.065,.123);
  disc(b,honey,0,0,.067,.042,.019);
  disc(b,rim,0,0,.081,.017,.024);
  b.box(0x54331d,0,0,.094,.018,.004,.003,.81);
  b.mesh(unit,metal,false);
  return unit;
}

function tape(root,c) {
  const geometry=new T.BufferGeometry(),p=[],uv=[],index=[];
  let distance=0,last;
  const kurve=new T.CatmullRomCurve3(c,false,'centripetal');
  for(let i=0;i<=120;i++) {
    const u=i/120,v=kurve.getPoint(u),d=kurve.getTangent(u);
    if(last)distance+=last.distanceTo(v);
    const side=V(-d.y,d.x,0).normalize();
    for(const sign of [-1,1]){
      const pt=v.clone().addScaledVector(side,.021*sign);pt.z+=.015*sign;
      p.push(...pt.toArray());uv.push(sign,distance);
    }
    if(i){
      const k=(i-1)*2;
      index.push(k,k+1,k+3,k,k+3,k+2);
    }
    last=v;
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(index);
  const feed={value:0};
  const film=new T.Mesh(geometry,new T.ShaderMaterial({
    side:T.DoubleSide,uniforms:{feed},
    vertexShader:`varying vec2 p;
      void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 p;uniform float feed;
      void main(){
        float h=(p.y-feed)/.054;
        float t=fract(h);
        float v=abs(p.x);
        if(abs(v-.784)<.116&&fract(h*3.)<.44) discard;
        vec3 colour=vec3(.051,.021,.017);
        if(v<.58&&t<.88) colour=mix(vec3(.16,.066,.024),vec3(.42,.27,.13),smoothstep(.26,.81,t+.13*sin(floor(h))));
        colour+=vec3(.29,.136,.05)*pow(v,12.);
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`
  }));
  root.add(film);return feed;
}

function projectorBeam(root,map,from) {
  const power={value:0},clock={value:0};
  const points=[],st=[],indices=[];
  const target=V(.21,2.92,-1.47);
  for(let i=0;i<=54;i++){
    const a=i/54*TAU,x=Math.cos(a),y=Math.sin(a);
    points.push(from.x+.097*x,from.y+.078*y,from.z,target.x+2.22*x,target.y+1.32*y,target.z);
    st.push(i/54,0,i/54,1);
    if(i){const k=(i-1)*2;indices.push(k,k+1,k+3,k,k+3,k+2);}
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(st,2));g.setIndex(indices);
  const face=new T.Mesh(g,new T.ShaderMaterial({
    side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{power,clock},
    vertexShader:`varying vec2 dir;void main(){
      dir=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`varying vec2 dir; uniform float power,clock;
      void main(){
        float stripe=.48+.31*sin(dir.x*62.832+.072*clock)+.173*cos(dir.x*251.32+clock*.31);
        float mask=pow(1.-dir.y,1.91);
        gl_FragColor=vec4(1.,.736,.42,power*stripe*mask*.148);
      }`
  }));
  root.add(face);
  const rng=random(911);
  const dust=[],alpha=[];
  for(let i=0;i<238;i++){
    const u=.07+.81*rng(),a=rng()*TAU,s=Math.sqrt(rng());
    const pos=from.clone().lerp(target,u);
    pos.x+=Math.cos(a)*u*1.66*s;pos.y+=u*Math.sin(a)*s;
    dust.push(...pos.toArray());alpha.push(rng()*TAU);
  }
  const grain=new T.BufferGeometry();
  grain.setAttribute('position',new T.Float32BufferAttribute(dust,3));grain.setAttribute('phase',new T.Float32BufferAttribute(alpha,1));
  const scatter=new T.Points(grain,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{power,clock},
    vertexShader:`attribute float phase;uniform float clock,power;varying float a;
      void main(){
        vec3 p=position;
        p.x+=.042*sin(phase+clock*.81);
        p.y+=.052*cos(phase+clock*.66);
        a=power*pow(abs(cos(phase*3.+clock*.67)),8.);
        gl_PointSize=.9+phase*.34;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying float a;
      void main(){gl_FragColor=vec4(1.,.81,.43,a*(1.-smoothstep(.01,.5,length(gl_PointCoord-.5))));}`
  }));
  root.add(scatter);
  const halo=lamp(root,map,from,1.54,.44,0xffba74);
  return (t,brightness)=>{
    clock.value=t;power.value=brightness;
    halo.material.opacity=brightness*.66;
  };
}

export function projector(root,map){
  const material=patina(),casework=new Batch(),mount=new Batch();
  const body=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.57,metalness:.15});
  const x=-1.57,z=.141;
  casework.box(0x183137,x,1.454,z,1.075,.686,.61);
  casework.box(0x252029,x,1.129,z,1.136,.136,.632);
  casework.box(0x132628,x,1.455,.455,.896,.48,.028);
  casework.box(0x0c1118,x,1.54,.473,.491,.271,.018);
  mount.box(honey,x,1.811,z,1.094,.029,.625);
  mount.box(ash,x,1.095,z,1.181,.093,.642);
  for(const s of [-1,1]){
    const by=x+s*.488;
    mount.box(honey,by,1.472,.466,.021,.65,.037);
    mount.box(0xc2b591,by+s*.02,1.476,.472,.004,.621,.022);
    mount.box(ink,by,1.054,.224,.165,.073,.42);
    for(const yy of [1.19,1.754]){
      mount.box(0x99704b,x,yy,.467,.996,.018,.024);
      disc(mount,rim,by,yy,.494,.021,.014);
      mount.box(0x51291d,by,yy,.503,.026,.004,.005,yy+s);
    }
    for(let i=0;i<5;i++)casework.box(0x101720,x+.37*s,1.31+.064*i,.474,.134,.029,.018);
    for(let i=0;i<2;i++){
      const k=x+s*(.437-.148*i);
      disc(mount,ink,k,1.32,.482,.066,.073);
      rimAt(mount,k,1.32,.513,.055,.006,honey);
      disc(mount,honey,k,1.32,.517,.034,.034);
      mount.box(0x27222a,k,1.32,.534,.047,.006,.004,s*i*.9+.72);
    }
    mount.beam(honey,V(x+s*.14,1.817,z),V(x+s*.374,2.181,z),.024);
    mount.beam(ash,V(x+s*.21,1.81,z),V(x+s*.374,2.149,z),.058,.074);
  }
  for(let i=0;i<9;i++)mount.box(0x674634,x-.206+i*.051,1.542,.493,.009,.236,.015);
  for(let j=0;j<9;j++)mount.box(0x4b3a30,x,1.444+.025*j,.492,.456,.004,.019);
  for(const dx of [-.108,.102]){
    rimAt(mount,x+dx,1.318,.514,.068,.011,honey);
    disc(mount,ink,x+dx,1.318,.495,.069,.039);
  }
  // 两段镜筒与银幕中心共轴。
  const aim=V(.57,.49,-.83).normalize(),lens=V(-1.075,1.619,.084);
  for(let i=0;i<10;i++){
    const l=lens.clone().addScaledVector(aim,.043*i);
    const r=[.188,.171,.137,.164,.121,.118,.141,.144,.127,.13][i];
    disc(mount,[ash,honey,0x3b3534,rim,ink][i%5],l.x,l.y,l.z,r,.045,aim);
    rimAt(mount,l.x,l.y,l.z,r,.0052,honey,aim);
  }
  const aperture=lens.clone().addScaledVector(aim,.425);
  const beam=projectorBeam(root,map,aperture);
  const lampGlass=new T.Mesh(new T.PlaneGeometry(.46,.221),
    new T.MeshBasicMaterial({color:0xff8d41,transparent:true,depthWrite:false}));
  lampGlass.position.set(x,1.54,.486);
  root.add(lampGlass);
  const feed=spool(.346,.257,material),take=spool(.346,.187,material);
  feed.position.set(x-.374,2.17,.246);take.position.set(x+.374,2.17,.246);
  root.add(feed,take);
  for(const dir of [-1,1]){
    const y=1.918;
    disc(mount,ash,x+dir*.129,y,.329,.071,.104);
    rimAt(mount,x+dir*.129,y,.387,.047,.008,rim);
    disc(mount,rim,x+dir*.129,y,.395,.019,.012);
  }
  const pitch=tape(root,[
    V(x-.613,2.061,.237),V(x-.585,1.953,.321),V(x-.508,1.841,.519),
    V(x-.319,1.647,.531),V(x-.244,1.587,.531),V(x-.186,1.88,.413),
    V(x-.156,1.974,.399),V(x-.096,1.946,.399),V(x-.076,1.51,.523),
    V(x-.013,1.387,.527),V(x+.083,1.497,.524),V(x+.078,1.94,.417),
    V(x+.123,1.978,.396),V(x+.183,1.926,.397),V(x+.256,1.774,.361),V(x+.347,1.98,.246)
  ]);
  mount.mesh(root,material,false);
  casework.mesh(root,body,false);
  contact(root,x,1.031,.27,1.8,1.42,.92);
  const hot=new T.PointLight(0xfda052,1.6,3);
  hot.position.set(-1.51,1.98,1.31);root.add(hot);
  const volume=new T.Box3(V(-2.267,1.082,-.22),V(-.842,2.54,.568));
  return {
    hit:ray=>ray.intersectsBox(volume),
    update(age,run,strength){
      const length=run*.441;
      feed.rotation.z=length/.257;take.rotation.z=length/.187;
      pitch.value=length;
      const lit=strength*(.94+.046*Math.sin(run*71.4)+.018*Math.cos(run*103.));
      lampGlass.material.opacity=.73*lit;
      hot.intensity=1.12+.88*lit;
      beam(age,lit);
    }
  };
}
