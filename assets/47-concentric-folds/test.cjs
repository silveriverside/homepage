'use strict';
// node test.cjs [本地完整文件名或完整站点网址] [--soft] [--layout]
const {chromium}=require('playwright'),assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const input=process.argv.slice(2).find(x=>!x.startsWith('--'))||path.join(__dirname,'index.html');
const base=/^(?:file|https?):/.test(input)?input:pathToFileURL(path.resolve(input)).href;
const local=base.startsWith('file:');
const software=process.argv.includes('--soft');
const layout=process.argv.includes('--layout');
const shots=process.argv.includes('--shots');
const target=[[["petal"],["petal"],["petal"]],[["inner","outer"],["sync"],["inner"],["outer"]],[["inner"],["inner"],["inner","later"]],[["inner","freein"],["outer","freeout"],["inner","held"],["freein","returning"],["freein","freeout"]],[["inner","outer"],["inner","matched"]],[["petal"],["petal"],["petal"]],[["later","narrow"],["before","across"],["later","before"],["narrow","across"]],[["aa","ab"],["bb","ba"],["cc","cd"],["dd","dc"],["aw","bw"]],[["mc","md"],["aa","mf"],["ma","mb"],["me","mb"],["ms","mn"]],[["xa","xb"],["xb","xc"],["xh","xe"],["xe","xf"],["xb","xd"],["xb","xg"],["xi","xj"]],[["ya","yb"],["yc","yd"],["ye","yf"],["yg","yh"]],[["zb"],["za","zb"],["zb","zc"],["zg","zh"],["zb","ze"],["zd","zf"],["zb","zi"]]];
const bounds=[[320,568],[360,640],[390,844],[414,896],[520,700],[568,320],[667,375],[844,390],[768,1024],[1024,768],[1280,720],[1920,1080]];
(async()=>{
const b=await chromium.launch({args:software?['--use-angle=swiftshader','--enable-unsafe-swiftshader','--enable-webgl']:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl','--enable-gpu']});
let errors=[],frames=0;
try{
 const p=await b.newPage({viewport:{width:1120,height:745},hasTouch:true});
 p.setDefaultTimeout(180000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text().slice(0,210))});
 p.on('request',r=>{if(local&&/^https?:/.test(r.url()))errors.push('离线请求 '+r.url())});
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())});
 const go=async query=>{
    await p.goto(base+'?paused=1&'+query);
    await p.waitForFunction(()=>window.__concentric?.ready||window.__concentric?.state().error);
    assert.equal(await p.evaluate(()=>__concentric.state().error),'');
 };
 const get=()=>p.evaluate(()=>__concentric.state());
 const set=async o=>{
   await p.evaluate(async v=>{await __concentric.set(v)},o);
   const z=await get();
   assert(z.ready&&!z.error,z.error);return z;
 };
 const check=async(strict=false)=>{
   const value=await p.evaluate(strict=>{
     const z=__concentric,state=z.state(),gl=z.room.gl;
     const bad=[],w=innerWidth,h=innerHeight,d=state.dpi;
     const info=name=>document.querySelector(name).getBoundingClientRect();
     const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>.35&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.35;
     if(!state.hidden){
       const buttons='#top button,.brand,#options button,.views button,h2,#help,.readout,#ticks button,#clock,#speed,#play,#again';
       const elems=[...document.querySelectorAll(buttons)].filter(n=>n.offsetWidth&&n.offsetHeight);
       const label=n=>n.id||n.title||n.innerText.slice(0,9);
       for(let i=0;i<elems.length;i++){
          const n=elems[i],r=n.getBoundingClientRect();
          if(r.left<-.3||r.right>w+.3||r.bottom>h+.3||r.top<-.3)bad.push(['视口外',label(n)]);
          if(n.scrollWidth>n.clientWidth+2)bad.push(['过宽',label(n),n.scrollWidth,n.clientWidth]);
          for(let j=i+1;j<elems.length;j++)if(overlap(r,elems[j].getBoundingClientRect()))bad.push(['相交',label(n),label(elems[j])]);
       }
       if(info('#frame').height<78)bad.push('画面高度');
     }
     for(const v of z.views){
        if(!v.sample.r.every(Number.isFinite))bad.push('读数');
        if(v.ridge&&Math.abs(v.ridge.p2p-v.sample.r[21])>.00042)bad.push('边缘起伏');
        if(state.mode===8){
            const a=v.track,q=v.sample.r;
            if(!a||a.q.length!==72||!Number.isFinite(a.local)||Math.abs(q[6]-a.mean)>.024||Math.abs(q[12]-a.memory)>1.e-6)bad.push(['局部角校验',a?.mean,q[6],a?.memory,q[12]]);
            if(!state.hidden&&v.box.fh>104*d&&!v.slider)bad.push('读数缺失');
        }
        if(state.mode>=9&&(state.mode!==11||state.t>=6)){
           const r=v.spin;
           if(!r||!Number.isFinite(r.amount)||Math.abs(r.amount-r.history)>.08||r.deviation>14.00001||r.amp<.04||r.memory<0)bad.push(['二波方向',v.key,r]);
           if(r&&Math.abs(v.sample.r[19]-r.amp)>.0002)bad.push(['波幅读数',v.key,r.amp,v.sample.r[19]]);
        }
        if(v.register){
          for(let i=0;i<3;i++){
             const q=v.register.stats[i],ref=Portrait.traces[state.index===1?1:0];
             if(q.n!==[32,28,64][i]||Math.abs(q.mean-ref.values[[2,4,8][i]])>.004)bad.push(['机位复投',i,q]);
          }
        }
        if(strict){
           const [l,y,u,a]=v.rect;
           let xMin=w*d,xMax=0,yMin=h*d,yMax=0;
           for(const pt of v.s.a){
             const [x,y]=v.view(pt);
             xMin=Math.min(xMin,x);xMax=Math.max(xMax,x);
             yMin=Math.min(yMin,y);yMax=Math.max(yMax,y);
           }
           const f=z.frame;
           if(xMin<l||xMax>l+u||yMin<Math.max(y,f.y)-2*d||yMax>Math.min(y+a,f.y+f.h)+2*d)bad.push(['模型边界',l,y,u,a,f,[xMin,xMax,yMin,yMax]]);
        }
     }
     return {bad,g:gl.getError(),mode:state.mode,index:state.index,t:state.t};
   },strict);
   assert.equal(value.g,0);
   assert.deepEqual(value.bad,[],JSON.stringify([p.viewportSize(),value]));
   frames++;
 };
 await go('');console.log(await p.evaluate(()=>__concentric.room.graphics));
 for(let embed of [0,1]){
    if(embed)await go('embed=1');
    let list=target.flatMap((v,m)=>v.map((_,k)=>[m,k]));
    if(software)list=[[0,0],[1,0],[2,2],[3,3],[4,1],[5,2],[6,3],[7,0],[8,0],[8,2],[8,4],[9,0],[9,3],[9,4],[10,0],[10,2],[10,3],[11,0],[11,2],[11,5]];
    for(const [mode,index] of list){
       const z=await set({mode,index,play:false});
       assert.equal(z.hidden,!!embed);
       assert.deepEqual(z.actors.map(v=>v.key),target[mode][index]);
       await check(true);
       const a=z.actors[0],b=z.actors[1];
       if(mode===2&&index===0){
          assert.equal(a.peaks,3);assert(a.r[19]>a.r[20]);
          for(let [t,n,l]of [[4.5,3,3],[4.5675,2,3],[4.5975,2,2]]){
             const x=(await set({t})).actors[0];assert.equal(x.peaks,n);assert.equal(x.local.length,l);
          }
       }
       if(mode===2&&index===2)assert.deepEqual(z.actors.map(q=>q.peaks),[2,3]);
       if(mode===3&&index===4)assert(a.q[5]-b.q[5]>8.4);
       if(mode===4&&index===1){
          assert(Math.abs(a.work/b.work-1)<.0015);assert(b.q[5]-a.q[5]>29);
       }
       if(mode===5)assert(z.registered&&a.stats.every(s=>s.n>0));
       if(mode===6&&index>=2)assert(index===2?a.q[5]<b.q[5]:a.q[5]>b.q[5]);
       if(mode===11){
          const init=await set({t:0});
          assert(init.actors.every(v=>!v.spin&&Math.max(...v.q)===0));
          const before=await set({t:5.9999999}),now=await set({t:6});
          for(const [i,v] of now.actors.entries()){
             assert(v.r[22]>.05&&before.actors[i].r[22]<.00001);
             assert(Math.abs(v.spin.amount)<.01&&v.spin.memory===0);
             for(let j=1;j<=12;j++)assert(Math.abs(v.r[j]-before.actors[i].r[j])<.0002);
          }
          const last=await set({s:1});
          assert.equal(last.t,11.4);
          const ends={za:.1423158,zb:90.16305,zc:-89.83918,zd:90.1449,ze:89.97675,zf:89.99738,zg:.15917,zh:90.15114,zi:90.13262};
          for(const v of last.actors){
            assert(Math.abs(v.spin.amount-ends[v.key])<.006,JSON.stringify(v.spin));
            assert(Math.abs(v.spin.memory-(v.key==='zf'?1.491794:0))<.00001);
          }
       }
       if(mode===10){
          const init=await set({t:0});
          assert(init.actors.every(v=>Math.abs(v.spin.amount)<.002));
          if(index===2){
             const mid=await set({t:2.06});
             assert(mid.actors.every(v=>Math.abs(v.spin.amount-45.03)<.2));
          }
          const last=await set({s:1});
          assert.equal(last.t,index===3?10.8:16.2);
          const ends=[[-45.029245,44.970777],[-45.02923,44.97076],[-.14035,89.99948],[89.9988,-.03668]];
          for(const [i,v] of last.actors.entries()){
             assert(Math.abs(v.spin.amount-ends[index][i])<.004,JSON.stringify(v.spin));
             assert(v.spin.memory===0);
          }
       }
       if(mode===9){
          const init=await set({t:0});
          assert(init.actors.every(v=>Math.abs(v.spin.amount)<.002&&v.spin.memory===0));
          if(index===2||index===3){
            const before=await set({t:5.4-.000001}),after=await set({t:5.4});
            assert(before.actors.every(v=>v.r[22]<.00001&&Math.abs(v.spin.amount-90)<.03));
            assert(after.actors[1].r[22]>1.02);
            if(index===2)assert(after.actors[0].r[22]<1.e-6);
          }
          const end=await set({s:1});
          assert.equal(end.t,[5.4,5.4,10.8,10.8,5.4,5.4,10.8][index]);
          const angles=[[.601,90],[90,-90],[90,0],[0,180],[90,90.339],[90,90.015],[0,90]];
          for(const [i,v] of end.actors.entries()){
            assert(Math.abs(v.spin.amount-angles[index][i])<.014,JSON.stringify(v.spin));
            assert(Math.abs(v.spin.memory-(index===4&&i?5.05051:0))<.00002);
          }
          await check(true);
       }
       if(mode===8){
          const last=await set({s:1});
          assert.equal(last.t,index===0?32.4:index===1?5.4:16.2);
          const [u,v]=last.actors;
          if(index===0){assert.deepEqual(u.track.p,v.track.p);assert(Math.abs(u.q[5]-v.q[5]-3.91148)<.00002)}
          if(index===1){assert(Math.max(...v.track.p)-Math.min(...v.track.p)<1.e-10);assert(Math.abs(u.track.memory-v.track.memory)<1.e-9)}
          if(index===2||index===3){assert(Math.abs(v.q[5]-47.16285)<1.e-4);assert(Math.abs(u.q[5]-(index===2?28.65717:38.83369))<.001)}
          if(index===4){assert(Math.abs(v.q[5]-31.54341)<1.e-4);assert(Math.abs(u.q[5]-30.53219)<1.e-4)}
          await check(true);
       }
       if(mode===7){
          const init=await set({t:0}),last=await set({t:5.4});
          assert.equal(last.t,5.4);
          if(index<4){
             assert(Math.abs(init.actors[0].q[5]-init.actors[1].q[5])<1e-6);
             assert(await p.evaluate(()=>{const [x,y]=__concentric.tracks.map(q=>q.sample(0,new Float32Array(q.n*3)).X);return x.every((v,i)=>v===y[i])}));
             assert(Math.abs(last.actors[0].q[5]-last.actors[1].q[5])>8);
          }else assert(last.actors.every(v=>Math.abs(v.q[5])<.002));
       }
       if(!software)for(const s of [0,.165,.39,.59,.8,1]){await set({s});await check(true)}
    }
    console.log(embed?'嵌入':'普通',frames,'个状态');
 }
 if(!software){
   for(let embed of [0,1]){
      await go('mode=9&case=3&paused=1&t=5.8&marks=1&embed='+embed);
      const start=await get(),line=start.actors[1].scan,u=start.dpi;
      assert(line);
      const move=ratio=>p.mouse.move((line.lo+line.w*ratio)/u,(line.from+line.to)/2/u);
      await move(.34);await p.mouse.down();await move(.895);await p.mouse.up();
      await p.waitForFunction(()=>Math.abs(__concentric.state().t-9.666)<.08);
      await check(true);
      await go('mode=8&case=0&t=1.34&segment=3&marks=1&embed='+embed);
      let snap=await get(),bar=snap.actors[0].slider,d=snap.dpi;
      assert.equal(snap.segment,3);assert(bar&&d);
      const pos=(i,chart=bar)=>[(chart.lo+(i+.5)*chart.w/72)/d,(chart.from+chart.to)/2/d];
      await p.mouse.move(...pos(10));await p.mouse.down();await p.mouse.move(...pos(46),{steps:4});await p.mouse.up();
      await p.waitForFunction(()=>__concentric.state().segment===46);
      assert.equal((await get()).turn,snap.turn);
      await p.keyboard.press('ArrowUp');
      await p.waitForFunction(()=>__concentric.state().segment===47);
      const coords=pos(64,snap.actors[1].slider);
      await p.touchscreen.tap(...coords);
      await p.waitForFunction(()=>__concentric.state().segment===64);
      await p.waitForTimeout(450);
      const x=await get();
      assert.equal(x.play,false);
      assert.ok(x.actors.every(a=>a.track.q[64]===a.track.local));
   }
   await go('mode=7&case=0&t=5.4&embed=1&marks=1');
   await p.tap('#surface',{position:{x:512,y:365}});
   await p.waitForFunction(()=>__concentric.state().play&&__concentric.state().t<.3);
   await p.tap('#surface',{position:{x:512,y:365}});
   await p.waitForFunction(()=>!__concentric.state().play);
   await go('');
   await p.mouse.move(410,324);await p.mouse.down();await p.mouse.move(490,366,{steps:6});await p.mouse.up();
   assert(Math.abs((await get()).turn)>1);
   await p.mouse.wheel(0,-220);await p.waitForFunction(()=>__concentric.state().zoom>1);
   await p.click('#reset');assert.equal((await get()).turn,0);
   await p.click('#play');await p.waitForFunction(()=>__concentric.state().t>.02&&__concentric.state().t<1.1);
   await p.click('#play');assert(!(await get()).play);
   await p.click('#finish');
   for(let j=0;j<7;j++){
      await p.locator('#swatches button').nth(j).click();assert.equal((await get()).coat,j);
   }
   const control=(id)=>p.click('#'+id);
   await control('grid');await control('area');await control('pin');await p.keyboard.press('Escape');await control('trace');
   const a=await get();assert(a.grid&&a.stress&&a.trim&&!a.pin);
   await control('cam');assert.equal((await get()).pose,1);
   await p.locator('#nav button').nth(3).click();
   await p.waitForFunction(()=>__concentric.ready&&__concentric.state().mode===3);
   await p.locator('#options button').last().click();
   await p.waitForFunction(()=>__concentric.ready&&__concentric.state().index===4);
   await p.click('#ticks button:last-of-type');assert.equal((await get()).s,1);
   await p.keyboard.press('ArrowLeft');assert((await get()).s<1);
   await p.keyboard.press('h');assert((await get()).hidden);
   await p.tap('#leave');assert(!(await get()).hidden);
   await control('guide');assert(await p.isVisible('#notes'));await p.keyboard.press('Escape');
   await control('speed');assert.equal((await get()).speed,1.5);
   await set({mode:0,index:2,grid:false,trim:false,stress:false,t:3.9});
   assert(await p.evaluate(()=>__concentric.views[0].meridian.xy.length===15));
   // 合成双指只检查浏览器事件。
   const cdp=await p.context().newCDPSession(p);
   const touch=(type,x=0)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x:440-x,y:267,id:0},{x:440+x,y:267,id:1}]:[]});
   await touch('touchStart',52);await touch('touchMove',84);await touch('touchEnd');
   assert((await get()).zoom>1.4);
   await set({mode:5,index:0,pose:0,t:3.9,zoom:1});
   await p.mouse.move(374,268);await p.mouse.down();await p.mouse.move(426,280);await p.mouse.up();
   await p.waitForFunction(()=>!__concentric.state().registered);await control('reset');
   await p.waitForFunction(()=>__concentric.state().registered);
   console.log('相机、播放、折痕、截线、键盘和合成触摸通过');
   if(layout){
     for(const [width,height]of bounds){
        await p.setViewportSize({width,height});
        for(let [mode,index]of [[0,0],[0,2],[1,0],[2,0],[2,1],[2,2],[3,0],[3,4],[4,1],[5,1],[5,2],[6,0],[6,3],[7,0],[7,4],[8,0],[8,3],[8,4],[9,0],[9,1],[9,2],[9,3],[9,4],[9,5],[9,6],[10,0],[10,1],[10,2],[10,3],[11,0],[11,1],[11,2],[11,3],[11,4],[11,5],[11,6]]){
            await set({mode,index,play:false,pose:0});
            await p.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
            await check(true);
            if(shots)await p.screenshot({path:path.resolve('six-'+width+'-'+mode+'-'+index+'.png')});
        }
     }
   }
 }
 assert.deepEqual(errors,[]);
 console.log('无浏览器异常，合计',frames);
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
