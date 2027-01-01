// .tools 安装 three@0.187.0 和 esbuild@0.28.2，开发时重打包用。打开页面无需此步骤。
const path=require('node:path'),fs=require('node:fs')
const resolveDir=path.dirname(require.resolve('three'))
if(require(path.join(resolveDir,'../package.json')).version!=='0.187.0')throw Error('请使用 three@0.187.0')
fs.copyFileSync(path.join(resolveDir,'../LICENSE'),path.join(__dirname,'THREE-LICENSE.txt'))
require('esbuild').buildSync({
  stdin:{resolveDir,contents:"export {WebGLRenderer,Scene,Group,OrthographicCamera,Mesh,ShaderMaterial,BufferGeometry,BufferAttribute,Float32BufferAttribute,DynamicDrawUsage,Vector2,Vector3,DoubleSide,Color,PlaneGeometry,TorusGeometry,SphereGeometry,CatmullRomCurve3,TubeGeometry,Matrix4,DepthTexture,WebGLRenderTarget,NearestFilter,UnsignedIntType} from './three.module.js'"},
  outfile:path.join(__dirname,'three.min.js'),format:'iife',globalName:'THREE',target:'es2020',
  banner:{js:'/*! Three.js r187 · MIT · THREE-LICENSE.txt */'},bundle:true,minify:true,legalComments:'none',supported:{'template-literal':false}
})
