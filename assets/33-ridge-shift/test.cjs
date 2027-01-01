'use strict';
const {chromium}=require('playwright');
const {join}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const {solve,sheet,D}=require('./fold.js');
const top=join(__dirname,'../../shots/folding');
const shot=(p,s,fullPage=false)=>p.screenshot({path:join(top,'ridges-'+s+'.jpg'),quality:93,fullPage});
const html=fs.readFileSync(join(__dirname,'index.html'),'utf8').replaceAll('\r','');
assert.equal(html.split('<script id="mechanics">')[1].split('</script>')[0].trim(),fs.readFileSync(join(__dirname,'fold.js'),'utf8').trim().replaceAll('\r',''));
const base=pathToFileURL(join(__dirname,'index.html')).href;
const errors=[],soft=process.argv.includes('--soft');
const state=p=>p.evaluate(()=>window.__ridgeShift.state());
async function open(browser,w,h,q='',touch=false){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.setDefaultTimeout(125000);
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,180))});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))errors.push(r.url())});
 await p.goto(base+'?paused&'+q);
 await p.waitForFunction(()=>window.__ridgeShift?.ready);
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
  const maps=html.slice(html.indexOf('const mapCache='),html.indexOf('function grid()'));
  const getMap=Function('setup','branch','floor',maps+';return mapCounts')(require('./fold.js').setup,require('./fold.js').branch,Math.floor);
  const table=fs.readFileSync(join(__dirname,'裁边枚举.csv'),'utf8').trim().split(/\r?\n/).slice(1);
  assert.equal(table.length,15376);
  for(let line of table){
    const row=line.split(','),[m,n,u,v]=row.slice(1,5).map(Number);
    assert.equal(getMap('abcd'.indexOf(row[0]),u,v)[(n-2)*31+(m-2)],+row[11]);
  }
  console.log('地图和逐支区间计数相符',table.length);
  const p=await open(b,1376,887);
  const v0=await state(p);
  assert.equal(v0.kind,'fold');match(v0.poses[0].q[0],-111.3117252084767);
  await shot(p,'desk');
  const menu=(q,n)=>p.locator(q+' button').nth(n).click();
  const sample=async v=>p.evaluate(x=>__ridgeShift.seek(x),v);
  await menu('#gallery',1);
  assert.equal((await state(p)).poses.length,4);await shot(p,'all');
  await sample(.21);
  const four=await state(p);
  for(const [i,a]of solve(sheet({id:2})).stops.entries()){
    match(four.poses[i].x,a.x*.21);
  }
  const proj=await p.locator('#paper').boundingBox();
  await p.mouse.click(proj.width*.78,proj.height*.70);
  await p.waitForFunction(()=>__ridgeShift.state().kind==='fold');
  assert.equal((await state(p)).k,3);
  await menu('#stops',1);
  await p.waitForFunction(()=>Math.abs(__ridgeShift.state().poses[0].q[0]+3.103668934025295)<.0001);
  await menu('#gallery',2);
  for(const t of [.001,.235,.479,.558,.7,.99]){
    await sample(t);const f=await state(p);
    assert.equal(f.kind,'cross');if(t===.558)match(f.poses[0].x,0);
    assert.equal(f.poses[0].branch,t<.558?0:1);
  }
  await menu('#gallery',0);
  await input(p,'#angle',41.37);match((await state(p)).poses[0].q[0],41.37);
  await p.click('#path');await p.waitForFunction(()=>__ridgeShift.state().poses[0].branch===1);
  await sample(.47);await p.click('#ink');
  await dragged(p,'#paper');
  const v1=await state(p);
  assert.ok(v1.view.line&&v1.view.yaw!==v0.view.yaw);
  await p.mouse.wheel(0,-118);await p.waitForFunction(()=>__ridgeShift.state().view.zoom>1);
  await p.click('#plain');await p.click('#back');
  assert.ok((await state(p)).view.pitch<0);
  await p.click('#home');await p.click('#plain');await p.click('#ink');
  await p.evaluate(()=>__ridgeShift.jump(0));
  const images=[];
  for(let i=0;i<9;i++){
    await menu('#palette',i);
    const v=await state(p);assert.equal(v.view.matl,i);
    images.push(await paint(p,'表面'+i));match(v.poses[0].x,v0.poses[0].x);
  }
  assert.equal(new Set(images.map(u=>u.toFixed(4))).size,9);
  console.log('材质',images.map(a=>a.toFixed(1)));
  await menu('#modes',1);
  const compare=async(id,m,n,u,count)=>{
    const d=solve(sheet({id,m,n,u}),2048);
    const v=await state(p);assert.equal(d.stops.length,count);assert.equal(v.stops.length,count);
    assert.deepEqual(v.weights,d.sheet.weights);
    for(let [k,t]of d.stops.entries()){
      match(t.q*D,v.stops[k][1]);assert.equal(t.j,v.stops[k][0]);
    }
  };
  for(let i=0;i<3;i++){
    await menu('#samples',i);
    await compare(3,i===0?6:5,6,i===2?1:0,5-i);
  }
  await menu('#cases',0);await compare(0,4,4,0,2);
  await menu('#samples',2);await compare(0,3,4,1,3);await shot(p,'cut');
  await menu('#cases',3);await input(p,'#cols',24);await input(p,'#rows',26);
  await compare(3,24,26,0,4);
  await p.click('#mapButton');await shot(p,'map');
  const grid=await p.locator('#map').boundingBox(),d=Math.min((grid.width-69)/31,(grid.height-32)/31);
  await p.mouse.click(grid.x+Math.floor((grid.width-31*d-24)/2)+24.5*d,grid.y+grid.height-22-26.5*d);
  await compare(3,26,28,0,5);
  await menu('#samples',2);await p.selectOption('#law',{index:2});
  const balance=await state(p);
  assert.equal(balance.stops.length,5);assert.ok(balance.weights.every(i=>i===12.25));
  await p.selectOption('#law',{index:1});
  for(let i=0;i<6;i++){
     await p.selectOption('#rhythm',{index:i});
     const s=await state(p),g=solve(sheet(s.source),4096);
     assert.equal(s.stops.length,g.stops.length);
     for(let [r,b]of g.stops.entries())match(s.stops[r][1],b.q*D);
  }
  await menu('#modes',2);
  const check=async (a,b,c)=>{
     let v=await state(p);
     assert.equal(v.gl,0);
     assert.deepEqual(v.tracks.map(i=>i.goal),[a,b,c]);assert.ok(v.tracks.every(i=>i.rest&&i.error<1e-7));
  };
  await check(2,1,0);await shot(p,'release');
  for(let i=0;i<5;i++){await menu('#probes',i);await check(2,[2,1,1,0,1][i],0)}
  await menu('#damps',0);await check(2,2,2);
  await menu('#damps',1);await check(2,1,0);
  await p.click('#simScale');await p.click('#lock');
  await p.click('#flat');
  const s=await state(p);assert.equal(s.t,0);assert.ok(s.poses.every(u=>u.q[0]===0&&u.K===0));
  for(let v of [0,15,38,49.9,71.5,212]){
    await sample(v);
    const g=await state(p);assert.equal(g.gl,0);
    assert.deepEqual(g.anchors,s.anchors);
    if(v>0)assert.ok(g.poses.some(u=>u.K>0));
    if(v===49.9)await shot(p,'pinned');
  }
  await p.click('#lock');await p.click('#markRows');await menu('#choose',1);
  assert.equal((await state(p)).together,1);
  await p.click('#allThree');await p.click('#flat');await p.click('#go');
  await p.waitForFunction(()=>__ridgeShift.state().t>1);
  await p.click('#go');assert.ok(!(await state(p)).playing);
  await dragged(p,'#graph',.69);
  const read=await state(p);assert.ok(read.t>140&&read.t<180);
  await p.close();
  const a=await open(b,393,852,'mode=2',true);
  await a.tap('#go');await a.waitForFunction(()=>__ridgeShift.state().t>.3);await a.tap('#go');
  await a.evaluate(()=>__ridgeShift.seek(245));
  await shot(a,'phone',true);
  await a.locator('#probes button').nth(0).tap();assert.equal((await state(a)).tracks[1].goal,2);
  await a.locator('#modes button').nth(1).tap();
  await a.locator('#samples button').nth(2).tap();assert.equal((await state(a)).stops.length,3);
  await a.locator('#palette button').nth(7).tap();
  await a.evaluate(()=>window.scrollTo(0,0));
  assert.equal((await state(a)).view.matl,7);await shot(a,'phone-cut',true);await a.close();
  const u=await open(b,752,502,'mode=2&lens&labels&embed=1');
  await paint(u,'松手');await shot(u,'embed');
  for(const [width,height]of [[324,271],[394,722],[626,517],[1045,633]]){
    await u.setViewportSize({width,height});await u.waitForTimeout(160);
    for(let i of [1,2]){
      await u.evaluate(i=>i===1?__ridgeShift.gallery(1):__ridgeShift.mode(2),i);
      const count=i===1?4:3;
      assert.equal((await state(u)).gl,0);
      assert.equal(await u.locator('.hud:visible').count(),0);
      assert.equal(await u.locator('.tag:visible').count(),count);
      assert.ok(await u.evaluate(()=>[...document.querySelectorAll('.tag')].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<innerWidth&&r.top>=0&&r.bottom<=document.querySelector('#lens').getBoundingClientRect().top+1})),[i,width,height].join(','));
      await shot(u,'embed-'+width+'-'+i);
    }
  }
  await u.close();
  const v=await open(b,896,676,'embed=1&mat=8&fine&yaw=-126&pitch=43&light=-7&zoom=1.05');
  await paint(v,'预览');await shot(v,'preview');await v.close();
  assert.deepEqual(errors,[]);console.log('四态、换向、裁边、自由松手、窄屏、模拟触摸与离线检查完成');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
