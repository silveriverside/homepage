"""成形程序与第 34 轮相同。只替换施加工具位置与法向的采样函数。"""
import numpy as np, time
import dynamics
from transfer import Driver,basefile
from meeting import proof,pairs
from sheet import ensure
from separate import scan


def compute(c,route,sub=2):
    p=c.p
    schedule=dynamics.schedule
    try:
        dynamics.schedule=c
        X,R,P=dynamics.simulate(p,route=route,substeps=sub)
    finally:
        dynamics.schedule=schedule
    return X,R,P


def name(a,b,r,s,family="linear"):
    return f"{family}-{a}-{b}-{'AB'[r]}-{s}.npz"


def run(a,b,r,s,family="linear"):
    tm=time.perf_counter()
    c=Driver(a,b,family)
    p=c.p
    X,R,P=compute(c,r,s)
    n=name(a,b,r,s,family)
    if a==b:
        saved=np.load(basefile(a,r,s))
        ensure(np.max(abs(saved['X']-X))<1.e-8,"对角线复算失败")
    np.savez(n,X=X,R=R,P=P,T=p.T,flat=p.flat,source=a,receiver=b,route=r,steps=s,family=family)
    print(n,round(time.perf_counter()-tm,1),'秒',round(R[:,2].max()*1.e6,4),round(100*R[:,11].sum()/R[:,3].sum(),4),'交点帧抽查',sum(len(pairs(p.T,x))>0 for x in X[::s*4]),flush=True)
    ensure(R[:,2].max()<3.e-5,"平衡残差")


if __name__=="__main__":
    import sys
    run(*map(int,sys.argv[1:5]),*sys.argv[5:])
