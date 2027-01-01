'use strict';
const {chromium}=require('playwright'),path=require('node:path'),fs=require('node:fs'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict');
const shots=process.env.FOLD_SHOTS||path.join(__dirname,'../../shots/folding/nextframe'),base=pathToFileURL(path.join(__dirname,'index.html')).href;
fs.mkdirSync(shots,{recursive:true});const errs=[];
async function page(b,w,h,query='paused'){
 const p=await b.newPage({viewport:{width:w,height:h},isMobile:w<520,hasTouch:w<520,deviceScaleFactor:1});
 p.setDefaultTimeout(100000);
 p.on('pageerror',e=>{errs.push(e.message);console.error(e)});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION')){console.error(m.text().slice(0,500));errs.push(m.text().slice(0,500))}});
 p.on('request',r=>{if(/^https?:/.test(r.url()))errs.push('尝试联网')});
 await p.goto(base+'?'+query);
 if(errs.length)throw Error(errs[0]);
 await p.waitForFunction(()=>window.__nextFrame?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__nextFrame.state());
const cfg=(p,o,pick=false)=>p.evaluate(([o,t])=>window.__nextFrame.configure(o,t),[o,pick]);

const frame=async p=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));const x=await state(p);assert.equal(x.gl,0);return x};

async function shot(p,name){
 const s=await frame(p);
 const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 assert.ok(over<=1,'横向溢出 '+over+' '+name);
 await p.screenshot({path:path.join(shots,name+'.jpg'),fullPage:true,quality:94});return s
}
async function main(){
 const b=await chromium.launch({args:process.argv.includes('--gpu')?['--enable-gpu','--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const p=await page(b,1320,836),btn=id=>p.locator('#'+id).click();
 const txt=id=>p.locator('#'+id).innerText();
 const csv=name=>fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(x=>x.split(','));
 const cohorts=csv('二十九组'),cases=csv('选择条件');
 let s=await shot(p,'intro');
 assert.deepEqual(s.source,{time:2403,line:3});
 assert.match(await txt('detail'),/0.15103/);
 await btn('ghost');await btn('style');s=await shot(p,'points');assert.ok(s.style&&s.ghost);
 await btn('next');assert.equal((await frame(p)).source.time,2404);
 await btn('play');await p.waitForFunction(()=>window.__nextFrame.state().step!==8);await btn('play');
 await btn('stopPeak');assert.equal((await frame(p)).source.time,2403);
 const stage=await p.locator('#room').boundingBox();
 await p.mouse.move(stage.x+310,stage.y+310);await p.mouse.down();await p.mouse.move(stage.x+402,stage.y+267,{steps:4});await p.mouse.up();
 assert.ok(Math.abs((await frame(p)).cam[1]-s.cam[1])>.8);
 await p.mouse.wheel(0,-185);await p.waitForFunction(()=>window.__nextFrame.state().zoom>1.1);
 await btn('home');assert.equal((await frame(p)).zoom,1);
 await btn('style');await btn('ghost');
 await btn('toGame');s=await shot(p,'game');assert.deepEqual([s.mode,s.group,s.choices,s.worst,s.source],[1,16,6,4,null]);
 const question=i=>p.locator('button[data-q="'+i+'"]').click();
 await question(0);await question(1);await shot(p,'inferred');
 assert.match(await txt('matrix'),/56.9、57.4、57.9/);assert.equal((await frame(p)).answers,2);
 assert.ok(await p.locator('[data-q="2"]').isDisabled());
 await btn('undo');assert.equal((await frame(p)).answers,1);
 await btn('hints');await btn('hints');await btn('reset');
 const practice=await p.evaluate(()=>{
   const a=window.__nextFrame,data=[];
   for(const tough of [0,1])for(let pick=1;pick<=29;pick++){
     const start=a.configure({mode:1,pick,tough});
     const q=[];
     while(a.state().choices>1){
       const {ask,source}=a.state();
       if(source!==null||q.length>12)throw Error('练习异常');
       q.push(ask);
       document.querySelector('[data-q="'+ask+'"]').click()
     }
     const end=a.state();
     if(end.answers!==q.length||end.worst||end.source!==null)throw Error('练习结束异常');
     data.push([start.worst,end.answers])
   }
   return data
 });
 for(let [i,[depth,n]]of practice.entries()){
    const r=cohorts[i%29];assert.equal(depth,+r[7]);assert.equal(n,+(i>=29?r[7]:r[8]))
 }
 await cfg(p,{mode:1,pick:16,tough:0,questions:[0,4,1]});await shot(p,'played');await btn('take');s=await shot(p,'result');assert.equal(s.choices,1);
 await btn('finish');s=await frame(p);assert.equal(s.source.time,565);
 for(const [strategy,tough,length]of [[0,0,52],[0,1,213],[1,0,27],[1,1,192]]){
    await cfg(p,{mode:2,strategy,tough,current:length-1});
    s=await shot(p,'finish-'+strategy+'-'+tough);
    assert.equal(s.count,length);assert.equal(s.source===null,!!tough);
    assert.ok((await txt('answer')).endsWith(strategy?'变为 1 种。':'变为 0 次。'));
    await btn('back');assert.equal((await state(p)).step,length-2)
 }
 const all=await p.evaluate(()=>{
    const a=window.__nextFrame,result=[];
    for(let series=0;series<96;series++){
       const s=a.configure({mode:3,series});
       const counters=Array.from(document.querySelectorAll('#counts b'),b=>+b.textContent);
       if((s.source==null)!==(counters[2]===0))throw Error('时段状态不符');
       result.push(counters)
    }
    return result
 });
 for(const [i,t]of all.entries())assert.deepEqual(t,cases[i].slice(11,14).map(Number));
 await btn('most');s=await shot(p,'most');assert.match(await txt('title'),/250/);
 await btn('equal');assert.match(await txt('title'),/无法/);
 await btn('original');s=await frame(p);assert.equal(s.series,10);
 await p.locator('#fine select').last().selectOption('0');s=await frame(p);assert.equal(s.source,null);
 await p.close();
 const q=await page(b,390,844);
 await shot(q,'phone');await q.locator('#toGame').tap();await q.locator('[data-q="0"]').tap();s=await frame(q);assert.equal(s.answers,1);
 for(let w of [320,374,520,768,930,1024]){
    await q.setViewportSize({width:w,height:729});
    for(let mode=0;mode<4;mode++){
       await cfg(q,{mode,pick:mode?1:0,tough:0,series:10});await frame(q);
       assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'溢出 '+w+' '+mode);
       if(w===320||w===930&&mode===1)await shot(q,'width-'+w+'-'+mode);
    }
 }
 await q.close();
 const r=await page(b,960,614,'embed=1&paused');
 s=await shot(r,'embedded');
 assert.ok(await r.locator('header').isHidden()&&await r.locator('aside').isHidden());
 assert.equal(s.source.time,2403);
 assert.equal(await r.evaluate(()=>document.querySelector('#gl').clientHeight),614);
 await r.close();
 const m=await page(b,320,280,'embed=1&labels&lens&mode=1&group=16');
 await shot(m,'compact');
 assert.ok(await m.evaluate(()=>document.body.scrollHeight<=innerHeight+1&&document.getElementById('reset').getBoundingClientRect().bottom<=innerHeight),'小窗底部有裁切');
 for(let i of [0,1,3,4])await m.locator('[data-q="'+i+'"]').tap();
 assert.equal((await frame(m)).choices,1);
 await m.locator('#reset').tap();assert.equal((await frame(m)).answers,0);
 await m.close();
 assert.deepEqual(errs,[]);console.log('WebGL2 本地普通与嵌入、58 次练习、4 条路径、96 个条件、窄屏与触控模拟通过。')
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
