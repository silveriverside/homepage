'use strict';
const {chromium}=require('playwright');
const {join}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const {solve,setup,D}=require('./physics.js');
const top=join(__dirname,'../../shots/folding');
const shot=(p,s,fullPage=false)=>p.screenshot({path:join(top,'corners-'+s+'.jpg'),quality:93,fullPage});
const html=fs.readFileSync(join(__dirname,'index.html'),'utf8').replaceAll('\r','');
assert.equal(html.split('<script id="mechanics">')[1].split('</script>')[0].trim(),fs.readFileSync(join(__dirname,'physics.js'),'utf8').trim().replaceAll('\r',''));
const base=pathToFileURL(join(__dirname,'index.html')).href;
const errors=[],soft=process.argv.includes('--soft');
const state=p=>p.evaluate(()=>window.__fourCreases.state());
async function open(browser,w,h,q='',touch=false){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.setDefaultTimeout(125000);
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,180))});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))errors.push(r.url())});
 await p.goto(base+'?paused&'+q);
 await p.waitForFunction(()=>window.__fourCreases?.ready);
 assert.deepEqual(errors,[]);
 assert.equal((await state(p)).gl,0);
 const embed=q.includes('embed=1');
 assert.ok(await p.evaluate(emb=>(emb?[...document.querySelectorAll('.hud')].every(n=>n.getBoundingClientRect().width===0):['aside','.toolbar','#player'].every(q=>document.querySelector(q).clientWidth>0))&&innerWidth>=document.body.scrollWidth-1,embed));
 return p;
}
async function paint(p,s){
 const gl=await p.evaluate(()=>{
   const c=document.querySelector('#paper'),gl=c.getContext('webgl2');
   let min=255,max=0,acc=0,count=0;
   const w=c.width,h=c.height,bytes=new Uint8Array(w*h*4);
   gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
   for(let i=0;i<bytes.length;i+=76){
     const v=(bytes[i]+bytes[i+1]+bytes[i+2])/3;
     min=Math.min(min,v);max=Math.max(max,v);acc+=bytes[i]+2*bytes[i+1]+4*bytes[i+2];count++;
   }
   return [gl.getError(),w,h,max-min,acc/count];
 });
 assert.equal(gl[0],0);assert.ok(gl[3]>43,s+' '+gl);return gl[4];
}
function match(x,y,tol=1e-7){assert.ok(Math.abs(x-y)<tol,[x,y].join(' ≠ '))}
async function input(p,q,v){
 await p.locator(q).evaluate((n,x)=>{n.value=x;n.dispatchEvent(new Event('input',{bubbles:true}))},String(v));
}
async function dragged(p,q,a=.64){
 const r=await p.locator(q).boundingBox();
 await p.mouse.move(r.x+r.width*.32,r.y+r.height*.4);
 await p.mouse.down();await p.mouse.move(r.x+r.width*a,r.y+r.height*.61,{steps:4});await p.mouse.up();
}
(async()=>{
 fs.mkdirSync(top,{recursive:true});
 const b=await chromium.launch({args:['--use-gl=angle',soft?'--use-angle=swiftshader':'--use-angle=d3d11','--enable-gpu','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
  const p=await open(b,1348,874);
  await shot(p,'desk');
  let n=0;
  for(let s=0;s<4;s++){
    await p.locator('#cases button').nth(s).click();
    const z=solve(setup(s));assert.equal(await p.locator('#stops button').count(),s+2);
    for(let [i,stop]of z.stops.entries()){
      await p.locator('#stops button').nth(i).click();
      const f=await state(p);assert.equal(f.branch,stop.j);assert.equal(f.id,i);match(f.poses[0].q[0],stop.q*D);
      await input(p,'#seek',.37);const dyn=await state(p);match(dyn.poses[0].x,.37*stop.x);
      await input(p,'#seek',1);n++;
    }
  }
  console.log('停点',n);
  await p.locator('#stops button').nth(1).click();
  await p.click('#drop');
  const released=await state(p);
  assert.equal(released.total,0);assert.equal(released.tracks[0].rest,true);assert.equal(released.playing,false);
  await p.click('#lock');
  await p.click('#resetDrop');
  await p.waitForFunction(()=>window.__fourCreases.state().t>.2);
  await p.click('#go');
  const paused=await state(p);assert.equal(paused.playing,false);assert.equal(paused.kind,'release');
  assert.equal(paused.tracks[0].goal,0);
  const pins=()=>p.evaluate(()=>[...document.querySelectorAll('#pinset span')].map(a=>[a.style.left,a.style.top]));
  const aa=await pins();assert.equal(aa.length,3);
  await input(p,'#seek',.77);assert.deepEqual(await pins(),aa);
  await input(p,'#damp',.2);assert.equal((await state(p)).tracks[0].goal,2);
  await p.click('#home');
  await dragged(p,'#paper');assert.notEqual((await state(p)).view.yaw,15);
  await p.click('#back');await p.click('#lamp');await p.waitForTimeout(430);await p.click('#lamp');assert.notEqual((await state(p)).view.light,52);
  await p.click('#home');await input(p,'#angle',.53);assert.equal((await state(p)).kind,'fold');
  const g=(await state(p)).poses[0].x;
  await dragged(p,'#graph',.82);assert.notEqual((await state(p)).poses[0].x,g);
  await p.locator('#stops button').nth(1).click();
  const colors=[];
  for(let m=0;m<8;m++){
    await p.locator('#palette button').nth(m).click();
    await p.evaluate(()=>window.__fourCreases.draw(true));
    assert.equal((await state(p)).view.matl,m);
    colors.push(await paint(p,'材质'+m));
  }
  assert.equal(new Set(colors).size,8);console.log('材质',colors.map(v=>v.toFixed(2)));
  await p.click('#lines');await p.click('#plain');
  assert.equal((await state(p)).view.line,true);
  await p.click('#flat');match((await state(p)).poses[0].x,0);
  await shot(p,'lines');
  await p.click('#lines');await p.click('#plain');await p.locator('#palette button').nth(1).click();
  await p.locator('#modes button').nth(1).click();
  const q=await state(p);assert.deepEqual(q.tracks.map(a=>a.goal),[0,1,2]);assert.ok(q.tracks.every(a=>a.rest));
  for(let i=0;i<3;i++)match(q.poses[i].q[0],[21.934,105.872,131.693][i],.001);
  await shot(p,'compare');
  await input(p,'#seek',.1);const before=await state(p);match(before.poses[1].x,before.poses[2].x);
  await p.evaluate(()=>window.__fourCreases.seek(9.41));const mid=await state(p);assert.ok(mid.poses[1].x<mid.poses[2].x);
  await shot(p,'motion');
  for(let i of [0,2,1]){
    await p.locator('#timing button').nth(i).click();
    const tr=await state(p);assert.equal(tr.playing,true);assert.equal(tr.tracks[1].goal,i);
    await p.evaluate(()=>window.__fourCreases.play(false));
  }
  for(let i=0;i<6;i++){
   await p.locator('#after button').nth(i).click();
   assert.equal((await state(p)).after,i);
  }
  await p.locator('#after button').nth(2).click();
  const series=[];
  for(let p1 of [42.46,42.48,79.80,79.82]){
    await input(p,'#gate',p1);series.push((await state(p)).tracks[1].goal);
  }
  assert.deepEqual(series,[0,1,1,2]);
  console.log('切换位置',series);
  await p.locator('#modes button').nth(2).click();
  for(let d of [0,.4,.438,.439,.45,.55]){
    await input(p,'#delta',d);
    const s=await state(p);assert.equal(s.selected,d>.438?4:5);
    if(d===.438){
      match(s.tilt.min,110.009,.001);match(s.tilt.max,110.156,.001);
      await p.locator('#lows button').nth(1).click();
      match((await state(p)).poses[0].q[0],s.tilt.max);
      await shot(p,'critical');
    }
    if(d>.438)assert.ok(Number.isNaN(s.tilt.min)||s.tilt.min===null);
  }
  await p.close();
  const a=await open(b,393,852,'mode=1',true);
  await a.tap('#home');await a.tap('#go');
  await a.waitForFunction(()=>__fourCreases.state().t>.15);
  await a.tap('#go');assert.equal((await state(a)).playing,false);
  await input(a,'#seek',1);
  await shot(a,'phone',true);
  await a.locator('#modes button').first().tap();await a.locator('#palette button').nth(7).tap();
  assert.equal((await state(a)).view.matl,7);
  await a.tap('#lock');
  await a.evaluate(()=>window.scrollTo(0,0));
  await shot(a,'phone-fold',true);await a.close();
  const u=await open(b,772,492,'mode=1&lens&labels&embed=1');
  await paint(u,'三片');await shot(u,'embed');
  for(const [width,height]of [[326,277],[384,724],[619,512],[1045,636]]){
     await u.setViewportSize({width,height});
     await u.waitForTimeout(240);
     await u.evaluate(()=>__fourCreases.draw(true));
     assert.equal((await state(u)).gl,0);
     assert.equal(await u.locator('.hud:visible').count(),0);
     assert.equal(await u.locator('.plaque:visible').count(),3);
     assert.ok(await u.evaluate(()=>[...document.querySelectorAll('.plaque')].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<=innerWidth&&r.bottom<document.querySelector('#lens').getBoundingClientRect().top})));
     await shot(u,'embed-'+width);
  }
  await u.close();
  const v=await open(b,864,666,'embed=1&mat=7&fine&yaw=-21&pitch=26&light=76&zoom=1.12');
  await paint(v,'预览');await shot(v,'preview');await v.close();
  assert.deepEqual(errors,[]);console.log('普通、嵌入、参数、回放、窄屏、模拟触摸与离线检查完成');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
