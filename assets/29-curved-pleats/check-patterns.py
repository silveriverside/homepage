# coding: utf-8
from pathlib import Path
from pypdf import PdfReader
from statistics import mean
import subprocess, json
from tempfile import TemporaryDirectory
from shutil import copyfile
import sys
sys.stdout.reconfigure(encoding='utf-8')
# 校核独立的 A4 成品。按 254 dpi 渲染，每毫米 10 像素。
root=Path(__file__).resolve().parent
temp=TemporaryDirectory()
top=Path(temp.name)
copyfile(root/'错开的折线-11张A4纸样.pdf',top/'curve-test.pdf')
subprocess.run(['pdftoppm','-r','254','curve-test.pdf','curve254'],cwd=top,check=True)
r=PdfReader(top/'curve-test.pdf')
assert len(r.pages)==6
src="""const html=require('fs').readFileSync('index.html','utf8');const code=html.split('<script id="motion">')[1].split('</script>')[0];const {designs,wave,splitAt}=Function(code+'\\nreturn {designs,wave,splitAt}')();process.stdout.write(JSON.stringify(designs.map(d=>d.a.map((a,j)=>[Math.sign(a)*(j%2?-1:1),Array.from({length:501},(_,k)=>.68-splitAt(d,j+1,wave(d,k/500).f))]))));"""
samples=json.loads(subprocess.check_output(['node','-e',src],cwd=root).decode('utf8'))
pairs=[(0,1),(2,10),(3,4),(5,6),(7,8),(9,None)]
smark=[]
total=0
for i,page in enumerate(r.pages):
    p=i+1
    t=page.extract_text()
    assert '错开的折线' in t and '20 mm' in t
    if p==6:
        assert '同一张纸' in t and '试片记录' in t
    path=top/f'curve254-{p}.ppm'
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
    for k,a in enumerate(pairs[i]):
        if a is None:continue
        y=[260,1590][k]
        H=(neary(887,y+1224)-neary(887,y))/10
        W=(nearx(1950,y+620)-nearx(150,y+620))/10
        assert abs(H-122.4)<=.1 and abs(W-180)<=.1
        assert dark(120,y+1224)
        valley,mountain=[],[]
        for flag,curve in samples[a]:
            counts=[]
            for j in range(4,497,3):
                x,z=round(150+j*3.6),round(y+1800*curve[j])
                ok=False
                for row in range(z-4,z+5):
                    red,green,blue=pixel(x,row)
                    if flag>0 and blue-red>30: ok=True
                    if flag<0 and red-blue>36: ok=True
                counts.append(int(ok))
            total+=len(counts)
            (valley if flag>0 else mountain).append(mean(counts))
        print(p,a+1,W,H,len(valley),len(mountain),round(min(valley),2),round(min(mountain),2) if mountain else None)
        assert min(valley)>.96 and (not mountain or min(mountain)>.5)
print("标尺 mm",smark,"核对采样",total)
temp.cleanup()
