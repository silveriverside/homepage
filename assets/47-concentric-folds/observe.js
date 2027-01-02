'use strict';
const Observe=(()=>{
const {clamp}=FoldRoom;
function split(w,h,F,d,labeled,m,k){
 const multi=(Study.catalog[m].pairs[k].length>1);
 const vertical=multi&&(w<735*d&&F.h>w*.58||F.h>w*.92);
 const n=multi?2:1,mid=Math.round(w*.5),cross=Math.round(F.y+F.h*.5);
 return Array.from({length:n},(_,i)=>{
    const rect=n===1?[0,0,w,h]:vertical?(i?[0,cross,w,h-cross]:[0,0,w,cross]):(i?[mid,0,w-mid,h]:[0,0,mid,h]);
    const [x,y,width,height]=rect;
    const top=Math.max(F.y,y),end=Math.min(F.y+F.h,y+height);
    const fh=Math.max(1,end-top),fw=Math.min(width,F.w/n*(vertical?2:1));
    const dl=Math.min(d,Math.max(.65*d,fh/178));
    const head=!labeled?0:multi?Math.min(fh*.27,Math.min(58*d,fh*.115+7*d)):0;
    const plot=labeled&&m===2&&k<2;
    const side=labeled&&m===0&&(k===2||k===0&&fh>1.03*fw);
    const detail=labeled&&m===5&&fh>1.03*fw;
    const plotWork=labeled&&(m===4||m===7)&&fh>184*d||labeled&&m>=8&&fh>104*d&&!(m>=9&&fh<=170*d&&fw>1.62*fh);
    const graph=plotWork?m>=8?Math.min((m>=9?126:144)*d,fh*(m>=9?.294:.328)):Math.min(129*d,fh*.28):side?Math.min((k===2?.39:.46)*fh,fw*.63,264*d):detail?Math.min(fh*.51,fw*.66,276*d):plot?Math.min((k===1?.46:.30)*fh,(k===1?282:152)*d):0;
    const edge=Math.max(2,Math.min(fh*.028,11*d));
    const x0=x+.5*width,y0=top+head+edge;
    const ah=Math.max(1,fh-head-graph-edge*2);
    const W=vertical?F.w:Math.min(width,fw+(multi?.005:.045)*w);
    const sideSpin=labeled&&m>=9&&fh<=170*d&&fw>1.62*fh&&fh>75*d;
    const part=sideSpin?Math.min(.4*fw,154*d):0;
    const center=x+.5*width;
    const block=sideSpin?{x:center+fw*.5-part,y:y0,w:part,h:fh-head-edge*2}:null;
    const area={x:x0-W/2,y:y0,w:W-part,h:ah,cx:x0-part*.5,cy:y0+ah*.5};
    return {rect,area,d,dl,multi,vertical,top,end,fh,fw,head,graph,edge,block,center};
 });
}
function colors(c){
 const dark=c.dark;
 return dark?{ink:'#fbefe1',dim:'#e1d8c9',axis:'#ebddc454',mark:'#ffca85',light:'#191b20',extra:'#91e2db'}:
 {ink:'#152934',dim:'#3f545e',axis:'#203d4e44',mark:c.mat===0?'#953c52':'#086666',light:'#f8f4e9',extra:'#bc572d'};
}
function ink(ctx){
 const stroke=(color,size)=>{ctx.lineWidth=size;ctx.strokeStyle=color;ctx.stroke()};
 function line(x,y,a,b,color,size){
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(a,b);stroke(color,size);
 }
 function point(x,y,r,fill,line,size){
   ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
   if(fill){ctx.fillStyle=fill;ctx.fill()}
   if(line)stroke(line,size);
 }
 function text(s,x,y,color,size,align='center',bold=false){
   ctx.textAlign=align;ctx.fillStyle=color;ctx.textBaseline='middle';
   ctx.font=(bold?'600 ':'')+Math.round(size*10)/10+'px "Segoe UI","PingFang SC","Microsoft YaHei",sans-serif';
   ctx.fillText(s,x,y);
 }
 return {stroke,line,point,text,ctx};
}
function label(l,screen,v,index,settings){
 const {rect,head,vertical,top,area,dl:d}=screen;
 if(!head)return;
 const {m,k,t}=settings,a=v.sample,r=a.r,meta=a.meta,c=v.colors;
 let label=Study.names[v.key],val=Study.number(r[6]),role='第六道';
 if(m===2){
   label='周向 '+meta.n+' 段';val=v.ridge.count+' 峰';role='';
 }else if(m===3){
   if(k===4)label=index?'从外向内':'从内向外';
   else if(index===0)label=k===2?'其余圈自由':k===3?'逐圈松开':'折后扶住';
   else if(k===2)label='其余圈扶平';
 }else if(m===11){
   const names=[['+0.55'],['+0.25','+0.55'],['+0.55','−0.55'],['+0.35','+0.40'],['72 段','96 段'],['72 段','96 段'],['+0.55','+0.90']];
   label=(k===4?'+0.55  ·  ':k===5?'+0.70  ·  ':'再加  ')+names[k][index];
   if(v.spin){
      role='转角';
      val=(v.spin.amount<-.05?'−':v.spin.amount>.05?'+':'')+Math.abs(v.spin.amount).toFixed(1)+'°';
   }
 }else if(m===10){
   label=[['−0.001','+0.001'],['−0.01','+0.01'],['0.435156','0.435547'],['72 段','96 段']][k][index];
   label=(k===3?'0.445  ·  ':'初速  ')+label;
   role='转角';
   val=(v.spin.amount<-.05?'−':v.spin.amount>.05?'+':'')+Math.abs(v.spin.amount).toFixed(1)+'°';
 }else if(m===9){
   label=[['+0.4','+0.7'],['+0.7','−0.7'],['不再推','再给 +0.7'],['再给 +0.7','再给 −0.7'],['+0.7','+1.0'],['72 段','96 段'],['+0.40','+0.45']][k][index];
   if(k===0||k===1||k===4||k===6)label='初速  '+label;
   role='转角';
   val=(v.spin.amount<-.05?'−':v.spin.amount>.05?'+':'')+Math.abs(v.spin.amount).toFixed(1)+'°';
 }else if(m===8){
   label=[['C 起步','D 起步'],['A 原样','A 只留均值'],['A 移位','B 移位'],['C 移位','B 移位'],['D  +50°','D  −90°']][k][index];
   role='整圈';
 }else if(m===7){
   const codes=['A','B','C','D'];
   label=k===4?(index?'B 清零':'A 清零'):codes[k]+(index?' 换成 '+codes[k^1]+' 的记忆':' 留下自己的记忆');
   role='第六道';
 }else if(m===6){
   label=k>=2?(index?'外圈先折':'内圈先折'):'每带 '+meta.h+' 格';
 }else if(m===4){
   label=meta.seq==='outer'?'外先':'内先';
   role='净功';val=Study.net(r).toFixed(2)+'   ·   '+Study.number(r[6]);
 }
 const {text,ctx}=l;
 const margin=Math.min(13.5*d,head*.42,rect[2]/22);
 const y=top+head*.62;
 const name=label+'     '+(role?role+'  ':'')+val;
 text(name,screen.center,y,c.ink,margin);
 const sz=ctx.measureText(name).width*.5;
 const wing=Math.min(30*d,(area.w*.5-sz-16*d)*.76);
 if(wing>5*d)for(let k of [-1,1]){
    const a=screen.center+k*(sz+12*d);
    l.line(a,y,a+k*wing,y,c.axis,d);
 }
}
function dots(l,b,view){
 const {area,d,graph,dl}=b;
 const {colors:c,ridge:r}=view;
 const g=Math.min(d,area.w/420,area.h/134);
 const dot=(x,y,hit,s)=>{
    l.point(x,y,s*5.2,c.light,c.mark,.85*s);
    l.point(x,y,s*(hit?3.3:2.25),hit?c.extra:c.light,hit?null:c.extra,1.3*s);
 };
 for(const p of r.peaks)dot(p.pos[0],p.pos[1],p.hit,g);
 if(!graph)return;
 const {ctx,line,stroke,text}=l;
 const w=Math.min(b.fw*.905,805*d),left=area.cx-w/2,yTop=b.end-graph;
 const size=Math.min(12.4*d,w/27,graph*.155);
 const y=yTop+graph*.51,range=Math.max(.28,Math.abs(r.low),Math.abs(r.high))/.36;
 const gain=graph/range;
 const at=i=>[left+w*i/r.h.length,y-r.h[i%r.h.length]*gain];
 const txtWidth=Math.min(12*d,w/28);
 if(graph>63*d){
   const u=view.sample.r;
   text('二波  '+u[19].toFixed(3)+' R',left,yTop+size*.9,c.mark,size,'left');
   text('三波  '+u[20].toFixed(3)+' R',left+w,yTop+size*.9,c.dim,size,'right');
 }
 line(left,y,left+w,y,c.axis,d*.82);
 for(let k=0;k<=4;k++){
   const x=left+w*.25*k;
   line(x,y-3.5*d,x,y+3.5*d,c.axis,d);
   if(graph>53*d)text((k*90)+'°',x,b.end-1.25*size,c.dim,size,'center');
 }
 ctx.beginPath();ctx.moveTo(...at(0));
 for(let k=1;k<=r.h.length;k++)ctx.lineTo(...at(k));
 stroke(c.mark,1.65*d);
 for(const p of r.peaks)dot(...at(p.index),p.hit,Math.min(dl,graph/107,w/375));
}

function register(view){
 const {mapper:X}=view.cam;
 const folds=view.sample.meta.folds;
 const xy=view.xy=view.s.a.map(view.view);
 const cuts=folds.map(k=>Array.from({length:view.m.n},(_,j)=>xy[j*view.m.m+k]));
 const series=[[],[],[]],stats=[];
 const g=view.cam.density;
 Portrait.samples.forEach(([x,...data],i)=>{
    const a=X(x,0)[0];
    const p=OuterEdge.column(view,a,.5*g);
    const take=(index,k,y)=>{
       if(!data[k]||y==null||!isFinite(y))return;
       const b=X(x,data[k])[1];
       series[index].push([a,b,y,(y-b)/g]);
    };
    if(i%2){take(0,0,p[0]);take(0,1,p[1])}
    take(1,2,p[2]);take(1,3,p[3]);
    if(!Portrait.mark.includes(x))cuts.forEach((poly,k)=>take(2,4+k,OuterEdge.ridge(a,poly)));
 });
 for(let samples of series){
    const n=samples.length;
    stats.push({n,mean:samples.reduce((a,s)=>a+Math.abs(s[3]),0)/Math.max(1,n)});
 }
 return {series,stats};
}
function markers(l,b,v,bands){
 const read=v.register;
 const {ctx,line,point}=l;
 const d=Math.min(b.d,Math.max(b.d*.55,v.cam.density*.76));
 for(const [j,samples] of read.series.entries()){
    if(bands!==(j===2))continue;
    const col=j===1?'#173448':'#111e2a',ref='#fff8e4';
    for(const [x,y,z]of samples){
      line(x,y,x,z,col,.8*d);
      line(x-4.4*d,z,x+4.4*d,z,ref,3.4*d);
      line(x-4.4*d,z,x+4.4*d,z,col,1.6*d);
      point(x,y,3.25*d,null,col,3.8*d);
      point(x,y,3.25*d,null,ref,1.85*d);
    }
 }
}
// 白线取固定材料点。视图转动时，侧面的横轴仍取纸条首尾的水平连线。
function section(l,b,v){
 const {ctx,line,text,point,stroke}=l;
 const {ridge}=v,n=v.m.n,stride=v.m.m,d=b.d;
 const id=Math.round(160/360*n);
 const pts=v.s.a.slice(id*stride,id*stride+stride),u=pts[0],z=pts.at(-1);
 const dx=z[0]-u[0],dy=z[1]-u[1],R=Math.max(1e-6,Math.hypot(dx,dy));
 const xy=pts.map(p=>[((p[0]-u[0])*dx+(p[1]-u[1])*dy)/R,p[2]]);
 const scale=Math.min(b.fw*.88/.67,b.graph*.65/.285);
 const A=Math.max(...xy.map(v=>v[1])),B=Math.min(...xy.map(v=>v[1]));
 const mul=Math.min(scale,b.graph*.54/Math.max(.006,A-B));
 const project=([x,y])=>[b.area.cx+(x-R/2)*mul,b.end-.464*b.graph-(y-.5*(A+B))*mul];
 const size=Math.min(d*12.5,b.graph*.098,b.fw/21);
 const c=v.colors,wide=Math.min(.5*b.fw,.35*mul);
 const cuts=xy.map(project);
 const real=pts.map(v.view);
 ctx.beginPath();ctx.moveTo(...real[0]);real.slice(1).forEach(p=>ctx.lineTo(p[0],p[1]));
 stroke('#31101877',d*2.6);stroke('#fff7de',d*1.4);
 for(let i of v.m.p.folds)point(real[i][0],real[i][1],Math.min(2.8*d,b.area.w/230),'#fff8eb','#37263b',.68*d);
 const cap=b.end-b.graph+size*.84;
 text('沿白线侧看',b.area.cx,cap,c.dim,size);
 if(b.graph/d>85){
   text('内',b.area.cx-wide,cap,c.dim,size*.9);
   text('外',b.area.cx+wide,cap,c.dim,size*.9);
   for(let sign of [-1,1]){
       if(wide>size*6)line(b.area.cx+sign*size*3.6,cap,b.area.cx+sign*(wide-size*1.5),cap,c.axis,d*.85);
   }
 }
 ctx.beginPath();ctx.moveTo(...cuts[0]);for(let p of cuts.slice(1))ctx.lineTo(...p);
 stroke(c.ink,d*1.75);
 const a=Math.min(d*4.5,size*.4);
 v.m.p.folds.forEach((i,k)=>{
   const [x,y]=cuts[i];
   point(x,y,a,c.light,c.ink,d*.9);point(x,y,a*.6,k%2?c.mark:c.extra);
   if(b.graph>70*d)text(String(k+1),x,y+(k%2?-1:1)*1.3*size,c.ink,size*.93);
 });
 v.meridian={index:id,world:pts,xy,cuts,real};
}
function detail(l,b,v,bands,source){
 const crop=bands?[247,151,345,147]:[242,36,345,169];
 const [ox,oy,ow,oh]=crop;
 const [x,y]=v.cam.mapper(ox,oy);
 const sw=ow*v.cam.density,sh=oh*v.cam.density;
 const s=Math.min(b.fw*.95/ow,b.graph*.69/oh),a=s*ow,c=s*oh;
 const tx=b.area.cx-.5*a,ty=b.end-b.graph*.805;
 const {ctx,text}=l,size=Math.min(12*b.d,b.graph*.068);
 const gain=s/v.cam.density;
 ctx.save();ctx.beginPath();ctx.roundRect(tx,ty,a,c,Math.min(a,c)*.06);ctx.clip();
 ctx.drawImage(source,x,y,sw,sh,tx,ty,a,c);
 ctx.translate(tx-gain*x,ty-gain*y);ctx.scale(gain,gain);markers(l,b,v,bands);ctx.restore();
 text((bands?'前沿':'孔边')+'局部  ·  '+gain.toFixed(1)+'×',b.area.cx,ty-size*1.65,v.colors.dim,size);
}
// 此三条路径的各圈累计净功在 0 到 14.02 之间，两张图共用 15 的上限。
function bars(l,b,v){
 const {graph,area,fw,d,end}=b;
 const {ctx,line,text}=l,c=v.colors,q=v.sample.r.slice(13,19);
 const dx=Math.min(fw*.142,d*65);
 const size=Math.min(d*11.5,dx*.272,graph*.18);
 const floor=end-1.96*size,scale=(graph-3.8*size)/15;
 const left=area.cx-3*dx,wide=dx*.41;
 line(left,floor,left+6*dx,floor,c.axis,.92*d);
 for(let j=0;j<6;j++){
    const x=left+(j+.5)*dx,top=floor-scale*q[j];
    ctx.fillStyle=j===5?c.extra:c.mark;
    ctx.globalAlpha=j===5?1:.72;
    ctx.fillRect(x-.5*wide,top,wide,floor-top);ctx.globalAlpha=1;
    text(q[j].toFixed(2),x,top-size*.85,j===5?c.extra:c.ink,size);
    text((j+1)+'',x,floor+size*.84,c.dim,size*.9);
 }
}
function graph(l,b,v,s){
 const {path,sample,colors:c}=v;
 const {text,line,ctx,stroke,point}=l;
 const {graph,fw,area,end,d}=b;
 const w=Math.min(fw*.765,d*432),left=area.cx-w*.5-8*d;
 const size=Math.min(d*11.5,graph*.14,w/21);
 const top=end-graph+size*.97,h=graph-2.45*size;
 const e=Study.schedule(7);
 const high=60,low=s.k===4?-16:14;
 const y=val=>top+h*(high-val)/(high-low);
 const x=t=>left+w*Study.scaleTime(e,t,1)/e.at(-1)[0];
 const mem=sample.r[12],q=sample.r[6];
 line(left,top+h,left+w,top+h,c.axis,.8*d);
 for(let [a,t] of e)line(x(t),top+h,x(t),top+h-4*d,c.axis,.85*d);
 ctx.setLineDash([4*d,3*d]);
 line(left,y(mem),left+w,y(mem),c.extra,1.25*d);ctx.setLineDash([]);
 text(Study.number(mem),left+w+6*d,y(mem),c.extra,size,'left');
 ctx.beginPath();
 for(let j=0;j<=sample.lo;j++){
    const [t,,,,,,value]=path.rows[j];
    if(!j)ctx.moveTo(x(t),y(value));else ctx.lineTo(x(t),y(value));
 }
 ctx.lineTo(x(sample.t),y(q));stroke(c.mark,d*1.75);
 point(x(sample.t),y(q),3.5*d,c.mark,c.light,d*.98);
}
// 圆周曲线横轴是材料编号。两边的竖线指向同一对端点。
function circleGraph(l,b,v,s){
 const {track:a,colors:c}=v;
 const {text,line,ctx,stroke,point}=l;
 const {area,graph,end,d,dl,fw}=b;
 const id=s.segment,pt=Circumference.marker(v,id);
 const [x0,y0]=pt;
 const compact=graph<53*d;
 const size=Math.min(dl*(compact?12.8:11.8),fw/23,graph*(compact?.25:.174));
 if(x0>area.x&&x0<area.x+area.w&&y0>area.y-4*d&&y0<area.y+area.h+5*d){
    const length=Math.min(12*dl,area.h*.084),h=Math.min(5.5*dl,area.h*.045);
    line(x0,y0-length,x0,y0+length,c.light,dl*3.1);
    line(x0,y0-length,x0,y0+length,c.mark,dl*1.5);
    point(x0,y0,h,c.light,c.mark,dl*1.8);
    point(x0,y0,.42*h,c.mark);
 }
 if(!graph)return;
 const w=Math.min(fw*.806,d*524),lo=area.cx-w/2;
 const y=end-graph;
 const top=y+(compact?1.28:1.98)*size,h=graph-(compact?1.5:3.75)*size;
 const x=i=>lo+(i+.5)*w/72,Y=a=>top+h*(1.-a/60);
 v.slider={lo,w,from:y,to:end};
 const draw=(values,color,dashed)=>{
    ctx.beginPath();
    ctx.moveTo(lo,Y(.5*(values.at(-1)+values[0])));
    for(let i=0;i<72;i++)ctx.lineTo(x(i),Y(values[i]));
    ctx.lineTo(lo+w,Y(.5*(values.at(-1)+values[0])));
    if(dashed)ctx.setLineDash([4*d,2.3*d]);
    stroke(color,(dashed?1.45:1.93)*dl);
    ctx.setLineDash([]);
 };
 for(let j=0;j<=4;j++){
   const L=lo+w*j/4;
   line(L,top,L,top+h,c.axis,.72*dl);
   if(!compact&&(graph>58*d||j%2===0))text(j*90+'°',L,end-size*.77,c.dim,size*.91);
 }
 for(let angle of [0,30,60]){
    line(lo,Y(angle),lo+w,Y(angle),c.axis,.75*dl);
    if(!compact&&(graph>68*d||angle!==30))text(angle+'°',lo-4*dl,Y(angle),c.dim,size*.82,'right');
 }
 line(x(id),top-dl,x(id),top+h+dl,c.ink,.95*dl);
 draw(a.p,c.extra,true);draw(a.q,c.mark,false);
 point(x(id),Y(a.retained),3.0*dl,c.light,c.extra,1.62*dl);
 point(x(id),Y(a.local),3.75*dl,c.mark,c.light,1.1*dl);
 const ty=y+(compact?.45:.75)*size;
 text('第 '+(id+1)+' 段',lo,ty,c.ink,size,'left',true);
 text('实角  '+Study.number(a.local),lo+w*.479,ty,c.mark,size,'center',true);
 text('记忆  '+Study.number(a.retained),lo+w,ty,c.extra,size,'right',true);
}
function draw(ctx,boxes,views,s,reg){
 ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);
 ctx.save();
 const l=ink(ctx);
 const c=colors(Study.surfaces[s.coat]);
 ctx.lineJoin='round';ctx.lineCap='round';
 const {m,k}=s;
 views.forEach((v,i)=>{
   const b=boxes[i];
   v.colors=c;
   if(m===8)v.track=Circumference.read(v.sample,v.key,s.segment);
   if(m===2||m>=9)v.ridge=OuterEdge.read(v);
   if(m>=9&&(m!==11||s.t>=v.path.head.duration))v.spin=Travelling.read(v.ridge.h,v.path,v.sample);
   if(reg)v.register=register(v);
   if(!s.show)return;
   ctx.save();ctx.beginPath();
   ctx.rect(b.rect[0],b.top,b.rect[2],Math.max(0,b.end-b.top));ctx.clip();
   if(m===2)dots(l,b,v);
   if(m===0&&b.graph)section(l,b,v);
   if(m===4&&b.graph)bars(l,b,v);
   if(m===7&&b.graph)graph(l,b,v,s);
   if(m===8)circleGraph(l,b,v,s);
   if(m===11){if(v.spin)Travelling.marks(l,b,v);Travelling.forming(l,b,v,s)}
   else if(m>=9){Travelling.marks(l,b,v);Travelling.graph(l,b,v,s,m===10?views[1-i]:null)}
   if(reg)markers(l,b,v,k===2);
   if(reg&&b.graph)detail(l,b,v,k===2,s.source);
   label(l,b,v,i,s);
   ctx.restore();
 });
 if(s.show&&views.length===2){
    const b=boxes[0];
    if(b.vertical)l.line(b.area.cx-b.fw*.4,b.end,b.area.cx+b.fw*.4,b.end,c.axis,b.d*.86);
    else l.line(b.rect[2],b.top+18*b.d,b.rect[2],b.end-16*b.d,c.axis,b.d*.86);
 }
 ctx.restore();
}
return {split,colors,draw,register};
})();
