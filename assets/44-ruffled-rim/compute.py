"""生成原始坐标和能量账。离线网页只读压缩存档。"""
from __future__ import annotations
import argparse
from pathlib import Path
import time
import numpy as np
from dynamics import prepare, simulate, plastic, dt0, period
from separate import scan
from sheet import ensure, principal, norm


def run(j,route,m,sub,name,cached=None):
    start=time.perf_counter()
    p=prepare(j,m,cached)
    history={}
    def record(k,p,x,info,ctrl):
        if k == 50*sub:
            history["H"]=p.sheet.old.copy()
    X,R,P=simulate(p,route,sub,progress=record)
    ensure(abs(R[-1,0]-period)<1.e-10, "时长有误")
    ensure(np.max(R[:,2]) < 3.e-5, "平衡残差偏大，需复核")
    L=np.stack([principal(z,p.T,p.flat) for z in X])
    check=np.array([len(scan(p.T,a,b,gap=.005)) for a,b in zip(X,X[1:])])
    miss=int(check.sum())
    zero=int(sum(len(scan(p.T,a,b)) for a,b,n in zip(X,X[1:],check) if n))
    result=dict(flat=p.flat,T=p.T,target=X[-1],X=X,R=R,P=P,press=p.finish,rest=p.target,
                h=p.heights,ctrl=np.array([j,route,m,sub]),mat=plastic,scan=check,**history)
    np.savez(name,**result)
    stat=np.array([R[:,1].max(),R[:,2].max()*1.e6,R[:,14].max()*180/np.pi,L.min(),L.max(),
                   100*R[:,11].sum()/R[:,3].sum()])
    print(name, round(time.perf_counter()-start,1),'秒', ' '.join('%.5g'%x for x in stat),'未排除',miss,zero,flush=True)
    ensure(zero == 0, "存在未能排除的交叉")
    return p,X,R


if __name__=="__main__":
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("work",type=int,choices=range(5))
    ap.add_argument("route",type=int,choices=(0,1))
    ap.add_argument("rings",type=int)
    ap.add_argument("sub",type=int)
    ap.add_argument("out",type=Path)
    ap.add_argument("--cache",type=Path)
    a=ap.parse_args()
    run(a.work,a.route,a.rings,a.sub,a.out,a.cache)
