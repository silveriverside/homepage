"""位置由实际求解坐标压缩。另附第六道的 72 个有向小铰链及各段记忆角。"""
from tracks import *
from transplant import TESTS

DSET={"mc":"same-C-full","md":"same-D-full","mf":"anglefield-A-flat","ma":"matched-minus-A","mb":"matched-minus-B","me":"matched-minus-C","mn":"matched-minus-D","ms":"matched-mid-D"}


def read_chart():
    h=None
    payload={}
    for key,name in dict(DSET,aa=TESTS['aa']).items():
        d=load(name)
        p=rebuild_plan(d).P
        order=p.H[p.ridges[-1]]
        if h is None:h=order
        need(np.array_equal(order,h))
        need(abs(d.P-d.P[0,None]).max()<1.e-10 and abs(d.W).max()==0)
        P=-np.rad2deg(d.P[0,5])
        need(abs(P.mean()-d.B[0,5])<1.e-9)
        payload[key]=P.tolist()
    need(np.array_equal(payload['mc'],payload['md']))
    out='globalThis.CircleMemory='+json.dumps(dict(nodes=h.tolist(),angles=payload),separators=(',',':'))+';\n'
    Path('viewer/creases.js').write_bytes(out.encode('utf-8'))


def build_set():
    out=[]
    for key,name in DSET.items():
        row=make(key,name,check=True,accuracy=.024)
        out.append(row)
    read_chart()
    with open('分解逐段检查.csv','w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('标识 算例 求解节点数 保留帧数 字节 最大位置偏差 最大局部角差 最大每圈平均角差 面间间隙 原轨迹待核段数 原轨迹待核对数 原面积下界 原面积上界 呈现待核段数 呈现待核对数 呈现面积下界 呈现面积上界'.split())
        for row in out:w.writerow([v if isinstance(v,str) else format(v,'.12g') for v in row])


if __name__=='__main__':
    if 'chart' in sys.argv:read_chart()
    else:build_set()
