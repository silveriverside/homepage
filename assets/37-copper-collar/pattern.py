# -*- coding: utf-8 -*-
"""由 sheet.js 和一份中文字体生成曲线折叠实验纸样。"""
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
parser.add_argument('--file', default=str(root/'方片与弧线.pdf'))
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
c.setTitle('方片与弧线 · 六张方片和一张移线对照')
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
const {min,max,floor,ceil,sin,cos,tau,abs,unit,dot,sub,mul,arr,mesh,point,fields,extents,contact,chord,frame,designs,specimen}=require('./sheet.js');
// 按深度逐像素投影理想中面。两个颜色标记两侧材料，翻面时不变色。
function inset(d,P,k,camera){
 const n=760,e=extents(P,k,camera),a=.968*n/max(e.span[0],e.span[1]);
 const g=mesh(P,132,false),v=[];
 const pixels=Buffer.alloc(n*n*3,255),dep=new Float64Array(n*n).fill(-100);
 const key=unit([.62,.87,.74]);
 for(let i=0;i<g.data.length;i+=5){
    const x=g.data[i],y=g.data[i+1],upper=!!g.data[i+2];
    const [r,s,z]=mul(camera,sub(point(P,x,y,k,upper),e.center));
    const normal=mul(camera,fields(P,x,y,k,upper).normal);
    const q=normal[2]>0?1:-1,nd=dot(normal,key)*q;
    const u=.52+.35*max(0,nd)+.12*abs(normal[2]);
    const C=upper?[241,157,101]:[93,164,170];
    const blend=.19*max(0,nd)**8+.094*abs(normal[2]);
    const tone=C.map(c=>min(253,(c*u+blend*255)*(q>0?1:.855)));
    v.push([.5*n+a*r,.5*n-a*s,z,...tone]);
 }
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
 for(let j=0;j<g.main;j+=3)paint(v[g.idx[j]],v[g.idx[j+1]],v[g.idx[j+2]]);
 for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
    const i=y*n+x,z=dep[i];
    if(z<=-100)continue;
    if(max(z-dep[i-1],z-dep[i+1],z-dep[i-n],z-dep[i+n])>.041){
       pixels[3*i]=40;pixels[3*i+1]=62;pixels[3*i+2]=62;
    }
 }
 const file='paper-'+d.name+'-'+k.toFixed(4)+'.rgb';
 require('fs').writeFileSync(require('path').join(process.argv[1],file),pixels);
 return {file,n};
}
const alt={...designs[4],name:'潮壳 · 留边',en:'3 mm'};
const base=specimen(alt),uvX=base.m-base.d/base.c/base.A;
alt.b-=(base.uv(uvX,base.f(uvX))[1]-.5+3/160)/base.c;
const doc=[...designs,alt].map(d=>{
 const P=specimen(d),c=contact(P),l=P.arcs[0][0],r=P.arcs[0][1],m=(l+r)/2;
 const y=c.side==='cyl'?(c.start+c.end)/2:c.y,pair=c.side==='cyl'?chord(P,y):c;
 const arc=[l,m,r].map(x=>P.uv(x,P.f(x)));
 return {name:d.name,en:d.en,k:d.k,edge:c.k,arc,pins:[pair.l,pair.r].map(x=>P.uv(x,y)),
   pics:[inset(d,P,d.k*.46,frame(23,27,-4)),inset(d,P,d.k,frame(...d.cam))]};
});
console.log(JSON.stringify(doc));
"""

def panel(i, obj, folder):
    # 方片 U、V 各取 -0.5 至 0.5，印刷面朝上，图纸上方为 +V。
    def pos(uv):
        return 196+uv[0]*160,104-uv[1]*160
    def affine(a,b,u):
        return tuple((1-u)*x+u*y for x,y in zip(a,b))
    a,m,b=map(pos,obj['arc'])
    # 抛物线上的首、中、尾点转为等价的三次贝塞尔，不用折线逼近。
    ctrl=affine(affine(a,b,.5),m,2)
    q=affine(a,ctrl,2/3)
    r=affine(b,ctrl,2/3)
    L,R=map(pos,obj['pins'])
    title=obj['name']
    subtitle=obj['en'] or '两角先碰的对照样'
    obs=[
        ('卷起底边，看看哪一端翻得更远。','模型里，左右各有 5.44 mm 的边会一同合拢。'),
        ('先找左下角，再找靠近右边的蓝色空心点。','卷起来时，一个角会靠近折痕的中途。'),
        ('左下的圆点正好落在折痕的一端。','从两面看进弧形开口，分清里面和外面。'),
        ('下面的月牙很窄，先把这一段卷起来。','试着留出一圈小卷口，让长边自然下垂。'),
        ('弧顶距上边仅 0.029 mm，印刷时近似相切。','两侧各合约 28.6 mm。动手时可换第 7 页。'),
        ('拱顶离底边只有 8 mm。两点标在两个角。','试试还没卷成整圈，会不会先碰到两角。'),
        ('弧线平移，弧顶离上边 3 mm。和第 5 页比，','首次相遇的 k 不变，合缝却缩到约 26.4 mm。')
    ][i]
    text(15,13,'折叠研究    /    28      ·      方片与弧线',9.5,teal,True)
    text(276,13,f'曲线折叠     /     纸样  {i+1:02d}   —   07',9.2,muted,right=True)
    line(15,17,276,17,pale)
    text(15,31,title,22,ink,True)
    text(103,30,subtitle,10,teal,False,True)
    def picture(j,x):
        cfg=obj['pics'][j]
        p=Image.frombytes('RGB',(cfg['n'],)*2,(folder/cfg['file']).read_bytes())
        im=p.resize((506,506),Image.Resampling.LANCZOS)
        c.drawImage(ImageReader(im),*xy(x,78.8),42*mm,42*mm)
    picture(0,15)
    picture(1,61)
    center(36,84,'卷到约一半',8.6,muted)
    center(82,84,'定样',8.6,muted)
    line(15,90,103,90,pale)
    line(15,96.4,22.5,96.4,ink,.32)
    text(24.5,97.5,'剪外框',8.3)
    line(44,96.4,51.5,96.4,rust,.34)
    text(53.5,97.5,'山折',8.3)
    disc(73,96.4,1.28,teal,True)
    disc(77,96.4,1.28,teal)
    text(80.5,97.5,'相遇点',8.3)
    text(15,108,'先从薄纸开始',11.5,teal,True)
    text(15,115,'印刷面朝上。沿棕色弧线轻轻捏出一条凸脊，',9.2)
    text(15,121,'下方卷成筒，上方顺着折痕往背后翻。',9.2)
    text(15,127,'图中蓝绿是卷面，橙色是外翻面。',9.2)
    text(15,138,'纸样与边线' if i in (4,6) else '找到两个蓝点',11.5,teal,True)
    text(15,145,obs[0],9.2)
    text(15,151,obs[1],9.2)
    text(15,160,f"定样 k = {obj['k']:.3f}           首次相遇 k = {obj['edge']:.3f}",8.3,muted)
    text(15,166,'k 表示单位边长的卷面转角，单位为弧度。',8.3,muted)
    text(15,175,'纸张与方向',8.5,muted)
    line(36,175.5,103,175.5,pale)
    text(15,183,'松手后',8.5,muted)
    line(30,183.5,103,183.5,pale)
    # 标出边长与方向，方片内只保留弧线和定位点。
    for p0,p1 in [((116,24),(276,24)),((276,24),(276,184)),((276,184),(116,184)),((116,184),(116,24))]:
        line(*p0,*p1,ink,.25)
    c.setLineWidth(.285*mm)
    c.setStrokeColor(HexColor(rust))
    c.bezier(*xy(*a),*xy(*q),*xy(*r),*xy(*b))
    c.saveState()
    cut=c.beginPath()
    cut.rect(*xy(116,184),160*mm,160*mm)
    c.clipPath(cut,stroke=0,fill=0)
    disc(*L,1.56,teal,True)
    disc(*R,1.69,teal)
    disc(*R,.37,teal,True)
    c.restoreState()
    text(116,190,'方片 160 mm × 160 mm     /     相遇点标在两圆心处。碰到外框的圆只画框内部分。',8.1,muted)
    line(15,190.6,103,190.6,pale)
    line(15,197,115,197,ink,.26)
    for j in range(11):
        x=15+10*j
        line(x,194.7 if j%5==0 else 195.6,x,198.3,ink,.22)
    text(119,198.1,'校尺 100 mm    /    A4 横向，按 100% 实际大小打印。纸厚和手的夹法会改变结果，勿强合。',8.25,ink)
    c.showPage()
with tempfile.TemporaryDirectory() as tmp:
    data=json.loads(subprocess.check_output(['node','-e',source,tmp],cwd=root).decode('utf-8'))
    for i,obj in enumerate(data):
        panel(i,obj,Path(tmp))
c.save()
print(Path(args.file).stat().st_size,'bytes')
