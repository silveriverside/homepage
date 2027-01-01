'use strict';
const {chromium}=require('playwright'),{join}=require('node:path'),{pathToFileURL}=require('node:url');
const fs=require('node:fs'),assert=require('node:assert/strict');
const base=pathToFileURL(join(__dirname,'index.html')).href,shots=process.env.FOLD_SHOTS||join(__dirname,'../../shots/folding');
fs.mkdirSync(shots,{recursive:true});
const errors=[],network=[];
function near(a,b,tol=1e-6){assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)}
async function open(b,width,height,q,touch=false){
 const p=await b.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text())});
 p.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)});p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
 p.setDefaultTimeout(100000);
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__curvedPleats?.ready);
 return p;
}
async function read(p){
 const s=await p.evaluate(()=>window.__curvedPleats.state());
 assert.equal(s.gl,0);assert.equal(s.ready,true);assert.ok(s.t<=s.limit+1e-8&&s.t>=-4);
 for(const [i,r]of s.samples.entries()){
   assert.ok(Number.isFinite(r.q)&&Math.abs(r.percent)<=1.0000001);
   assert.ok(Math.abs(r.gap)<1e-6);assert.ok(r.M>0);
   if(!s.solo||s.solo===i+1)assert.equal(r.triangles,(r.crests+1)*384*2);
 }
 return s;
}
async function shot(p,id,fullPage=false){
 await p.evaluate(()=>new Promise(fn=>requestAnimationFrame(()=>requestAnimationFrame(fn))));
 const d=await p.evaluate(()=>({
   body:document.documentElement.scrollWidth-innerWidth,aside:document.querySelector('aside').scrollWidth-document.querySelector('aside').clientWidth,
   view:stage.clientHeight,dlg:document.getElementById('dialog').scrollWidth-document.getElementById('dialog').clientWidth,
   imgs:[...document.images].every(i=>i.complete&&i.naturalWidth)
 }));
 console.log(id,d.body,d.aside,d.view,d.dlg,d.imgs);
 await p.screenshot({path:join(shots,'curves-'+id+'.jpg'),quality:92,fullPage});
 assert.equal(d.body,0);assert.ok(d.aside<=1);assert.ok(d.view>100);assert.equal(d.dlg,0);assert.equal(d.imgs,true);
 return read(p);
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
  const p=await open(b,1440,900,'paused');
  const cmd=(key,arg)=>p.evaluate(([k,a])=>window.__curvedPleats[k](a),[key,arg]);
  const ctrl=id=>p.locator('#'+id).click(),tap=(id,index)=>p.locator('#'+id+' button').nth(index).click();
  let s=await shot(p,'desk');
  assert.deepEqual(s.ids,[0,1]);near(s.samples[0].half,.12867587628);near(s.samples[1].half,.50673191694);
  const a=s.samples;
  near(a[0].hinge,a[1].hinge);near(a[0].face,a[1].face);
  await ctrl('gallery');await shot(p,'gallery');assert.equal(await p.locator('#plates img').count(),11);await ctrl('close');
  await tap('events',0);s=await shot(p,'flat');near(s.t,-4);assert.equal(s.display,2);
  await tap('events',1);await ctrl('velocity');s=await shot(p,'heat');assert.equal(s.display,1);await ctrl('velocity');
  await ctrl('lock');
  const pins=(await read(p)).samples.map(z=>z.pin);
  await tap('events',2);s=await shot(p,'half');
  near(s.samples[0].percent,.5,1e-5);
  assert.ok(s.samples[1].percent>.9);
  await tap('events',3);
  for(const t of [-4,-2,0,.16,.341,.507,.945,1.25]){
    await cmd('seek',t);s=await read(p);
    s.samples.forEach((v,j)=>pins[j].forEach((x,k)=>near(x,v.pin[k],.00001,'固定点漂移')));
  }
  await ctrl('swap');s=await read(p);
  assert.deepEqual(s.far,[true,true]);near(s.samples[0].half,a[1].half);near(s.samples[1].half,a[0].half);
  await ctrl('swap');await ctrl('law');s=await read(p);
  assert.ok(s.samples[0].additional>.001);near(s.samples[1].additional,0);
  await tap('events',4);s=await shot(p,'turn');near(s.samples[0].q,s.samples[0].min,1.3e-4);
  await ctrl('zone');s=await shot(p,'zone');assert.ok(s.samples[0].fraction>.21&&s.samples[0].fraction<.22);near(s.samples[1].fraction,0);
  assert.equal(s.display,3);await ctrl('zone');
  await ctrl('energy');await shot(p,'table');await ctrl('close');
  await ctrl('paper');await shot(p,'print');
  assert.equal(await p.locator('#printouts svg').count(),2);
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('#printouts button').first().click()]);
  const raw=fs.readFileSync(await file.path(),'utf8');
  assert.ok(raw.includes('width="210mm"')&&raw.includes('180 × 122.4 mm'));assert.equal((raw.match(/<path /g)||[]).length,8);await file.delete();await ctrl('close');
  const shift=value=>p.locator('#move').evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'))},value);
  await shift(0);s=await read(p);near(s.samples[0].q,s.samples[1].q);
  await shift(60);s=await read(p);near(s.samples[1].shift,.17);
  await shift(42);s=await shot(p,'move');near(s.samples[1].shift,.152);
  const b1=s.samples[1].half;
  await shift(78);await ctrl('swap');s=await read(p);near(s.samples[1].half,b1,1e-7);
  await ctrl('reset');await tap('testers',3);s=await shot(p,'straight');assert.deepEqual(s.ids,[10,10]);
  await ctrl('go');await p.waitForFunction(()=>__curvedPleats.state().t>-3.95);await ctrl('play');
  s=await read(p);assert.equal(s.playing,false);
  await p.selectOption('#pick0','7');await p.selectOption('#pick1','8');await p.selectOption('#material',{index:6});await shot(p,'tint');
  await p.locator('#sides button').nth(0).click();await p.locator('#sides button').nth(1).click();
  s=await read(p);assert.ok(s.far[0]&&s.mem[0]);
  await ctrl('span');await tap('events',5);s=await read(p);near(s.t,64);
  await ctrl('span');s=await read(p);assert.ok(s.t<64);
  await ctrl('gallery');await p.locator('#plates .tile[data-i="5"]').click();s=await shot(p,'arch');assert.equal(s.solo,1);
  await p.mouse.click(317,161);s=await read(p);assert.equal(s.solo,0);
  await p.mouse.move(282,256);await p.mouse.down();await p.mouse.move(360,304,{steps:4});await p.mouse.up();
  s=await read(p);assert.ok(s.yaw>-.56);
  await ctrl('camera');
  await p.keyboard.press('ArrowLeft');s=await read(p);near(s.t,-1/160);
  const box=await p.locator('#trace').boundingBox();
  await p.mouse.click(box.x+.78*box.width,box.y+.55*box.height);
  s=await read(p);assert.ok(s.t>.45);
  for(let j=0;j<5;j++){await tap('tabs',j);s=await read(p);assert.equal(s.tab,j)}
  const info=await p.evaluate(()=>{
    let maxDef=0,total=0;
    for(let i=0;i<11;i++)for(let alt of [0,1]){
      __curvedPleats.configure({ids:[i,i],far:[!!alt,!alt],mem:[!!alt,!alt],t:.21,tab:i%5,display:i%3,solo:0,mat:i%8});
      const s=__curvedPleats.state();
      if(s.gl||s.samples.some(x=>!Number.isFinite(x.q)||x.triangles<=0))throw Error('图样 '+i);
      for(let z of s.samples){maxDef=Math.max(maxDef,Math.abs(z.gap));total++}
    }
    return {maxDef,total};
  });
  console.log('真实三维回放',info);assert.equal(info.total,44);assert.ok(info.maxDef<1e-6);
  await p.close();
  const m=await open(b,390,844,'paused',true);s=await shot(m,'phone',true);assert.ok(s.stack);
  await m.tap('#velocity');s=await read(m);assert.equal(s.display,1);
  await m.tap('#gallery');await shot(m,'phone-gallery');
  await m.tap('#plates [data-i="7"]');s=await shot(m,'phone-steel');assert.equal(s.solo,1);
  const rect=await m.locator('#stage').boundingBox();
  const client=await m.context().newCDPSession(m);
  const touch=(type,pts)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x:x+rect.x,y:y+rect.y,id}))});
  await touch('touchStart',[[90,108],[212,108]]);await touch('touchMove',[[60,108],[255,108]]);await touch('touchEnd',[]);
  await m.waitForFunction(()=>__curvedPleats.state().zoom>1.25);
  await m.tap('#stage');s=await read(m);assert.equal(s.solo,0);await m.close();
  const f=await open(b,320,647,'paused&piece=9',true);await shot(f,'tiny',true);await f.close();
  for(const [w,h]of [[981,690],[1241,800],[646,768],[380,760],[768,1024]]){
    const mode=await open(b,w,h,'paused&pair=2',w<=980);await shot(mode,'fit-'+w);await mode.close();
  }
  const l=await open(b,820,554,'paused&embed=1&labels&lens');await shot(l,'embed');await l.close();
  const em=await open(b,320,310,'embed=1&labels&lens&pair=1&play');
  await em.waitForFunction(()=>__curvedPleats.state().t>-3.94);await em.mouse.click(126,98);
  s=await shot(em,'mini');assert.equal(s.playing,false);assert.equal(await em.locator('#bar').isVisible(),false);await em.close();
  const tile=await open(b,800,600,'paused&embed=1&piece=9');await shot(tile,'preview');await tile.close();
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);console.log('静态离线、能量、换边、导出、触控与嵌入均通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.log(errors);process.exitCode=1})
