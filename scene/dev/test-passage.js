// 连续体验回归。既检查一次跨段快进，也用页面上的真实按钮、鼠标、键盘和模拟触控。
// 运行 node scene/dev/test-passage.js。默认 SwiftShader，Windows 可设 CHENG_GPU=1。
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const {join}=require('node:path');
const serve=require('./serve.js');
const bundle=require('./offline.cjs');
const portrait={width:390,height:844};
const desktop={width:960,height:540};
const quiet=process.env.CHENG_GPU!=='1';
const errors=[];
let passed=0;
function check(name,test,details='') {
  if(test) passed++;
  else errors.push(name);
  console.log(test?'PASS':'FAIL',name,details);
}
const at=(p,seconds=0,draw=true)=>p.evaluate(([seconds,draw])=>{
  __stage.advance(seconds,{fps:60,draw});
  return __stage.info().state;
},[seconds,draw]);
const info=p=>p.evaluate(()=>__stage.info());
const jump=async(p,local)=>{
  const s=await info(p);
  return at(p,Math.max(0,local-s.state.t));
};
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const xy=(p,[x,y])=>{
  const {width,height}=p.viewportSize();
  return [(1+x)*width*.5,(1-y)*height*.5];
};
const samples=p=>p.evaluate(()=>{
  __stage.advance(0);
  const src=document.querySelector('#stage');
  const copy=document.createElement('canvas');copy.width=72;copy.height=48;
  const c=copy.getContext('2d');c.drawImage(src,0,0,72,48);
  const pixels=c.getImageData(0,0,72,48).data;
  let sum=0,red=0,white=0,dark=0;
  for(let i=0;i<pixels.length;i+=4){
    const [r,g,b]=[pixels[i],pixels[i+1],pixels[i+2]];
    sum+=.2126*r+.7152*g+.0722*b;
    if(r>187&&g<112&&b<106) red++;
    if(Math.min(r,g,b)>245) white++;
    if(Math.max(r,g,b)<42) dark++;
  }
  const count=pixels.length/4;
  return {mean:Math.round(sum/count),red:red/count,white:white/count,dark:dark/count};
});
async function main(){
  const server=await serve();
  const web='http://127.0.0.1:'+server.address().port+'/scene/index.html';
  const file=pathToFileURL(bundle(join(__dirname,'../../shots/next/纸上来风.html'))).href;
  let browser;
  async function open(query,phone=false,offline=false) {
    const p=await browser.newPage({offline,hasTouch:phone,viewport:phone?portrait:desktop,deviceScaleFactor:1});
    p.setDefaultTimeout(quiet?230000:100000);
    p.on('pageerror',e=>errors.push(e.message.slice(0,200)));
    p.on('console',m=>{if(m.type()==='error'||/Program Info Log/.test(m.text()))errors.push(m.text().slice(0,230));});
    p.on('requestfailed',r=>errors.push('载入失败 '+r.url().slice(0,108)));
    p.on('request',r=>{if(offline&&/^https?:/.test(r.url()))errors.push('离线页发起了网络请求');});
    await p.goto((offline?file:web)+'?q=medium&'+query);
    await p.waitForFunction(()=>window.__stage?.ready||!document.getElementById('message').hidden);
    if(!await p.evaluate(()=>window.__stage?.ready))throw Error(await p.locator('#message').innerText());
    return p;
  }
  async function finish(p) {
    const ok=await p.evaluate(()=>{
      const gl=document.getElementById('stage').getContext('webgl2');
      return gl&&!gl.isContextLost()&&!gl.getError();
    });
    if(!ok) errors.push('主画面 WebGL 异常');
    await p.close();
  }
  async function enter(p,kind,keys=false) {
    const before=await info(p);
    const btn=p.locator('[data-piece="'+kind+'"]');
    const rect=await btn.boundingBox();
    check(kind+' 入口对准画内，触摸目标足够大',!!rect&&rect.width>=44&&rect.height>=44&&
      rect.x+rect.width*.5>0&&rect.x+rect.width*.5<p.viewportSize().width);
    if(keys) await btn.press('Enter');else await btn.click();
    await p.waitForSelector('#reader.ready iframe');
    const child=p.frames().find(f=>f.parentFrame()===p.mainFrame());
    await child.waitForSelector('canvas');
    const alive=await child.evaluate(()=>{
      const canvas=document.querySelector('canvas');
      return [canvas.width,canvas.height,document.title,document.querySelectorAll('button').length];
    });
    check(kind+' 保留自己的画布',alive[0]>0&&alive[1]>0,alive);
    await at(p,3.7,false);
    check('进入 '+kind+' 时父镜头暂停',(await info(p)).time===before.time);
    if(keys) await child.locator('canvas').first().press('Escape');
    else await p.locator('#reader button').click();
    await p.waitForSelector('#reader',{state:'hidden'});
    const after=await info(p);
    check('从 '+kind+' 返回时刻与世界线不变',before.time===after.time&&after.set===before.set&&
      after.state.world===before.state.world&&after.state.seen.includes(kind));
  }
  async function message(p,content,expected) {
    await p.locator('#write').click();
    await p.locator('#sentence').fill(content);
    const before=await info(p);
    await at(p,4,false);
    await p.locator('#send').click();
    const after=await info(p);
    check('书信 '+expected+' ，时间停止，正文不留在输入框',after.time===before.time&&after.state.world===expected&&
      await p.locator('#sentence').inputValue()==='');
  }
  try {
    browser=await chromium.launch(quiet
      ?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']}
      :{channel:'chromium',args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl']});
    console.log('Chromium',browser.version());
    {
      const p=await open('at=0');
      await at(p,14,false);
      await p.mouse.move(305,406);await p.mouse.down();
      for(const [x,y] of [[471,322],[568,382],[501,386],[671,325]]) {
        await p.mouse.move(x,y,{steps:8});
        await at(p,.17,false);
      }
      await p.mouse.up();
      const land=await at(p,36);
      check('正常模式停在窗台，保留访客画的一笔',land.landed&&land.ink>10,land.ink);
      await p.mouse.click(580,436);
      const turning=await at(p,1.42);
      check('点页后仍在书房',turning.place==='book'&&!turning.ready);
      const book=await at(p,2.1);
      check('星图变成书上的铜镜',book.ready&&book.stroke===land.ink&&book.token[0]<0);
      await enter(p,'crane');
      await p.mouse.click(640,256);
      const cabinet=await at(p,6.92);
      check('奇物柜等人，可以分别进入两面镜',cabinet.ready&&cabinet.place==='cabinet');
      await enter(p,'turtle',true);
      await enter(p,'quantum');
      await p.locator('#advance').click();
      const film=await at(p,4.74);
      check('银幕初现还没写信',film.place==='film'&&film.world==='alpha');
      await p.mouse.click(...xy(p,film.key));
      const chord=await at(p,.15);
      check('琴键与银幕联动',chord.strikes>0,chord.strikes);
      await message(p,'  ','alpha');
      await message(p,'一句没有出处的话','beta');
      await message(p,'别那么阴沉。','sg');
      await p.locator('#advance').click();
      const coin=await at(p,3.21);
      check('三枚硬币出现，主币悬而未决',coin.place==='coin'&&!coin.side);
      const [x,y]=xy(p,coin.coin);
      await p.mouse.move(x,y);await p.mouse.down();
      const edge=await at(p,.81);
      await p.mouse.move(x+134,y);
      const rotated=await at(p,.19);
      check('按住观察时停止计时，横向拖动可读币缘',edge.inspect>.9&&
        Math.abs(edge.t-coin.t)<.001&&Math.abs(rotated.rotation-edge.rotation)>.45);
      await p.mouse.up();await at(p,.72);
      const fresh=await info(p);
      await p.mouse.click(...xy(p,fresh.state.coin));
      const side=await at(p,.29);
      check('再次碰币能落定',Math.abs(side.side)===1,side.side);
      const stop=await at(p,15);
      check('没有按住，长廊会等',stop.place==='corridor'&&stop.t===0&&stop.trace===land.ink);
      await p.keyboard.down('Space');
      const first=await at(p,1.75);
      await p.keyboard.up('Space');
      const still=await at(p,1.8);
      check('长廊的一笔少了末梢',first.echo>0&&first.echo<first.trace,[first.echo,first.trace]);
      check('松手镜头停下，水面时间仍流逝',dist([first.z,first.t],[still.z,still.t])<1e-7&&still.age>first.age+1);
      await p.mouse.move(480,232);await p.mouse.down();
      const gate=await at(p,5.72);
      await p.mouse.up();
      check('SG 门口不暗、无狼、无红爪',gate.world==='sg'&&gate.mood===1&&gate.place==='light'&&gate.red===0,gate.t);
      await finish(p);
    }
    {
      const p=await open('at=3.5&embed=1&set=r2-study',true,true);
      check('离线嵌入版也有书页', (await info(p)).state.place==='book');
      await enter(p,'crane',true);
      await p.locator('#advance').tap();
      await at(p,5.61);
      await enter(p,'quantum',true);
      await enter(p,'turtle');
      await p.locator('#advance').tap();await at(p,4.68);
      await message(p,'别那么阴沉','sg');
      await p.locator('#advance').tap();
      const coin=await at(p,3.14);
      await p.touchscreen.tap(...xy(p,coin.coin));
      const landed=await at(p,.71);
      check('窄屏手指能触及主币',Math.abs(landed.side)===1);
      await finish(p);
    }
    for(const [world,pick,side,mobile,offline] of [['alpha','',0,false,true],['beta','world',-1,true,false],['sg','self',1,false,false]]) {
      const p=await open('at=0&tour=1&set=b1-passage&pick='+pick+'&note='+(world==='alpha'?'':world),mobile,offline);
      const start=await jump(p,1.1);
      check(world+' 继承世界线与投币方向',start.world===world&&start.side===side,[start.world,start.side]);
      const light=await samples(p);
      const before=await jump(p,5.86);
      if(world!=='sg') {
        await p.keyboard.press('l');const on=await at(p,.39);
        check(world+' 提灯可点亮',on.torch>.8);
      }
      const death=await jump(p,7.92);
      const end=await samples(p);
      check(world+' 过门的两种明暗',world==='sg'?death.mood===1&&death.place==='light':
        before.mood<.36&&death.place==='wolf'&&end.mean<light.mean*.79,[end.mean,light.mean]);
      await jump(p,8.66);const claw=await samples(p);
      check(world+' 红光按选择出现',world==='sg'?claw.red<.1:claw.red>.9,claw.red.toFixed(3));
      await jump(p,9.5);const white=await samples(p);
      check(world+' 穿门后有一段完整白光',white.white>.98,white);
      const inSun=await jump(p,12.73);
      check(world+' 种子先进入白光',inSun.place==='sun'&&Math.abs(inSun.seed[0])<1&&Math.abs(inSun.seed[1])<1,inSun.seed);
      const hill=await jump(p,16.2);
      check(world+' 看得见远窗和落向山坡的种子',Math.abs(hill.home[0])<1&&Math.abs(hill.seed[0])<1,hill.home);
      const last=await jump(p,20.07);
      check(world+' 果实接地后才萌芽',dist(last.foot,last.ground)<.0001&&last.growth===0);
      const plant=await jump(p,24.62);
      check(world+' 新茎在原处扎根',dist(plant.stem,plant.ground)<.0001&&plant.growth===1&&Math.abs(plant.head[0])<1,plant.stem);
      await finish(p);
    }
    {
      const p=await open('at=0&tour=1&pick=self&note=sg',false,true);
      const end=await at(p,116);
      check('离线一次快进可以从花园走完',end.place==='return'&&end.world==='sg'&&end.side===1);
      await finish(p);
    }
    {
      const p=await open('embed=1&set=b1-passage',true);
      await p.waitForFunction(()=>__stage.frames>2);
      const from=(await info(p)).time;
      await p.mouse.down();await p.waitForFunction(()=>__stage.info().state.t>.15);
      await p.mouse.up();
      const pause=(await info(p)).state.t;
      await p.waitForFunction(x=>__stage.time>x+.25,(await info(p)).time);
      const end=await info(p);
      check('自然播放嵌入版按住走，松开停',end.time>from+.25&&Math.abs(end.state.t-pause)<.001);
      await finish(p);
    }
  } finally {await browser?.close();server.close();}
  check('无页面、网络、着色器或 WebGL 异常',!errors.length);
  console.log(passed+' 项通过');
  if(errors.length) throw Error(errors.slice(0,19).join(' / '));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
