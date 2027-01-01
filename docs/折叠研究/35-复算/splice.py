"""固定受力网格、料形、脊线和时间表，只替换指定窗口内的成形导向。"""
from transfer import Driver, source, original_schedule
from sheet import ensure, norm
from adjust import smoothstep
from matrix import compute, name
from meeting import pairs
from separate import scan
import numpy as np
import time


def region(p,center=133.):
    theta=np.abs((np.degrees(p.t)-center+180.)%360.-180.)
    return smoothstep(.751,.859,p.r)*smoothstep(16.,7.,theta)


class Splice(Driver):
    def __init__(self,a,b,mode="both",factor=1.,center=133.,fixed_axis=False):
        super().__init__(b,b)
        d=Driver(a,b)
        p=self.p
        donor=d.p
        self.mask=region(p,center)[:,None]*factor
        for k in ("target","finish"):
            if mode in (k,"both"):
                origin=getattr(p,k)
                setattr(p,k,origin+self.mask*(getattr(donor,k)-origin))
        self.fixed_axis=fixed_axis
        self.src=a

    def __call__(self,p,t,route):
        z,w,n,ctrl=original_schedule(self.p,t,route)
        if self.fixed_axis:
            n=original_schedule(self.a,t,route)[2]
        return z,w,n,ctrl


def run(a,b,r,s,mode="both",factor=1.,center=133.,fixed_axis=False):
    t=time.perf_counter()
    c=Splice(a,b,mode,float(factor),float(center),bool(int(fixed_axis)))
    tag=f"{mode}-{float(factor):g}-{float(center):g}-{int(fixed_axis)}"
    path=name(a,b,r,s,tag)
    p=c.p
    X,R,P=compute(c,r,s)
    ensure(np.array_equal(p.flat,source(b).flat),"裁片改变")
    np.savez(path,X=X,R=R,P=P,T=p.T,flat=p.flat,source=a,receiver=b,route=r,steps=s,
             mode=mode,factor=float(factor),center=float(center),fixed=int(fixed_axis),
             family=tag)
    print(path,round(time.perf_counter()-t,1),'秒',round(R[:,2].max()*1.e6,3),
          '静态与逐4刻抽测',len(pairs(p.T,p.target)),len(pairs(p.T,p.finish)),
          sum(len(pairs(p.T,x))>0 for x in X[::s*4]),flush=True)
    ensure(R[:,2].max()<3.e-5,"残差")


if __name__=="__main__":
    import sys
    run(*map(int,sys.argv[1:5]),*sys.argv[5:])
