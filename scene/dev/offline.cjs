// 把这份第一幕试片连同本地 Three.js、两张画板装进一个 HTML，双击即可审片。
// 用法 node scene/dev/offline.cjs [输出文件]。不写入主入口或素材目录。
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const encode = (source, type = 'text/javascript') =>
  'data:' + type + ';base64,' + Buffer.from(source).toString('base64');

function bundle(output = path.join(root, 'shots/tide/水边到窗台.html')) {
  const imports = {
    'three-core': encode(read('vendor/three/build/three.core.js')),
    three: encode(read('vendor/three/build/three.module.js').replaceAll('./three.core.js', 'three-core')),
  };
  // 跟随主线当前引用的静态、动态模块，保留各模块的独立作用域。老骨架和素材库不打包。
  function include(key) {
    if (Object.hasOwn(imports, key)) return key;
    if (!key.startsWith('scene/') || !key.endsWith('.js')) throw Error('未识别的模块 ' + key);
    imports[key] = '';
    const local = rel => path.posix.join(path.posix.dirname(key), rel);
    let code = read(key).replace(/(\bfrom\s+|\bimport\s*\(\s*)(['"])([^'"]+)\2/g, (_, start, quote, id) => {
      const name = id.startsWith('.') ? local(id) : id;
      return start + quote + include(name) + quote;
    });
    code = code.replace(/new URL\((['"])(\.\/plates\/[\w-]+\.jpg)\1,\s*import\.meta\.url\)\.href/g,
      (_, q, id) => JSON.stringify(encode(fs.readFileSync(path.join(root, local(id))), 'image/jpeg')));
    if (code.includes('import.meta.url')) throw Error('有尚未内嵌的相对资源 ' + key);
    imports[key] = encode(code);
    return key;
  }
  const entry = include('scene/main.js');
  const shell = read('scene/index.html');
  const tag = /<script type="importmap">[\s\S]*?<\/script>/;
  if (!tag.test(shell) || !shell.includes("import('./main.js')")) throw Error('主入口结构已变，请更新离线脚本');
  const html = shell.replace(tag, () =>
    '<!--\n' + read('vendor/three/LICENSE') + '\n-->\n<script type="importmap">' + JSON.stringify({ imports }) + '</script>')
    .replace("import('./main.js')", "import('" + entry + "')")
    .replace('请通过仓库的静态服务或 GitHub Pages 打开这个页面。', '请重新取得完整的离线试片并使用支持 WebGL 2 的浏览器打开。');
  fs.mkdirSync(path.dirname(output), { recursive: true });
  fs.writeFileSync(output, html);
  return output;
}
if (require.main === module) console.log(bundle(process.argv[2]));
module.exports = bundle;
