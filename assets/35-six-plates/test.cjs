'use strict';
const {chromium}=require('playwright');
const {join}=require('node:path'),{pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
const {solve,sheet,D}=require('./six.js');
const top=join(__dirname,'../../shots/folding');
const shot=(p,s,fullPage=false)=>p.screenshot({path:join(top,'six-'+s+'.jpg'),quality:93,fullPage});
const html=fs.readFileSync(join(__dirname,'index.html'),'utf8').replaceAll('\r','');
assert.equal(html.split('<script id="mechanics">')[1].split('</script>')[0].trim(),fs.readFileSync(join(__dirname,'six.js'),'utf8').trim().replaceAll('\r',''));
const base=pathToFileURL(join(__dirname,'index.html')).href;
const errors=[],soft=process.argv.includes('--soft');
const state=p=>p.evaluate(()=>window.__sixPlates.state());
async function open(browser,w,h,q='',touch=false){
 const p=await browser.newPage({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});
 p.setDefaultTimeout(125000);
 p.on('console',m=>{if(m.type()==='error'||m.text().includes('INVALID_OPERATION'))errors.push(m.text().slice(0,180))});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(!r.url().startsWith('file:')&&!r.url().startsWith('data:'))errors.push(r.url())});
 await p.goto(base+'?paused&'+q);
 await p.waitForFunction(()=>window.__sixPlates?.ready);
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

  const expected=['前谷','中谷','止挡'];
  const destinations=q=>q.tracks.map(t=>t.goal);
  const guard=q=>{
     assert.equal(q.gl,0);assert.ok(q.tracks.every(a=>a.rest&&a.error<1e-7));
     if(q.mode===2)assert.deepEqual(q.cuts.map(([l,h])=>q.damping<l?'止挡':q.damping<h?'中谷':'前谷'),destinations(q))
  };
  guard(v);assert.deepEqual(destinations(v),expected);match(v.damping,.0914);
  const lines=JSON.parse(fs.readFileSync(join(__dirname,'分界.json'),'utf8'));
  assert.ok(html.includes('const schedule='+JSON.stringify(lines)+';'));
  await paint(p,'合看');await shot(p,'desk');
  await click('#first');match((await state(p)).t,31.6380526,.001);
  await click('#next');match((await state(p)).t,124.143708,.001);
  await click('#next');match((await state(p)).t,167.214737,.001);
  await click('#end');await btn('#paths',2);assert.equal((await state(p)).single,1);
  await dragged(p,'#paper');assert.notEqual((await state(p)).view.yaw,v.view.yaw);
  await click('#home');await click('#lock');v=await state(p);
  await input(p,'#seek',.212);
  const z=(await state(p)).anchors[0];v.anchors[0].forEach((s,j)=>match(s,z[j],1e-4));
  await click('#back');await click('#plain');await click('#home');
  await click('#mark');await click('#equal');await click('#center');
  v=await state(p);assert.ok(!v.mark&&v.center&&v.equal);
  const keys=new Set();
  for(let i=0;i<9;i++){
    await btn('#palette',i);assert.equal((await state(p)).view.matl,i);
    keys.add((await paint(p,'表面 '+i)).toFixed(4));
  }
  assert.equal(keys.size,9);
  await click('#mark');await click('#plain');await click('#equal');await btn('#palette',3);
  await btn('#paths',0);await click('#end');
  for(let i of [1,2,0]){
    await btn('#plans',i);const s=await state(p);guard(s);
    assert.deepEqual(destinations(s),i===1?['前谷','前谷','止挡']:expected)
  }
  await btn('#modes',1);v=await state(p);assert.ok(v.same&&v.center);
  for(let j of [0,1,2]){
    await btn('#pairs',j);await input(p,'#seek',.69);v=await state(p);
    for(let i=0;i<3;i++)match(v.centers[0][i],v.centers[1][i],1e-9);
    match(v.poses[0].x,v.poses[1].x);match(v.poses[0].U,v.poses[1].U);
    if(j<2)match(v.poses[0].M,v.poses[1].M);else assert.ok(Math.abs(v.poses[0].M-v.poses[1].M)>.1);
    if(j===0)await shot(p,'same');
    await btn('#couple',1);await input(p,'#seek',.78);
    v=await state(p);assert.equal(v.same,false);
    if(j<2)match(v.poses[0].x,v.poses[1].x,1e-6);
    else match(Math.abs(v.tracks[0].hit-v.tracks[1].hit),22.203303,.002);
    await btn('#couple',0);
  }
  await p.selectOption('#left',{index:5});await p.selectOption('#right',{index:0});
  await dragged(p,'#graph',.5);v=await state(p);
  assert.deepEqual(v.pair,[5,0]);assert.ok(v.t/v.total>.4&&v.t/v.total<.65);
  await btn('#couple',1);await input(p,'#seek',.15);
  v=await state(p);assert.ok(Math.hypot(...v.centers[0].map((x,i)=>x-v.centers[1][i]))>1);
  await btn('#modes',2);
  for(let i of [0,1,2]){
    await btn('#plans',i);
    for(let j of [0,1,2,3]){
      await btn('#rateList',j);v=await state(p);guard(v);
      const count=[[0,0,1,2],[0,0,0,0],[0,1,2,2]][i][j];
      assert.equal(v.common.length,count);
      if(count){
        await btn('#regions',0);v=await state(p);guard(v);assert.equal(new Set(destinations(v)).size,3);
      }
      if(count===2){
        await btn('#regions',1);v=await state(p);guard(v);assert.equal(new Set(destinations(v)).size,2);
        if(!i)await shot(p,'gap');
        await btn('#regions',2);v=await state(p);guard(v);assert.equal(new Set(destinations(v)).size,3);
      }
    }
  }
  await dragged(p,'#graph',.54);v=await state(p);guard(v);
  await input(p,'#c',110520);await p.waitForFunction(()=>__sixPlates.state().damping===.11052);
  await click('#flat');await click('#go');await p.waitForFunction(()=>__sixPlates.state().t>.1);
  await click('#go');await p.locator('#paper').focus();let last=(await state(p)).t;
  await p.keyboard.press('ArrowRight');assert.ok((await state(p)).t>last);
  await p.close();
  const a=await open(b,393,852,'',true);
  await a.tap('#go');await a.waitForFunction(()=>__sixPlates.state().t>.05);
  await a.tap('#go');await a.tap('#end');await shot(a,'phone',true);
  await a.locator('#modes button').nth(2).tap();await a.locator('#rateList button').nth(3).tap();
  await a.locator('#regions button').nth(2).tap();guard(await state(a));
  await a.locator('#palette button').nth(7).tap();
  await a.evaluate(()=>window.scrollTo(0,0));
  assert.equal((await state(a)).view.matl,7);await shot(a,'phone-brass',true);await a.close();
  const u=await open(b,752,502,'mode=2&eps=3&lens&labels&embed=1');
  await paint(u,'嵌入');await shot(u,'embed');
  for(const [width,height]of [[324,271],[359,785],[568,476],[842,634]]){
    await u.setViewportSize({width,height});await u.waitForTimeout(200);
    for(let i of [0,1,2]){
      await u.evaluate(i=>__sixPlates.mode(i),i);guard(await state(u));
      assert.equal(await u.locator('.hud:visible').count(),0);
      assert.equal(await u.locator('.tag:visible').count(),[3,2,4][i]);
      const rects=await u.evaluate(()=>[...document.querySelectorAll('.tag')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom,innerWidth,document.querySelector('#lens').getBoundingClientRect().top]}));
      for(let [l,y,r,d,w,h] of rects)assert.ok(l>=0&&r<w+1&&y>=0&&d<=h+1,JSON.stringify({i,width,height,l,y,r,d,w,h}));
      await shot(u,'embed-'+width+'-'+i);
    }
  }
  await u.close();
  const h=await open(b,896,676,'embed=1&mat=1&fine&one=1&yaw=-151&pitch=58&roll=-13&zoom=1.035');
  await paint(h,'预览');await shot(h,'preview');await h.close();
  assert.deepEqual(errors,[]);console.log('六块板的换位、等重、四条轨迹、三种落点、阻尼空隙、触控与嵌入检查均通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
