# -*- coding: utf-8 -*-
"""由 paper.cjs 中的原纸与终点材料坐标生成可打印的实验纸样。"""
import argparse
import json
import subprocess
import tempfile
from PIL import Image
from reportlab.lib.utils import ImageReader
import io
import math
import os
from pathlib import Path

from fontTools.ttLib import TTFont as FontFile
from fontTools.varLib.instancer import instantiateVariableFont
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.lib.colors import HexColor
from reportlab.lib.units import mm
from reportlab.lib.pagesizes import A4, landscape
from reportlab.pdfgen import canvas

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--font', default=str(Path(os.getenv('WINDIR', 'C:/Windows'))/'Fonts/NotoSansSC-VF.ttf'))
parser.add_argument('--file', default=str(root/'一条折痕.pdf'))
args = parser.parse_args()
ink = '#233436'
teal = '#075369'
rust = '#a83f19'
muted = '#516060'
pale = '#a8b4ae'
w,h = landscape(A4)
def register(name, weight):
    f=FontFile(args.font)
    if 'fvar' in f:
        f=instantiateVariableFont(f, {'wght': weight}, inplace=True)
    for record in f['name'].names:
        if record.nameID==6:
            record.string=('NotoSansSC-'+name).encode(record.getEncoding())
    stream=io.BytesIO()
    f.save(stream)
    stream.seek(0)
    pdfmetrics.registerFont(TTFont(name, stream))
    f.close()
register('print',420)
register('heavy',650)
c = canvas.Canvas(args.file, pagesize=landscape(A4), pageCompression=1, invariant=1)
c.setTitle('一条折痕 · 九页可打印纸样')
c.setAuthor('折叠研究')
def xy(x,y):
    return (x*mm,h-y*mm)
def text(x,y,s,size=9,color=ink,bold=False,right=False):
    c.setFont('heavy' if bold else 'print',size)
    c.setFillColor(HexColor(color))
    (c.drawRightString if right else c.drawString)(*xy(x,y),s)
def line(x,y,x2,y2,color=ink,th=.18,dash=False):
    c.setLineWidth(mm*th)
    c.setStrokeColor(HexColor(color))
    c.setDash([2*mm,1.15*mm] if dash else [])
    c.line(*xy(x,y),*xy(x2,y2))
    c.setDash([])

def center(x,y,s,size=9,color=ink,bold=False):
    span=pdfmetrics.stringWidth(s,'heavy' if bold else 'print',size)/mm
    text(x-span/2,y,s,size,color,bold)

def disc(x,y,r,color,fill=False):
    c.setLineWidth(.17*mm)
    c.setFillColor(HexColor(color))
    c.setStrokeColor(HexColor(color))
    c.circle(*xy(x,y),r*mm,stroke=1,fill=int(fill))


source=r"""
'use strict';
const {abs,min,max,sqrt,hypot,atan,atan2,sin,cos,PI,round,floor,ceil,exp,tau,rad,limit,add,sub,dot,scale,norm,unit,cross,mul,tr,arr,invariant,frame,acos,asin,log,tan,sign,mixed,mix,wrap,clip01,smooth,softer,I,step,turn,band,normProfile,magnitude,half,ray,pair,openHalf,pattern,prepared,boundary,material,stableEnd,precursor,blendBand,prepare,motion,nodes,weights,radialGrid,integra,bending,outlineArea,designs}=require('./paper.cjs');
function inset(g,s,j){
 const b=motion(g,s),n=574;
 let B=frame(...g.cam);
 if(g.flip)B[2]=scale(B[2],-1);
 // 中途统一用轻微斜视，纸样的上方朝向 +Y。
 if(j===0){
    let [c,w]=[g.c,g.s],K=[[c,-w,0],[w,c,0],[0,0,g.flip?-1:1]];
    B=frame(26,-23,4).map(a=>mul(tr(K),a));
 }
 const pieces=[];
 let L=0,R=0,D=0,U=0;
 for(let h of [b.plus,b.minus]){
   let k=[0,PI,...g.angles.filter(a=>a*h.side>0).map(abs),...h.segments.map(t=>t.a),...arr(700,i=>i*PI/700)];
   k.sort((a,b)=>a-b);
   let last=null;
   for(let a of k){
      let {u,n:N}=ray(h,a),p=scale(mul(B,u),g.edge(h.side*a).R);
      L=min(L,p[0]);R=max(R,p[0]);D=min(D,p[1]);U=max(U,p[1]);
      if(last)pieces.push({x:last,y:p,n:mul(B,N),side:h.side});
      last=p;
   }
 }
 const pixels=Buffer.alloc(n*n*3,255),dep=new Float64Array(n*n).fill(-100);
 function paint(A,B,C){
    let dx=B[0]-A[0],dy=B[1]-A[1],ex=C[0]-A[0],ey=C[1]-A[1],h=dx*ey-dy*ex;
    if(abs(h)<1e-11)return;
    const xi=max(0,ceil(min(A[0],B[0],C[0]))),xa=min(n-1,floor(max(A[0],B[0],C[0])));
    const yi=max(0,ceil(min(A[1],B[1],C[1]))),ya=min(n-1,floor(max(A[1],B[1],C[1])));
    for(let y=yi;y<=ya;y++)for(let x=xi;x<=xa;x++){
       const p=x-A[0],q=y-A[1],l=(p*ey-q*ex)/h,m=(dx*q-dy*p)/h,t=1-l-m;
       if(l< -1e-8||m< -1e-8||t< -1e-8)continue;
       let z=A[2]*t+B[2]*l+C[2]*m,i=x+y*n;
       if(z<=dep[i])continue;
       dep[i]=z;
       for(let j=0;j<3;j++)pixels[3*i+j]=floor(A[3+j]*t+B[3+j]*l+C[3+j]*m);
    }
 }

 let fit=.956*n/max(R-L,U-D),key=unit([-.62,.76,.67]);
 for(let z of pieces){
   const color=z.side>0?[103,169,178]:[234,140,80];
   const N=scale(z.n,z.n[2]>=0?1:-1),k=max(dot(N,key),0);
   const vals=color.map(x=>min(248,x*(.56+.45*k)+34*k**7+12*abs(N[2])));
   function project(p){return [(p[0]-.5*(L+R))*fit+n*.5,n*.5-(p[1]-.5*(D+U))*fit,p[2],...vals]}
   paint(project([0,0,0]),project(z.x),project(z.y));
 }
 for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
    const i=y*n+x,z=dep[i];
    if(z<=-100)continue;
    if(max(z-dep[i-1],z-dep[i+1],z-dep[i-n],z-dep[i+n])>.041){
       pixels[3*i]=40;pixels[3*i+1]=62;pixels[3*i+2]=62;
    }
 }

 const file='im-'+g.name+'-'+j+'.rgb';
 require('node:fs').writeFileSync(require('node:path').join(process.argv[1],file),pixels);
 return {file,n};
}
const out=[4,3,5,2,0,1,7,17,16].map(i=>{
  const g=prepare(designs[i]),b=motion(g,1),bends=i>=8?b.plus.segments.map(s=>[s.a/PI,s.b/PI,s.k]):[];
  return {i,name:g.name,corners:g.corners,reach:g.reach.map(e=>[e.x,e.y]),origin:g.origin,phi:g.phi,width:g.w,height:g.h,flip:!!g.flip,alpha:b.alpha.map(t=>t/rad),beta:angle(b),bends,area:outlineArea(g),pictures:[inset(g,.512,0),inset(g,1,1)]};
});
function angle(b){return b.beta/rad}
console.log(JSON.stringify(out));

"""
# 九张的纸张尺度是便于打印与成对比较的选择。图中毫米值不指原作。
def panel(i, obj, folder):
    title = obj['name']
    j = obj['i']
    peaks = j >= 8
    scale = [150*.839164/.861054,150,150,150,154,154,83,148,148][i]
    xs, ys = zip(*obj['corners'])
    mid = ((max(xs)+min(xs))*.5, (max(ys)+min(ys))*.5)
    def pos(v):
        return 201.5+(v[0]-mid[0])*scale, 105.5-(v[1]-mid[1])*scale
    q = list(map(pos,obj['corners']))
    a,b = map(pos,obj['reach'])
    ox,oy = pos(obj['origin'])
    caption, heading, hint, extra = [
        ('图 04　左件','从檐口看进去','托住靠近 B 端的纸角，让长的一边卷起。','做完右件再靠近，观察两片之间的空隙。'),
        ('图 04　右件','哪一边像帆','A 段翻向另一面，B 段末尾仍是浅谷。','把右上角往后带，看看帆下能否见到另一层。'),
        ('图 06　前件','别把尖点折到纸边','蓝点非常靠近边界，B 段只有约 17 mm。','留住短段，把另一端慢慢拉成一条长脊。'),
        ('图 08','从重叠处转开','正面看，两段脊像是同一条线。','边转边看，哪一段在前，哪一段在后？'),
        ('图 07　预裁样一','两张纸的同一张脸','小心保留凹口与蓝点之间的窄边。','让两个翼尖靠拢，比较第 6 页的收口和背面。'),
        ('图 07　预裁样二','两张纸的同一张脸','和第 5 页比，这片纸向下伸得更长。','试着把折脊指向相同位置，观察周围的弯面。'),
        ('图 07　矩形对照','轮廓与折脊','这次用长方纸，让折脊尽量接住下方两角。','观察外缘与前两份裁样差在哪里。'),
        ('方纸　弯曲对照一','只在中间一段弯','只让淡蓝色扇区弯曲，白色处尽量留平。','蓝色分界只做提示。别沿它压出新折痕。'),
        ('方纸　弯曲对照二','把弯曲分散开','在深色处多弯一些，接近折痕时少弯。','各扇区之间保持平滑，别沿色块边缘压折。'),
    ][i]
    text(15,13,'折叠研究    /    30      ·      一条折痕',9.5,teal,True)
    text(282,13,f'一线之间     /     纸样  {i+1:02d}   —   09',9.2,muted,right=True)
    line(15,17,282,17,pale)
    text(15,31,title,20,ink,True)
    text(106,30,caption,9.2,teal,False,True)
    for k,x in enumerate([15,63]):
        cfg = obj['pictures'][k]
        p = Image.frombytes('RGB',(cfg['n'],)*2,(folder/cfg['file']).read_bytes())
        c.drawImage(ImageReader(p),*xy(x,78.5),42*mm,42*mm)
        center(x+21,84,['转折刚出现','参考姿态'][k],8.5,muted)
    line(15,89,106,89,pale)
    line(15,95,23.5,95,ink,.27)
    text(26,96.1,'剪外缘',8.4)
    line(45,95,54,95,rust,.33,True)
    text(56,96.1,'直折痕',8.4)
    disc(78,95,1.1,teal,True)
    text(81,96.1,'转折点',8.4)
    text(15,107,'印刷面朝上',11.3,teal,True)
    first = '凸起的山折' if obj['flip'] else '凹下的谷折'
    text(15,114,f'沿 A 到 B 轻轻预折，先做{first}。',9)
    text(15,120,'一手托住纸，另一手在蓝点处改变折向。',9)
    text(15,126,'先用薄纸试，弧面自然连起来即可。',9)
    text(15,137,heading,11.3,teal,True)
    text(15,144,hint,9)
    text(15,150,extra,9)
    labels=[]
    for x in obj['alpha']:
        s = '山' if (x > 0) != obj['flip'] else '谷'
        labels.append(f'{s} {abs(x):.1f}°')
    text(15,160,'目标折向     A   '+labels[0]+'         B   '+labels[1],9,rust,True)
    text(15,166,f"两段相接时转向 {obj['beta']:.1f}°。以上是模型角度。",8.4,muted)
    text(15,176,'纸种与纹向',8.5,muted)
    line(35,176.3,106,176.3,pale)
    text(15,184,'松开以后',8.5,muted)
    line(33,184.3,106,184.3,pale)
    # 外缘来自纸样坐标。第 5、6 页用实际的 224 条小线段拼成弧边。
    cut=c.beginPath()
    cut.moveTo(*xy(*q[0]))
    for p in q[1:]:
        cut.lineTo(*xy(*p))
    cut.close()
    if peaks:
        c.saveState()
        c.clipPath(cut,stroke=0,fill=0)
        strength=max(abs(v[2]) for v in obj['bends'])
        for u,v,p in obj['bends']:
            if not p:
                continue
            for s in [-1,1]:
                count=math.ceil(20*(v-u))
                sector=c.beginPath()
                sector.moveTo(*xy(ox,oy))
                for t in range(count+1):
                    f=math.pi*(u+(v-u)*t/count)
                    sector.lineTo(*xy(ox+132*math.cos(f),oy+s*132*math.sin(f)))
                sector.close()
                f=abs(p)/strength
                c.setFillColorRGB(1-.19*f,1-.077*f,1-.056*f)
                c.drawPath(sector,stroke=0,fill=1)
        c.restoreState()
    c.setLineWidth(.225*mm)
    c.setStrokeColor(HexColor(ink))
    c.drawPath(cut,stroke=1,fill=0)
    line(*a,*b,rust,.26,True)
    disc(ox,oy,1.4,teal)
    disc(ox,oy,.5,teal,True)
    for label,(x,y) in zip('AB',[a,b]):
        # 从转折点沿直折线延长，字母在纸外。
        length=math.hypot(x-ox,y-oy)
        disc(x,y,.45,rust,True)
        center(x+5.1*(x-ox)/length,y+5.1*(y-oy)/length+1,label,9.2,rust,True)
    info=f"纸样范围   {scale*obj['width']:.1f} × {scale*obj['height']:.1f} mm     /     A 至蓝点 {math.dist(a,(ox,oy)):.1f} mm     /     B 至蓝点 {math.dist(b,(ox,oy)):.1f} mm"
    center(201.5,190,info,8.1,muted)
    line(15,197,115,197,ink,.26)
    for j in range(11):
        x=15+10*j
        line(x,194.7 if j%5==0 else 195.6,x,198.3,ink,.22)
    text(119,198.1,'校尺 100 mm    /    A4 横向，实际大小打印。双色示意折痕的两侧。纸样为实验推算，未据实物校准。',8.2,ink)
    c.showPage()

with tempfile.TemporaryDirectory() as tmp:
    data=json.loads(subprocess.check_output(['node','-e',source,tmp],cwd=root).decode('utf-8'))
    for i,obj in enumerate(data):
        panel(i,obj,Path(tmp))
c.save()
print(Path(args.file).stat().st_size,'bytes')
