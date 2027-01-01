# coding: utf-8
from pathlib import Path
from pypdf import PdfReader
from statistics import mean
import subprocess, json
from tempfile import TemporaryDirectory
from shutil import copyfile
import sys, math
sys.stdout.reconfigure(encoding='utf-8')
# 校核独立的 A4 成品。按 254 dpi 渲染，每毫米 10 像素。
root=Path(__file__).resolve().parent
temp=TemporaryDirectory()
top=Path(temp.name)
copyfile(root/'四道折痕-圆片纸样.pdf',top/'disk.pdf')
subprocess.run(['pdftoppm','-r','254','disk.pdf','disk254'],cwd=top,check=True)
r=PdfReader(top/'disk.pdf')
assert len(r.pages)==4
src="""const {setup,solve}=require('./physics.js');let a=[3,3,0,0].map((j,i)=>{const s=setup(j),b=solve(s).branches[i%2];let phi=0;return s.a.map((x,k)=>{const t=phi;phi+=x;return [b.signs[k],t]})});process.stdout.write(JSON.stringify(a));"""
samples=json.loads(subprocess.check_output(['node','-e',src],cwd=root).decode('utf8'))
smark=[]
total=0
for i,page in enumerate(r.pages):
    p=i+1
    t=page.extract_text()
    assert '四道折痕' in t and '20 mm' in t and '直径 156 mm' in t
    path=top/f'disk254-{p}.ppm'
    with path.open('rb') as f:
        assert f.readline().strip()==b'P6'
        w,h=map(int,f.readline().split())
        assert 2100<=w<=2101 and 2970<=h<=2971
        assert int(f.readline())==255
        data=f.read()
    def pixel(x,y):
        k=(y*w+x)*3
        return data[k],data[k+1],data[k+2]
    def dark(x,y):return max(pixel(x,y))<120
    def nearx(x,y):
        a=[i for i in range(x-5,x+6) if sum(dark(i,j) for j in range(y-8,y+9))>14]
        return mean(a)
    def neary(x,y):
        a=[i for i in range(y-5,y+6) if sum(dark(j,i) for j in range(x-8,x+9))>14]
        return mean(a)
    width=(nearx(1950,2865)-nearx(1750,2865))/10
    assert abs(width-20)<=.1
    smark.append(width)
    def loc(ang,r):
        return (int(1050+r*math.cos(ang)),int(1390-r*math.sin(ang)))
    radii=[]
    for k in range(0,360,5):
        a=math.radians(k+2)
        rr=[r for r in range(772,789) if dark(*loc(a,r))]
        assert len(rr)>0,(k,rr)
        radii.append(mean(rr)/10)
    assert abs(mean(radii)-78)<.1 and all(abs(r-78)<.25 for r in radii)
    coverage=[]
    for sign,ang in samples[i]:
        vals=[]
        for r0 in range(30,752):
            x,y=loc(ang,r0)
            def valid(j,k):
                red,green,blue=pixel(j,k)
                return red-blue>46 if sign>0 else blue-red>46
            vals.append(any(valid(j,k) for j in range(x-1,x+2) for k in range(y-1,y+2)))
        total+=len(vals)
        coverage.append(mean(vals))
        assert (.57<mean(vals)<.83 if sign>0 else mean(vals)>.994),(p,sign,mean(vals))
    print("纸样",p,"标尺",width,"平均半径",round(mean(radii),4),"折线覆盖率",*[round(k,4) for k in coverage])
print("合计",total,"次线型取样，A4、外圈、标尺、每道折线均通过。")
temp.cleanup()
