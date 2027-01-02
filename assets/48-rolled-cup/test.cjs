'use strict';
// 在仓库指定的 Playwright 环境运行。网页本身不依赖 Node。
const {chromium}=require('playwright');
const {pathToFileURL}=require('url');
const path=require('path'),assert=require('assert/strict');
const flags=new Set(process.argv.slice(2));
const soft=flags.has('--soft'),layout=flags.has('--layout'),live=flags.has('--live');
const url=live?'https://silveriverside.github.io/homepage/assets/48-rolled-cup/index.html':pathToFileURL(path.join(__dirname,'index.html')).href;
let states=0;
async function boot(b,w,h,q,errors,touch=false){
 const p=await b.newPage({viewport:{width:w,height:h},hasTouch:touch});
 p.setDefaultTimeout(soft?170000:36000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,300))});
 p.on('request',r=>{if(!r.url().startsWith(url.slice(0,-10)))errors.push('意外请求 '+r.url().slice(0,126))});
 await p.goto(url+'?'+q);
 await p.waitForFunction(()=>document.documentElement.dataset.ready||!document.getElementById('problem').hidden);
 assert.deepEqual(errors,[]);
 return p;
}
async function samples(p,points,render=true){
 const report=await p.evaluate(({points,render})=>{
    const gl=document.querySelector('#cup').getContext('webgl2');
    const states=[];
    const el=t=>document.querySelector(t);
    let last=-1,prev=-1,prevMat=-1,prevStat=-1;
    const P=window.cupStudy;
    const root=document.documentElement;
    for(let [m,i,t,variant=0,stat=0] of points){
       if(m!==last){P.set('mode',m);prev=-1;last=m;prevMat=-1;prevStat=-1}
       if(i!==prev){P.set('choice',i);prev=i}
       if(prevMat!==variant){P.set(m===7?'fit':'finish',variant);prevMat=variant}
       if(prevStat!==stat){P.set('stat',stat);prevStat=stat}
       P.seek(t);
       const info=P.inspect();
       if(info.play||info.mode!==m||info.case!==i||Math.abs(info.t-t)>1.e-9)throw Error('时间或模式不符');
       const problem=el('#problem');
       if(!problem.hidden)throw Error(problem.textContent);
       if(/NaN|undefined|Infinity/.test(document.body.innerText+el('#trace').innerHTML+el('#graphic').innerHTML))throw Error('无效读数');
       const C=el('#cup');
       if(!C.width||!C.height||gl.isContextLost()||gl.getError())throw Error('WebGL 状态异常');
       if(root.scrollWidth>innerWidth+1||root.scrollHeight>innerHeight+1)throw Error('页面越界 '+innerWidth+' '+innerHeight);
       if(el('#desk').scrollWidth>el('#desk').clientWidth+1&&el('#desk').offsetWidth>0)throw Error('说明越界');
       if(m===7&&el('#trace').childElementCount<20)throw Error('测点丢失');
       if((m===6||m===5)&&info.shots.length!==3)throw Error('未显示三只杯子');
       if(m===5&&t===1){
          const a=info.series.map(p=>p.e[1]);
          if(Math.max(...a)-Math.min(...a)>1.e-5)throw Error('三次形状不匹配');
       }
       if(m===6&&t===1){
          if(i===0){
            const a=info.series.map(p=>p.e[1]*180/Math.PI);
            for(let [j,b] of [24.994,29.902,29.806].entries())if(Math.abs(a[j]-b)>.001)throw Error('再压结果不符');
          }
          if((i===1||i===2)&&info.series.some(p=>p.damage>1.e-10))throw Error('轻载出现塑性变化');
       }
       if(render){
          const pg=new Uint8Array(4*gl.drawingBufferWidth*gl.drawingBufferHeight);
          gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pg);
          let a=0,r=0,b=0,c=0;
          for(let k=0;k<pg.length;k+=44){
             a+=pg[k]>70||pg[k+1]>70||pg[k+2]>70;
             r+=pg[k];b+=pg[k+2];c+=pg[k+1];
          }
          if(a<10||!r||!c||!b)throw Error('空画面 '+[m,i,t,a].join(' '));
          states.push([r,c,b]);
       }else states.push([m,i]);
    }
    return states;
 },{points,render});
 states+=report.length;
 return report;
}
function points(){
 const out=[];
 const put=(m,i,ts,v=0,z=0)=>{for(let t of ts)out.push([m,i,t,v,z])};
 if(soft){
    for(let i=0;i<8;i++)put(i,0,[i===2?.42:i===1?.34:1]);
    return out;
 }
 for(let i=0;i<7;i++)put(0,0,[1],i);
 for(let i=0;i<3;i++){
    put(0,i,[0,.068,.16,.214,.228,.312,.427,.513,.562,.629,.697,.736,.85,.98,1]);
    put(1,i,[.002,.12,.175,.231,.397,.555,.674,.85,1]);
    put(2,i,[0,.165,.265,.39,.5,.675,.816,.923,.998]);
    put(3,i,[0,.15,.274,.45,.613,.895,1]);
 }
 for(let i=0;i<4;i++)put(4,i,[0,.128,.318,.468,.544,.586,.635,.95,1]);
 for(let i=0;i<3;i++)put(5,0,[0,.2,.39,.55,.635,1],0,i);
 for(let i=0;i<6;i++){
    for(let z=0;z<3;z++)put(6,i,[0,.265,.49,.59,.72,1],0,z);
    for(let j=0;j<5;j++)put(7,i,[1],j);
 }
 return out;
}
async function drive(p){
 const a=()=>p.evaluate(()=>cupStudy.inspect());
 await p.locator('[data-key=mode][data-value="4"]').click();
 await p.locator('[data-key=choice][data-value="2"]').click();
 await p.evaluate(()=>cupStudy.seek(.5));
 for(let [ctrl,v] of [['scale',7],['yield',0],['rate',2]]){
    await p.locator('[data-tune='+ctrl+']').evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}))},v);
 }
 let r=await a();
 assert.equal(r.rate,1.5);assert.equal(r.scale,7);assert.equal(r.yield,0);assert.equal(r.case,2);
 await p.locator('#mark').click();assert.equal((await a()).grid,true);
 await p.locator('#light').click();assert.equal(await p.locator('#lightbox').isVisible(),true);
 await p.locator('#sun').focus();await p.keyboard.press('End');
 assert.equal(await p.inputValue('#sun'),'180');
 await p.locator('#relight').click();assert.equal(await p.inputValue('#sun'),'0');
 await p.locator('.viewportTools #light').click();
 const area=await p.locator('#cup').boundingBox();
 const x=area.x+area.width*.4,y=area.y+area.height*.49;
 await p.mouse.move(x,y);await p.mouse.down();
 await p.mouse.move(x+78,y+30,{steps:4});await p.mouse.up();
 assert.ok(Math.abs((await a()).drag.x)>10);
 await p.mouse.wheel(0,-260);await p.waitForFunction(()=>cupStudy.inspect().drag.zoom>1);
 await p.locator('#home').click();assert.equal((await a()).drag.zoom,1);
 await p.locator('#wide').click();
 assert.equal(await p.locator('header').isVisible(),false);
 await p.keyboard.press('Escape');
 assert.equal(await p.locator('header').isVisible(),true);
 await p.locator('#speed').click();assert.equal(await p.locator('#speed').innerText(),'0.5×');
 await p.locator('#play').click();
 await p.waitForFunction(()=>cupStudy.inspect().t>.508);
 await p.locator('#play').click();assert.equal((await a()).play,false);
 await p.locator('#time').focus();await p.keyboard.press('End');assert.equal((await a()).t,1);
 await p.locator('[data-key=mode][data-value="7"]').click();
 await p.locator('#model').selectOption('1');
 await p.locator('[data-key=choice][data-value="5"]').click();
 await p.locator('#points').uncheck();
 await p.waitForFunction(()=>document.getElementById('trace').childElementCount===0);
 await p.locator('#points').check();
 await p.waitForFunction(()=>document.getElementById('trace').childElementCount>20);
 assert.equal((await a()).fit,1);
 await p.locator('#info').click();assert.equal(await p.locator('dialog').isVisible(),true);
 await p.keyboard.press('Escape');
}
async function main(){
 const b=await chromium.launch({args:soft?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
 const errors=[];
 try{
 if(layout){
    const p=await boot(b,390,844,'paused=1',errors,true);
    for(let [w,h] of [[320,568],[360,710],[390,844],[412,915],[540,900],[768,1024],[920,493],[740,360],[866,610],[1024,700],[1280,780],[1720,1050]]){
       await p.setViewportSize({width:w,height:h});
       const list=[];
       for(let mode=0;mode<8;mode++)for(let t of [.34,1])list.push([mode,mode===1?1:0,t]);
       await samples(p,list,false);
    }
    await p.setViewportSize({width:390,height:844});
    await p.tap('[data-key=mode][data-value="6"]');
    await p.tap('#more');assert.equal(await p.locator('#graphic').isVisible(),true);
    await p.tap('#more');assert.equal(await p.locator('#graphic').isVisible(),false);
    await p.tap('[data-key=finish][data-value="3"]');
    assert.equal(await p.evaluate(()=>cupStudy.inspect().finish),3);
    await p.close();
 }else{
    for(let e of [false,true]){
       const p=await boot(b,e?720:1230,e?505:787,'paused=1&embed='+Number(e),errors);
       assert.equal(await p.locator('header').isVisible(),!e);
       const list=points(),all=[];
       for(let i=0;i<list.length;i+=26)all.push(...await samples(p,list.slice(i,i+26)));
       if(!soft)assert.equal(new Set(all.slice(0,7).map(x=>x.join('-'))).size,7);
       if(!soft&&!e)await drive(p);
       await p.close();
       console.log(e?'嵌入':'普通',all.length);
    }
 }
 assert.deepEqual(errors,[]);
 console.log('共检验',states,'个状态');
 }finally{await b.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
