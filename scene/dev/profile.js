// 无输入，按真实浏览器帧推进。只比较本机同窗口的前后结果，绝对帧率不作真机保证。
// PowerShell 下运行 $env:CHENG_GPU='1' 后 node scene/dev/profile.js [宽 高 DPR]
const { chromium } = require('playwright');
const serve = require('./serve.js');

const width = Number(process.argv[2] || 1280), height = Number(process.argv[3] || 720);
const dpr = Number(process.argv[4] || 1);

function stats(data) {
  const ms = data.map(r => r.dt).sort((a,b) => a-b);
  const percentile = p => ms[Math.floor((ms.length-1)*p)].toFixed(1);
  const avg = ms.reduce((x,y) => x+y,0) / ms.length;
  const max = data.reduce((a,b) => a.dt > b.dt ? a : b);
  return { 帧数:data.length, 平均帧率:(1000/avg).toFixed(1), 中位毫秒:percentile(.5),
    P95毫秒:percentile(.95), 最长毫秒:percentile(1), 对应秒:max.time.toFixed(2), 超过100毫秒:ms.filter(n=>n>100).length };
}

async function main() {
  const server = await serve();
  let browser;
  try {
    const gpu = process.env.CHENG_GPU === '1';
    browser = await chromium.launch({ channel:gpu?'chromium':undefined, args: [
      '--ignore-gpu-blocklist','--enable-webgl',...(gpu?['--use-angle=d3d11']:['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ] });
    const page = await browser.newPage({ viewport:{width,height}, deviceScaleFactor:dpr });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message.slice(0,240)));
    page.on('console',m=>{ if(m.type()==='error') errors.push(m.text().slice(0,240)); });
    await page.goto('http://127.0.0.1:'+server.address().port+'/scene/index.html');
    await page.waitForFunction(()=>window.__stage?.ready || !document.querySelector('#message').hidden,null,{timeout:180000});
    const {frames,hw,ready,tier,ratio,glError} = await page.evaluate(async () => {
      if (!window.__stage?.ready) throw Error(document.querySelector('#message').textContent);
      const gl = document.querySelector('#stage').getContext('webgl2');
      const debug = gl.getExtension('WEBGL_debug_renderer_info');
      const hw = gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      const ready=performance.now(), frames=[];
      const {tier,ratio}=__stage.info();
      let last;
      await new Promise((resolve,reject)=>{
        const limit=setTimeout(()=>reject(Error('浏览器 180 秒内未走完第一幕')),180000);
        function frame(ms){
          const {time,set,state}=__stage.info();
          const phase = set==='a1-flower'
            ? state.emergence>0 ? (state.emergence<4.5?'合浪与破水':'水退') : (state.lake===null?'花与摇镜':'拂水与湖底')
            : state.flight<9.8?'跟飞':state.flight<15.68?'入窗':'落书';
          if (last!==undefined) frames.push({dt:ms-last,time,phase});
          last=ms;
          if(state.landed && time>=45.15){ clearTimeout(limit); resolve(); }
          else requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      });
      return {frames,hw,ready,tier,ratio,glError:gl.getError()};
    });
    console.log(browser.version(),hw, width+'×'+height, 'DPR',dpr, tier, '绘制倍率',ratio, '观察到就绪',ready.toFixed(0)+'ms');
    const report = {};
    for(const phase of new Set(frames.map(f=>f.phase))) report[phase]=stats(frames.filter(f=>f.phase===phase));
    report['全程']=stats(frames);
    console.table(report);
    if(glError || errors.length) throw Error('WebGL '+glError+' '+errors.join(' | '));
  } finally {
    await browser?.close();
    server.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
