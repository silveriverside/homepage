'use strict';
// Playwright 离线检查。交互页自身不依赖任何脚本包。
const {chromium}=require("playwright");
const path=require('node:path'),fs=require("node:fs");
const {pathToFileURL}=require("node:url");
const output=path.resolve(__dirname,'../../shots/folding/crease');
fs.mkdirSync(output,{recursive:true});
const url=pathToFileURL(path.resolve(__dirname,'index.html')).href;
const check=(ok,s)=>{if(!ok)throw Error(s)};
const st=p=>p.evaluate(()=>__oneCrease.state());
const shot=(p,name)=>p.screenshot({path:output+'/'+name+'.jpg',quality:95,type:'jpeg'});
const set=(p,o)=>p.evaluate(o=>__oneCrease.set(o),o);
const click=(p,sel)=>p.locator(sel).first().click({timeout:5000});
async function test(){
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--enable-unsafe-swiftshader']});
 const errors=[],requests=[],failed=[];
 function watch(p){
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
    p.on('request',r=>{if(/^https?:/i.test(r.url()))requests.push(r.url())});
    p.on('requestfailed',r=>failed.push(r.failure()));
 }
 try{
 const p=await b.newPage({viewport:{width:1312,height:816},offline:true,acceptDownloads:true});watch(p);
 await p.goto(url+'?paused=1');

 const sel=(k,i)=>'[data-go="'+k+'"]'+(i==null?'':'[data-v="'+i+'"]');
 const fire=(k,i)=>click(p,sel(k,i));
 const checkNow=async(label)=>{
   await p.waitForTimeout(82);
   let o=await st(p);
   check(o.gl===0&&!o.error,'渲染 '+label+' '+JSON.stringify(o));
   return o;
 };
 for(let i=0;i<6;i++){
    await fire('item',i);
    let v=await checkNow('纸雕 '+i);
    check(v.item===i&&v.mode===0,'gallery');
 }
 await fire('item',0);await fire('play');await p.waitForTimeout(450);
 let z=await checkNow('开始');check(z.playing&&z.t>0&&z.t<.65,'start');
 await fire('play');check(!(await st(p)).playing,'pause');
 for(let i of [0,1,3,4,5]){
   await fire('beat',i);
   let v=await checkNow('分步 '+i);
   check(Math.abs(v.t-[0,.175,.315,.45,.72,1][i])<1e-5,'跳步');
   if(i===1)check(Math.abs(v.angles[0][2]+30)<1e-5,'直折');
 }
 await fire('path','direct');await p.waitForTimeout(260);
 check((await st(p)).path==='direct','direct');await fire('beat',3);
 await fire('steps');await fire('jump','0.45');
 z=await checkNow('弹窗跳步');check(z.t===.45&&z.labels&&z.path==='tip','step dialog');
 await fire('labels');await fire('item',2);
 for(let i of [0,1,3,4,2,0]){await fire('marks',i);check((await st(p)).marks===i,'marks')}
 await fire('side');await p.waitForTimeout(835);z=await checkNow('侧看');
 check(Math.abs(z.yaw-76)<.03,'侧看');
 await fire('back');await p.waitForTimeout(835);check(Math.abs((await st(p)).yaw-180)<.02,'背面');
 await fire('home');await p.waitForTimeout(860);z=await st(p);
 check(Math.abs(z.yaw%360)<.1||Math.abs(z.yaw%360)>359.9,'复位');
 await fire('orbits');await p.waitForTimeout(380);check(Math.abs((await st(p)).yaw-z.yaw)>2,'环视');await fire('orbits');
 let r=await p.locator('#bar').boundingBox();
 await p.mouse.move(r.x+.23*r.width,r.y+12);await p.mouse.down();await p.mouse.move(r.x+.554*r.width,r.y+10,{steps:5});await p.mouse.up();
 z=await st(p);check(z.t>.53&&z.t<.57,'轨道');
 await p.mouse.move(391,301);await p.mouse.down();await p.mouse.move(525,256,{steps:5});await p.mouse.up();await p.mouse.wheel(0,-180);
 await p.waitForTimeout(230);
 let u=await checkNow('拖动缩放');check(u.zoom>1&&Math.abs(u.yaw-z.yaw)>30&&u.pitch<0,'相机');
 await fire('hide');check(!await p.locator('header').isVisible(),'只看纸面');await p.keyboard.press('h');check(await p.locator('header').isVisible(),'还原');
 await fire('beat',5);await fire('studio');
 for(let i of [13,12,11,10,9,8,0,1,2,3,4,5,6,7]){
    await click(p,'#panel '+sel('mat',i));let s=await checkNow('材料 '+i);
    check(s.mat===i,'表面切换')
 }
 await fire('lights',5);await fire('stage',4);await p.locator('#light').focus();await p.keyboard.press('ArrowRight');
 await p.waitForTimeout(350);z=await checkNow('灯位');check(z.light===1,'light');
 await shot(p,'lamp-side');await fire('finishReset');await fire('close');
 z=await st(p);check(z.mat===8&&z.lights===3&&z.light===0,'reset mats');
 let [dl]=await Promise.all([p.waitForEvent('download',{timeout:10000}),fire('save')]);
 await dl.saveAs(output+'/export.png');
 check(fs.statSync(output+'/export.png').size>8000,'PNG');
 await fire('item',0);await fire('releaseL');z=await checkNow('左件松手');
 check(z.mode===3&&!z.paired&&z.dropId===4,'左件');
 await fire('mode',0);await fire('tr/drop');z=await checkNow('右件松手');
 check(z.mode===3&&!z.paired&&z.dropId===3,'右件');
 console.log('六组作品、动作、十四种表面、相机、导出与跳转通过');
 await fire('mode',1);
 for(let i=0;i<7;i++){
   await fire('test',i);let a=await checkNow('轮廓 '+i);
   check(a.trace&&a.test===i&&a.t===1,'叠线');
   if(i===0||i===2)await shot(p,'match'+i);
   await fire('flat');a=await checkNow('纸样 '+i);check(a.t===0&&!a.trace,'展开');
   if(i===0)await shot(p,'cuts');
 }
 await fire('mode',2);
 for(let i=8;i<18;i++){
   await fire('entry',i);let a=await checkNow('扇区 '+i);
   check(a.ids[0]===i&&a.ids[1]!==i&&Math.abs(a.angles[0][1]-90)<1e-5,'双件比较');
 }
 await fire('duo');check((await st(p)).ids.length===1,'单独');
 await fire('core',80);await fire('core',320);check((await st(p)).core===320,'核心');
 await fire('mode',3);
 z=await checkNow('同角松手');check(z.drops.length===2&&z.drops[0].turn.value< -1.49&&z.drops[1].turn.value>1.63,'松手');
 await fire('swap',1);z=await checkNow('能量匹配');
 console.log('同能',JSON.stringify(z.drops));
 check(Math.abs(z.drops[0].E0-z.drops[1].E0)<2e-12&&Math.abs(z.drops[1].turn.value-.311)<.004,'同能');
 await fire('turn',1);z=await checkNow('首次回转');check(Math.abs(z.theta-z.drops[1].turn.t)<.0001,'首转');
 await fire('swap',2);z=await checkNow('互换面能');check(z.drops[0].turn.value>0&&z.drops[1].turn.value<0,'换面能');
 await fire('resetDrop');
 for(let name of ['drag','rest']){
   let input=p.locator('#'+name);
   await input.focus();await p.keyboard.press('End');
   z=await st(p);check(z[name]===(name==='drag'?3.2:44),'参数上限');
   await p.keyboard.press('Home');z=await st(p);check(z[name]===(name==='drag'?.6:0),'参数下限')
 }
 await fire('resetDrop');await fire('focus');
 z=await checkNow('完整时间');check(!z.focus&&z.theta===0,'完整时程');
 await fire('play');await p.waitForTimeout(540);z=await st(p);check(z.playing&&z.theta>0,'松手动了');
 await fire('play');await fire('beat',4);z=await st(p);check(!z.playing&&z.theta===6,'松手停住');
 let box=await p.locator('#track').boundingBox();
 await p.mouse.move(box.x+52,box.y+33);await p.mouse.down();await p.mouse.move(box.x+box.width*.684,box.y+87,{steps:7});await p.mouse.up();
 z=await st(p);check(z.theta>3.1&&z.theta<4.6,'拖图定位 '+z.theta);
 let [csv]=await Promise.all([p.waitForEvent('download',{timeout:10000}),fire('csv')]);
 await csv.saveAs(output+'/release.csv');
 let cells=fs.readFileSync(output+'/release.csv','utf8').trim().split(/\r?\n/);check(cells.length===963&&!cells.join('').includes('NaN'),'时间表');
 await fire('paired',0);
 for(let id of [0,1,2,3,4,5,6,7,16,17]){
    await fire('dropId',id);
    for(let j of [1,3,2,0]){
       await fire('law',j);let a=await checkNow('松手 '+j);check(a.drops.length===1&&a.ids[0]===id,'单件释放');
    }
 }
 console.log('全部轮廓与弯法、松手切换与回放导出通过');
 await fire('mode',4);await fire('cut',1);
 let stage=await p.locator('#touch').boundingBox();await p.mouse.click(stage.width*.56,stage.y+.57*stage.height);
 z=await checkNow('改中心');check(z.cx!==657&&z.cy!==473&&z.cut===1,'改中心');
 await fire('gaps');await shot(p,'exit');
 await fire('cut',2);await fire('play');await p.waitForTimeout(400);
 z=await st(p);check(z.playing&&z.t<.8&&z.cx>878,'放宽');
 await fire('proof');await fire('close');await fire('help');await p.keyboard.press('Escape');
 await fire('files');
 let href=await p.locator('#dlgBody a').evaluateAll(els=>els.map(n=>n.getAttribute('href')));
 check(href.filter(x=>!x.startsWith('http')).every(f=>fs.existsSync(path.resolve(__dirname,'./',f))),'文件链接');
 await p.keyboard.press('Escape');await p.keyboard.press('1');check((await st(p)).mode===0,'快捷键');
 await p.goto(url+'?embed=1&paused=1&mode=1');
 check(!await p.locator('header').isVisible()&&!await p.locator('aside').isVisible(),'嵌入');
 await click(p,'#touch');await p.waitForTimeout(300);
 z=await checkNow('嵌入点击');check(z.playing&&z.t>0&&z.t<1,'嵌入回放');await click(p,'#touch');
 for(let i=0;i<5;i++){
   await set(p,{mode:i});z=await checkNow('嵌入切换');check(z.mode===i&&z.embed,'嵌入页');
 }
 await p.close();
 const mob=await b.newPage({viewport:{width:390,height:844},isMobile:true,deviceScaleFactor:2,hasTouch:true,offline:true});watch(mob);
 const tap=(k,i)=>mob.tap(sel(k,i),{timeout:6000});
 await mob.goto(url+'?paused=1');
 await tap('item',1);await tap('play');await mob.waitForTimeout(350);let s=await st(mob);check(s.item===1&&s.playing&&s.t>0,'窄屏播放');
 await tap('play');
 const cdp=await mob.context().newCDPSession(mob);
 const gesture=(type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 await gesture('touchStart',[[120,260]]);await gesture('touchMove',[[167,224]]);await gesture('touchEnd');
 await gesture('touchStart',[[140,286],[235,286]]);await gesture('touchMove',[[98,286],[269,286]]);await gesture('touchEnd');
 await mob.waitForTimeout(300);
 s=await st(mob);console.log('模拟触控',s.yaw,s.pitch,s.zoom);
 check(s.zoom>1.55&&Math.abs(s.yaw)>13,'触摸相机');
 await tap('home');await mob.waitForTimeout(800);await tap('studio');await mob.tap('#panel '+sel('mat',6));await mob.waitForTimeout(450);
 await shot(mob,'mobile-meteor');await tap('close');
 await tap('mode',1);await tap('test',1);await shot(mob,'mobile-match');await tap('flat');s=await st(mob);check(s.t===0,'移动展开');
 await tap('mode',2);await tap('entry',9);await tap('core',80);s=await st(mob);check(s.core===80&&s.ids[0]===9,'弯曲范围');
 await tap('mode',3);await tap('swap',1);await tap('turn',0);await mob.waitForTimeout(250);
 s=await st(mob);check(s.drops[0].turn.value<0&&s.drops[1].turn.value>0,'放大');
 await shot(mob,'mobile-drop');
 await tap('mode',4);await tap('cut',1);await mob.touchscreen.tap(153,226);s=await st(mob);check(s.cx!==657&&s.cy!==473,'试折中心');
 await mob.goto(url+'?embed=1&paused=1');
 await mob.touchscreen.tap(175,387);await mob.waitForTimeout(460);check((await st(mob)).playing,'嵌入触摸');
 await mob.touchscreen.tap(200,397);
 await mob.close();
 const q=await b.newPage({offline:true});watch(q);
 await q.goto(url+'?paused=1');
 const report=[];
 for(let [width,height]of [[320,568],[360,680],[390,844],[430,932],[474,684],[568,320],[667,375],[736,414],[844,390],[768,1024],[820,1180],[912,770],[980,654],[1280,720],[1440,910]]){
   await q.setViewportSize({width,height});
   for(let k of [0,1,2,3,4]){
      await set(q,{mode:k});
      let issues=await q.evaluate(()=>{
        let err=[],B=s=>document.querySelector(s).getBoundingClientRect();
        for(let sel of ['header','main','#transport','aside','#stage']){let e=document.querySelector(sel);if(e.scrollWidth-e.clientWidth>2)err.push(sel+'宽'+(e.scrollWidth-e.clientWidth))}
        const rects=['#topbar','#tabs','#brand','#camera','#buttons','#guide','#tape','#transport'].map(s=>[s,B(s)]);
        for(let [j,[a,A]]of rects.entries()){
           if(!A.width)continue;
           for(let [b,C]of rects.slice(j+1)){
             if(!C.width)continue;
             if(Math.min(A.right,C.right)>Math.max(A.left,C.left)+3&&Math.min(A.bottom,C.bottom)>Math.max(A.top,C.top)+3)err.push(a+'盖住'+b)
           }
        }
        if(B('#paper').height<124||B('#paper').width<202)err.push('纸面过小');
        let s=__oneCrease.state();if(s.gl||s.error)err.push('webgl');
        return err;
      });
      if(issues.length)report.push([width,height,k,...issues]);
    }
 }
 console.log('七十五个布局',JSON.stringify(report));check(report.length===0,'适应屏幕');
 await q.close();
 console.log('异常',errors,requests,failed);check(!errors.length&&!requests.length&&!failed.length,'浏览器或离线请求');
 }finally{await b.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1});
