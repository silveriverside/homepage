'use strict';
const fs=require('node:fs'),{join}=require('node:path'),assert=require('node:assert/strict');
const {abs,min,max,sqrt,sin,cos,tan,atan2,hypot,acos,PI}=Math;
const text=fs.readFileSync(join(__dirname,'index.html'),'utf8');
const body=text.split('// 叶形纸开始')[1].split('// 叶形纸结束')[0];
const {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}=Function(body+'\nreturn {rad,density,settings,blades,paper,point,aligned,mechanism,path,strip}')();
const write=process.argv.includes('--write'),full=write||process.argv.includes('--full');
const residuals={};
function check(name,d,tol=1e-9){
 residuals[name]=max(residuals[name]||0,abs(d));
 if(!Number.isFinite(d)||abs(d)>tol)throw Error(name+' 超出容差 '+d);
}
function save(name,rows){
 const data=rows.map(r=>r.map(v=>typeof v==='number'?Number(v.toPrecision(12)):v).join(',')).join('\n')+'\n';
 const file=join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,data);
 else if(full){
   const ref=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
   assert.equal(ref.length,rows.length);
   for(const [i,r]of rows.entries()){
     const a=ref[i].split(',');assert.equal(a.length,r.length);
     for(const [j,v]of r.entries())if(typeof v==='number')check(name+'复算',v-Number(a[j]),max(1,abs(v))*5e-9);else assert.equal(v,a[j]);
   }
 }
 console.log(name,rows.length-1);
}

// 逐项重算交互页能选到的六种角度、两种刚度、三种阻尼、256 条分支。
// 另取 3.5 的完整回放窗口查能量，不在刚达到 90% 时停步。
const rows=[['倾角','刚度比','阻尼比例','折法编号','活动对数','初始储能','九成时刻','第一次平展时刻','窗口最小半角度','最大动能','最大相对能量误差']];
const summary=[['倾角','刚度比','阻尼比例','最快','最短时间','最慢','最长时间','只多一对时变快','只多一对时变慢','最小绝对时差','能量误差上界']];
const defaults=new Map(),raw=[];
const headline=fs.readFileSync(join(__dirname,'展开时间.csv'),'utf8').trim().split(/\r?\n/).slice(1);
for(const row of headline){const col=row.split(',');defaults.set(col.slice(0,3).join('/'),Number(col[11]))}
for(const a of (full?settings:[50]))for(const r of [.2,0])for(const d of [.04,0,.14]){
 const p=paper(a),s=[],name=a||'50到30';
 let drift=0;
 for(let i=0;i<256;i++){
   const route=path(mechanism(p,i,r,d),.002,3.5);
   const times=route.first,zero=route.flat;
   if(!Number.isFinite(times)||!Number.isFinite(zero))throw Error('未达标 '+[a,r,d,i]);
   if(d===.04)check('首次过线的步长差',times-defaults.get([name,r,i].join('/')),2e-8);
   check('播放相对能量误差',route.worst,3e-6);
   if(!d)check('无阻尼耗散',route.frames.at(-1).loss);
   drift=max(drift,route.worst);
   const code=Math.round(Number(times.toPrecision(12))*1e8);
   s.push(times);raw.push(code);
   rows.push([name,r,d,i,route.mech.flags.filter(Boolean).length,route.origin.U,times,zero,route.minQ/rad,route.peak,route.worst]);
 }
 let win=0,small=Infinity,quick=0,slow=0;
 for(let i=0;i<256;i++){
   if(s[i]<s[quick])quick=i;if(s[i]>s[slow])slow=i;
   for(let j=0;j<8;j++)if(!(i&(1<<j))){
     const diff=s[i+(1<<j)]-s[i];
     assert.ok(Math.sign(diff)===Math.sign(Math.round(s[i+(1<<j)]*1e8)-Math.round(s[i]*1e8)));
     if(diff<0)win++;
     small=min(small,abs(diff));
   }
 }
 summary.push([name,r,d,quick,s[quick],slow,s[slow],win,1024-win,small,drift]);
 console.log([name,r,d,quick,slow,win,small.toExponential(2),drift.toExponential(2)].join(' '));
}
save('折法总览',rows);save('完整回放',summary);console.log('数值统计',residuals);
if(full){
 const buffer=Buffer.alloc(raw.length*4);
 raw.forEach((v,i)=>buffer.writeUInt32LE(v,4*i));
 const encoded=buffer.toString('base64');
 const label="const speedBook='";
 if(write){
   if(text.includes(label)){
     const a=text.indexOf(label)+label.length,b=text.indexOf("'",a);
     fs.writeFileSync(join(__dirname,'index.html'),text.slice(0,a)+encoded+text.slice(b));
   }
 }else assert.ok(text.includes(label+encoded+"'"),'交互总览与计算值有差异');
}
