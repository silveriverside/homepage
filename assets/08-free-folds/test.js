// 在仓库根目录设置 NODE_PATH 与 PLAYWRIGHT_BROWSERS_PATH 后运行。页面本身不加载此文件。
const {chromium}=require('playwright');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const url=pathToFileURL(join(__dirname,'index.html')).href;

function geometryCheck(){
  // 用包围盒排除相距较远的三角形，再对剩余边做穿面检查。
  // 只检出严格穿过面内部的情形，不能排除共面覆盖或相切。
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
  const reports=[];
  for(let i=0;i<8;i++){
    const sheet=makeSheet(i),{data:d,index:a}=sheet;
    for(let step=0;step<=20;step++){
      const t=step/20;
      sheet.deform(t);
      const info=sheet.audit();
      // 纸上拱梯有 11 个踏面之间的切缝及两侧开口，不能按无切口纸片检查。
      if(info.euler!==(i===4?-12:1)||info.gap>1e-5||info.bad)throw Error('接缝或坐标异常 '+JSON.stringify({i,t,info}));
      for(let k=0;k<a.length;k+=3){
        const p=a[k]*11,q=a[k+1]*11,r=a[k+2]*11;
        const x=d[q]-d[p],y=d[q+1]-d[p+1],z=d[q+2]-d[p+2];
        const X=d[r]-d[p],Y=d[r+1]-d[p+1],Z=d[r+2]-d[p+2];
        if((t===0&&x*Y-y*X<0)||Math.hypot(x*Y-y*X,y*Z-z*Y,z*X-x*Z)<1e-11)
          throw Error('退化或展开翻转 '+JSON.stringify({i,t,k}));
      }
      if(t>0){
        const [n,pairs]=collide(sheet);
        if(n)throw Error('穿过面内部 '+JSON.stringify({i,t,n,pairs}));
      }
      if(t===1){
        if(i===3)for(let row=0;row<=26;row++){
          // 半扭纸带的首尾应按相反次序贴合。
          const p=251*row*11,q=(251*(26-row)+250)*11;
          if(Math.hypot(d[p]-d[q],d[p+1]-d[q+1],d[p+2]-d[q+2])>1e-5)
            throw Error('纸带接头偏离');
        }
        reports.push(info);
      }
    }
  }
  return reports;
}
async function verify(browser,embed){
  const errors=[];
  const page=await browser.newPage({viewport:embed?{width:434,height:426}:{width:980,height:650},hasTouch:true});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(!req.url().startsWith('file:'))errors.push(req.url());});
  page.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text());});
  await page.goto(url+(embed?'?embed=1&piece=8':''));
  await page.waitForFunction(()=>window.__freeFolds?.ready);
  const read=()=>page.evaluate(()=>window.__freeFolds.state());
  assert.equal(await page.locator('.hud').isVisible(),!embed);
  assert.equal((await read()).id,embed?7:0);
  if(embed){
    console.table(await page.evaluate(geometryCheck));
    await page.touchscreen.tap(218,216);
    await page.waitForFunction(()=>window.__freeFolds.state().t===0);
    const session=await page.context().newCDPSession(page);
    for(const [type,span] of [['touchStart',45],['touchMove',72],['touchEnd',0]]){
      await session.send('Input.dispatchTouchEvent',{type,touchPoints:span?
        [{x:215-span,y:201,id:1},{x:215+span,y:201,id:2}]:[]});
    }
    assert.ok((await read()).zoom>1.4);
    assert.equal((await read()).t,0);
  }else{
    const refs=new Set();
    for(let i=0;i<8;i++){
      await page.locator('nav button').nth(i).click();
      const state=await read();
      assert.equal(state.id,i);assert.equal(state.mat,i);
      await page.click('#info');
      assert.ok(await page.locator('dialog').isVisible());
      refs.add(await page.locator('dialog a').first().getAttribute('href'));
      assert.match(await page.getAttribute('#reference','href'),/^https:\/\//);
      await page.click('#close');
    }
    assert.equal(refs.size,8);
    for(let i=0;i<10;i++){
      await page.locator('.swatches button').nth(i).click();
      assert.equal((await read()).mat,i);
    }
    await page.keyboard.press('2');
    assert.equal((await read()).mat,9);
    await page.click('#finish');assert.equal((await read()).mat,1);
    await page.click('#toggle');await page.waitForFunction(()=>window.__freeFolds.state().t===0);
    await page.locator('input').press('ArrowRight');assert.equal((await read()).t,.01);
    await page.mouse.click(518,330);await page.waitForFunction(()=>window.__freeFolds.state().t===1);
    await page.mouse.move(262,302);await page.mouse.down();await page.mouse.move(779,313);await page.mouse.up();
    assert.ok(Math.cos((await read()).yaw)<0);
    await page.mouse.wheel(0,-285);await page.waitForFunction(()=>window.__freeFolds.state().zoom>1.25);
    await page.click('#reset');assert.equal((await read()).zoom,1.04);
    await page.setViewportSize({width:390,height:809});
    await page.selectOption('select','3');await page.click('#next');
    assert.equal((await read()).id,4); await page.click('#prev');assert.equal((await read()).id,3);
  }
  assert.equal(await page.evaluate(()=>document.querySelector('canvas').getContext('webgl2').getError()),0);
  assert.deepEqual(errors,[]);
  console.log(embed?'嵌入、八件各 21 档网格与模拟触控检查通过':'八件作品、十种材质、来源笔记、键鼠和窄屏切换通过');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  try{await verify(browser,true);await verify(browser,false);}
  finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
