'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright');
const {designs,prepare,folded}=require('./fold.cjs'),{tables}=require('./惯量.cjs');
const {experiment,config,pausePair}=require('./动力.cjs');
const target=pathToFileURL(path.join(__dirname,'index.html')).href,html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const shotDir=path.resolve(__dirname,'../../shots/folding/curl');
const rd=process.argv.includes('--shots');
if(rd)fs.mkdirSync(shotDir,{recursive:true});
function embedded(a,b){
 const start=html.indexOf(a)+a.length;
 return JSON.parse(html.slice(start,html.indexOf(b,start)));
}
const coef=embedded(',massBank=', ';\n');
const diff=(v,q)=>Math.max(...v.map((x,j)=>Math.abs(+x-Number(q[j]))));
assert.deepEqual(embedded('const designs=', ';\n'),designs);
const marks=embedded(',pins=',',thumbs='),rows=fs.readFileSync(path.join(__dirname,'两处遮挡.csv'),'utf8').trim().split('\n').slice(1);
for(let i=0;i<3;i++){
  const d=designs[i],{K}=prepare(d),b=folded(K,d,[1,1,1]);
  for(let [j,t] of marks[i].entries()){
     const row=rows[4*i+j].split(','),x=b.arms[Math.floor(j/2)].point(...t);
     assert(diff(t,row.slice(6,8))<1e-7);
     assert(diff(x.p,[+row[1]-657,+row[2]-473,+row[5]])<.002);
     assert(diff(x.xy,row.slice(8))<.002);
  }
}
for(let j=0;j<12;j++){
  const d=designs[j],M=tables(d);
  for(let k of ['K','C','L','R'])assert(diff(coef[j][k].flat(),M[k].flat())<1e-9,'页面惯量表与程序不同');
}
const errors=[],requests=[];
const software=process.argv.includes('--cpu');
const args=['--use-gl=angle',software?'--use-angle=swiftshader':'--use-angle=d3d11','--ignore-gpu-blocklist','--enable-webgl','--enable-unsafe-swiftshader'];
async function open(b,more='',mobile=false){
 const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1240,height:790},hasTouch:mobile,acceptDownloads:true,offline:true,deviceScaleFactor:1});
 p.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))});
 await p.goto(target+'?paused=1&quality=0'+more);
 await p.waitForFunction(()=>window.__returningEdges?.ready);
 return p;
}
const state=p=>p.evaluate(()=>window.__returningEdges.state());
const set=(p,c)=>p.evaluate(c=>{let a=window.__returningEdges;a.set({quality:0,...c});return a.state()},c);
const paint=async p=>{await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))};
const sel=(p,k,v)=>p.locator('[data-go="'+k+'"]'+(v===undefined?'':'[data-v="'+v+'"]')).first();
const tap=async(p,k,v)=>{await sel(p,k,v).click();await paint(p)};
async function snap(p,base){
 if(rd)await p.screenshot({path:path.join(shotDir,'试页-'+base+'.jpg'),quality:95});
}
async function check(p){
  const s=await state(p);
  assert(!s.error&&s.gl===0&&s.q.flat().every(Number.isFinite),s.error||'渲染');
  let layout=await p.evaluate(()=>['body','header','main','aside','#transport','#camera','#tabs','#stage'].map(q=>{let x=document.querySelector(q);return [q,x.clientWidth,x.scrollWidth]}));
  for(let [q,w,x] of layout)assert(x<=w+3,q+' 横向 '+w+' / '+x);
  assert(!requests.length,'页面有网络请求');
  assert(!errors.length,errors.join(' / '));
  return s
}
async function pull(p,id,v){
  await p.locator('#'+id).evaluate((el,x)=>{el.value=x;el.dispatchEvent(new Event('input',{bubbles:true}))},v);await paint(p);
}

async function desktop(b){
 const p=await open(b);
 assert.equal((await check(p)).mode,0);await snap(p,'首页');
 await tap(p,'flat');assert.deepEqual((await state(p)).q[0],[0,0,0]);
 for(let [id,x] of [['hl',56],['hm',12],['hr',87]])await pull(p,id,x);
 assert(diff((await check(p)).q[0],[.56,.12,.87])<.00001);
 await tap(p,'id',2);
 await tap(p,'full');await tap(p,'surface',6);
 await snap(p,'陨铁');
 await tap(p,'studio');
 await pull(p,'azi',61);
 await p.locator('#panel [data-go="surface"][data-v="7"]').click();
 await tap(p,'close');assert.equal((await state(p)).material,7);
 const save=p.waitForEvent('download');
 await tap(p,'keep');
 const dl=await save,bytes=fs.readFileSync(await dl.path());
 assert(bytes[0]===137&&bytes.length>5000);
 await dl.delete();
 await tap(p,'mode',1);await tap(p,'look',1);await p.waitForTimeout(900);
 const vr=await check(p);assert(vr.yaw>=60||await p.waitForFunction(()=>window.__returningEdges.state().yaw>60));
 await tap(p,'twin');await snap(p,'两层');
 await tap(p,'look',2);assert.equal((await state(p)).t,0);
 await tap(p,'mode',2);await tap(p,'jump',1);
 const pos=await p.evaluate(()=>{
   let a=window.__returningEdges,box=document.querySelector('#touch').getBoundingClientRect();
   return a.api().views.map(view=>{
     const [x,y]=view.project([0,0,0]);return [box.x+x,box.y+y]
   })
 });
 for(let q of pos){
    await p.mouse.click(...q);await paint(p);
    assert((await state(p)).point.xy.every(x=>Math.abs(x)<2));
 }
 await tap(p,'newpoint');await tap(p,'marks',2);await snap(p,'曲率');
 await tap(p,'mode',3);
 await tap(p,'jump',.4);let t=await check(p);
 assert.equal(t.q.length,2);assert(diff(t.q.flat(),Array(6).fill(.72))<1e-10);
 await tap(p,'read',1);await tap(p,'probe',2);await tap(p,'fine');
 await tap(p,'mode',4);
 for(let id of [2,3,6,9]){
   let t=await set(p,{mode:4,id,elapsed:.1}),runs=pausePair(coef[id],id).map(c=>experiment(coef[id],c));
   assert(diff(t.q.flat(),runs.flatMap(q=>q.trail[550].q))<1e-9);
   await check(p)
 }
 await tap(p,'fine');await snap(p,'停顿');
 await p.locator('#curve').click({position:{x:90,y:40}});
 let h=await check(p);assert(h.elapsed>0&&h.elapsed<.02);
 await tap(p,'more');await tap(p,'close');
 await p.keyboard.press('h');await paint(p);assert((await state(p)).hidden);
 await p.keyboard.press('Escape');await paint(p);
 await set(p,{id:1,t:.31,playing:true});
 await p.waitForFunction(()=>window.__returningEdges.state().t>.335);
 await p.evaluate(()=>window.__returningEdges.stop());await paint(p);assert(!(await check(p)).playing);
 console.log('正常模式、手调、取点、材质、存图、四组力学对照、播放通过');
 await p.close()
}
async function embeddedMode(b){
 const p=await open(b,'&embed=1');
 assert((await state(p)).embed);
 assert(!(await p.locator('header').isVisible())&&!await p.locator('aside').isVisible());
 for(let mode=0;mode<5;mode++){
   let s=await set(p,{mode,t:.55,marks:mode===2?1:0});
   assert(s.embed&&s.size[0]===1240&&s.size[1]===790);await check(p)
 }
 await snap(p,'嵌入');
 await p.close();console.log('五种嵌入模式通过')
}
async function mobile(b){
 const p=await open(b,'',true);
 await p.touchscreen.tap(160,255);
 await p.locator('[data-go="mode"][data-v="1"]').tap();await paint(p);
 assert((await check(p)).mode===1);
 const u=await p.context().newCDPSession(p);
 const touch=(type,list)=>u.send('Input.dispatchTouchEvent',{type,touchPoints:list.map(([x,y],id)=>({x,y,id}))});
 await touch('touchStart',[[120,290]]);
 await touch('touchMove',[[188,269]]);await touch('touchEnd',[]);
 await paint(p);assert(Math.abs((await state(p)).yaw)>10);
 await touch('touchStart',[[110,283],[238,277]]);
 await touch('touchMove',[[60,283],[290,277]]);await touch('touchEnd',[]);
 await paint(p);assert((await state(p)).zoom>1.22);await snap(p,'触控');
 for(let [w,h] of [[320,600],[390,844],[840,390],[1024,768]]){
   await p.setViewportSize({width:w,height:h});
   for(let mode of [0,1,2,3,4]){
     await set(p,{mode});await check(p)
   }
 }
 await p.close();console.log('模拟触控、四种视口通过')
}
(async()=>{
 let b=await chromium.launch({args});
 try{
   await desktop(b);await embeddedMode(b);await mobile(b);
   assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
   console.log('页面与几何数据一致，未发现浏览器异常和联网请求')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
