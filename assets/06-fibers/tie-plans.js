/* 各种结的夹持、穿孔和收口。坐标中 y 向上，z 朝前。时间单位为秒。
   运动轨迹控制手上抓点，绳子由 tie-physics.js 单独积分。 */
(function(root){
'use strict'
const node=typeof module!=='undefined'&&module.exports
const P=node?require('./tie-physics.js'):root.TiePhysics
const {Tying,Path,scene,at,motion,clamp,mix,smooth,span,distance,lerp,times,STEP}=P
const patterns=node?require('./patterns.js'):root.FiberPatterns
const {Simulation}=node?require('./mechanics.js'):root.FiberDynamics
const {min,max,abs,sin,cos,PI,ceil,floor,hypot,round}=Math
const ids=['overhand','figure-eight','double-overhand','stevedore','bowline','figure-loop','slip','butterfly','reef','sheet','double-sheet','carrick','fisherman','zeppelin','clove','constrictor','cow','prusik','monkey','turks-head']
const TAU=2*PI
// 单结和活结的夹持轨迹。每行依次为秒数和每个夹子的三维目标。
// 按材料里程分开夹子，预留沿大弯分配的余量。绳圈成形前，先把手上折弯的轨迹理顺。
// 用辅助折线权衡夹持目标、段长、曲率、相邻时刻的加速度和接近距离，
// 这里只保留夹子的位置。无论哪一帧，夹住的点与其余绳身都由动力学积分。
const singleKeys=[
  [0.3,-1.405,1.254,-0.003,3.927,-0.996,0.019,0.573,-3.979,-0.079,-4.358,-3.752,-0.495,-7.192,-2.711,-0.854,-9.231,0.347,-0.596,-5.042,4.861,0.42],
  [0.6,-1.411,1.437,-0.009,3.887,-0.997,0.046,0.766,-4.172,-0.088,-4.049,-3.355,-0.676,-6.652,-1.822,-1.021,-8.008,1.574,-0.756,-2.933,5.298,0.427],
  [0.9,-1.414,1.455,-0.014,3.923,-0.986,0.07,0.893,-4.18,-0.091,-3.707,-2.747,-0.863,-5.9,-0.679,-1.224,-6.298,2.947,-0.924,-0.506,5.701,0.404],
  [1.2,-1.412,1.437,-0.017,3.953,-0.988,0.085,0.943,-4.126,-0.087,-3.367,-2.12,-0.988,-5.065,0.363,-1.357,-4.531,3.972,-1.038,1.68,5.943,0.39],
  [1.5,-1.411,1.428,-0.017,3.962,-1.001,0.093,0.942,-4.056,-0.079,-3.028,-1.535,-1.032,-4.21,1.221,-1.404,-2.837,4.6,-1.071,3.596,5.884,0.455],
  [1.8,-1.41,1.424,-0.016,3.95,-1.027,0.1,0.864,-3.929,-0.079,-2.648,-0.87,-1.047,-3.224,2.064,-1.392,-1.057,4.996,-1.011,5.498,5.555,0.627],
  [2.1,-1.409,1.417,-0.016,3.92,-1.063,0.109,0.693,-3.699,-0.103,-2.242,-0.123,-1.055,-2.104,2.863,-1.326,0.713,5.204,-0.893,7.275,5.043,0.891],
  [2.4,-1.408,1.409,-0.016,3.883,-1.097,0.118,0.499,-3.414,-0.143,-1.86,0.55,-1.054,-1.076,3.438,-1.222,2.145,5.237,-0.753,8.614,4.433,1.195],
  [2.7,-1.407,1.403,-0.017,3.855,-1.115,0.125,0.376,-3.211,-0.182,-1.611,0.945,-1.05,-0.434,3.702,-1.099,2.964,5.144,-0.535,9.296,3.768,1.555],
  [3,-1.406,1.401,-0.019,3.845,-1.117,0.131,0.341,-3.159,-0.223,-1.543,1.038,-1.052,-0.223,3.724,-0.906,3.198,4.944,-0.053,9.236,2.881,2.313],
  [3.3,-1.406,1.402,-0.021,3.841,-1.117,0.14,0.341,-3.178,-0.286,-1.535,1.016,-1.061,-0.187,3.64,-0.583,3.115,4.624,0.82,8.497,1.676,3.683],
  [3.6,-1.407,1.406,-0.024,3.833,-1.119,0.151,0.34,-3.196,-0.364,-1.504,1,-1.067,-0.161,3.519,-0.197,2.859,4.286,1.834,7.404,0.495,4.99],
  [3.9,-1.408,1.41,-0.027,3.823,-1.122,0.163,0.34,-3.209,-0.43,-1.469,0.99,-1.067,-0.174,3.406,0.117,2.497,4.125,2.614,6.091,-0.475,5.46],
  [4.2,-1.408,1.414,-0.03,3.816,-1.125,0.174,0.343,-3.212,-0.468,-1.442,0.989,-1.067,-0.225,3.336,0.319,2.124,4.027,3.129,4.104,-1.205,4.678],
  [4.5,-1.409,1.416,-0.033,3.813,-1.127,0.183,0.346,-3.2,-0.484,-1.415,1.012,-1.071,-0.302,3.323,0.448,1.708,3.675,3.515,2.304,-1.431,2.669],
  [4.8,-1.408,1.417,-0.035,3.813,-1.128,0.189,0.342,-3.175,-0.492,-1.395,1.057,-1.076,-0.37,3.323,0.553,1.323,2.867,3.648,1.37,-1.181,-0.02],
  [5.1,-1.408,1.417,-0.037,3.811,-1.128,0.192,0.332,-3.15,-0.492,-1.395,1.096,-1.096,-0.394,3.283,0.614,1.034,2.013,3.457,1.225,-1.101,-1.504],
  [5.4,-1.408,1.418,-0.039,3.81,-1.126,0.194,0.328,-3.141,-0.477,-1.423,1.1,-1.145,-0.431,3.242,0.575,0.854,1.505,3.17,2.093,-1.142,-1.994],
  [5.7,-1.408,1.42,-0.04,3.809,-1.124,0.193,0.325,-3.135,-0.456,-1.47,1.096,-1.183,-0.476,3.193,0.529,0.805,1.064,2.791,3.333,-1.161,-2.14],
  [6,-1.407,1.415,-0.041,3.814,-1.12,0.188,0.323,-3.116,-0.437,-1.535,1.102,-1.192,-0.481,3.113,0.5,0.845,0.571,2.272,4.553,-0.916,-1.928],
  [6.3,-1.406,1.382,-0.037,3.828,-1.111,0.17,0.324,-3.087,-0.405,-1.587,1.122,-1.159,-0.402,3.002,0.483,0.969,0.077,1.552,5.649,-0.344,-1.019],
  [6.7,-1.406,1.33,-0.031,3.844,-1.098,0.143,0.328,-3.069,-0.363,-1.579,1.143,-1.097,-0.285,2.884,0.495,1.126,-0.241,0.906,6.299,0.013,-0.137]
]
const slipKeys=[
  [0.3,-1.243,1.25,-0.003,3.926,-0.783,0.02,0.658,-3.95,-0.086,-4.399,-3.754,-0.498,-6.929,-2.846,-0.829,-9.233,0.33,-0.607,-7.795,3.821,0.291,-3.923,4.832,0.431,-0.189,4.637,0.432,3.853,4.141,0.296,6.827,3.451,0.145],
  [0.6,-1.259,1.444,-0.01,3.871,-0.794,0.048,0.848,-4.161,-0.111,-4.085,-3.347,-0.685,-6.402,-1.978,-1.004,-8.096,1.551,-0.775,-5.935,4.638,0.166,-1.967,5.32,0.474,1.757,5.044,0.511,5.562,3.677,0.42,7.877,1.699,0.297],
  [0.9,-1.263,1.469,-0.017,3.894,-0.794,0.075,0.98,-4.179,-0.125,-3.726,-2.715,-0.88,-5.705,-0.896,-1.211,-6.484,2.914,-0.92,-3.627,5.424,0.068,0.388,5.813,0.507,4.08,5.295,0.604,7.342,2.971,0.574,8.593,0.192,0.538],
  [1.2,-1.26,1.446,-0.019,3.928,-0.804,0.093,1.04,-4.118,-0.122,-3.374,-2.064,-1.012,-4.965,0.1,-1.342,-4.817,3.971,-0.984,-1.541,5.987,0.026,2.482,6.172,0.573,6.079,5.265,0.722,8.6,2.185,0.797,9.059,-0.833,0.863],
  [1.5,-1.257,1.431,-0.018,3.944,-0.827,0.103,1.044,-4.047,-0.105,-3.017,-1.457,-1.058,-4.186,0.958,-1.389,-3.251,4.72,-1.007,0.27,6.292,0.051,4.281,6.16,0.677,7.707,4.803,0.886,9.17,1.179,1.212,8.474,-1.775,1.51],
  [1.8,-1.253,1.425,-0.016,3.933,-0.865,0.111,0.962,-3.942,-0.091,-2.597,-0.779,-1.073,-3.262,1.818,-1.395,-1.582,5.31,-1.014,2.146,6.282,0.076,6.076,5.552,0.759,9.068,3.486,1.122,8.816,-0.235,1.937,6.568,-2.18,2.577],
  [2.1,-1.247,1.418,-0.016,3.899,-0.915,0.117,0.774,-3.736,-0.108,-2.166,-0.034,-1.076,-2.223,2.647,-1.347,0.276,5.621,-0.986,4.149,5.882,0.032,7.782,4.302,0.815,9.67,1.321,1.549,7.533,-1.515,2.857,4.603,-1.737,3.638],
  [2.4,-1.241,1.409,-0.017,3.852,-0.965,0.124,0.549,-3.456,-0.156,-1.792,0.645,-1.067,-1.224,3.267,-1.235,1.981,5.517,-0.89,5.888,5.131,-0.023,8.921,2.712,0.975,9.255,-0.648,2.174,6.05,-2.145,3.668,3.231,-1.228,4.369],
  [2.7,-1.237,1.402,-0.018,3.817,-0.998,0.129,0.393,-3.243,-0.213,-1.547,1.058,-1.052,-0.538,3.544,-1.079,3.035,5.203,-0.659,6.894,4.355,0.095,9.298,1.454,1.347,8.456,-1.668,2.892,4.83,-2.242,4.243,2.1,-0.965,4.715],
  [3,-1.236,1.398,-0.019,3.803,-1.012,0.133,0.343,-3.191,-0.271,-1.481,1.149,-1.049,-0.309,3.552,-0.867,3.33,4.948,-0.122,7.126,3.859,0.647,9.164,0.815,2.083,7.579,-1.883,3.788,3.713,-1.878,4.665,0.958,-0.558,4.744],
  [3.3,-1.237,1.397,-0.018,3.798,-1.022,0.141,0.35,-3.223,-0.348,-1.482,1.104,-1.059,-0.305,3.456,-0.569,3.189,4.726,0.809,6.926,3.565,1.74,8.683,0.482,3.308,6.406,-1.666,4.911,2.46,-1.041,5.035,-0.22,0.389,4.683],
  [3.6,-1.239,1.398,-0.017,3.792,-1.037,0.151,0.364,-3.253,-0.442,-1.462,1.07,-1.063,-0.316,3.332,-0.223,2.904,4.469,1.806,6.572,3.279,2.928,7.876,0.153,4.629,4.947,-1.259,5.914,1.17,0.006,5.33,-1.365,1.573,4.637],
  [3.9,-1.24,1.398,-0.018,3.786,-1.05,0.162,0.375,-3.268,-0.523,-1.435,1.056,-1.056,-0.35,3.223,0.069,2.611,4.267,2.505,6.183,2.899,3.657,6.756,-0.332,5.342,3.412,-0.889,6.314,-0.099,0.939,5.468,-2.532,2.57,4.583],
  [4.2,-1.241,1.395,-0.019,3.78,-1.06,0.176,0.383,-3.274,-0.575,-1.42,1.053,-1.058,-0.415,3.162,0.237,2.265,4.019,3.023,5.65,2.232,3.966,5.153,-1.116,4.785,1.793,-0.566,5.876,-1.418,1.832,5.335,-3.887,3.329,4.333],
  [4.5,-1.241,1.392,-0.021,3.774,-1.071,0.186,0.378,-3.262,-0.603,-1.398,1.077,-1.065,-0.435,3.121,0.351,1.849,3.434,3.529,4.624,0.843,4.235,3.073,-1.623,2.972,0.327,-0.026,4.68,-2.522,2.698,4.937,-5.146,3.781,3.832],
  [4.8,-1.241,1.391,-0.022,3.768,-1.082,0.191,0.362,-3.238,-0.616,-1.373,1.114,-1.07,-0.408,3.051,0.469,1.425,2.58,3.843,3.06,-0.831,4.008,1.583,-1.461,1.14,-0.462,0.631,3.136,-3.075,3.158,4.33,-5.817,3.876,3.247],
  [5.1,-1.241,1.389,-0.024,3.765,-1.091,0.193,0.348,-3.222,-0.617,-1.368,1.133,-1.103,-0.416,2.999,0.506,1.031,1.833,3.803,1.987,-1.742,3.089,1.26,-1.273,-0.252,-0.451,0.988,1.732,-3.115,3.031,3.571,-5.853,3.844,2.561],
  [5.4,-1.241,1.386,-0.027,3.763,-1.097,0.195,0.343,-3.216,-0.61,-1.385,1.143,-1.143,-0.466,2.996,0.471,0.765,1.211,3.41,1.584,-2.129,1.75,1.744,-1.056,-1.517,0.02,0.954,0.681,-2.86,2.519,2.744,-5.419,3.769,1.729],
  [5.7,-1.241,1.386,-0.03,3.761,-1.102,0.198,0.336,-3.211,-0.602,-1.42,1.152,-1.159,-0.501,2.985,0.443,0.71,0.663,2.83,1.632,-2.383,0.598,2.726,-0.882,-2.2,0.793,0.835,0.058,-2.439,1.964,1.982,-4.881,3.593,1.232],
  [6,-1.24,1.382,-0.031,3.763,-1.101,0.193,0.325,-3.198,-0.582,-1.479,1.161,-1.155,-0.495,2.945,0.409,0.864,0.214,2.174,2.261,-2.615,-0.146,4.263,-0.803,-2.092,1.888,0.801,-0.25,-1.755,1.44,1.279,-4.335,3.042,1.121],
  [6.3,-1.242,1.348,-0.028,3.778,-1.088,0.17,0.315,-3.172,-0.529,-1.533,1.181,-1.114,-0.427,2.883,0.382,1.11,-0.176,1.393,3.314,-2.684,-0.649,5.913,-0.722,-1.515,3.031,0.737,-0.473,-0.867,0.925,0.625,-3.624,2.158,1.049],
  [6.7,-1.245,1.295,-0.022,3.8,-1.069,0.139,0.311,-3.148,-0.462,-1.536,1.203,-1.051,-0.324,2.812,0.387,1.28,-0.435,0.757,4.107,-2.57,-0.89,6.918,-0.644,-0.99,3.766,0.606,-0.63,-0.212,0.564,0.223,-3.026,1.511,0.945]
]
// 对穿圈过程用相邻两次夹持目标估计同一个切向速度，起止速度置零。
function hand(keys,t){
  let j=0
  while(j<keys.length-2&&t>keys[j+1][0])j++
  const a=keys[max(0,j-1)],b=keys[j],c=keys[j+1],d=keys[min(j+2,keys.length-1)]
  const span=c[0]-b[0],u=min(1,max(0,(t-b[0])/span)),v=1-u,r=u*u*(1+2*v)
  const first=j?span*u*v*v/(c[0]-a[0]):0,last=j+2<keys.length?-span*u*u*v/(d[0]-b[0]):0
  const pos=[]
  for(let i=1;i<b.length;i++)pos.push(b[i]+r*(c[i]-b[i])+first*(c[i]-a[i])+last*(d[i]-b[i]))
  return pos
}
function overhand(slip=false){
  const raw=[[-6,1,0],[0,1,0],[2.3,1,0],[3.85,-0.1,0],[3.83,-1.9,0],[2.37,-3.3,0],[0,-3.7,-0.1],[-4.7,-3.86,-0.4],[-7.5,-3,-0.8],[-9.36,-1,-0.86],[-9.62,1.05,-0.1],[-8.44,3.65,0.43],[-5.91,4.49,0.36]]
  if(slip)raw.push([-.7,4.4,.42],[3.2,4.33,.23],[6.2,4.18,.1])
  const a=new Path(raw)
  const r=slip?.327:.368,points=a.nodes(1.04*r),n=points.length-1
  const model=scene(slip?'slip':'overhand',[{points,r,color:slip?'#286753':'#b74329'}],[],-.1,.13)
  // 初始里程、标记种类、夹子的柔度。长端单独牵引。
  const stations=[[4.65,0,.58],[11,0,.9],[16,0,1.1],[21,1,.27],[24,0,.34],[28,0,.32]]
  if(slip)stations.push([32,0,.32],[36,3,.18],[40,0,.39],[44,0,.36],[a.length,2,.37])
  else stations.push([a.length,3,.19])
  const indices=stations.map(([s])=>round(n*s/a.length))
  const keys=[[0,...indices.flatMap(i=>points[i])],...(slip?slipKeys:singleKeys)]
  const left=slip?[[6.7,-6,1,0],[10.6,-18.84,-.11,0]]
    :[[6.7,-6,1,0],[8.8,-9.3,.62,0],[11,-13.6,.15,0]]
  const pulls=stations.map(([,role],j)=>{
    if(role<2)return null
    const end=slip?(role===3?[[10.6,7.72,.02,.19]]:[[10.6,-2.45,1.52,.48]])
      :[[8.8,9.3,.31,.03],[11,13.6,.15,0]]
    return [[6.7,...keys.at(-1).slice(1+j*3,4+j*3)],...end]
  })
  return {
    id:model.id,model,seconds:12,method:'grip',mu:.23,bend:slip?3.2:1.47,iterations:10,
    phases:times(slip?[
      [0,'搭一个圈','将工作端向上带过长端背后，保留大孔。'],
      [2.8,'折起绳尾','折回一段，捏住弯头。金点跟着弯头移动。'],
      [4.15,'送入绳湾','弯头穿过圈心。短尾留在原来一面。'],
      [5.67,'拉出弯头','继续把弯头往右带。'],
      [6.7,'收住圈根','牵住长端和弯头，左边保留一条能抽动的短尾。']
    ]:[
      [0,'留出绳圈','把弯回的一段带到长端后面。'],
      [2.8,'绕过长端','绳尾从上面翻回，移到圈口正面。'],
      [4.42,'穿过圈心','让绳尾由前往后进圈，再从右侧牵出来。'],
      [6.7,'放开绳圈','松开中间的夹持点。两端分别向左右牵拉。'],
      [8.8,'收紧','继续拉开两端，三段交叠的绳身逐渐靠拢。']
    ]),
    controls(g,t){
      g.add(0,motion(left,t),.34,1,2)
      const pos=hand(keys,t)
      for(let j=0;j<stations.length;j++){
        const [,role,alpha]=stations[j]
        const w=role>=2?1:1-span(t,6.67,7.22)
        if(!w)continue
        const target=t>6.7&&pulls[j]?motion(pulls[j],t):pos.slice(j*3,j*3+3)
        g.add(indices[j],target,alpha,w,role)
      }
    }
  }
}
// 送绳架。预松弛后的成品只用于确定导眼布局。另行构造等长的开绳。
function guideStock(path,r,amount,dir,normal,lead=0){
  const a=path.get(0),q=path.get(min(1.25*r,path.length*.1))
  const unit=v=>{const l=hypot(...v);return v.map(x=>x/l)}
  const u=unit(dir||a.map((v,i)=>v-q[i]))
  const north=normal||(abs(u[0])>.55?[0,a[1]>0?-1:1,0]:[a[0]<0?-1:1,0,0])
  const dot=north.reduce((s,x,i)=>s+u[i]*x,0)
  const v=unit(north.map((x,i)=>x-u[i]*dot))
  const separation=r*2.93
  const pitch=separation/TAU
  const R=sqrtStock(amount+lead,separation,r)
  const axis=(x,y)=>a.map((c,i)=>c+x*u[i]+y*v[i])
  const store=[a,axis(.6*r,0),axis(R*.52+lead,0)]
  let t=0,len=R+lead
  for(let j=0;j<5000&&len<amount+r*2;j++){
    const rho=R-pitch*t
    store.push(axis(R+lead+rho*sin(t),R-rho*cos(t)))
    t+=.075
    len+=.075*rho
  }
  if(!(len>amount))throw Error('送绳长度不足')
  const stock=new Path(store,r*.13)
  return stock
}
function sqrtStock(amount,separation,r){
  return Math.sqrt(amount*separation/PI+(3.6*r)**2)
}
// 离散的导眼只约束它们夹住的材料位置。两处导眼之间的所有节点仍由动力学控制。
// 直臂留长一些，转弯处加密。在活端刚刚经过或余绳将要退出时逐渐交接。
function eyelets(pos,a,b,r,interval=1){
  const list=[]
  let f=a
  while(f<b-r*.7){
    let j=min(b,f+r*8*interval)
    const base=pos(f)
    while(j-f>r*2.47*interval){
      const end=pos(j)
      let err=0
      for(const u of [.26,.5,.74])err=max(err,distance(pos(mix(f,j,u)),lerp(base,end,u)))
      if(err<r*.31*interval)break
      j=f+(j-f)*.85
    }
    if(j>=b-.8*r)break
    list.push({s:j,point:pos(j)})
    f=j
  }
  return list
}
function feedLine(path,r,color,spec,options={}){
  const {dir,north,lead=0}=options
  const L=path.length
  const f=spec[0][1]*L
  const stock=guideStock(path,r,L-f,dir,north,lead)
  const get=s=>s>=0?path.get(s):stock.get(-s)
  const n=round(L/(r*1.055))
  const ds=L/n
  const points=Array.from({length:n+1},(_,i)=>get(f+(i-n)*ds))
  const markers=[...eyelets(get,f-L,0,r,1.35),{s:0,point:get(0)},...eyelets(get,0,L,r,options.spacing||1.56)]
  const a=get(0),b=get(L),timing=spec.map(([t,h])=>[t,h*L])
  const pathAt=t=>motion(timing,t)[0]
  return {line:{r,color,points},L,path,stock,markers,spec,get,pathAt,ds,options,
    drive(g,t,support,u,which){
      const line=g.sim.model.lines[which],first=line.start,last=line.stop-1
      const s=pathAt(t),start=s-L
      const move=(x,d)=>d?x.map((v,k)=>v+u*d[k]):x
      const head=t>timing[0][0]&&t<timing.at(-1)[0]
      g.add(first,move(get(start),options.pull?.[0]),options.tension||.46,1,2)
      g.add(last,move(get(s),options.pull?.[1]),.16,1,head?3:2)
      if(support>0)for(const m of markers){
        const d=s-m.s
        if(d<=0||d>=L)continue
        const w=clamp(min(d,L-d)/(2.22*r))
        g.add(last-d/ds,m.point,m.s<0?.86:options.soft||.58,support*smooth(w),0)
      }
      if(options.clips&&u>0){
        for(const [x,drift,alpha=.51] of options.clips){
          g.add(first+x*n,move(get(x*L),drift),alpha,smooth(min(1,3.8*u)),1)
        }
      }
    }}
}
function guided(id,cfg){
  const dress=new Simulation(patterns.create(id))
  const lines=dress.model.lines
  const tracks=lines.map((line,i)=>{
    const options=cfg.lines?.[i]||cfg.first||{}
    const path=[]
    for(let j=line.start;j<line.stop;j++){
      let p=at(dress.p,j)
      if(cfg.map)p=cfg.map(p,i,j-line.start)
      path.push(p)
    }
    if(options.shape)path.splice(0,path.length,...options.shape)
    if(options.reverse)path.reverse()
    if(options.before)path.unshift(...options.before)
    if(options.after)path.push(...options.after)
    const r=line.r*(options.gauge||cfg.gauge||.83)
    return feedLine(new Path(path,r*.118),r,line.color,options.spec||cfg.spec,options)
  })
  const {yaw,pitch,poles}=dress.model
  const model=scene(id,tracks.map(t=>t.line),poles,cfg.yaw??yaw,cfg.pitch??pitch)
  const end=max(...tracks.map(a=>a.spec.at(-1)[0]))
  const relax=cfg.relax||2.95
  return {
    id,model,tracks,method:'feed',end,seconds:end+relax+.7,mu:cfg.mu??.24,bend:cfg.bend||1,iterations:cfg.it||8,
    phases:times(stages[id]),
    controls(g,t){
      const u=span(t,end+.12,end+relax)
      const support=1-(1-(cfg.keep??0))*span(t,end,end+min(.94,relax*.49))
      for(let j=0;j<tracks.length;j++)tracks[j].drive(g,t,support,u,j)
    }
  }
}
// 时间取自各个活端到达空间交点的时刻。每段先提示即将发生的操作，最后才收口。
const stages={
  'figure-eight':[
    [0,'弯出绳圈','蓝绳向右送出，弯回后留住右边的开口。'],
    [2.69,'越过长端','把绳尾从长端前面带过去。'],
    [3.86,'从背后绕回','转到左侧，从长端背后绕回来。'],
    [5.62,'送回原圈','从斜股前面经过，再从第一道圈的背后穿出。'],
    [8.66,'拉出斜腰','松开中间的导向，拉住两端。看两个孔怎样靠近。']
  ],
  'double-overhand':[
    [0,'留长绳尾','向右送绳，往下折回，留足两圈的余量。'],
    [3.48,'第一次穿入','绳尾从长端后面升起，翻到前面，穿进大圈。'],
    [5.74,'同向再绕','继续绕同一段长绳，从背后带回来。'],
    [7.04,'第二次穿入','穿过同一个大圈，在第一卷右边排出第二卷。'],
    [9.7,'合拢双卷','两端拉开。松散的卷圈转动，绳身逐渐贴合。']
  ],
  stevedore:[
    [0,'留出右湾','将绳尾绕回，右边的绳湾保持敞开。'],
    [2.58,'绕长端一周','先越到长端前面，再从背面绕回来。'],
    [4.32,'继续绕第二周','沿相同方向再绕一周，留出两道卷。'],
    [6.54,'回穿旧湾','绳尾折向右边，越过斜股，再从原绳湾穿出。'],
    [9.84,'收紧卷圈','往左右拉开，两道卷逐渐靠近。']
  ],
  bowline:[
    [0,'先留小圈','把绳尾向下带，再绕回来跨过长端。'],
    [3.02,'留出大圈','右边留出大绳湾，带着尾端回到小圈口。'],
    [5.96,'绳尾钻出','从小圈的背面穿到前面。'],
    [7.13,'兜过长端','绳尾从左边长端的后面兜一圈。'],
    [8.19,'返回小圈','紧贴来路往回穿，让尾端停在大圈内侧。'],
    [10.65,'整理圈根','同时牵住左边长端、圈顶和短尾，收紧圈根。']
  ],
  'figure-loop':[
    [0,'先走单股','留出足够长的绳尾，向下弯出第一道绳湾。'],
    [3.21,'做松八字','绕过长端，回到第一道绳湾，穿成单股八字。'],
    [5.88,'留下大环','向下绕一圈。绳尾转回来，对准刚才的出口。'],
    [8.37,'贴着原股回穿','沿原路反向穿入，保持两股并排。'],
    [10.84,'绕过腰部','跟随第一股的弯折，不要把相邻两股绞在一起。'],
    [13.01,'从长端旁穿出','再走完最后的弯道，绳尾向上离开结体。'],
    [15.65,'三处牵住','上方两端与下方大环各自向外。翻转查看并行的绳路。']
  ],
  reef:[
    [0,'第一次交搭','蓝绳从右向左，压在红绳前面。'],
    [2.36,'交出第一个半结','两端继续绕过对方，交换左右位置。'],
    [4.25,'向下折回','两个尾端一起折到下方。蓝尾现在位于左侧。'],
    [5.57,'换向交搭','这次蓝绳从左向右，仍压在红绳前面。'],
    [7.42,'完成第二个半结','两端绕过彼此，同色的两头从同侧退出。'],
    [10.6,'向两边拉开','四个端头分别向外，让两只相扣的绳湾合拢。']
  ],
  sheet:[
    [0,'折起粗绳','蓝绳向右折出一个 U 形的绳湾。'],
    [4.5,'从下面穿过','细绳先从弯头背后经过，再穿进蓝色绳湾。'],
    [6.32,'包住两臂','沿短尾外侧绕到背后，依次包过蓝绳的两条边。'],
    [9.02,'掖进斜股','尾端跨到蓝绳前面，钻到自己刚才的橙色斜股下面。'],
    [12,'向外拉齐','分别牵住两色绳端，蓝色绳湾将橙绳留在中间。']
  ],
  'double-sheet':[
    [0,'折起粗绳','用蓝绳折出一只开口向左的绳湾。'],
    [4.5,'从下面穿过','橙色细绳从蓝色弯头背后穿进绳湾。'],
    [6.27,'第一道包绕','细绳先跨过短尾，再绕到两条蓝绳背后。'],
    [8.28,'同向再包一次','将第二卷紧挨第一卷，再绕过两股蓝绳。'],
    [9.94,'掖进斜股','绕回正面，橙色绳尾从自己的斜股下方穿出。'],
    [12,'留出并排双卷','向两侧拉住端头。转到背面可以数出两道横绕。']
  ],
  carrick:[
    [0,'红绳成圈','尾端绕过右侧，从红色长端背后经过，留下开环。'],
    [4.52,'蓝绳入圈','从红圈背面横过，先让蓝绳留在下方。'],
    [6.9,'绕过外臂','蓝绳跨过红色长端，绕回后从红色短尾下方经过。'],
    [9.02,'再次穿回','先越过红绳，再钻到蓝绳自己下面，最后从红圈上方离开。'],
    [12,'整理交叉','四端轻轻外牵，保留便于观察的摊开形态。']
  ],
  fisherman:[
    [0,'反向重叠','红绳朝右，蓝绳朝左，两股在中间搭接。'],
    [2.1,'红尾绕两圈','带着红尾围住两股。第二卷靠近中间。'],
    [5.18,'红尾回穿','从两道红色卷圈的中间向右穿出。'],
    [7.72,'蓝尾绕两圈','换成蓝尾，在左边镜像绕两周。'],
    [11.05,'蓝尾回穿','从双卷中向左穿出。两条短尾朝外。'],
    [13.8,'靠拢两结','向左右牵开长端，观察两个短筒相向靠近。']
  ],
  zeppelin:[
    [0,'相向弯折','蓝绳和红绳由两侧相向送出，各自折成一个弯。'],
    [3.28,'交叠两个圈','让蓝绳从自身前面搭过，红绳从自身后面经过。'],
    [5.69,'共穿中孔','蓝尾绕到背后，红尾翻到前面。两端相向穿孔。'],
    [7.21,'分开短尾','两条短尾朝上下相反方向伸出。'],
    [9.1,'四端整理','轻拉长端，确认两只单结在中间互扣。']
  ],
  clove:[
    [0,'绕过杆背','绳尾从正面翻到杆后，再从下方带回来。'],
    [3.01,'斜跨长端','把绳尾向右斜着搭过去，压住前一圈。'],
    [4.22,'再绕一圈','沿原来的方向绕杆，右边排出第二卷。'],
    [6.8,'穿进斜桥','把绳尾从斜跨的一股和杆面之间穿出。'],
    [9.25,'向两端牵拉','收住两道绳圈，在杆前留下一道斜桥。']
  ],
  constrictor:[
    [0,'形成第一圈','把绳尾翻过横杆，从背后绕回。'],
    [3.09,'斜跨长端','在正面斜着搭过第一股。'],
    [4.18,'绕出第二圈','贴着第一圈同向再绕一周。'],
    [6.7,'先穿斜股','让绳尾从上方斜桥的后面往左穿。'],
    [7.42,'再穿第一圈','继续从第一圈下方钻出，留一个藏在桥下的半结。'],
    [9.25,'压住内结','往两端牵开，留意斜桥下面的交叉。']
  ],
  monkey:[
    [0,'第一组三圈','先在同一方向并排绕三圈，留出中间的通道。'],
    [6.12,'转向九十度','从前面换轴，绕到第一组外侧。'],
    [8.58,'第二组三圈','同向排完三卷。第一组的中间仍有空腔。'],
    [12.48,'从空腔穿入','再次换轴，穿进第一组，包住第二组。'],
    [15.46,'补齐最后两圈','平行绕完余下两卷，绳尾从球体下方离开。'],
    [20.23,'收束球形','轻拉两端，保留部分支撑，展示三组三圈如何相扣。']
  ],
  'turks-head':[
    [0,'斜向起绳','沿圆周走一圈，上下折返形成最初的弯头。'],
    [4.62,'交替换层','第二周开始，碰到原股时交替从里面和外面经过。'],
    [9.08,'沿空隙回穿','再绕最后一周，填入两股之间，保持交替穿压。'],
    [12.46,'回到起点','绕到起头的绳段旁边，形成上下各五个弯。'],
    [14.41,'整理成环','牵开两条短尾，保留部分导向，使单线编环保持展开。']
  ]
}
function machinery(id){
  switch(id){
  case 'figure-eight':return guided(id,{
    spec:[[0,.105],[2.64,.46],[5.38,.7],[8.66,1]],
    first:{dir:[-1,0,0],pull:[[-4.1,-.48,0],[4.1,-1,0]]}
  })
  case 'double-overhand':{
    const shape=[[-6.35,1.17,0],[-2.5,1.17,0],[1.7,1.17,0],[3.16,.94,0],[4.1,-.38,.12],[3.7,-1.9,0],[2,-2.29,0],[-.5,-2.35,0],[-2.1,-1.65,-.19],[-2.53,.19,-.63]]
    for(let i=0;i<=56;i++){
      const a=i*PI/14
      shape.push([-2.25+i*4.82/56,1.17+1.02*sin(a),-1.02*cos(a)])
    }
    shape.push([3.1,1.81,-.68],[4.68,1.87,-.26],[6.34,1.71,0])
    return guided(id,{
      spec:[[0,.112],[4.23,.55],[6.67,.748],[9.7,1]],relax:3.83,
      first:{shape,dir:[-1,0,0],pull:[[-6.78,-.83,0],[6.78,-1.18,0]]}
    })
  }
  case 'stevedore':return guided(id,{
    spec:[[0,.078],[2.82,.397],[5.83,.65],[9.84,1]],
    map:([x,y,z],i,j)=>j<30?[x,.43,0]:[x,y,z*(1+.9*span(j,33,45)*(1-span(j,76,89))+.85*span(j,95,100)*(1-span(j,101,108)))],
    first:{dir:[-1,0,0],pull:[[-4.23,-.48,0],[4.23,-1,0]]}
  })
  case 'bowline':return guided(id,{
    spec:[[0,.087],[3.1,.34],[6,.65],[7.5,.77],[10.65,1]],
    first:{dir:[-1,0,0],pull:[[-2.3,0,0],[.65,0,0]],clips:[[.51,[1.5,0,0]]]}})
  case 'figure-loop':return guided(id,{
    spec:[[0,.054],[5.4,.39],[8.6,.57],[15.65,1]],
    first:{dir:[.43,1,0],pull:[[.2,1.27,0],[-.45,1.27,0]],clips:[[.50,[0,-1.12,0]]]}})
  case 'reef':return guided(id,{
    lines:[{dir:[-1,0,0],spec:[[0,.107],[2.58,.385],[4.93,.574],[7.58,.795],[10.6,1]],pull:[[-1.05,.07,0],[-.56,0,0]]},
    {dir:[1,0,0],reverse:true,spec:[[0,.088],[2.58,.34],[4.93,.52],[7.58,.744],[10.6,1]],pull:[[.56,.07,0],[1.05,0,0]]}]})
  case 'sheet':
  case 'double-sheet':
  case 'carrick':return guided(id,{
    lines:[{dir:[-1,0,0],spacing:id==='double-sheet'?1.18:1.46,spec:[[0,.138],[4.7,1]],pull:[[-1.05,.07,0],[-.56,0,0]]},
    {dir:[1,0,0],spacing:id==='double-sheet'?1.04:1.46,spec:[[0,id==='double-sheet'?.046:.089],[4.5,id==='double-sheet'?.046:.089],[8.35,.56],[12,1]],pull:[[1.05,0,0],[.35,-.4,0]]}]})
  case 'fisherman':return guided(id,{
    lines:[{dir:[-1,0,0],spec:[[0,.092],[2.1,.265],[5.2,.71],[7.8,1]],pull:[[-2.36,0,0],[0,0,0]]},
    {dir:[1,0,0],spec:[[0,.092],[2.1,.265],[7.6,.265],[11.2,.71],[13.8,1]],pull:[[2.36,0,0],[0,0,0]]}]})
  case 'zeppelin':return guided(id,{
    lines:[{dir:[-1,0,0],spec:[[0,.11],[3.6,.5],[6.12,.73],[9.1,1]],pull:[[-1.5,0,0],[0,-.3,0]]},
    {dir:[1,0,0],spec:[[0,.11],[3.6,.5],[6.12,.73],[9.1,1]],pull:[[1.5,0,0],[0,.3,0]]}]})
  case 'clove':
  case 'constrictor':{
    const d=id==='clove'?.674:1.16
    return guided(id,{
      spec:[[0,.081],[3.24,.46],[6.93,.81],[9.25,1]],
      first:{dir:[-.2,-1,0],pull:[[0,-d,0],[0,d,0]]}})
  }
  case 'monkey':return guided(id,{
    gauge:.865,keep:.2,spec:[[0,.013],[6.1,.34],[12.44,.66],[20.23,1]],
    first:{dir:[.23,-1,0],pull:[[.3,-.55,.18],[-.3,-.55,-.21]]}})
  case 'turks-head':return guided(id,{
    gauge:.816,keep:.3,spec:[[0,.024],[4.7,.35],[9.14,.675],[14.41,1]],
    first:{before:[[2.18,-3.17,3.94],[1.54,-2.16,3.52],[1.14,-1.46,3.07]],after:[[.61,-1.55,2.47],[.35,-2.53,2.19]],dir:[.54,-.89,.43],north:[-1,0,0],pull:[[.26,-.56,.09],[-.26,-.56,.12]]}})
  }
}
// 蝴蝶结环。两长端和中点都不换手。靠近收口的夹具随过绳换握，
// 两次翻转各绕一条真实的空间轴，穿过孔的是同一段弯头。
function armPath(points,r){
  const a=[]
  for(const p of points)if(!a.length||distance(a.at(-1),p)>1e-6)a.push(p)
  const path=new Path(a,.57*r)
  let start=0
  const marks=[]
  for(const pt of a){
    let j=start
    while(j<path.p.length-1&&distance(path.p[j+1],pt)<=distance(path.p[j],pt))j++
    const i=j>start&&distance(path.p[j-1],pt)<distance(path.p[j+1]||path.p[j],pt)?j-1:j
    const b=path.p[i],c=path.p[i+1]||b
    const u=clamp(c.reduce((v,x,k)=>v+(x-b[k])*(pt[k]-b[k]),0)/(distance(c,b)**2||1))
    marks.push({s:mix(path.arc[i],path.arc[i+1]??path.length,u),point:pt})
    start=j
  }
  path.marks=marks
  return path
}
function butterflyArm(t,side,r){
  const turn1=PI*span(t,0,2.45),turn2=PI*span(t,2.45,4.92)
  const theta=turn1+turn2,rot=PI*span(t,4.92,8.75),crown=PI*span(t,8.75,12.2)
  const tip1=.5*PI*span(t,12.2,13.9),tip2=.5*PI*span(t,13.9,15.75)
  const a=[]
  const mk=(x,y,z)=>a.push([x*side,y,z])
  const twist=(h,y,v,k=1,z=0)=>mk(h*cos(v),y,-side*h*sin(v)*k+z)
  mk(3.72,2.35,0)
  twist(2.35-.77*span(t,0,2.45),1.87,.5*turn1,.50)
  twist(1.94,.02,turn1)
  twist(2.07-.58*span(t,2.45,4.92),-1.86,turn1+turn2*.5,.53)
  twist(2.19+.27*span(t,2.45,4.92),-2.49,theta,1,-.34*span(t,4.45,5.56))
  const w0=2.34+.12*span(t,2.45,4.92)+.82*(1-cos(rot))*.5, y0=-2.49-1.53*cos(rot), z0=-.34*span(t,4.45,5.56)-1.53*sin(rot)-.94*(1-cos(rot))*.5
  twist(w0,y0,theta,1,z0)
  function tip(w,y,z,dy,dz,angle=0){
    for(let i=1;i<=3;i++){
      const h=i*PI/6
      twist(w*cos(h),y+w*dy*sin(h),angle,1,z+w*dz*sin(h))
    }
  }
  if(t<8.75){
    const dy=-cos(rot),dz=-sin(rot)
    for(const h of [3.17,5.15])twist(w0,y0+dy*h,theta,1,z0+dz*h)
    tip(w0,y0+dy*5.15,z0+dz*5.15,dy,dz,theta)
  }else{
    const R=1.4,H=.68
    mk(3.28,2.21,-1.28)
    const width=u=>mix(3.28,H,smooth(u/PI))
    for(let j=1;j<=4;j++){
      const a=j*crown/4
      mk(width(a),2.21+R*sin(a),.12-R*cos(a))
    }
    if(t<12.2){
      const l=mix(1.98,1.475,smooth(crown/PI)),y=2.21+R*sin(crown),z=.12-R*cos(crown)
      const dy=cos(crown),dz=sin(crown)
      for(const h of [.58*l,l])mk(width(crown),y+h*dy,z+h*dz)
      tip(width(crown),y+l*dy,z+l*dz,dy,dz)
    }else{
      mk(H,1.36,1.52)
      for(let j=1;j<=2;j++){
        const a=j*tip1/2
        mk(H,1.36-1.35*sin(a),.17+1.35*cos(a))
      }
      if(t<13.9){
        const y=1.36-1.35*sin(tip1),z=.17+1.35*cos(tip1)
        const dy=-cos(tip1),dz=-sin(tip1)
        mk(H,y+.625*dy,z+.625*dz)
        tip(H,y+.625*dy,z+.625*dz,dy,dz)
      }else{
        for(let j=1;j<=3;j++){
          const a=j*tip2/3
          mk(H,.01-1.96*(1-cos(a)),.17-1.96*sin(a))
        }
        const y=.01-1.96*(1-cos(tip2)),z=.17-1.96*sin(tip2)
        const dy=-sin(tip2),dz=-cos(tip2),u=span(t,14.68,17.08)
        const h=.625+1.57*u,w=H+.55*u
        mk(w,y+h*dy,z+h*dz)
        tip(w,y+h*dy,z+h*dz,dy,dz)
      }
    }
  }
  return armPath(a,r)
}
function butterfly(){
  const r=.314,half=35.41,n=round(half/r/1.065)
  const end=17.08
  function pose(t,side){
    const a=butterflyArm(t,side,r)
    const goal=a.get(0)
    const extra=half-a.length
    goal[0]+=side*extra
    return {a,goal,extra,side}
  }
  function initial(side){
    const {a,goal,extra}=pose(0,side)
    return Array.from({length:n+1},(_,i)=>{
      const d=half*i/n
      return d<extra?lerp(goal,a.get(0),d/extra):a.get(d-extra)
    })
  }
  const points=initial(-1).slice(0,-1).concat(initial(1).reverse())
  const model=scene('butterfly',[{points,r,color:'#1b6273'}],[],-.13,.12)
  const final=[pose(end,-1),pose(end,1)]
  return {id:model.id,model,seconds:22,method:'bight',mu:.19,bend:1.42,iterations:9,
    phases:times([
      [0,'扭半圈','抓住中段，先翻半圈。两端一直留在左右。'],
      [2.45,'再扭半圈','方向保持不变。两道交叉之间留一个孔。'],
      [4.92,'翻到背后','提起下方的大绳湾，绕到两条长端后面。'],
      [8.75,'越过上沿','把弯头往前翻，合窄到能穿过中间小孔。'],
      [12.2,'穿过中孔','将绳湾从正面推入小孔，两条绳腿同时跟进。'],
      [13.9,'向下带出','从小孔背后拉出这个弯头。'],
      [end,'三向收口','放开两肩，向左右和下方分别拉住三个方向。']
    ]),
    pose,controls(g,t){
      const u=span(t,end+.16,21.2),weight=1-span(t,end,end+1.02)
      const arms=t>=end?final:[pose(t,-1),pose(t,1)]
      const b=arms[0].a.get(arms[0].a.length)
      g.add(n,lerp(b,[0,-8.7,0],u),.29,1,3)
      for(const {a,goal,extra,side} of arms){
        g.add(n+side*n,lerp(goal,[side*12.2,2.36,0],u),.43,1,2)
        if(!weight)continue
        for(let j=0;j<a.marks.length-1;j++){
          const {s,point}=a.marks[j]
          const w=clamp((j===0?extra:s-a.marks[j-1].s)/(2.45*r))*clamp((a.length-s)/(1.52*r))
          if(w>0)g.add(n+side*(a.length-s)*n/half,point,.6,weight*w,j===2?1:0)
        }
      }
    }}
}
// 两道腿同时绕柱。先从杆下绕到背面，向上翻，再在正面把工作端穿进横领。
// 普鲁士结的工作端是一个完整的弯头。用环长减去已绕的弧长，算出横领该升到多高。
function hitch(id){
  const closed=id==='prusik',turns=closed?3:1
  const r=closed?.184:.308,br=closed?.781:1.168,rho=br+1.61*r
  const w=closed?1.95:1.53,narrow=closed?.327:.48
  const z=rho+4.03*r,h=-rho*1.32
  const corner=closed?.58:.67
  const border=armPath([[0,h-corner,z],[w-corner,h-corner,z],
    [w-.293*corner,h-.707*corner,z],[w,h,z]],r)
  const front=[[w,h,z],[w,-.78*rho,z-.035],[w,-.55*rho,rho+1.56*r]]
  const start=-.64,end=TAU*turns-PI/2
  for(let i=0;i<=turns*52;i++){
    const t=i/(turns*52),a=mix(start,end,t)
    front.push([mix(w,narrow,t),-rho*cos(a),-rho*sin(a)])
  }
  const travel=closed?4.04:4.51
  front.push([narrow,-.89,rho],[closed?.49:.62,-2.22,rho],[closed?.54:1.27,-travel,rho-.21])
  const rail=new Path(front,.1*r)
  const L=rail.length
  const eyes=eyelets(s=>rail.get(s),0,L,r,1.14)
  const t0=closed?1.86:.71
  const timing=turns===1?[[0,t0],[3.56,L*.435],[6.61,L-.93*travel],[8.95,L]]:
   [[0,t0],[3.4,6.7],[5.5,9.35],[8.68,13.9],[11.31,16.42],[14.46,20.76],[16.68,L-travel+.67],[19.4,L]]
  const fed=timing.at(-1)[0]
  // 环头按两侧当前宽度逐渐收拢。各次回绕逐圈向柱子中间靠。
  function winding(t){
    const q=motion(timing,t)[0]
    const tip=rail.get(q)
    const tail=closed?q-tip[0]*.87:q
    let cap=null
    if(closed){
      const pts=[]
      for(let i=0;i<=4;i++){
        const b=PI*i/8,p=rail.get(mix(tail,q,sin(b)))
        p[0]*=cos(b);pts.push(p)
      }
      pts.at(-1)[0]=0
      cap=armPath(pts,r)
    }
    return {q,tip:cap?cap.get(cap.length):tip,tail,cap,length:tail+(cap?.length||0)}
  }
  const final=winding(fed)
  const half=final.length+border.length+.29,n=round(half/(1.02*r))
  function sideLeg(side){
    const {length,cap,tail}=winding(0)
    const extra=half-length-border.length
    return Array.from({length:n+1},(_,i)=>{
      const d=half*i/n
      let p
      if(d<=border.length){
        p=border.get(d);p[1]-=extra
      }else if(d<=border.length+extra)p=[w,h+d-border.length-extra,z]
      else {
        const s=d-border.length-extra
        p=s<=tail||!cap?rail.get(s):cap.get(s-tail)
      }
      p[0]*=side
      if(i===n&&closed)p[0]=0
      return p
    })
  }
  const points=sideLeg(-1).reverse().concat(sideLeg(1).slice(1))
  const poles=[{y:0,z:0,r:br,span:closed?9.3:10.6,material:closed?'rope':'wood'}]
  const model=scene(id,[{points,r,closed,color:closed?'#ce8b37':'#286753'}],poles,.28,-.26)
  const closeEnd=fed+(closed?5.27:3.92)
  const cross=closed?[.91,.45]:[1.38,.47]
  return {id,model,method:closed?'ring':'bight',mu:.195,bend:.89,iterations:12,seconds:closeEnd+.8,
    winding,rail,end:fed,
    phases:times(closed?[
      [0,'提起闭环','让短弯头从主绳下方绕到背后。两边始终相连。'],
      [3.4,'第一次穿环','带过主绳顶面，从正面进入长绳环。'],
      [5.5,'再从下面绕回','上一圈留在外侧。让工作环贴着它的内边绕行。'],
      [8.68,'第二次穿环','把弯头送进原来的开口。'],
      [11.31,'第三次绕回','再沿主绳背面向上，两组绳圈继续向中间排。'],
      [14.46,'从中间穿出','把工作环从两排卷圈之间牵下来。'],
      [16.68,'抽出下环','余下的闭环向下延伸，外侧横领跟着靠近。'],
      [fed,'理齐六道卷','让导向点松开，往下拉住绳环。']
    ]:[
      [0,'折成双股','捏住对折的绳湾。两条自由端从下方一起绕到杆后。'],
      [3.56,'翻过横杆','两条绳尾贴着杆面，从背后回到前面。'],
      [6.61,'双尾入湾','把两条尾绳并拢，穿进对折留下的开口。'],
      [fed,'拉出横领','往下牵住两条绳腿，让横领抱在绳腿前面。']
    ]),
    controls(g,t){
      const {tip,length,cap,tail}=t>=fed?final:winding(t)
      const extra=half-border.length-length
      const u=span(t,fed+.62,closeEnd),weight=1-span(t,fed,fed+.96)
      const regular=1-span(t,fed,fed+1.25)
      g.add(n,lerp([0,h-extra-corner,z],[0,-cross[0],rho+cross[1]],u),.51,1,1)
      for(const side of [-1,1]){
        const station=(s,p,a=.65,weight=1,role=0)=>{
          g.add(n+side*min(n,n*s/half),[side*p[0],p[1],p[2]],a,weight,role)
        }
        for(let k=1;k<border.marks.length;k++){
          const {s,point}=border.marks[k]
          station(s,[point[0],point[1]-extra,point[2]],.64,regular)
        }
        const begin=extra+border.length
        station(begin,rail.get(0),.56,weight)
        if(weight)for(const m of eyes){
          if(m.s>=tail)break
          station(begin+m.s,m.point,.51,weight*smooth((tail-m.s)/(1.6*r)))
        }
        if(cap&&weight)for(let k=0;k<cap.marks.length-1;k++){
          const {s,point}=cap.marks[k]
          station(begin+tail+s,point,.44,weight)
        }
        const grip=lerp(tip,[closed?0:1.48,closed?-8.58:-8.98,closed?.96:1.21],u)
        // 拉闭环时，接触覆盖弯头两边，避免把全部牵引集中到接缝。
        const pad=closed?span(t,fed+.32,fed+1.12):0
        if(pad){
          const arc=half*3/n,rad=.48
          station(half-arc,[rad*sin(arc/rad),grip[1]+rad*(1-cos(arc/rad)),grip[2]],.44,pad)
        }
        station(half,grip,.32+pad*5.3,1,3)
      }
    }}
}
function slipTrial(p){
  if(p.id!=='slip'||p.seconds!==12)throw Error('只在活结打好后续算')
  // 继续使用刚才的状态，撤掉中间夹子，仅拉短尾。没有装入另一个活结。
  const base=p.controls
  let q
  p.seconds+=13
  p.phases.push(...times([
    [12,'改拉短尾','松开刚才捏着的绳湾。保持长端不动，改为提起短尾。'],
    [13.5,'把绳湾抽回','继续向右带短尾，观察绳湾回到圈口。'],
    [19.72,'展平绳子','两端继续拉开，留下的弯曲也逐渐舒展。']
  ]))
  p.controls=(g,t)=>{
    if(t<=12)return base(g,t)
    const s=g.sim
    if(!q)q=[at(s.p,0),at(s.p,s.n-1)]
    g.add(0,q[0],.26,1,2)
    const to=lerp(q[1],[28.5,0,0],span(t,13.5,24.3))
    to[1]+=4.5*(span(t,12,13.5)-span(t,14.1,23.2))
    g.add(s.n-1,to,.22,1,3)
  }
}
function make(id){
  if(id==='overhand'||id==='slip')return overhand(id==='slip')
  if(id==='butterfly')return butterfly()
  if(id==='cow'||id==='prusik')return hitch(id)
  const m=machinery(id)
  if(m)return m
  throw Error('未收录 '+id)
}
const api={make,ids,slipTrial}
if(node)module.exports=api
else root.TiePlans=api
})(globalThis)
