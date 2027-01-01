// 相同的拱窗，左边是目光追出去的地方，右边是手边的东西。
// 拱券和铅线固定在玻璃上。外景和皮影在帘后的两层，迎着镜头分别移动。
// 随房间分批画好。哪一页打开过、哪只手停过，必须到走进长廊时才知道。
import * as T from 'three';
import { random, smooth, TAU, V } from '../../lib/geometry.js';

const stories=[
  ['shore','seed'], ['fire','oracle'], ['field','leaf'], ['sky','crane'],
  ['tower','sill'], ['waves','piano'], ['reel','note'], ['city','mirror'],
  ['tram','coin'], ['flower','shade'], ['ridge','home'], ['stars','sprout']
];
const colors=[
  [0x183264,0x50dbba,0xffd680,0xe58460],
  [0x29235d,0x99abfe,0xffcf93,0xe65768],
  [0x3e1547,0xf38d72,0xffe5a5,0xf2546f],
  [0x183366,0x53c9f7,0xffe7bd,0xb25886],
  [0x211633,0xd65366,0xffc05d,0xf26946],
  [0x241d58,0x4eb7e0,0xcdffea,0xc7a0ff],
  [0x5b224a,0xe6677f,0xffdca3,0x9949a0],
  [0x141d4b,0x647bec,0xffe295,0xfd7495],
  [0x24225a,0xbb78c9,0xffaf8b,0xdb4d78],
  [0x624779,0xf79d7d,0xffde91,0xefa394],
  [0x1b3a67,0x53afc8,0xfffcad,0xf68552],
  [0x1c285b,0x713fa1,0xffdea1,0xc46c98]
];
const glass=(c)=>{
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  map.anisotropy=4;
  return map;
};
function paper(size){
  const c=document.createElement('canvas');
  c.width=size;c.height=Math.round(size*5/3);
  const g=c.getContext('2d');
  g.scale(size/384,size/384);
  return {c,g};
}
const dark='#130f29',umber='#422140',warm='#b45346',honey='#ffcf76',cream='#fff6bf';
function tools(g) {
  const dot=(color,x,y,r,h=r,a=0)=>{
    g.fillStyle=color;g.beginPath();g.ellipse(x,y,r,h,a,0,TAU);g.fill();
  };
  const fill=(color,points,line,w=2)=>{
    g.fillStyle=color;
    if(typeof points==='string'){
      const p=new Path2D(points);
      g.fill(p);
      if(line){g.strokeStyle=line;g.lineWidth=w;g.stroke(p);}
      return;
    }
    g.beginPath();g.moveTo(points[0],points[1]);
    for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
    g.closePath();g.fill();
    if(line){g.strokeStyle=line;g.lineWidth=w;g.stroke();}
  };
  const pen=(color,w,points)=>{
    g.lineWidth=w;g.strokeStyle=color;
    if(typeof points==='string'){g.stroke(new Path2D(points));return;}
    g.beginPath();g.moveTo(points[0],points[1]);
    for(let j=2;j<points.length;j+=2)g.lineTo(points[j],points[j+1]);
    g.stroke();
  };
  const ring=(color,w,x,y,r,h=r,a=0)=>{
    g.strokeStyle=color;g.lineWidth=w;g.beginPath();g.ellipse(x,y,r,h,a,0,TAU);g.stroke();
  };
  const box=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h);};
  return {pen,fill,dot,ring,box};
}

// 灯后的四层景片。色块和刷痕在玻璃的纹理坐标里，不跟着画面游动。
function view(id,lite){
  const {c,g}=paper(lite?288:432),rng=random(id*79+17);
  const {pen,fill,dot,ring,box}=tools(g);
  const sky=g.createLinearGradient(0,0,0,640);
  for(const [u,tint] of [[0,'#251d59'],[.26,'#679499'],[.44,'#dee2ca'],[.57,'#fffada'],[.86,'#476182'],[1,'#161e4d']])sky.addColorStop(u,tint);
  box(sky,0,0,384,640);
  const sun=122+id*37%155;
  const dusk=g.createRadialGradient(sun,269,10,sun,269,224);
  dusk.addColorStop(0,'#ffffe6');dusk.addColorStop(.4,'#fff8e5aa');dusk.addColorStop(1,'#fdc36e00');
  dot(dusk,sun,269,225);
  for(const r of [52,56,74,106])ring('#fffcceac',r<60?1.7:.96,sun,269,r);
  dot(cream,sun,269,49);
  for(let i=0;i<32;i++) {
    const a=TAU*i/32,x=Math.sin(a),y=Math.cos(a);
    pen('#fff9e5a2',1.4,[sun+x*61,269+y*61,sun+x*70,269+y*70]);
  }
  for(let j=0;j<13;j++) {
    const x=rng()*397-24,y=72+rng()*198,r=11+rng()*33;
    for(let i=0;i<6;i++){
      const h=r*(.24+.55*rng()),u=x+r*i*.4;
      dot('#ffefd288',u,y+h*.4,h,h*.42);
      pen('#fff8d774',1.7,[u-h,y+h*.81,u+h+12,y+h*.81]);
    }
  }
  // 纸片上的远山、前山、漂浮的水影各自收边。
  for(let j=0;j<4;j++){
    const c=['#7570908a','#3c558394','#293667b0','#251c4eab'][j];
    const points=[-5,700];
    for(let x=-5;x<=396;x+=3){
      const valley=34-155*Math.pow(Math.abs(x-173)/235,3);
      const y=287+j*54+valley+25*Math.sin(x*.016+j*3.34+id*2.64)+4*Math.sin(x*.151+id)+rng()*6;
      points.push(x,y);
      if(rng()>.69)pen('#343c79c9',1+rng(),[x,y+5,x-1,y-20*rng()]);
    }
    points.push(400,700);fill(c,points);
    pen('#ffdbc96a',1.6,points.slice(2,-2));
  }
  for(let j=0;j<3200;j++){
    const x=rng()*393,y=rng()*645,v=rng();
    g.globalAlpha=.08+v*.26;
    pen(rng()>.51?'#212047':'#fffbc0',.57+rng()*1.63,[x,y,x+(y>397?1:.39)*v*14,y+(y>397?-1:-5)*v]);
  }
  g.globalAlpha=1;
  return glass(c);
}

function tracery(lite){
  const {c,g}=paper(lite?300:480),rng=random(714);
  const {pen,fill,dot,ring,box}=tools(g);
  // 柳叶拱、内侧的暖金包边与两列小玻璃。
  const lead=(s,w=4)=>{
    pen('#150f26',w,s);
    g.save();g.translate(1.43,-1.4);
    pen('#ecc580b9',w*.229,s);g.restore();
  };
  for(const invert of [false,true]){
    g.save();
    if(invert){g.translate(384,0);g.scale(-1,1);}
    fill('#231931d4','M0 0H192C116 51 17 106 17 244V612H0Z');
    for(const q of [0,11,31]){
      g.save();g.translate(q,q);
      g.scale(1-q/192,1);
      lead('M192 9 C97 68 14 119 14 259 V596',q===11?4:8);
      g.restore();
    }
    for(let j=0;j<12;j++) {
      const y=j*31+222;
      lead([17,y,42,y-5],2.8);dot(j%3?warm:honey,27,y+12,5,6);
    }
    lead('M192 124 Q131 110 94 199 Q60 279 46 270',2.5);
    lead('M192 486 C107 487 82 438 43 420',3.4);
    lead('M43 433 Q82 530 192 497',2.4);
    for(let j=0;j<9;j++){
      const x=39+j*18;
      lead([x,551,x+7,532,x+18,554,x+9,572,x,551],2.2);
      dot(j%2?cream:warm,x+9,552,4);
    }
    for(let j=0;j<9;j++){
      const a=j*.126+2.96;
      fill('#24163e9c',[192+147*Math.cos(a),287+163*Math.sin(a),192+172*Math.cos(a+.07),287+203*Math.sin(a+.07),192+147*Math.cos(a+.13),287+163*Math.sin(a+.13)]);
    }
    g.restore();
  }
  for(const y of [512,525,580,593,611])lead([0,y,384,y],y===593?10:4);
  box('#171326ce',0,611,384,29);
  const x=192,y=115;
  for(let i=0;i<6;i++){
    const a=TAU*i/6;
    ring(dark,4,x+Math.sin(a)*32,y+Math.cos(a)*32,16,26,-a);
  }
  dot('#ff9f58',x,y,21);
  for(const [r,width]of [[22,7],[15,3],[60,4],[67,2]])ring(dark,width,x,y,r);
  dot('#fff7ba',x-1,y-1,5);
  for(let j=0;j<68;j++){
    const a=TAU*j/68;
    pen('#f9ce8482',2,[x+Math.sin(a)*28,y+Math.cos(a)*28,x+Math.sin(a)*45,y+Math.cos(a)*45]);
  }
  for(let j=0;j<3500;j++) {
    const x=rng()*384,y=rng()*640;
    g.globalAlpha=rng()*.38;
    pen(rng()>.59?cream:dark,.6+rng(),[x,y,x+2+rng(),y-1.3]);
  }
  return glass(c);
}

// 皮影画在各自的油纸上。动态部分与静态层用同一坐标，合在玻璃之后。
// 回忆来自来路，不从访客收集头像或文字。
function shadow(name,lite,alternate=false){
  const {c,g}=paper(lite?264:396);
  const {pen,fill,dot,ring,box}=tools(g);
  const rng=random(413+name.charCodeAt(0)*131+name.length);
  function crown(x,y,w,h,tint=dark){
    g.save();g.translate(x,y);g.scale(w,h);
    pen(tint,4,'M8 0 Q-27 -64 -15 -149');
    pen(tint,2,'M-12 -31 Q36 -53 53 -110 M-14 -79 Q-49 -88 -71 -105');
    for(let i=0;i<90;i++){
      const x=rng()*130-66;
      const y=-(86+rng()*58+34*Math.cos(x*.02));
      dot(i%3?warm:umber,x,y,rng()*14+3,7,.3);
      if(i%6===0)pen(honey,2,[x,y-6,x+10,y-2,x+12,y+1]);
    }
    g.restore();
  }
  function oldWindow(){
    const arch='M60 463V241C68 152 119 131 192 112C265 131 316 152 324 241V463Z';
    fill('#ffd9686a',arch,dark,11);
    pen(dark,10,[187,117,187,462]);
    pen(dark,7,[60,263,321,263]);
    pen(umber,5,[60,353,321,353]);
    pen(cream,2,[187,124,187,451]);
    for(const s of [-1,1]){
      pen(dark,6,[192+70*s,145,192+70*s,460]);
      for(let j=0;j<24;j++) {
        box(rng()<.3?honey:dark,200+s*113,237+j*9,11,5);
      }
    }
    box(dark,19,451,350,16);box(umber,37,468,328,23);box(honey,16,449,350,4);
    for(let j=0;j<5;j++){
      const w=87-j*3,x=247+Math.sin(j*2)*8,y=442-j*14;
      box(dark,x,y-6,w,14);box(j%3?warm:honey,x+5,y-3,w-10,8);
      box(cream,x+8,y-2,w-20,1);
    }
    for(let k=0;k<11;k++){
      const y=261+rng()*90,x=75+rng()*132;
      pen(dark,2.9,'M140 398 Q'+x+' '+(y+16)+' '+x+' '+y);
      dot(umber,x,y,8,14,.42*k);
      dot(k%3?warm:honey,x-2,y-3,6,10,.42*k);
    }
    fill(dark,'M115 363H164Q147 388 170 399Q195 427 161 452H120Q87 429 106 399Q124 388 115 363');
    pen(warm,3,'M122 365Q132 387 115 404Q101 431 126 446');
    dot(cream,114,417,4);
  }
  const keys=()=>{
    const x=33,y=358,dx=18.7;
    box(dark,23,y-28,338,122);
    for(let i=0;i<17;i++){
      box(cream,x+dx*i,y,dx-2,79);
      box('#be7767',x+dx*i,y+69,dx-2,10);
    }
    for(let i=0;i<16;i++)if(![2,6].includes(i%7)){
      box(dark,x+dx*(i+1)-7,y,11,45);
      box(umber,x+dx*(i+1)-6,y+34,9,7);
    }
    pen(honey,3,[31,y-9,359,y-9]);
  };
  const floret=(x,y,r,amount=74)=>{
    for(let j=0;j<amount;j++){
      const a=TAU*j/amount+.08*rng();
      const length=(.65+rng()*.39)*r,dx=Math.sin(a),dy=Math.cos(a);
      const px=x+length*dx,py=y+length*dy;
      pen(umber,1.7,[x,y,px,py]);
      dot(dark,px-dx*6,py-dy*6,2,6,-a);
      for(let k=-3;k<4;k++){
        pen(cream,1.2,[px,py,px+12*dx+k*4*dy,py+12*dy-k*4*dx]);
      }
      dot(cream,px+10*dx,py+11*dy,2.2);
    }
    dot(dark,x,y,13);dot(honey,x-3,y-4,6);
  };
  const mountain=(j,h,tint)=>{
    const b=[-20,650];
    for(let x=-20;x<=407;x+=4)b.push(x,h+41*Math.cos(2*x*.021+j)+22*Math.cos(.068*x+j)-rng()*9);
    b.push(410,651);fill(tint,b);
    pen(honey,2,b.slice(2,-2));
  };
  const town=(x,y,r)=>{
    g.save();g.translate(x,y);g.scale(r,r);
    for(const [l,w,h]of [[-123,77,140],[-70,95,185],[26,42,94],[74,38,215]]){
      box(dark,l,-h,w,h);
      const p=[l-17,-h,l+w*.39,-h-41,l+w+12,-h,l+w,-h+10,l,-h+6];
      fill(umber,p,dark,4);pen(honey,2,p.slice(0,6));
      pen(dark,4,[l+w*.39,-h-39,l+w*.39,-h-68]);
      for(let j=0;j<4;j++)for(let k=0;k<w-17;k+=16){
        const y=18-h+j*37;
        if(y>-8)continue;
        box(rng()<.37?honey:warm,l+8+k,y,7,19);
        box(dark,l+8+k,y+6,7,3);
      }
      if(l<10)pen(umber,10,[l-9,-h+47,l+w+10,-h+47]);
    }
    pen(dark,14,[-155,0,143,0]);pen(honey,3,[-155,-5,127,-5]);
    for(let i=-3;i<=3;i++)box(dark,41*i,0,18,108);
    g.restore();
  };
  const water=(y)=>{
    for(let j=0;j<140;j++){
      const w=rng()*48,x=rng()*326,cy=y+rng()*(462-y);
      pen(j%5?umber:cream,2+rng()*3,[x,cy,x+w,cy+Math.cos(j)*4]);
    }
  };
  const gull=(x,y,r)=>{
    g.save();g.translate(x,y);g.scale(r,r);
    fill(dark,'M-44 11Q-9 -17 1 5Q16 -21 44 8Q14 -10 2 16Q-18 -2 -44 11');
    g.restore();
  };
  const moon=(x,y,r)=>{
    dot(warm,x,y,r);ring(dark,5,x,y,r);ring(honey,3,x,y,r+8);
    for(let k=0;k<32;k++){
      const a=k*TAU/32,dx=Math.cos(a),dy=Math.sin(a);
      pen(cream,2,[x+(r+9)*dx,y+(r+9)*dy,x+(r+22-6*(k%2))*dx,y+(r+22-6*(k%2))*dy]);
    }
  };
  switch(name){
    case 'shore':
    case 'ridge':
      if(name==='shore'&&alternate){
        moon(239,182,41);
        fill(umber,'M42 311Q177 86 342 287L360 361Q212 155 35 386Z',dark,6);
        pen(honey,4,'M39 310Q176 96 343 282');
        for(let i=0;i<11;i++){
          const x=50+i*28.7,y=202+98*Math.pow((x-195)/147,2);
          pen(dark,6,[x,y,x-2,y-22]);dot(warm,x-2,y-24,4);
        }
        pen(dark,6,'M36 292Q157 97 361 282');
        water(343);
        g.save();g.translate(-4,8);g.rotate(-.058);
        fill(warm,'M56 361C94 307 172 307 246 357Q282 358 312 317Q303 368 280 371Q302 382 313 423Q283 393 243 386Q111 430 56 361Z',dark,6);
        fill(honey,'M56 361Q129 423 244 378L160 360Z',dark,3);
        pen(dark,4,'M119 333Q136 362 116 393');
        dot(dark,92,352,12);dot(cream,88,348,4);
        fill(umber,'M143 325Q161 289 209 295L193 337Z',dark,3);
        for(let i=0;i<5;i++)for(let k=0;k<3;k++){
          const x=142+15*i+k%2*7.5,y=345+12*k+i*1.4;
          pen(dark,2,'M'+x+' '+y+'q14 5 0 11');
        }
        g.restore();break;
      }
      moon(140,224,48);
      mountain(2,316,umber);mountain(0,352,dark);
      if(name==='shore'){box('#414991',0,375,385,217);water(372);}
      else crown(272,415,1.04,1.29);
      for(const [x,y,r]of [[201,246,.61],[269,208,.43],[291,254,.34]])gull(x,y,r);
      break;
    case 'tower':
    case 'home':
      town(166,412,.78);crown(289,437,.76,.95);
      water(415);
      break;
    case 'seed':
    case 'flower':
      pen(dark,11,'M99 575Q218 384 189 277');
      pen(cream,2.5,'M93 575Q212 384 184 277');
      floret(191,273,105,name==='seed'?67:22);
      fill(umber,'M73 371L109 392L86 402L136 424L121 438L157 499Q77 452 73 371',dark,2);
      break;
    case 'sill': oldWindow();break;
    case 'stars':
    case 'field':
      for(let j=0;j<26;j++){
        const a=rng()*TAU,r=70+rng()*88;
        dot(dark,188+r*Math.cos(a),302+r*Math.sin(a),2+rng()*3.45);
      }
      for(let j=0;j<7;j++){
        ring(j%2?dark:umber,3,189,315,31+j*20,29+3*j,j*.6);
        ring(honey,1,191,314,31+j*20,30+3*j,j*.6);
      }
      if(alternate) {
        for(let x=-115;x<118;x+=6) for(let y=-130;y<136;y+=6) {
          if(x*x+y*y>131**2)continue;
          const d=13*Math.sin(x*.048+y*.05)+7*Math.sin(x*.034);
          pen('#35186ada',2,[192+x,308+y,192+x+3,302+y-d*.32]);
        }
      }
      moon(188,315,27);
      break;
    case 'leaf':
      fill(dark,'M25 303L160 323L196 348L239 321L361 317V404L220 436L196 447L152 432L25 409Z');
      for(const s of [-1,1]){
        g.save();g.translate(193,403);g.scale(s,1);
        for(let i=0;i<6;i++){
          g.translate(0,-5);
          fill(i===5?cream:honey,'M0 21Q31 -6 153 -3L139 -112Q72 -117 0 -84Z',dark,3);
        }
        for(let y=-46;y<-7;y+=9)pen(umber,2,'M18 '+y+' Q61 '+(y-25)+' 127 '+(y-18));
        g.restore();
      }
      fill(alternate?warm:honey,'M192 402 Q192 218 261 156 L264 289 Q211 325 192 402',dark,4);
      for(let k=0;k<9;k++)dot(dark,114+44*Math.sin(k),209+k*12,3);
      break;
    case 'sky':
      if(alternate){
        // 记得的是落在笔上的一拍。两侧都去过的人仍会在对面看见鹤。
        g.save();g.translate(199,301);g.rotate(-.431);
        pen(dark,11,[-155,101,-11,37]);
        fill(warm,'M-19 34 Q-8 15 17 15 Q11 35 -19 41',dark,3);
        for(const s of [-1,1]){
          g.save();g.scale(s,1);
          fill(dark,'M0 -18 C60 -96 151 -102 142 -74 Q135 -12 98 -5 C121 22 112 66 58 63 L79 99 L49 73 Q14 65 0 13Z');
          fill('#66b697','M13 -12 Q46 -61 116 -73 Q122 -47 89 -21 L31 -8 Q95 -3 80 28 Q47 66 13 25Z',dark,2);
          for(let k=0;k<7;k++){
            const a=(k-3)*.259;
            pen(dark,3,[12,-7,38+76*Math.cos(a),-18+78*Math.sin(a-.3)]);
            dot(cream,125-k*4,-59+k*7,2.8,1.87,-.8);
          }
          dot(warm,67,43,15,11,-.44);
          dot(dark,67,41,11,8,-.44);
          dot(cream,72,41,4.5);
          pen(dark,2.8,'M0 -22 Q7 -62 33 -61');
          dot(dark,33,-61,3);
          g.restore();
        }
        dot(dark,0,4,8,38);dot(honey,-3,-24,2.36);
        g.restore();break;
      }
      for(let k=0;k<7;k++)gull(80+rng()*241,204+rng()*176,.29+rng());
      pen(dark,3,'M52 516Q151 400 240 269');
      fill(umber,[149,238,240,186,288,225,256,290,186,320],dark,3);
      fill(warm,[151,239,288,225,186,320],dark,2);
      pen(cream,3,[151,239,288,225,243,187,185,320]);break;
    case 'crane':{
      if(!alternate){
        fill(warm,[90,354,197,249,315,357,202,408],dark,5);
        pen(honey,3,[90,354,315,357,209,297,202,408,158,308,258,388]);
      }else{
        fill('#db6650',[91,220,217,369,293,331,263,228,224,253,89,361],dark,4);
        fill(warm,[212,330,260,186,303,252,258,223,245,346],dark,4);
        fill(honey,[68,271,234,292,291,362,178,402],dark,4);
        fill(warm,[68,271,178,402,207,341],dark,3);
        pen(cream,3,[70,270,216,293,262,186]);
      }
      pen(umber,2,[62,405,238,417,326,405]);break;
    }
    case 'fire':
      for(let j=0;j<6;j++){
        const x=52+j*57,y=278+60*Math.sin(2.1*j);
        box(dark,x-13,y,28,510-y);box(umber,x-7,y+1,17,507-y);
        pen(dark,3,[x,y-27,x,y+12]);
        dot(honey,x,y-38,16,36,.14);dot(cream,x+1,y-35,9,21,.27);
      }
      break;
    case 'oracle':{
      const path='M110 204Q194 128 270 214L306 318Q318 408 224 450L160 446Q65 404 78 303Z';
      fill(umber,path,dark,6);g.save();g.clip(new Path2D(path));
      for(let y=0;y<4;y++)for(let x=0;x<5;x++){
        const u=47+x*70+(y%2)*34,h=218+65*y;
        const v=[];
        for(let i=0;i<6;i++)v.push(u+39*Math.sin(i*TAU/6),h+42*Math.cos(i*TAU/6));
        fill(x%2?honey:'#ce9556',v,dark,4);
        pen('#66273194',2,[u-20,h-4,u,h-19,u+18,h]);
      }
      if(alternate) {
        pen(dark,5,[176,165,186,298,144,345,194,399,191,466]);
        pen(dark,3,[186,298,253,318,291,245]);
        pen(cream,1.5,[179,165,189,298,150,345,197,399,194,466]);
      }
      g.restore();break;
    }
    case 'waves':{
      fill('#1e356a','M-10 439Q67 397 111 335Q192 190 258 256Q344 273 309 369Q293 299 247 312Q169 371 277 433L390 400V595H-5Z',dark,4);
      for(let i=0;i<11;i++) {
        const y=i*7;
        pen(i%3?honey:cream,2,'M26 '+(437+y)+'Q112 '+(380+y)+' 140 '+(317+y)+' Q260 '+(175+y*1.7)+' 304 '+(322+y));
      }
      gull(126,218,.69);
      if(alternate)fill(honey,[237,151,177,222,219,218,167,302,267,197,220,196],dark,2);
      break;
    }
    case 'piano':{
      keys();
      if(alternate)for(let j=0;j<8;j++){
        const y=217+rng()*84,x=94+rng()*157;
        dot(umber,x,y,10,18,j);dot(warm,x-2,y-1,7,14,j);dot(cream,x+2,y-10,2);
      }
      break;
    }
    case 'reel':
      for(const [x,y]of [[115,235],[258,229]]) {
        dot(dark,x,y,67);
        ring(honey,3,x,y,60);ring(warm,3,x,y,55);
        for(let j=0;j<5;j++){
          const a=TAU*j/5;
          dot(honey,x+37*Math.cos(a),y+37*Math.sin(a),13);
        }
        dot(cream,x,y,9);
      }
      box(dark,89,300,191,120);
      box(honey,136,324,68,32);
      for(let y=0;y<3;y++)box(warm,100,366+y*10,85,5);
      fill(umber,[275,317,314,305,314,369,275,358],dark,6);
      for(const x of [63,240])pen(dark,14,[168,404,x,510]);
      break;
    case 'note':
      if(alternate){
        fill(warm,[68,315,192,190,322,321,278,402,86,421],dark,6);
        fill(cream,[108,371,92,217,263,192,283,364],dark,4);
        for(let k=0;k<3;k++)pen(umber,3,[128,252+17*k,221-16*k,236+16*k]);
      }
      fill(honey,[65,304,184,367,317,300,323,449,67,453],dark,5);
      if(!alternate)fill(warm,[65,305,318,300,188,385],dark,4);
      pen(umber,3,[65,451,149,356]);pen(umber,3,[320,448,227,357]);
      dot(warm,192,371,23);ring(dark,5,192,371,24);ring(cream,2,192,371,14);
      break;
    case 'city':
      town(195,421,1.11);moon(286,215,39);break;
    case 'mirror':
    case 'shade':
      ring(dark,16,195,305,116,148);ring(honey,4,195,305,109,141);
      if(alternate||name==='shade'){
        fill(dark,'M129 402Q139 383 160 367L157 343Q101 306 128 247Q212 171 246 261L243 275L266 311H249Q256 348 217 349L218 377L239 392Q249 405 256 414L206 438L147 422Z');
        pen(warm,4,'M167 222Q219 197 240 267 M164 387Q169 355 159 334');
      }else for(let j=0;j<4;j++)pen(cream,6,[145+j*32,313+j*15,172+j*31,251+j*17]);
      box(dark,121,456,142,12);break;
    case 'tram':
      for(let i=0;i<4;i++){
        const x=107*i-7;
        box(dark,x,366,14,179);pen(dark,12,'M'+x+' 496Q'+x+' 368 '+(x+52)+' 369Q'+(x+107)+' 370 '+(x+107)+' 494');
      }
      box(umber,58,282,245,62);box(dark,44,349,278,11);
      for(let j=0;j<8;j++)box(honey,67+j*30,291,21,33);
      pen(dark,6,[136,282,162,248,220,248,191,282]);
      for(const x of [98,258])dot(dark,x,352,12);
      pen(dark,4,[0,243,392,246]);break;
    case 'coin':
      for(const [x,y,r]of [[114,353,58],[266,350,54],[193,240,76]]){
        dot(umber,x,y,r);ring(dark,7,x,y,r);
        ring(honey,4,x,y,r-8);ring(honey,1.8,x,y,r-13);dot(honey,x,y,r*.47);dot(umber,x+9,y-9,r*.4);
      }
      break;
    case 'sprout':
      pen(dark,8,'M184 487Q168 386 208 263');
      for(let i=0;i<7;i++){
        const y=302+i*22,s=i%2?1:-1;
        g.save();g.translate(191,y);g.scale(s,1);
        fill(umber,'M0 0Q12 -34 95 -49Q64 2 0 0',dark,4);
        pen(honey,2,'M6 -4Q40 -19 87 -45');g.restore();
      }break;
  }
  return glass(c);
}

// 入射方向取世界坐标。反射相机和正视相机看到同一片玻璃的不同折光。
// 近玻璃表层有铅丝，里面一层是人的影子与剪纸，更远才是山。
const film=`
  uniform sampler2D landscape,puppet,variant,metal;
  uniform vec3 night,sky,day,ember;
  uniform vec4 light;
  uniform vec4 memory;
  uniform vec4 walking;
  uniform vec3 flame;
  uniform float hand;
  varying vec2 card;
  varying vec3 place;
  float hash21(vec2 st){
    vec3 a=fract(st.xyx*.1073);
    a+=dot(a,a.yzx+33.3);return fract((a.x+a.y)*a.z);
  }
  float cell(vec2 p){
    vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
    return mix(mix(hash21(i),hash21(i+vec2(1,0)),f.x),
      mix(hash21(i+vec2(0,1)),hash21(i+vec2(1)),f.x),f.y);
  }
  float oval(vec2 d,vec2 r,float f){return 1.-smoothstep(.86,1.+f,length(d/r));}
  float silhouette(vec2 pos,float stride){
    float tilt=.06*sin(stride*.41);
    vec2 p=pos-vec2(0.,.033*cos(stride));
    p.x-=tilt*p.y;
    float head=oval(p-vec2(.035,1.71),vec2(.191,.25),.18);
    float shoulders=oval(p-vec2(0.,1.37),vec2(.354,.173),.21);
    float h=clamp((p.y-.46)/.9,0.,1.);
    float coat=oval(p-vec2(0.,1.02),vec2(.349-.14*h+.074*h*h,.534),.13);
    float arms=oval(vec2(abs(p.x)-.31+.1*sin(stride)*(.88-p.y),p.y-1.14),vec2(.071,.34),.31);
    float legs=oval(vec2(abs(p.x)-.111-.19*cos(stride)*(.52-p.y),p.y-.36),vec2(.103,.39),.25);
    return max(head,max(arms,max(shoulders,max(coat,legs))));
  }
  void main(){
    vec2 uv=card;
    vec3 view=cameraPosition-place;
    float dist=length(view);
    float torch=light.w*exp(-.45*max(.0,distance(place,flame)-2.2)-.18*abs(place.y-flame.y));
    vec2 incident=vec2(hand*view.z,view.y)/max(1.,abs(view.x));
    float rim=cell(uv*vec2(58.,101.));
    vec2 ripple=vec2(.007*cell(uv*vec2(9.,15.)+.84),.008*cell(uv*vec2(7.,16.)))-.004;
    ripple+=.0011*vec2(sin(124.*uv.y+uv.x*56.),sin(218.*uv.x-70.*uv.y));
    vec2 near=uv-.019*incident+ripple;
    vec2 far=uv-.049*incident+1.25*ripple;
    vec3 f=texture2D(landscape,far).rgb;
    float v=dot(f,vec3(.43,.48,.09));
    vec3 stain=mix(night,sky,smoothstep(.019,.37,v));
    stain=mix(stain,day,smoothstep(.31,.88,v));
    stain=mix(stain,ember,.27*smoothstep(.3,.8,1.-uv.y));
    stain=mix(stain,f,.19);
    // 灯芯先点着画外的颜色。走过窗沿，画里的东西才聚拢。
    float clarity=memory.x;
    float mist=memory.y;
    float paper=mix(3.7,.1,clarity)+mist*4.86;
    float swing=.006*sin(memory.w*1.64+hand)*memory.z;
    near.x+=swing*(near.y-.1);
    vec4 figure=mix(texture2D(puppet,near,paper),texture2D(variant,near,paper),memory.z);
    vec3 lacquer=mix(figure.rgb*vec3(.71,.63,.69),day,.05*mist);
    float subject=clarity*(1.-.67*mist);
    vec3 color=mix(stain,lacquer,subject*figure.a);
    vec4 seam=texture2D(metal,uv);
    color=mix(color,seam.rgb,seam.a);
    float fume=cell(uv*vec2(24.,38.)+1.4*ripple);
    float grain=hash21(floor(uv*vec2(397.,627.)));
    color*=.85+.11*rim+.15*grain+.13*fume;
    // 人影朝前错半步。上身轻轻随呼吸晃，脚跟的交错只取走过的距离。
    float shadow=silhouette(vec2(hand*(place.z-walking.x),place.y-.285)*vec2(1.1,.91),walking.y);
    color*=1.-shadow*(.56+torch*.33)*smoothstep(.0,.45,clarity);
    float energy=.16+.84*light.x;
    vec3 tint=mix(vec3(1.12,.89,.73),vec3(.72,.92,1.18),light.z);
    vec3 bronzed=vec3(.99,.31,.053)*(.48*rim+.76*fume);
    color=color*tint*energy*(.83+.27*smoothstep(.1,.84,uv.y));
    color*=light.y;
    color+=torch*bronzed*(.07+.42*max(v,figure.a*.37))*(1.-.6*shadow);
    float fog=1.-exp(-walking.z*walking.z*dist*dist);
    color=mix(color,vec3(.015,.007,.026)+vec3(.041,.024,.026)*walking.w,fog);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
  }
`;
const actions={
  field:'quantum',leaf:'reread',crane:'crane',oracle:'turtle',waves:'storm',piano:'key',
  note:'opened',mirror:'mirror',shore:'fish',sky:'butterfly'
};

export function* memories(scene,ctx) {
  const {story}=ctx;
  const lite=ctx.quality.detail>0;
  const metal=tracery(lite),pane=new T.PlaneGeometry(2.62,4.31);
  const cards=[],tints=colors.map(set=>set.map(col=>new T.Color(col)));
  const depth=new T.Vector4(),flame=V();
  const filmVertex=`varying vec2 card;varying vec3 place;
    void main(){
      card=uv;vec4 p=modelMatrix*vec4(position,1.);
      place=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;
    }`;
  const backgrounds=[];
  for(let i=0;i<4;i++){backgrounds.push(view(i,lite));yield;}
  for(let j=0;j<stories.length;j++) {
    for(const s of [-1,1]){
      const name=stories[j][s===1?1:0];
      const action=actions[name];
      const [night,sky,day,ember]=tints[(j+(s<0?0:2))%colors.length];
      const light=new T.Vector4(),memory=new T.Vector4();
      const puppet=shadow(name,lite),variant=action?shadow(name,lite,true):puppet;
      const mat=new T.ShaderMaterial({
        uniforms:{
          hand:{value:s},landscape:{value:backgrounds[(j+(s<0?1:0))%4]},puppet:{value:puppet},variant:{value:variant},
          metal:{value:metal},sky:{value:sky},night:{value:night},day:{value:day},ember:{value:ember},
          light:{value:light},memory:{value:memory},walking:{value:depth},flame:{value:flame}
        },
        vertexShader:filmVertex,fragmentShader:film
      });
      const panel=new T.Mesh(pane,mat);
      const z=5-j*3.17-1.59;
      panel.rotation.y=-s*Math.PI/2;
      panel.position.set(s*3.37,2.62,z);
      scene.add(panel);
      cards.push({panel,j,z,s,name,action,light,memory});
      yield;
    }
  }
  let chosen=null;
  const echo=[];
  const gaze=V(),toward=V();
  const memoryState={motif:'',recalled:echo,reveal:0,passed:0,veil:0};
  return (camera,t,age,side,clouded,wind,torch,mood,sg,fog,fire)=>{
    if(!chosen){
      chosen=new Set(story.visited);
      for(const item of cards)if(chosen.has(item.action))echo.push(item.name);
    }
    const z=camera.position.z;
    const lamp=torch*(1-smooth(6.55,7.1,t));
    flame.copy(fire);
    depth.set(z-.23+.058*Math.sin(age*1.41),(4.21-z)*3.59,fog,Number(sg));
    const veil=!side ? .98 : clouded ? .62 : .024;
    camera.getWorldDirection(gaze);
    let best=-1,passed=0;
    for(const item of cards){
      const {panel,j,z:windowZ,s,light,memory,name,action}=item;
      const distance=windowZ-z;
      // 越过拱券才见到里面的皮影，窗玻璃本身留着光。
      const near=smooth(-1.52,-.12,distance);
      const history=smooth(-1.30,.016,distance);
      const remembered=Number(chosen.has(action));
      const affect=s===side ? .094 : 0;
      const held=name==='sill'?1-smooth(3.97,4.83,t):0;
      const shadow=history*(.94+.06*remembered);
      const fade=sg?1:Math.max(.004,1-smooth(3.17+j*.185,4.25+j*.205,t));
      const luminance=Math.max(fade*(.67+.33*mood),held*.6);
      light.set(.16+near*.84+affect,luminance,wind<0 ? .87 : .19,lamp);
      memory.set(shadow,Math.max(.0,veil-.23*lamp),remembered,age);
      if(history>.5)passed++;
      const aim=toward.copy(panel.position).sub(camera.position).normalize().dot(gaze);
      if(aim>best){
        best=aim;
        memoryState.motif=name;memoryState.reveal=shadow;
      }
    }
    memoryState.veil=veil;
    memoryState.passed=passed;
    return memoryState;
  };
}
