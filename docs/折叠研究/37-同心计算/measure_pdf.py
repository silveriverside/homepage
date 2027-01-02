"""独立读取已生成的 PDF。复核纸样的实线、虚线和比较角。"""
import sys,math
from pathlib import Path
import numpy as np
from pypdf import PdfReader
from pypdf.generic import ContentStream
f=Path(sys.argv[1]) if len(sys.argv)>1 else Path('同心-六圈纸样.pdf')
d=PdfReader(f)
m=25.4/72
assert len(d.pages)==10
num=0
maxerr=0.
for j,p in enumerate(d.pages,1):
    w,h=np.array([float(p.mediabox.width),float(p.mediabox.height)])*m
    assert abs(w-210)<.0001 and abs(h-297)<.0001 and p.rotation==0
    words=p.extract_text()
    assert '纸' in words and '心' in words and len(words)>120 and '�' not in words
    if j not in range(3,8):continue
    strokes=[]
    pts=[]
    current=[]
    stack=[]
    dash=[]
    def toxy(q):
        a=np.array(q,float).reshape(-1,2)*m
        a[:,1]=h-a[:,1]
        return a
    for value,k in ContentStream(p.get_contents(),d).operations:
        if k==b'q':stack.append(dash)
        if k==b'Q':dash=stack.pop()
        if k==b'd':dash=list(value[0])
        if k==b'cm':assert np.allclose(np.array(value,float),[1,0,0,1,0,0])
        if k==b'm':pts=list(toxy(value));current=[]
        if k==b'l':pts+=list(toxy(value))
        if k==b'c':
            a,b,c=toxy(value)
            e=pts[-1]
            t=np.linspace(0,1,121)[:,None]
            cubic=(1-t)**3*e+3*t*(1-t)**2*a+3*t*t*(1-t)*b+t**3*c
            current.append(cubic)
            pts.append(c)
        if k==b'S':strokes.append((np.array(pts),current,dash))
    lines=np.array([a for a,c,dd in strokes if len(a)==2 and len(c)==0 and not dd])
    dif=np.diff(lines,axis=1)[:,0]
    lg=np.linalg.norm(dif,axis=1)
    rings=[(np.concatenate(b),dd) for a,b,dd in strokes if b]
    assert len(rings)==8
    r=[42,48,54,60,66,72,78,84] if j<=6 else [42,49.8,55.26,60.72,66.18,71.64,77.1,84]
    for i,((arc,dd),radius) in enumerate(zip(rings,r)):
        z=arc-np.array([105.,139.])
        error=abs(np.linalg.norm(z,axis=1)-radius).max()
        maxerr=max(maxerr,error)
        assert error<.0001 and len(arc)==36*121
        num+=len(arc)
        assert np.linalg.norm(arc[0]-arc[-1])<.0001
        a=np.unwrap(np.arctan2(-z[:,1],z[:,0]))
        assert np.max(abs((a[-1]-a[0])-math.tau))<.00001
        expected=[] if i in [0,7] else [1.5,.95] if i%2 else [3.5,.78,.47,.78]
        assert np.allclose(np.array(dd,float)*m,expected,atol=.00001)
    rulers=lines[np.isclose(lg,50,rtol=1.e-6)]
    assert len(rulers)==2
    assert np.allclose(rulers,[[[80,151],[130,151]],[[135,114],[135,164]]],atol=.0001)
    print('纸样',j,'半径',r,'内外是裁边，中间谷山交替，双校尺通过')
assert num==174240
print(len(d.pages),'页有效，径向检测',num,'点，最大偏差',maxerr,'毫米')
