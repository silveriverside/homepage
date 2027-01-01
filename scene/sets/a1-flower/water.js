// 湖面：一张 y=0 的大平面。倒影来自一台关于水面镜像的相机；反光按横向色块处理，不做镜子。
// 波纹来自一张二维浅水波网格（waves.js）。波叠到阈值后，水面隆起成能包住整座城堡的水体：
// 顶部先破，水脚向外奔，水退后城堡留在原地。大浪的做法来自澄 lake.js 的 surgeAt（codex/cheng-tide @ c6e2a25）。
import * as T from 'three';
import { V, random } from '../../lib/geometry.js';
import { pigment } from './pigment.js';
import { depths } from './depths.js';
import { basin, cells } from './waves.js';
import { breakers } from './breakers.js';

const NOISE = `
float hash(vec2 p) {
  vec3 u = fract(p.xyx * vec3(.1031, .103, .0973));
  u += dot(u, u.yzx + 33.33);
  return fract((u.x + u.y) * u.z);
}
float n(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1)), hash(i + 1.), f.x), f.y);
}
`;

const SURFACE = NOISE + `
uniform float turn,arrival;
vec3 surgeAt(vec3 pos, float t, float time, float bias, vec2 home) {
  if (t <= 0. || t >= 4.74) return pos;
  float rise = smoothstep(.0, 2.08, t);
  float collapse = smoothstep(2.67, 4.72, t);
  vec2 q = pos.xz - home - vec2(bias * (1. - .81 * rise) - .45, -.76);
  if (dot(q, q) > 625.) return pos;
  float lean = clamp(.127*bias+.55*turn-.14,-.92,.92);
  vec2 dir = q / max(.25, length(q));
  vec2 shear = vec2(.47+.45*turn,.35);
  float curl = n(q * .28 - shear * time) - .5;
  float crossSea = n(q * vec2(.52,.39) + vec2(.23,-.32) * time) - .5;
  float chop = n(q * vec2(1.43,1.24) - vec2(.677,-.35) * time) - .5;
  float r = length(q * vec2(.92, 1.145)) + .88*curl + .49*crossSea;
  // 薄的上沿向受推的一侧翻。左右岸与面前这股浪各有来路，最快的一道沿着缺口先落。
  float flow = .17+.74*turn;
  float skew = clamp(q.x*.174,-1.,1.);
  float side = skew*flow+.25*clamp(q.y*.285,-1.,1.);
  float pin = exp(-.37*abs(q.x+1.4-3.7*flow-.16*q.y));
  float age = t+.51*side+.18*crossSea+.21*curl+.27*pin;
  float tear = smoothstep(2.51,3.94,age);
  float foot = 7.64 + rise * 3.7 + 5.31 * collapse;
  float core = 1. - smoothstep(.61 + 1.69 * rise, foot+1.5, r);
  float fold = sin(q.x*.67 - 1.073*t + curl*1.67) + .71*cos(q.y*.825 + q.x*.461+.953*t);
  float summit = r-foot+5.36+.52*fold;
  float crest = exp(-summit*summit*.589);
  float surge = rise * (1. - .93*tear) * (1. - collapse);
  float run = smoothstep(1.06,2.42,age)*(1.-smoothstep(2.72,3.79,age));
  float mass = 13.19+.87*(arrival-.67);
  float wall = surge*(core*(mass+1.67*curl+.891*crossSea+.63*fold
     -.47*skew-1.86*side*rise-.19*r*(1.-rise)) + crest*(.86+.48*fold)*rise);
  // 合浪之前两道斜的波前先经过倒影。水向中心挤，沿面前这一侧卷过来。
  float intake = smoothstep(0.,.22,t)*(1.-smoothstep(.59,1.51,t));
  float intakeR = r-10.3+t*6.1+.52*fold;
  float lead = exp(-1.62*abs(intakeR))-.32*exp(-.81*abs(intakeR-1.52));
  float lip = smoothstep(.58,1.44,t)*(1.-smoothstep(3.38,4.36,t));
  float fleck = smoothstep(.18,.91,.51+.71*crossSea+.41*curl+.112*fold);
  float spray = (1.-tear*.77)*run*lip*crest;
  float rake = sin(1.3*q.x+.46*q.y-time*2.88+3.*chop);
  pos.y += intake*.59*lead;
  // 弯回去的脊和肩下收窄的凹口相接。让上沿能遮住自身和后面的飞沫。
  float heel = summit-1.63;
  float rib = exp(-.81*heel*heel);
  float foldOut = smoothstep(-.274,.56,dir.y+.61*skew*flow);
  float over = ((.56+.51*fleck+.49*chop)*crest-.67*rib)*(.28+.72*foldOut);
  pos.xz += surge*(dir*(over*run+.181*fold) + shear*(.83*run*crest));
  pos.xz += vec2(.81*turn,.57)*spray*(.69+.37*crossSea);
  pos.xz += vec2(lean*.145-.048*rise,.080)*wall;
  pos.xz += dir*intake*lead*(-.331);
  pos.y += wall+.72*spray*(.93*chop+.39*rake+.59*fleck)
           +.49*lip*surge*core*chop;
  // 退水分两道，中间的缺口先落成扇面。落下的水把外圈往前再推一次。
  float spur = .52*sin(2.68*dir.x+1.77*dir.y) + .34*cos(5.2*dir.x-3.39*dir.y) + .61*curl;
  float rim = r-foot+.72+.29*fold+tear*(.96*spur+.48*crossSea);
  float skirt = exp(-abs(rim)*.94);
  float shallows = smoothstep(-.14,.63,spur-.2*fold);
  float split = tear*rise*(1.-collapse);
  float second = exp(-abs(rim+2.3-.69*spur)*1.56)*split;
  float fan = split*exp(-.62*abs(summit+1.5*spur))*pin;
  pos.y += second*(.33+.47*shallows)+(.54+.47*chop)*fan;
  pos.xz += split*dir*(1.04*skirt*shallows+.18*second)+vec2(.77*flow,2.08)*fan;
  pos.y += skirt*rise*(1.-collapse)*(.67+.31*fold+(1.77*shallows+.31+.46*chop)*tear)*(1.-.42*tear*(1.-shallows));
  return pos;
}`;

const VERTEX = SURFACE + `
uniform sampler2D field;
uniform float emergence, time, bias;
uniform vec2 home;
varying vec3 world, slope;
varying vec2 foamFront;
void main() {
  vec4 pos = modelMatrix * vec4(position, 1.);
  vec2 p = pos.xz;
  float t = emergence;
  vec2 coord = (p - home - vec2(0., 12.)) * 3. / 97. + .5;
  float ripple = texture2D(field, coord).r - 128. / 255.;
  vec3 base = pos.xyz;
  pos.xyz = surgeAt(base, t, time, bias, home);
  // 水体连续，网格只规定轮廓。用水面在邻域里的切线插值，避免每个三角形单独反光。
  slope = vec3(0., 1., 0.);
  if (pos.y > .001) {
    vec3 tangent = surgeAt(base + vec3(.075,0.,0.), t, time, bias, home) - pos.xyz;
    vec3 bitangent = surgeAt(base + vec3(0.,0.,.075), t, time, bias, home) - pos.xyz;
    slope = normalize(cross(bitangent, tangent));
  }
  pos.y += ripple * .37;
  foamFront = vec2(0.);
  if(t>3.3 && t<6.5) {
    // 回波的进度同时交给细浪和泡沫，种子的浮动从 level 读同一组值。
    vec2 q = (p - home - vec2(-.4,-1.1)) / vec2(1.,.82);
    float r = length(q);
    vec2 dir = q/max(.001,r);
    float lag = .73*sin(5.1*dir.x+1.96*dir.y) + .47*cos(7.56*dir.y-3.1*dir.x);
    float wake = r - 8. - (t-3.3)*5. + lag;
    float ring = smoothstep(3.3,4.4,t)*(1.-smoothstep(4.5,6.5,t));
    float strain = .5 + .5*sin(dir.x*13.11+dir.y*4.41+lag+t*.74);
    float amp = ring * (.28 + .72*strain);
    float first = sin(wake*2.)*exp(-abs(wake)*.39);
    float second = sin(wake*3.22+.9*lag)*exp(-abs(wake+2.4)*.72);
    pos.y += amp * (.51*first + .24*second);
    foamFront = vec2(wake,amp);
  }
  world = pos.xyz;
  gl_Position = projectionMatrix * viewMatrix * pos;
}`;

const FRAGMENT = NOISE + `
varying vec3 world, slope;
varying vec2 foamFront;
uniform sampler2D reflection, through, field, paint, trail;
uniform float penned;
uniform vec2 resolution, home, frameOrigin;
uniform float time, horizon, sunX, sunGlow, emergence, raw, glimpse,turn,lean;
uniform vec2 breach;
void main() {
  vec2 uv = (gl_FragCoord.xy-frameOrigin) / resolution;
  // 调试：?water=raw 时直接显示未加笔触的倒影，用来对位置
  if (raw > .5) {
    gl_FragColor = vec4(texture2D(reflection, vec2(uv.x, 1. - uv.y)).rgb, 1.);
    #include <colorspace_fragment>
    return;
  }
  vec2 p = world.xz;
  vec3 view = normalize(cameraPosition - world);
  float graze = smoothstep(0., .54, view.y);
  // 笔触在湖面上各有去处。让远处不足一个像素的细线回到暗底，保留宽笔。
  vec2 width = fwidth(p);
  float close = 1. - smoothstep(.12, 1.65, max(width.x, width.y));
  float middle = 1. - smoothstep(.37, 4., width.y);
  float a = (n(p * vec2(.54, 1.63) + vec2(.29,-.15) * time) - .5) * middle;
  vec2 plane = p + vec2(.16 * time, a * .13 - .048 * time);
  vec3 wash = texture2D(paint, plane * vec2(.069, .111)).rgb;
  vec3 comb = texture2D(paint, plane * vec2(.127,.241) + vec2(-time * .038,a * .018)).rgb;
  float b = (wash.r - .49) * middle;
  float fleck = (comb.g - .12) * close;
  float bristle = (comb.b + .65 * wash.b) * close;
  vec2 offset = vec2(.0051 * b + .0021 * fleck, .006 * a + .0069 * b + .003 * fleck);
  offset.x *= resolution.y / resolution.x;
  // 波纹网格：高度与两个方向的坡度
  vec3 h = texture2D(field, (p - home - vec2(0., 12.)) * 3. / 97. + .5).rgb - 128. / 255.;
  offset += h.yz * vec2(.088, .13);
  float shine = smoothstep(.048, .36, length(h.yz)) * (.34 + .42 * a + .54 * wash.g);
  float wave = foamFront.x + .32*a + .61*b;
  float impact = exp(-abs(wave)*.57) * foamFront.y;
  offset.y += impact * .038 * sin(wave * 5. + a);
  offset.x += impact * .021 * (a + fleck);

  // 横向只拖一两像素。连续的明暗保住窗棂与树影，避免对 RGB 逐通道取整产生色阶。
  vec2 suv = clamp(vec2(uv.x, 1. - uv.y) + offset * (.64 + .78 * graze), .001, .999);
  vec2 radius = vec2((.8 + 2.1 * wash.g) / resolution.x, 0.);
  vec3 ref = texture2D(reflection, suv).rgb * .56
           + texture2D(reflection, suv + radius).rgb * .22
           + texture2D(reflection, suv - radius).rgb * .22;
  ref = max(ref, vec3(0.));
  // 飞到高廊后，远岸的倒影收进雾里。涂抹沿水平方向铺开，日光在水面碎成窄长的片。
  float farOff = smoothstep(19.,65.,length(p-cameraPosition.xz));
  float aloft = smoothstep(3.1,7.84,cameraPosition.y);
  float sprayLight = .5+.5*sin(2.43*p.y+.7*a+time*.41);
  ref = mix(ref, min(ref,vec3(.27,.32,.35)) * (.78+.27*sprayLight), farOff*aloft);
  vec3 deep = mix(vec3(.013,.049,.078), vec3(.0025,.015,.029), graze);
  vec3 col = mix(deep, ref * vec3(.94, .98, 1.), .63 - .225 * graze);
  col *= 1. + .31 * b + .14 * fleck;
  col = mix(col,vec3(.038,.074,.099),.48 * farOff * aloft);

  // 太阳下是一条碎光。水上没有与它错位的第二个太阳。
  float below = max(0., horizon - uv.y);
  float dx = (uv.x - sunX) * resolution.x / resolution.y;
  float path = exp(-pow(abs(dx / (.051 + .32 * below)), 2.)) * sunGlow * smoothstep(0., .03, below);
  float tooth = smoothstep(.16,.75, wash.g + fleck * .5 + .2 * a);
  vec3 honey = vec3(1., .53, .17);
  col += honey * path * (.032 + .083 * tooth + .35 * bristle) * (.78 + .22 * graze);
  col += vec3(.034, .057, .071) * (tooth * .63 + bristle * .84) * (.26 + graze);
  col = mix(col, vec3(.095, .139, .171), .23 * (1. - smoothstep(0., .037, below)));
  // 亮痕集中在迎光的波脊。先画水面，水底透开时把高光一起打断，避免整圈亮斑盖住屋顶。
  float facet = smoothstep(.06,.61, h.z + .58*h.y + .29*b + .22*fleck);
  col += vec3(.16,.32,.35) * shine * (.16 + .84 * facet) * (.62 + .78 * tooth);
  // 拂水时在波前后露出远近不同的建筑。保留波纹和光斑，等水合上，才让那扇窗回到倒影中。
  if (glimpse > .001) {
    float ray = n(p * vec2(.29, .097) - time * vec2(.043, .12));
    float curtain = n(vec2(p.x * .83 + .29 * p.y, p.y * .42 + time * .29));
    float caustic = (ray - .5) * .29 + .13 * (curtain - .5) + .089 * b;
    vec2 spread = (p - breach) / vec2(7.9, 6.2);
    float hole = 1. - smoothstep(.13, .95, length(spread) + caustic + .4 - glimpse * .97 - .5 * length(h.yz));
    float reveal = mix(hole, 1.,lean) * glimpse * smoothstep(.035, .113, below+lean*.052);
    // 波列走过时屋子才弯。风停的间隙让房梁、梯子在水底重新连成一根线。
    float stillness = smoothstep(.41,.945,glimpse) * (1. - smoothstep(.01,.24,length(h.yz)));
    vec2 bend = offset * vec2(.37,-.31) + vec2(.003 * b,.0038 * a);
    vec2 refractAt = uv + bend * (1. - .84 * stillness)
      + vec2(.0018 * (curtain-.5),.002 * (ray-.5));
    vec3 still = texture2D(through, clamp(refractAt,.001,.999)).rgb;
    // 斜光从同一片水面落下。明处抬起矿物蓝，暗处保留湿青铜与木头的深褐。
    vec2 prism = vec2(uv.x * resolution.x / resolution.y + .37 * uv.y, uv.y);
    float drift = .031*sin(time*.75+uv.y*6.)+.021*sin(prism.x*15.-time*.35);
    float beam = n(vec2(prism.x*18.2+drift-time*.124, prism.y*1.7+time*.12));
    float silk = n(vec2(prism.x*71.+drift*4.+time*.19,prism.y*3.));
    float shaft = smoothstep(.32,.97, beam + .35 * (silk-.5) + .08*b);
    still *= vec3(.82,.97,1.) * (1.02 + .35 * shaft);
    float sunbeam = n(vec2(7.2 * p.x + 2.9 * p.y - time * .17, p.y * .13));
    still += vec3(.027,.092,.139) * shaft * (.24 + .33 * curtain + .16 * sunbeam + .47 * silk) * (1.-smoothstep(.12,.87,below));
    still += vec3(.003,.013,.019) * (1. - smoothstep(.12,.47,below));
    col = mix(col, still, mix(.958 + .038 * shaft,.996,lean) * reveal);
  }
  // 厚水吃掉暖色，薄处留下背光。笔触随表面倾角从横向反光转成下淌的水丝。
  if (world.y > .012 && emergence > .001 && emergence < 4.74) {
    float y = world.y;
    float drift=(p.x-home.x)*.09;
    float drain = smoothstep(2.36,3.95,emergence+drift*(.14+.48*turn));
    // 沿速度积分，最高点附近短暂停一下，避免退水一开始纹理突然加速滑过表面。
    float phase=clamp((emergence-1.13)/1.53,.0,1.);
    float slip=-1.83*emergence+2.62*(1.53*phase*phase*phase*(1.-.5*phase)+max(0.,emergence-2.66));
    vec2 flow = vec2(p.x+.127*p.y-.091*turn*y-.411*drain, y+slip+4.49*drain);
    float vein = n(flow * vec2(.81, .43) + .24 * b) - .5;
    vec3 run = texture2D(paint, vec2(flow.y * .084, (flow.x + .35 * vein) * .138)).rgb;
    float change=smoothstep(2.09,3.02,emergence);
    float slopeNoise=n(flow*vec2(.79,1.43)+vec2(time*.29,-time*.49));
    float ribbon = (run.r-.49)+.42*vein+.14*(slopeNoise-.44);
    vec3 norm = normalize(slope + vec3(.22 * ribbon, .062 * run.g, .062 * b));
    float incidence = abs(dot(norm, view));
    float rim = pow(clamp(1. - incidence, 0., 1.), 3.);
    float lift = smoothstep(.42, 4.4, y);
    float lip = smoothstep(.42,.94, norm.y) * lift;
    float light = clamp(.46 + .42 * norm.x + .27 * norm.y + .42 * ribbon, 0., 1.);
    // 折射只用主镜头的景深关系。低处的窗先辨认出来，水退时纹理逐渐与实体对齐。
    float early = smoothstep(.19, 1.7, emergence);
    float reveal = mix(.01+.242*early,.92,smoothstep(1.43,3.48,emergence));
    reveal*=.86+.14*smoothstep(.27,.91,slopeNoise+.29*ribbon)+.14*drain;
    vec2 lens = vec2(.041*norm.x+.026*ribbon,.039*norm.y+.029*vein+.012*(slopeNoise-.51));
    lens.x *= resolution.y / resolution.x;
    vec2 sampleAt = uv + (lens + .44 * offset) * (1. - .9 * drain) * smoothstep(.015, .91, y);
    vec3 room = texture2D(through, clamp(sampleAt, .001, .999)).rgb;
    vec3 transmission = mix(vec3(.31,.71,.85), vec3(1.), .19 + .75 * drain);
    vec3 shade = mix(vec3(.003,.018,.043), vec3(.012,.198,.219), light * light);
    vec3 veil = mix(shade, room * transmission, min(.964,reveal * (1. - .68 * rim)));
    // 暖窗和落日会穿透水体。只让最薄的一层水和断开的水脊吃满光。
    float amber = smoothstep(.07, .64, room.r - room.b);
    veil += room * vec3(.62,.32,.11)*amber*early*(1.-drain)*(.63+.37*smoothstep(-.39,.14,ribbon));
    float broken = smoothstep(.22,.78,run.g + .55 * ribbon);
    float fringe = rim * (.12+.67*broken)+lip*(.053+.33*broken);
    float cut = smoothstep(.25,.64, run.b + .26 * run.g);
    vec3 glint = mix(vec3(.15,.37,.43), vec3(.91,.65,.34), light * light);
    float arc = max(0., dot(norm, normalize(vec3(.49, .46, .74))));
    float silk = smoothstep(.79, .96, arc) * (.39 + 1.26 * broken);
    veil += glint * (fringe * .64 + (.065 + .54 * rim) * cut + .065 * broken);
    veil += vec3(.09,.19,.242) * silk;
    veil += honey * pow(arc, 37.) * (.082 + .34 * broken + .65 * cut);
    veil += vec3(.073,.189,.198) * smoothstep(.28,.8, rim) * (1. - .78 * drain);
    veil += ref * (.09 + .24 * rim);
    // 透光的脊断成几段，退去的薄水留下朝外走的泡沫，深处仍能认出那扇窗。
    float crest = smoothstep(.47,.89,rim+.23*lip)*(.17+.69*light);
    float churning = smoothstep(.31,.82, run.g + .58*run.b + .31*vein + .12*comb.b);
    float edge = (1. - smoothstep(.11,.95,y)) * smoothstep(.38,1., drain) * smoothstep(.02,.29,y);
    // 泡沫只在折回来的浪尖成绺。粗、细两层随水体漂移，水腰保持干净。
    float crown=lift*(.63*lip+.364*rim)*smoothstep(.51,.88,.5*run.r+run.g+.387*slopeNoise+.232*vein);
    float fold=smoothstep(.1,.79,-norm.y)*lift*smoothstep(.11,.65,run.g+.29*run.b);
    float grain=n(flow*vec2(13.8,5.13)+slopeNoise*1.3);
    float bubble=smoothstep(.28,.69,grain+.21*run.g-.18*vein);
    float breaking=crown*(.11+.57*bubble)+.12*fold*bubble;
    veil+=vec3(.41,.62,.64)*(crest*(.09+.65*churning)+edge*.71*churning);
    veil+=vec3(.46,.81,.89)*breaking*(.59+.4*change);
    veil+=vec3(.059,.094,.113)*lip*grain*(.26+.49*breaking);
    // 漫过最高点的水比背后的深水更薄，碎光随着浪尖移动。
    float line=exp(-9.32*abs(.17+norm.y+.08*grain))*.79*lift;
    veil+=vec3(.19,.37,.438)*line*(.42+.53*bubble)*(.41+.51*light);
    // 用灰蓝与碎金分开背光和迎光。收缩高处的斑块，把笔触拉成不断被水打破的横纹。
    float crestFoam=smoothstep(.34,.87,run.g+.18*grain+.21*ribbon+.2*rim);
    vec3 skip=texture2D(paint,vec2(.061*flow.x,.206*(y+.39*vein-.47*change)+.195*slip)).rgb;
    float streak=smoothstep(.42,.94,skip.g+.51*skip.b+crestFoam*.33);
    float belt=lift*smoothstep(.11,.53,abs(norm.y)+.49*rim);
    vec3 stroke=mix(vec3(.09,.424,.51),vec3(.83,.67,.358),smoothstep(.41,.92,light));
    veil+=stroke*streak*belt*(.18+.31*rim);
    veil+=vec3(.118,.264,.283)*crestFoam*pow(lift,1.4)*(.23+.63*rim);
    col = mix(col, veil, smoothstep(.015, .78, y) * (1. - smoothstep(4.16, 4.72, emergence)));
  }
  float froth = smoothstep(.1,.49, b + .56*tooth + .64*bristle + .28*fleck);
  float foam = .15 + .52*froth + .33*smoothstep(.31,.75, wash.b + comb.g);
  float boil = smoothstep(.12,.67,wash.b+comb.g+.28*b);
  float dent = 1.-smoothstep(.14,.71,abs(wave-.78-.14*fleck));
  float broken = smoothstep(-.11,.36,b + .71*fleck + .1*a);
  float drawBack = foamFront.y * exp(-abs(wave+2.49+.66*b)*.74);
  col += vec3(.29,.43,.46)*impact*foam;
  col += vec3(.48,.64,.68) * (impact*dent*(.21+.79*boil) + drawBack*.41*broken*foam);
  if (penned > .001) {
    // 笔尖的光散在波面上，岸边的线跟着坡度折回来。原笔画的落点不动。
    vec2 drift = .38 * h.yz + vec2(.032*a,.044*b) * (1. - penned);
    vec2 nib = (p - home - vec2(0.,12.) + drift) / 32. + .5;
    float layer = texture2D(trail, nib).a;
    // 宽笔压低，中心只留一线暖反光。波峰的明暗和位置都来自这一片水。
    float hair = smoothstep(.15,.91,layer) * (.43 + .33 * tooth + .24 * wash.g);
    float traceLight = penned * (1. - .76 * glimpse);
    col += vec3(.18,.096,.027) * layer * traceLight;
    col = mix(col, vec3(1.,.734,.31) * (.74 + .38 * b + .28 * shine), hair * traceLight);
  }
  // 飞高时透过雾去看最远那段水面。到画板的水线以前先散开。
  float remoteness=length(p-cameraPosition.xz);
  float skyLine=aloft*smoothstep(113.,261.,remoteness);
  if(aloft>.01){
    float fogWave=n(vec2(uv.x*9.3+time*.024,uv.y*92.6));
    float flatStroke=n(vec2(p.x*.21+time*.23,p.y*2.11+time*.17));
    float along=smoothstep(24.,78.,remoteness)*(1.-skyLine);
    col+=vec3(.027,.036,.047)*smoothstep(.78,1.,flatStroke)*along*aloft;
    col=mix(col,vec3(.066,.094,.119),.48*skyLine*fogWave);
    skyLine=clamp(skyLine+.24*skyLine*(1.-skyLine)*(fogWave-.5),0.,1.);
  }
  gl_FragColor = vec4(col, 1.-skyLine);
  #include <colorspace_fragment>
}`;

// 破浪分两次。水脊先向外抛，裙边撞回湖面再溅起来。每束的起点、出射时刻和折射共用水丘曲面。
// 速度按脱离的那一刻算，之后只受重力。直接定帧和逐帧走到同一秒时没有粒子缓存要补算。
function spray(scene, { time, emergence, home, bias, resolution, turn, arrival }, lite) {
  const rng = random(3561), points = [], birth = [];
  const clusters = lite ? 132 : 253;
  for (let j = 0; j < clusters; j++) {
    const upper = j % 5 < 3;
    const angle = -1.08 + 5.31*rng();
    const start = upper ? 1.27 + 1.65*rng() : 3.47 + 1.15*rng();
    const reach = upper ? 4.39 + 2.14*rng() : 9.11 + 4.31*rng();
    const power = .64 + .53*rng();
    for (let k = 0; k < 19; k++) {
      const a = angle + (rng() - .5) * (upper ? .109 : .235);
      const r = reach + .56 * (rng()-.5);
      points.push(Math.cos(a)*r, upper ? 1 : 0, Math.sin(a)*r*.82);
      birth.push(start + rng() * .19, power * (1.43 + (upper ? 2.91 : 2.31)*rng()), rng(), rng());
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(points,3));
  g.setAttribute('birth', new T.Float32BufferAttribute(birth,4));
  const m = new T.ShaderMaterial({
    uniforms: { time, emergence, home, bias, resolution, turn, arrival }, transparent: true, depthWrite: false,
    vertexShader: SURFACE + `
      uniform float time, emergence, bias;
      uniform vec2 home, resolution;
      attribute vec4 birth;
      varying vec4 drop;
      varying vec2 axis;
      void main() {
        float age = emergence - birth.x;
        if (age <= 0. || age > 1.74) {
          gl_Position = vec4(2., 2., 2., 1.); gl_PointSize = 1.;
          return;
        }
        vec2 radial = normalize(position.xz);
        vec3 start = vec3(home.x + position.x - .4, .024, home.y + position.z - 1.1);
        vec3 velocity = vec3(radial.x, 0., radial.y) * (1.4 + 1.7 * birth.z);
        if (position.y > .5) {
          // 浪头已经抬起，即将翻落。起步时随水脊走一小段。
          float t = birth.x, launch = time - age;
          vec3 p = surgeAt(start, t, launch, bias, home);
          vec3 prev = surgeAt(start, t-.04, launch-.04, bias, home);
          velocity += clamp((p - prev) * 12., vec3(-2.,-1.,-2.), vec3(2.));
          start = p;
        }
        velocity.y += birth.y;
        vec3 pos = start + velocity * age - vec3(0., 4.905*age*age, 0.);
        vec3 v = mat3(viewMatrix) * (velocity - vec3(0., 9.81*age, 0.));
        vec4 mv = viewMatrix * vec4(pos,1.);
        vec2 screen = v.xy - v.z * mv.xy / min(-.1, mv.z);
        axis = normalize(screen + vec2(.001, 0.));
        float fade = smoothstep(.0,.066,age) * (1. - smoothstep(1.01,1.74,age)) * smoothstep(.02,.33,pos.y);
        float size = .023+.077*birth.w*birth.w;
        float px = size * resolution.y * projectionMatrix[1][1] / max(1.,-2.*mv.z);
        float sparkle = sin(age*9.1 + 113.*birth.z);
        drop = vec4(fade * min(1.,px*1.23) * (.49+.27*sparkle), .13 * length(screen), birth.z, position.y);
        gl_Position = projectionMatrix * mv;
        gl_PointSize=clamp(px*(1.+drop.y),1.,15.);
      }`,
    fragmentShader: `
      varying vec4 drop;
      varying vec2 axis;
      void main() {
        vec2 uv = (gl_PointCoord - .5) * vec2(2.,-2.);
        vec2 q = vec2(dot(uv,axis), dot(uv,vec2(-axis.y,axis.x)) * (1.+drop.y));
        float d = dot(q,q);
        float body = 1.-smoothstep(.07,.93,d);
        vec3 c = mix(vec3(.24,.54,.62), vec3(1.,.84,.56), smoothstep(.63,.98,drop.z));
        c += vec3(.35,.3,.23) * (1.-smoothstep(.01,.25,d));
        gl_FragColor=vec4(c, drop.x * body * (.86+.14*drop.w));
        #include <colorspace_fragment>
      }`
  });
  const plume = new T.Points(g,m);
  plume.frustumCulled = false;
  plume.visible = false;
  plume.renderOrder = -1.91;
  scene.add(plume);
  return plume;
}

// 中间密、四周疏的网格：城堡附近细，远处粗，一直铺到地平线
function grid(lite) {
  const steps = lite ? 152 : 236;
  const geometry = new T.PlaneGeometry(2, 2, steps, steps);
  const a = geometry.attributes.position;
  const span=x=>x*(18.3+6.71*x*x)+Math.sign(x)*380*Math.pow(Math.abs(x),24);
  for (let i = 0; i < a.count; i++) a.setXY(i, span(a.getX(i)), span(a.getY(i)));
  return geometry;
}

export function createWater(ctx, { backdrop, castle, trace }) {
  const { scene, camera, renderer, quality } = ctx;
  const hdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float');
  const type = hdr ? T.HalfFloatType : T.UnsignedByteType;
  const target = new T.WebGLRenderTarget(1, 1, { type });
  // 湖底和水丘不会同时出现，复用一张离屏画布。
  const through = new T.WebGLRenderTarget(1, 1, { type });
  const below = depths(castle.group, ctx.map, quality.detail > 0);
  const twin = camera.clone();
  const size = new T.Vector2(), forward = V();
  const home = castle.offset;
  const waves = basin(castle.update.contacts);
  waves.advance(3.2);   // 先把网格打包成静水：贴图刚建时全是 0，着色器会当成处处陡坡，湖面发白、倒影错位
  const field = new T.DataTexture(waves.image, cells, cells);
  field.minFilter = field.magFilter = T.LinearFilter;
  field.needsUpdate = true;
  const uniforms = {
    paint: { value: pigment(renderer) },
    trail: { value: trace.map },
    penned: { value: 0 },
    reflection: { value: target.texture },
    through: { value: through.texture },
    field: { value: field },
    resolution: { value: size },
    frameOrigin: { value: new T.Vector2() },
    time: { value: 0 },
    horizon: { value: 0.5 },
    sunX: { value: 0.7 },
    sunGlow: { value: 1 },
    emergence: { value: 0 },
    glimpse: { value: 0 }, lean: {value:0},
    breach: { value: new T.Vector2() },
    bias: { value: 0 },
    turn:{value:0},arrival:{value:0},
    home: { value: new T.Vector2(home.x, home.z) },
    raw: { value: new URLSearchParams(location.search).get('water') === 'raw' ? 1 : 0 },
  };
  const material = new T.ShaderMaterial({ uniforms, transparent: true, vertexShader: VERTEX, fragmentShader: FRAGMENT });
  const surface = new T.Mesh(grid(quality.detail > 0), material);
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(home.x, 0, home.z);
  surface.renderOrder = -2;     // 画在背景画板之后、绒球之前
  surface.frustumCulled = false;
  scene.add(surface);
  const plume = spray(scene, uniforms, quality.detail > 0);
  const sheets=breakers(scene,uniforms,SURFACE,quality.detail>0);

  return {
    surface,
    // 主屏的 sRGB、倒影和湖底的线性色彩需要不同程序。长镜头期间第一次编译会卡在水丘破开的那一帧。
    prepare() {
      const saved = renderer.getRenderTarget();
      const main = renderer.compileAsync(scene, camera);
      try {
        renderer.setRenderTarget(through);
        // 倒影用的程序会在绒球第一帧里自然就绪。喙和书房很晚才第一次出现在倒影里。
        const lake = renderer.compileAsync(below.scene, camera);
        const reflected = renderer.compileAsync(scene, camera);
        return Promise.all([main, lake, reflected]);
      } finally {
        renderer.setRenderTarget(saved);
      }
    },
    // 在水面上点一下（世界坐标）：访客的笔迹、落水的种子
    impulse(x, z, amount = 0.49, radius = 2.18) {
      waves.impulse(x - home.x, z - home.z, amount, radius);
    },
    // 水花按路程落下，连续移动时横向带动一片水。振幅和离散半径使用场景单位与网格格数。
    sweep(x,z,dx,dz) {
      waves.sweep(x - home.x, z - home.z, dx,dz);
    },
    clear() { waves.clear(); },
    ripple(dt) {
      if (waves.ripple(dt)) field.needsUpdate = true;
    },
    // 落点读同一份打包后的波高。水脚的半径、速度、阻尼和顶点着色器共用同一组值。
    level(x, z, t, radius) {
      const u = Math.round((x - home.x) * 3 + 48), v = Math.round((z - home.z - 12) * 3 + 48);
      const y = (waves.image[(v * cells + u) * 4] - 128) * .37 / 255;
      if (t<=3.3 || t>=6.5) return y;
      const inv = 1/Math.max(.001,radius);
      const dx = (x-home.x+.4)*inv, dz = (z-home.z+1.1)*inv/.82;
      const lag = .73*Math.sin(5.1*dx+1.96*dz) + .47*Math.cos(7.56*dz-3.1*dx);
      const wake = radius-8-(t-3.3)*5 + lag;
      const ring = T.MathUtils.smoothstep(t, 3.3, 4.4) * (1 - T.MathUtils.smoothstep(t, 4.5, 6.5));
      const strain = .5+.5*Math.sin(dx*13.11+dz*4.41+lag+t*.74);
      const first = Math.sin(wake*2)*Math.exp(-Math.abs(wake)*.39);
      const second = Math.sin(wake*3.22+.9*lag)*Math.exp(-Math.abs(wake+2.4)*.72);
      return y + ring*(.28+.72*strain)*(.51*first+.24*second);
    },
    // 推进波纹模拟；返回是否已起水丘（crest）、水丘的重心偏向、能量
    advance(simTime) {
      const state = waves.advance(simTime);
      uniforms.bias.value = state.bias;
      uniforms.turn.value = state.turn;
      uniforms.arrival.value = state.fall;
      if (state.changed) field.needsUpdate = true;
      return state;
    },
    // 在主画面渲染之前调用：先从镜像相机画一遍倒影；水丘期间再画一遍「透过水帘看到的城堡」
    // 蝶眼里的每格都在原地重新拍。复用湖的倒影机位与波面，
    // 只看第一层的屋子和远山。保持主相机、时钟与上一帧的倒影不变。
    portrait(view,plate,mirror,time) {
      const previous=renderer.getRenderTarget();
      const saved=size.clone(),mask=surface.layers.mask,shown=surface.visible;
      const prev={};
      for(const k of ['horizon','sunX','sunGlow','emergence','glimpse','time','penned','reflection'])prev[k]=uniforms[k].value;
      const prior={...backdrop.sun};
      try{
        view.getWorldDirection(forward);
        twin.copy(view);
        twin.position.y=-view.position.y;
        forward.y*=-1;
        twin.up.set(0,1,0);
        twin.lookAt(forward.add(twin.position));
        twin.updateMatrixWorld(true);
        surface.visible=false;
        backdrop.aim(twin);
        renderer.setRenderTarget(mirror);
        renderer.render(scene,twin);
        backdrop.aim(view,true);
        uniforms.horizon.value=backdrop.sun.horizon;
        uniforms.sunX.value=backdrop.sun.x;
        uniforms.sunGlow.value=T.MathUtils.smoothstep(backdrop.sun.y-backdrop.sun.horizon,0,.07);
        uniforms.emergence.value=19;
        uniforms.glimpse.value=uniforms.penned.value=0;
        uniforms.time.value=time;
        uniforms.reflection.value=mirror.texture;
        const rect=plate.viewport;
        size.set(rect.z,rect.w);
        uniforms.frameOrigin.value.set(rect.x,rect.y);
        surface.visible=true;surface.layers.enable(1);
        renderer.setRenderTarget(plate);
        renderer.render(scene,view);
      }finally{
        surface.layers.mask=mask;
        surface.visible=shown;
        size.copy(saved);
        for(const k of Object.keys(prev))uniforms[k].value=prev[k];
        uniforms.frameOrigin.value.set(0,0);
        backdrop.aim(camera);
        Object.assign(backdrop.sun,prior);
        renderer.setRenderTarget(previous);
      }
    },
    render(time, emergence, glimpse, breach, penAge = Infinity, lean = 0) {
      // 到书上再见到它。轻点不让已消失的旧笔迹重新发亮。
      uniforms.penned.value = (1 - T.MathUtils.smoothstep(penAge, .52, 3.2))
        * (1 - T.MathUtils.smoothstep(emergence, .18, 1.63));
      if (uniforms.penned.value > .001) trace.paint();
      uniforms.glimpse.value = glimpse;
      uniforms.lean.value = lean;
      uniforms.breach.value.copy(breach);
      uniforms.time.value = time;
      uniforms.emergence.value = emergence;
      renderer.getDrawingBufferSize(size);
      const w = Math.max(2, Math.ceil(size.x * 0.6)), h = Math.max(2, Math.ceil(size.y * 0.6));
      if (target.width !== w || target.height !== h) {
        target.setSize(w, h);
      }
      // 水底近处的飞檐和吊桥只有一两像素宽，反射可以模糊，透射单独留足精度。
      const ratio=quality.detail ? .84 : 1;
      through.setSize(Math.max(2,Math.ceil(size.x*ratio)),Math.max(2,Math.ceil(size.y*ratio)));

      // 地平线和落日在画面上的位置
      camera.getWorldDirection(forward);
      uniforms.horizon.value = backdrop.sun.horizon;
      uniforms.sunX.value = backdrop.sun.x;
      uniforms.sunGlow.value = T.MathUtils.smoothstep(backdrop.sun.y - backdrop.sun.horizon, 0, .07);

      // 镜像相机：位置与视线关于水面翻转，画面上下颠倒。倒影里一直有城堡——倒影先于实体。
      twin.copy(camera);
      twin.position.set(camera.position.x, -camera.position.y, camera.position.z);
      forward.y *= -1;
      twin.up.set(0, 1, 0);
      twin.lookAt(forward.add(twin.position));
      twin.updateMatrixWorld(true);
      backdrop.aim(twin);
      sheets.visible=plume.visible=false;
      surface.visible = false;
      castle.show();
      renderer.setRenderTarget(target);
      renderer.render(scene, twin);
      renderer.setRenderTarget(null);

      backdrop.aim(camera);
      if (glimpse > .001) {
        below.update(time);
        renderer.setRenderTarget(through);
        renderer.render(below.scene, camera);
        renderer.setRenderTarget(null);
      } else if (emergence > 0.001 && emergence < 4.74) {
        const mask = camera.layers.mask;
        camera.layers.set(1);
        try {
          renderer.setRenderTarget(through);
          renderer.render(scene, camera);
        } finally {
          camera.layers.mask = mask;
          renderer.setRenderTarget(null);
        }
      }
      // 主画面里，城堡在水丘破开之后才露出来
      castle.show(emergence,uniforms.turn.value);
      surface.visible = true;
      plume.visible = emergence > 1.28 && emergence < 5.8;
      sheets.visible = emergence>1.11 && emergence<5.52;
    },
    dispose() {
      scene.remove(surface, plume,sheets);
      sheets.geometry.dispose();sheets.material.dispose();
      plume.geometry.dispose();
      plume.material.dispose();
      surface.geometry.dispose();
      material.dispose();
      uniforms.paint.value.dispose();
      trace.map.dispose();
      field.dispose();
      target.dispose();
      through.dispose();
      below.dispose();
    },
  };
}
