'use strict';
// 数值部分直接读取页面中的原函数。浏览器部分另行操作控件。
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {pathToFileURL}=require('node:url');
const file=join(__dirname,'index.html');
const source=readFileSync(file,'utf8').split('<script>')[1].split('function paperMesh')[0];
const {area,build,stackAt,dist,contains,cross2,between,moment,motor}=Function(source+';return {area,build,stackAt,dist,contains,cross2,between,moment,motor}')();
const {abs,max,min}=Math;
const eps=2e-8;
function point(face,q){
 const [a,b,c]=face.pts, [u,v,w]=[a,b,c].map(p=>p.slice(3));
 const D=cross2(u,v,w),j=cross2(u,q,w)/D,k=cross2(u,v,q)/D;
 return a.slice(0,3).map((x,i)=>x+(b[i]-x)*j+(c[i]-x)*k);
}
function test(){
 // 纸条宽为 2 ，长为 3 ，绕长边转动。∫x²dA = 8。
 assert.ok(abs(moment([[0,0],[2,0],[2,3],[0,3]],p=>p[0])-8)<eps);
 let greatest=0,gap=0,checks=0,n=0,poses=0,layerTests=0;
 for(const [id,route] of [[0,0],[1,0],[2,0],[2,1],[3,0],[4,0]]){
   const b=build(id,route),A=4*b.X*b.Y;
   let prev,prevTime=0;
   for(const [i,r] of b.records.entries()){
     n++;
     const uv=f=>f.pts.map(q=>q.slice(3));
     const first=r.pose(0,0),cuts=[];
     const vertices=first.flatMap(uv);
     for(const q of vertices){
       const hits=[];
       first.forEach((f,j)=>{if(contains(uv(f),q))hits.push(j)});
       if(hits.length>1)cuts.push([q,hits]);
       if(prev){
         const before=prev.find(f=>contains(uv(f),q));
         assert.ok(before&&hits.length);
         gap=max(gap,dist(point(before,q),point(first[hits[0]],q)));
       }
     }
     assert.ok(first.every(f=>area(uv(f))>0));
     assert.ok(abs(first.reduce((sum,f)=>sum+area(uv(f)),0)-A)<eps);
     const stats=r.stats;
     assert.ok(abs(stats.paper-A)<eps&&stats.peak>=1&&stats.footprint>0);
     assert.equal(stackAt(r.next,stats.maxAt).length,stats.peak);
     assert.ok(r.inertia>0);
     if(id===4){
       assert.ok(r.duration>prevTime&&abs(r.inertia/(i+1)-1.1*.4**3/3)<eps);
       prevTime=r.duration;
     }
     // 独立对原纸内点应用历次反射，与求出的纸叠核对位置与朝向。
     if(!r.jet){
       for(let ix=0;ix<16;ix++)for(let iy=0;iy<15;iy++){
         const p=[b.X*(2*(ix+.363)/16-1),b.Y*(2*(iy+.223)/15-1)];
         let x=p[0],y=p[1],dir=1;
         for(const {axis:[nx,ny,c]} of b.records.slice(0,i+1)){
           const d=x*nx+y*ny-c;
           if(d>0){x-=2*d*nx;y-=2*d*ny;dir=-dir}
         }
         const stack=stackAt(r.next,[x,y]);
         assert.ok(stack.length<=stats.peak&&stack.some(a=>a.front===(dir>0)&&dist(a.uv,p)<eps));
         layerTests++;
       }
     }
     let angle=-1;
     for(let t=0;t<=72;t++){
       const u=r.drive.at(t/72),fs=r.pose(u,0);
       assert.ok(u>=angle-eps&&u>=0&&u<=1);angle=u;
       for(const f of fs)for(const a of f.pts)for(const c of f.pts){
         const err=abs(dist(a.slice(0,3),c.slice(0,3))-dist(a.slice(3),c.slice(3)));
         greatest=max(greatest,err);checks++;
       }
       for(const [q,hits] of cuts){
         const a=point(fs[hits[0]],q);
         for(const j of hits.slice(1))gap=max(gap,dist(a,point(fs[j],q)));
       }
       poses++;
     }
     assert.equal(angle,1);prev=r.pose(1,0);
     assert.deepStrictEqual(b.frame(r.start+.1).view,b.frame(r.start+.1).view);
   }
   const end=b.stats.at(-1);
   assert.equal(end.peak,[5,4,4,8,8][id]);
   if(id===2){
     const order=stackAt(b.states.at(-1),[-.5,-.5]).map(({uv:[x,y]})=>x<0?(y>0?'A':'D'):(y>0?'B':'C')).join('');
     assert.equal(order,route?'DABC':'DCBA');
   }
   if(id===3||id===4)assert.ok(abs(end.hist[8]-A/8)<eps);
   if(id===1){
     const nose=prev.flatMap(f=>f.pts).filter(p=>p[1]>.999999*b.Y);
     assert.ok(nose.length>1&&nose.every(p=>abs(p[0])+abs(p[2])<eps));
   }
 }
 console.log({动作:n,状态:poses,点对:checks,最长绝对差:greatest,接缝最大绝对差:gap,反射核对:layerTests});
 assert.ok(greatest<eps&&gap<eps);
}
test();

async function browserTests(){
 const {chromium}=require('playwright');
 const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-webgl']});
 try{
   const errors=[];
   for(const [width,height,q] of [[1220,760,'?paused=1'],[390,844,'?paused=1&piece=3&end&spread'],[640,420,'?embed=1&piece=2&t=3']]){
     const p=await browser.newPage({viewport:{width,height},hasTouch:true});
     p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||/INVALID_/.test(m.text()))errors.push(m.text())});
     p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())});
     await p.goto(pathToFileURL(file).href+q);
     await p.waitForFunction(()=>window.__paperLayers?.ready);
     const get=()=>p.evaluate(()=>__paperLayers.state());
     assert.equal(await p.isVisible('.hud'),width!==640);
     if(width===1220){
       await p.click('nav button:nth-child(3)');await p.click('#spread');
       assert.equal((await get()).stage,2);
       await p.click('#switches button:nth-child(2)');
       await p.waitForFunction(()=>__paperLayers.state().order.includes('D → A → B → C'));
       await p.click('#map');assert.equal((await get()).mode,1);
       await p.click('#back');assert.equal((await get()).stage,1);
       await p.click('#next');assert.equal((await get()).stage,2);
       const box=await p.locator('#pattern').boundingBox();
       await p.mouse.click(box.x+box.width/2-21,box.y+box.height/2-24);
       assert.ok((await get()).selected>=0);
       await p.selectOption('#rate','.5');await p.click('#play');
       await p.waitForFunction(()=>__paperLayers.state().time>.04);
       await p.click('#play');assert.equal((await get()).playing,false);
       await p.click('#help');assert.ok(await p.isVisible('dialog'));await p.click('dialog button');
       for(let j=0;j<5;j++){
         await p.click('nav button:nth-child('+(j+1)+')');
         await p.locator('#timeline').evaluate(el=>{el.value='5800';el.dispatchEvent(new Event('input'))});
         const a=await get();
         assert.ok(abs(a.time/a.duration-.58)<1e-5);
         assert.equal(a.gl,0);
       }
       await p.mouse.move(395,265);await p.mouse.down();await p.mouse.move(525,390,{steps:3});await p.mouse.up();
       const yaw=(await get()).yaw;await p.click('#home');
       assert.ok(abs(yaw-(await get()).yaw)>.5);
     }else if(width===390){
       assert.equal((await get()).space,1);
       await p.tap('#reverse');assert.equal((await get()).route,1);
       await p.selectOption('#pick',{index:1});await p.tap('#next');
       assert.equal((await get()).stage,1);
       const cd=await p.context().newCDPSession(p);
       for(const [type,d] of [['touchStart',32],['touchMove',65],['touchEnd',0]])await cd.send('Input.dispatchTouchEvent',
         {type,touchPoints:d?[{x:190-d,y:306,id:1},{x:190+d,y:306,id:2}]:[]});
       assert.ok((await get()).zoom>1.5);
     }else{
       assert.equal((await get()).time,3);await p.touchscreen.tap(320,200);
       await p.waitForFunction(()=>__paperLayers.state().time>3.05);await p.touchscreen.tap(320,200);
       assert.equal((await get()).playing,false);
     }
     assert.equal((await get()).gl,0);await p.close();
   }
   assert.deepEqual(errors,[]);console.log('纸层交互、窄屏模拟触控和嵌入检查通过');
 }finally{await browser.close()}
}
if(!process.argv.includes('--math'))browserTests().catch(e=>{console.error(e);process.exitCode=1});
