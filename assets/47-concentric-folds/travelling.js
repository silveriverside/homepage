'use strict';
// 外缘二波的方位，以材料编号展开。正负相差 180° 的一对高点属于同一条轴。
const Travelling=(()=>{
 const r=Math.PI/180;
 const ease=(t,f)=>t[f.lo]+(t[f.hi]-t[f.lo])*f.mix;
 function read(h,path,sample){
   const {first,series}=path.spin;
   let x=0,y=0;
   for(let i=0;i<h.length;i++){
      const a=4*Math.PI*i/h.length;
      x+=h[i]*Math.cos(a);y+=h[i]*Math.sin(a);
   }
   const phi=Math.atan2(y,x)*.5/r;
   const history=ease(series[0],sample);
   const edge=phi-first;
   const amount=edge+180*Math.round((history-edge)/180);
   const amp=Math.hypot(x,y)*2/h.length;
   return {amount,first,history,amp,memory:ease(series[1],sample),deviation:ease(series[2],sample)};
 }
 function color(c){return c.ink==='#fbefe1'?['#ffcc7c','#82ede0','#232430']:['#8a3541','#086557','#fff9e9']}
 function pointOnRing(v,degrees){
   const pts=v.ridge.xyz,n=pts.length;
   const u=((degrees%360+360)%360)*n/360;
   const j=Math.floor(u),s=u-j;
   return v.view(pts[j%n].map((x,k)=>x+(pts[(j+1)%n][k]-x)*s)).slice(0,2);
 }
 function marks(l,b,v){
    const {ctx,point,line}=l,{d,area}=b,c=v.colors;
    const u=Math.min(d,area.w/355,area.h/128);
    const {first,amount}=v.spin;
    const [warm,cool,border]=color(c);
    const cap=t=>pointOnRing(v,first+t);
    // 分开标出材料点与沿边移动的示踪点。线沿实际纸边走。
    for(const s of [0,180]){
       const tail=Math.min(32,Math.abs(amount));
       if(tail>1){
          const sign=Math.sign(amount);
          const steps=Math.max(1,Math.round(tail/2.5));
          ctx.save();
          for(let j=0;j<steps;j++){
             ctx.globalAlpha=.12+.78*j/steps;
             const a=amount-tail*sign*(1-j/steps)+s;
             const q=cap(a),p=cap(a+tail*sign/steps);
             line(...q,...p,border,4.3*u);line(...q,...p,cool,2.7*u);
          }
          ctx.restore();
       }
    }
    for(let k=0;k<4;k++){
       const p=cap(k*90);
       point(...p,4.35*u,border,border,u);
       point(...p,3.45*u,k%2?border:warm,warm,1.7*u);
    }
    for(const s of [0,180]){
       const p=cap(amount+s);
       point(...p,7*u,null,border,3.35*u);
       point(...p,7*u,null,cool,2.15*u);
    }
 }
 function ghost(ctx,alt,x,y,unit,c){
   if(!alt)return;
   const {path,sample}=alt;
   const z=path.spin.series[0];
   ctx.save();ctx.beginPath();ctx.moveTo(x(0),y(z[0]));
   for(let i=1;i<=sample.lo;i++)ctx.lineTo(x(path.t[i]),y(z[i]));
   ctx.lineTo(x(sample.t),y(ease(z,sample)));
   ctx.setLineDash([3.6*unit,3.4*unit]);
   ctx.lineWidth=1.32*unit;ctx.strokeStyle=c;ctx.globalAlpha=.84;ctx.stroke();ctx.restore();
 }
 function narrow(l,b,v,s,alt){
   const {area,block,dl}=b,c=v.colors;
   const {ctx,point,text,line,stroke}=l,[warm,cool,border]=color(c);
   const {x,y,w,h}=block;
   const u=Math.min(dl*1.29,w/107,h/98);
   const R=Math.min(h*.21,w*.205),cx=x+w*.5,cy=y+.257*h;
   const {first,amount}=v.spin;
   const Q=(a,t=1)=>[cx+R*t*Math.cos((a+first)*r),cy-R*t*Math.sin((a+first)*r)];
   point(cx,cy,R,null,c.axis,1.3*u);
   for(const j of [0,90,180,270]){
      point(...Q(j),2.05*u,j%180?null:warm,warm,1.21*u);
   }
   line(...Q(amount,.94),...Q(amount+180,.94),cool,1.65*u);
   for(const j of [0,180])point(...Q(amount+j),3*u,cool,border,1.03*u);
   const low=s.m===10&&s.k<2;
   const lo=low?-52:s.m>=10?-6:s.k===1?-96:-6,hi=low?51:s.m>=10?96:s.k===3?186:96;
   const top=y+h*.57,g=.37*h,lft=x+17*u,W=w-22*u;
   const A=t=>lft+W*t/v.path.duration,B=a=>top+(hi-a)/(hi-lo)*g;
   for(const a of [0,hi-6]){
      line(lft,B(a),lft+W,B(a),c.axis,.94*u);
      text(a+'°',lft-2*u,B(a),c.dim,9.4*u,'right');
   }
   const {t,spin}=v.path;
   if(spin.at)line(A(spin.at),top,A(spin.at),top+g,c.axis,u);
   ghost(ctx,alt,A,B,u,warm);
   ctx.beginPath();ctx.moveTo(A(0),B(0));
   for(let j=1;j<=v.sample.lo;j++)ctx.lineTo(A(t[j]),B(spin.series[0][j]));
   ctx.lineTo(A(s.t),B(amount));stroke(cool,1.62*u);
   point(A(s.t),B(amount),3.12*u,cool,border,1.25*u);
   v.scan={lo:lft,w:W,from:top-7*u,to:top+g+7*u};
 }
 function graph(l,b,v,s,alt){
   if(b.block)return narrow(l,b,v,s,alt);
   const {area,graph,dl,fw,end,d}=b,c=v.colors;
   if(!graph)return;
   const {ctx,text,point,line,stroke}=l;
   const {amount,memory,first}=v.spin;
   const [warm,cool,border]=color(c);
   const y=end-graph;
   const compact=graph<60*d;
   const u=Math.min(dl,graph/(compact?48:80),fw/306);
   const size=Math.min(12*u,fw/26);
   const total=Math.min(fw*.86,490*d);
   const left=area.cx-total*.5;
   const R=Math.min(graph*(compact?.357:.299),total*.134,48*d);
   const cx=left+R,cy=y+graph*(compact?.49:.442);
   const x0=left+R*2+Math.min(32*u,total*.086);
   const top=y+(compact?.35:1.86)*size;
   const h=graph-(compact?1.03:3.45)*size;
   const width=left+total-x0;
   const ring=(ang,T=1)=>[cx+T*R*Math.cos((ang+first)*r),cy-T*R*Math.sin((ang+first)*r)];
   point(cx,cy,R,null,c.axis,1.5*u);
   for(const a of [0,90]){
      line(...ring(a,.94),...ring(a+180,.94),c.axis,.91*u);
      for(const j of [a,a+180])point(...ring(j),2.65*u,a?null:warm,warm,1.1*u);
   }
   if(!compact)text('纸面方位',cx,end-size*.76,c.dim,size*.9);
   for(const a of [0,180]){
     ctx.beginPath();
     ctx.arc(cx,cy,R,-(a+first)*r,-(a+first+amount)*r,amount>=0);
     stroke(cool,1.52*u);
     point(...ring(a+amount),4.08*u,cool,border,1.24*u);
   }
   line(...ring(amount,.88),...ring(amount+180,.88),cool,1.32*u);
   const x=t=>x0+width*t/v.path.duration;
   const low=s.m===10&&s.k<2;
   const lo=low?-54:s.m>=10?-8:s.k===1?-97:-8,hi=low?54:s.m>=10?98:s.k===3?188:s.k===4?110:98;
   const Y=a=>top+h*(hi-a)/(hi-lo);
   const jump=v.path.spin.at;
   if(jump){
     ctx.setLineDash([3*u,3*u]);line(x(jump),top,x(jump),top+h,c.dim,.87*u);ctx.setLineDash([]);
   }
   const step=low?45:90;
   for(let i=Math.ceil(lo/step)*step;i<hi;i+=step){
     const py=Y(i);
     line(x0,py,x0+width,py,c.axis,.96*u);
     if(!compact||h>39*u)text(i+'°',x0-4*u,py,c.dim,.82*size,'right');
   }
   ghost(ctx,alt,x,Y,u,warm);
   const {t,spin}=v.path,z=spin.series[0];
   ctx.beginPath();ctx.moveTo(x0,Y(z[0]));
   for(let i=1;i<=v.sample.lo;i++)ctx.lineTo(x(t[i]),Y(z[i]));
   ctx.lineTo(x(s.t),Y(amount));stroke(cool,1.94*u);
   point(x(s.t),Y(amount),3.88*u,cool,border,1.33*u);
   if(!compact){
      text('转过的角度',x0,y+.65*size,c.ink,size,'left',true);
      const a=memory<.0001?'记忆未变':'改写 '+memory.toFixed(2)+'°';
      text(a,x0+width,y+.65*size,memory>.0001?warm:c.dim,size,'right',true);
      const bot=end-size*.76;
      text('0',x0,bot,c.dim,.9*size,'center');
      text(jump?(v.key==='xh'?'不再推':'再推一次'):'模型时间',x0+width*.5,bot,c.dim,.9*size);
      text('τ '+v.path.duration.toFixed(1),x0+width,bot,c.dim,.9*size,'right');
   }
   v.scan={lo:x0,w:width,from:y,to:end};
 }
 // 一起显示，左半读第六道角，后半看纸边二波。两段使用各自的纵轴。
 function forming(l,b,v,s){
   if(!b.graph&&!b.block)return;
   const {ctx,line,text,stroke,point}=l,c=v.colors;
   const {head,tail,duration}=v.path;
   const [warm,cool,border]=color(c);
   const h=b.block?.h||b.graph,w=b.block?.w||Math.min(b.fw*.908,b.fw>730*b.d?670*b.d:510*b.d);
   const x=b.block?.x??b.area.cx-w/2,y=b.block?.y??b.end-h;
   const tiny=!!b.block||w<230*b.d,short=h<69*b.d;
   const u=Math.min(b.d,Math.max(.7*b.d,h/90),w/(tiny?112:278));
   const fs=Math.min(12.2*u,w/(tiny?9.6:22));
   const L=x+(tiny?4:21)*u,W=w-(tiny?10:48)*u;
   const top=y+(short?.32:1.9)*fs,H=h-(short?.71:3.42)*fs;
   const pivot=head.duration;
   const A=t=>L+W*t/duration;
   const m=A(pivot),Z=tail.spin.series[0];
   const B=a=>top+H*(1-a/44);
   const neg=s.k===2,hi=neg?109:119,lo=neg?-109:-11;
   const C=z=>top+H*(hi-z)/(hi-lo);
   const now=s.t,phase=v.spin;
   const stage=now>=pivot;
   const edge=neg?-90:90;
   if(!short){
      if(!tiny){
        text('第六道',L,y+fs*.78,c.ink,fs,'left',true);
        text('实角',L+fs*3.65,y+fs*.78,cool,fs,'left',true);
        text('永久',L+fs*6.1,y+fs*.78,warm,fs,'left',true);
        const shown=phase?.amount;
        const label=stage?(phase.memory>.0001?'改写 '+phase.memory.toFixed(2)+'°':'转角 '+shown.toFixed(1)+'°'):'再推后读转角';
        text(label,L+W,y+fs*.78,stage&&phase.memory>.0001?warm:c.ink,fs,'right',true);
      }else text(stage?'高点转角':'第六道',x+w*.5,y+fs*.75,c.ink,fs,'center',true);
   }
   for(let n of [0,42]){
      line(L,B(n),m-2*u,B(n),c.axis,.83*u);
      if(!tiny&&(!short||H>36*u))text(n+'°',L-3*u,B(n),c.dim,.84*fs,'right');
   }
   for(let n of neg?[-90,0,90]:[0,90]){
      line(m+2*u,C(n),L+W,C(n),c.axis,.83*u);
      if(!tiny&&(!short||H>36*u))text(n+'°',L+W+3*u,C(n),c.dim,.84*fs,'left');
   }
   ctx.save();ctx.setLineDash([3*u,4*u]);
   line(m,top-2*u,m,top+H+2*u,c.dim,.9*u);
   line(A(3),top,A(3),top+H,c.axis,u);
   ctx.restore();
   if(!short){
     const base=y+h-.58*fs;
     text('0',L,base,c.dim,fs*.87,'left');
     if(!tiny)text('3 松手',A(3),base,c.dim,.87*fs);
     text(tiny?'6':'6 再推',m,base,c.dim,.87*fs);
     text('11.4',L+W,base,c.dim,.87*fs,'right');
   }
   const tr=(series,get,hue,dash,coord,offset,limit,value)=>{
      ctx.save();
      if(dash)ctx.setLineDash([4.2*u,3.3*u]);
      ctx.beginPath();ctx.moveTo(A(offset),coord(get(0)));
      let j=1;
      for(;j<series.t.length&&series.t[j]+offset<=limit;j++)ctx.lineTo(A(offset+series.t[j]),coord(get(j)));
      ctx.lineTo(A(limit),coord(value));stroke(hue,dash?1.46*u:1.88*u);
      ctx.restore();
      if(limit===now)point(A(limit),coord(value),3.37*u,hue,border,1.13*u);
   };
   const q=stage?head.rows.at(-1):v.sample.r;
   tr(head,i=>head.rows[i][6],cool,false,B,0,Math.min(pivot,now),q[6]);
   tr(head,i=>head.rows[i][12],warm,true,B,0,Math.min(pivot,now),q[12]);
   if(stage)tr(tail,i=>Z[i],cool,false,C,pivot,now,phase.amount);
   v.scan={lo:L,w:W,from:y,to:y+h};
 }
 return {read,marks,graph,forming};
})();
