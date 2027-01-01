// 每次只做一点下一站的工作。手指先到、直达章节或定帧时，就地完成剩下的步骤。
// 任务不能推进时钟、夺取相机或改动上一段正在使用的物件。
export function backstage(ctx) {
  const jobs=[];
  let scheduled=0,cancel,closed=false;
  const idle=typeof window.requestIdleCallback==='function';
  const suspend=()=>{
    if(scheduled)cancel(scheduled);
    scheduled=0;
  };
  function run(){
    scheduled=0;
    if(closed||!jobs.length)return;
    const item=jobs.shift();
    ctx.warming=true;
    try { if(!item.finished)item.next(); }
    finally { ctx.warming=false; }
    if(!item.finished)jobs.unshift(item);
    if(jobs.length) schedule();
  }
  function schedule(){
    if(scheduled||closed||ctx.story.frozen||ctx.story.seeking)return;
    // 很忙时浏览器可能始终不给空闲时间。设置上限，避免把所有准备都推到换场那一帧。
    if(idle){
      cancel=window.cancelIdleCallback.bind(window);
      scheduled=requestIdleCallback(run,{timeout:94});
    } else {
      cancel=window.clearTimeout.bind(window);
      scheduled=setTimeout(run,53);
    }
  }
  function add(work){
    const iter=work();
    const item={finished:false,next(){
      const r=iter.next();
      item.finished=r.done;
      if(r.done)item.value=r.value;
    },cancel(){if(!item.finished)iter.return();}};
    jobs.push(item);schedule();
    return ()=>{
      while(!item.finished)item.next();
      return item.value;
    };
  }
  return {add,start:schedule,close(){
    closed=true;suspend();
    for(const item of jobs)item.cancel();
    jobs.length=0;
  }};
}

// 临时修改的渲染目标、阴影和裁剪面必须在当前帧里恢复。
// renderer.compile 会把编译交给驱动，材质不需要提前出现在画面上。
export function rehearse(ctx,root,scene=root,options={}) {
  const {renderer,camera,story}=ctx;
  if(!ctx.warming||story.frozen||story.seeking)return;
  const prior=renderer.getRenderTarget(),clip=renderer.clippingPlanes;
  const shadows=renderer.shadowMap.enabled;
  try {
    if(options.shadow!==undefined)renderer.shadowMap.enabled=options.shadow;
    if(options.planes)renderer.clippingPlanes=options.planes;
    if(options.target)renderer.setRenderTarget(options.target);
    let ready=false;
    renderer.compileAsync(root,camera,scene).then(()=>{ready=true;});
    return ()=>ready;
  } finally {
    if(options.target)renderer.setRenderTarget(prior);
    renderer.clippingPlanes=clip;
    renderer.shadowMap.enabled=shadows;
  }
}

// 只在后台轮到这一批时上传，直接跳转时下一次绘制会自行上传。
// 包括翻页着色器的正反面，以及硬币表面与压花，原件贴图不作重采样。
function resources(root) {
  const geometries=new Set(),materials=new Set(),images=new Set();
  const attach=image=>{
    if(image?.isTexture&&!image.isRenderTargetTexture&&!image.isDepthTexture)images.add(image);
  };
  root.traverse(o=>{
    if(o.geometry&&!o.isSprite)geometries.add(o.geometry);
    if(!o.material)return;
    for(const m of Array.isArray(o.material)?o.material:[o.material]){
      if(materials.has(m))continue;
      materials.add(m);
      for(const value of Object.values(m))attach(value);
      for(const uniform of Object.values(m.uniforms??{}))attach(uniform.value);
    }
  });
  return {geometries,materials,images};
}

export function* prepareImages(ctx,root){
  if(!ctx.warming)return;
  for(const map of resources(root).images){
    if(!ctx.warming)break;
    if(map===ctx.map||!map.image||map.isDataTexture)continue;
    ctx.renderer.initTexture(map);
    yield;
  }
}

// 只有单向走过、此后不再出现的布景可以卸下。保留跨段共享的柔光、房子的几何与原来的花。
export function dismantle(ctx,root,keep){
  const used=resources(root);
  const shared=keep?resources(keep):null;
  for(const g of used.geometries)if(!shared?.geometries.has(g))g.dispose();
  for(const m of used.materials)if(!shared?.materials.has(m))m.dispose();
  for(const img of used.images)if(img!==ctx.map&&!shared?.images.has(img))img.dispose();
  root.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
  root.removeFromParent();
  root.clear();
}
