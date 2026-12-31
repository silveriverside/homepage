// 在仓库根目录设置 NODE_PATH 与 PLAYWRIGHT_BROWSERS_PATH 后运行。页面本身不加载此文件。
const {chromium}=require('playwright');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const url=pathToFileURL(join(__dirname,'index.html')).href;

function geometryCheck(){
  const reports=[];
  for(let i=0;i<8;i++){
    const sheet=makeSheet(i),{data:d,index:a}=sheet;
    for(const t of [0,.25,.5,.75,1]){
      sheet.deform(t);
      const info=sheet.audit();
      if(info.euler!==1||info.gap>1e-5||info.bad)throw Error('接缝或坐标异常 '+JSON.stringify({i,t,info}));
      for(let k=0;k<a.length;k+=3){
        const p=a[k]*11,q=a[k+1]*11,r=a[k+2]*11;
        const x=d[q]-d[p],y=d[q+1]-d[p+1],z=d[q+2]-d[p+2];
        const X=d[r]-d[p],Y=d[r+1]-d[p+1],Z=d[r+2]-d[p+2];
        // 折球会包到背面，投影的绕序随之改变。
        if((i!==7&&x*Y-y*X< -1e-8)||Math.hypot(x*Y-y*X,y*Z-z*Y,z*X-x*Z)<1e-11)
          throw Error('退化或翻转 '+JSON.stringify({i,t,k}));
      }
      if(t===1)reports.push(info);
    }
  }
  return reports;
}
async function verify(browser,embed){
  const errors=[];
  const page=await browser.newPage({viewport:embed?{width:434,height:426}:{width:980,height:650},hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url());});
  page.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text());});
  await page.goto(url+(embed?'?embed=1&piece=8':''));
  await page.waitForFunction(()=>window.__foldStudies?.ready);
  const read=()=>page.evaluate(()=>window.__foldStudies.state());
  assert.equal(await page.locator('.hud').isVisible(),!embed);
  assert.equal((await read()).id,embed?7:0);
  if(embed){
    console.table(await page.evaluate(geometryCheck));
    await page.touchscreen.tap(218,216);
    await page.waitForFunction(()=>window.__foldStudies.state().t===0);
    const session=await page.context().newCDPSession(page);
    for(const [type,span] of [['touchStart',45],['touchMove',72],['touchEnd',0]]){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:span?
        [{x:215-span,y:201,id:1},{x:215+span,y:201,id:2}]:[]});
    }
    assert.ok((await read()).zoom>1.4);
    assert.equal((await read()).t,0);
  }else{
    const refs=new Set();
    for(let i=0;i<8;i++){
      await page.locator('nav button').nth(i).click();
      const state=await read();
      assert.equal(state.id,i);assert.equal(state.mat,i);
      await page.click('#info');
      assert.ok(await page.locator('dialog').isVisible());
      refs.add(await page.getAttribute('dialog a','href'));
      await page.click('#close');
    }
    assert.equal(refs.size,8);
    for(let i=0;i<10;i++){
      await page.locator('.swatches button').nth(i).click();
      assert.equal((await read()).mat,i);
    }
    await page.keyboard.press('2');
    assert.equal((await read()).mat,9);
    await page.click('#finish');assert.equal((await read()).mat,1);
    await page.click('#toggle');await page.waitForFunction(()=>window.__foldStudies.state().t===0);
    await page.locator('input').press('ArrowRight');assert.equal((await read()).t,.01);
    await page.mouse.click(518,330);await page.waitForFunction(()=>window.__foldStudies.state().t===1);
    await page.mouse.move(262,302);await page.mouse.down();await page.mouse.move(779,313);await page.mouse.up();
    assert.ok(Math.cos((await read()).yaw)<0);
    await page.mouse.wheel(0,-285);await page.waitForFunction(()=>window.__foldStudies.state().zoom>1.25);
    await page.click('#reset');assert.equal((await read()).zoom,1.04);
    await page.setViewportSize({width:390,height:809});
    await page.selectOption('select','3');await page.click('#next');
    assert.equal((await read()).id,4); await page.click('#prev');assert.equal((await read()).id,3);
  }
  assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0);
  assert.deepEqual(errors,[]);
  console.log(embed?'嵌入、网格与触控检查通过':'八件作品、十种材质、来源笔记、键鼠和窄屏切换通过');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{await verify(browser,true);await verify(browser,false);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
