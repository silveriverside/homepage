"""只改变纸带分配或工具角的分配。假设检验，不当作照片原始尺寸。"""
from lens import *
from batch import batch
import argparse

def specimen(l,r,g=0.,n=72):
    # 头尾取原本等距宽度的 l、r 倍，剩余五带均分。孔和外径不动。
    width=np.array([l]+[(7.-l-r)/5.]*5+[r],float)
    radii=(2./3.+np.r_[0.,np.cumsum(width)]*(2./21.)).tolist()
    amp=np.linspace(36.-g,36.+g,6)
    args=dict(seq='all',n=n,peak=36.,S=1200000,order=2,step=.015 if n<144 else .0075,
              rest=0.,peaks=amp.tolist(),spacing=radii)
    return f'width-{n}-{round(l*100)}-{round(r*100)}-{round(g)}',args

def revise():
    for a,b in [(1.0,1.0),(.85,.85),(1.15,1.15),(1.30,1.30),(1.45,1.45),
                (1.,1.15),(1.,1.3),(1.,1.45),(1.15,1.30),(1.15,1.45),(1.30,1.15)]:
        yield a,b,0.
    for g in (-12.,-8.,-4.,4.,8.,12.):
        yield 1.,1.,g

def coarse():
    return [specimen(*p) for p in revise()]

def ranking(names,out):
    rows=[]
    for name in names:
        k,d,p,i,z=list(report(name))[1]
        need(k=='加三列' and d.flip==1)
        rows.append([name,p.n,p.spacing[1] if p.spacing else 16/21,p.spacing[-2] if p.spacing else 26/21,
                     p.peaks[0] if p.peaks else p.peak,p.peaks[-1] if p.peaks else p.peak,
                     np.sqrt(d.loss/25.),d.train,d.test,d.inner,*band_error(d),*z.A[i]])
    rows.sort(key=lambda r:r[6])
    with open(out,'w',encoding='utf-8-sig',newline='') as f:
        w=csv.writer(f)
        w.writerow('文件 分段 第一圈半径 第六圈半径 工具角一 工具角六 拟合RMS 拟合外缘 另读外缘 内孔 另读交界 交界最大差 交界数 第一圈 第二圈 第三圈 第四圈 第五圈 第六圈'.split())
        for row in rows:w.writerow(map(compact,row))
    for row in rows[:6]:print(row[0],np.round(row[6:12],3),flush=True)
    return rows

def go(part,stride):
    jobs=coarse()
    batch(jobs,part=part,stride=stride,resume=True)
    if stride==1:ranking([k for k,_ in jobs],'变带宽.csv')

if __name__=='__main__':
    if len(sys.argv)>1 and sys.argv[1]=='table':ranking([k for k,_ in coarse()],'变带宽.csv')
    else:go(*(map(int,sys.argv[1:3]) if len(sys.argv)>1 else (0,1)))
