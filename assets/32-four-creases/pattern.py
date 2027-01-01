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
parser.add_argument('--file', default=str(root/'四道折痕-圆片纸样.pdf'))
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
c.setTitle('四道折痕 · 圆片纸样')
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

def point(a,r):
    return 105+r*math.cos(a),139-r*math.sin(a)

def sheet(number, shape, second):
    label='d' if shape else 'a / b / c'
    route='II' if second else 'I'
    ab=[1.1,2.,1.9] if shape else [1.4,1.6,1.9]
    ab.append(math.tau-sum(ab))
    folds=[1,-1,1,1] if second else [1,-1,-1,-1]
    text(15,15,'折叠研究    /    23      ·      圆片',9,teal,True)
    text(195,15,f"纸样    {number:02d}    /    04",9,muted,right=True)
    line(15,19,195,19,pale)
    text(15,31,'四道折痕',21,ink,True)
    text(54,30.4,'支路 '+route,12,teal,True)
    text(195,30.2,'图 2     '+label+' 组      /      直径 156 mm',9.5,muted,right=True)
    text(15,40,'正面朝上，沿圆周裁下。红色虚线向内凹，蓝色实线向外凸。请先轻压，给另外三道折痕留出转动余地。',9,muted)
    line(15,47,25,47,rust,.32,True)
    text(28,48.2,'谷折',9,rust,True)
    line(46,47,56,47,teal,.32)
    text(59,48.2,'山折',9,teal,True)
    text(195,48.2,'折痕 1 从右侧起，按逆时针编号',8.7,muted,right=True)
    c.setStrokeColor(HexColor(ink))
    c.setLineWidth(.21*mm)
    c.circle(*xy(105,139),78*mm,stroke=1,fill=0)
    for i,s in enumerate(folds):
        alpha=sum(ab[:i])
        col=rust if s>0 else teal
        end=point(alpha,78)
        line(105,139,*end,col,.22,s>0)
        a,b=point(alpha,83)
        center(a,b+1.2,str(i+1),11,col,True)
    line(15,229,195,229,pale)
    text(15,237,'先找第 '+('2 条山折' if second else '1 条谷折'),11,teal,True)
    text(195,236.5,'纸面扇区角依次为    '+'    /    '.join(f'{math.degrees(x):.2f}°' for x in ab),8.3,muted,right=True)
    text(15,245,'让这条线保持'+('凸起，另外三条同时向下凹。' if second else '凹下，另外三条同时向上凸。')+'若要换到同一路径的负向，把四道折痕的方向一起反转。',9,ink)
    text(15,252,'先保持第 1 与第 2 条折痕之间的扇区不动。松开时观察纸会停在哪，再换一张纸、换一条折法试试。',9,ink)
    text(15,259,'这里给的是折线几何。普通纸的弹性和压痕历史不同，不一定会停在网页中的位置。',9,muted)
    text(15,271,'纸张、厚度与纹理',8.5,muted)
    line(45,272,98,272,pale)
    text(104,271,'松手后观察',8.5,muted)
    line(125,272,195,272,pale)
    text(15,282,'几何参考    Waitukaitis 等，arXiv 1408.1607，图 1 与图 2。支路按折角 1 为正时标注。',7.4,muted)
    text(15,288,'A4   /   100% 实际大小打印，先量右侧标尺。不同纸样的线型约定请按各页图例。',7.5,muted)
    text(171,287.6,'20 mm',8.5,ink,right=True)
    line(175,286.5,195,286.5,ink,.2)
    for x in [175,195]:
        line(x,285.1,x,287.9,ink,.2)
    c.showPage()

for i in range(4):
    sheet(i+1,i<2,i%2==1)
c.save()
print(Path(args.file).stat().st_size,'bytes')
