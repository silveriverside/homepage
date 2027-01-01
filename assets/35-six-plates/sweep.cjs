'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {D,U0,names,sheet,setup,branch,solve,controlSheet,points,cells,actual,ridge,panels,scene,draft,corners,boxAt,local,atEdge,inward,edgeValue,axes,projection,support,sat,closePairs,envelope,bendBounds,clearance,moments,material,narrowed,release,interpolateTrack,drop,source4,balanced,add,sub,mul,len,dot,cross,norm,sum,comb,clamp,mix,bisect,backing,orders,six,tryUnit,tableQ,defaultsByPlan,slopes,layoutCase,arrangement,motionCase,reverseLevel,shortName}=require('./six.js');
const {max,min,round,abs,PI,sin,cos,sqrt,ceil,floor}=Math;
const write=process.argv.includes('--write');
function table(name,header,rows){
 const file=path.join(__dirname,name+'.csv');
 if(write)fs.writeFileSync(file,[header,...rows].map(r=>r.join(',')).join('\n')+'\n');
 else{
  const old=fs.readFileSync(file,'utf8').trim().split(/\r?\n/);
  assert.equal(old.length,rows.length+1);assert.equal(old[0],header.join(','));
  for(const [i,v] of rows.entries()){
    const c=old[i+1].split(',');assert.equal(v.length,c.length);
    for(let j=0;j<v.length;j++)if(String(v[j])!==c[j])assert.ok(c[j]!==''&&typeof v[j]==='number'&&abs(v[j]-Number(c[j]))<1e-7,[name,i+1,j,v[j],c[j]].join(' '));
  }
 }
 console.log(name,rows.length);
}

// 整个行高区间内，相同角度下法向不变，各顶点的坐标仿射变化。
// 对薄片和厚板都在四个角上用同一个方向。两段运动分别使用同一二阶导数界。
const records=[];
function enclose(p,q,b,film){
 const plan=film?[backing(p),backing(q)]:[p,q];
 const links=plan[0].links.filter(v=>v.kind!==0);
 const snap=x=>plan.map(P=>scene(P,b.base.at(x)));
 const cols=[0,1];
 let count=0,worst=0,guard=Infinity;
 function go(u,v,s,t,c,todo,level){
    count+=todo.length;worst=max(worst,level);
    const [h3,h4]=c,L=(v-u)*(v-u)/8;
    const pending=[];
    for(let link of todo){
       let C=cols.map(i=>{
          const a=plan[i].face[link.a],e=plan[i].face[link.b];
          const M=abs(a.linear[2]-e.linear[2])+a.x*a.half[0]+e.x*e.half[0];
          const N=abs(a.linear[3]-e.linear[3])+a.y*a.half[1]+e.y*e.half[1];
          return (M*h3+N*h4+(abs(a.nz)+a.half[2])*c[2+a.type]+(abs(e.nz)+e.half[2])*c[2+e.type])*L;
       });
       let ok=false;
       for(let state of [s[0],t[0],s[1],t[1]]){
          const axis=sat(state,link).n;
          const margin=min(...cols.map(i=>min(projection(s[i],link,axis),projection(t[i],link,axis))-C[i]));
          if(margin>1e-7){guard=min(guard,margin);ok=true;break}
       }
       if(!ok)pending.push(link);
    }
    if(!pending.length)return;
    assert.ok(level<18,[u,v,pending.length,JSON.stringify(pending[0])].join(' '));
    const x=(u+v)*.5,m=snap(x);
    go(u,x,s,m,c,pending,level+1);go(x,v,m,t,c,pending,level+1);
 }
 const end=b.xmax;let last=0,S=snap(0);
 for(let i=0;i<16&&last<end;i++){
    const next=min(end,b.base.xmax*(i+1)/16);
    const swept=[i-1,i,i+1].filter(v=>v>=0&&v<16).map(v=>bendBounds(p,b.base,v));
    const upper=swept[0].map((q,k)=>max(...swept.map(c=>c[k])));
    const T=snap(next);go(last,next,S,T,upper,links,0);
    last=next;S=T;
    records.push([film?'板对薄片':'非共边板',links.length,next,count,worst,guard]);
 }
 assert.equal(last,end);
 console.log(film,count,worst,guard);
}
const p=layoutCase(0,1.409),q=layoutCase(0,1.411);
const b=narrowed(p,0,2),h=narrowed(q,0,2);
assert.ok(abs(b.xmax-h.xmax)<1e-10);
assert.deepEqual(b.L.ties.map(t=>[t.a,t.b]),h.L.ties.map(t=>[t.a,t.b]));
const overlap=min(...[b,h].flatMap(o=>o.L.ties.map(t=>t.overlap)));
assert.ok(overlap>0);
console.log('初次接触的共边板',b.L.ties.length,'最短重叠',overlap);
enclose(p,q,b,false);
enclose(p,q,b,true);
table('行高区间的净距',['部件','配对数','角度至弧度','累计分段配对','最大细分层数','最小投影保证毫米'],records);
