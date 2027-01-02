'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const dir=path.resolve(process.argv[2]||'.');
const Sheet=Function(fs.readFileSync(path.join(dir,'paper.js'),'utf8')+'\nreturn ScrollSheet;')();
async function run(code){
 const key='fold_'+code;
 require(path.join(dir,code+'.js'));
 const s=await Sheet.unpack(code,globalThis[key]);
 delete globalThis[key];
 const {tri,crease,vertices,faces}=s;
 assert.equal(vertices-(s.rim.length/2+3*faces)/2+faces,1);
 if(!s.times){
    const q=Sheet.dihedrals(s,s.target);
    assert.ok(q.every(Number.isFinite));
    return;
 }
 let error=0;
 const rows=new Float64Array(s.times.length*(3*s.vertices+16));
 for(let k=0;k<s.times.length;k++){
   const t=s.times[k],a=s.sample(t),offset=k*(3*s.vertices+16);
   rows.set(a.X,offset);
   rows.set(a.metrics,offset+3*s.vertices);
   const phi=Sheet.dihedrals(s,a.X);
   let m=0;for(const q of phi)m=Math.max(m,Math.abs(q)/Sheet.rad);
   error=Math.max(error,Math.abs(m-a.metrics[2]));
 }
 assert.ok(error<.086);
 fs.writeFileSync(code+'.coords',Buffer.from(rows.buffer));
 console.log(code,vertices,faces,s.times.length,Number(error.toFixed(6)));
}
(async()=>{
 for(const name of (process.argv.length>3?process.argv.slice(3):fs.readdirSync(dir).filter(s=>/^(?:[fd]\d\d|[nur]\d+_\d+)\.js$/.test(s)).map(s=>s.slice(0,-3))))await run(name);
})().catch(e=>{console.error(e);process.exitCode=1});
