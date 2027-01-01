// 物镜的开口只在交接时遮挡原页。交出去后去掉遮挡，原件照常占满视口。
// 出入各量一次镜心，横竖屏和低动态模式分别处理。
export function openGlass(reader,port,child,origin,signal) {
  const reduced=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const crane=reader.dataset.pieceName==='crane';
  let active,shut=false;
  const measure=()=>{
    const x=origin.x*innerWidth,y=origin.y*innerHeight;
    const r=Math.max(12,origin.r*Math.min(innerWidth,innerHeight));
    const outer=2+Math.hypot(Math.max(x,innerWidth-x),Math.max(y,innerHeight-y));
    const radius=r=>r+'px';
    reader.style.setProperty('--x',x+'px');
    reader.style.setProperty('--y',y+'px');
    reader.style.setProperty('--diameter',2*r+'px');
    return {r,outer,radius};
  };
  measure();
  const wipe=(back,done)=>{
    active?.cancel();
    if(!port.animate||!CSS.registerProperty||reduced()||document.hidden){done();return;}
    const {r,outer,radius}=measure();
    // 部分合成路径直接裁子页会连下面的画布一起切掉一个矩形。
    // 让外壳渐变遮住子页，半径由动画插值。交给原件时不留任何滤镜或透明层。
    port.style.maskImage='radial-gradient(circle at var(--x) var(--y), #000 calc(var(--radius) - 2px), transparent var(--radius))';
    const frames=crane?[
      {opacity:0,'--radius':radius(.22*r)},
      {opacity:1,'--radius':radius(.79*r),offset:.29},
      {opacity:1,'--radius':radius(outer)}
    ]:[
      {opacity:0,'--radius':radius(.78*r)},
      {opacity:.96,'--radius':radius(.95*r),offset:.18},
      {opacity:1,'--radius':radius(.26*outer+.74*r),offset:.47},
      {opacity:1,'--radius':radius(outer)}
    ];
    const a=active=port.animate(frames,{
      duration:back?435:644,easing:back?'cubic-bezier(.29,0,.35,1)':'cubic-bezier(.33,.05,.42,1)',
      fill:'both',direction:back?'reverse':'normal'
    });
    let sent=false;
    const finish=()=>{
      if(signal.aborted||sent||active!==a)return;
      sent=true;
      active=null;
      a.cancel();
      port.style.removeProperty('mask-image');
      done();
    };
    a.onfinish=finish;
    // 切到后台时动画会停走，也要能完成退出和释放渲染器。
    const hide=()=>{if(document.hidden)finish();};
    document.addEventListener('visibilitychange',hide,{signal});
  };
  signal.addEventListener('abort',()=>{active?.cancel();},{once:true});
  return {
    reveal(){
      if(shut||signal.aborted)return;
      reader.classList.add('opening');
      wipe(false,()=>{
        reader.classList.add('ready');
        reader.classList.remove('opening');
        child.inert=false;
      });
    },
    fold(done){
      if(shut)return;
      shut=true;
      child.inert=true;
      if(!reader.classList.contains('ready')){done();return;}
      reader.classList.add('folding');
      wipe(true,done);
    }
  };
}
