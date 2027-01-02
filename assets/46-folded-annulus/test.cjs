'use strict';
// node test.cjs [本地完整文件名或完整站点网址] [--soft] [--layout]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const input=process.argv.slice(2).find(x=>!x.startsWith('--'))||path.join(__dirname,'index.html');
const base=/^(?:file|https?):/.test(input)?input:pathToFileURL(path.resolve(input)).href;
const local=base.startsWith('file:');
const software=process.argv.includes('--soft');
const layout=process.argv.includes('--layout');
const shots=process.argv.includes('--shots');
const target=[['ring'],['closed','cut'],['push','pull'],['fast'],['ring']];
const groups=[['ring'],['closed','cut'],['push','pull'],['fast'],['middle'],['slow'],['four']];
(async()=>{
const b=await chromium.launch({args:software?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl','--enable-gpu']});
let errors=[],frames=0;
try{
 const p=await b.newPage({viewport:{width:1120,height:745},hasTouch:true});
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,210))});
 p.on('request',r=>{if(local&&/^https?:/.test(r.url()))errors.push('离线请求 '+r.url())});
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 const go=async query=>{
    await p.goto(base+'?paused=1&'+query);
    await p.waitForFunction(()=>window.__foldedAnnulus?.ready||window.__foldedAnnulus?.state().error);
    assert.equal(await p.evaluate(()=>__foldedAnnulus.state().error),'');
 };
 const get=()=>p.evaluate(()=>__foldedAnnulus.state());
 const set=async o=>{
   await p.evaluate(async v=>{await __foldedAnnulus.set(v)},o);
   const z=await get();
   assert(z.ready&&!z.error,z.error);return z;
 };
 const check=async()=>{
   const q=await p.evaluate(()=>{
      const z=__foldedAnnulus,gl=z.room.gl;
      const bad=[];
      const w=innerWidth,h=innerHeight;
      if(!z.state().hidden){
        const size=e=>e.getBoundingClientRect();
        for(const e of document.querySelectorAll('#modes button,.clock button,#variants button,#stat>div,#phase,.topTools button,h1,h2')){
           const b=size(e);
           if(!b.width||!b.height)continue;
           if(b.x<-.1||b.y<-.1||b.right>w+.1||b.bottom>h+.1)bad.push([e.id||e.innerText||e.title,b.left,b.top,b.right,b.bottom]);
        }
        const n=size(document.getElementById('modes')),a=size(document.querySelector('.title')),d=size(document.querySelector('.topTools'));
        if(n.top<a.bottom&&n.left<a.right||n.top<d.bottom&&n.right>d.left)bad.push('标题重叠');
        for(let i=0;i<z.views.length;i++){
           const v=z.views[i];
           if(v.box.free<34)bad.push(['净高',v.box.free]);
           const t=z.state().views[i];
           if(!t.h.every(Number.isFinite))bad.push('数值');
           const gap=Math.max(...t.h)-Math.min(...t.h);
           if(Math.abs(gap-v.r[5])>.001)bad.push(['高差',gap,v.r[5]]);
        }
      }
      const g=gl.getError();
      return {bad,g};
   });
   assert.equal(q.g,0);
   assert.deepEqual(q.bad,[],JSON.stringify([p.viewportSize(),(await get()).title,q.bad]));
   frames++;
 };
 await go('');
 console.log((await get()).gl);
 for(let embed of [0,1]){
   if(embed)await go('embed=1');
   let cases=[];
   for(let [m,n] of [1,3,3,4,4].entries())for(let k=0;k<n;k++)cases.push([m,k]);
   if(software)cases=[[0,0],[1,0],[2,0],[3,3],[4,0]];
   for(let [mode,index] of cases){
      const z=await set({mode,index,play:false});
      assert.deepEqual(z.keys,index===0?target[mode]:mode===3?groups[3+index]:mode===4?['ring']:[target[mode][index-1]]);
      assert.equal(z.hidden,!!embed);
      await check();
      if(mode===1&&index===0){
         const a=z.views.map(v=>v.r);
         assert(a.every(r=>Math.abs(r[1]-76)<.002));assert(Math.abs(a[0][5]/a[1][5]-22.78)<.02);
      }
      if(mode===2&&index===0){
         const a=(await set({t:2.18})).views;
         assert.equal(a[0].r[20],0);
         const e=(await set({t:3.24375})).views;
         assert(Math.abs(e[0].r[20]-.106946)<1e-5&&Math.abs(e[0].r[20]-e[1].r[20])<1e-6);
      }
      if(mode===3){
         let h=z.views[0].r.slice(7,11);
         assert.equal(2+h.indexOf(Math.max(...h)),[3,3,2,4][index]);
      }
      if(!software)for(let s of [0,.26,.414,.83,1]){await set({s});await check()}
   }
   console.log(embed?'嵌入':'普通',frames,'个状态');
 }
 if(!software){
    await go('');
    await p.mouse.move(334,306);await p.mouse.down();await p.mouse.move(413,360,{steps:6});await p.mouse.up();
    assert(Math.abs((await get()).turn)>1);
    await p.mouse.wheel(0,-180);await p.waitForFunction(()=>__foldedAnnulus.state().zoom>1);
    await p.click('#home');assert.equal((await get()).turn,0);
    await p.click('#play');await p.waitForFunction(()=>__foldedAnnulus.state().t>.03&&__foldedAnnulus.state().t<1);
    await p.click('#play');assert(!(await get()).live);
    await p.click('#layers');
    await p.locator('#coats button').nth(2).click();assert.equal((await get()).coat,2);
    for(let i=0;i<4;i++)await p.locator('#guides button').nth(i).click();
    const t=await get();
    assert(t.profile&&t.stress&&t.grid&&t.trim);
    await p.keyboard.press('Escape');await p.click('#angle');assert.equal((await get()).pose,1);
    await p.click('[data-mode="3"]');await p.waitForFunction(()=>__foldedAnnulus.ready&&__foldedAnnulus.state().mode===3);
    await p.click('#variants button:last-child');await p.waitForFunction(()=>__foldedAnnulus.ready&&__foldedAnnulus.state().index===3);
    await p.click('#ticks button:last-child');assert.equal((await get()).s,1);
    await p.keyboard.press('ArrowLeft');assert((await get()).s<1);
    await p.keyboard.press('h');assert((await get()).hidden);
    await p.touchscreen.tap(315,246);assert(!(await get()).hidden);
    await p.click('#read');assert(await p.isVisible('#notes'));
    assert(await p.isVisible('#sheets'));
    const [pd]=await Promise.all([p.waitForEvent('download'),p.click('#sheets')]);
    assert.equal(pd.suggestedFilename(),'纸环-1比1纸样.pdf');
    assert.equal(await pd.failure(),null);
    const buf=require('node:fs').readFileSync(await pd.path());
    assert(buf.equals(require('node:fs').readFileSync(path.join(__dirname,'纸环-1比1纸样.pdf'))));
    await p.keyboard.press('Escape');
    await p.click('#speed');assert.equal((await get()).speed,.5);
    // 由浏览器合成双指，不代表实机手势。
    const cdp=await p.context().newCDPSession(p);
    const touch=(type,x=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:400-x,y:320,id:0},{x:400+x,y:320,id:1}]:[]});
    await touch('touchStart',52);await touch('touchMove',84);await touch('touchEnd');
    assert((await get()).zoom>1.4);
    console.log('相机、播放、标记、键盘和合成触摸通过');
    if(layout){
       for(let [width,height] of [[320,568],[360,640],[390,844],[412,915],[568,320],[667,375],[844,390],[768,1024],[1024,768],[1280,720],[1920,1080]]){
          await p.setViewportSize({width,height});
          for(let mode=0;mode<5;mode++){
             await set({mode,index:mode===3?3:0,play:false});await check();
             if(shots)await p.screenshot({path:path.resolve('annulus-'+width+'-'+mode+'.png')});
          }
       }
    }
 }
 assert.deepEqual(errors,[]);
 console.log('无浏览器异常，合计',frames);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
