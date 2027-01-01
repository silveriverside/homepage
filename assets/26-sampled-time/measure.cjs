'use strict';
// 从页内坐标重跑每一个合法窗口。对同一组起点，核实采样点集的包含关系。
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const readings=JSON.parse(html.split('const readings=')[1].split(';')[0]);
const {frames,applyRef,fit,rms,dist,threshold,spans,steps,ranges,windows,inspect,valid}=Function(html.split('// 几何核对开始')[1].split('// 几何核对结束')[0]+';return {frames,applyRef,fit,rms,dist,threshold,spans,steps,ranges,windows,inspect,valid}')();
const {refs,tracks}=frames(readings);
const {abs,min,max,sqrt}=Math;
const row=(...a)=>a.map(x=>typeof x==='number'?+x.toPrecision(13):x).join(',');
const time=i=>i<0?'':i/10;
const write=process.argv.includes('--write');
function save(name,array){
 const s=array.join('\n')+'\n',f=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(f,s);else assert.equal(fs.readFileSync(f,'utf8').replaceAll('\r','')===s,true,name+' 复算不一致');
}
const prefix='记录,时段,跨度(ns),指标,门槛(nm),间隔(ns)';
const totals=[prefix+',起点,稀疏合格,漏看越界,漏看比例,最早(ns),首个遗漏窗(ns),最大提前(ns),提前相位数,只在稀疏采样见到的相位数,只在密集采样见到的相位数'];
const phases=[prefix+',相位(ns),起点,稀疏合格,漏看越界,最早(ns),密集最早(ns),提前(ns),首个遗漏窗(ns)'];
const examples=[prefix+',起点(ns),保留点数,遗漏越界点数,首个漏点(ns),最大值时刻(ns),最大读数(nm),高出门槛(nm),再次收紧0.005仍合格,再次上调0.005仍越界'];
const merge=['时段,跨度(ns),指标,门槛(nm),间隔(ns),窗口数,稀疏合格,漏看越界,漏看比例,至少提前5ns的记录数,至少提前5ns的相位数,仅稀疏见到相位数,仅密集见到相位数'];
const pairs=['记录,时段,跨度(ns),间隔(ns),相位(ns),端距起点(ns),偏差起点(ns),偏差减端距(ns),密集差(ns),次序反转'];
const geometry=['记录,时间(ns),端距(nm),回转半径(nm),十点偏差(nm)'];
const sign=(a,b)=>a<0||b<0?'':(b-a)/10;
const refRows=['结构,记录,时段,跨度(ns),指标,间隔(ns),合格窗,漏看越界,最早(ns),至少提前5ns相位数,仅稀疏见到相位数,仅密集见到相位数'];
function compare(t,ref,k,period,span,key,eps,saveAll){
 const u=threshold(key,eps),w=windows(t,key,u,period,span);
 const {marks,begin,last}=w;
 for(let i=begin;i<=last;i++)assert.ok([0,8,10,12,14,15].includes(marks[i]));
 const base=w.summary[0].all.first,counts=[];
 for(const {step,all:a,phase} of w.summary){
   const title=[k+1,period,span/10,key,u,step/10];
   const flags={both:0,onlyDense:0,onlySparse:0,early:0,early5:0,maxLead:-Infinity};
   for(let p=0;p<step;p++){
     const c=phase[p],v=c.first;
     if(v>=0&&base>=0){
       flags.both++;flags.maxLead=max(flags.maxLead,base-v);
       flags.early+=+(base>v);flags.early5+=+(base-v>=50);
     }else if(v>=0)flags.onlySparse++;else if(base>=0)flags.onlyDense++;
     if(saveAll)phases.push(row(...title,p/10,c.starts,c.qualified,c.missed,time(v),time(base),sign(v,base),time(c.example)));
   }
   if(eps===0)refRows.push(row(ref||'5AWL',k+1,period,span/10,key,step/10,a.qualified,a.missed,time(a.first),flags.early5,flags.onlySparse,flags.onlyDense));
   if(saveAll){
     for(const key of ['starts','qualified','missed'])assert.equal(phase.reduce((n,v)=>n+v[key],0),a[key]);
     assert.equal(a.qualified-a.missed,w.summary[0].all.qualified);
     totals.push(row(...title,a.starts,a.qualified,a.missed,a.qualified?a.missed/a.qualified:'',time(a.first),time(a.example),flags.both?flags.maxLead/10:'',flags.early,flags.onlySparse,flags.onlyDense));
     if(a.example>=0){
       const e=inspect(t,w,step,a.example);
       assert.ok(e.dropped>0&&e.fail===0);
       examples.push(row(...title,time(a.example),e.keep,e.dropped,time(a.example+e.first),time(a.example+e.peak),e.worst,e.worst-u,+e.frames.every(q=>!q.seen||valid(q.v,u-.005)),+!valid(e.worst,u+.005)));
     }
   }
   counts.push({...a,...flags,step,phase});
 }
 return counts;
}
for(let ref=0;ref<refs.length;ref++){
 applyRef(tracks,refs[ref]);
 const main=!ref;
 if(main)for(const t of tracks)for(const f of t)geometry.push(row(f.k+1,f.t,f.d,f.g,f.r));
 for(const period of [0,1])for(const span of spans)for(const eps of main?[0,-5,5]:[0]){
   let d;
   for(const key of main?['d','r']:['r']){
     const c=tracks.map((t,k)=>compare(t,ref,k,period,span,key,eps,main));
     if(!main)continue;
     if(key==='d')d=c;
     if(key==='r'&&eps===0)for(let j=0;j<5;j++){
       const dense=sign(d[j][0].first,c[j][0].first);
       for(const [l,rec] of c[j].entries())for(const [p,part] of rec.phase.entries()){
         const a=d[j][l].phase[p].first,b=part.first,u=sign(a,b);
         pairs.push(row(j+1,period,span/10,rec.step/10,p/10,time(a),time(b),u,dense,
           u!==''&&dense!==''?+(dense*u<0):''));
       }
     }
     for(const [l,step] of steps.entries()){
       const sum=s=>c.reduce((a,r)=>a+r[l][s],0);
       const m=sum('missed'),n=sum('qualified');
       merge.push(row(period,span/10,key,threshold(key,eps),step/10,sum('starts'),n,m,n?m/n:'',c.filter(r=>r[l].early5).length,sum('early5'),sum('onlySparse'),sum('onlyDense')));
     }
   }
 }
 if(!ref)console.log('时段、跨度、指标、门槛、间隔等\n'+merge.filter(x=>x.includes(',r,0.15,')).join('\n'));
}
for(const [name,t]of Object.entries({'窗口汇总':totals,'相位起点':phases,'首个漏点':examples,'五条合计':merge,'两项顺序':pairs,'不同参照':refRows,'逐点量值':geometry})){
 save(name,t);console.log(name,t.length-1);
}
