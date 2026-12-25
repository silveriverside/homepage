// 在本地构建一个不需要启动静态服务的审阅副本。源码路径仍适用于 GitHub Pages。
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../..');
const read = name => fs.readFileSync(path.join(root,name),'utf8');
const encode = source => 'data:text/javascript;base64,'+Buffer.from(source).toString('base64');

function build(output = path.join(root,'shots','窗与镜.html')) {
  const imports = {
    'three-core': encode(read('vendor/three/build/three.core.js')),
    three: encode(read('vendor/three/build/three.module.js').replaceAll('./three.core.js','three-core'))
  };
  const names = fs.readdirSync(__dirname).filter(name=>name.endsWith('.js'));
  for(const name of names) {
    const source = read('preview/cheng/'+name).replaceAll("from './","from 'cheng/");
    imports['cheng/'+name]=encode(source);
  }
  const embedAsset = (name, query) => read(name).replace(
    /const Q = new URLSearchParams\(location\.search\);/,
    `const Q = new URLSearchParams(${JSON.stringify(query)});`
  );
  const b64 = source => Buffer.from(source,'utf8').toString('base64');
  const assets = {
    turtle: b64(embedAsset('assets/03-turtle-shell/index.html','embed=1')),
    quantum: b64(embedAsset('assets/04-quantum-field/index.html','ui=1'))
  };
  const assetScript = `<script>const __chengDecode=s=>decodeURIComponent([...atob(s)].map(c=>'%'+c.charCodeAt(0).toString(16).padStart(2,'0')).join(''));window.__CHENG_ASSETS={turtle:__chengDecode('${assets.turtle}'),quantum:__chengDecode('${assets.quantum}')};</script>`;
  const html = read('preview/cheng/index.html')
    .replace(/<script type="importmap">[\s\S]+?<\/script>/,
      '<script type="importmap">'+JSON.stringify({imports})+'</script>')
    .replace("import('./main.js')","import('cheng/main.js')")
    .replace('</head>',`${assetScript}</head>`)
    .replace('</head>','<!--\n'+read('vendor/three/LICENSE')+'\n-->\n</head>');
  fs.mkdirSync(path.dirname(output),{recursive:true});
  fs.writeFileSync(output,html.replace('<body>','<body data-tour>'));
  return output;
}
if (require.main===module) console.log(build());
module.exports=build;
