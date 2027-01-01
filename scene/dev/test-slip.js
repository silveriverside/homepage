// 用独立的临时浏览器上下文试收信。测试只读写自己的合成句子，不接触系统浏览器或其他物件。
const {chromium}=require('playwright');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {mkdirSync}=require('node:fs');
const serve=require('./serve.js');
const bundle=require('./offline.cjs');
const dir=join(__dirname,'..','..','shots','next',process.argv[2]||'slip');
mkdirSync(dir,{recursive:true});
const soft=process.env.CHENG_GPU!=='1';
const errors=[];
let tests=0;
function check(name,ok) {
  if(!ok)throw Error(name);
  tests++;console.log('PASS',name);
}
const state=p=>p.evaluate(()=>__stage.info());
const wait=p=>p.waitForFunction(()=>window.__stage?.ready||!document.querySelector('#message').hidden);
const next=(p,t)=>p.evaluate(t=>{__stage.advance(t,{fps:60});return __stage.info().state;},t);
const input=p=>p.locator('#tomorrow');
const open=p=>p.locator('[data-piece=future]');
const mode=p=>p.locator('#slip').getAttribute('data-mode');
const saved=p=>p.evaluate(()=>localStorage.getItem('homepage.cheng.future.v1'));
const visible=p=>p.locator('#future').isVisible();
const type='归途上，别忘了抬头看看月亮。';
const other='风把星星吹落了。\n再来看看。<b>✳</b>';
async function main(){
  const server=await serve();
  const key='homepage.cheng.future.v1';
  const web='http://127.0.0.1:'+server.address().port+'/scene/index.html';
  const offline=pathToFileURL(bundle(join(dir,'双击试信.html'))).href;
  let browser;
  const shots=async (p,name)=>{
    await p.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))));
    await p.screenshot({path:join(dir,name+'.jpg'),quality:96});
  };
  async function page(phone=false,limited=false,tour=false){
    const p=await browser.newPage({offline:phone,hasTouch:phone,viewport:phone?{width:390,height:844}:{width:1152,height:648},
      reducedMotion:limited?'reduce':'no-preference'});
    p.setDefaultTimeout(soft?200000:96000);
    p.on('pageerror',e=>errors.push(e.name));
    p.on('request',r=>{if(phone&&/^https?:/.test(r.url()))errors.push('离线页联网');});
    p.on('console',m=>{if(m.type()==='error'||/Program Info Log/.test(m.text()))errors.push('页面报错');});
    if(limited)await p.addInitScript(()=>{
      Object.defineProperty(window,'localStorage',{get(){throw new DOMException('disabled','SecurityError');}});
    });
    await p.goto((phone?offline:web)+'?q=high&at=3.79&set=r2-study'+(phone?'&embed=1':'')+(tour?'&tour=1':''));
    await wait(p);
    if(!await p.evaluate(()=>window.__stage?.ready))throw Error('未启动');
    return p;
  }
  async function drawer(p){
    await p.locator('#advance').click();
    const place=await next(p,6.21);
    check('在抽屉前有一张纸',place.place==='cabinet'&&await open(p).isVisible());
  }
  async function reach(p){
    const rect=await open(p).boundingBox();
    const {width,height}=p.viewportSize();
    const hit=await p.evaluate(({x,y,height,width})=>document.elementFromPoint(x+width/2,y+height/2)?.dataset?.piece,rect);
    check('纸够得着 '+width+'×'+height,hit==='future'&&rect.width>=44&&rect.height>=44&&
      rect.x>0&&rect.y>0&&rect.x+rect.width<width&&rect.y+rect.height<height);
  }
  try{
    browser=await chromium.launch(soft?
      {args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl','--ignore-gpu-blocklist']}:
      {channel:'chromium',args:['--use-angle=d3d11','--enable-webgl','--ignore-gpu-blocklist']});
    for(const phone of [false,true]){
      const label=phone?'竖':'横',p=await page(phone);
      const tap=el=>phone?el.tap():el.click();
      const click=selector=>tap(p.locator(selector));
      await drawer(p);await reach(p);
      const before=await state(p);
      await shots(p,label+'抽屉');
      await tap(open(p));
      await next(p,3);
      check('拿起来就停在原来那一刻',await visible(p)&&(await state(p)).time===before.time&&await mode(p)==='write');
      check('没有字，不会存空话',await p.locator('#keepSlip').isDisabled());
      await input(p).fill(type);
      await shots(p,label+'写');
      check('写下但未收好，浏览器里还没有',await saved(p)===null);
      await p.keyboard.press('Escape');
      check('手滑关窗前能收回草稿',await mode(p)==='discard');
      await click('#returnSlip');
      check('重新拿稳，字还在',await mode(p)==='write'&&await input(p).inputValue()===type);
      if(phone)await click('#keepSlip');else await p.keyboard.press('Control+Enter');
      check('主动收好才存，关闭时清空输入，焦点交还抽屉',!await visible(p)&&await saved(p)===type&&
        await input(p).inputValue()===''&&await open(p).evaluate(b=>b===document.activeElement));
      check('正文不出现在审片信息里，不改世界线',!JSON.stringify(await state(p)).includes(type)&&(await state(p)).state.world==='alpha');
      await next(p,.4);await shots(p,label+'系线');
      await p.reload();await wait(p);await drawer(p);
      await shots(p,label+'重来');
      await p.keyboard.press('e');
      check('重来先读原文，未碰改写时只读',await mode(p)==='read'&&await input(p).inputValue()===type&&await input(p).evaluate(el=>el.readOnly));
      await shots(p,label+'读');
      await click('#editSlip');await input(p).fill(other);
      await click('#returnSlip');await click('#eraseSlip');
      check('丢掉草稿不会擦掉原件',!await visible(p)&&await saved(p)===type);
      await tap(open(p));await click('#editSlip');await input(p).fill(other);
      await click('#keepSlip');await tap(open(p));
      check('改写后的标记字符按原文读回',await input(p).inputValue()===other&&await p.locator('#slip b').count()===0);
      await click('#eraseSlip');await p.keyboard.press('Escape');
      check('可以撤回擦除',await saved(p)===other&&await mode(p)==='read');
      await click('#eraseSlip');await shots(p,label+'确认');await click('#eraseSlip');
      check('二次确认后才擦除',!await visible(p)&&await saved(p)===null);
      await tap(open(p));await input(p).fill(other);
      await p.evaluate(key=>localStorage.setItem(key,'另一页刚收好的纸'),key);
      await click('#keepSlip');
      check('同时改写，保留另一页和当前草稿',await visible(p)&&await saved(p)==='另一页刚收好的纸'&&await input(p).inputValue()===other);
      await p.keyboard.press('Escape');await click('#eraseSlip');
      await p.evaluate(key=>localStorage.removeItem(key),key);
      if(phone){
        for(const [width,height] of [[320,694],[844,390],[980,390],[390,330]]){
          await p.setViewportSize({width,height});await next(p,.01);await reach(p);
          await tap(open(p));await input(p).fill(type);
          check('小屏文字不横溢 '+width,await p.evaluate(()=>document.getElementById('future').scrollWidth<=innerWidth+2));
          await shots(p,'窄'+width);
          await click('#returnSlip');await click('#eraseSlip');
        }
      }
      await p.locator('#advance').click();const film=await next(p,4.3);
      check('碎纸留在柜里，放映室无悬空入口',film.place==='film'&&!await open(p).isVisible());
      await p.close();
    }
    {
      const p=await page(false,true);
      await drawer(p);await open(p).click();await input(p).fill(type);await p.locator('#keepSlip').click();
      check('不允许存储时保留草稿，并告知未保存',await visible(p)&&await input(p).inputValue()===type&&
        (await p.locator('#paperState').textContent()).includes('不允许'));
      await p.keyboard.press('Escape');await p.locator('#eraseSlip').click();
      check('无法存取仍能退出',!await visible(p));
      await p.close();
    }
    {
      const p=await page(false,false,true);
      await p.evaluate(key=>localStorage.setItem(key,'未打开'),key);
      await next(p,8.7);
      check('自动试片不打开，也不改写',!await visible(p)&&!await open(p).isVisible()&&await saved(p)==='未打开');
      await p.close();
    }
    check('没有报错和离线外连',!errors.length);
    console.log(tests+' 项通过');
  } finally {await browser?.close();server.close();}
}
main().catch(error=>{console.error(error.message.split('\n')[0],error.stack.split('\n').filter(line=>line.includes('test-slip.js')).join(' '));process.exitCode=1;});
