'use strict';
const {chromium}=require('playwright');
const {join}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const {solve,sheet,D}=require('./panels.js');
const top=join(__dirname,'../../shots/folding');
const shot=(p,s,fullPage=false)=>p.screenshot({path:join(top,'panel-'+s+'.jpg'),quality:93,fullPage});
const html=fs.readFileSync(join(__dirname,'index.html'),'utf8').replaceAll('\r','');
assert.equal(html.split('<script id="mechanics">')[1].split('</script>')[0].trim(),fs.readFileSync(join(__dirname,'panels.js'),'utf8').trim().replaceAll('\r',''));
const base=pathToFileURL(join(__dirname,'index.html')).href;
const errors=[],soft=process.argv.includes('--soft');
const state=p=>p.evaluate(()=>window.__panelClearance.state());
async function open(browser,w,h,q='',touch=false){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.setDefaultTimeout(125000);
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,180))});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))errors.push(r.url())});
 await p.goto(base+'?paused&'+q);
 await p.waitForFunction(()=>window.__panelClearance?.ready);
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
  const p=await open(b,1388,866);
  const click=i=>p.locator(i).click(),btn=(s,i)=>p.locator(s+' button').nth(i).click();
  let v=await state(p);
  assert.equal(v.count,15);assert.equal(v.touch,10);assert.ok(v.proof);match(v.distance,0);
  await paint(p,'整片');await shot(p,'desk');
  await input(p,'#seek',.7);v=await state(p);match(v.t,.7);assert.ok(v.distance>0);
  await input(p,'#seek',1);await btn('#pairs',1);await btn('#views',2);
  v=await state(p);assert.equal(v.scope,2);match(v.distance,.076110,6e-5);
  await shot(p,'miss');
  await btn('#pairs',0);await click('#locate');await paint(p,'截面');await shot(p,'macro');
  const old=(await state(p)).view.yaw;await dragged(p,'#paper');assert.notEqual((await state(p)).view.yaw,old);
  await btn('#views',0);
  await input(p,'#thick',.8);await input(p,'#gap',1.67);
  await p.selectOption('#route',{index:3});await p.selectOption('#side',{index:1});
  v=await state(p);assert.equal(v.side,1);assert.equal(v.route,3);assert.ok(v.poses[0].q[0]<0&&v.proof);match(v.distance,0);
  await p.selectOption('#plan',{index:0});await input(p,'#gap',5.2);
  await p.selectOption('#plan',{index:4});v=await state(p);match(v.gap,1.67);
  await click('#back');await click('#plain');await click('#home');await click('#lock');
  const o=(await state(p)).anchors[0];await input(p,'#seek',.28);
  (await state(p)).anchors[0].forEach((u,k)=>match(o[k],u,1e-4));
  await click('#lock');await click('#plain');
  const keys=new Set();
  for(let i=0;i<9;i++){
    await btn('#palette',i);assert.equal((await state(p)).view.matl,i);
    keys.add((await paint(p,'表面 '+i)).toFixed(4));
  }
  assert.equal(keys.size,9);
  await btn('#modes',1);
  for(let i of [0,1,3,2]){
    await btn('#samples',i);await input(p,'#seek',1);v=await state(p);
    match(v.poses[0].q[0],[43.1497025,57.56024798,40.49583609,41.01093148][i]);
    match(v.distance,0);assert.equal(v.pick.kind,[1,3,2,3][i]);
    await btn('#views',1);await paint(p,'异常退边'+i);await shot(p,'pair-'+i);
    await btn('#covers',1);v=await state(p);
    match(v.poses[0].q[0],[43.1497025,83.13981233,40.49583609,42.83962833][i]);
    await btn('#views',0);
  }
  await btn('#modes',2);
  for(let i of [0,1,2]){
    await btn('#groups',i);await click('#finishAt');v=await state(p);
    assert.ok(v.tracks.every(f=>f.rest&&f.error<1e-7));
    assert.deepEqual(v.tracks.map(q=>q.goal),[['前谷','止挡'],['中谷','止挡'],['中谷','止挡','前谷']][i]);
    await click('#hit');
    match((await state(p)).t,Math.min(...v.tracks.map(y=>y.hit??1e5)));
    await click('#detail');assert.equal((await state(p)).chart,1);
    await dragged(p,'#graph');await shot(p,'peak-'+i);
    await click('#energy');await btn('#paths',1);assert.equal((await state(p)).together,0);
    await btn('#paths',0);
  }
  await p.evaluate(()=>__panelClearance.seek(0));
  await click('#go');await p.waitForFunction(()=>__panelClearance.state().t>.5);
  await click('#go');await p.keyboard.press('Tab');await p.locator('#paper').focus();const last=(await state(p)).t;
  await p.keyboard.press('ArrowRight');assert.ok((await state(p)).t>last);
  await click('#finishAt');await paint(p,'三种惯量');await shot(p,'release');
  await p.close();
  const a=await open(b,393,852,'',true);
  await a.tap('#go');await a.waitForFunction(()=>__panelClearance.state().t>.05);
  await a.tap('#go');await a.evaluate(()=>__panelClearance.seek(1));await shot(a,'phone',true);
  await a.tap('#missed');await a.locator('#views button').nth(2).tap();
  assert.equal((await state(a)).scope,2);
  await a.locator('#modes button').nth(2).tap();await a.locator('#groups button').nth(2).tap();
  await a.locator('#palette button').nth(7).tap();
  await a.evaluate(()=>window.scrollTo(0,0));
  assert.equal((await state(a)).view.matl,7);await shot(a,'phone-release',true);await a.close();
  const u=await open(b,752,502,'mode=2&group=2&lens&labels&embed=1');
  await paint(u,'嵌入');await shot(u,'embed');
  for(const [width,height]of [[324,271],[359,785],[568,476],[842,634]]){
    await u.setViewportSize({width,height});await u.waitForTimeout(180);
    for(let i of [0,1,2]){
      await u.evaluate(i=>__panelClearance.mode(i),i);
      assert.equal((await state(u)).gl,0);
      assert.equal(await u.locator('.hud:visible').count(),0);
      assert.equal(await u.locator(i===2?'.tag:visible':'.plaque:visible').count(),i===2?3:1);
      assert.ok(await u.evaluate(()=>[...document.querySelectorAll('.tag,.plaque')].every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.right<innerWidth&&r.top>=0&&r.bottom<=document.querySelector('#lens').getBoundingClientRect().top+1})),[i,width,height].join(','));
      await shot(u,'embed-'+width+'-'+i);
    }
  }
  await u.close();
  const h=await open(b,896,676,'embed=1&mat=2&fine&zoom=1.052');
  await paint(h,'预览');await shot(h,'preview');await h.close();
  assert.deepEqual(errors,[]);console.log('离线直开，厚度、投影、隔板、自由松手、嵌入与模拟触摸均已跑通');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
