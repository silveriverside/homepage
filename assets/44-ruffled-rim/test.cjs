'use strict';
const assert=require('node:assert/strict'), path=require('node:path'), fs=require('node:fs');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const shot=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding/rim');
fs.mkdirSync(shot,{recursive:true});
const live=process.argv.includes('--live'),cpu=process.argv.includes('--cpu'),brief=process.argv.includes('--brief');
const base=live?'https://silveriverside.github.io/homepage/assets/44-ruffled-rim/index.html':pathToFileURL(path.join(__dirname,'index.html')).href;
const errors=[];
const args=cpu?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--enable-webgl'];
const shots=cpu?'soft-':live?'live-':'';
const state=p=>p.evaluate(()=>window.__ruffledRim.state());
async function ready(p,j=null,m=null){
 await p.waitForFunction(([j,m])=>{
    const r=window.__ruffledRim,z=r?.state();
    if(z?.error)throw Error(z.error);
    return r?.ready&&(j===null||z.j===j)&&(m===null||z.mode===m);
 },[j,m],{timeout:150000});
 const s=await state(p);
 assert.equal(s.gl,0);assert.equal(s.error,'');
 return s
}
async function page(b,w,h,q=''){
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<=500,hasTouch:w<=500,deviceScaleFactor:1});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||/GL_INVALID|CONTEXT_LOST_WEBGL/.test(m.text()))errors.push(m.text().slice(0,200))});
 p.on('response',r=>{if(r.status()>=400)errors.push('资源错误 '+r.status()+' '+r.url())});
 p.on('request',r=>{
    if(!live&&/^https?:/.test(r.url()))errors.push('离线时发出网络请求 '+r.url());
    if(live&&/^https?:/.test(r.url())&&!r.url().startsWith(base.slice(0,base.lastIndexOf('/'))))errors.push('站外资源 '+r.url())
 });
 p.setDefaultTimeout(160000);
 const r=await p.goto(base+'?paused=1&'+q+(live?'&v='+Date.now():''),{timeout:150000});
 if(live)assert.equal(r.status(),200);
 const s=await ready(p);
 const em=q.includes('embed=1');
 assert.equal(await p.locator('header.strip').isVisible(),!em);
 assert.equal(await p.locator('#transport').isVisible(),!em);
 assert.equal(await p.evaluate(()=>document.querySelectorAll('canvas').length),1);
 assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
 console.log(w,h,s.quality,em?'嵌入':'单页',s.j,s.mode,s.t);
 return p
}
async function save(p,name){
 const s=await state(p);assert.equal(s.gl,0);
 await p.screenshot({type:'jpeg',quality:92,path:path.join(shot,shots+name+'.jpg'),timeout:150000})
}
async function instrument(p){
 return p.evaluate(()=>{
   const r=__ruffledRim,m=r.entry,a=r.pose;
   const g=document.querySelector('canvas').getContext('webgl2');
   const w=g.drawingBufferWidth,h=g.drawingBufferHeight;
   const x=Math.floor(w*.25),y=Math.floor(h*.30),W=Math.floor(w*.5),H=Math.floor(h*.40);
   const u=new Uint8Array(W*H*4);
   g.readPixels(x,y,W,H,g.RGBA,g.UNSIGNED_BYTE,u);
   let min=255,max=0,mean=0;
   for(let i=0;i<u.length;i+=192){const v=u[i];min=Math.min(min,v);max=Math.max(max,v);mean+=v}
   return {error:g.getError(),lost:g.isContextLost(),range:max-min,mean,frames:a.frames.length,id:m.id,
      length:m.count,steps:m.X[a.frames[0].idx].length}
 })
}
async function set(p,opt){
 const s=await p.evaluate(o=>__ruffledRim.set({paused:true,...o}),opt);
 assert.equal(s.gl,0);assert.ok(s.ready,s.error);return s
}
async function check(h){
 const v=await instrument(h);
 assert.ok(!v.lost&&v.error===0&&v.range>15,JSON.stringify(v));assert.equal(v.length,3571)
}
async function desktop(b){
 const p=await page(b,1376,866);
 await save(p,'front');await check(p);
 await p.locator('#play').click();
 await p.waitForFunction(()=>__ruffledRim.state().t>.3&&__ruffledRim.state().t<55);
 await p.locator('#play').click();assert.ok((await state(p)).paused);
 await p.locator('[data-t="22"]').click();assert.equal((await state(p)).t,22);
 await p.locator('[data-key="swap"]').click();assert.equal((await ready(p)).route,1);
 await p.locator('[data-key="forces"]').click();
 assert.ok((await state(p)).forces);await save(p,'forces');
 await p.locator('[data-key="area"]').click();
 assert.ok((await state(p)).paint&&!(await state(p)).forces);
 await p.locator('[data-t="44"]').click();await save(p,'area');
 await p.locator('[data-id="3"]').click();await ready(p,3);
 await p.locator('[data-mat="2"]').click();
 assert.equal((await state(p)).mat,2);
 await p.locator('[data-t="72"]').click();
 await p.mouse.move(674,373);await p.mouse.down();await p.mouse.move(821,466,{steps:6});await p.mouse.up();
 const drag=await state(p);assert.ok(drag.yaw<-40&&drag.elev>55);
 await p.mouse.wheel(0,-150);
 await p.waitForFunction(()=>__ruffledRim.state().zoom>1);
 await p.locator('#home').click();assert.equal((await state(p)).yaw,0);
 await p.locator('#turn').click();await p.waitForFunction(()=>__ruffledRim.state().elev<-32);
 await save(p,'back');
 const old=(await state(p)).lamp;
 await p.locator('#lamp').click();assert.notEqual((await state(p)).lamp,old);
 await p.locator('#dark').click();assert.ok((await state(p)).dark);
 await p.locator('#about').click();assert.ok(await p.locator('#reader').isVisible());await save(p,'notes');
 await p.keyboard.press('Escape');assert.ok(!(await p.locator('#reader').isVisible()));
 await p.locator('[data-mat="0"]').click();
 await p.locator('[data-mode="1"]').click();
 await ready(p,3,1);assert.equal((await instrument(p)).frames,2);
 await save(p,'pair');await p.locator('[data-key="delta"]').click();assert.ok(!(await state(p)).delta);
 await p.locator('[data-mode="2"]').click();await ready(p,3,2);await p.locator('[data-t="72"]').click();
 await p.locator('[data-key="bend"]').click();assert.equal((await ready(p)).case,4);
 await p.locator('#base').click();assert.equal((await ready(p)).case,5);
 await save(p,'swap');
 await p.locator('[data-mode="3"]').click();await ready(p,3,3);
 assert.equal(await p.locator('#guide path').count(),2);
 await p.locator('[data-key="ref"]').click();assert.equal((await state(p)).ref,false);
 await p.locator('[data-key="ref"]').click();await save(p,'photo');
 if(!brief){
    const all=new Set();
    for(let mat=0;mat<8;mat++){
       await set(p,{mode:0,j:1,route:1,t:72,mat,yaw:-14,elev:28,forces:false,paint:false,zoom:1,delta:true});
       const a=await instrument(p);all.add(a.mean);await save(p,'m'+mat)
    }
    assert.equal(all.size,8,'材质输出没有全部改变');
    for(let j=0;j<5;j++){
       await set(p,{j,mode:0,t:72,mat:0,route:0,dark:false,yaw:0,zoom:1,elev:[19,23.5,27,32,63][j]});
       await check(p);await save(p,'front'+j);
       for(let mode of [1,2,3]){
          const q=await set(p,{mode,t:mode===1?19:72,case:1,j,route:0});
          await check(p);
          const a=await instrument(p);
          assert.equal(a.steps,mode===2?45:145);
          assert.equal(a.frames,mode===3?1:2)
       }
       await set(p,{mode:2,case:3,t:50});
       const diff=await p.evaluate(()=>{const [a,b]=__ruffledRim.pose.frames;return a.position.some((x,k)=>b.position[k]!==x)});
       assert.ok(!diff,'共同起点没有重合')
    }
 }
 await p.close()
}
async function small(b){
 const p=await page(b,390,844,'form=0');
 await check(p);await save(p,'small');
 await p.tap('[data-id="4"]');await ready(p,4);await p.tap('[data-mode="1"]');await ready(p,4,1);
 await save(p,'small-pair');
 await p.tap('[data-mode="2"]');await ready(p,4,2);
 await p.tap('[data-t="72"]');await p.tap('[data-key="stretch"]');
 assert.equal((await ready(p)).case,2);await save(p,'small-hold');
 await p.tap('[data-mode="3"]');await ready(p,4,3);await save(p,'small-ink');
 for(const [i,[width,height]] of [[360,640],[844,390],[720,536],[320,566]].entries()){
   await p.setViewportSize({width,height});
   await set(p,{mode:i%2?2:0,t:72,case:1,elev:47});
   const v=await p.evaluate(()=>{
      const ids=['#studies button','#shapes button','#metals button','#choose button','#tools button','#play','#speed','#time'];
      return ids.flatMap(id=>Array.from(document.querySelectorAll(id),e=>{
        const r=e.getBoundingClientRect(),q=document.elementFromPoint(r.left+r.width*.5,r.top+r.height*.5);
        return !r.width||q===e||e.contains(q)?null:[id,e.innerText.slice(0,16),r.toJSON(),q?.id]
      }).filter(Boolean))
   });
   if((await state(p)).stacked){
      const works=await p.evaluate(()=>{
        const a=document.getElementById('studybar').getBoundingClientRect(), b=document.getElementById('tagL').getBoundingClientRect();
        return a.right<=b.left||a.left>=b.right||a.bottom<=b.top
      });
      assert.ok(works,'顶部对照说明叠放')
   }
   await save(p,'layout'+i);assert.equal(v.length,0,JSON.stringify(v))
 }
 await p.close()
}
async function embedded(b){
 const p=await page(b,412,605,'embed=1&form=1&mode=1&t=20');
 await check(p);await save(p,'embed');
 await p.tap('#metal',{position:{x:172,y:183}});
 await p.waitForFunction(()=>!__ruffledRim.state().paused&&__ruffledRim.state().t>20);
 await p.tap('#metal',{position:{x:169,y:183}});
 assert.ok((await state(p)).paused);
 for(const mode of [0,2,3]){
    await set(p,{mode,t:mode===2?63:72});await check(p);
 }
 await p.close()
}
(async()=>{
 const b=await chromium.launch({args});
 try{
   if(!cpu)await desktop(b);
   else{const p=await page(b,784,628,'form=4&mode=0');
    await save(p,'front');await check(p);await set(p,{mode:1,t:32,j:3});await check(p);await p.close()}
   await embedded(b);if(!cpu&&!brief)await small(b);
   assert.deepEqual(errors,[]);console.log('网页、嵌入和交互检查通过')
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,550),e.stack?.split('\n').slice(1,3).join(' '),errors.slice(0,3));process.exitCode=1})
