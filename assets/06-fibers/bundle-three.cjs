// 可选的开发步骤。发布的 three.min.js 已可直接使用，不需要 npm 或服务器。
// npm install --no-save --prefix .tools esbuild@0.28.2 three@0.187.0
// NODE_PATH 指向该 .tools/node_modules。只打包这里实际用到的 Three.js API。
const {buildSync}=require('esbuild')
const fs=require('node:fs')
const path=require('node:path')
const base=path.dirname(require.resolve('three'))
const pkg=JSON.parse(fs.readFileSync(path.join(base,'../package.json'),'utf8'))
if(pkg.version!=='0.187.0') throw Error('请用 three@0.187.0')
fs.copyFileSync(path.join(base,'../LICENSE'),path.join(__dirname,'THREE-LICENSE.txt'))
buildSync({
  stdin:{contents:`export {WebGLRenderer,BufferGeometry,BufferAttribute,Float32BufferAttribute,
    DynamicDrawUsage,Vector2,Vector3,Matrix4,Quaternion,Euler,Color,Box3,Sphere,
    Mesh,LineSegments,Scene,Group,OrthographicCamera,PlaneGeometry,CylinderGeometry,TorusGeometry,
    SphereGeometry,ShaderMaterial,MeshDepthMaterial,DoubleSide,FrontSide,BackSide,
    NormalBlending,WebGLRenderTarget,DepthTexture,NearestFilter,LinearFilter,
    UnsignedIntType,UnsignedByteType,FloatType,RGBAFormat,DataTexture,RepeatWrapping,REVISION} from './three.module.js'`,
    resolveDir:base},
  outfile:path.join(__dirname,'three.min.js'),banner:{js:'/*! Three.js r187 · MIT · see THREE-LICENSE.txt */'},
  bundle:true,minify:true,legalComments:'none',format:'iife',globalName:'THREE',target:'es2020',
  // 把内嵌着色器写成转义换行的字符串，保持其内容，不让 GLSL 的缩进混入补丁。
  supported:{'template-literal':false}
})
