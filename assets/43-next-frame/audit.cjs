'use strict';
const fs=require('node:fs'),path=require('node:path');
const {frames,decode,applyRef,fit,rotate,rms,ranges,threshold,windows,intervals,count1,support,sameBits,valid,planKey,standardPlan,experiments,archive,expect,mapWindows,solver,asGame,pop,reply,itinerary,hardAnswer,fromArchive,traceCheck,masks,smallGame,alternatives,options,fixedSearch,promised,promisedLower,longWalk}=require('./search.js');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r','');
function record(name,rows){
 const text=rows.map(a=>a.join(',')).join('\n')+'\n';
 if(process.argv.includes('--write'))fs.writeFileSync(path.join(__dirname,name+'.csv'),text);
 else expect(text===read(name+'.csv'),name+' 复算结果变化')
}
const html=read('index.html'),source=JSON.parse(html.split('const readings=')[1].split(';')[0]);
expect(html.includes(read('search.js').trim()),'网页算法与复算程序不符');
const {tracks,refs}=frames(source);applyRef(tracks,refs[0]);
const sum=(a,f)=>a.reduce((s,t)=>s+f(t),0),clock=t=>(t/10).toFixed(1);
const trial=[['开始_ns','结束_ns','判别量','界值_nm','窗宽_ns','间隔_ns','稀疏通过','密集通过','已知通过','未定起点','组数','固定提问','逐步最坏','逐步存档','逐步节省']];
const engine=solver();
for(let s of experiments()){
 const rows=archive(tracks,s),model=mapWindows(rows.map(r=>r.F),s),plan=itinerary(model,engine);
 const actual=plan.walk(fromArchive(rows)),worst=plan.walk(hardAnswer);
 expect(worst.length===plan.depth&&actual.length<=worst.length,'路径长度错误');
 traceCheck(model,actual,rows);traceCheck(model,worst);
 trial.push([...ranges[s.period].map(clock),s.key==='r'?'十点偏差':'端距',threshold(s.key,s.eps).toFixed(3),clock(s.span),clock(s.step),
   sum(rows,t=>count1(t.F)),sum(rows,t=>count1(t.G)),sum(model.lines,t=>count1(t.forced)),
   model.variable,model.groups.length,model.fixed,plan.depth,actual.length,model.fixed-plan.depth])
}
record('选择条件',trial);
const rows=archive(tracks),model=mapWindows(rows.map(r=>r.F)),{groups}=model;
const plan=itinerary(model,engine),{W,D,R,total}=alternatives(model);
const fixed=fixedSearch(groups,R),up=promised(model,R,engine),low=promisedLower(model,R);
expect(up.bound===low.bound,'上下界尚未相遇');
const hard=plan.walk(hardAnswer),real=plan.walk(fromArchive(rows));
const real2=up.walk(fromArchive(rows)),hard2=longWalk(model,R,up);
const out=(g,G)=>g.goals.reduce((y,t,i)=>y|(G[t.start]<<i),0);
expect(groups.map(g=>out(g,rows[g.line].G)).join()===real2.row.join(),'给定总数后没有恢复实际起点');
const full=model.lines.map(t=>t.S.slice());
for(let [j,g]of groups.entries())for(let [i,u]of g.V.entries())full[g.line][u]=hard2.values[j]>>i&1;
expect(full.every((a,j)=>sameBits(windows(a,10,5),rows[j].F))&&groups.every((g,j)=>out(g,windows(full[g.line],10,1))===hard2.row[j]),'长路径拼不出完整的相容点串');
const answers=[['信息','应答','序','组','记录','时刻_ns','回答','此前','若为0','若为1','计量']];
for(const [info,type,sequence]of [['仅稀疏','存档',real],['仅稀疏','最坏',hard],['加两数','存档',real2.path],['加两数','最坏',hard2.path]]){
 sequence.forEach(({line,time,j,value,left,zero,one},i)=>answers.push([info,type,i+1,j+1,line+1,clock(time),value,left,zero,one,info==='仅稀疏'?'最坏剩余提问':'相容逐窗结果数']))
}
record('提问顺序',answers);
const parts=[['组','记录','需查时刻_ns','可变起点_ns','共享条件','禁止全为1','固定','逐步最坏','逐步存档','加两数固定时刻_ns','受限对手代价','最大损失']];
for(let [j,g]of groups.entries()){
 const {root}=smallGame(g),f=low.pieces.find(t=>t.j===j);
 expect(root.cost===plan.by[j],'全输入树复核失败');
 const masksOf=a=>a.map(t=>g.V.indexOf(t)+1).join('.');
 const show=q=>g.V.filter((t,i)=>q>>i&1).map(clock).join(' ');
 parts.push([j+1,g.line+1,g.V.map(clock).join(' '),g.goals.map(t=>clock(t.start)).join(' '),g.goals.map(t=>masksOf(t.need)).join(' '),
    g.bad.map(masksOf).join(' '),g.V.length,plan.by[j],real.filter(x=>x.j===j).length,show(fixed.Q[j]),f?.hard??'',f?.excess??'']);
}
record('二十九组',parts);
const report={条件:trial.length-1,涉及组数:sum(trial.slice(1),a=>a[10]),省下提问:trial.slice(1).filter(a=>a[14]).length,
 最大节省:Math.max(...trial.slice(1).map(a=>a[14])),强制:[W,D],总数:total.toString(),加两数:R.length,
 仅稀疏:[model.fixed,plan.depth,real.length],加两数后:[fixed.cost,up.bound,real2.path.length],
 受限:[low.count,low.sum,low.loss],清单状态:fixed.states};
console.log(JSON.stringify(report));
