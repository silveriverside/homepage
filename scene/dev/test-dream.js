// 彩瓦入口、屋檐和微距的衔接、原地离开。测试鼠标、键盘、模拟触屏及嵌入。
// node scene/dev/test-dream.js，Windows 集显可设 CHENG_GPU=1。
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const serve=require('./serve.js');
const out=path.join(__dirname,'../../shots/next',process.argv[2]||'梦蝶');
const errors=[];
const checks=[];
function check(what,passed,details) {
  console.log(passed?'PASS':'FAIL',what,JSON.stringify(details));
  checks.push({what,passed,details});
  if(!passed)errors.push(what);
}

async function viewer(browser,web,phone,more=''){
  const viewport=phone?{width:468,height:912}:{width:960,height:540};
  const page=await browser.newPage({viewport,hasTouch:phone,deviceScaleFactor:1});
  page.setDefaultTimeout(240000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,360)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,650));});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  await page.goto(web+'?at=0&set=a6-flight&q='+(phone?'low&embed=1':'high')+more);
  await page.waitForFunction(()=>window.__stage?.ready||!document.querySelector('#message').hidden);
  return page;
}
const step=(page,dt,draw=false)=>page.evaluate(([dt,draw])=>{
  __stage.advance(dt,{fps:60,draw});
  const {set,state}=__stage.info();
  if(draw){
    const gl=document.querySelector('#stage').getContext('webgl2');
    if(gl.getError()!==gl.NO_ERROR||gl.isContextLost()) throw Error('WebGL 异常');
  }
  return {...state,set,wake:!document.getElementById('wake').hidden};
},[dt,draw]);
const photo=(page,name)=>page.screenshot({path:path.join(out,name+'.jpg'),quality:95});
const tap=(page,phone,x,y)=>phone?page.touchscreen.tap(x,y):page.mouse.click(x,y);
async function near(browser,web,phone){
  const page=await viewer(browser,web,phone);
  const tag=phone?'竖':'横';
  const {width:w,height:h}=page.viewportSize();
  const a=await step(page,7.92,true);
  check(tag+' 瓦面随相机移动，有可触范围',a.place==='flight'&&a.tile?.[2]>=26,a.tile);
  const [nx,ny]=a.tile;
  const x=w*(1+nx)/2,y=h*(1-ny)/2;
  await tap(page,phone,x,y);
  const before=await step(page,0);
  const along=await step(page,2.01,true);
  await photo(page,tag+'-瓦');
  check(tag+' 沿瓦面靠近，时间和种子留在原地',
    along.wake&&along.route===a.route&&before.lead.every((v,i)=>v===along.lead[i])&&
    along.close>.8&&along.exposure>0&&along.exposure<1,[along.close,along.exposure]);
  const after=await step(page,1.41,true);
  await photo(page,tag+'-鳞');
  check(tag+' 微距两层鳞片齐全',after.place==='enamel'&&after.glass?.levels.join()==='1046,4202',after.glass);
  await page.keyboard.press('Space');
  const held=await step(page,.43);
  check(tag+' 停在当前片刻',held.paused&&held.dream===after.dream&&held.clock===after.clock,held.clock);
  await page.keyboard.press('Space');
  await tap(page,phone,w*.58,h*.62);
  const touch=await step(page,.22,true);
  check(tag+' 落在指尖的波纹',!touch.paused&&Math.abs(touch.ripple-after.clock)<.0001&&
    touch.glass.origin.some(v=>Math.abs(v)>.05),[touch.ripple,touch.glass.origin]);
  await page.mouse.move(w*.47,h*.62);
  await page.evaluate(()=>window.addEventListener('wheel',()=>window.sawWheel=true,{once:true}));
  await page.mouse.wheel(0,-327);
  await page.waitForFunction(()=>window.sawWheel===true,null,{timeout:5000});
  const lens=await step(page,.04);
  check(tag+' 滚轮只在独立页面调焦',phone?lens.lensScale===1:lens.lensScale<.97,lens.lensScale);
  if(!phone){
    await page.mouse.move(w*.4,h*.6);await page.mouse.down();
    await page.mouse.move(w*.51,h*.56,{steps:6});
    const move=await step(page,.18,true);await page.mouse.up();
    check('横 拖动时停步，放开后接着走',move.holding&&move.dream===lens.dream&&move.pan[0]<-.24,move.pan);
  }
  if(phone)await page.locator('#wake').tap();else await page.keyboard.press('Escape');
  const fade=await step(page,.23,true);
  const back=await step(page,1.61,true);
  await photo(page,tag+'-回到风里');
  check(tag+' 回到同一段风里',!fade.wake&&fade.place==='return'&&back.place==='flight'&&back.finished&&
    back.route>=a.route&&back.route<a.route+.08&&!back.tile,[fade.place,a.route,back.route]);
  await page.close();
}

async function pass(browser,web){
  const page=await viewer(browser,web,false);
  const a=await step(page,7.94);
  const [u,v]=a.tile,x=(u+1)*480,y=(1-v)*270;
  await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+88,y,{steps:8});await page.mouse.up();
  const b=await step(page,.24);
  check('划过屋面不进入梦',b.place==='flight'&&!b.wake&&b.route>a.route,b.route);
  const c=await step(page,14.64,true);
  check('不选也能飞到书页',c.landed&&!c.wake&&c.place==='flight'&&!c.tile,c.place);
  await page.close();
  const hot=await viewer(browser,web,false);
  await step(hot,.6);await hot.keyboard.press('f');
  const early=await step(hot,5);
  const enter=await step(hot,2.97);
  check('可以预先按 F，飞到瓦面再靠近',early.queued&&!early.wake&&enter.wake&&enter.place==='roof',enter.dream);
  await hot.keyboard.press('Escape');
  const resume=await step(hot,.66);
  check('未贴近时离开也不会重开',resume.finished&&!resume.wake&&resume.place==='flight',resume.route);
  await hot.close();
}

async function leaveBridge(browser,web){
  const page=await viewer(browser,web,false,'&dream=1');
  const bank=await step(page,23.83,true);
  await page.keyboard.press('Escape');
  const still=await step(page,.121,true);
  const active=await page.locator('.carving:visible').count();
  await photo(page,'退水');
  const back=await step(page,1.73,true);
  check('濠梁上半途折返，水还在退，守住原来的手势与视角',bank.rail===1&&!active&&still.heat===1&&
    still.exposure>0&&still.exposure<1&&still.place==='return'&&still.choice===null&&!still.wake&&
    back.finished&&back.route>bank.route&&back.route-bank.route<.12,[still.heat,still.exposure,still.place,active,back.route]);
  await page.close();
}

async function debate(browser,web,phone,bank,buttons=true){
  const page=await viewer(browser,web,phone,'&dream=1');
  const tag=(phone?'竖':'横')+(bank==='hui'?'惠':'庄');
  const {width,height}=page.viewportSize();
  const a=await step(page,14.62,true);
  const b=await step(page,4.49,true);
  check(tag+' 釉面卷到鱼身上，脊柱游出全景',
    a.place==='enamel'&&a.heat>.1&&a.heat<1&&b.place==='fish'&&b.full>.96&&b.heat===1,[a.heat,b.full]);
  await photo(page,tag+'-桥下');
  const c=await step(page,3.55,true);
  const d=await step(page,2.27,true);
  check(tag+' 鱼仍在动，选择停在桥面等人',c.place==='bridge'&&c.rail===1&&c.choice===null&&
    d.clock-c.clock>2&&d.dream===c.dream&&!d.choice&&d.fishEye[1]!==c.fishEye[1],[d.dream,d.clock,d.fishEye]);
  const boxes=d.rects;
  check(tag+' 两句同时可触且互不重叠',boxes.length===2&&boxes.every(([x,y,w,h])=>
    x-w/2>=0&&x+w/2<=width&&y-h/2>0&&y+h/2<height&&w>=44&&h>=44)&&
    boxes[0][0]+boxes[0][2]/2<boxes[1][0]-boxes[1][2]/2,boxes);
  await photo(page,tag+'-桥上');
  await tap(page,phone,width*.54,height*.61);
  const e=await step(page,.33,true);
  check(tag+' 点水留下涟漪，不替访客决定',e.place==='bridge'&&!e.choice&&e.impact.some(v=>Math.abs(v)>.01),e.impact);
  if(buttons)await tap(page,phone,...e.rects[bank==='hui'?1:0].slice(0,2));
  else await page.keyboard.press(bank==='zhuang'?'ArrowLeft':'ArrowRight');
  const answer=await step(page,.21,true);
  const closed=await page.locator('.carving:visible').count();
  const sight=await step(page,3.11,true);
  check(tag+' 选定后沿鱼眼进入，只保留自己的选择',
    !closed&&answer.choice===bank&&sight.choice===bank&&sight.place==='iris'&&
    Math.hypot(...sight.fishEye.slice(0,2))<.05,[answer.choice,sight.fishEye]);
  await photo(page,tag+'-虹膜');
  await page.close();
}

(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const server=await serve();
  const web='http://127.0.0.1:'+server.address().port+'/scene/index.html';
  let browser;
  try{
    browser=await chromium.launch({channel:'chromium',args:process.env.CHENG_GPU==='1'?
      ['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    for(const phone of [false,true])await near(browser,web,phone);
    await pass(browser,web);
    await leaveBridge(browser,web);
    await debate(browser,web,false,'hui');
    await debate(browser,web,true,'zhuang');
    await debate(browser,web,false,'zhuang',false);
    if(errors.length)throw Error(errors.join(' / '));
    console.log('梦蝶',checks.length,'项通过');
  }finally{
    fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({checks,errors},null,2));
    await browser?.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
