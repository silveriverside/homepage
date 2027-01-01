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
    const canvas=document.querySelector('#stage'),gl=canvas.getContext('webgl2');
    if(state.place==='tiles'){
      const sample=document.createElement('canvas');
      sample.width=140;sample.height=84;
      const g=sample.getContext('2d');g.drawImage(canvas,0,0,140,84);
      const data=g.getImageData(0,0,140,84).data;
      let black=0;
      for(let i=0;i<data.length;i+=4)if(data[i]+data[i+1]+data[i+2]<39)black++;
      state.black=black/(140*84);
    }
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
  let last=sight;
  const to=async t=>last=await step(page,Math.max(0,t-last.dream),true);
  if(buttons){
    const room=await to(23.454);
    const framed=p=>p.slice(0,2).every(v=>Math.abs(v)<1);
    check(tag+' 穿过鱼眼能看见案头和睡颜',room.place==='sleep'&&room.light===1&&framed(room.face)&&framed(room.tip),
      [room.face,room.tip]);
    await photo(page,tag+'-竹影');
    const brush=await to(25.916);
    const gap=p=>Math.hypot((p.wrist[0]-p.tip[0])*width/2,(p.wrist[1]-p.tip[1])*height/2);
    check(tag+' 蝶足落笔，翅膀覆有细鳞',brush.perched&&brush.butterfly&&gap(brush)<1.4&&
      brush.wings>3300&&framed(brush.wingTip),[brush.wings,gap(brush),brush.wingTip]);
    await photo(page,tag+'-笔尖');
    await tap(page,phone,width*(1+brush.wingTip[0])/2,height*(1-brush.wingTip[1])/2);
    const pulse=await to(26.149);
    check(tag+' 翅尖有触感，受惊时足仍搭在笔尖',
      Math.abs(brush.clock-pulse.breath)<.001&&pulse.bend<brush.bend-.051&&gap(pulse)<1.4,
      [brush.clock,pulse.breath,gap(pulse),pulse.bend,brush.bend]);
    const flying=await to(28.94);
    check(tag+' 振翅离笔后镜头能跟上',!flying.perched&&flying.place==='wing'&&framed(flying.wing),flying.wing);
    await photo(page,tag+'-起飞');
    const eye=await to(31.524);
    check(tag+' 蝶眼居中，十二幅取景就绪',eye.views===12&&Math.hypot(...eye.facet.slice(0,2))<.093,[eye.facet,eye.views]);
    await photo(page,tag+'-复眼');
  }
  const wide=await to(33.334);
  check(tag+' 复眼接成一片，包括定帧直达',wide.views===12&&wide.crystal===1&&wide.place==='facets',wide.views);
  await photo(page,tag+'-十二扇窗');
  const x=Math.round(.792*width),y=Math.round(.309*height);
  const touch=phone?await page.context().newCDPSession(page):null;
  if(!buttons)await page.keyboard.down('e');
  else if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  else {await page.mouse.move(x,y);await page.mouse.down();}
  const look=await step(page,.893,true);
  const picked=Math.hypot(...look.selected.slice(0,2));
  check(tag+' 按住一格，选中的那一格从原处来到正中',
    look.examining&&(!buttons||picked>.1)&&look.magnify>.963&&look.dream===wide.dream&&
    Math.hypot(...look.aligned.slice(0,2))<.04,[look.selected,look.aligned,look.magnify]);
  await photo(page,tag+'-近看');
  if(!buttons)await page.keyboard.up('e');
  else if(touch)await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  else await page.mouse.up();
  last=await step(page,.794,true);
  check(tag+' 抬手，时间继续，镜头退回原位',!last.examining&&last.magnify<.011&&last.dream>wide.dream,last.magnify);
  if(!buttons){
    await page.keyboard.press('Escape');
    const away=await step(page,1.91,true);
    check('复眼也能提前退出',away.finished&&away.place==='flight'&&!away.wake,away.route);
  }else{
    for(const frame of [36.514,36.783,37.061]){
      const tile=await to(frame);
      check(tag+' 六边形变回瓦时未露出大片空洞 '+frame,tile.crystal>0&&tile.crystal<1&&tile.black<.014,[tile.crystal,tile.black]);
      if(frame===36.783)await photo(page,tag+'-归瓦');
    }
    const exit=await to(40.618);
    check(tag+' 醒来时种子仍在原来的屋顶边',exit.place==='flight'&&exit.finished&&!exit.wake&&
      exit.route>=wide.route&&exit.route<wide.route+.167,[wide.route,exit.route]);
    await photo(page,tag+'-回屋');
    const land=await step(page,18.4,true);
    await page.keyboard.press('Space');
    let room=await step(page,6.03,true);
    check(tag+' 书房保留濠梁和梦蝶的经过',land.landed&&room.place==='book'&&
      ['fish','butterfly'].every(f=>room.seen.includes(f)),room.seen);
    if(!phone){
      for(const place of ['book','cabinet','film']){
        if(room.place!==place)break;
        await page.keyboard.press('Space');
        room=await step(page,place==='film'?15.12:7.46,true);
      }
      const hall=await step(page,6.44,true);
      check('旧窗的两道皮影来自来路',hall.set==='b1-passage'&&['sky','shore'].every(f=>hall.recalled.includes(f)),
        [hall.set,hall.place,hall.recalled]);
    }
  }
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
