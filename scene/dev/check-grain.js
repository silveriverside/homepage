// 微距可见性实测。只在测试页面拦截代码，四次渲染共用一份场景、相机、风和焦点。
// 第 1/2 张的差值给出原画面里的种子。第 3/4 张去掉前景草，作为对照。
// 另取相同画面作空白对照，防止重复绘制的背景变化被算成种子。
const {chromium}=require('playwright');
const fs=require('node:fs');
const path=require('node:path');
const serve=require('./serve.js');

async function inspect(page,web,w,h,out){
  await page.setViewportSize({width:w,height:h});
  await page.route('**/sets/b1-passage/hillside.js',async route=>{
    const response=await route.fetch();
    const body=(await response.text())
      .replace('  for(let i=0;i<35100;i++){',
        '  const shoreStart=bank.indices.length; for(let i=0;i<35100;i++){')
      .replace('  bank.mesh(scene,mat,false);','  const lawn=bank.mesh(scene,mat,false);')
      .replace('blades.visible=t>12.33;',`blades.visible=t>12.33&&!globalThis.withoutGrass;
        lawn.geometry.setDrawRange(0,globalThis.withoutGrass?shoreStart:Infinity);`)
      .replace('flower.group.visible=airborne;', 'flower.group.visible=airborne&&!globalThis.withoutGrain;');
    if(!body.includes('lawn.geometry.setDrawRange')||!body.includes('globalThis.withoutGrain')||!body.includes('const lawn=')||!body.includes('const shoreStart='))throw Error('取样位置已变');
    await route.fulfill({response,body});
  });
  await page.goto(web+'?set=b1-passage&at=0&tour=1&note=sg&pick=world&q=high&embed=1');
  await page.waitForFunction(()=>window.__stage?.ready);
  const shots=[];
  for(const time of [19.54,19.86,20.16,20.56]){
    const info=await page.evaluate(time=>{
      const s=window.__stage;
      globalThis.withoutGrass=false;globalThis.withoutGrain=false;
      s.advance(time-s.info().state.t,{fps:60});
      const el=document.querySelector('#stage'),state=s.info().state;
      const w=el.width,h=el.height,gl=el.getContext('webgl2');
      const pt=([x,y])=>[(1+x)*.5*w,(1+y)*.5*h];
      const [x,y]=pt(state.toe),[x1,y1]=pt(state.seed);
      const u=x1-x,v=y1-y,d=Math.hypot(u,v);
      const pad=Math.ceil(d*.35),sx=Math.floor(x-pad),sy=Math.floor(y-pad);
      const size=pad*2+1;
      function read(grass,grain) {
        globalThis.withoutGrass=grass;globalThis.withoutGrain=grain;
        s.advance(0);
        const pixels=new Uint8Array(size*size*4);
        gl.readPixels(sx,sy,size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        return pixels;
      }
      const a=read(false,false),a0=read(false,false),b=read(false,true),c=read(true,false),e=read(true,true);
      const mask=document.createElement('canvas');
      mask.width=size;mask.height=size;
      const ctx=mask.getContext('2d'),value=ctx.createImageData(size,size);
      let raw=0,retained=0,reference=0,identical=0,hit=0,blocked=0,background=0;
      const error=(i,A,B)=>Math.max(Math.abs(A[i]-B[i]),Math.abs(A[i+1]-B[i+1]),Math.abs(A[i+2]-B[i+2]));
      for(let i=0;i<a.length;i+=4){
        const px=(i/4)%size,py=Math.floor(i/4/size);
        const dx=px+sx+.5-x,dy=py+sy+.5-y;
        const along=(dx*u+dy*v)/(d*d),across=(dx*v-dy*u)/(d*d);
        // 沿长轴截取前 23%。避免把冠毛和大部分喙算成种壳。
        if(along<-.028||along>.23||Math.abs(across)>.058)continue;
        background=Math.max(background,error(i,a,a0));
        const before=error(i,c,e),now=error(i,a,b);
        const j=4*((size-1-py)*size+px);
        if(before>9){
          reference++;raw+=before;
          if(now>9){hit++;retained+=Math.min(before,now);}
          if(error(i,a,c)<4)identical++;
          if(now<=9)blocked++;
          value.data.set(now>9?[111,232,213,255]:[255,83,36,255],j);
        }
      }
      read(false,false);
      return {time,w,h,reference,hit,blocked,background,identical,retained:Math.round(retained*1000/(raw||1))/10,
        x:Math.round(x),y:Math.round(h-y),length:Math.round(d),mask:mask.toDataURL()};
    },time);
    const prefix=w+'-'+time;
    const {mask,...metrics}=info;
    fs.writeFileSync(path.join(out,prefix+'-mask.png'),Buffer.from(mask.split(',')[1],'base64'));
    console.log(JSON.stringify(metrics));shots.push(metrics);
    await page.screenshot({path:path.join(out,prefix+'.jpg'),quality:94});
  }
  return shots;
}
(async()=>{
 const server=await serve();let browser;
 const out=path.join(__dirname,'../../shots/next',process.argv[2]||'近草');
 fs.mkdirSync(out,{recursive:true});
 const failures=[];
 try{
   browser=await chromium.launch({channel:'chromium',args:process.env.CHENG_GPU==='1'?['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
   const web='http://127.0.0.1:'+server.address().port+'/scene/index.html';
   const results=[];
   for(const [w,h]of [[1152,648],[468,912]]){
     const page=await browser.newPage({deviceScaleFactor:1});
     page.setDefaultTimeout(210000);
     page.on('pageerror',e=>failures.push(e.message.slice(0,160)));
     const shots=await inspect(page,web,w,h,out);
     for(const s of shots){
       if(s.background>3||s.reference<5||s.hit===0)failures.push(w+' '+s.time+' 取样无效或种壳不可见');
     }
     results.push(...shots);
     await page.close();
   }
   fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify(results,null,2));
   if(failures.length)throw Error(failures.join(' / '));
 }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
