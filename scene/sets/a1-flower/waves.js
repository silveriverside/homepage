// 二维浅水波：访客的笔迹、落水种子的涟漪、画外来的波叠在一起；叠到阈值就起水丘。
// 来源：澄 preview/cheng/waves.js（codex/cheng-tide @ c6e2a25）；网格中心从 (0, 4) 挪到 (0, 12)，
// 让近处、镜头跟前的水面也在模拟范围里（访客会画在倒影靠近自己的这一段）。坐标以城堡为原点。
// 固定步长推进二维浅水波。网格中心落在 (0, 12)，波速约 6 个场景单位/秒。
// 边缘的镜像采样给出回波。两道断续的浅滩会让波前从缺口向外散开。
export const cells=97;
const rate=32, count=cells*cells, dx=1/3;
const index=(x,z)=>Math.round(x/dx+48)+cells*Math.round((z-12)/dx+48);
// 网格远端在 z=-4。画外来的浪要落在边界内侧，留出传播与反弹的路程。
const events=[
  [6.82,0,10.3,.81], [6.98,-14,3,1.21],[7.45,14,-3,1.29],
  [8.28,-11,-2.88,1.41],[8.44,12,9,1.77],[8.66,-13,7,1.89],
  [9.87,0,18,1.7],[10.1,13,-2,2.4],[10.38,-14,2,2.6],
  [11.36,6.81,-2.61,2.9],[11.94,12,4,2.6]
];
export function basin(contacts){
  const shore=new Uint8Array(count);
  const h=new Float32Array(count),v=new Float32Array(count);
  const image=new Uint8Array(count*4);
  let until,tick,crest,strength,center,bias,energy,preRoll,remaining,idle;
  let turn,flow,run,span,fall,launch,peak=0,hits=[],hit=0;
  for(let j=0;j<cells;j++) for(let i=0;i<cells;i++){
    const x=(i-48)*dx,z=(j-48)*dx+12;
    shore[i+j*cells]=i===0 || i===cells-1 || j===0 || j===cells-1 ||
      (Math.abs(z-5.1-.12*x)<.32 && Math.abs(x)>2.3 && Math.abs(x)<8.1) ||
      (Math.abs(x+8.2+.22*z)<.28 && z>-.7 && z<3.1);
  }
  function clear(){
    h.fill(0);v.fill(0);image.fill(0);preRoll=remaining=0;idle=false;peak=0;
    turn=flow=run=span=fall=launch=0;
    hits=[];hit=0;
    // 时钟从 3.2 秒起走（主线里湖面阶段一开始就用它；画外来的第一道波在 6.82 秒）
    until=23;tick=Math.round(3.2*rate);crest=Infinity;strength=center=bias=energy=0;
  }
  clear();
  function impulse(x,z,amount,r=1.6){
    if(Math.abs(x)>15.8 || Math.abs(z-12)>15.8) return;
    until=Math.max(until,tick/rate+6);
    remaining=rate*7;
    idle=false;
    const mid=index(x,z);
    const width=Math.ceil(2.4*r);
    for(let j=-width;j<=width;j++) for(let i=-width;i<=width;i++){
      const k=mid+i+j*cells;
      if(k>0 && k<count && !shore[k] && Math.abs(k%cells-mid%cells)<=width) {
        const d=(i*i+j*j)/(r*r);
        v[k]+=amount*(1-d)*Math.exp(-d);
      }
    }
  }
  // 触水的位置决定网格里的波。再记一笔推水的方向，只在合浪时读取一次。
  // 轻点没有路程。画回来的那一段会抵掉去程的一部分。
  function sweep(x,z,dx,dz) {
    impulse(x,z,.49,3.58);
    if(crest!==Infinity)return;
    const d=Math.hypot(dx,dz);
    const fade=Math.exp(-d/14);
    run=fade*run+dx;
    span=fade*span+d;
  }
  function step(ambient=true){
    const t=ambient ? ++tick/rate : 0;
    if(ambient) for(const [time,x,z,a] of events)
      if(tick===Math.round(time*rate) && t<crest) impulse(x,z,a,3.1);
    // 与瓦沟同一个落点、同一只模拟钟。在一个步长内同时落水的水滴各自激发波纹。
    while(ambient&&hit<hits.length&&hits[hit].time<=t-crest){
      const {x,z,pulse}=hits[hit++];
      impulse(x,z,.26*pulse,1.29+.375*pulse);
    }
    for(let j=cells;j<count-cells;j++){
      if(shore[j]) continue;
      const c=h[j];
      const lap=(shore[j-1]?c:h[j-1])+(shore[j+1]?c:h[j+1])+
        (shore[j-cells]?c:h[j-cells])+(shore[j+cells]?c:h[j+cells])-4*c;
      v[j]=v[j]*.985+.312*lap;
    }
    for(let j=0;j<count;j++) h[j]+=v[j];
    // 只看家附近正在叠高的正波。用短时累积和加权重心驱动大浪的位置及形状。
    if(ambient && t<crest) {
      let mass=0,moment=0,flux=0,arrival=0;
      for(let z=-9;z<=9;z++) for(let x=-14;x<=14;x++){
        const i=index(x*dx,z*dx+1);
        const a=Math.max(0,h[i]);
        // 上升的前坡推动浪头，负半波暂时不参与这次汇合。
        if(a>0){
          flux+=(h[i-1]-h[i+1])*v[i];
          arrival+=a*Math.max(0,v[i]);
        }
        mass+=a*a;moment+=a*a*x*dx;
      }
      energy=energy*.91+mass*.09;
      center=center*.91+moment*.09;
      flow=.89*flow+.11*flux;
      launch=.89*launch+.11*arrival;
      if(t>8.6 && energy>5.65){
        crest=t;bias=center/energy;strength=energy;
        turn=Math.tanh(2.32*run/(span+1.1)+.116*bias+1.67*flow/energy-.087);
        fall=Math.min(1,2.77*launch/energy);
        if(contacts)hits=contacts(turn);
      }
    }
  }
  // 停在绒球旁边时落水的种子也该立刻起波。访客没放手，远岸的风和合浪时钟仍然等他。
  function ripple(dt){
    if(!remaining || dt<=0) return false;
    preRoll+=dt*rate;
    if(preRoll<1) return false;
    while(preRoll>=1 && remaining) {
      step(false);
      preRoll--;
      remaining--;
    }
    if(!remaining) {h.fill(0);v.fill(0);}
    pack();
    return true;
  }
  function advance(t){
    // 审片时允许直接定位。远景闲置时不追算已经衰减完的波。
    const next = Math.floor(Math.min(t,until)*rate);
    const changed = !image[0] || tick<next || (t>=until && !idle);
    if (changed) {
      while(tick<next) step();
      if(t>=until) { clearIdle(t); idle=true; }
      // 最后一段波要先散去再歇下来。空中回望时不突然切回平水。
      const k = Math.min(1,Math.max(0,(until-tick/rate)/2.1));
      pack(k*k*(3-2*k));
    }
    return {crest,bias,strength,energy,peak,changed,turn,fall,hit,plan:hits};
  }
  function clearIdle(t){
    tick=Math.floor(t*rate);h.fill(0);v.fill(0);
  }
  const channel=a=>Math.min(255,Math.max(0,128+Math.round(155*a)));
  // 全网格最高波峰：自检用它判断一笔有没有激起波纹（energy 只统计城堡附近）
  function pack(gain=1){
    if(!image[0]) image.fill(128);
    peak=0;
    for(let j=cells;j<count-cells;j++){
      const a=Math.abs(h[j]);
      if(a>peak) peak=a;
      image[4*j]=channel(h[j]*gain);
      image[4*j+1]=channel((h[j+1]-h[j-1])*gain);
      image[4*j+2]=channel((h[j+cells]-h[j-cells])*gain);
      image[4*j+3]=255;
    }
  }
  return {advance,clear,impulse,image,ripple,sweep};
}
