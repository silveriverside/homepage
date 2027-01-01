# -*- coding: utf-8 -*-
"""从本页的折线定义生成 A4 实验纸样。复核脚本单独读取成品，不依赖作者的电脑路径。"""
import argparse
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
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument('--font', default=str(Path(os.getenv('WINDIR', 'C:/Windows'))/'Fonts/NotoSansSC-VF.ttf'))
parser.add_argument('--file', default=str(root/'纸脊换向-整片纸样.pdf'))
args = parser.parse_args()
ink = '#233436'
teal = '#075369'
rust = '#a83f19'
muted = '#516060'
pale = '#a8b4ae'
w,h = A4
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
c = canvas.Canvas(args.file, pagesize=A4, pageCompression=1, invariant=1)
c.setTitle('纸脊换向 · 整片纸样')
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

def panel(number):
    a,b,l,r=(
        (1.4,1.6,1.9,25) if number<=2 else
        (1.4,1.6,1.9,36) if number==4 else (1.1,2.,1.9,25)
    )
    n=4 if number==4 else 6
    raised=number in (1,4)
    sign=(-1 if raised else 1)
    branch=2 if number==2 else 1
    spec='c' if number<=2 else 'a' if number==4 else 'd'
    title=['纵向收紧','横向收紧','从哪边裁去一列','少一列，多一个停点',
           '保留两线原位','两线移 17.5 mm','两线移 21.25 mm'][number-1]
    where=['先折纵向','再试横向','首列与末列','只去掉首列','间距对照 A','间距对照 B','间距对照 C'][number-1]
    start=['把标出的折角 1往负向收，试着靠近 −3.10° 和 −111.31° 两个姿态。',
           '先把第 1 页摊回平面，再沿本页方向收起。折角 1的两个参考位置为 26.57° 和 162.56°。',
           '可打印三份，保留一张。另两张分别沿最左或最右一列的内边线剪开，留下各五列的纸片。',
           '保留一张作对照。另一张沿首列内边线剪开，留下右侧三列。两张都按这一页的山谷方向试折。',
           '留住圆点所在的一格。把这张和后两张的四角叠齐，先看哪两道横线移动了。',
           '把这张和第 5 页的四角对齐。沿每一段斜边量，第一行长 42.5 mm，第三行长 7.5 mm。',
           '第三行的斜边缩短到 3.75 mm。先看平面上的位置变化，薄纸也未必能折到屏幕里的深度。'][number-1]
    nextline=['模型中的两个姿态都沿支路 I。用同一张纸反复压折会改变折痕，比较两支时可用两张纸。',
              '形状和第 1 页相同，山谷方向有变化。平片上方看过去，收紧的一组折线会转向。',
              '模型把每段内部折线当作一根弹簧。整片、去末列、去首列，分别有 5、4、3 个停点。',
              '模型的支路 I 在整片上有一个谷。去掉首列后有两个，折角 1 分别为 −62.40°、−33.30°。',
              '第 5 至 7 页都固定带圆点的面，第一道横线从下方计数。最下两道横折线沿斜边一起移动。',
              '虚实线的方向与第 5 页相同，靠近两条线的格子宽窄改变。记录有无局部翘起或卡住。',
              '与第 5、6 页比较。网页中三张纸松手后落到三个位置。这里先看哪一道折痕最难配合。'][number-1]
    header=f"{spec}  组     /     支路  "+('I' if branch==1 else 'II')+('   负向' if sign<0 else '   正向')
    text(15,15,'折叠研究    /    24      ·      纸脊换向',9,teal,True)
    text(195,15,f"纸样    {number:02d}    /    07",9,muted,right=True)
    line(15,19,195,19,pale)
    text(15,31,title,19,ink,True)
    text(195,30,header,10,teal,True,True)
    line(15,39,23,39,ink,.38)
    text(25,40,'剪外框',8.3)
    line(48,39,56,39,teal,.23)
    text(58,40,'山折  凸起',8.3)
    line(86,39,94,39,rust,.23,True)
    text(96,40,'谷折  凹下',8.3)
    text(195,40,f"印刷面朝上    /    {n} 列 × {n} 行",8.3,muted,right=True)
    dx=[1.]*n
    dy=[1.]*n
    if number>=5:
        shift=(0,.70,.85)[number-5]
        dx=[.2,1.8,1.8,.2,1.,1.]
        dy=[1+shift,1,1-shift,1,1,1]
    orient=[0,a,a+b-math.pi,a+b+l-math.pi]
    def xy0(i,j):
        ang=[(dx[k],orient[(k%2)*2]) for k in range(i)]
        ang.extend((dy[k],orient[1+(k%2)*2]) for k in range(j))
        return sum(d*math.cos(t) for d,t in ang),sum(d*math.sin(t) for d,t in ang)
    cx,cy=xy0(n,n)
    X=105.-cx*r/2
    Y=138.+cy*r/2
    def pt(i,j):
        x,y=xy0(i,j)
        return X+r*x,Y-r*y
    def mid(p,q):
        return (p[0]+q[0])/2,(p[1]+q[1])/2
    fold=([1,-1,-1,-1] if branch==1 else [1,-1,1,1])
    def crease(p,q,axis,s):
        if axis==0 or axis==n:
            line(*p,*q,ink,.30)
        else:
            positive=sign*s*((-1)**axis)>0
            line(*p,*q,rust if positive else teal,.215,positive)
    for j in range(n+1):
        for i in range(n):
            crease(pt(i,j),pt(i+1,j),j,fold[2*(i%2)])
    for i in range(n+1):
        for j in range(n):
            crease(pt(i,j),pt(i,j+1),i,fold[2*(j%2)+1])
    for j in range(n):
        a1,b1=mid(pt(0,j),pt(0,j+1))
        center(a1-4.2,b1+.94,f'{j+1}',7.3,muted)
    for i in range(n):
        a1,b1=mid(pt(i,0),pt(i+1,0))
        center(a1,b1+5.,f'{i+1}',7.3,muted)
    # 内部点 (2,2) 向右的线段恰是折角 1，标注放在第二行内。
    x0,y0=mid(pt(2,2),pt(3,2))
    center(x0,y0+4.0,'折角 1',6.3,muted)
    if number>=5:
        x,y=mid(pt(4,4),pt(5,5))
        disc(x,y,2.75,teal)
        disc(x,y,.7,teal,True)
        center(x,y+6,'固定格',6.3,teal)
    if number in (3,4):
        for i in (0,n-1) if number==3 else (0,):
            x,y=mid(pt(i,0),pt(i+1,1))
            center(x,y+1.0,'首列' if i==0 else '末列',8.,muted)
    line(15,229,195,229,pale)
    text(15,237,where,11,teal,True)
    text(195,236.5,f"长度单位    {r} mm     /     1 列、1 行从左下角数",8.1,muted,right=True)
    text(15,245,start,9,ink)
    text(15,252,nextline,9,ink)
    text(15,259,'纸样只复现展开几何。纸的厚度、压痕和手的夹法都会影响运动，不能据此假定实物有同样的停点。',8.8,muted)
    text(15,271,'纸张、厚度与纹理',8.5,muted)
    line(45,272,98,272,pale)
    text(104,271,'折到哪一处',8.5,muted)
    line(125,272,195,272,pale)
    text(15,282,'几何参考    Waitukaitis 等，arXiv 1408.1607，图 2 与图 4。整片尺寸、裁边与移线为本轮对照。',7.4,muted)
    text(15,288,'A4    /    100% 实际大小打印，先量右侧标尺。每段实线和虚线的含义按本页图例。',7.5,muted)
    text(171,287.6,'20 mm',8.5,ink,right=True)
    line(175,286.5,195,286.5,ink,.2)
    for x in [175,195]:
        line(x,285.1,x,287.9,ink,.2)
    c.showPage()

for i in range(1,8):
    panel(i)
c.save()
print(Path(args.file).stat().st_size,'bytes')
