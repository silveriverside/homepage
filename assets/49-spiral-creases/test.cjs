'use strict';
// 用法见 NOTES.md。只开浏览器，对本目录与导出结果作离线检查。
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const args=process.argv.slice(2);
const url=args.find(x=>!x.startsWith('--'))||path.join(__dirname,'index.html');
const start=/^(?:https?|file):/.test(url)?url:pathToFileURL(path.resolve(url)).href;
const soft=args.includes('--soft'),tiny=args.includes('--layout'),partial=args.includes('--partial');
const dims=[[320,568],[360,640],[375,667],[390,844],[430,932],[480,720],[568,320],[667,375],[740,360],[844,390],[915,412],[744,1133],[768,1024],[820,750],[890,600],[1024,600],[1180,690],[1366,768],[1440,900],[1920,1080]];
const errors=[];
const details={"0":"u0_15","1":"u1_13","2":"u2_14","3":"u3_13","4":"u4_14","5":"u5_14","6":"u6_18","7":"u7_12","8":"u8_15","11":"u11_19","12":"u12_19"};
const ask=async p=>p.evaluate(()=>__spiral.state());
let count=0,overlap=[],seen=new Set();
async function again(p){
 await p.waitForFunction(()=>__spiral.ready||!document.querySelector('#error').hidden,undefined,{timeout:180000});
 assert.equal(await p.locator('#error').isVisible(),false);
}
function listen(p){
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>errors.push(String(e.stack)));
 p.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
 p.on('requestfailed',q=>{if(q.failure()?.errorText!=='net::ERR_ABORTED')errors.push(q.url()+' '+q.failure()?.errorText)});
 if(start.startsWith('file:'))p.on('request',q=>{if(/^https?:/.test(q.url()))errors.push(q.url())});
}
async function open(p,q){
 await p.goto(start+'?'+new URLSearchParams({paused:1,...q}),{timeout:180000});
 await again(p);
}
async function check(p,mode,id,embed=false,layout=false){
 await again(p);
 const result=await p.evaluate(({embed,layout})=>{
   const s=__spiral.state(),canvas=document.querySelector('#view'),g=canvas.getContext('webgl2');
   const issue=[];
   const body=document.body;
   const seen=e=>e.offsetWidth&&e.offsetHeight&&getComputedStyle(e).visibility!=='hidden';
   const q=sel=>[...document.querySelectorAll(sel)].filter(seen);
   const rect=e=>e.getBoundingClientRect();
   if(layout&&!embed){
      const el=q('#page button,#hint,#title,#meter,#unit,#intro .byline,.brand,#finishes,#palette,#labels span,#read,#ribbon');
      const name=e=>e.id||e.innerText?.trim().slice(0,8)||e.getAttribute('aria-label')||e.className;
      for(let i=0;i<el.length;i++){
        const a=el[i],A=rect(a);
        if(A.x<-1||A.y<-.1||A.right>innerWidth+1||A.bottom>innerHeight+.1)issue.push([name(a),'界外']);
        for(const b of el.slice(0,i)){
           if(a.contains(b)||b.contains(a))continue;
           const B=rect(b),x=Math.min(A.right,B.right)-Math.max(A.left,B.left),y=Math.min(A.bottom,B.bottom)-Math.max(A.top,B.top);
           if(x>2&&y>2&&x*y>31)issue.push([name(a),name(b),Math.round(x),Math.round(y)]);
        }
      }
   }
   const pixel=new Uint8Array(4);
   if(!layout)g.readPixels(Math.trunc(canvas.width*.42),Math.trunc(canvas.height*.42),1,1,g.RGBA,g.UNSIGNED_BYTE,pixel);
   return {s,width:canvas.width,height:canvas.height,embedded:body.classList.contains('embed'),noUI:!seen(document.querySelector('#page')),issue,
        error:g.getError(),live:!g.isContextLost(),alpha:pixel[3]};
 },{embed,layout});
 const {s}=result;
 assert.equal(s.mode,mode);assert.equal(s.chosen,id);
 const code=mode!==1&&s.fine&&details[id]||((mode===1?'f':'d')+String(id).padStart(2,'0'));
 assert.deepEqual(s.shown,mode===2?Array(2).fill(code):mode===4?['d14',['','r14_10','r14_11','r14_4','r14_5','n14_22','n14_28','d13'][s.test]]:[code]);
 assert.ok(s.t>=0&&s.t<=3.600001);
 assert.equal(result.error,0);
 assert.ok(result.live&&result.width>0&&result.height>0);
 if(!layout)assert.equal(result.alpha,255);
 assert.equal(result.embedded,embed);assert.equal(result.noUI,embed);
 if(result.issue.length)overlap.push([p.viewportSize(),mode,result.issue]);
 count++;s.shown.forEach(k=>seen.add(k));
 assert.equal(errors.length,0,errors.slice(0,3).join('\n'));
 return s;
}
async function move(p,i,mode,t=1.65){
 await p.evaluate(async v=>__spiral.select(v.i,v.mode,{t:v.t}),{i,mode,t});await again(p);
}
async function audit(p,embed){
 await p.setViewportSize({width:862,height:617});
 await open(p,{mode:0,case:6,embed:+embed});
 console.log(await p.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl2'),k=gl.getExtension('WEBGL_debug_renderer_info');return k&&gl.getParameter(k.UNMASKED_RENDERER_WEBGL)}));
 await check(p,0,6,embed);
 if(tiny){
    await p.evaluate(()=>{
       const d=SpiralStudio.Room.prototype.draw;
       SpiralStudio.Room.prototype.draw=function(s,x,o){return d.call(this,s,x,{...o,w:18,h:18,moving:true})};
    });
    for(const m of [0,1,2,3,4]){
       const i=m===4?14:17;
       await move(p,i,m);
       for(const [width,height] of embed?[dims[0],dims[6],dims[16]]:dims){
          await p.setViewportSize({width,height});
          await p.evaluate(()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
          await check(p,m,i,embed,true);
       }
    }
 }else{
    await p.setViewportSize({width:soft?470:745,height:soft?383:540});
    for(const m of [0,1,3,2]){
       const ids=soft?[1,6,13,18,24]:Array.from({length:25},(_,i)=>i);
       for(let i of ids){
          if(partial&&i===16&&m!==1)continue;
          await move(p,i,m,[0,.64,1.2,1.65,2.12,3.6][i%6]);
          await check(p,m,i,embed);
       }
    }
    if(!soft){
       await open(p,{case:6,coarse:1,embed:+embed,t:.83});
       for(const a of Object.keys(details)){
          await move(p,Number(a),0,.83);
          const st=await check(p,0,Number(a),embed);
          assert.equal(st.fine,false);assert.equal(st.t,.83);
       }
    }
    if(!embed){
       await move(p,5,2,1.65);
       for(const a of [0,1,2]){
          await p.locator('[data-align="'+a+'"]').click();
          const st=await check(p,2,5);
          assert.equal(st.align,a);
          if(a){assert.ok(st.deviation>=0&&st.maximum>=st.deviation)}
          else assert.equal(st.deviation,undefined);
       }
    }
    for(let k=1;k<=7;k++){
       if(embed||k===1)await open(p,{mode:4,test:k,embed:+embed,t:2.1});
       else{
          await p.locator('[data-test="'+k+'"]').click();
          await p.waitForFunction(k=>__spiral.ready&&__spiral.state().test===k,k);
       }
       await check(p,4,14,embed);
    }
 }
 console.log(embed?'嵌入':'普通',count,'项');
}
async function use(p){
 await p.setViewportSize({width:1110,height:736});
 await open(p,{});
 const cam=await ask(p);
 assert.equal(cam.shown[0],'u6_18');
 for(const on of [false,true]){
    await p.locator('#light').click();
    await p.locator('#fine').click();
    const st=await check(p,0,6);
    assert.equal(st.fine,on);assert.equal(st.t,cam.t);assert.equal(st.az,cam.az);
 }
 await p.mouse.move(537,298);await p.mouse.down();await p.mouse.move(661,355,{steps:4});await p.mouse.up();
 const b=await ask(p);assert.ok(b.az!==cam.az&&b.el!==cam.el);
 await p.mouse.wheel(0,-70);await p.waitForFunction(()=>__spiral.state().zoom>1);
 await p.locator('#home').click();assert.equal((await ask(p)).zoom,1);
 await p.locator('#play').click();await p.waitForFunction(()=>__spiral.state().running&&__spiral.state().t>.01);
 await p.locator('#play').click();assert.ok(!(await ask(p)).running);
 await p.locator('#ticks button').last().click();assert.equal((await ask(p)).t,3.6);
 await p.keyboard.press('ArrowLeft');assert.ok((await ask(p)).t<3.6);
 for(let k=0;k<7;k++){await p.locator('[data-coat="'+k+'"]').click();assert.equal((await ask(p)).material,k)}
 await p.locator('#lines').click();assert.ok((await ask(p)).marks);
 await p.locator('#light').click();
 for(const id of ['#wire','#strain','#night'])await p.locator(id).click();
 const q=await ask(p);assert.ok(q.dark&&q.stress&&q.grid);
 await p.locator('#light').click();
 await p.locator('#showAll').click();
 assert.equal(await p.locator('#book button').count(),25);
 await p.locator('[data-filter="2"]').click();assert.equal(await p.locator('#book button').count(),8);
 await p.locator('#book [data-id="20"]').click();
 await check(p,0,20);
 await p.locator('#info').click();assert.equal(await p.locator('dialog').isVisible(),true);await p.keyboard.press('Escape');
 await p.locator('#clean').click();
 assert.equal(await p.locator('#page').isVisible(),false);await p.locator('#back').click();
 for(const m of [1,2,3,4,0]){
   await p.locator('[data-mode="'+m+'"]').click();
   await check(p,m,m===4?14:20);
 }
 for(const type of ['csv','obj','svg','cut','png']){
    await p.locator('#download').click();
    const [down]=await Promise.all([p.waitForEvent('download'),p.locator('[data-save="'+type+'"]').click()]);
    assert.equal(await down.failure(),null);
    const file=await down.path(),buffer=fs.readFileSync(file);
    assert.ok(buffer.length>500);
    if(type==='obj')assert.ok(buffer.toString('utf8').includes('g valley'));
    if(type==='svg')assert.ok(buffer.toString('utf8').includes('width="210mm"'));
    if(type==='png'||type==='cut')assert.equal(buffer.readUInt32BE(16),2048);
    if(args.includes('--exports'))await down.saveAs(path.resolve('export-'+type+'.'+(type==='cut'?'png':type)));
 }
 await check(p,0,20);
 console.log('手势、切换、下载与键盘通过');
}
async function finger(browser){
 const p=await browser.newPage({hasTouch:true,viewport:{width:390,height:844}});
 try{
   listen(p);await open(p,{});
   const c=await p.context().newCDPSession(p);
   const send=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints});
   const two=v=>[ {x:169-v,y:351,id:1},{x:210+v,y:385,id:2} ];
   await send('touchStart',two(4));await send('touchMove',two(29));await send('touchEnd',[]);
   await p.waitForFunction(()=>__spiral.state().zoom>1.3);
   await p.locator('#home').tap();assert.equal((await ask(p)).zoom,1);
   await p.locator('#showAll').tap();await p.locator('#book [data-id="18"]').tap();await check(p,0,18);
   await p.locator('[data-mode="4"]').tap();await check(p,4,14);
   console.log('合成触摸通过');
 }finally{await p.close()}
}
(async()=>{
 const b=await chromium.launch({args:soft?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']:['--use-angle=d3d11','--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']});
 try{
   const p=await b.newPage({acceptDownloads:true});
   listen(p);
   if(!args.includes('--controls'))for(const v of [false,true])await audit(p,v);
   if(overlap.length){
      console.log(JSON.stringify(overlap.slice(0,18)));throw Error('布局问题共 '+overlap.length+' 处');
   }
   if(!tiny&&!soft&&!args.includes('--only-scenes')){await use(p);await finger(b)}
   assert.equal(errors.length,0,errors.slice(0,3).join('\n'));
   console.log('完成',count,'状态，使用',seen.size,'个数据文件');
 }finally{await b.close()}
})().catch(e=>{console.log(e.stack);process.exitCode=1});
