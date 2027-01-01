# -*- coding: utf-8 -*-
"""从渲染后的 A4 页面读取线条、颜色和尺寸，与方片直角坐标逐一核对。"""
from pathlib import Path
from pypdf import PdfReader
from statistics import mean
import subprocess, json
from tempfile import TemporaryDirectory
from shutil import copyfile
import sys, math
sys.stdout.reconfigure(encoding='utf-8')
root=Path(__file__).resolve().parent
temp=TemporaryDirectory()
top=Path(temp.name)
copyfile(root/'方片与弧线.pdf',top/'disk.pdf')
subprocess.run(['pdftoppm','-r','254','disk.pdf','disk254'],cwd=top,check=True)
r=PdfReader(top/'disk.pdf')
assert len(r.pages)==7
src="""
const S=require('./sheet.js');
const alt={...S.designs[4],name:'潮壳 · 留边',b:.5171535115505466};
const arr=[...S.designs,alt].map(d=>{
 const P=S.specimen(d),c=S.contact(P),y=c.side==='cone'?c.y:(c.start+c.end)/2;
 const p=c.side==='cone'?c:S.chord(P,y);
 return {d,c,range:P.arcs[0],L:[p.l,y],R:[p.r,y]}
});
console.log(JSON.stringify(arr));"""
samples=json.loads(subprocess.check_output(['node','-e',src],cwd=root).decode('utf8'))
tot=0
for i,page in enumerate(r.pages):
    p=i+1
    cfg=samples[i]
    t=page.extract_text()
    assert all(word in t for word in ('方片与弧线','校尺','100 mm','印刷面朝上',cfg['d']['name'].split(' ')[0]))
    path=top/f'disk254-{p}.ppm'
    with path.open('rb') as f:
        assert f.readline().strip()==b'P6'
        w,h=map(int,f.readline().split())
        assert 2970<=w<=2971 and 2100<=h<=2101
        assert int(f.readline())==255
        data=f.read()
    def pixel(x,y):
        k=(y*w+x)*3
        return data[k],data[k+1],data[k+2]
    def dark(x,y):
        a,b,c=pixel(x,y)
        return max(a,b,c)<124 and abs(a-c)<45
    def nearx(x,y):
        a=[i for i in range(x-5,x+6) if sum(dark(i,j) for j in range(y-8,y+9))>13]
        return mean(a)
    def neary(x,y):
        a=[j for j in range(y-5,y+6) if sum(dark(i,j) for i in range(x-8,x+9))>13]
        return mean(a)
    gauge=(nearx(1150,1964)-nearx(150,1964))/10
    sx=(nearx(2760,963)-nearx(1160,963))/10
    sy=(neary(1835,1840)-neary(1835,240))/10
    for a,b in ((gauge,100),(sx,160),(sy,160)):
        assert abs(a-b)<.13,(a,b)
    d=cfg['d']
    rot=math.radians(d['tilt'])
    co,si=math.cos(rot),math.sin(rot)
    def xy(x,y):return 1960+1600*(x*co+y*si),1040-1600*(-x*si+y*co)
    def curve(x):
        return xy(x,d['b']-.5*d['A']*(x-d['m'])**2)
    def rust(a,b,c):
        return a>120 and a-c>75 and a-b>56
    def teal(a,b,c):
        return c-a>60 and b-a>40
    left,right=xy(*cfg['L']),xy(*cfg['R'])
    def count(pin,test,radius):
        x,y=map(int,pin)
        return sum(test(*pixel(x+i,y+j)) for i in range(-radius,radius+1) for j in range(-radius,radius+1))
    n,m=count(left,teal,18),count(right,teal,21)
    assert n>133 and m>22,(n,m)
    # 定位点附近会遮住折线，只在定位点之外核验棕线。
    ok=[]
    a,b=cfg['range']
    for j in range(1,2000):
        q=curve(a+(b-a)*j/2000)
        if min(math.dist(q,pin) for pin in (left,right))<23:continue
        ok.append(count(q,rust,2)>0)
    assert mean(ok)>.998,(p,mean(ok))
    tot+=len(ok)
    for X in (150,610):
        for test in [lambda r,g,b: b-r>26 and g-r>24 and b-g<32, lambda r,g,b: r-b>52 and r-g>26]:
            length=sum(test(*pixel(x,y)) for x in range(X,X+420,2) for y in range(370,787,2))
            assert length>45,(p,length)
    print('第',p,'页',d['name'],'外框',sx,sy,'标尺',gauge,'曲线符合率',round(mean(ok),6),'蓝点像素',n,m)
print(tot,'次折线取样通过。7 张 A4 横版，14 个标记，14 幅投影。')
temp.cleanup()
