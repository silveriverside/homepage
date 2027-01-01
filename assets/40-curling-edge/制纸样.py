# -*- coding: utf-8 -*-
"""由 fold.cjs 中的原纸与终点材料坐标生成可打印的实验纸样。"""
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
parser.add_argument('--file', default=str(root/'两角纸样.pdf'))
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
c.setTitle('卷隅 · 十二张纸样与一张对照记录')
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
const {prepare,designs,folded,shapeMesh,v:{dot,unit,frame,mul,scale,rad,flipSide}}=require('./fold.cjs');
const {abs,ceil,floor,max,min}=Math;
function inset(g,j,id){
 const n=486,b=folded(g.K,g.d,j?[1,1,1]:[.85,.35,.28]);
 const B=frame(...(j?[[0,0],[0,0],[0,0],[27,-9],[-11,9],[-13,-10],[21,-14],[-40,-18],[-31,-16],[37,-26],[-11,-20],[28,-13]][id]:[11,-15]));
 const {faces}=shapeMesh(b,78);
 let L=0,R=0,D=0,U=0;
 for(let face of faces)for(let i=0;i<3;i++){
   const t=face[i];if(t.proj)continue;
   const cam=q=>mul(B,[q[0],-q[1],q[2]]);
   const p=scale(cam(t.p),g.scaleFactor);
   L=min(L,p[0]);R=max(R,p[0]);D=min(D,p[1]);U=max(U,p[1]);
   t.proj=p;t.N=cam(t.n)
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


 let fit=.961*n/max(R-L,U-D),key=unit([-.54,.63,.68]),fill=unit([1,-.25,.29]);
 for(let face of faces){
   const project=t=>{
     const p=t.proj,N=t.N,a=N[2]<0?-1:1;
     let k=max(a*dot(N,key),0),z=max(a*dot(N,fill),0);
     const color=a>0?[242,177,77]:[63,150,163];
     return [(p[0]-.5*(L+R))*fit+n*.5,n*.5-(p[1]-.5*(D+U))*fit,p[2],
         ...color.map(x=>min(248,x*(.54+.47*k+.12*z)+20*k**7+7*abs(N[2])))]
   };
   paint(project(face[0]),project(face[1]),project(face[2]));
 }
 for(let y=1;y<n-1;y++)for(let x=1;x<n-1;x++){
    const i=y*n+x,z=dep[i];
    if(z<=-100)continue;
    if(max(z-dep[i-1],z-dep[i+1],z-dep[i-n],z-dep[i+n])>.041){
       pixels[3*i]=40;pixels[3*i+1]=62;pixels[3*i+2]=62;
    }
 }

 const file='im-'+id+'-'+j+'.rgb';
 require('node:fs').writeFileSync(require('node:path').join(process.argv[1],file),pixels);
 return {file,n};
}

const lines=require('node:fs').readFileSync('两处遮挡.csv','utf-8').trim().split('\n').slice(1).map(e=>e.split(','));
const out=designs.map((d,id)=>{
 const g=prepare(d),p=folded(g.K,d,[1,1,1]);
 const arms=g.K.sides.map(({join,end,p:{m,radius,sign,arc},chart},i)=>{
   let span=max(...chart.map(u=>u[1])),turn=min(arc,span)/radius;
   return {a:d.points[join],b:d.points[end],radius,m:flipSide(m,i),arc,turn:turn*sign/rad}
 });
 const marks=lines.slice(id*4,id*4+4).map(t=>t.slice(8).map(Number));
 return {name:d.name,P:d.points,marks,arms,alpha:p.alpha/rad,pictures:[inset(g,0,id),inset(g,1,id)]}
});
console.log(JSON.stringify(out));
"""

def head(i,group):
    text(15,13,'折叠研究     /     31       卷隅',10,teal,True)
    text(282,13,f'{group}        /        {i+1:02d}  —  13',9,muted,right=True)
    line(15,17,282,17,pale)

def footer():
    line(15,197,115,197,ink,.26)
    for j in range(11):
        x=15+10*j
        line(x,194.7 if j%5==0 else 195.6,x,198.3,ink,.22)
    text(119,198.1,'校尺 100 mm    /    A4 横向，按实际大小打印。薄纸试折。尺寸为本组实验所选，实物未经标定。',8.3,ink)

def drawpoly(points,fill=None,stroke=None,weight=.18):
    q=c.beginPath()
    q.moveTo(*xy(*points[0]))
    for p in points[1:]:
        q.lineTo(*xy(*p))
    q.close()
    if fill or stroke:
        if fill:
            c.setFillColor(HexColor(fill))
        if stroke:
            c.setLineWidth(weight*mm)
            c.setStrokeColor(HexColor(stroke))
        c.drawPath(q,fill=int(bool(fill)),stroke=int(bool(stroke)))
    return q

def rotate(p,a):
    x,y=p
    return (x*math.cos(a)-y*math.sin(a),x*math.sin(a)+y*math.cos(a))

def fit(points,raw):
    def trial(a):
        V=[rotate(p,a) for p in points]
        x,y=zip(*V)
        dx,dy=max(x)-min(x),max(y)-min(y)
        lens=min(161/dx,157/dy)
        return (lens,a,.5*(max(x)+min(x)),.5*(max(y)+min(y)))
    if raw:
        return max(trial(t*math.pi/1800) for t in range(400,1401))
    return trial(math.pi/2)

def sheet(i,obj,folder):
    p=obj['P']
    pre=i<3
    size,angle,mx,my=fit(p,pre)
    def pos(q):
        a,b=rotate(q,angle)
        return (201.5+(a-mx)*size,102.2+(b-my)*size)
    edge=[pos(q) for q in p]
    xset,yset=zip(*edge)
    width=max(xset)-min(xset)
    height=max(yset)-min(yset)
    oa=size*p[0][0]
    head(i,'图 09   /   预裁样' if pre else '直边对照   /   方纸' if 4<=i<=8 else '直边对照   /   长方纸')
    text(15,30,obj['name'],20,ink,True)
    text(107,29,'琥珀色为纸面，青色为纸背',8.8,muted,right=True)
    for k,x in enumerate([15,63]):
        cfg=obj['pictures'][k]
        n=cfg['n']
        im=Image.frombytes('RGB',(n,n),(folder/cfg['file']).read_bytes())
        c.drawImage(ImageReader(im),*xy(x,76.5),42*mm,42*mm)
        center(x+21,82,['刚起卷','卷好后'][k],8.5,muted)
    line(15,87,107,87,pale)
    line(15,93,22.5,93,ink,.26)
    text(25,94,'剪外缘',8.2)
    line(44,93,52,93,rust,.35,True)
    text(54.5,94,'山折',8.2)
    line(72,93,80,93,teal,.28)
    text(82.5,94,'起卷线',8.2)
    text(15,105,'印刷面向上',11.1,teal,True)
    text(15,111.6,'只沿红色虚线轻轻压一条凸脊，到蓝点就停。',9.2)
    text(15,117.5,'扇区顺势弯。青线起卷，别在青线上压折痕。',9.2)
    text(15,123.5,'用指腹托住弧面。先卷一边，再慢慢卷另一边。',9.2)
    text(15,134,'两边怎样卷',11.1,teal,True)
    for j,a in enumerate(obj['arms']):
        name='向纸面' if a['turn']>0 else '向纸背'
        R=a['radius']*size
        text(15,141+j*6,f"{j+1}    {name}    /    弯曲半径约 {R:.1f} mm    /    {abs(a['turn']):.1f}°",9.15,ink)
    text(15,153.3,f"短脊从平纸折起约 {obj['alpha']:.1f}°。角度是模型目标。",8.6,muted)
    if pre:
        text(15,164,'对光看重叠',11,teal,True)
        text(15,170,'每边一对紫色记号。对光把记号也描到背面。',9)
        text(15,176,'转到模型的正视方向，实点在前，盖住空圈。',9)
    else:
        text(15,164,'再做一次',11,teal,True)
        text(15,170,'换一种起手顺序。第一次松开两边，保留中间。',9)
        text(15,176,'第二次全松开。看哪边先动，是否有一侧继续收紧。',9)
    text(15,185,'纸种与纹向',8.6,muted)
    line(35,185.3,107,185.3,pale)
    # 中央两处扇区在纸上柔弯。只画淡色和母线，不增加硬折。
    c.saveState()
    seg=[q for u,q in enumerate(edge) if not any(p.index(t['a'])<u<p.index(t['b']) for t in obj['arms'])]
    c.clipPath(drawpoly(seg),stroke=0,fill=0)
    for direction,fan in [(1,.29),(-1,.37)]:
        ray=lambda a:pos([1500*direction*math.cos(a),1500*math.sin(a)])
        drawpoly([pos([0,0]),ray(-fan),ray(fan)],'#fff5e1')
        for a in range(-4,5):
            if a!=0 or direction<0:
                line(*pos([0,0]),*ray(fan*a/4),'#e6d8bb',.085)
    c.restoreState()
    marks=[]
    for j,b in enumerate(obj['arms']):
        c.saveState()
        m=b['m']
        a,z=b['a'],b['b']
        mx0,my0=(a[0]+z[0])/2,(a[1]+z[1])/2
        def body(t,v):
            return pos((mx0+t*m[1]+v*m[0],my0-t*m[0]+v*m[1]))
        # 先按卷区原始外缘裁切，再限定弧段，弯尽后余边留白。
        k=p.index(a)
        l=p.index(z)
        clip=drawpoly(edge[k:l+1])
        c.clipPath(clip,stroke=0,fill=0)
        arc=b['arc']
        drawpoly([body(-2000,0),body(2000,0),body(2000,arc),body(-2000,arc)],'#e9f2f2' if b['turn']>0 else '#fff1e1')
        u=4.6/size
        while u<arc:
            line(*body(-2000,u),*body(2000,u),'#afc7c7' if b['turn']>0 else '#debf9b',.099)
            u+=4.6/size
        c.restoreState()
        line(*pos(a),*pos(z),teal,.28)
        # 让卷带编号避开紫色对光点。
        skip=[pos(p) for p in obj['marks']]
        for shift in [0,7,-7,12,-12]:
            spot=body(shift/size,3.1/size)
            if all(math.dist(spot,r)>5.0 for r in skip):
                marks.append(spot)
                break
        else:
            raise ValueError('对照点太近')
    drawpoly(edge,None,ink,.25)
    line(*pos([0,0]),*edge[0],rust,.32,True)
    disc(*pos([0,0]),1.34,teal)
    disc(*pos([0,0]),.48,teal,True)
    disc(*edge[0],.43,rust,True)
    for j,(x,y) in enumerate(marks):
        disc(x,y,2.08,teal,True)
        center(x,y+1.0,str(j+1),8,'#ffffff',True)
    for j,pair in enumerate(obj['marks']):
        disc(*pos(pair),1.25 if j%2 else .82,'#813659',not j%2)
    info=f"外缘范围   {width:.1f} × {height:.1f} mm       /       短脊 {oa:.1f} mm       /       有细平行线处卷曲，末端白色处接直"
    center(201.5,189,info,8.25,muted)
    footer()
    c.showPage()
    print(i+1,obj['name'],'折线',round(oa,3),'mm，比例',round(size,8))

def record():
    head(12,'自由对照   /   记录')
    text(15,32,'停在同一个姿势，松手时会怎样？',19,ink,True)
    text(15,42,'选同一份纸样，裁两张同批、同纹向的纸。用固定的相机记录纸面和手。先完成两张，再看慢放。',10.5)
    text(15,49,'以下是观察练习。纸的回弹没有用实测校准。手持时的支撑、摩擦和不可恢复的折痕，都可能改变结果。',9.3,muted)
    line(15,55,282,55,pale)
    text(15,65,'先把手放在哪里',12.5,teal,True)
    text(15,73,'都先压脊，再卷 1，最后卷 2。',9.5)
    text(15,80,'甲松开两侧，短脊继续按住。',9.5)
    text(15,87,'乙连同短脊一齐放开。',9.5)
    text(15,94,'观察卷 1 是否还会继续收紧。',9.5)
    text(106,65,'只移动停顿',12.5,teal,True)
    text(106,73,'用第 7 页「双檐」，顺序都是 2、脊、1。下面每条横线同样长。',9.4)
    for j,(name,t) in enumerate([('甲',[.12,.25,1]),('乙',[.12,.8,.94113854])]):
        y=81+10*j
        text(106,y+1.1,name,9.4,teal,True)
        line(114,y,281,y,pale,.25)
        for k,p in enumerate(t):
            x=114+(p-.12)*167
            c.setFillColor(HexColor(teal if j==0 else rust))
            c.roundRect(*xy(x,y+3),20.04*mm,6*mm,1*mm,fill=1,stroke=0)
            center(x+10.02,y+1.2,['2','脊','1'][k],8.5,'#ffffff',True)
    text(106,101,'有色时动手，空白时保持。两次都在末端松手。时长比例只用于提示动作。',9.2,muted)
    line(15,108,282,108,pale)
    text(15,118,'先记看到的，再对照模型',12.5,teal,True)
    columns=[(15,'试件与纸种'),(66,'手指按住的位置'),(124,'谁先动、往哪边'),(183,'有没有碰到桌面'),(239,'最后的形状')]
    for x,name in columns:
        text(x,127,name,9.1,muted)
    for y in [131,144,157,170]:
        line(15,y,282,y,pale,.14)
    text(15,179,'录像里看不清第一下时，就记“分不清”。模型里有的试件先收紧不足总行程的千分之一，肉眼很容易错过。',9.3,ink)
    text(15,186,'来源参考   Paul Jackson, One Crease 第 9 幅。三张预裁样是反推候选，九张直边样是另设对照。两角、起线和数值均为本组构造。',8.2,muted)
    footer()
    c.showPage()

with tempfile.TemporaryDirectory() as tmp:
    data=json.loads(subprocess.check_output(['node','-e',source,tmp],cwd=root).decode('utf-8'))
    for i,obj in enumerate(data):
        sheet(i,obj,Path(tmp))
    record()
c.save()
print(Path(args.file).stat().st_size,'bytes')
