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
 await p.goto(base+'?'+q);if(errors.length)throw Error(errors[0]);await p.waitForFunction(()=>window.__returnYield?.ready);
 return p;
}
async function read(p){
 const s=await p.evaluate(()=>window.__returnYield.state());
 assert.equal(s.gl,0);assert.ok(s.err<2e-8);
 assert.ok(s.t>=-4&&s.t<=s.end+1e-8);
 assert.ok(s.q>=-.0001&&s.q<=s.qTop+.000001);
 if(s.t>=0)assert.ok(s.q>=s.min-4e-8);
 assert.ok([0,2,3,4].includes(s.count));
 return s;
}
async function shot(p,id,full=false){
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const m=await p.evaluate(()=>[document.body.scrollWidth-innerWidth,document.querySelector('aside').scrollWidth-document.querySelector('aside').clientWidth,
 document.querySelector('article').scrollWidth-document.querySelector('article').clientWidth,document.querySelector('#stage').clientHeight]);
 const s=await read(p);console.log(id,...m,s.count,Math.round(s.ms),s.q.toFixed(6));
 assert.ok(m[0]<=1&&m[1]<=2&&m[2]<=2&&m[3]>110);
 await p.screenshot({path:join(shots,'return-'+id+'.jpg'),quality:94,fullPage:full});
 return s;
}
(async()=>{
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
 {
 const t=await open(b,1440,900,'case=1&paused');
 const go=(id,i=0)=>t.locator('#'+id+' button').nth(i).click();
 await t.click('#explore');let z=await shot(t,'tune');
 assert.ok(z.tuned&&z.count===3&&z.rise>0);
 near(z.crit,.00042300727,3e-8);near(z.cut,.54205398);
 await go('drives',1);z=await shot(t,'tune-base');assert.equal(z.count,4);near(z.gap,3.86786659,.0002);
 await go('drives',3);z=await shot(t,'tune-zero');near(z.gap,0);assert.equal(z.rise,0);
 await go('drives',2);await go('airJump',1);z=await shot(t,'tune-crit');near(z.gap,0);near(z.c,z.crit,1e-10);
 await go('airJump',2);z=await shot(t,'tune-loss');assert.ok(z.gap>.4);
 await go('dist',0);z=await shot(t,'tune-change');assert.equal(z.count,3);
 await go('dist',2);z=await shot(t,'tune-far');assert.equal(z.count,4);
 for(const [d,n]of [[0,3],[10.8,4],[21.6,4]]){
   await t.click('#where');z=await shot(t,'tune-u'+n+'-'+Math.round(d));
   assert.equal(z.count,n);near(z.mm,d);near(z.c,.00046,1e-9);
 }
 await t.click('#examine');await shot(t,'tune-table');await t.click('#close');
 for(let i=1;i<5;i++){
   await t.selectOption('#factor',{index:i});z=await shot(t,'tune-factor-'+i);
   assert.equal(z.factor,i);assert.equal(z.count,i===4?4:3);
   if(i===4){assert.equal(z.cut,null);near(z.gap,3.86786659,.001)}
   else{assert.ok(z.crit>0);await go('drives',3);z=await shot(t,'tune-limit-'+i);near(z.gap,0);near(z.q,z.qCenter,1e-7)}
 }
 await t.selectOption('#factor',{index:3});
 const maxDiff=await t.evaluate(async()=>{
   const api=__returnYield;
   let err=0,n=0;
   for(let k=0;k<5;k++)for(const v of [-2,2]){
     api.configure({factor:k,delta:v,c:0,t:'end'});
     await new Promise(r=>requestAnimationFrame(r));
     const s=api.state();
     if(s.gl||s.count!==((v>0?[0,3]:[1,2]).includes(k)?3:4))throw Error('越界判断 '+[k,v,s.count]);
     if(s.crit!=null){
       api.configure({c:s.crit,t:'end'});await new Promise(r=>requestAnimationFrame(r));
       const p=api.state();err=Math.max(err,Math.abs(p.min-p.qCenter));n++;
       if(p.gap!==0)throw Error('未触界 '+[k,v,p.gap]);
     }
   }
   return [n,err]
 });
 console.log('两端点',maxDiff);assert.equal(maxDiff[0],4);assert.ok(maxDiff[1]<3e-8);
 await t.click('#leaveBench');z=await shot(t,'tune-reset');assert.ok(!z.tuned);near(z.gap,3.86786659,.0002);await t.close();
 const m=await open(b,375,764,'tune=2&delta=-1&close&paused',true);z=await shot(m,'tune-phone',true);assert.equal(z.count,3);
 await m.tap('#airJump button:nth-child(2)');z=await shot(m,'tune-phone-cut',true);near(z.gap,0);
 for(const w of [320,775,992,1280]){
  await m.setViewportSize({width:w,height:794});await shot(m,'tune-width-'+w,true);
 }
 await m.close();
 const e=await open(b,750,490,'embed=1&tune=0&delta=1&close&lens&labels&paused');z=await shot(e,'tune-embed');assert.equal(z.count,3);
 assert.ok(!await e.locator('#testBench').isVisible());await e.close();
}
 const p=await open(b,1440,900,'paused');
 const ctrl=id=>p.click('#'+id),group=(id,i)=>p.locator('#'+id+' button').nth(i).click();
 const preset=i=>group('starts',i),event=i=>group('jumpList',i),bound=i=>group('jumps',i);
 let s=await shot(p,'desk');assert.equal(s.count,4);
 await preset(1);s=await shot(p,'gap');near(s.gap,3.86786659,.0002);
 await ctrl('plain');await shot(p,'flat');await ctrl('plain');
 await group('plots',1);await shot(p,'angle');
 await ctrl('numbers');await shot(p,'numbers');await ctrl('close');
 await preset(2);s=await shot(p,'ends');assert.equal(s.count,2);assert.ok(s.detail);await ctrl('detail');s=await shot(p,'end-wide');assert.ok(!s.detail);
 await bound(1);s=await shot(p,'limit');assert.equal(s.count,0);near(s.mm,16.30466454,.000002);
 await bound(0);s=await shot(p,'left');assert.equal(s.count,2);near(s.bands[0][1]*180,.364201,.00002);
 await bound(2);s=await shot(p,'right');assert.equal(s.count,0);
 await preset(3);await shot(p,'burn');await ctrl('far');s=await shot(p,'other');assert.equal(s.count,0);
 await ctrl('home');await event(0);s=await shot(p,'start');near(s.q,0);
 await event(1);s=await shot(p,'peak');near(s.q,1.08);
 await event(2);s=await shot(p,'touch');assert.equal(s.count,0);
 await event(3);s=await shot(p,'inside');assert.equal(s.count,2);
 await group('plots',2);await shot(p,'timing');await event(4);
 await group('plots',0);await ctrl('focus');s=await shot(p,'zoom');
 await ctrl('focus');
 const at=await p.locator('#stage').boundingBox();
 await p.mouse.click(at.x+s.center[0],at.y+s.center[1]);
 s=await shot(p,'pick');near(s.pick,90,.65);
 const pick=await p.locator('#band').boundingBox();
 await p.mouse.click(pick.x+.2*pick.width,pick.y+pick.height*.5);s=await shot(p,'probe');assert.ok(s.pick>=24&&s.pick<=40);
 await ctrl('method');await shot(p,'data');await ctrl('close');
 const pt=await p.locator('#map').boundingBox();
 await p.mouse.click(pt.x+.83*pt.width,pt.y+.15*pt.height);s=await shot(p,'map');assert.ok(s.c>.9&&s.count===0);
 await p.keyboard.press('ArrowDown');await p.waitForFunction(c=>window.__returnYield.state().c<c,s.c);
 await p.selectOption('#finish',{index:6});await ctrl('color');s=await shot(p,'meteor');assert.equal(s.color,false);
 await ctrl('color');await ctrl('plain');s=await shot(p,'map-flat');assert.ok(s.align);
 await ctrl('reset');s=await shot(p,'map-reset');assert.equal(s.align,false);
 await event(1);await ctrl('play');await p.waitForFunction(()=>__returnYield.state().t>0);await ctrl('play');s=await shot(p,'move');assert.ok(!s.playing&&s.t>0);
 await ctrl('home');await event(1);
 const check=await p.evaluate(()=>{
   const r=track;
   let err=0,elapsed=0,last=0,n=0;
   for(let j=0;j<=64;j++){
     const t=r.t*j/64;
     const z=atTime(r,t);
     if(j&&z.q>last)throw Error('回程失去单调性');
     last=z.q;
     if(!j)continue;
     const s=sheetData(paper,z.q,state.far,96);
     for(const row of s.g.rails){
       for(let k=1;k<row.length;k++){
         const [a,b]=row[k-1],[c,d]=row[k];
         for(const [l,m]of [[a,b],[a,c],[a,d],[b,c],[b,d],[c,d]]){
           const u=Math.hypot(l[0]-m[0],l[1]-m[1],l[2]-m[2]),v=Math.hypot(l[3]-m[3],l[4]-m[4]);
           err=Math.max(err,Math.abs(u/v-1));n++;
         }
       }
     }
   }
   return {n,err};
 });
 console.log('抽查中间姿态',check);assert.ok(check.err<2e-12);
 for(const width of [1241,981,980,741,740,468,386]){
   await p.setViewportSize({width,height:782});await shot(p,'fit-'+width);
 }
await p.close();
 const m=await open(b,390,844,'paused',true);await shot(m,'phone',true);
 await m.tap('#starts button:nth-child(2)');await m.waitForFunction(()=>document.getElementById('stage').getBoundingClientRect().top>=-1);s=await shot(m,'phone-gap',true);near(s.gap,3.86786659,.0002);
 const rect=await m.locator('#stage').boundingBox();
 const client=await m.context().newCDPSession(m);
 const touch=(type,pts)=>client.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x:x+rect.x,y:y+rect.y,id}))});
 await touch('touchStart',[[105,100],[217,100]]);await touch('touchMove',[[82,105],[264,105]]);await touch('touchEnd',[]);
 await m.waitForFunction(()=>__returnYield.state().zoom>1.35);await shot(m,'pinch');
 await m.close();
 const tiny=await open(b,320,664,'case=2&paused',true);await shot(tiny,'tiny',true);await tiny.close();
 const sample=await open(b,800,600,'embed=1&lens&labels&paused&case=1');await shot(sample,'preview');await sample.close();
 const mini=await open(b,328,308,'embed=1&labels&lens&paused');await shot(mini,'mini');
 assert.equal(await mini.locator('header').first().isVisible(),false);
 await mini.close();
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);console.log('回程界限与交互检查通过');
 }finally{await b.close()}
})().catch(e=>{console.error(e);console.error(errors);process.exitCode=1});
