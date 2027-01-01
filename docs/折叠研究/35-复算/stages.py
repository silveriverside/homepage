"""在首次提供口沿的软模、放松、反求裁片和终模等各步分别检查相交。"""
import numpy as np
from transfer import source
from meeting import pairs,proof
from adjust import Pattern,settle,make_blank
from separate import scan
from sheet import norm,ensure


def inspect(m):
    p=Pattern(1,m)
    q=source(m)
    def row(step,x):
        pairs0=scan(p.T,x)
        seen=pairs(p.T,x)
        yield [m,step,len(pairs0),len(seen)]
    yield from row("初始平片",p.flat)
    yield from row("光滑碗底",p.core)
    yield from row("照片反求软模",p.mold)
    z=settle(p,p.mold,p.flat,p.mold)
    yield from row("初次放松",z)
    for k in [1]:
        x=make_blank(p,z,bias=.36,bound=1.6)
        z=settle(p,p.mold,x,z)
        p.flat=x
        yield from row(f"裁片{k}",x)
        yield from row(f"复模{k}",z)
    ensure(np.max(abs(z-q.target))<1.e-8,"目标复算")
    yield from row("终模",q.finish)


if __name__=="__main__":
    import sys
    for m in map(int,sys.argv[1:]):
        r=list(inspect(m));print(m, ' '.join(f'{l[1]}{l[2]}/{l[3]}' for l in r),flush=True)
