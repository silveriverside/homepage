# -*- coding: utf-8 -*-
"""从本页的折线定义生成 A4 实验纸样。复核脚本单独读取成品，不依赖作者的电脑路径。"""
import argparse
import io
import json
import os
from pathlib import Path
import subprocess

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
parser.add_argument('--file', default=str(root/'错开的折线-11张A4纸样.pdf'))
args = parser.parse_args()
source = r"""
const html=require('node:fs').readFileSync('index.html','utf8');
const code=html.split('<script id="motion">')[1].split('</script>')[0];
const {designs,wave,flip,splitAt}=Function(code+'\nreturn {designs,wave,flip,splitAt}')();
process.stdout.write(JSON.stringify(designs.map(d=>({
 name:d.name, index:d.i,desc:d.desc,
 lines:d.a.map((a,j)=>({valley:flip(j)*a>0,y:Array.from({length:513},(_,k)=>(.68-splitAt(d,j+1,wave(d,k/512).f))*180)}))
}))));
"""
samples = json.loads(subprocess.check_output(['node', '-e', source], cwd=root).decode('utf8'))
samples[0]['name'] = '先窄后宽'
samples[1]['name'] = '先宽后窄'

ink = '#233736'
teal = '#10536e'
rust = '#ae431f'
muted = '#515a55'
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
c.setTitle('错开的折线 · 十一张弯折与直折纸样')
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
def pin(x,y):
    c.setFillColor(HexColor(teal))
    c.circle(*xy(x,y),.88*mm,fill=1,stroke=0)
def pattern(i,y):
    d=samples[i]
    text(15,y-2.95,f"{i+1:02d}   {d['name']}",10.6,teal,True)
    text(195,y-2.95,f"{len(d['lines'])} 道折痕     /     180 × 122.4 mm",8.5,muted,right=True)
    c.setLineJoin(1)
    for l in d['lines']:
        p=c.beginPath()
        for j,y0 in enumerate(l['y']):
            (p.moveTo if j==0 else p.lineTo)(*xy(15+180*j/512,y+y0))
        c.setStrokeColor(HexColor(teal if l['valley'] else rust))
        c.setLineWidth(.21*mm)
        c.setDash([] if l['valley'] else [2*mm,1.15*mm])
        c.drawPath(p,stroke=1,fill=0)
    c.setDash([])
    c.setLineWidth(.18*mm)
    c.setStrokeColor(HexColor(ink))
    c.rect(*xy(15,y+122.4),180*mm,122.4*mm,stroke=1,fill=0)
    pin(12,y+122.4)
def field_notes():
    text(15,156,'同一张纸，换个角再试一次',11,teal,True)
    line(15,160,195,160,pale)
    text(15,168,'从 01 和 02 开始。三条虚线换了位置，七条曲线的弯度保持不变。',10)
    for i,s in enumerate([
        '按 100% 打印，量右下角标尺。沿外框裁下，先把正面朝上。',
        '实线折成谷，虚线折成山。沿每条弧分几次轻轻改变方向，保留两线之间的弯曲。',
        '按住圆点旁的近角，再换到同一侧的远角。用同样的初始折量松开，记录哪张先回弹。',
        '纸的厚度、纤维方向、压折次数和手的夹法都会改变结果。模型的时间没有换算成秒。']):
        text(15,177+i*6.1,s,9,muted)
    text(15,208,'试片记录',10,teal,True)
    for x,label in zip([15,43,87,119,152],['图号','纸张与方向','固定角','压折次数','先后与留形']):
        text(x,218,label,8.7,muted)
    for y in range(222,274,10):
        line(15,y,195,y,pale,.14)
    text(15,280,'再试 03 等间距，或用 11 直折检查纸张本身的回弹。',8.5,muted)
pages=[(0,1),(2,10),(3,4),(5,6),(7,8),(9,None)]
for number,(a,b) in enumerate(pages,1):
    text(15,13.5,'错开的折线',15,ink,True)
    text(49,13.25,'折叠研究   /   20',8.5,teal)
    line(103,12.2,113,12.2,teal,.28)
    text(115,13.25,'谷折',8.5,teal)
    line(132,12.2,142,12.2,rust,.28,True)
    text(144,13.25,'山折',8.5,rust)
    text(195,13.25,f"纸样    {number:02d}   /   06",8.5,muted,right=True)
    pattern(a,26)
    if b is None:
        field_notes()
    else:
        pattern(b,159)
    text(15,287.6,'按实际大小打印   ·   正面朝上   ·   外框裁下   ·   圆点旁为近角',8,muted)
    text(171,287.6,'20 mm',8.5,ink,right=True)
    line(175,286.5,195,286.5,ink,.2)
    for x in [175,195]:
        line(x,285.1,x,287.9,ink,.2)
    c.showPage()
c.save()
print(Path(args.file).stat().st_size, 'bytes')
