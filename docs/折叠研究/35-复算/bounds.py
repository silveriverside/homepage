"""独立距离核验。对两个小凸包穷尽支撑子集，逐段估算全局最小距离。"""
import numpy as np
from itertools import combinations
from heapq import heappop, heappush
from functools import lru_cache
from sheet import ensure
from separate import scan
from outline import project


@lru_cache(maxsize=16)
def groups(n):
    return [np.array(J) for q in range(1,n+1) for J in combinations(range(n),q)]


def convex(A,B):
    """两个凸包的最近点差。只需检查仿射独立的支撑子集。"""
    best=np.inf
    for I in groups(len(A)):
        u=A[I];x=u[1:]-u[0]
        for J in groups(len(B)):
            if len(I)+len(J)>5:continue
            v=B[J]
            C=np.vstack([x,v[0]-v[1:]]).T
            t=np.linalg.lstsq(C,v[0]-u[0],rcond=2.e-13)[0] if C.size else np.zeros(0)
            if t.size and t.min()<-2.e-11:continue
            a=t[:len(x)];b=t[len(x):]
            if max(a.sum(),b.sum())>1.+2.e-11:continue
            p=np.r_[1.-a.sum(),a]@u
            q=np.r_[1.-b.sum(),b]@v
            f=np.dot(p-q,p-q)
            if f<best:
                best=f;answer=p,q
    return np.sqrt(best),*answer


def enclose(T,X,limit=.004,tol=1.e-8):
    """全片筛选后，三角面投影区间下界与采样上界相差不超过 tol 才停。"""
    work=[]
    best=limit
    solution=None
    serial=0
    def place(i,j,k,u,v):
        nonlocal best,solution,serial
        tri=T[[i,j]]
        S=X[k,tri]
        D=X[k+1,tri]-S
        t=.5*(u+v)
        d,a,b=convex(*(S+t*D))
        if d<best:
            best=d
            solution=(i,j,k+t,a,b)
        if d<=1.e-12:
            low=0.
        else:
            Y=S@((a-b)/d)
            U=D@((a-b)/d)
            def gap(s):
                first,second=Y+s*U
                return first.min()-second.max()
            low=max(0.,min(gap(u),gap(v))-1.e-12)
        serial+=1
        heappush(work,(low,serial,i,j,k,u,v))
    for k,(x,y) in enumerate(zip(X,X[1:])):
        for i,j in scan(T,x,y,gap=limit,adjacent=False):
            place(i,j,k,0.,1.)
    total=len(work)
    while work and work[0][0]+tol<best:
        lo,_,i,j,k,u,v=heappop(work)
        t=.5*(u+v)
        ensure(t>u and t<v,"需更高浮点精度")
        place(i,j,k,u,t)
        place(i,j,k,t,v)
    return (min(limit,work[0][0]) if work else limit),best,solution,total,serial


def measure(path,limit=.004,tol=1.e-8):
    d=np.load(path)
    sub=int(d['steps'])
    lower,upper,r,n,m=enclose(d['T'],d['X'],limit=limit,tol=tol)
    if r:
        i,j,f,a,b=r
        print(path,n,m,round(float(lower),10),round(float(upper),10),i,j,'采样时刻',round(f/sub,6),np.round(project(1,np.stack([a,b])),4).tolist(),flush=True)
    else:print(path,'下界',lower,n,m,flush=True)


if __name__=="__main__":
    import sys
    from pathlib import Path
    for name in sys.argv[1:]:
        for path in Path(".").glob(name):measure(path)
