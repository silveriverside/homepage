'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {grid}=require('./出轨迹.cjs');

// 逐列二阶差分，5 位一组。量化整数全保留。
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function expandColumn(data){
  let a=0,d=0,out=[],n=0,b=1;
  for(let ch of data){
    let k=alphabet.indexOf(ch);
    n+=(k%32)*b;
    if(k<32){
      d+=n%2?-(n+1)/2:n/2;
      a+=d;out.push(a);b=1;n=0
    }else b*=32
  }
  return out;
}
function unfoldData(packet){
  return packet.map(pair=>pair.map(({c,columns})=>{
     const q=columns.map(expandColumn);
     return {c,run:q[0].map((z,j)=>q.map(s=>s[j]))}
  }))
}

function packColumn(nums){
  let d=0,p=0,a='';
  for(let value of nums){
    const delta=value-p,z=delta-d;
    let k=z<0?-2*z-1:2*z;
    assert(Number.isSafeInteger(k));
    while(k>=32){a+=alphabet[32+(k%32)];k=Math.floor(k/32)}
    a+=alphabet[k];p=value;d=delta;
  }
  return a
}
function pack(t){
   return t.map(pair=>pair.map(({c,run})=>({c,columns:run[0].map((z,j)=>packColumn(run.map(x=>x[j])))})))
}
if(require.main===module){
 const t=JSON.parse(JSON.stringify(grid())),packet=pack(t);
 assert.deepStrictEqual(unfoldData(packet),t);
 if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(packet));
 else{
   const s=fs.readFileSync('index.html','utf8'),x=s.match(/const prepared=(\[.+\]);/);
   assert.deepStrictEqual(packet,JSON.parse(x[1]));
   console.log('页面内 8 条轨迹与复算完全一致')
 }
}
