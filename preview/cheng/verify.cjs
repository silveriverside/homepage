// 从仓库根运行。仅依赖仓库 .tools 下的 Playwright，审阅副本写入 shots/。
const { chromium }=require('playwright');
const { pathToFileURL }=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
const build=require('./offline.cjs');

async function verify() {
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']});
  const base=pathToFileURL(build()).href;
  const http=process.env.CHENG_URL;
  const errors=[];
  try {
    const page=await browser.newPage({viewport:{width:768,height:432}});
    page.on('pageerror',e=>errors.push(e.message.slice(0,600)));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,600));});
    page.on('request',r=>{
      if(r.url().startsWith('http') && (!http || new URL(r.url()).origin!==new URL(http).origin)) errors.push('意外联网');
    });
    const data=()=>page.evaluate(()=>({...document.querySelector('canvas').dataset}));
    async function goto(target,options='') {
      await page.goto(target+'?'+options);
      await page.waitForSelector('canvas[data-time]',{timeout:45000});
      assert.deepEqual(errors,[]);
    }
    async function until(key,value) {
      await page.waitForFunction(([key,value])=>{
        const d=document.querySelector('canvas').dataset;
        return typeof value==='number' ? +d[key]>=value : d[key]===value;
      },[key,value],{timeout:90000});
      assert.deepEqual(errors,[]);
    }
    const shot=name=>page.screenshot({path:path.resolve(__dirname,'../../shots/'+name+'.png'),timeout:90000});
    const click=selector=>page.locator(selector).click({timeout:30000});
    console.log('Chromium',browser.version());
    for (const target of [base,http].filter(Boolean)) {
      for(const line of ['rise','death']) for(const embed of [0,1]) {
        await goto(target,'line='+line+'&embed='+embed);
        assert.equal(await page.locator('nav').isVisible(),!embed);
        const start=+(await data()).time;
        await until('time',start+.36);
        console.log(target===base?'离线':'HTTP',line,'embed='+embed,'真实时钟通过');
      }
    }
    await goto(base,'at=8.3');
    const fixed=(await data()).time;
    await page.waitForTimeout(520);
    assert.equal((await data()).time,fixed);
    await click('#sound');
    assert.equal(await page.locator('#sound').getAttribute('aria-pressed'),'true');
    await page.mouse.move(270,234);
    await page.mouse.down();
    await page.mouse.move(460,310,{steps:6});
    await page.waitForTimeout(380);
    await page.mouse.move(302,217,{steps:7});
    await page.mouse.up();
    const n=+(await data()).stroke;
    assert.ok(n>=5,'应留下可辨认的一笔');
    await shot('湖面手迹');
    await click('#change');
    await until('echo',1);
    await until('time',2.34);
    const shown=+(await data()).echo;
    assert.ok(shown>0 && shown<n,'长廊里的手迹须缺一截');
    await shot('长廊手迹');
    console.log('从湖面到长廊',n,shown);
    await page.mouse.move(370,228); await page.mouse.down();
    await until('held','true');
    await page.mouse.up();
    await until('held','false');
    const stopped=(await data()).time;
    await page.waitForTimeout(650);
    assert.equal((await data()).time,stopped);
    await click('#pause');
    await until('time',+stopped+.15);
    await click('[data-world=sg]');
    await until('world','sg');
    await until('view','light');
    await click('[data-world=beta]');
    await until('world','beta');
    await until('view','wolf');
    await until('view','sun');
    await until('view','hill');
    await until('view','sprout');
    await until('returning','true');
    await until('view','rise');
    await click('#sound');
    await click('#play');
    await until('returning','false');
    console.log('按住与停下、SG、β、发芽与回访通过');
    await page.setViewportSize({width:844,height:390});
    await goto(base,'at=16');
    await shot('横屏全景');
    await page.mouse.move(372,280);
    await page.mouse.down();
    await page.mouse.move(528,232,{steps:5});
    await page.mouse.up();
    await page.mouse.wheel(0,-180);
    await shot('绕看');
    await click('[data-view=below]');
    await until('glimpse',.92);
    for(const key of ['home','window','arch']) {
      await click('[data-view='+key+']');
      await until('view',key);
      await until('time',+(await data()).time+2.36);
      await shot('横屏-'+key);
    }
    await page.mouse.click(422,198);
    await until('view','corridor');
    await click('#change');
    await until('view','rise');
    await page.keyboard.press('Escape');
    await until('view','home');
    await page.setViewportSize({width:390,height:844});
    await shot('竖屏检查');
    assert.ok(await page.locator('nav').evaluate(n=>n.getBoundingClientRect().left>=0));
    console.log('镜头切换、往返、横竖屏通过');
    assert.deepEqual(errors,[]);
  } finally {
    if(errors.length) console.error(errors);
    await browser.close();
  }
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
