// 在本地构建一个不需要启动静态服务的审阅副本。源码路径仍适用于 GitHub Pages。
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const encode = source => 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');

function build(output = path.join(root,'shots','窗与镜.html'), cabinet=false) {
  const imports = {
    'three-core': encode(read('vendor/three/build/three.core.js')),
    three: encode(read('vendor/three/build/three.module.js').replaceAll('./three.core.js','three-core'))
  };
  const names = fs.readdirSync(__dirname).filter(name=>name.endsWith('.js'));
  for(const name of names) {
    const source = read('preview/cheng/'+name).replaceAll("from './","from 'cheng/");
    imports['cheng/'+name]=encode(source);
  }
  function embedAsset(name, query) {
    const source = read(name);
    const local = source.replace(/const Q = new URLSearchParams\(location\.search\);/,
      `const Q = new URLSearchParams(${JSON.stringify(query)});`);
    if (local===source) throw Error(name+' 查询参数入口已变，需要重新核对离线集成');
    return local;
  }
  const b64 = source => Buffer.from(source,'utf8').toString('base64');
  const assets = {
    turtle: b64(embedAsset('assets/03-turtle-shell/index.html','embed=1')),
    quantum: b64(embedAsset('assets/04-quantum-field/index.html','ui=1'))
  };
  const image = folder => 'data:image/png;base64,'+fs.readFileSync(path.join(root,'assets',folder,'preview.png')).toString('base64');
  const plates = {turtle:image('03-turtle-shell'), quantum:image('04-quantum-field')};
  const assetScript = `<script>
    window.__CHENG_PLATES=${JSON.stringify(plates)};
    const __chengDecode=s=>new TextDecoder().decode(Uint8Array.from(atob(s),c=>c.charCodeAt(0)));
    window.__CHENG_ASSETS={turtle:__chengDecode('${assets.turtle}'),quantum:__chengDecode('${assets.quantum}')};
  </script>`;
  const html = read('preview/cheng/index.html')
    .replace(/<script type="importmap">[\s\S]+?<\/script>/,
      '<script type="importmap">'+JSON.stringify({imports})+'</script>')
    .replace("import('./main.js')","import('cheng/main.js')")
    .replace('</head>',`${assetScript}</head>`)
    .replace('</head>','<!--\n'+read('vendor/three/LICENSE')+'\n-->\n</head>');
  fs.mkdirSync(path.dirname(output),{recursive:true});
  const entry = cabinet ? '<body data-entry="line=rooms&amp;at=14.55&amp;embed=1">' : '<body data-tour>';
  fs.writeFileSync(output,html.replace('<body>',entry));
  return output;
}
if (require.main===module) console.log(process.argv.includes('--cabinet')
  ? build(path.join(root,'shots','奇物柜.html'),true) : build());
module.exports=build;
