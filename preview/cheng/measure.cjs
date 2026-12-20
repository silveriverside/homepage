// 计算同一机位首帧实际送到 WebGL 的三角形总数，包含阴影、倒影和水下场景。
// 从仓库根目录执行 node preview/cheng/measure.cjs。软件渲染不能预估真机帧率。
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const path=require('node:path');
const build=require('./offline.cjs');

const frames=[
  ['花园','at=0'],['湖底','at=6.5'],['升起','at=13'],['全景','at=16'],
  ['长廊','line=death&at=2.7'],['后山','line=death&at=15.1']
];

function countTriangles() {
  const gl=WebGL2RenderingContext.prototype;
  window.triangles=0;
  for(const key of ['drawElements','drawElementsInstanced','drawArrays','drawArraysInstanced']) {
    const draw=gl[key];
    gl[key]=function(...args) {
      if(args[0]===this.TRIANGLES) {
        const vertices=key.includes('Elements') ? args[1] : args[2];
        window.triangles+=vertices*(key.includes('Instanced') ? args.at(-1) : 1)/3;
      }
      return draw.apply(this,args);
    };
  }
}

async function measure() {
  const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const url=pathToFileURL(build()).href;
    const page=await browser.newPage({viewport:{width:960,height:540}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,320)));
    page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text().slice(0,320));});
    await page.addInitScript(countTriangles);
    async function count(label,q,quality) {
      await page.goto(url+'?embed=1&quality='+quality+'&'+q,{timeout:90000});
      await page.waitForSelector('canvas[data-time]',{timeout:90000});
      const data=await page.evaluate(()=>{
        const canvas=document.querySelector('canvas');
        return {view:canvas.dataset.view,time:canvas.dataset.time,triangles:window.triangles,
          error:canvas.getContext('webgl2').getError()};
      });
      assert.deepEqual(errors,[]);
      assert.equal(data.error,0);
      assert.ok(data.triangles>0);
      await page.screenshot({path:path.join(__dirname,'../../shots/'+quality+'-'+label+'.png'),timeout:90000});
      return data;
    }
    console.log('Chromium',browser.version(),'960 × 540，单个定帧，含各次绘制');
    for(const [label,q] of frames) {
      const full=await count(label,q,'full');
      const lite=await count(label,q,'lite');
      assert.equal(lite.view,full.view);
      assert.equal(lite.time,full.time);
      console.log(label,'完整',full.triangles,'轻量',lite.triangles,'减少',((1-lite.triangles/full.triangles)*100).toFixed(1)+'%');
    }
  } finally {
    await browser.close();
  }
}
measure().catch(e=>{console.error(e);process.exitCode=1;});
