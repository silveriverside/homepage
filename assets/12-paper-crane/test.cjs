'use strict';
const assert=require('node:assert/strict');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const url=pathToFileURL(join(__dirname,'index.html')).href;
async function test(){
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
 const errors=[];
 try{
 for(const [width,height,params] of [[1290,810,'?paused=1&end'],[390,844,'?paused=1&stage=3&shape=2'],[640,420,'?embed=1&paused=1&t=4']]){
   const p=await b.newPage({viewport:{width,height},hasTouch:true});
   p.setDefaultTimeout(16000);
   p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text())});
   p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
   await p.goto(url+params);await p.waitForFunction(()=>window.__paperCrane?.ready);
   const get=()=>p.evaluate(()=>__paperCrane.state());
   assert.equal(await p.isVisible('.hud'),width!==640);
   if(width===1290){
     assert.equal((await get()).step,7);
     await p.click('nav button:nth-child(3)');assert.equal((await get()).step,2);
     await p.click('#zones');await p.click('#flip');await p.click('#spread');
     const z=await get();assert.ok(z.mode===1&&z.flip&&z.spread);
     await p.click('#spread');await p.click('#flip');
     const map=await p.locator('#map').boundingBox();
     await p.mouse.click(map.x+map.width*.75,map.y+map.height*.2);
     assert.equal((await get()).uv.length,2);
     await p.waitForSelector('#marker');
     await p.selectOption('#bodyShape',{index:2});assert.equal((await get()).shape,2);
     await p.selectOption('#material',{index:2});assert.equal((await get()).mat,2);
     await p.click('#drive');await p.click('#masses button:nth-child(3)');
     await p.click('#damping button:nth-child(2)');await p.click('#try');
     await p.waitForFunction(()=>__paperCrane.state().time>.06);await p.click('#play');
     const s=await get();assert.ok(s.fixed&&s.mass===1.6&&!s.playing);
     await p.click('#next');assert.equal((await get()).step,1);await p.click('#prev');
     assert.equal((await get()).step,0);
     await p.mouse.move(470,285);await p.mouse.down();await p.mouse.move(576,399,{steps:3});await p.mouse.up();
     assert.ok(!(await get()).auto);await p.click('#home');assert.ok((await get()).auto);
     for(let i=0;i<8;i++){
       await p.click('nav button:nth-child('+(i+1)+')');assert.equal((await get()).step,i);
       assert.equal((await get()).gl,0);
     }
   }else if(width===390){
     assert.equal((await get()).shape,1);
     await p.tap('#miniMap');await p.tap('#map');await p.tap('#patternBox .close');
     assert.ok((await get()).uv);
     await p.selectOption('#pick',{index:4});assert.equal((await get()).step,4);
     await p.tap('#help');assert.ok(await p.isVisible('#info'));await p.tap('#info .close');
     const cd=await p.context().newCDPSession(p);
     for(const [type,d] of [['touchStart',32],['touchMove',65],['touchEnd',0]])await cd.send('Input.dispatchTouchEvent',
       {type,touchPoints:d?[{x:190-d,y:306,id:1},{x:190+d,y:306,id:2}]:[]});
     assert.ok((await get()).zoom>1.5);
   }else{
     await p.touchscreen.tap(215,191);await p.waitForFunction(()=>__paperCrane.state().time>4.05);
     await p.touchscreen.tap(215,191);assert.equal((await get()).playing,false);
   }
   assert.equal((await get()).gl,0);
   await p.close();
 }
 assert.deepEqual(errors,[]);console.log('折鹤步骤、选点、机位、阻尼参数、窄屏模拟触摸和嵌入检查通过');
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
