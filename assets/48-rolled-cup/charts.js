'use strict';
const CupCharts=((M,C,V,D)=>{
const {min,max,PI,atan,hypot,abs,sin,cos}=Math;
const {clip,rad}=M;
const {colors}=V;
const $=id=>document.getElementById(id);
const fmt=(x,d=2)=>Math.abs(x)<.5*10**(-d)?(0).toFixed(d):x.toFixed(d);
const deg=(x,d=1)=>fmt(x/rad,d)+'°';
const a2=x=>String(x).padStart(2,'0');
const names=['对角相合','把两角叠住','让闭角先入辊','从开口端回轧','再轧过一遍','口沿拱起','翻开双层','撑开四壁'];
const cues=[
 '顺对角线翻过半张铜片。两边的角点相合，这时纸面上的长度和角度都没变。',
 '沿另一条对角线折回。四层叠成直角三角形。闭合的尖端正是原方片的中心。',
 '先让闭合的尖端进入辊间。已压过的部分变薄、变长，横向的宽度保留。',
 '换向过辊。始终沿原先的中线拉长，再打开时，尖端的角度会比原来小。',
 '第三次离开辊隙。每一层的纵向长度变成原来的 2.865 倍，宽度和层数不变。',
 '给四层口边同样的拱度和倾斜。这里从照片估计边界。退火作为前后工序的分界。',
 '从叠在一起的两道脊开始，把上面两层翻到另一侧，转到从杯口看得见内部的角度。',
 '把两道相贴的脊撑开，同时允许四片杯壁弯曲。撤去工具以后，折角和壁弯都会回弹。'
];
const para=[
 ['四层共用一个尖端','依次追踪一张方片的四块区域。选“分层”可在轧制时临时把四层移开。'],
 ['最窄处有多薄？','视线跟着辊轴移动。四层铜片在同一间隙中压薄，材料向出口一侧延长。'],
 ['少掉的角去了哪里？','浅色方片未经轧制，铜片沿中线轧长。两片各自沿原来的折脊打开。'],
 ['手先往哪边使力？','两只工具分别撑开相贴的脊、弯曲杯壁。换个顺序，再看撤力后留下的两组折角。'],
 ['同样的杯口','为三种顺序分别反求工具行程。松手后让它们到达同一个形状，再比较各自留下的储能。'],
 ['再撑一次','从三只近乎同形的杯子继续。保留各自的塑性记忆，施加完全相同的第二个动作。'],
 ['对准原照','六个角度，折脊端点与口沿均来自手工读图。切换杯壁假设，比较模型和原图读数。']
];
function pair(items){
 return '<div class="pair">'+items.map(([name,v,u])=>'<div><span>'+name+'</span><b>'+v+(u?'<small>'+u+'</small>':'')+'</b></div>').join('')+'</div>';
}
const dot=i=>'<i class="dot" style="--tone:'+colors[i]+'"></i>';
const row=(n,u,v='',style='')=>'<div class="line '+style+'"><span>'+n+'</span><b>'+u+'</b>'+(v!==''?'<em>'+v+'</em>':'')+'</div>';
const plot=(body,h=121)=>'<svg viewBox="0 0 292 '+h+'" role="img">'+body+'</svg>';
function path(p,color='#b99a86',width=1,dash=''){
 return '<path stroke="'+color+'" stroke-width="'+width+'" d="'+p+'"'+(dash?' stroke-dasharray="'+dash+'"':'')+'/>';
}
function xy(x,y){return fmt(x,2)+' '+fmt(y,2)}
function line(x,y,u,v,c,w,dash=''){
 return path('M'+xy(x,y)+'L'+xy(u,v),c,w,dash);
}
function txt(x,y,a,align='start',color='#bdb9b4',size=11){
 return '<text x="'+x+'" y="'+y+'" text-anchor="'+align+'" style="fill:'+color+';font-size:'+size+'px">'+a+'</text>';
}
function circ(x,y,r,color,outline='none'){
 return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+color+'" stroke="'+outline+'"/>';
}
const heading=(a,b='')=>'<div class="titleline"><span>'+a+'</span><strong>'+b+'</strong></div>';
const legend=arr=>'<div class="legend">'+arr.map((x,i)=>'<span>'+dot(i)+x+'</span>').join('')+'</div>';
function drawStrip(a,colorsOn=false){
 const r=a.rollers;
 const pos=(a.stage>=5?a.k:(a.length||1));
 const width=44,H=44;
 let out='';
 if(a.stage<2){
    const drawPoint=p=>xy(146+42*p[0],54+42*p[1]+p[2]*9);
    for(let j=0;j<4;j++){
       const p=[-1,1].map(v=>a.point(j,1,v));
       const clr=colorsOn?['#f5a676','#79d8d6','#e1be62','#8ebbed'][j]:colors[0];
       out+='<path d="M'+drawPoint(a.point(j,0,0))+'L'+p.map(drawPoint).join('L')+'Z" stroke="'+clr+'" fill="'+clr+'" fill-opacity=".17"/>';
    }
    return heading('沿对角线转动',deg(a.stage===0?a.theta:a.phi,0))+plot(out,109);
 }
 const x=(292-width*pos)/2;
 const pts=[];
 for(let i=0;i<=38;i++){
    const p=a.point(0,i/38,1);
    pts.push([x+width*p[0],56-H*p[1]]);
 }
 for(let j=1;j<=32;j++){
    const p=a.point(0,1,1-j/16);
    pts.push([x+width*p[0],56-H*p[1]]);
 }
 for(let i=37;i>=0;i--){
    const p=a.point(0,i/38,-1);
    pts.push([x+width*p[0],56-H*p[1]]);
 }
 out+=path('M'+pts.map(p=>xy(...p)).join('L')+'Z',colors[0],1.6);
 out+=line(x,56,x+width*pos,56,'#87817d',1,'3 4');
 if(r){
   const a=x+r.C*width;
   if(a>=x&&a<=x+width*pos){
     out+=line(a,6,a,105,colors[1],1.75);
     out+=circ(a,56,3.1,colors[1]);
   }
 }
 return heading('从上方看叠片','纵长 × '+fmt(a.stage>=5?a.k*(1+a.h*(a.correction||0)):pos,3))+plot(out,112);
}
function fan(alpha,k){
 const a=2*PI-4*alpha;
 const center=[146,65],r=52;
 const point=b=>xy(center[0]+r*cos(b),center[1]-r*sin(b));
 let shape='';
 if(a>.003)shape+=path('M'+point(alpha*2+PI*.5)+' A52 52 0 '+(a>PI?1:0)+' 0 '+point(2*PI-alpha*2+PI*.5),'#64615c',1,'3 4');
 for(let i=0;i<4;i++){
   const b=PI*.5+(i-2)*alpha,c=b+alpha;
   const col=['#e99168','#65b6b7','#e5c07a','#89a8d3'][i];
   shape+='<path d="M146 65 L'+point(b)+' A52 52 0 0 0 '+point(c)+'Z" fill="'+col+'" fill-opacity=".18" stroke="'+col+'" />';
 }
 shape+=txt(146,92,deg(a,1),'middle','#e7d9ce',12);
 return heading('把四片摊回同一平面','每片 '+deg(alpha,2))+plot(shape,125);
}
function rolls(a){
 const z=a.rollers;
 const entry=z.H1/z.H0,exit=z.H2/z.H0,cy=59,x=144;
 const h=v=>27*v;
 const unit=z.dir,pts=[];
 const colors=['#6ab7ba','#daba66','#7e94c6','#e99f67'];
 let out='';
 for(let j=0;j<=4;j++){
    let row=[];
    for(let i=-33;i<=33;i++){
       const v=i/21;
       const X=unit*v*z.xc+z.C;
       const height=h(z.gap(v*z.xc)/z.H0);
       const px=x+77*unit*v;
       const q=cy+(j/2-1)*height;
       row.push([px,q,X]);
    }
    pts.push(row);
    if(j===0||j===4)out+=path('M'+row.map(p=>xy(...p)).join('L'),'#9aa3af',1.7);
    if(j===0)continue;
    const ok=q=>q[2]>=0&&q[2]<=a.length;
    const lo=pts[j-1].filter(ok),hi=row.filter(ok).reverse();
    if(lo.length>1)out+='<path d="M'+lo.concat(hi).map(p=>xy(...p)).join('L')+'Z" stroke="none" fill="'+colors[j-1]+'" fill-opacity=".83"/>';
 }
 out+=line(x,9,x,108,'#88786c',.9,'4 3');
 out+=txt(x+84*unit,17,'入口','middle')+txt(x-67*unit,17,'出口','middle');
 out+=txt(x+84*unit,108,fmt(entry,3),'middle')+txt(x-67*unit,108,fmt(exit,3),'middle');
 return heading('辊隙截面','厚度方向放大')+plot(out,116);
}
function curves(s,zs,get,span,label,from=0,display=0){
 let [low,high]=span;
 // 读出真实峰值。固定范围装不下整条曲线时自动扩展，避免被截平。
 const tick=display===0?5:.05;
 for(let i=0;i<zs.length;i++){
    const values=zs[i].steps;
    for(let v of values){
       const y=get(v,i);
       if(y<low)low=Math.floor(y/tick)*tick;
       if(y>high)high=Math.ceil(y/tick)*tick;
    }
 }
 const x0=34,x1=282,y0=10,y1=97,first=zs[0];
 const t=max(from,s.t);
 const x=u=>x0+(x1-x0)*clip((u-from)/(1-from));
 const y=v=>y1-(y1-y0)*clip((v-low)/(high-low));
 let out='';
 for(let v of [low,.5*(low+high),high]){
   out+=line(x0,y(v),x1,y(v),'#39383a',1);
   out+=txt(x0-6,y(v)+3,fmt(v,display),'end','#ada59d',10);
 }
 let marks=[];
 const events=[first.d.pressing,first.d.off,first.d.free];
 for(let k=0;k<events.length;k++){
    let q=x(events[k]/first.d.end);
    out+=line(q,8,q,y1,'#595452',.8,'2 4');
    if(k>0)out+=txt(q,y1+14,['','卸载','松手'][k],'middle','#918a85',10);
 }
 const series=zs.map((z,j)=>{
   let p=[],n=z.steps.length-1;
   for(let i=Math.round(n*from);i<=n;i+=max(1,Math.floor(n/320)))p.push(xy(x(i/n),y(get(z.steps[i],j))));
   p.push(xy(x1,y(get(z.steps[n],j))));
   marks.push(y(get(z.at(s.t*z.d.end),j)));
   return path('M'+p.join('L'),colors[j],j===0?1.75:1.55,j===2?'4 3':'');
 });
 out+=series.join('');
 out+=line(x(t),y0-2,x(t),y1,'#f8f3ec',1);
 for(let i=marks.length-1;i>=0;i--)out+=circ(x(t),marks[i],3+i*.61,i===2?'#1b1b1d':colors[i],colors[i]);
 return heading(label,'过程时间 →')+plot(out,117);
}
function imageReadings(s,f){
 const shot=f.shots[0],k=f.key,model=f.model,fit=f.fit,d=D.pictures[k],W=f.W,H=f.H;
 if(abs(s.drag.x)+abs(s.drag.y)>.01||s.drag.zoom!==1||!s.marks)return '';
 const [,,,mag,cx,cy]=fit.cam,r=H*f.params[0]/(shot.cam.height*mag);
 const [dx,dy]=shot.frame.project([0,0,0]);
 const place=([x,y])=>[dx*W+(x-cx)*r,dy*H+(y-cy)*r];
 let strokes='';
 const p=(j,t)=>shot.a.point((Number(j)+fit.flip*2)%4,1,t);
 const screen=P=>{const [x,y]=shot.frame.project(P);return xy(x*W,y*H)};
 for(let j=0;j<4;j++){
   const points=Array.from({length:65},(_,i)=>screen(p(j,i/32-1)));
   strokes+=path('M'+points.join('L'),'#80eddf',1.4);
   strokes+=path('M'+screen([0,0,0])+'L'+screen(p(j,-1)),'#a7edfaad',1,'3 5');
 }
 let dots='';
 for(let t of [d.ctr,...Object.values(d.rim)])dots+=circ(...place(t),4.2,'#ffe097','#291607');
 for(let a of Object.values(d.arc))for(let [i,t] of a.entries())dots+=circ(...place(t),i%2?2.85:2.18,i%2?'#fbab75':'#f4f6fa','#2a1d19');
 for(let a of Object.values(d.seams))for(let t of a)dots+=circ(...place(t),1.9,'#ddd7d3');
 return strokes+dots;
}
function labels(s,f){
 const m=s.mode,n=f.shots.length;
 if(n<2)return '';
 return f.shots.map(({idx:i,a,rect:[x,y,w,h],paper})=>{
   const hue=m===3?(paper?'#d8ccae':colors[0]):colors[i];
   const h0=s.clean?6:(y+h<f.H-.5?5:(h<365?42:64));
   const read=m===3?(paper?'360°':deg(4*s.wall.alpha,1)):(s.stat===1?fmt(a.p.U,4):s.stat===2?fmt(a.p.work,3):deg(a.p.e[1],2));
   const key=m===3?(paper?'未轧':'轧长'):V.actions[i];
   return '<div class="obj" style="--tone:'+hue+';left:'+x+'px;top:'+(y+h-h0-(h<365?33:45))+'px;width:'+w+'px;"><span><i></i>'+key+'</span><b>'+read+'</b></div>';
 }).join('');
}
const layerColors=['#ed9c6c','#76cfc4','#e8be70','#89b5ed'];
function lines(s,f){
 const m=s.mode,d=s.wall,q=s.series,t=s.t,a=f.shots[0].a;
 const samples=f.shots.map(v=>v.a.p);
 const alpha=s.wall.alpha;
 let text='',why='',head='',indicator='',read='',chart='',note='',cap='',tr='',stage=0;
 if(m<2){
   stage=a.stage;
   head='工序 '+a2(stage+1)+' / 08';
   cap='<em>'+a2(stage+1)+'</em>'+names[stage];
   text=m===0?names[stage]:para[0][0];why=m===0?cues[stage]:para[0][1];
   if(m===0&&stage===7){
      const t1=a.p.t;
      if(t1>=d.free)text='松手之后';
      else if(t1>=d.off)text='慢慢撤力';
      else if(t1>=d.pressing)text='保持工具位置';
      if(t>.986){
         text='方片成杯';
         cap='<em>08</em>轧制铜杯';
         why='杯尖是方片的中心，口沿是原来的四条边。两次对折、三次过辊，再沿折脊翻开。';
      }
   }
   if(stage===7){
      read=pair([['甲折角',deg(a.p.e[0])],['乙折角',deg(a.p.e[1])]]);
      const p={...s,t:a.u};
      chart=curves(p,[q[0],q[0]],(v,i)=>v.e[i]/rad,[-40,180],'撑口时的折角')+legend(['甲脊','乙脊']);
   }else if(stage===6){
      read=pair([['翻开',deg(a.angle,0)],['每片顶角',deg(d.alpha,2)]]);
      chart=fan(alpha);
   }else{
      read=pair([['叠片层数',stage===0?(t<.104?'1':'2'):stage===1&&a.phi<PI-.001?'2':'4'],['纵向比例','×'+fmt(a.length||[1,1,1,1,1,2.865][stage],3)]]);
      chart=drawStrip(a,m===1);
   }
   note=m===1?(s.choice===1?'分层仅为看清先后关系，轧辊暂时隐藏。四层真实计算位置仍相贴。':'四色沿原方片连续运动。亮色细线标出折脊和口沿。'):(stage<2?'几何对折。浅色网格随原方片移动，可从画面右上角打开。':stage<5?'道次与方向为演示设定。横向宽度保持不变，纵长与厚度按截面体积换算。':stage<7?'口沿修正来自六图拟合。退火只划分工序，未模拟加热与冷却。':'前段按几何约束运动。撑口计算惯性、阻力、接触与屈服。切换材质只改变外观。');
 }else{
    [text,why]=para[m-1];head=['','','轧制截面','几何对照','试验台','反求行程','二次干预','照片读数'][m];
    cap='<em>'+a2(m+1)+'</em>'+V.titles[m];
 }
 if(m===2){
   const r=a.rollers,k=r.C;
   cap='<em>0'+(s.choice+1)+'</em>第'+V.passes[s.choice]+'次过辊';
   read=pair([['入口厚度比',fmt(r.H1/r.H0,3)],['出口厚度比',fmt(r.H2/r.H0,3)]]);
   chart=rolls(a);
   note='各层等厚。比值以未轧的四层总厚为 1。图中仅画辊面的接触区域。'+(k<0||k>a.length?'当前材料在辊外。':'当前纵长为初始的 '+fmt(a.length,3)+' 倍。');
 }
 if(m===3){
    if(s.choice!==0)why=s.choice===1?'未经轧长的每片顶角仍为直角。再次打开，四片恰好铺满一周。':'中心周围的材料少了将近 206°。如果不改变轧后的长度，就无法把四片无叠盖地铺满。';
    const alpha=s.choice===1?PI/2:d.alpha;
    chart=fan(alpha);
    read=pair([['四片顶角和',deg(4*alpha)],['缺角',deg(2*PI-4*alpha)]]);
    note='扇形图只比较尖端角度。顶角由轧比决定，杯口形状还取决于折脊与壁面的弯曲。';
 }
 if(m===4){
    cap='<em>'+V.actions[s.choice]+'</em>'+((a.p.t<d.pressing)?'施力':a.p.t<d.off?'保持':a.p.t<d.free?'卸载':'松手');
    const [p0,p1]=a.p.e;
    read=pair([['甲折角',deg(p0,2)],['乙折角',deg(p1,2)]]);
    chart=curves(s,[q[0],q[0]],(v,i)=>v.e[i]/rad,[-90,180],'两组折角变化')+legend(['甲脊','乙脊']);
    note='累计工具功 '+fmt(a.p.work,3)+'，塑性耗散 '+fmt(a.p.damage,3)+'。'+(a.p.impulse>1.e-11?'两道脊正相贴。':p1<0?'乙脊已向反方向弯曲。':'屈服倍数和时间都相对于基准设定。');
 }
 if(m===5||m===6){
    const last=t>=.99;
    cap='<em>'+(m===5?'初次成形':'再试')+'</em>'+['乙折角','储能','工具功'][s.stat];
    const stat=s.stat;
    read=row('第一次','乙折角','储能','header');
    for(let i=0;i<3;i++){
       const v=samples[i];
       read+=row(dot(i)+V.actions[i],deg(v.e[1],2),fmt(v.U,4));
    }
    const values=(v,i)=>stat===1?v.U:stat===2?v.work:v.e[1]/rad;
    const range=stat===1?[0,m===5?.73:.41]:stat===2?(m===5?[-.5,10]:[-.055,.55]):m===5?[-40,45]:[16,36];
    chart=curves(s,q,values,range,stat===1?'弹性储能':stat===2?'累计工具功':'乙脊转角 · 度',0,stat?2:0);
    if(m===5){
       note=last?'三个杯口几乎重合，后两只留下的储能约为第一只的百倍。下一步看“再压”。':'时间、功与能量都为相对量。三种手法分别调目标，动作结束时对齐杯口。';
    }else{
       why=['让工具的开口目标再增加 0.14 弧度，然后完全卸力。第一次留下的记忆原样带入。',
       '只轻轻多撑 0.05 弧度。这个动作下三组都没有新增塑性变形。',
       '只接入再卸下工具，不加行程。用来检查原先的杯口是否还在漂移。',
       '把开口目标收回 0.14 弧度。和向外撑开的实验相比，观察哪一道脊先出现塑性变形。',
       '保持开口目标不变，只把壁弯目标提高 0.20 弧度。另一个方向的弯曲也会改变折脊。',
       '把撑口目标提高 0.10 弧度。观察哪条曲线先离开其余两条。'][s.choice];
       const q=samples.map(v=>v.damage);
       note='本次塑性耗散依次为 '+q.map(x=>fmt(x,4)).join('、')+'。'+(s.choice===0&&last?'后两组只差约 0.10°，原照无法分辨。':'给定的是工具目标，实际位移由受力决定。');
    }
 }
 if(m===7){
   const pic=f.fit,v=f.key.toUpperCase();
   cap='<em>'+v+'</em>视图 '+v+' · '+V.bodies[s.fit];
   read=pair([['同图口沿差',fmt(pic.arc,2),'像素'],['留图口沿差',fmt(pic.hold,2),'像素']]);
   chart=row('六图估计轧比',fmt(f.params[0],3))+row('原图小窗','200 × 148');
   tr=imageReadings(s,f);
   note=(tr?'青线是投影，金点是角点，白点用于定形，橙点检查口沿。':'重置视角后可以叠加测点。')+'留图时只用该图尖端和角点找机位。';
 }
 const set=(id,html)=>{const el=$(id);if(el._last!==html){el.innerHTML=html;el._last=html}};
 set('eyebrow',head);set('question',text);set('explain',why);
 set('readings',read);set('graphic',chart);set('note',note);set('cap',cap);
 set('labels',labels(s,f));
 set('trace',tr);
}
return {lines,names,imageReadings,fmt};
})(CupMechanics,CupShape,CupView,CupData);
