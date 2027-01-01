"""开边线段穿过开三角形的可重复例证。"""
import numpy as np
from separate import scan


def meet(P,Q,eps=1.e-8):
    d=Q[0]-Q[1]
    e=Q[0]-Q[2]
    for j in range(3):
        a=P[j]
        b=P[(j+1)%3]-a
        M=np.column_stack([b,d,e])
        if abs(np.linalg.det(M))<1.e-15:continue
        t,v,w=np.linalg.solve(M,Q[0]-a)
        if min(t,1-t,v,w,1-v-w)>eps:
            yield (j,t,v,w,a+t*b)


def proof(T,x,pairs=None):
    if pairs is None:pairs=scan(T,x)
    for i,j in pairs:
        for u,v in ((i,j),(j,i)):
            for entry in meet(x[T[u]],x[T[v]]):
                yield (u,v,*entry)


def pairs(T,x):
    return set(tuple(sorted([int(k[0]),int(k[1])])) for k in proof(T,x))
