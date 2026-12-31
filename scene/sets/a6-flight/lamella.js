// 01 号素材 v4 的同心圆盘映射、分形错位格、厚度与朝向分布。
// 来源 assets/01-scales/index.html。微距镜头按层上传，主层十四段，细层七段。
import * as T from 'three';

function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);
  t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

function makeScaleMesh(M){
  const verts = [], idx = [];
  const conc = (x,y) => {                       // 方格 → 圆盘（同心映射）
    if (x === 0 && y === 0) return [0,0];
    let r, phi;
    if (Math.abs(x) > Math.abs(y)) { r = x; phi = (Math.PI/4)*(y/x); }
    else { r = y; phi = (Math.PI/2) - (Math.PI/4)*(x/y); }
    return [r*Math.cos(phi), r*Math.sin(phi)];
  };
  for (const side of [1,-1]) {
    const base = verts.length/4;
    for (let j=0;j<=M;j++) for (let i=0;i<=M;i++) {
      const [u,v] = conc(-1 + 2*i/M, -1 + 2*j/M);
      verts.push(u, v, side, 0);
    }
    for (let j=0;j<M;j++) for (let i=0;i<M;i++) {
      const a = base + j*(M+1) + i, b = a+1, c = a+(M+1), d = c+1;
      if (side > 0) idx.push(a,b,d, a,d,c); else idx.push(a,d,b, a,c,d);
    }
  }
  const loop = [];
  for (let i=0;i<M;i++) loop.push([i,0]);
  for (let j=0;j<M;j++) loop.push([M,j]);
  for (let i=M;i>0;i--) loop.push([i,M]);
  for (let j=M;j>0;j--) loop.push([0,j]);
  const rb = verts.length/4;
  for (const [i,j] of loop) {
    const [u,v] = conc(-1 + 2*i/M, -1 + 2*j/M);
    verts.push(u, v, 1, 1,  u, v, -1, 1);
  }
  const n = loop.length;
  for (let k=0;k<n;k++) {
    const k2 = (k+1)%n, t0 = rb + 2*k, b0 = t0+1, t1 = rb + 2*k2, b1 = t1+1;
    idx.push(b0,b1,t1, b0,t1,t0);
  }
  return {verts:new Float32Array(verts), idx:new Uint16Array(idx)};
}

/* ───────────────────────── 分形排布：错位格 + 自相似子层 ─────────────────────────
   每一层都是同一套错位格（列沿流动方向、奇偶列错开半个间距）的缩小版，
   子层尺寸更小、贴在下面，从母层的缝隙里露出来 → 边缘重叠、前后参差。 */
function buildInstances(opt){
  const rng = mulberry32(20261204);
  const R = (a,b) => a + (b-a)*rng();
  const byLevel = [[],[],[]];
  for (let lv=0; lv<=opt.levels; lv++){
    const r = Math.pow(opt.ratio, lv);
    const p = opt.pitch*r, q = opt.width*r;
    const nC = Math.ceil(opt.rInst/p), nR = Math.ceil(opt.rInst/q);
    for (let i=-nC;i<=nC;i++){
      for (let j=-nR;j<=nR;j++){
        const a = i*p + R(-1,1)*0.012*r, b = (j + 0.5*(i&1 ? 1:0))*q + R(-1,1)*0.012*r;
        if (a*a + b*b > opt.rInst*opt.rInst) continue;
        const L = opt.len*r*R(0.96, 1.04);
        const tilt = R(0.17, 0.22);
        byLevel[lv].push({
          level:lv, ab:[a, b], L, W:opt.wid*r*R(0.96, 1.04), T:opt.thick*r*R(0.9, 1.1),
          lift:L*Math.sin(tilt)*0.85, tilt, flowOff:R(-0.05, 0.05),
          dome:R(0.03, 0.07), bend:R(-0.015, 0.05), keel:R(0.0, 0.03), taper:R(0.30, 0.50),
          seed:[rng(),rng(),rng(),rng()], und:R(0.008, 0.020), tipSharp:R(0.30, 0.60), skew:R(-0.05, 0.05), film:rng(),
        });
      }
    }
  }
  return byLevel;
}

export const layers=()=>buildInstances({
  levels:1,ratio:.5,pitch:.26,width:.36,len:.5,wid:.4,thick:.058,rInst:5.6
});

export function assembly(list,divisions){
  const {idx,verts}=makeScaleMesh(divisions);
  const g=new T.InstancedBufferGeometry();
  g.setIndex(new T.BufferAttribute(idx,1));
  g.setAttribute('position',new T.BufferAttribute(verts,4));
  const n=list.length;
  const data=new Float32Array(n*22);
  list.forEach((p,i)=>{
    const o=i*22;
    data.set([p.ab[0],p.ab[1],p.L,p.W,p.T,p.lift,p.dome,p.bend,p.keel,p.taper,
      ...p.seed,p.und,p.tipSharp,p.skew,p.film,p.tilt,p.flowOff,p.level,0],o);
  });
  const pack=new T.InstancedInterleavedBuffer(data,22);
  ['ab','geo','shape','seed','misc','ang'].forEach((name,i)=>{
    g.setAttribute('i_'+name,new T.InterleavedBufferAttribute(pack,i?4:2,i?4*i-2:0));
  });
  g.instanceCount=n;
  return g;
}

export const attributes=`precision highp float;
in vec4 position;
#define a_uv position.xy
#define a_side position.z
#define a_rim position.w
in vec2 i_ab;      // 曲面参数（鳞片附着点）
in vec4 i_geo;     // L, W, T, lift
in vec4 i_shape;   // dome, bend, keel, taper
in vec4 i_seed;
in vec4 i_misc;    // und, tipSharp, skew, film
in vec4 i_ang;     // tilt, flowOffset, level, -`;

export const shellForm=`// 鳞片形变：轮廓 + 轻微弧面 + 厚度
vec3 deform(vec2 p, out float thick){
  float L = i_geo.x, W = i_geo.y, T = i_geo.z;
  float u = p.x, v = p.y;
  float r2 = dot(p,p);
  float taperV = smoothstep(-1.0, 0.2, v);
  float wv = 1.0 - i_shape.w*(1.0 - taperV);
  float sv = smoothstep(0.0, 1.0, v);
  float tipNarrow = 1.0 - i_misc.y*sv*sv;
  float X = u*W*wv*tipNarrow + i_misc.z*v*W;
  float Y = v*L;
  float z = i_shape.x*(1.0 - r2) + i_shape.y*v*v + i_shape.z*exp(-u*u*5.0)*(0.3 + 0.7*taperV);
  vec2 k1 = vec2(cos(i_seed.x*6.2831853), sin(i_seed.x*6.2831853))*5.5;
  vec2 k2 = vec2(cos(i_seed.y*6.2831853), sin(i_seed.y*6.2831853))*9.0;
  float und = sin(dot(p,k1) + i_seed.z*6.2831853) + 0.55*sin(dot(p,k2) + i_seed.w*6.2831853);
  z += i_misc.x*und*(0.25 + 0.75*r2);
  z *= L;
  thick = T*(0.45 + 0.55*pow(max(1.0 - r2, 0.0), 0.6));
  return vec3(X, Y, z);
}`;

// 局部几何和法线只算一次，瓦片、鲦鱼和蝶共用。
export const facet=`  // 2) 鳞片自身形变
  vec2 p = a_uv;
  const float e = 0.02;
  float t0, t1, t2, tc;
  vec3 P  = deform(p, t0);
  vec3 Pu = deform(p + vec2(e,0.0), t1);
  vec3 Pv = deform(p + vec2(0.0,e), t2);
  vec3 du = Pu - P, dv = Pv - P;
  vec3 nl = normalize(cross(du, dv));
  vec3 tu = normalize(du), tv = normalize(dv);

  vec3 pos = P + nl*(0.5*t0*a_side);
  vec3 nrm;
  if (a_rim > 0.5) {
    vec3 C = deform(vec2(0.0), tc);
    vec3 outward = P - C;
    outward -= nl*dot(outward, nl);
    nrm = normalize(normalize(outward) + nl*(0.55*a_side));
  } else {
    nrm = nl*a_side;
  }

  vec3 wp = center + ax*pos.x + ay2*pos.y + az2*pos.z;
  v_worldPos = wp;
  v_ab       = ab;
  v_normal   = normalize(ax*nrm.x + ay2*nrm.y + az2*nrm.z);
  v_tu       = normalize(ax*tu.x  + ay2*tu.y  + az2*tu.z);
  v_tv       = normalize(ax*tv.x  + ay2*tv.y  + az2*tv.z);
  v_ax       = ax;
  v_ay       = ay2;
  v_uv       = p;
  v_seed     = i_seed;
  v_misc     = i_misc;
  v_geo      = i_geo;

  float ao = smoothstep(-1.0, 0.15, p.y);   // 根部被上一片压住 → 暗
  ao = mix(0.20, 1.0, ao);
  if (a_side < 0.0) ao *= 0.45;
  if (a_rim > 0.5)  ao *= 0.85;
  ao *= mix(1.0, 0.72, i_ang.z);            // 压在下面的子层更暗
  v_ao = ao;`;
