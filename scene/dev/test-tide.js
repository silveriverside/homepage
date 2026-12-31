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
(async()=>{
  fs.mkdirSync(out,{recursive:true});
  const server=await serve();
  const web='http://127.0.0.1:'+server.address().port+'/scene/index.html';
  let browser;
  try{
    browser=await chromium.launch({channel:'chromium',args:process.env.CHENG_GPU==='1'?
      ['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
    for(const portrait of [false,true]){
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
