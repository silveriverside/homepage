"""直接读取输出的矢量路径，与 fold.cjs 中的坐标比对。依赖 pypdf 和 Node。"""
import csv
import json
import subprocess
from pathlib import Path
from pypdf import PdfReader

root=Path(__file__).resolve().parent
doc=PdfReader(root/'两角纸样.pdf')
items=json.loads(subprocess.check_output(['node','-e',"console.log(JSON.stringify(require('./fold.cjs').designs))"],cwd=root))
mm=72/25.4
spots=[complex(float(r['纸上x']),float(r['纸上y'])) for r in csv.DictReader((root/'两处遮挡.csv').open(encoding='utf-8-sig'))]
assert len(doc.pages)==13 and len(items)==12
for i,page in enumerate(doc.pages):
    assert abs(float(page.mediabox.width)/mm-297)<.0001 and abs(float(page.mediabox.height)/mm-210)<.0001
    words=page.extract_text()
    assert '100 mm' in words and '卷隅' in words
    strokes=[]
    circles=[]
    part=[]
    curve=[]
    for p,op in page.get_contents().operations:
        if op in (b'm',b'l',b'c'):
            point=complex(float(p[-2])/mm,210-float(p[-1])/mm)
            if op==b'c':
                curve.append(point)
            else:
                part.append(point)
        elif op in (b'n',b'S',b'f*',b'f',b'B*',b'B'):
            if op==b'S' and not curve:
                strokes.append(part)
            elif len(curve)==4 and op!=b'n':
                circles.append(sum(curve)/4)
            part=[]
            curve=[]
    ruler,=[v for v in strokes if len(v)==2 and abs(v[0]-complex(15,197))<.001]
    assert abs(abs(ruler[0]-ruler[1])-100)<.0001
    if i==12:
        assert '只移动停顿' in words and '短脊' in words
        print('对照记录通过')
        continue
    obj=items[i]
    assert obj['name'] in words and '起卷线' in words and '印刷面向上' in words
    assert len(page.images)==2
    P=[complex(x,y) for x,y in obj['points']]
    edge,=[v for v in strokes if len(v)==len(P)]
    j=max(range(len(P)),key=lambda j:abs(P[j]-P[0]))
    s=(edge[j]-edge[0])/(P[j]-P[0])
    origin=edge[0]-s*P[0]
    transform=lambda q:origin+s*q
    assert s.imag>0 and max(p.real for p in edge)<283 and min(p.real for p in edge)>120
    assert max(p.imag for p in edge)<182 and min(p.imag for p in edge)>23
    err=max(abs(transform(p)-v) for p,v in zip(P,edge))
    lines=[[origin,edge[0]]]+[[edge[a['join']],edge[a['end']]] for a in obj['arms']]
    for a,b in lines:
        err=max(err,min(max(abs(a-v[0]),abs(b-v[1])) for v in strokes if len(v)==2))
    for p in [origin,edge[0]]+[transform(t) for t in spots[i*4:i*4+4]]:
        err=max(err,min(abs(t-p) for t in circles))
    for p in [transform(t) for t in spots[i*4:i*4+4]]:
        assert sum(abs(p-z)<5 for z in circles)==1
    assert err<.0003
    if 4<=i<9:
        assert abs(abs(s)*440-157)<.0001
    print(obj['name'],'外边、起线、折脊、标记最大偏差 mm',round(err,7))
