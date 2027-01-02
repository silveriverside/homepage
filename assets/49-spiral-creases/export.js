'use strict';
const SpecimenFiles=((S)=>{
const {bounds,v3,sub,cross,unit}=S;
function save(data,name,type){
 const a=document.createElement('a');
 const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
 a.href=url;a.download=name;
 document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function obj(s,X,label){
 const lines=['# '+label,'# 曲面中性层，材料坐标沿用平纸。长度以裁片参考半径为单位。','o spiral_'+s.code];
 const fmt=p=>p.map(v=>v.toFixed(9)).join(' ');
 for(let i=0;i<s.vertices;i++)lines.push('v '+fmt(v3(X,i)));
 const b=bounds(s.flat);
 const w=Math.max(...sub(b.hi,b.lo));
 for(let i=0;i<s.vertices;i++){
    const p=sub(v3(s.flat,i),b.center);
    lines.push('vt '+fmt([.5+p[0]/w,.5+p[1]/w]));
 }
 const {tri:T,topology:{ids}}=s;
 const normals=new Int32Array(T.length);let counter=0;
 const buf=SpiralMesh.update(s,X);
 for(let k=0;k<T.length;k++){
    // 锥尖处允许同一个点在相邻扇面上有不同法向。
    normals[k]=++counter;
    const i=k*SpiralMesh.stride;
    lines.push('vn '+fmt([buf[i+3],buf[i+4],buf[i+5]]));
 }
 const id=i=>(T[i]+1)+'/'+(T[i]+1)+'/'+normals[i];
 lines.push('g membrane');
 for(let i=0;i<T.length;i+=3)lines.push('f '+id(i)+' '+id(i+1)+' '+id(i+2));
 for(const sign of [-1,1]){
    lines.push('g '+(sign>0?'valley':'mountain'));
    for(let k=0;k<s.goal.length;k++)if(Math.sign(s.goal[k])===sign)lines.push('l '+(s.crease[2*k]+1)+' '+(s.crease[2*k+1]+1));
 }
 return lines.join('\n')+'\n';
}
function strands(e,goal=null){
 const result=[];
 for(let sign of goal?[-1,1]:[0]){
    const links=new Map(),left=new Set();
    function add(v,k){if(!links.has(v))links.set(v,[]);links.get(v).push(k)}
    for(let j=0;j<e.length;j+=2){
       if(goal&&Math.sign(goal[j/2])!==sign)continue;
       add(e[j],j);add(e[j+1],j);left.add(j);
    }
    function line(first,k){
       const ids=[first];
       let a=first;
       while(left.has(k)){
          left.delete(k);a=e[k]===a?e[k+1]:e[k];ids.push(a);
          const other=links.get(a);
          if(other.length!==2)break;
          k=other.find(x=>x!==k);
       }
       result.push({sign,ids});
    }
    for(const [a,list] of links)if(list.length!==2)for(let k of list)if(left.has(k))line(a,k);
    for(let k of left)line(e[k],k);
 }
 return result;
}
function pattern(s,title){
 const P=bounds(s.flat);
 const f=167/Math.max(...sub(P.hi,P.lo)),c=P.center;
 const at=i=>[(105+f*(s.flat[3*i]-c[0])).toFixed(5),(131-f*(s.flat[3*i+1]-c[1])).toFixed(5)].join(' ');
 const paths=[...strands(s.rim),...strands(s.crease,s.goal)].map(({sign,ids})=>{
    const style=sign>0?'stroke="#ac401e" stroke-dasharray="1.6 1"':sign<0?'stroke="#006279" stroke-dasharray="4.5 1.2 1.1 1.2"':'stroke="#252628"';
    return '<path '+style+' d="M'+ids.map(at).join(' L')+'"/>';
 }).join('\n');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297">
<title>旋折 · ${title} · 试折纸样</title>
<rect x="0" y="0" width="210" height="297" fill="white"/>
<g font-family="SimSun,serif" fill="#252628">
<text x="20" y="23" font-size="7">旋折　/　${title}</text>
<text x="20" y="32" font-size="3.5">按实际大小打印　·　先量两处校尺　·　印刷面朝上　·　只沿实线裁开</text>
<g stroke-width=".18" fill="none" stroke-linecap="butt" stroke-linejoin="round">${paths}</g>
<g stroke-width=".21" fill="none">
<path d="M20 235H38" stroke="#252628"/><path d="M67 235H85" stroke="#ac401e" stroke-dasharray="1.6 1"/>
<path d="M114 235H132" stroke="#006279" stroke-dasharray="4.5 1.2 1.1 1.2"/>
<path stroke="#252628" d="M20 257v6m0-3h50m0-3v6M182 224h6m-3 0v50m-3 0h6"/></g>
<g font-size="3.8"><text x="41" y="236">裁边</text><text x="88" y="236">谷折</text><text x="135" y="236">山折</text>
<text x="20" y="246">短虚线谷折，长短相间山折。每次只压浅一点，留意不同折痕如何互相牵动。</text>
<text x="42" y="267" text-anchor="middle">50 mm</text><text x="185" y="280" text-anchor="middle">50 mm</text>
<text x="20" y="278" font-size="3.3">${s.code}　·　${s.vertices} 个材料点　·　${s.goal.length} 段折痕　·　手折成形尚待实物试验</text></g>
</g></svg>`;
}
function csv(s){
 if(!s.times)throw Error('需要先打开压折');
 const rows=['模型时间,平均实际折角,平均永久折角,最大实际折角,最大永久折角,平均目标角误差,点位均方根,最远点位差,势能,动能,最小面积比,最大面积比,工具净功,环境耗散,塑性耗散,膜耗散,弯曲耗散'];
 s.times.forEach((t,i)=>rows.push([t,...s.values.slice(16*i,16*i+16)].map(x=>Number(x.toFixed(10))).join(',')));
 return '\ufeff'+rows.join('\r\n');
}
return {save,obj,pattern,csv,strands};
})(ScrollSheet);
