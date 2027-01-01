"""核对已输出的 PDF 矢量纸样与几何。需要 pypdf 和 Node。"""
from pathlib import Path
from pypdf import PdfReader
import json
import math
import subprocess

root = Path(__file__).resolve().parent
doc = PdfReader(root / '一条折痕.pdf')
script = """
const {designs,prepare}=require('./paper.cjs');
console.log(JSON.stringify([4,3,5,2,0,1,7,17,16].map(i=>{
 let q=prepare(designs[i]);
 return [q.name,q.corners,q.origin,q.reach.map(t=>[t.x,t.y])];
})));
"""
data = json.loads(subprocess.check_output(['node','-e',script],cwd=root))
widths = [146.19,150,150,150,154,154,83,148,148]
assert len(doc.pages) == len(data) == len(widths) == 9
mm = 72/25.4
for i, (page, (title, edges, center, ends)) in enumerate(zip(doc.pages,data)):
    assert abs(float(page.mediabox.width)/mm-297) < 0.0001
    assert abs(float(page.mediabox.height)/mm-210) < 0.0001
    words = page.extract_text()
    assert all(s in words for s in [title, '一条折痕', '直折痕', '转折点', '纸种与纹向', '100 mm'])
    assert len(page.images) == 2
    tracks,move,curves = [], [], []
    for params, op in page.get_contents().operations:
        if op in (b'm',b'l'):
            move.append([float(params[0])/mm,210-float(params[1])/mm])
        elif op==b'c':
            curves.append([float(params[-2])/mm,210-float(params[-1])/mm])
        elif op in (b'n',b'S',b'f*',b'f',b'B*'):
            if op == b'S' and not curves:
                tracks.append(move)
            move,curves = [],[]
    outline, = [p for p in tracks if len(p) == len(edges)]
    crease, = [p for p in tracks if len(p)==2 and min(q[0] for q in p) > 118]
    ruler, = [p for p in tracks if len(p)==2 and abs(p[0][0]-15)<.001 and abs(p[0][1]-197)<.001]
    assert abs(math.dist(*ruler)-100)<.0001
    xs,ys = zip(*outline)
    mid=((max(xs)+min(xs))/2,(max(ys)+min(ys))/2)
    size=max(xs)-min(xs)
    assert abs(size-widths[i])<.01
    u,v = zip(*edges)
    ctr=((max(u)+min(u))/2,(max(v)+min(v))/2)
    def place(q):
        return (mid[0]+(q[0]-ctr[0])*size,mid[1]-(q[1]-ctr[1])*size)
    err=max(math.dist(a,place(b)) for a,b in zip(outline+crease,edges+ends))
    assert err<.0002
    assert abs(sum(math.dist(z,place(center)) for z in crease)-math.dist(*crease))<.0002
    rings=[]
    for params,op in page.get_contents().operations:
        if op == b'm':
            rings=[]
        elif op == b'c':
            rings.append([float(params[4])/mm,210-float(params[5])/mm])
        elif op == b'S' and len(rings)==4:
            a,b=zip(*rings)
            if max(a)>119 and abs(max(a)-min(a)-2.8)<.0003:
                spot=(sum(a)*.25,sum(b)*.25)
                assert math.dist(spot,place(center))<.0002
                break
    else:
        raise ValueError('转折点未找到')
    print(i+1,title,len(outline),'顶点，最大输出偏差 mm',round(err,7))
