// 仅用于本地复核。先按仓库说明配置 Playwright 环境变量。
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const { join } = require('node:path');
const assert = require('node:assert/strict');

function checkMesh() {
  const {data,faces,edge}=formSheet();
  const count=data.length/12-edge.length/6*4;
  const links=new Map(), parent=Array.from({length:count},(_,i)=>i);
  function root(i) {
    while(parent[i]!==i) i=parent[i]=parent[parent[i]];
    return i;
  }
  for(let i=0;i<faces.length;i+=3) for(let j=0;j<3;j++) {
    const a=faces[i+j],b=faces[i+(j+1)%3];
    const key=Math.min(a,b)*count+Math.max(a,b);
    parent[root(a)]=root(b);
    links.set(key,(links.get(key)||0)+1);
  }
  const half=Math.max(...data.filter((_,i)=>i%12===0));
  let outer=0;
  for(const [key,n] of links) {
    if(n===2)continue;
    const a=Math.floor(key/count)*12, b=(key%count)*12;
    if(n!==1||![0,1].some(j=>Math.abs(data[a+j])===half&&data[a+j]===data[b+j]))
      throw Error('发现非流形边或内部断边');
    outer++;
  }
  if(outer!==edge.length/6||parent.some((_,i)=>root(i)!==root(0)))throw Error('面片或侧壁不连续');
  const areas=[];
  for(const fold of [0,.25,.5,.75,1]) {
    const pull=Math.pow(fold,1.79);
    const coord=(v,j)=>data[12*v+j]*(1-pull)+data[12*v+2+j]*pull;
    let sum=0;
    for(let i=0;i<faces.length;i+=3) {
      const a=faces[i],b=faces[i+1],c=faces[i+2];
      const x=coord(b,0)-coord(a,0), y=coord(b,1)-coord(a,1), z=(data[12*b+4]-data[12*a+4])*fold;
      const X=coord(c,0)-coord(a,0), Y=coord(c,1)-coord(a,1), Z=(data[12*c+4]-data[12*a+4])*fold;
      if(x*Y-X*y>1e-10)throw Error('发现折面翻转');
      sum+=Math.hypot(x*Y-X*y,x*Z-X*z,y*Z-Y*z)/2;
    }
    areas.push(+sum.toFixed(5));
  }
  if(areas.some(a=>!Number.isFinite(a)||Math.abs(a/areas[0]-1)>.005))throw Error('总面积漂移超出预期');
  return {count,triangles:faces.length/3,outer,areas};
}

async function test(browser,embed) {
  const page=await browser.newPage({viewport:embed?{width:390,height:844}:{width:820,height:620},hasTouch:embed});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url());});
  const read=()=>page.evaluate(()=>window.__metalFold.state());
  await page.goto(pathToFileURL(join(__dirname,'index.html')).href+(embed?'?embed=1':''));
  await page.waitForFunction(()=>window.__metalFold?.ready);
  assert.equal(await page.locator('.hud').isVisible(),!embed);
  const start=await read();
  if(!embed) {
    console.log('网格',await page.evaluate(checkMesh));
    for(const m of [0,1,2,3,4,5]){
      await page.locator('[data-m="'+m+'"]').click();
      await page.waitForFunction(m=>document.querySelector('[aria-pressed=true]').dataset.m===String(m),m);
      assert.equal((await read()).material,m);
    }
    await page.click('#toggle');
    await page.waitForFunction(()=>window.__metalFold.state().fold===0);
    await page.locator('input').press('ArrowRight');
    assert.equal((await read()).fold,.01);
    await page.mouse.click(410,300);
    await page.waitForFunction(()=>window.__metalFold.state().fold===1);
    await page.mouse.move(115,280);
    await page.mouse.down();
    await page.mouse.move(640,315);
    await page.mouse.up();
    assert.ok(Math.cos((await read()).yaw)<0);
    await page.mouse.wheel(0,-200);
    await page.waitForFunction(()=>window.__metalFold.state().zoom>1.1);
    await page.click('#reset');
    assert.equal((await read()).zoom,start.zoom);
    assert.equal((await read()).yaw,start.yaw);
  } else {
    await page.touchscreen.tap(190,400);
    await page.waitForFunction(()=>window.__metalFold.state().fold===0);
    const session=await page.context().newCDPSession(page);
    const pinch=(type,d)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:d?
      [{x:190-d,y:410,id:1},{x:190+d,y:410,id:2}]:[]});
    await pinch('touchStart',44); await pinch('touchMove',72); await pinch('touchEnd',0);
    assert.ok((await read()).zoom>1.5);
    assert.equal((await read()).targetFold,0);
  }
  assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0);
  assert.deepEqual(errors,[]);
  console.log(embed?'嵌入、触摸与双指缩放通过':'普通模式、材质、折叠、翻面、缩放与复位通过');
  await page.close();
}

(async()=>{
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try { await test(browser,false); await test(browser,true); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
