'use strict';
const {chromium}=require('playwright'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const online=process.argv.includes('--live'),soft=process.argv.includes('--cpu'),quick=process.argv.includes('--quick');
const root=online?'https://silveriverside.github.io/homepage/assets/45-turning-lip/index.html':pathToFileURL(path.join(__dirname,'index.html')).href;
const out=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding/lip');
fs.mkdirSync(out,{recursive:true});
const prefix=online?'web-':soft?'soft-':'';
const problems=[];
const results=new Set();
async function shot(page,key){
 await page.screenshot({path:path.join(out,prefix+key+'.jpg'),quality:94});
}
async function open(b,width,height,query='',touch=false){
 const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1,hasTouch:touch});
 p.setDefaultTimeout(online?135000:soft?110000:45000);
 p.on('pageerror',e=>problems.push(e.message));
 p.on('console',m=>{if(m.type()==='error'||m.text().includes("INVALID_"))problems.push(m.text().slice(0,205))});
 p.on('response',r=>{if(r.status()>=400)problems.push(r.status()+' '+r.url())});
 p.on('request',r=>{if(!online&&/^https?:/.test(r.url()))problems.push('意外请求 '+r.url())});
 await p.goto(root+'?v='+Date.now()+'&'+query);
 await loaded(p);
 assert.equal(await p.isVisible('header'),!query.includes('embed=1'));
 assert.equal(await p.isVisible('footer'),!query.includes('embed=1'));
 return p;
}
async function loaded(p){
 await p.waitForFunction(()=>window.__turningLip?.ready||window.__turningLip?.state().error);
 const s=await p.evaluate(()=>window.__turningLip.state());
 assert.equal(s.error,'');assert.equal(s.gl,0);assert.ok(s.ready);assert.deepEqual(problems,[]);
 return s;
}
const crossings=Object.create(null);
for(const line of fs.readFileSync(path.join(__dirname,'出入位置.csv'),'utf8').trim().split(/\r?\n/).slice(1)){
 const [key,event,t]=line.split(',');
 (crossings[key]??=[])[event==='进入'?0:1]=+t;
}
const inspect=async p=>p.evaluate(()=>window.__turningLip.state());
async function select(p,opt={}){
 const ok=await p.evaluate(x=>window.__turningLip.set(x),opt);
 assert.ok(ok);
 const s=await loaded(p);
 for(const [i,key] of s.keys.entries())if(key){
    const v=s.labels[i],z=crossings[key];
    assert.equal(v.inside,!!z&&s.t>z[0]&&s.t<z[1],key);
    assert.ok(Number.isFinite(v.distance)&&Number.isFinite(v.force)&&v.force>=0,key);
    results.add(key);
 }
 return s;
}
async function layout(p,name){
 const issues=await p.evaluate(()=>{
    const rect=el=>el.getBoundingClientRect(),q=s=>document.querySelector(s);
    const problems=[],test=(s,checkX=true)=>{
      const e=q(s),b=rect(e);
      if(!b.width||!b.height)return;
      if(b.left<-.7||b.right>innerWidth+.7||b.top<-.8||b.bottom>innerHeight+.9)problems.push([s,b.toJSON()]);
      if(checkX&&(e.scrollWidth>e.clientWidth+2||e.scrollHeight>e.clientHeight+2))problems.push([s,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]);
    };
    for(const s of ['#play','#time','#matrix','#key','#panes','#trial','#playback','#stage .tag','#window .tag','#order','#cases'])test(s,s!=='#playback'&&s!=='#time'&&s!=='#trial'&&s!=='#matrix');
    for(const [a,b] of [['#window .tag','#viewTools'],['#clock','#progress'],['#chartR','#window .reading'],['#chartL','#anatomy .reading'],['#gridBox','#viewTools']]){
       const x=rect(q(a)),y=rect(q(b));
       if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>1)problems.push([a,b,'重叠']);
    }
    if(document.documentElement.scrollWidth>innerWidth+1)problems.push('横向滚动');
    return problems;
 });
 if(issues.length)await shot(p,'layout-'+name);
 assert.deepEqual(issues,[],name+' '+JSON.stringify(issues));
}
async function control(p){
 const button=async s=>{await p.click(s);return loaded(p)};
 const s=await inspect(p);
 assert.equal(s.t,50);assert.equal(s.kind,1);assert.equal(s.route,'A');
 assert.ok(Math.abs(s.labels[1].distance-.00461287)<.000003);
 assert.ok(Math.abs(s.labels[1].force-.004667)<.000004);
 await layout(p,'start');await shot(p,'start');
 await button('#offCut');assert.equal((await button('#net')).wire,true);
 await p.click('#finish');assert.equal((await button('#finishMenu button[data-mat="6"]')).mat,6);
 await p.click('#sun');await p.focus('#degree');await p.keyboard.press('ArrowRight');
 assert.equal((await inspect(p)).light,104);
 const g=await p.locator('#gl').boundingBox();
 for(const part of [.31,.78]){
   const x=g.width*part,y=g.y+g.height*.52;
   await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+48,y+18,{steps:3});await p.mouse.up();
   await p.mouse.wheel(0,-80);
 }
 await p.waitForFunction(()=>window.__turningLip.state().micro>1.32);
 const after=await loaded(p);
 assert.ok(after.yaw!==s.yaw&&after.dx!==s.dx&&after.zoom>1&&after.cut===false);
 await shot(p,'angle');assert.equal((await button('#orient')).wire,false);
 await button('#onCut');assert.ok((await button('[data-kind="0"]')).labels[1].inside);
 assert.equal((await button('[data-r="B"]')).route,'B');
 await p.click('#gates [data-t="22"]');await p.waitForFunction(()=>window.__turningLip.state().t===22);
 assert.ok((await button('#panes [data-mode="1"]')).labels[0].inside);
 await p.selectOption('#trial','8');assert.equal((await loaded(p)).trial,8);
 await p.click('#gates [data-t="50"]');await p.waitForFunction(()=>window.__turningLip.state().t===50);
 await p.selectOption('#trial','20');await loaded(p);assert.equal((await button('#next')).t,50.25);
 assert.equal((await button('#prev')).t,50);
 await p.click('#chartR',{position:{x:20,y:12}});assert.ok((await inspect(p)).t<20);
 await p.click('#rate');assert.equal((await inspect(p)).speed,2);await p.click('#rate');assert.equal((await inspect(p)).speed,.25);
 await p.click('#play');await p.waitForFunction(()=>window.__turningLip.state().playing);
 const moment=(await inspect(p)).t;
 await p.waitForFunction(x=>window.__turningLip.state().t>x+.2,moment);
 await p.click('#play');assert.equal((await inspect(p)).playing,false);
 await p.click('#notes');assert.ok(await p.isVisible('#how'));await p.keyboard.press('Escape');
 await button('button[data-mode="2"]');
 assert.equal(await p.locator('#matrix button').count(),16);
 assert.equal(await p.locator('#matrix [data-hit="1"]').count(),3);
 assert.equal((await button('#matrix [data-src="26"][data-receiver="34"]')).keys[0],'linear-26-34-B-2');
 await p.focus('#gl');await p.keyboard.press('End');assert.equal((await loaded(p)).t,72);
 await p.keyboard.press('Home');assert.equal((await inspect(p)).t,0);
 await p.keyboard.press('.');assert.equal((await inspect(p)).t,.5);
 await select(p,{mode:0,route:'A',kind:1,mat:0,speed:1,t:50,trial:0,source:26,receiver:28});
}
async function traverse(p){
 assert.equal(Object.keys(crossings).length,16);
 const rounds=[26,28,34,42];
 for(const route of 'AB'){
   for(let kind=0;kind<3;kind++)await select(p,{route,kind,mode:0,t:50});
   for(let trial=0;trial<21;trial++){
     const s=await select(p,{route,trial,mode:1,t:50});
     for(const [side,key] of s.keys.entries()){
       if(!crossings[key])continue;
       const [a,b]=crossings[key];
       for(const t of [a-.001,a+.001,b-.001,b+.001]){
          const val=await p.evaluate(({t,side})=>{window.__turningLip.seek(t);return window.__turningLip.state().labels[side].inside},{t,side});
          assert.equal(val,t>a&&t<b,key+' '+t);
       }
     }
   }
   for(const source of rounds)for(const receiver of rounds)await select(p,{route,mode:2,source,receiver,t:50});
 }
 assert.equal(results.size,72);
 for(const k of Object.keys(crossings))assert.ok(results.has(k));
 for(let mat=0;mat<8;mat++)await select(p,{mat,mode:0,kind:1,route:'A',t:72});
 const race=await p.evaluate(async()=>{
   const f=window.__turningLip;
   return Promise.all([f.set({mode:0,kind:0}),f.set({mode:1,trial:10}),f.set({mode:2,route:'B',source:26,receiver:28})]);
 });
 assert.deepEqual(race,[false,false,true]);assert.equal((await loaded(p)).keys[0],'linear-26-28-B-2');
}
async function sizes(p,sizes){
 for(const [width,height] of sizes){
    await p.setViewportSize({width,height});
    for(const mode of [0,1,2]){
       await select(p,{mode,kind:1,trial:14,route:'A',t:50,mat:0,source:26,receiver:28});
       const name=width+'x'+height+'-'+mode;
       await layout(p,name);if(mode!==0||width<680)await shot(p,name);
    }
 }
}
(async()=>{
 const b=await chromium.launch({args:['--use-angle='+(soft?'swiftshader':'d3d11'),'--enable-unsafe-swiftshader','--enable-gpu','--enable-webgl','--ignore-gpu-blocklist']});
 try{
    let p=await open(b,1400,870,'t=50&paused=1');
    console.log('启动',online?'线上':'文件', (await inspect(p)).cpu?'软件渲染':'硬件渲染');
    await control(p);
    if(!quick)await traverse(p);
    await sizes(p,quick?[[980,682]]:[[1440,906],[1024,700],[730,574],[692,500]]);
    await p.close();
    p=await open(b,390,844,'r=B&mode=1&case=3&t=21',true);
    assert.equal((await inspect(p)).trial,3);
    await p.tap('#order [data-r="A"]');assert.equal((await loaded(p)).route,'A');
    await sizes(p,quick?[[390,844]]:[[390,844],[320,568],[414,706],[520,620],[844,390],[667,375],[568,320],[510,320]]);
    await p.close();
    p=await open(b,702,453,'embed=1&mode=2&source=26&receiver=34&t=50');
    assert.equal((await inspect(p)).keys[0],'linear-26-34-A-2');
    await sizes(p,quick?[[368,303]]:[[702,453],[412,605],[328,306],[368,303],[570,306]]);
    await p.close();
    if(!quick){
      p=await open(b,1124,780,'');
      await p.waitForFunction(()=>{const s=window.__turningLip.state();return s.playing&&s.t>.5});
      await p.evaluate(()=>window.__turningLip.stop());await p.emulateMedia({reducedMotion:'reduce'});
      await p.reload();await loaded(p);await p.waitForTimeout(2800);
      assert.equal((await inspect(p)).playing,false);
      await p.close();
    }
    assert.deepEqual(problems,[]);
    console.log('通过',results.size,'条路径，页面与嵌入模式均无报错');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
