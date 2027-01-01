// 合浪的时刻、两侧的先后和檐水入湖，用同一段访客操作跨画幅复查。
// node scene/dev/test-tide.js，Windows 集显可设 CHENG_GPU=1。
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path');
const serve=require('./serve.js');
const out=path.join(__dirname,'../../shots/next',process.argv[2]||'合浪');
const errors=[];
const checks=[];
function check(what,passed,details) {
  console.log(passed?'PASS':'FAIL',what,JSON.stringify(details));
  checks.push({what,passed,details});
  if(!passed)errors.push(what);
}
async function watch(browser,web,portrait,turn,embed=portrait) {
  const size=portrait?{width:468,height:912}:{width:960,height:540};
  const {width:w,height:h}=size;
  const tag=[portrait?'竖':'横',turn===0?'风':turn===1?'右':'左'].join('');
  const page=await browser.newPage({viewport:size,deviceScaleFactor:1});
  page.setDefaultTimeout(225000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,240)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260));});
  await page.route('**/sets/a1-flower/castle.js',async route=>{
    const res=await route.fetch();
    const code=(await res.text()).replace('  scene.add(home);','  scene.add(home); window.subject=home;');
    await route.fulfill({response:res,body:code});
  });
  await page.goto(web+'?at=0&q='+(portrait?'medium':'high')+(embed?'&embed=1':''));
  await page.waitForFunction(()=>window.__stage?.ready||!document.querySelector('#message').hidden);
  const advance=(t,draw=false)=>page.evaluate(([t,draw])=>{
    __stage.advance(t,{fps:60,draw});
    const {state,set,sound}=__stage.info();
    if(draw){
      const gl=document.querySelector('#stage').getContext('webgl2');
      if(gl.getError()!==gl.NO_ERROR||gl.isContextLost()) throw Error('WebGL 异常');
    }
    const p=subject.position;
    return {...state,set,sound,anchor:[p.x,p.y,p.z,...subject.scale.toArray()]};
  },[t,draw]);
  const snap=label=>page.screenshot({path:path.join(out,tag+'-'+label+'.jpg'),quality:94});
  const lake=await advance(14,true);
  const same=at=>at.anchor.every((v,i)=>v===lake.anchor[i]);
  if(turn){
    function tip(i) {
      const u=i/47;
      return [( .51+turn*(u-.5)*.41 )*w,(.757-.161*u-.052*Math.sin(7.31*u))*h];
    }
    await page.mouse.move(...tip(0));await page.mouse.down();
    for(let k=1;k<=47;k++){
      await page.mouse.move(...tip(k));await advance(1/60);
    }
    await page.mouse.up();
  }
  // 有无手势都在落水后的同一帧取样，手势自身走了 47 帧。
  const moment=await advance(1.39+(turn?0:47/60),true);
  await snap('湖底');
  check(tag+' 先从湖底看见许多屋子',moment.glimpse>.49&&!moment.castle&&moment.stroke>=(turn?5:0),
    [moment.glimpse,moment.stroke]);
  let trace=moment;
  while(!Number.isFinite(trace.crestAt)&&trace.t<24&&trace.set==='a1-flower')trace=await advance(.2083);
  check(tag+' 波峰由水面附近的波触发',trace.energy>=5.65&&trace.arrival>0&&trace.arrival<=1&&
    trace.crestAt>=trace.lake+5.4,[trace.crestAt,trace.roll,trace.arrival,trace.energy]);
  if(!trace.crestAt)throw Error('没有等到合浪');
  const move=async t=>{trace=await advance(Math.max(.0,trace.crestAt+t-trace.t),true);return trace;};
  const peak=await move(2.21);
  check(tag+' 暖窗还在折射中，种子已经被水托起',peak.lifted>0&&!peak.castle&&peak.strikes===0&&same(peak),
    [peak.lifted,peak.strikes,peak.anchor]);
  await snap('水丘');
  const crack=await move(2.97);
  check(tag+' 退水时家没有升降或缩放',crack.castle&&same(crack)&&peak.roll===crack.roll,crack.anchor);
  await snap('破水');
  const roof=await move(4.04);
  check(tag+' 檐水打到水面才有声音',roof.strikes>0&&roof.strikes===roof.sound.strikes&&Number.isFinite(roof.sound.knock),
    [roof.strikes,roof.sound.knock]);
  await snap('屋檐');
  const front=await move(5.45);
  check(tag+' 先后几批水打到不同地点，波仍在走',front.strikes>roof.strikes&&front.sound.knock!==roof.sound.knock&&
    front.peak>0&&same(front),[front.strikes,front.peak,front.sound.knock]);
  const next=await advance(.73,true);
  check(tag+' 进飞行后仍是同一座屋子',next.set==='a6-flight'&&same(next),next.set);
  await page.close();return peak;
}

// 长按看湖底与划水的分界。横屏用鼠标、键盘，竖屏走真实的浏览器触摸事件和取消。
async function linger(browser,web,portrait){
  const viewport=portrait?{width:468,height:912}:{width:1152,height:648};
  const {width:w,height:h}=viewport;
  const tag=portrait?'竖停':'横停';
  const page=await browser.newPage({viewport,hasTouch:portrait,deviceScaleFactor:1});
  page.setDefaultTimeout(225000);
  page.on('pageerror',e=>errors.push(e.message.slice(0,240)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,260));});
  await page.goto(web+'?at=0&q='+(portrait?'low&embed=1':'high'));
  await page.waitForFunction(()=>window.__stage?.ready);
  const next=(t=0,draw=false)=>page.evaluate(([t,draw])=>{
    __stage.advance(t,{fps:60,draw});
    const {set,state,sound,memory}=__stage.info();
    if(draw){
      const gl=document.querySelector('#stage').getContext('webgl2');
      if(gl.getError()!==gl.NO_ERROR||gl.isContextLost())throw Error('WebGL 异常');
    }
    return {...state,set,sound,memory};
  },[t,draw]);
  const snap=name=>page.screenshot({path:path.join(out,tag+'-'+name+'.jpg'),quality:95});
  const cdp=await page.context().newCDPSession(page);
  // CDP 返回只表示浏览器已接收消息。触屏移动可能等到下一次刷新才提交给页面。
  await page.evaluate(()=>{
    const seen=window.touchAt={};
    for(const type of ['pointerdown','pointermove','pointercancel']) {
      window.addEventListener(type,e=>{if(e.pointerType==='touch')seen[type]=e.clientX;});
    }
  });
  const touch=async(type,x,y)=>{
    await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:x*w,y:y*h}]:[]});
    const event={touchStart:'pointerdown',touchMove:'pointermove',touchCancel:'pointercancel'}[type];
    await page.waitForFunction(([k,u])=>k in window.touchAt&&(u===null||Math.abs(window.touchAt[k]-u)<2),
      [event,x?x*w:null],{timeout:10000});
  };
  await next(14,true);
  await page.mouse.move(.32*w,.69*h);await page.mouse.down();
  for(let i=0;i<13;i++){
    await page.mouse.move((.32+.028*i)*w,(.69+.04*Math.sin(.53*i))*h);
    await next(.05);
  }
  await page.mouse.up();
  const trace=await next(.66,true);
  check(tag+' 划水仍留笔，移动超过阈值后不俯身',trace.stroke>4&&!trace.seeing&&trace.spent===0,[trace.stroke,trace.spent]);
  if(portrait)await touch('touchStart',.52,.72);
  else {await page.mouse.move(w*.52,h*.72);await page.mouse.down();}
  const tap=await next(.18);
  check(tag+' 点下没有立即俯身',tap.drawing&&!tap.seeing&&!tap.spent);
  const start=await next(1.65,true);
  check(tag+' 按住后松开笔迹，水底可多看一会',start.seeing&&start.lean>.998&&start.glimpse>.998&&start.sound.lean===start.lean
    &&!start.drawing&&start.stroke===trace.stroke,[start.lean,start.stroke,trace.stroke]);
  await snap('俯身');
  if(portrait)await touch('touchMove',.31,.69);else await page.mouse.move(w*.31,h*.69);
  const left=await next(2.17,true);await snap('木塔');
  if(portrait)await touch('touchMove',.76,.68);else await page.mouse.move(w*.76,h*.68);
  const right=await next(3.71,true);await snap('星盘');
  check(tag+' 向左右看不重画，水里的波仍在动',left.glance[0]<-.61&&right.glance[0]>.55&&
    right.stroke===trace.stroke&&left.peak!==right.peak,[left.glance,right.glance,left.peak,right.peak]);
  const deep=await next(16,true);
  check(tag+' 长留超过水丘本来的时刻，回波等人，没增添网格',deep.spent>20&&deep.emergence===0&&deep.crestAt===null&&
    deep.memory.geometries===right.memory.geometries,[deep.spent,deep.crestAt,deep.memory.geometries,right.memory.geometries]);
  if(portrait)await touch('touchCancel');else await page.mouse.up();
  let back=await next(.38,true);
  check(tag+' 取消或松手后慢慢抬头',!back.seeing&&back.lean<.9&&back.lean>.61,back.lean);
  back=await next(1.24,true);
  check(tag+' 旧笔还在',back.lean===0&&back.stroke===trace.stroke,[back.stroke,trace.stroke]);
  if(!portrait){
    await page.keyboard.down('e');await next(1.26);
    await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');
    const east=await next(.81,true);
    await page.keyboard.up('e');
    check(tag+' 键盘能看、移动和松开',east.seeing&&east.glance[0]>.25&&!(await next(.12)).seeing,east.glance);
    await page.keyboard.down('e');await next(.96);
    await page.keyboard.press('Tab');
    check(tag+' 切到音量键时不再等待按键抬起',!(await next(.06)).seeing);
    await page.keyboard.up('e');
    await page.locator('#stage').focus();
    await page.keyboard.down('e');await next(.96);
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')));
    check(tag+' 失焦后退出',!(await next(.1)).seeing);
    await page.keyboard.up('e');
  }
  let rise=await next(.3);
  while(!rise.crestAt&&rise.set==='a1-flower'&&rise.t<70)rise=await next(.21);
  check(tag+' 余下的浪可以继续汇合',Number.isFinite(rise.crestAt)&&rise.energy>5.65&&rise.crestAt>=rise.spent+rise.lake+5.4,
    [rise.crestAt,rise.energy,rise.spent]);
  const home=await next(4.1,true);await snap('屋檐');
  check(tag+' 从俯身回来还能看见水退',home.castle&&home.glimpse===0&&home.strikes>0,[home.emergence,home.strikes]);
  const flight=await next(2.12,true);
  check(tag+' 可以接回领飞的种子',flight.set==='a6-flight'&&flight.stroke===trace.stroke,[flight.set,flight.stroke]);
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
    for(const portrait of [false,true]){
      await linger(browser,web,portrait);
      const right=await watch(browser,web,portrait,1);
      const left=await watch(browser,web,portrait,-1);
      const auto=await watch(browser,web,portrait,0);
      check((portrait?'竖屏':'横屏')+' 相反的手势先后破在两边，静候也能等到合浪',
        right.roll>.22&&left.roll<-.22&&left.roll<auto.roll&&auto.roll<right.roll&&
        Math.abs(left.crestSide-right.crestSide)>.01,[left.roll,auto.roll,right.roll]);
    }
    if(errors.length)throw Error(errors.join(' / '));
    console.log('合浪',checks.length,'项通过');
  }finally{
    fs.writeFileSync(path.join(out,'metrics.json'),JSON.stringify({checks,errors},null,2));
    await browser?.close();server.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
