// 对齐 01 号素材与镜头内的微距层。读取同一帧的原始像素，不用压缩后的截图相减。
// node scene/dev/check-enamel.js，Windows 集显可设 CHENG_GPU=1。
// 误差按 RGB 通道 0～255 计。低档保留波长、景深和泛光，单片网格和 MSAA 可不同。
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const serve=require('./serve.js');
const folder=path.join(__dirname,'../../shots/next',process.argv[2]||'鳞光');
const results=[];
const cases=[
  [2.83,{}],[4.36,{px:.71,py:.24,yaw:.085,pitch:.712,dist:3.7,x:-.31,y:.27}],
  [6.31,{x:.21,y:-.7,ripple:.447,px:-.52,py:-.211,yaw:-.08,pitch:.62,dist:5.91}]
];
async function compare(browser,base,lite){
  const out=path.join(folder,lite?'竖':'横');
  fs.mkdirSync(out,{recursive:true});
  const [width,height]=lite?[468,912]:[960,540];
  const errs=[];
  const page=await browser.newPage({viewport:{width,height}});
  page.setDefaultTimeout(270000);
  page.on('pageerror',e=>{console.error(e);errs.push(e.message)});
  page.on('console',m=>{if(m.type()!=='error')return;console.error(m.text().slice(0,1050));errs.push(m.text())});
  await page.route('**/favicon.ico',route=>route.fulfill({status:204}));
  page.on('response',r=>{if(r.status()>=400)errs.push(r.url()+' '+r.status())});
  const originals=[];
  for(let k=0;k<cases.length;k++){
    const [t,o]=cases[k];
    await page.goto(base+'assets/01-scales/index.html?paused=1&still=1&t='+t);
    await page.waitForFunction(()=>window.__scales?.ready);
    const data=await page.evaluate(o=>{
      document.querySelector('.hud').style.display='none';
      const api=__scales;
      api.setCam([o.x||0,o.y||0],o.dist,o.yaw,o.pitch);
      api.setPointer(o.px||0,o.py||0);
      if(o.ripple) api.ripple([.13,.33],o.ripple);
      api.renderOnce();
      const url=document.querySelector('#gl').toDataURL();
      return {url,info:api.info()};
    },o);
    if(!data.info.instances?.[0]||data.info.W!==width||data.info.H!==height) throw Error('原件尺寸或实例数不匹配');
    fs.writeFileSync(path.join(out,'ref'+k+'.jpg'),await page.screenshot({type:'jpeg',quality:96}));
    originals.push(data.url);
  }
  await page.route('**/scene/main.js',route=>route.fulfill({contentType:'application/javascript',body:`
  import * as T from 'three';import {enamel} from './sets/a6-flight/plume.js';
  document.getElementById('audio').hidden=true;const canvas=document.getElementById('stage');
  const renderer=new T.WebGLRenderer({canvas,antialias:true});renderer.setSize(innerWidth,innerHeight);
  const ctx={canvas,renderer,camera:{aspect:innerWidth/innerHeight},quality:{detail:${Number(lite)}},story:{frozen:true}};
  const it=enamel(ctx);let n;do{n=it.next()}while(!n.done);window.scene=n.value;
  `}));
  await page.goto(base+'scene/index.html');
  await page.waitForFunction(()=>!!window.scene);
  for(let k=0;k<cases.length;k++){
    const [t,o]=cases[k];
    const data=await page.evaluate(async ([t,o,url])=>{
      const reference=new Image();reference.src=url;await reference.decode();
      const c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true});c.width=innerWidth;c.height=innerHeight;
      ctx.drawImage(reference,0,0);const a=ctx.getImageData(0,0,c.width,c.height).data;
      scene.focus(t,o);scene.u.u_rippleOrigin.value.set(.13,.33);scene.render(true);
      const canvas=document.querySelector('#stage');ctx.drawImage(canvas,0,0);
      const b=ctx.getImageData(0,0,c.width,c.height).data;
      let err=0,worst=0,high=0,total=0,r=0,rr=0,count=0;
      for(let i=0;i<a.length;i++)if(i%4!==3){
        const e=Math.abs(a[i]-b[i]);err+=e;total+=e*e;if(e>12)high++;worst=Math.max(worst,e);count++;r+=a[i];rr+=b[i];
      }
      const gl=canvas.getContext('webgl2');
      return {info:scene.info(),mae:err/count,rmse:Math.sqrt(total/count),high:high/count,worst,ref:r/count,me:rr/count,gl:gl.getError()};
    },[t,o,originals[k]]);
    const pass=!errs.length&&data.gl===0&&data.ref>10&&data.mae<(lite?3:.45)&&data.high<(lite?.09:.01);
    console.log(pass?'PASS':'FAIL',lite?'竖':'横',k,JSON.stringify(data));
    results.push({width,height,t,o,...data,pass});
    await page.screenshot({path:path.join(out,'scene'+k+'.jpg'),quality:96});
    if(!pass) throw Error(errs.join(' / ')||'原件与微距层差异超出本次基准');
  }
  await page.close();
}
(async()=>{
  const server=await serve();
  const root='http://127.0.0.1:'+server.address().port+'/';
  let browser;
  try{
    browser=await chromium.launch({channel:'chromium',args:process.env.CHENG_GPU==='1'?
      ['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    for(const lite of [false,true])await compare(browser,root,lite);
    console.log('鳞光',results.length,'项通过');
  }finally{
    if(results.length)fs.writeFileSync(path.join(folder,'metrics.json'),JSON.stringify(results,null,2));
    await browser?.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
