// node pack.cjs。输出单文件，Three.js 的 MIT 文本和各张图片的署名随文件保留。
const fs=require('node:fs'),path=require('node:path')
const out=path.resolve(__dirname,'../../shots/wan')
fs.mkdirSync(out,{recursive:true})
const file=(name,encoding='utf8')=>fs.readFileSync(path.join(__dirname,name),encoding)
const html=file('index.html')
  .replace('<link rel="stylesheet" href="room.css">',()=>'<style>'+file('room.css')+'</style>')
  .replace(/<script src="([^"]+)"><\/script>/g,(_,name)=>{
    const license=name==='three.min.js'?'/*!\n'+file('THREE-LICENSE.txt')+'\n*/\n':''
    return '<script>\n'+license+file(name).replace(/<\/script/gi,'<\\/script')+'\n</script>'
  })
  .replace(/src="(refs\/[^"]+\.jpg)"/g,(_,name)=>'src="data:image/jpeg;base64,'+file(name,'base64')+'"')
if(/<script src|src="refs\//.test(html))throw Error('仍有资源没有打包')
const target=path.join(out,'绾 · 编发小室.html')
fs.writeFileSync(target,html)
console.log(target,fs.statSync(target).size)
