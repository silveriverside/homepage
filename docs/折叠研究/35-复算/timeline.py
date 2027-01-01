"""按连续的相邻区间筛查整片，而不是对截图进行判断。"""
from pathlib import Path
import numpy as np
from separate import scan
from sheet import ensure,norm
from meeting import proof,pairs
from audit import area_bound
from adjust import area
from outline import project


def cut(T,a,b,failed,iterations=20):
    # a 到 b。a 是分开的，b 或中间先找一个确实已穿插的时刻。
    subjects=np.unique(failed)
    U=T[subjects]
    ensure(len(scan(U,a))==0,"未分开的起点")
    def line(t):return a+t*(b-a)
    def example(t):
        x=line(t)
        return next(proof(U,x),None)
    hi=next((t for t in (1.,.5,.25,.75,.125,.375,.625,.875) if example(t)),None)
    ensure(hi is not None,"尚无穿插见证")
    lo=0.
    for _ in range(iterations):
        x=(lo+hi)*.5
        if example(x):hi=x
        elif not len(scan(U,a,line(x),cuts=15)):lo=x
        else:
            q=(lo+x)*.5
            if len(scan(U,a,line(q),cuts=15)):break
            lo=q
    u,v,e,t,r,s,w=example(hi)
    ensure(hi-lo<1.e-4,"进入时刻范围过宽")
    ensure(not len(scan(U,a,line(lo),cuts=15)),"首次事件前未能排除")
    return [lo,hi,int(subjects[u]),int(subjects[v]),e,t,r,s,*w,*project(1,w[None])[0]]


def intervals(T,X,sub=2,gap=.004,full=True):
    times=[]
    hits=[]
    missed=[]
    cross={}
    all0=0;all1=0
    low=1.
    A=area(X[0],T)
    for k,(a,b) in enumerate(zip(X,X[1:])):
        low=min(low,area_bound(T,a,b,A))
        near=scan(T,a,b,gap=gap) if gap>1.e-8 else None
        if near is not None:
            all1+=len(near)
            if not len(near):continue
        bad=scan(T,a,b)
        if not len(bad):continue
        times.append(k)
        all0+=len(bad)
        cross[k]=bad
        if full:
            remain=set(tuple(sorted([int(i),int(j)])) for i,j in bad)
            for frac in (0.,1.,.5,.25,.75):
                x=(1.-frac)*a+frac*b
                seen=set(tuple(sorted([int(i),int(j)])) for i,j,*_ in proof(T,x,bad))
                remain-=seen
                if not remain:break
            missed.extend([k,int(i),int(j)] for i,j in sorted(remain))
    events=[]
    if times:
        for group in np.split(times,np.where(np.diff(times)>1)[0]+1):
            i,j=group[0],group[-1]
            f=cut(T,X[i],X[i+1],cross[i])
            g=cut(T,X[j+1],X[j],cross[j])
            t0=(i+np.array(f[:2]))/sub
            t1=(j+1-np.array(g[1::-1]))/sub
            events.append([*t0,*t1,*f[2:],*g[2:]])
    ensure(low>0.,"局部面翻转")
    return dict(steps=np.array(times,int),events=np.array(events,float).reshape(-1,26),
                total=all0,close=all1,missed=np.array(missed,int).reshape(-1,3),low=low,gap=gap)


def process(path,gap=.004):
    path=Path(path)
    out=path.with_name("check-"+path.name)
    if out.exists() and out.stat().st_mtime>=path.stat().st_mtime and abs(np.load(out)['gap']-gap)<1.e-14:return
    d=np.load(path)
    r=intervals(d["T"],d["X"],int(d['steps']),gap=gap)
    np.savez(out,**r)
    print(path.stem,r['total'],len(r['missed']),np.round(r['events'][:,[0,3]],4).tolist(),r["close"],round(float(r['low']),4),flush=True)


if __name__=="__main__":
    import sys
    for pattern in sys.argv[1:]:
        for p in sorted(Path(".").glob(pattern)):
            if not p.stem.startswith("check-"):process(p)
