// 01 号素材 v4 的共同着色部分，三种表面使用相同的光谱、微结构和白点。
// 来源 assets/01-scales/index.html 的 FS_SCALE 与 WHITE。保留 12 个波段、474/508 nm、
// 膜厚 420 nm、同一套粗糙度和粉末闪点。没有为每片鳞抽一个颜色。
import * as T from 'three';

// 配色函数与所有像素无关。在白点采样时一并求出，避免部分驱动在着色器中
// 把约 10⁻²⁸ 与约 10⁻⁶ 的常量相加时发出精度警告。
const response=[];
const WHITE = (() => {
  let X = 0, Y = 0, Z = 0;
  for (let i=0;i<12;i++){
    const lam = 400 + 300*(i + 0.5)/12;
    const t1 = (lam-442)*(lam<442?0.0624:0.0374), t2 = (lam-599.8)*(lam<599.8?0.0264:0.0323), t3 = (lam-501.1)*(lam<501.1?0.0490:0.0382);
    const x = 0.362*Math.exp(-0.5*t1*t1) + 1.056*Math.exp(-0.5*t2*t2) - 0.065*Math.exp(-0.5*t3*t3);
    const u1 = (lam-568.8)*(lam<568.8?0.0213:0.0247), u2 = (lam-530.9)*(lam<530.9?0.0613:0.0322);
    const y = 0.821*Math.exp(-0.5*u1*u1) + 0.286*Math.exp(-0.5*u2*u2);
    const v1 = (lam-437)*(lam<437?0.0845:0.0278), v2 = (lam-459)*(lam<459?0.0385:0.0725);
    const z = 1.217*Math.exp(-0.5*v1*v1) + 0.681*Math.exp(-0.5*v2*v2);
    response.push(new T.Vector3(x,y,z));
    X += x; Y += y; Z += z;
  }
  return [3.2406*X - 1.5372*Y - 0.4986*Z, -0.9689*X + 1.8758*Y + 0.0415*Z, 0.0557*X - 0.2040*Y + 1.0570*Z];
})();

export function pigment(){
  return {
    u_camPos:{value:new T.Vector3()},u_time:{value:0},
    u_rippleOrigin:{value:new T.Vector2()},u_rippleTime:{value:100},
    u_keyDir:{value:new T.Vector3(-.45,.30,.84).normalize()},
    u_response:{value:response},
    u_white:{value:new T.Vector3(...WHITE)},u_exposure:{value:1},
    u_fog:{value:new T.Vector4(0,0,3.6,5)},u_focus:{value:new T.Vector2(6.8,4.2)}
  };
}

// 闭合的上下面、侧缘与形变后的局部标架由各物件传入。
export const vertexFrame=`
out vec3 v_worldPos; out vec2 v_ab; out vec3 v_normal; out vec3 v_tu; out vec3 v_tv;
out vec3 v_ax; out vec3 v_ay;
out vec2 v_uv; out vec4 v_seed; out vec4 v_misc; out vec4 v_geo; out float v_ao;
`;

export const structuralColour=`
precision highp float;
in vec3 v_worldPos; in vec2 v_ab; in vec3 v_normal; in vec3 v_tu; in vec3 v_tv;
in vec3 v_ax; in vec3 v_ay;
in vec2 v_uv; in vec4 v_seed; in vec4 v_misc; in vec4 v_geo; in float v_ao;

uniform vec3 u_camPos;
uniform float u_time;
uniform vec2 u_rippleOrigin;
uniform float u_rippleTime;
uniform vec3 u_keyDir;
uniform vec3 u_white, u_response[12];
uniform float u_exposure;
uniform vec4 u_fog;          // 中心 xy, 起, 止
uniform vec2 u_focus;        // 对焦距离, 景深范围

const float PI = 3.141592653589793;
const int NS = 12;
// 统一的超表面参数：每片鳞片完全相同，颜色差异只来自几何（光向、视角、鳞片朝向）
const float FILM_D = 420.0;   // 薄膜厚度 nm
const float FILM_N = 2.1;     // 薄膜折射率
const float RES_L0 = 474.0;   // 主共振波长 nm（蓝），随入射角蓝移
const float RES_L1 = 508.0;   // 次共振波长 nm（青，弱）
const float RES_W  = 42.0;    // 共振线宽 nm
const float GR_D1  = 1.65;    // 主光栅周期 μm
const float GR_D2  = 1.05;    // 次光栅周期 μm

float hash1(float n){ return fract(sin(n)*43758.5453123); }

// CIE 1931 2° 配色函数的解析拟合（Wyman, Sloan & Shirley 2013）

vec3 xyzToRGB(vec3 c){
  return vec3( 3.2406*c.x - 1.5372*c.y - 0.4986*c.z,
              -0.9689*c.x + 1.8758*c.y + 0.0415*c.z,
               0.0557*c.x - 0.2040*c.y + 1.0570*c.z);
}

// 薄膜干涉（Airy 求和，非偏振平均）
float thinFilm(float lam, float cosI, float d, float n2, float n3){
  float sinI2 = max(0.0, 1.0 - cosI*cosI);
  float cosT = sqrt(max(0.0, 1.0 - sinI2/(n2*n2)));
  float cos3 = sqrt(max(0.0, 1.0 - sinI2/(n3*n3)));
  float rs12 = (cosI - n2*cosT)/(cosI + n2*cosT);
  float rp12 = (n2*cosI - cosT)/(n2*cosI + cosT);
  float rs23 = (n2*cosT - n3*cos3)/(n2*cosT + n3*cos3);
  float rp23 = (n2*cosT - n3*cos3)/(n2*cosT + n3*cos3);
  float c = cos(4.0*PI*n2*d*cosT/lam);
  float Rs = (rs12*rs12 + rs23*rs23 + 2.0*rs12*rs23*c)/(1.0 + rs12*rs12*rs23*rs23 + 2.0*rs12*rs23*c);
  float Rp = (rp12*rp12 + rp23*rp23 + 2.0*rp12*rp23*c)/(1.0 + rp12*rp12*rp23*rp23 + 2.0*rp12*rp23*c);
  return clamp(0.5*(Rs + Rp), 0.0, 1.0);
}

// 光栅衍射：m·λ = d·(sinθi + sinθo)，m = 1..3
float grating(float delta, float lam){
  float a = abs(delta);
  float I = 0.0;
  for (int m=1;m<=3;m++){
    float x = (a - float(m)*lam)/110.0;
    I += exp(-x*x)/pow(float(m), 1.2);
  }
  return I;
}

// 超表面微结构：多级自相似脊（各级近似平行 → 丝绸 / 层状光泽）。同一套结构用于每一片鳞片
void ridges(vec2 p, float px, float ang0, float freq0, out float h, out vec2 g){
  h = 0.0; g = vec2(0.0);
  float amp = 1.0, freq = freq0, ang = ang0, sl = 1.0;
  for (int i=0;i<5;i++){
    vec2 dir = vec2(cos(ang), sin(ang));
    float x = dot(p,dir)*freq + float(i)*1.7;
    float att = 1.0 - smoothstep(0.22, 0.85, freq*px);   // 分辨不出的层级淡出
    h += amp*att*cos(x);
    g += -sl*att*sin(x)*dir;
    amp *= 0.55; sl *= 0.72; freq *= 2.4; ang += 0.10 + 0.05*float(i);
  }
}
// 低频分形：薄膜厚度与共振分布的缓慢起伏
float fractalLow(vec2 p, float seed){
  float h = 0.0, amp = 1.0, freq = 2.2, ang = seed*6.2831853;
  for (int i=0;i<3;i++){
    vec2 dir = vec2(cos(ang), sin(ang));
    h += amp*cos(dot(p,dir)*freq + hash1(float(i)*3.7 + seed*11.3)*6.2831853);
    amp *= 0.5; freq *= 2.3; ang += 1.9;
  }
  return h;
}

float softbox(vec3 d, vec3 c, vec2 hs, float soft){
  vec3 up = abs(c.y) > 0.92 ? vec3(1,0,0) : vec3(0,1,0);
  vec3 x = normalize(cross(up, c));
  vec3 y = cross(c, x);
  float dz = dot(d, c);
  if (dz <= 0.0) return 0.0;
  vec2 q = vec2(dot(d,x), dot(d,y))/dz;
  vec2 e = smoothstep(hs + soft, hs - soft, abs(q));
  return e.x*e.y;
}
vec3 envMap(vec3 d, float rough){
  float k = 1.0/(1.0 + rough*2.4);          // 粗糙度越高，镜面反射越宽越暗
  vec3 c = mix(vec3(0.010,0.012,0.022), vec3(0.050,0.064,0.105), smoothstep(-0.9, 0.9, d.y));
  c += vec3(1.0,0.96,0.90)*2.0*k*softbox(d, u_keyDir, vec2(0.30,0.20), 0.13 + rough*0.8);
  c += vec3(0.58,0.78,1.0)*1.1*k*softbox(d, normalize(vec3(0.85,0.35,-0.40)), vec2(0.10,0.58), 0.08 + rough*0.6);
  c += vec3(1.0,0.62,0.38)*0.5*k*softbox(d, normalize(vec3(-0.40,-0.75,0.50)), vec2(0.50,0.22), 0.25 + rough*0.6);
  return c;
}

vec3 pearl(){
  vec3 N = normalize(v_normal);
  vec3 V = normalize(u_camPos - v_worldPos);
  vec2 fw = fwidth(v_uv);
  float px = max(fw.x, fw.y);

  // 统一的微结构：纵向脊（层片）+ 细横肋 + 磨砂微粒，每片完全相同
  float hL = fractalLow(v_uv, 0.37);
  // 纹路坐标被低频分形轻微扭曲 → 脊线自然蜿蜒；靠近边缘处脊更密
  vec2 wp = v_uv + 0.07*vec2(fractalLow(v_uv*0.9 + 1.3, 0.21), fractalLow(v_uv*0.9 + 5.3, 0.63));
  vec2 rp = vec2(wp.x*(1.0 + 0.16*wp.x*wp.x), wp.y);
  float h1, h2r, hg; vec2 g1, g2r, gg;
  ridges(rp, px, 0.0, 30.0, h1, g1);              // 脊沿鳞片长度方向
  ridges(rp, px, 1.5708, 62.0, h2r, g2r);        // 横肋
  ridges(v_uv*1.7 + 9.1, px, 0.6, 150.0, hg, gg); // 磨砂微粒
  float hR = h1 + 0.35*h2r + 0.25*hg;
  vec2 gR = g1 + 0.35*g2r + 0.5*gg;

  float rd = distance(v_ab, u_rippleOrigin);
  float rw = rd - u_rippleTime*1.7;
  float ripple = exp(-rw*rw*9.0)*exp(-u_rippleTime*1.1);

  vec3 Tu = normalize(v_tu), Tv = normalize(v_tv);
  float bump = 0.12*(1.0 + 2.5*ripple);
  vec3 Nb = normalize(N - bump*(gR.x*Tu + gR.y*Tv));
  float cosT = dot(Nb, V);
  if (cosT < 0.0) { Nb = normalize(Nb - 2.0*cosT*V); cosT = -cosT; }
  cosT = clamp(cosT, 0.03, 1.0);

  float r2 = dot(v_uv, v_uv);
  // 生长纹：沿轮廓的同心细脊（鱼鳞的环纹）
  float rr = sqrt(max(r2, 1e-6));
  float ringF = 70.0;
  float ringPh = rr*ringF + 2.6*hL;
  float ringAtt = 1.0 - smoothstep(0.22, 0.85, ringF*px*0.5);
  float ringC = ringAtt*cos(ringPh);
  gR += -ringAtt*sin(ringPh)*1.0*(v_uv/rr);
  hR += 0.4*ringC;
  // 薄膜：厚度统一，颜色只随局部入射角变化
  float filmD = FILM_D*(1.0 + 0.5*ripple);
  // 共振：波长统一，随局部入射角蓝移 —— 结构色的主要来源
  float sinI2 = 1.0 - cosT*cosT;
  float shift = sqrt(max(0.0, 1.0 - sinI2/1.9));
  float rl0 = RES_L0*shift*(1.0 + 0.10*ripple);
  float rl1 = RES_L1*shift;

  vec3 R = reflect(-V, Nb);
  const float ROUGH = 0.5;
  vec3 envc = envMap(R, ROUGH);

  // 光栅：周期与方向统一（相对每片自身坐标轴）→ 颜色只由光向、视角、鳞片朝向决定
  float ga = 0.9*ripple;
  vec3 bx = normalize(mix(normalize(v_ax), Tu, 0.15));
  vec3 by = normalize(mix(normalize(v_ay), Tv, 0.15));
  vec3 gA = normalize(cos(ga)*bx + sin(ga)*by);                  // 垂直于纵向脊
  vec3 gB = normalize(cos(ga + 0.95)*bx + sin(ga + 0.95)*by);    // 斜向次级光栅
  float dgA = GR_D1;
  float dgB = GR_D2;
  vec3 L0 = u_keyDir;
  vec3 L1 = normalize(vec3(0.85,0.35,-0.40));
  vec3 L2 = normalize(vec3(-0.40,-0.75,0.50));
  float m0a = dot(L0+V, gA)*dgA*1000.0, m0b = dot(L0+V, gB)*dgB*1000.0;
  float m1a = dot(L1+V, gA)*dgA*1000.0, m1b = dot(L1+V, gB)*dgB*1000.0;
  float m2a = dot(L2+V, gA)*dgA*1000.0, m2b = dot(L2+V, gB)*dgB*1000.0;
  float mask = 0.45 + 0.55*smoothstep(-1.0, 1.0, hR);

  vec3 xyzF = vec3(0.0), xyzM = vec3(0.0), xyz0 = vec3(0.0), xyz1 = vec3(0.0), xyz2 = vec3(0.0);
  for (int i=0;i<NS;i++){
    float lam = 400.0 + 300.0*(float(i) + 0.5)/float(NS);
    vec3 c = u_response[i];
    xyzF += c*thinFilm(lam, cosT, filmD, FILM_N, 1.0);
    float x0 = (lam - rl0)/RES_W, x1 = (lam - rl1)/RES_W;
    xyzM += c*(exp(-x0*x0) + 0.18*exp(-x1*x1))/1.18;
    xyz0 += c*(grating(m0a, lam) + 0.7*grating(m0b, lam));
    xyz1 += c*(grating(m1a, lam) + 0.7*grating(m1b, lam));
    xyz2 += c*(grating(m2a, lam) + 0.7*grating(m2b, lam));
  }
  vec3 film = max(xyzToRGB(xyzF)/u_white, 0.0);
  vec3 meta = max(xyzToRGB(xyzM)/u_white, 0.0);
  vec3 d0c  = max(xyzToRGB(xyz0)/u_white, 0.0);
  vec3 d1c  = max(xyzToRGB(xyz1)/u_white, 0.0);
  vec3 d2c  = max(xyzToRGB(xyz2)/u_white, 0.0);

  float occ = v_ao;
  vec3 albedo = vec3(0.010, 0.013, 0.024);
  float dif = 0.4 + 0.6*max(dot(Nb, L0), 0.0);
  vec3 col = albedo*dif;
  col += (film*0.9 + meta*0.85)*envc*occ;                      // 珠光 + 结构色：都只随入射角变化
  col += (d0c*vec3(1.0,0.96,0.90)*0.30 + d1c*vec3(0.60,0.80,1.0)*0.22 + d2c*vec3(1.0,0.65,0.40)*0.12)*mask*occ;  // 弱衍射
  // 粉末散射：结构色以柔和的漫射形式出现在各个角度（粉感 / 磨砂感的来源）
  vec3 H = normalize(L0 + V);
  float wrap = 0.5 + 0.5*dot(Nb, L0);
  col += (meta*0.75 + film*0.55)*vec3(0.55, 0.62, 0.75)*(0.20 + 0.55*wrap*wrap)*0.42*occ;
  col += (film*0.5 + meta)*pow(max(dot(Nb, H), 0.0), 60.0)*0.9*occ;    // 宽而柔的高光
  // 粉末闪粒：每个微晶胞一个随机朝向的小面，只有对准半程向量时才闪
  vec2 sc = v_uv*64.0;
  vec2 cell = floor(sc);
  float rn1 = hash1(dot(cell, vec2(127.1, 311.7)));
  float rn2 = hash1(dot(cell, vec2(269.5, 183.3)));
  vec2 jit = (vec2(rn1, rn2) - 0.5)*0.55;
  vec3 Ns = normalize(Nb + jit.x*Tu + jit.y*Tv);
  float spAtt = 1.0 - smoothstep(0.6, 1.6, px*64.0);
  col += (meta*0.8 + film*0.6)*pow(max(dot(Ns, H), 0.0), 260.0)*spAtt*(0.3 + 1.4*rn1)*2.0*occ;
  col *= 1.0 - 0.09*ringAtt*(0.5 - 0.5*cos(ringPh));
  col *= u_exposure*(1.0 + 0.3*ripple);
  return col;
}`;
