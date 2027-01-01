'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright'),{pathToFileURL}=require('node:url');
const {designs}=require('./fold.cjs');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const csv=name=>fs.readFileSync(path.join(__dirname,name+'.csv'),'utf8').trim().split(/\r?\n/).slice(1).map(s=>s.split(','));
const main=csv('逐帧核算'),drift=csv('快门抖动');
const read=(s,end=';\n')=>{
 const i=html.indexOf(s)+s.length;return JSON.parse(html.slice(i,html.indexOf(end,i)))
};
assert.deepEqual(read('const designs='),designs);
assert.deepEqual(read('const jitterRows='),drift);
const target=pathToFileURL(path.join(__dirname,'index.html')).href;
const dir=path.resolve(__dirname,'../../shots/folding/between');
const shots=process.argv.includes('--shots'),soft=process.argv.includes('--cpu');
if(shots)fs.mkdirSync(dir,{recursive:true});
const errors=[],requests=[];
const state=p=>p.evaluate(()=>window.__between.state());
async function save(p,k){
 if(shots)await p.screenshot({path:path.join(dir,k+'.jpg'),quality:95,type:'jpeg'})
}
async function loaded(browser,query='',mobile=false){
 const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1392,height:902},hasTouch:mobile,isMobile:mobile,offline:true});
 p.setDefaultTimeout(165000);
 p.on('pageerror',e=>errors.push(e.message));
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
 await p.goto(target+query);
 await p.waitForFunction(()=>!!window.__between?.ready);
 return p
}
async function check(p){
 const v=await p.evaluate(()=>{
   const a=window.__between,s=a.state();
   const g=a.host.getContext('webgl2'),{width:w,height:h}=a.host;
   const pix=new Uint8Array(w*h*4);
   g.readPixels(0,0,w,h,g.RGBA,g.UNSIGNED_BYTE,pix);
   let lo=255,hi=0,sample=0,lit=[0,0];
   for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3){
     const i=(y*w+x)*4,L=Math.max(pix[i],pix[i+1],pix[i+2]);
     if(L>65)lit[x<w/2?0:1]++;hi=Math.max(hi,L);lo=Math.min(lo,L);sample++
   }
   return {s,range:hi-lo,lit:lit.map(k=>k/sample),error:g.getError(),overflow:document.body.scrollWidth-innerWidth,
    side:document.querySelector('aside').scrollWidth-document.querySelector('aside').clientWidth}
 });
 assert(v.s.gl===0&&v.error===0&&!v.s.error,JSON.stringify(v));
 assert(v.range>40&&Math.min(...v.lit)>.001,JSON.stringify(v));
 assert(v.overflow<2&&v.side<2,JSON.stringify(v));
 return v.s
}
const set=(p,s)=>p.evaluate(s=>window.__between.set(s),s);
async function verify(p){
 const n=await p.evaluate(({data,shakes})=>{
   const a=window.__between,{bank}=a.api(),names=['翻影','折页','双檐','回书'];
   for(let r of data){
     const z=a.trial(bank,names.indexOf(r[0]),+r[2],+r[3]*4,r[1]==='两点投影'?1:0);
     const list=[z.caught,z.strong,...z.later];
     if(list.some((x,j)=>Math.abs(x.part-Number(r[4+2*j]))>1e-9||x.all!==!!Number(r[5+2*j]))||
        z.diff.prefix!==+r[13]||z.diff.single!==+r[12])throw Error('主表不符 '+r);
   }
   let length=0;
   for(let r of shakes){
     const z=a.trial(bank,names.indexOf(r[0]),+r[2],+r[3]*4,r[1]==='两点投影'?1:0);
     const {D,curves:[A,B],T}=z;
     for(let k=0;k<+r[4];k++){
       const bounds=[A,B].map((c,j)=>c.range((k+r[7+j]/r[10])*D,(k+(+r[7+j]+ +r[9])/r[10])*D));
       const [[l,h],[u,v]]=bounds;
       if(Math.max(l-v,u-h)>2*T+1e-4)throw Error('窗口不符');
       length++
     }
   }
   return [data.length,shakes.length,length]
 },{data:main,shakes:drift});
 assert.deepEqual(n.slice(0,2),[416,123]);console.log('主表、抖动和逐帧共存',n)
}
(async()=>{
 const browser=await chromium.launch({args:['--use-gl=angle',soft?'--use-angle=swiftshader':'--use-angle=d3d11','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 try{
   const p=await loaded(browser);
   await p.evaluate(()=>window.__between.stop());await verify(p);
   await check(p);await save(p,'work');
   const key=(k,v)=>p.locator('[data-key='+k+'][data-v="'+v+'"]').click();
   const act=k=>p.locator('[data-act='+k+']').click();
   for(let id=0;id<4;id++){
     await key('id',id);await key('order',1);
     const q=(await check(p)).q.flat();
     assert(q.every(n=>Math.abs(n-.72)<1e-10));
     await p.locator('#focusin').click();
     const {q:[a,b]}=await check(p),j=[2,1,0,1][id];
     assert(a[j]>.72&&b[j]<.72);await save(p,'rise'+id);
     await p.locator('#focusin').click()
   }
   await key('id',2);
   await key('mode',1);
   assert.equal((await state(p)).first,0);
   await act('jump');let x=await check(p);
   assert(x.first===1&&Math.abs(x.coverage-.6571116048817943)<1e-9);
   await save(p,'catch');
   await key('strict',true);
   assert(Math.abs((await state(p)).strictCoverage-.24987952527)<1e-9);
   await key('unit',1);assert.equal((await state(p)).coverage,0);
   await p.selectOption('[data-select=err]','0.5');
   await p.selectOption('[data-select=m]','4');await key('f',4);
   await p.locator('#graphMode').click();await p.locator('#focusin').click();
   assert(await p.isVisible('#print'));await save(p,'blur');
   await key('mode',2);await key('id',1);await set(p,{t:.1});
   let v=await check(p);assert(v.signals[0]>0&&v.signals[1]<0);
   await save(p,'twoPoints');
   const rect=await p.locator('#pad').boundingBox(),xx=rect.x+.65*rect.width,yy=rect.y+.44*rect.height;
   await p.mouse.move(xx,yy);await p.mouse.down();await p.mouse.move(xx+112,yy+40,{steps:4});await p.mouse.up();
   await p.mouse.wheel(0,-84);await p.waitForTimeout(260);
   let moved=await check(p);
   assert(moved.zoom>1&&moved.yaw>25);assert.deepEqual(moved.signals,v.signals);
   await p.locator('#home').click();await key('id',2);
   assert.equal((await state(p)).angle,30);
   const p1=(await state(p)).signals[0];
   await key('angle',0);
   assert(Math.abs(p1/(await state(p)).signals[0]-Math.sqrt(.75))<1e-8);
   await key('mode',3);await act('example');
   x=await check(p);
   assert(x.single===5&&x.prefix===2&&x.match[0]&&!x.match[1]);
   await p.locator('#next').click();await p.waitForTimeout(240);await save(p,'equal');
   await p.locator('#jitter').click();x=await check(p);
   assert(x.jitter&&x.match[0]&&x.match[1]);
   await save(p,'shake');
   await key('mode',0);await key('order',1);
   await p.locator('#play').click();await p.waitForFunction(()=>window.__between.state().t>.002);
   await p.locator('#play').click();assert(!(await state(p)).playing);
   await p.locator('#read').click();assert(await p.isVisible('#pages'));
   await p.keyboard.press('Escape');assert(!await p.isVisible('#pages'));
   await p.locator('#wide').click();assert(!await p.isVisible('header'));
   await p.locator('#restore').click();assert(await p.isVisible('header'));
   if(!soft)for(let i=0;i<14;i++){
     await key('material',i);assert.equal((await check(p)).material,i)
   }
   await p.close();
   const b=await loaded(browser,'?embed=1&mode=2&id=3&t=0.10');
   assert(!await b.isVisible('header'));
   await check(b);await save(b,'embedded');
   await b.locator('#pad').click();
   await b.waitForFunction(()=>window.__between.state().t>.102);
   await b.close();
   const m=await loaded(browser,'?mode=1&id=2&fine=1&phase=0.82',true);
   await check(m);await m.locator('[data-act=jump]').tap();assert((await state(m)).first===1);
   await m.evaluate(()=>scrollTo(0,0));await save(m,'mobile');
   const cd=await m.context().newCDPSession(m);
   const touch=(type,points)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))});
   await touch('touchStart',[[174,202],[222,202]]);await touch('touchMove',[[150,202],[246,202]]);
   await touch('touchEnd',[]);await m.waitForTimeout(230);assert((await state(m)).zoom>1.5);
   for(let [width,height,mode] of [[320,650,3],[430,932,0],[760,545,2],[980,695,1],[1366,768,0]]){
     await m.setViewportSize({width,height});await set(m,{mode,id:3});await check(m)
   }
   await m.close();
   assert(!errors.length&&!requests.length,JSON.stringify({errors,requests}));
   console.log('通过离线、嵌入、纸样、曝光、相位、投影、抖动、操作与窄屏检查')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
