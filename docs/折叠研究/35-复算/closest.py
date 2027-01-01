"""独立压缩非邻接三角面的间距区间。"""
from bounds import enclose
from pathlib import Path
from sheet import ensure
import numpy as np


def verify(path):
    d=np.load(path)
    s=int(d["steps"])
    low,high,result,n,m=enclose(d["T"],d["X"],limit=.009,tol=2.e-8)
    if result is None:
        raise ValueError("放宽筛选距离")
    i,j,k,u,v=result
    ensure(high-low<2.01e-8,"范围")
    if "model" in d:
        ensure(low>d["model"][0],"整张片未满足间距目标")
    print(path.stem,round(low,9),round(high,9),i,j,round(float(k/s),6),flush=True)
    return [path.stem,n,m,float(low),float(high),i,j,float(k/s),*u,*v]


if __name__=="__main__":
    import sys,csv
    with open("最小间隙.csv","w",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f)
        w.writerow(["计算","面段候选","凸包求距次数","间隙下界","间隙上界","面1","面2","上界采样时刻","第一点x","第一点y","第一点z","第二点x","第二点y","第二点z"])
        for glob in sys.argv[1:]:
            for p in sorted(Path(".").glob(glob)):
                w.writerow(verify(p)); f.flush()
