'use strict';
// 从实际离线页面取图。在空的排版目录执行。下游 PDF 使用这六张图。
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const path=require('node:path'),fs=require('node:fs');
const base=pathToFileURL(path.resolve(__dirname,'../../../assets/47-concentric-folds/index.html')).href;
(async()=>{
 const browser=await chromium.launch({args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist','--enable-webgl']});
 try{
    const page=await browser.newPage();
    await page.goto(base+'?film=1&embed=1&paused=1');
    await page.waitForFunction(()=>window.__concentric?.ready,null,{timeout:120000});
    const take=async(name,width,height,params,labels=false)=>{
       await page.setViewportSize({width,height});
       await page.evaluate(q=>__concentric.set(q),{device:labels?3:1,marks:labels,quality:1,play:false,...params});
       if(labels){
          const data=await page.evaluate(()=>__concentric.snapshot());
          fs.writeFileSync(name+'.jpg',Buffer.from(data.split(',')[1],'base64'));
       }else await page.screenshot({path:name+'.jpg',quality:98});
    };
    await take('plateHero',1640,775,{mode:0,index:0,t:3.9,coat:0,zoom:1.014});
    for(let index of [2,3])await take(index===2?'startIn':'startOut',950,622,{mode:1,index,coat:1,t:1.21});
    for(let t of [4.53,4.68])await take(t===4.53?'front3':'front2',336,251,{mode:2,index:0,coat:1,t},true);
    await take('outline',319,256,{mode:0,index:2,coat:1,t:3.9},true);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
