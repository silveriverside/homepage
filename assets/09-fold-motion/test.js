// 在仓库根目录设置 Playwright 环境变量后运行。页内无需加载此文件。
const {chromium}=require('playwright');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=join(__dirname,'index.html');
const url=pathToFileURL(path).href;

// 对边与面做严格的内部穿插检查。共面和相切、薄边厚度均不在此项内。
function collide(sheet){
 const {data:d,index:a}=sheet;
 const pt=j=>[d[j*11],d[j*11+1],d[j*11+2]];
 const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]];
 const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2];
 const cross=([x,y,z],[X,Y,Z])=>[y*Z-z*Y,z*X-x*Z,x*Y-y*X];
 const hits=[];
 function pierce([A,B,C],p,q){
   const v=sub(p,q),e=sub(B,A),f=sub(C,A),w=sub(p,A),N=cross(e,f),l=dot(N,v);
   if(Math.abs(l)<1e-12)return false;
   const u=dot(w,N)/l;if(u<1e-5||u>1-1e-5)return false;
   const b=dot(w,cross(f,v))/l, c=dot(w,cross(v,e))/l;
   return b>1e-5&&c>1e-5&&b+c<1-1e-5;
 }
 const all=[];
 for(let i=0;i<a.length;i+=3){
   let v=[pt(a[i]),pt(a[i+1]),pt(a[i+2])],L=[],R=[];
   for(let k=0;k<3;k++){L.push(Math.min(...v.map(p=>p[k])));R.push(Math.max(...v.map(p=>p[k])))}
   all.push({v,L,R,i});
 }
 all.sort((a,b)=>a.L[0]-b.L[0]);let total=0;
 for(let j=0;j<all.length;j++){
   const p=all[j];
   for(let m=j+1;m<all.length;m++){
     const q=all[m];
     if(q.L[0]>p.R[0])break;
     if(p.L[1]>q.R[1]||p.R[1]<q.L[1]||p.L[2]>q.R[2]||p.R[2]<q.L[2])continue;
     for(let k=0;k<3;k++)if(pierce(p.v,q.v[k],q.v[(k+1)%3])||pierce(q.v,p.v[k],p.v[(k+1)%3])){
       if(hits.length<8)hits.push([p.i/3,q.i/3]);
       total++;break;
     }
   }
 }
 return [total,hits];
}
function checkMechanics(){
  const source=readFileSync(path,'utf8').split('<script>')[1].split('const sheetVS=')[0];
  const {makeSheet,isLink,FRAMES}=Function(source+';return {makeSheet,isLink,FRAMES}')();
  const rows=[];
  for(let i=0;i<17;i++){
    const sheet=makeSheet(i),sim=sheet.sim;
    const start=sim.x.slice();let middle,peak=0,maxstrain=0,maxcoord=0,hit=0;
    for(let j=0;j<=FRAMES;j++){
      if(j)sim.step();
      const r=sim.measure();
      assert.ok(Number.isFinite(r.rms+r.speed+r.error+r.peak));
      if(j===FRAMES/2)middle=sim.x.slice();
      peak=Math.max(peak,r.rms);
      maxstrain=Math.max(maxstrain,r.peak);
      if(j%6===0){
        sheet.deform(sim.revision);
        const info=sheet.audit();
        assert.ok(info.bad===0&&info.gap<1e-6);
        for(const z of sim.x)maxcoord=Math.max(maxcoord,Math.abs(z));
        const [count,sample]=collide(sheet);
        if(count){console.log('穿插样本',i+1,j,count,sample.slice(0,1));hit+=count}
      }
    }
    const last=sim.measure();
    assert.notDeepEqual(start,sim.x);
    assert.notDeepEqual(middle,sim.x);
    if(isLink(i))assert.ok(maxstrain<1e-9);
    assert.ok(last.seamGap<1e-7);
    assert.ok(peak<.19&&maxcoord<50);
    const final=sim.x.slice();
    sim.seek(FRAMES/2);assert.deepEqual(sim.x,middle);
    sim.seek(0);assert.deepEqual(sim.x,start);
    sim.seek(FRAMES);assert.deepEqual(sim.x,final);
    const n=x=>+(100*x).toFixed(3);
    rows.push({编号:i+1,节点:last.points,最大整体偏差:n(peak),成形偏差:n(last.rms),弹性偏差:n(last.elastic),局部峰值:n(maxstrain),穿插:hit});
  }
  console.table(rows);
  assert.ok(rows.every(r=>r.穿插===0));
}
async function browserTest(browser,embed){
  const page=await browser.newPage({viewport:embed?{width:385,height:448}:{width:1000,height:690},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error'||/INVALID_/.test(e.text()))errors.push(e.text())});
  page.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
  await page.goto(url+(embed?'?embed=1&piece=3&t=4':'?paused=1&piece=5'));
  await page.waitForFunction(()=>window.__foldMotion?.ready);
  const read=()=>page.evaluate(()=>__foldMotion.state());
  assert.equal(await page.isVisible('.hud'),!embed);
  if(embed){
    assert.equal((await read()).frame,144);
    await page.touchscreen.tap(200,203);
    await page.waitForFunction(()=>__foldMotion.state().frame>150);
    await page.touchscreen.tap(198,205);
    assert.equal((await read()).playing,false);
    const cd=await page.context().newCDPSession(page);
    for(const [type,span] of [['touchStart',45],['touchMove',75],['touchEnd',0]])await cd.send('Input.dispatchTouchEvent',
      {type,touchPoints:span?[{x:198-span,y:209,id:1},{x:198+span,y:209,id:2}]:[]});
    assert.ok((await read()).zoom>1.42);
  }else{
    assert.equal((await read()).id,4);
    await page.click('#chapters button:nth-child(3)');
    await page.waitForFunction(()=>!__foldMotion.state().busy);
    const orig=await read();
    assert.equal(orig.frame,176);
    await page.click('#tug');
    await page.mouse.move(541,294);await page.mouse.down();await page.mouse.move(541,170);
    await page.waitForFunction(a=>__foldMotion.state().angle>a+.08,orig.angle);
    await page.mouse.up();
    await page.waitForFunction(()=>!__foldMotion.state().manual);
    assert.equal((await read()).angle,orig.angle);
    await page.click('#tug');
    await page.click('#pattern');await page.locator('nav button').nth(16).click();
    assert.equal((await read()).id,16);
    await page.click('#heat');assert.ok(await page.isVisible('#legend'));
    await page.click('#info');assert.ok(await page.isVisible('dialog'));await page.click('#close');
    await page.click('#free');await page.click('#chapters button:nth-child(2)');
    await page.waitForFunction(()=>!__foldMotion.state().busy);
    const rest=await read();
    await page.click('#tug');
    await page.mouse.move(573,300);await page.mouse.down();await page.mouse.move(637,360);
    await page.waitForFunction(r=>Math.abs(__foldMotion.state().rms-r)>1e-5,rest.rms);
    await page.mouse.up();await page.waitForFunction(()=>!__foldMotion.state().manual);
    assert.equal((await read()).rms,rest.rms);
    await page.click('#tug');await page.click('#heat');
    await page.mouse.move(381,311);await page.mouse.down();await page.mouse.move(625,339);await page.mouse.up();
    assert.ok(Math.abs((await read()).yaw)>.8);
    await page.click('#reset');assert.equal((await read()).yaw,0);
    await page.setViewportSize({width:390,height:812});
    await page.selectOption('#piece','1');await page.click('#next');assert.equal((await read()).id,2);
    await page.click('#prev');assert.equal((await read()).id,1);
    await page.selectOption('#speed','2');
    await page.click('#restart');
    await page.waitForFunction(()=>__foldMotion.state().frame===360,null,{timeout:45000});
    await page.click('#play');await page.waitForFunction(()=>__foldMotion.state().frame>3&&__foldMotion.state().frame<350);
    await page.click('#play');assert.equal((await read()).playing,false);
    await page.locator('input').press('Home');await page.waitForFunction(()=>!__foldMotion.state().busy);assert.equal((await read()).frame,0);
    for(let i=0;i<17;i++){
      await page.selectOption('#piece',String(i));
      assert.equal((await read()).id,i);
      await page.evaluate(()=>{setFold(.05);draw()});
      assert.ok((await page.textContent('#limits')).length>10);
    }
  }
  assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0);
  assert.deepEqual(errors,[]);await page.close();
  console.log(embed?'嵌入与模拟触控通过':'正常页、播放、目录、手动施力、形变图和窄屏交互通过');
}
(async()=>{
  if(!process.argv.includes('--ui'))checkMechanics();
  if(process.argv.includes('--geometry'))return;
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{await browserTest(browser,false);await browserTest(browser,true)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
