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
    if(!await p.evaluate(()=>window.__stage?.ready))throw Error([await p.locator('#message').innerText(), ...errors.slice(-3)].join(' / '));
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
    const mask=await p.locator('#reader .port').evaluate(el=>[
      getComputedStyle(el).maskImage,getComputedStyle(el).clipPath,el.querySelector('iframe').inert]);
    check(kind+' 交接后不再有裁剪与输入遮挡',mask[0]==='none'&&mask[1]==='none'&&!mask[2]);
    const child=p.frames().find(f=>f.parentFrame()===p.mainFrame());
    await child.waitForSelector('canvas');
    const alive=await child.evaluate(()=>{
      const canvas=document.querySelector('canvas');
      return [canvas.width,canvas.height,document.title,document.querySelectorAll('button').length];
    });
    check(kind+' 保留自己的画布',alive[0]>0&&alive[1]>0,alive);
    const back=await p.locator('#reader button').boundingBox();
    const overlaps=await child.evaluate(({kind,back})=>{
      const selector={crane:'header,aside,footer,section',turtle:'#bar',quantum:'.hud,.ctl,#veff'}[kind];
      return [...document.querySelectorAll(selector)].filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width&&r.height&&r.left<back.x+back.width&&r.right>back.x&&r.bottom>back.y&&r.top<back.y+back.height;
      }).map(el=>el.id||el.tagName);
    },{kind,back});
    check(kind+' 返回按钮让开原件的操作和读数',overlaps.length===0,overlaps);
    let mass;
    if(kind==='crane'){
      await child.locator('#help').click();
      await child.waitForSelector('#info[open]');
      await p.keyboard.press('Escape');
      await child.waitForSelector('#info[open]',{state:'detached'});
      check('第一次 Esc 仅收起折纸说明',await p.locator('#reader').isVisible());
      await child.locator('#flip').click();
      await child.locator('#spread').click();
      const pos=await child.evaluate(()=>__paperCrane.state());
      check('还能翻到纸背、展开分层',pos.flip&&pos.spread);
    }else if(kind==='quantum'){
      await child.locator('#mR').click();
      await child.waitForFunction(()=>__qf.info().mode==='real'&&__qf.info().steps>0);
      const before=await child.evaluate(()=>__qf.info().m2);
      await child.locator('#m2').press(before>.46?'ArrowLeft':'ArrowRight');
      const after=await child.evaluate(()=>__qf.info().m2);
      await child.locator('#mE').click();
      mass=await child.evaluate(()=>__qf.info().m2);
      check('原实时演化、滑杆与欧氏切换都能操作',before!==after&&await child.evaluate(()=>__qf.info().mode==='euclid'));
    }else {
      const [x,y]=await child.evaluate(()=>__shell.screenOf(...__shell.platePoint(.04,-.04)));
      await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+14,y-36);
      const held=await child.evaluate(()=>__shell.state().held);
      await p.mouse.up();
      check('实际拎起龟甲后放手，问句仍在',held&&await child.evaluate(()=>!__shell.state().held&&document.querySelector('#ask').getClientRects().length));
    }
    if(before.audio.on)check('打开原件后主线静音',(await info(p)).audio.away);
    await at(p,3.7,false);
    check('进入 '+kind+' 时父镜头暂停',(await info(p)).time===before.time);
    if(keys) await child.locator('canvas').first().press('Escape');
    else await p.locator('#reader button').click();
    await p.waitForSelector('#reader',{state:'hidden'});
    const after=await info(p);
    if(kind==='quantum'){
      const dial=after.state.dials.quantum;
      check('还记得退出时的参数，画布可取时留下原波面',
        dial.mass===mass&&!dial.real&&(quiet||dial.surface),dial);
    }
    if(kind==='turtle'){
      const dial=after.state.dials.turtle;
      check('龟甲只取镜圈刻度，不复制原页',
        Object.keys(dial).sort().join(',')==='cracks,face,surface,tilt'&&!dial.surface);
    }
    check(kind+' 退出时释放原页并恢复入口焦点和声场',
      await p.locator('#reader iframe').count()===0&&await btn.evaluate(el=>document.activeElement===el)&&!after.audio.away);
    check('从 '+kind+' 返回时刻与世界线不变',before.time===after.time&&after.set===before.set&&
      after.state.world===before.state.world&&after.state.seen.includes(kind));
  }
  async function listen(p){
    check('默认关闭声音，未提前建立音频上下文',(await info(p)).audio.state==='idle');
    await p.locator('#audio').click();
    await p.waitForFunction(()=>__stage.info().audio.state==='running'&&__stage.info().audio.loaded);
    check('可在浏览器载入本地拟音',(await info(p)).audio.on);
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
    for(const phone of [false,true]) {
      const p=await open('at=0&tour=1&set=r2-study'+(phone?'&embed=1':''),phone,phone);
      const label=phone?'竖屏':'横屏';
      for(const [local,place] of [[9.21,'cabinet'],[4.56,'film'],[7.79,'coin']]){
        await jump(p,local);
        const before=await info(p);
        const changes=[];
        while((await info(p)).state.place!==place && changes.length<8) {
          const {mean,dark}=await samples(p);
          changes.push([mean,Math.round(100*dark)]);
          await at(p,.121);
        }
        const after=await info(p);
        check(label+' '+place+' 交接仍有层次，没有收成单色',
          before.state.dissolve && before.state.approach>0 && after.state.place===place &&
          changes.length>=4 && changes.every(([mean,dark])=>mean>13 && mean<230 && dark<99),changes);
        const settled=await samples(p);
        check(label+' '+place+' 进门后仍在第一个机位，已释放前一张取景',
          settled.mean>13&&after.state.t<.26&&
          !after.state.dissolve);
      }
      await finish(p);
    }
    {
      const p=await open('at=12.3&tour=1&set=r2-study');
      const lenses=await p.evaluate(()=>{
        __stage.advance(0);
        const copy=document.createElement('canvas');copy.width=160;copy.height=90;
        const c=copy.getContext('2d');
        c.drawImage(document.querySelector('#stage'),0,0,160,90);
        const count=x=>{
          const q=c.getImageData(x,36,17,14).data;
          let n=0;
          for(let i=0;i<q.length;i+=4)if(q[i]+q[i+1]+q[i+2]>240)n++;
          return n;
        };
        return [count(48),count(96)];
      });
      check('定帧直达奇物柜，两片镜里都已出现原件',lenses[0]>50&&lenses[1]>50,lenses);
      await finish(p);
    }
    {
      const p=await open('at=0');
      await listen(p);
      await at(p,14,false);
      await p.mouse.move(305,406);await p.mouse.down();
      for(const [x,y] of [[471,322],[568,382],[501,386],[671,325]]) {
        await p.mouse.move(x,y,{steps:8});
        await at(p,.17,false);
      }
      await p.mouse.up();
      const land=await at(p,42);
      check('正常模式停在窗台，保留访客画的一笔',land.landed&&land.ink>10,land.ink);
      await p.mouse.click(580,436);
      const turning=await at(p,1.42);
      check('点页后仍在书房',turning.place==='book'&&!turning.ready);
      const book=await at(p,2.1);
      check('星图变成书上的铜镜',book.ready&&book.stroke===land.ink&&book.token[0]<0);
      const note=p.locator('[data-piece="note"]');
      await note.click();
      const sheet=await at(p,1.14);
      check('蜡印能展开信，翻开的纸不会同时触发下一间',sheet.unfold>.99&&sheet.reading&&sheet.seen.includes('note')&&
        sheet.seen.includes('opened')&&await p.locator('#advance').isHidden(),sheet.seal);
      await p.keyboard.press('Escape');
      const close=await at(p,.9);
      check('合起信，停在可以重读的这一页',!close.unfold&&close.place==='book'&&close.ready);
      await p.mouse.move(704,287);
      await p.mouse.down();
      await p.mouse.move(521,287,{steps:5});
      const wrong=await at(p,.23);
      await p.mouse.up();
      const stayed=await at(p,.45);
      check('翻到头继续往左划，不倒翻也不误点进下一间',
        !wrong.dragging&&wrong.turn===1&&stayed.place==='book'&&stayed.ready&&!stayed.reading);
      await enter(p,'crane');
      await p.mouse.click(640,256);
      const cabinet=await at(p,6.92);
      check('奇物柜等人，可以分别进入两面镜',cabinet.ready&&cabinet.place==='cabinet');
      await enter(p,'turtle',true);
      await enter(p,'quantum');
      await p.locator('#advance').click();
      const film=await at(p,4.74);
      check('银幕初现还没写信',film.place==='film'&&film.world==='alpha');
      await p.mouse.click(...xy(p,film.projector));
      const paused=await at(p,.6);
      check('按放映机，画面冻结，室内时钟仍走',!paused.running&&Math.abs(paused.filmTime-film.filmTime)<1e-5&&paused.age>film.age);
      await p.keyboard.press('p');
      const playing=await at(p,.38);
      check('键盘能恢复放映',playing.running&&playing.filmTime>paused.filmTime);
      await p.mouse.click(...xy(p,playing.sharp));
      const black=await at(p,.079);
      check('黑键有自己的音高和击弦动作',black.pitch===1&&black.pressed>.9,[black.pitch,black.pressed]);
      await p.mouse.click(...xy(p,black.key));
      const chord=await at(p,.15);
      check('白键与黑键各留一次波纹',chord.strikes===2&&chord.pitch===17,[chord.strikes,chord.pitch]);
      await p.mouse.click(...xy(p,chord.flower));
      const fallen=await at(p,3.61);
      check('点茶花，会有几瓣各自落到琴键上',fallen.fallen>=4&&fallen.seen.includes('flower'),fallen.fallen);
      await p.mouse.click(917,134);
      const dark=await at(p,1.21);
      await p.mouse.click(557,133);
      const opened=await at(p,1.24);
      check('舞台的幕布开合能往返',dark.curtain<.012&&opened.curtain>.98,[dark.curtain,opened.curtain]);
      await p.mouse.click(...xy(p,opened.clock));
      check('钟面可直接寄信',await p.locator('#station').isVisible());
      await p.keyboard.press('Escape');
      await message(p,'  ','alpha');
      await message(p,'一句没有出处的话','beta');
      const firstPost=await at(p,1.23);
      await message(p,'换一句试试','beta');
      const second=await at(p,.19);
      const last=await at(p,1.19);
      check('写不同的话，灯丝重新走过，仍在同一个数上',!firstPost.turning&&second.turning&&
        !last.turning&&firstPost.number==='1.143688'&&last.number===firstPost.number);
      await message(p,'别那么阴沉。','sg');
      const rolling=await at(p,.18);
      const digits=await at(p,1.12);
      check('寄出后逐管收束，房内不提前揭晓门后',rolling.turning&&!digits.turning&&digits.number==='1.048596');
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
      check('长廊接住了亲手试过的物件', ['field','crane','oracle','piano','note'].every(f=>stop.recalled.includes(f)),stop.recalled);
      check('没有按住，长廊会等',stop.place==='corridor'&&stop.t===0&&stop.trace===land.ink);
      await p.keyboard.down('Space');
      const first=await at(p,1.75);
      await p.keyboard.up('Space');
      const still=await at(p,1.8);
      check('长廊的一笔少了末梢',first.echo>0&&first.echo<first.trace,[first.echo,first.trace]);
      check('松手镜头停下，水面时间仍流逝',dist([first.z,first.t],[still.z,still.t])<1e-7&&still.age>first.age+1);
      await p.keyboard.down('ArrowRight');
      const right=await at(p,1.21);
      await p.keyboard.up('ArrowRight');
      await p.keyboard.down('ArrowLeft');
      const left=await at(p,1.51);
      await p.keyboard.up('ArrowLeft');
      check('回头看不推进脚步，两边看到的物件不同',
        left.t===right.t&&left.t===still.t&&left.motif!==right.motif&&right.yaw>1.49&&left.yaw<-1.49&&left.reveal>0,
        [left.motif,right.motif,left.yaw,right.yaw]);
      await p.mouse.move(480,232);await p.mouse.down();
      const gate=await at(p,5.72);
      await p.mouse.up();
      check('SG 门口不暗、无狼、无红爪',gate.world==='sg'&&gate.mood===1&&gate.place==='light'&&gate.red===0,gate.t);
      await finish(p);
    }
    {
      const p=await open('at=3.5&embed=1&set=r2-study',true,true);
      check('离线嵌入版也有书页', (await info(p)).state.place==='book');
      await p.locator('[data-piece="note"]').tap();
      const visible=await at(p,1.34);
      check('窄屏读信时印章仍在画面中',visible.unfold>.99&&visible.seal.every(x=>Math.abs(x)<1),visible.seal);
      await p.locator('[data-piece="note"]').tap();
      await at(p,1.15);
      await enter(p,'crane',true);
      await p.locator('#advance').tap();
      await at(p,5.61);
      await enter(p,'quantum',true);
      await enter(p,'turtle');
      await p.locator('#advance').tap();await at(p,4.68);
      const stamp=(await info(p)).state;
      await p.touchscreen.tap(...xy(p,stamp.projector));
      const stopped=await at(p,.23);
      check('窄屏够得着放映机',!stopped.running);
      await p.touchscreen.tap(...xy(p,stopped.projector));
      await at(p,.22);
      await message(p,'别那么阴沉','sg');
      await p.locator('#advance').tap();
      const coin=await at(p,3.14);
      await p.touchscreen.tap(...xy(p,coin.coin));
      const landed=await at(p,.71);
      check('窄屏手指能触及主币',Math.abs(landed.side)===1);
      await at(p,13.92);
      check('手点落币的方向带到长廊',(await info(p)).state.side===landed.side);
      await finish(p);
    }
    // 必须让硬币先把脸转去另一边，才能抓到 pointerup 后跟着的 pointerleave。
    for(const pick of ['self','world']) {
      const p=await open('at=0&set=b1-passage&embed=1&note=sg&pick='+pick,true);
      await p.keyboard.down('Space');const held=await at(p,3.46);await p.keyboard.up('Space');
      const cdp=await p.context().newCDPSession(p);
      await p.evaluate(()=>{
        window.events={};
        for(const n of ['pointerdown','pointermove','pointerup']){
          document.getElementById('stage').addEventListener(n,e=>{
            if(e.pointerType==='touch')window.events[n]=e.clientX;
          });
        }
      });
      const gesture=async(type,x)=>{
        const event={touchStart:'pointerdown',touchMove:'pointermove',touchEnd:'pointerup'}[type];
        await p.evaluate(k=>{delete window.events[k];},event);
        await cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:421}]:[]});
        await p.waitForFunction(k=>k in window.events,event);
      };
      const right=pick==='world',sign=right?1:-1;
      await gesture('touchStart',right?135:268);await gesture('touchMove',right?268:135);
      const sideways=await at(p,.91);
      await gesture('touchEnd');
      const read=await at(p,.94);
      check(pick+' 先看对面再横划，抬手仍停看选中的窗',held.yaw*sign<-1.5&&
        read.t===sideways.t&&Math.abs(read.t-held.t)<.04&&
        read.motif===(right?'sill':'tower')&&read.reveal>.78&&read.yaw*sign>1.57,
        [held.side,held.yaw,read.t,sideways.yaw,read.motif,read.yaw,read.reveal]);
      await gesture('touchStart',177);await at(p,.61);await gesture('touchEnd');
      const forward=await at(p,.91);
      check('重新按住恢复前进',forward.t>read.t+.44&&forward.t<read.t+.84);
      await finish(p);
    }
    {
      const p=await open('at=0&set=r2-study&tour=1&pick=self');
      await at(p,23.87,false);
      const physics=await p.evaluate(()=>{
        let lowest=Infinity,error=0,atRest=0,contacts=0;
        const strikes=__stage.info().sound.impacts.map(c=>c[0]);
        const marks=[];
        for(let j=0;j<=312;j++)marks.push(j/120);
        for(const t of [...new Set([...marks,...strikes])].sort((a,b)=>a-b)){
          const before=__stage.info().state.t;
          __stage.advance(Math.max(0,t-before),{fps:120,draw:false});
          const current=__stage.info();
          for(const [j,a] of current.state.poses.entries()){
            lowest=Math.min(lowest,a.lowest);
            error=Math.max(error,Math.abs(a.lowest-a.clearance));
            if(a.locked)atRest=Math.max(atRest,Math.abs(a.lowest));
            for(const [time,i] of current.sound.impacts)if(i===j&&time===t&&Math.abs(a.lowest)<.00001)contacts++;
          }
        }
        return {lowest,error,atRest,contacts,count:strikes.length};
      });
      check('用渲染四元数重算三枚币的最低点，与 15 次落桌的声音同刻',physics.lowest>=-.00001&&physics.error<.00001&&
        physics.atRest<.00001&&physics.contacts===15,physics);
      await at(p,0);
      await p.keyboard.press('e');
      const start=await at(p,.85);
      const end=await at(p,2.46,false);
      check('按 E 慢读边铭不会偷偷替访客定局',end.inspect>.99&&end.t===start.t&&!end.side&&
        start.rotation-end.rotation>.51&&end.poses[1].lowest>.32);
      await p.keyboard.press('ArrowLeft');
      const back=await at(p,.42);
      check('向左键能逐字回看',back.rotation>end.rotation+.19&&!back.side);
      await p.keyboard.press('Escape');
      const spin=await at(p,.87);
      check('收手后仍然立转，两枚小币已经平躺',spin.inspect<.002&&spin.poses.every((a,i)=>i===1?Math.abs(a.normal)<.27:Math.abs(a.normal)>.999));
      const final=await jump(p,6.358);
      check('「我」朝上，三枚都静止',final.side===1&&final.poses[1].normal<-.999&&final.poses.every(a=>a.locked));
      const before=await jump(p,9.32);
      const after=await jump(p,12.49);
      check('镜中人要等到窗扇合拢才现身',before.mirror===0&&after.mirror===1);
      await p.mouse.move(363,239);
      await p.mouse.down();const touch=await at(p,.27);
      await p.mouse.up();const fade=await at(p,.4);
      check('轻拭时遗留的雾痕慢慢收回',touch.hand>.85&&touch.seen.includes('mirror')&&
        fade.hand<touch.hand*.45&&fade.face[0]<-.08,[touch.hand,fade.hand,fade.face[0]]);
      await finish(p);
    }
    for(const [world,pick,side,mobile,offline] of [['alpha','',0,false,true],['beta','world',-1,true,false],['sg','self',1,false,false]]) {
      const p=await open('at=0&tour=1&set=b1-passage&pick='+pick+'&note='+(world==='alpha'?'':world),mobile,offline);
      const start=await jump(p,1.1);
      check(world+' 继承世界线与投币方向',start.world===world&&start.side===side,[start.world,start.side]);
      const light=await samples(p);
      const recall=await jump(p,3.64);
      check(world+' 投币影响这一眼，没开的原件不替人点',
        (side?recall.motif===(side<0?'tower':'sill')&&recall.reveal>.82:recall.veil>.94)&&
        !recall.recalled.includes('oracle')&&recall.recalled.includes('note'),[recall.motif,recall.recalled]);
      if(world!=='sg'){
        const target=xy(p,recall.lamp);
        await p.mouse.move(...target);await p.mouse.down();
        const high=await at(p,1.36);
        check(world+' 持灯抬近能读字，时间停在原地',high.study>.96&&high.t===recall.t&&high.torch>.8&&
          Math.abs(high.lamp[0])<.19&&await p.locator('#stage').getAttribute('aria-label').then(x=>x.includes('炬火')));
        await p.mouse.up();
        const home=await at(p,.81);
        check(world+' 松开灯亮着，又能照着走',home.t>high.t+.72&&home.study<.02&&home.torch>.9);
        if(mobile)await p.touchscreen.tap(...xy(p,home.lamp));
        else await p.mouse.click(...xy(p,home.lamp));
        const off=await at(p,.58);
        check(world+' 再触灯才熄灭',off.torch<.1);
      } else check('SG 无暗处的提灯',!recall.lamp&&!recall.torch);
      const before=await jump(p,5.86);
      if(world!=='sg') {
        await p.keyboard.press('l');const on=await at(p,.39);
        check(world+' 提灯可点亮',on.torch>.8);
      }
      const crack=await jump(p,6.787);
      check(world+' 一扇门先动，缝隙里只有暗线才看得到狼',crack.right>crack.left+.017&&
        crack.wolf===(world!=='sg')&&!crack.paw,[crack.left,crack.right,crack.wolf]);
      const death=await jump(p,7.92);
      const end=await samples(p);
      check(world+' 过门的两种明暗',world==='sg'?death.mood===1&&death.place==='light':
        before.mood<.36&&death.place==='wolf'&&end.mean<light.mean*.79,[end.mean,light.mean]);
      const swipe=await jump(p,8.291);
      check(world+' 张口之后前爪才到达视野',world==='sg'?!swipe.wolf&&!swipe.paw:
        death.paw<.1&&swipe.paw>.57&&swipe.cuts.length===4&&
        swipe.cuts.every(v=>Number.isFinite(v.x+v.y+v.z))&&swipe.cuts[2].x>swipe.cuts[1].x,swipe.paw);
      await jump(p,8.66);const claw=await samples(p);
      check(world+' 红光按选择出现',world==='sg'?claw.red<.1:claw.red>.9,claw.red.toFixed(3));
      await jump(p,8.849);const after=await samples(p);
      check(world+' 白光沿着爪痕漫过，黑影不重新露出',after.dark<.015&&
        (world==='sg'||after.mean>claw.mean+42),[claw.mean,after.mean,after.dark]);
      await jump(p,9.5);const white=await samples(p);
      check(world+' 穿门后有一段完整白光',white.white>.98,white);
      const inSun=await jump(p,12.73);
      check(world+' 种子先进入白光',inSun.place==='sun'&&Math.abs(inSun.seed[0])<1&&Math.abs(inSun.seed[1])<1,inSun.seed);
      const hill=await jump(p,16.2);
      check(world+' 看得见远窗和落向山坡的种子',Math.abs(hill.home[0])<1&&Math.abs(hill.seed[0])<1,hill.home);
      const last=await jump(p,20.07);
      check(world+' 果实接地后才萌芽',dist(last.foot,last.ground)<.0001&&last.growth===0);
      const firstPair=await jump(p,21.49);
      check(world+' 露出子叶时花茎还没抽出',firstPair.leaves===2&&firstPair.growth===0&&firstPair.shoot>.05,firstPair.leaves);
      const plant=await jump(p,25.62);
      check(world+' 新茎在原处扎根',dist(plant.stem,plant.ground)<.0001&&plant.growth===1&&Math.abs(plant.head[0])<1,plant.stem);
      const pivot=await jump(p,29.41);
      check(world+' 后山花心与湖边原花心对齐',dist(pivot.priorHead.slice(0,2),pivot.head.slice(0,2))<.01,[pivot.priorHead,pivot.head]);
      if(mobile){
        await p.setViewportSize(desktop);
        const wide=await at(p,.09);
        check('交界时横过来看，仍能看见同一朵花',dist(wide.priorHead.slice(0,2),wide.head.slice(0,2))<.01);
        await p.setViewportSize(portrait);
      }
      const back=await jump(p,31.01);
      check(world+' 仍然是那一粒，亮窗和蒲公英都在画内',back.stay&&back.kept>=0&&
        [back.window,back.fibre,back.head].every(v=>v.every(x=>Math.abs(x)<1)),[back.window,back.fibre]);
      const {width,height}=p.viewportSize();
      if(mobile)await p.touchscreen.tap(width*.51,height*.66);
      else await p.mouse.click(width*.51,height*.69);
      const ripple=await at(p,.44);
      check(world+' 回访轻点也有水波',ripple.wake===1,ripple.wake);
      await p.mouse.move(...xy(p,ripple.head));await p.mouse.down();const touched=await at(p,.96);await p.mouse.up();
      check(world+' 回访仍能拂花，留下的一粒还在',touched.hover>.78&&touched.stay&&touched.kept===back.kept,touched.hover);
      await finish(p);
    }
    {
      const p=await open('at=0&tour=1&pick=self&note=sg',false,true);
      await listen(p);
      const opening=(await info(p)).state;
      const end=await at(p,122);
      check('花心回到开头的构图',dist(opening.flower.slice(0,2),end.head.slice(0,2))<.018,[opening.flower,end.head]);
      await p.locator('#audio').click();
      check('回到花园还能关掉声音',!(await info(p)).audio.on);
      check('离线一次快进可以从花园走完',end.place==='garden'&&end.world==='sg'&&end.side===1);
      await finish(p);
    }
    {
      const p=await open('at=54&embed=1',true);
      const start=(await info(p)).state;
      await p.mouse.move(242,649);await p.mouse.down();
      await p.mouse.move(143,606);
      const half=await at(p,.51);
      const held=await at(p,.83);
      check('按下星图后同一手势可以停在半途',start.landed&&half.dragging&&half.turn>.16&&half.turn<.8&&Math.abs(held.turn-half.turn)<.01,half.turn);
      await p.mouse.move(222,626);await at(p,.21);
      await p.mouse.up();
      const old=await at(p,2.43);
      check('纸页退回，星图笔迹还在',!old.turn&&old.t===0&&old.stroke===start.ink&&old.seen.includes('reread'));
      await p.keyboard.press('ArrowRight');
      const book=await at(p,3.88);
      check('键盘可以接着翻到折纸',book.turn===1&&book.ready);
      await p.keyboard.press('ArrowLeft');
      const prev=await at(p,4.52);
      check('键盘也能回到星图',!prev.turn&&!prev.ready);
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
