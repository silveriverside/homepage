'use strict';
// 本地 file:// 双击场景。先比较网页内嵌的三段核心代码，再用真实浏览器做输入和取帧核验。
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const home=path.join(__dirname,'index.html'),page=fs.readFileSync(home,'utf8').replaceAll('\r','');
const url=pathToFileURL(home).href;
const normalize=s=>s.trim().replace(/[ \t]+$/gm,'').replaceAll('\r','');
const src=file=>normalize(fs.readFileSync(path.join(__dirname,file),'utf8'));
assert.equal(normalize(page.split('<script id="sheet">')[1].split('</script>')[0]),src('sheet.js'));
function verify(haystack,block,from,to){
 const start=block.indexOf(from),end=block.indexOf(to,start+from.length);
 assert.ok(start>=0&&end>start&&normalize(haystack).includes(normalize(block.slice(start,end))),from);
}
verify(page,src('motion.js'),'const GAP_EPS','function compact');
verify(page,src('rest.cjs'),'const bases=','function verifyBase');
const out=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding/collar');
fs.mkdirSync(out,{recursive:true});
const errors=[],pics=[];
const classic=process.argv.includes('--software'),short=process.argv.includes('--quick');
const opt={args:[...(classic?['--use-angle=swiftshader']:['--use-angle=d3d11','--use-gl=angle','--enable-gpu','--ignore-gpu-blocklist']),'--enable-unsafe-swiftshader']};
async function setup(browser,width,height,q=''){
 const mobile=width<550;
 const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,acceptDownloads:true});
 p.setDefaultTimeout(120000);
 p.on('pageerror',e=>errors.push(String(e.stack||e)));
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_'))errors.push(m.text().slice(0,300))});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())});
 await p.goto(url+'?'+q);
 assert.deepEqual(errors,[]);
 await p.waitForFunction(()=>window.__copperCollar?.ready);
 assert.equal(await p.locator('header').isVisible(),!q.includes('embed=1'));
 return p;
}
async function check(p,name){
 const info=await p.evaluate(()=>{
    const a=__copperCollar,g=paper.getContext('webgl2');
    const side=document.querySelector('aside');
    const q=paper.getBoundingClientRect();
    return {w:q.width,h:q.height,bw:g.drawingBufferWidth,lost:g.isContextLost(),err:g.getError(),s:side.scrollWidth-side.clientWidth,d:document.body.scrollWidth-innerWidth};
 });
 assert.ok(!info.lost&&!info.err&&info.w>163&&info.bw>160&&info.h>115&&info.d<2&&info.s<2,JSON.stringify(info));
 assert.deepEqual(errors,[]);
 if(name){
    await p.screenshot({path:path.join(out,name+'.jpg'),quality:96,type:'jpeg'});
    pics.push(name);
 }
}
const testState=async(p,o)=>{
 const a=await p.evaluate(()=>({...__copperCollar.state}));
 for(let [key,b]of Object.entries(o))assert.equal(a[key],b,key+' '+a[key]+' ≠ '+b);
};
async function audit(p){
 const details=await p.evaluate(()=>{
    const api=window.__copperCollar;
    function yes(b,m){if(!b)throw Error(m)}
    const report={stops:[],strokes:0,records:0,phases:0,colors:0,discrete:0};
    for(let i=0;i<6;i++){
       api.set({mode:0,work:i,t:1,look:0,outline:false,marks:false,mat:i});
       let a=api.last;
       yes(a.values[0].k===a.d.k,'定样');
       let D=a.d;
       for(let t of [0,.25,.52,.7,.92,.999999,1]){
          const z=api.at(t),o=api.configs(z)[0];
          for(let j=0;j<3;j++)for(let k=0;k<3;k++){
             yes(Math.abs(dot(o.cam[j],o.cam[k])-(j===k?1:0))<1e-10,'镜头失去正交');
          }
          if(!t){
             const bx=mul(o.cam,point(z.P,...z.P.xy(.5,.5),0));
             yes(Math.abs(bx[0]-.5)<1e-10&&Math.abs(bx[1]-.5)<1e-10,'开头没有对齐方片');
          }
          report.strokes++;
       }
       api.set({mode:2,work:i,t:1,mat:7,detail:true});
       a=api.last;yes(a.gap<1e-8,'首触没有对齐 '+i);
       const v=a.views[0],m=ab(v).map(v.project);
       yes(Math.hypot(m[1][0]-m[0][0],m[1][1]-m[0][1])<1e-4,'首触投影差');
       report.stops.push([a.c.side,+a.gap.toExponential(1)]);
       for(let id=0;id<5;id++){
          api.set({mode:1,work:i,demo:0,duo:true,law:id,vs:(id+1)%5,t:.74},false);
          const clips=api.series();
          for(let j=0;j<=150;j++){
             const t=j/150,z=api.at(t),T=api.knots(clips);
             yes(Math.abs(api.warp(z.time,T,true)-t)<1e-11,'模型时间映射');
             for(let [l,e] of z.values.entries()){
                yes(Number.isFinite(e.k)&&Math.abs(e.k)<clips[l].bound&&e.t>=0&&e.t<=clips[l].end+1e-8,'范围');
                yes(Math.abs(e.uf+e.ul+e.df+e.dl+e.kin+e.visc-e.work)<.008*Math.max(1,clips[l].frames.at(-1)[10]),'回放能量插值');
             }
          }
          const cfg=api.configs(api.at(.74));
          yes(Math.abs(cfg[0].diam-cfg[1].diam)<.015,'比较比例差');
          report.records++;
       }
    }
    for(let d of [1,2,3]){
       api.set({mode:1,demo:d,t:1});
       const a=api.last;
       if(d===1)yes(a.values[0].k/a.d.k<.132&&api.at(.84).values[0].k/a.d.k>.718,'长短回弹');
       if(d===3)yes(a.values[0].k/a.d.k<.02&&a.values[1].k/a.d.k>.587,'阻尼差异');
    }
    for(let mat=0;mat<10;mat++){
       api.set({mode:0,demo:0,work:0,mat,look:1,t:1,stage:0,yaw:0,pitch:0});
       const g=paper.getContext('webgl2'),v=new Uint8Array(4);
       g.readPixels(Math.floor(paper.width*.51),Math.floor(paper.height*.47),1,1,g.RGBA,g.UNSIGNED_BYTE,v);
       yes(v[3]===255&&g.getError()===0,'颜色缓冲');
       report.colors++;
    }
    for(let j=0;j<3;j++)for(let h=0;h<4;h++){
       api.set({mode:3,whole:false,shot:j,period:h,t:.6,phase:0,sample:true});
       const r=api.last.a[0];
       for(let l=0;l<16;l++){
          api.state.phase=l;
          let count=0;
          for(let k of api.marksAt()){
             const u=api.at(k/.24);
             yes(Math.abs(u.time-k)<1e-9,'起拍时刻');
             count+=refGap(u.values[0].k)<=.001;
             report.discrete++;
          }
          yes(count===r.gate.marks[h][l],'逐帧间距不符');
          report.phases++;
       }
    }
    return report;
 });
 console.log(details);
}
async function interaction(p){
 const click=q=>p.locator(q).click();
 await click('[data-work="4"]');await click('[data-mat="4"]');await click('#grid');
 await testState(p,{work:4,mat:4,marks:true});
 await p.locator('#map').click({position:{x:32,y:51}});
 await testState(p,{pin:true});
 await p.locator('#seek').press('Home');
 await p.waitForFunction(()=>__copperCollar.state.t===0);
 await check(p,'blank');
 await click('#play');await p.waitForFunction(()=>__copperCollar.state.t>.06);
 await click('#play');await testState(p,{playing:false});
 const c=p.locator('#paper'),box=await c.boundingBox();
 await p.mouse.move(box.x+box.width*.35,box.y+box.height*.55);
 await p.mouse.down();await p.mouse.move(box.x+box.width*.55,box.y+box.height*.34,{steps:6});await p.mouse.up();
 await p.mouse.wheel(0,-100);
 assert.ok(await p.evaluate(()=>Math.abs(s.yaw)>12&&s.zoom>1.1));
 await click('#reset');await testState(p,{yaw:0,pitch:0,zoom:1});
 await click('#lamp');await p.mouse.move(201,192);await p.mouse.down();await p.mouse.move(276,201,{steps:3});await p.mouse.up();
 assert.ok(await p.evaluate(()=>s.light>25));
 await click('[data-work="0"]');await click('[data-look="2"]');await click('#overlay');
 await testState(p,{work:0,look:2,outline:true,t:1});
 await check(p,'profile');
 await click('#clear');await check(p);
 assert.ok(!(await p.locator('header').isVisible()));
 await click('#back');
 const download=p.waitForEvent('download');await click('#save');const dl=await download;
 assert.equal(await dl.failure(),null);assert.ok(fs.statSync(await dl.path()).size>35000);
 await click('[data-mode="1"]');await click('[data-demo="3"]');await click('#pair');
 await testState(p,{work:1,demo:3,duo:false});
 await click('#pair');
 await p.locator('#seek').press('End');
 await p.waitForTimeout(180);await check(p,'damping');
 await click('[data-demo="2"]');await click('#energy');
 await testState(p,{law:3,vs:4,energy:true});
 await p.selectOption('#law','2');await p.selectOption('#vs','1');
 await testState(p,{law:2,vs:1,demo:0});
 await p.locator('#trace').click({position:{x:143,y:80}});await p.waitForTimeout(170);
 assert.ok(await p.evaluate(()=>s.t>.25&&s.t<.6));
 await check(p,'work');
 await click('[data-mode="2"]');await click('[data-work="5"]');await click('[data-move="2"]');
 await click('#detail');
 await testState(p,{work:5,t:1,detail:true});
 await check(p,'corners');
 await click('[data-mode="3"]');await click('[data-case="2"]');
 await click('[data-phase="0"]');await click('[data-period="0"]');await click('#closest');
 assert.equal(await p.locator('#count').textContent(),'0 帧');
 await check(p,'miss');
 await click('[data-phase="2"]');assert.equal(await p.locator('#count').textContent(),'1 帧');
 await click('#next');await testState(p,{sample:true});
 await click('[data-case="1"]');await click('#whole');await click('[data-period="3"]');
 await testState(p,{shot:1,whole:true,period:3,sample:false});
 await check(p,'gap');
}
async function phone(b){
 const p=await setup(b,390,844,'paused=1');
 await check(p,'phone');
 const tap=q=>p.locator(q).tap();
 await tap('[data-work="4"]');await tap('[data-mat="8"]');
 await testState(p,{work:4,mat:8});
 const c=await p.context().newCDPSession(p);
 const send=(type,touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints});
 await send('touchStart',[{x:140,y:217,id:1},{x:255,y:212,id:2}]);
 await send('touchMove',[{x:96,y:218,id:1},{x:302,y:211,id:2}]);
 await send('touchEnd',[]);
 assert.ok(await p.evaluate(()=>s.zoom>1.3));
 await tap('#reset');await tap('[data-mode="1"]');await tap('[data-demo="2"]');
 await p.locator('aside').evaluate(q=>q.scrollTop=0);
 await check(p,'phone-pair');
 await tap('[data-mode="3"]');await tap('[data-case="1"]');await tap('[data-phase="2"]');
 for(let [w,h]of [[320,568],[360,740],[413,896],[768,1024],[844,390],[925,694]]){
    await p.setViewportSize({width:w,height:h});
    await p.waitForTimeout(100);
    await check(p,'screen-'+w);
 }
 await p.close();
}
(async()=>{
 const b=await chromium.launch(opt);
 try{
   const p=await setup(b,1280,880,'paused=1');
   await check(p,'gallery');
   if(!short){await audit(p);await check(p);await p.evaluate(()=>__copperCollar.set({mode:0,work:0,mat:0,sample:false,duo:true,demo:0,look:0,t:1})&&true);await interaction(p)}
   await p.close();
   if(!short)await phone(b);
   for(let q of short?['mode=2&work=5&t=1']:['mode=0&work=4&t=.55','mode=1&demo=3&t=1','mode=2&work=5&t=1','mode=3&shot=2&phase=1']){
      const v=await setup(b,720,544,'embed=1&paused=1&'+q);
      await check(v,'inset-'+q[5]);
      if(!short){
         await v.locator('#paper').click({position:{x:252,y:165}});await v.waitForFunction(()=>s.playing&&s.t>.002&&s.t<1);
         await v.locator('#paper').click({position:{x:252,y:165}});await testState(v,{playing:false});
      }
      await v.close();
   }
   assert.deepEqual(errors,[]);
   console.log(classic?'软件光栅':'默认图形设备',pics.length,'幅复核图，普通与嵌入均通过，无网络请求与脚本错误');
 }finally{await b.close()}
})().catch(e=>{console.error(e.stack||e);console.error(errors);process.exitCode=1});
