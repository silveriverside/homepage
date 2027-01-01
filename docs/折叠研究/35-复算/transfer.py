"""第 35 轮。独立选择给出工具轨迹的网格和承担受力计算的网格。"""
from __future__ import annotations
from pathlib import Path
from functools import lru_cache
import os
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import csr_matrix
from audit import read
from adjust import Pattern, smoothstep, normals
from sheet import Sheet, ensure, norm, normalize
from dynamics import schedule as original_schedule
from separate import scan

def basefile(m,r=0,s=2):
    return Path(os.environ.get("FOLD_BASE","."))/f"M{m}s{s}r{r}j1.npz"


@lru_cache(maxsize=12)
def source(m):
    return read(basefile(m),1,0)[0]


def polar(a,b):
    """以圈半径和局部展开角为坐标，按源三角面线性传递场。原点扇区按角分摊。"""
    idx=np.zeros((len(b.r),3),dtype=np.int32)
    weights=np.zeros_like(idx,dtype=float)
    weights[0,0]=1.
    def wrap(t):
        return (t+np.pi)%(2*np.pi)-np.pi
    for i in range(1,a.m+1):
        selected=(b.r*a.m>i-1+1.e-10)&(b.r*a.m<=i+1.e-10)
        if not selected.any():continue
        th=b.t[selected]
        u=b.r[selected]*a.m-i+1
        if i==1:
            v=th*3/np.pi-.5
            k=np.floor(v).astype(int)
            f=v-k
            idx[selected]=np.column_stack([0*k,1+k%6,1+(k+1)%6])
            weights[selected]=np.column_stack([1-u,u*(1-f),u*f])
            continue
        ids=a.T[6*(i-1)**2:6*i*i]
        phi=a.t[ids]
        ctr=phi[:,0]+wrap(phi-phi[:,:1]).mean(1)
        tree=cKDTree(np.c_[np.cos(ctr),np.sin(ctr)])
        close=tree.query(np.c_[np.cos(th),np.sin(th)],k=10)[1]
        candidates=ids[close]
        X=a.r[candidates]*a.m-i+1
        Y=wrap(a.t[candidates]-th[:,None,None])
        D=X-u[:,None,None]
        w=D*np.roll(Y,-1,axis=2)-Y*np.roll(D,-1,axis=2)
        w=np.roll(w,-1,axis=2)/w.sum(2,keepdims=True)
        pick=(np.arange(len(th)),w.min(2).argmax(1))
        ensure(w[pick].min()>-2.e-10,"跨圈插值找不到材料点")
        idx[selected],weights[selected]=candidates[pick],np.maximum(0.,w[pick])
    weights/=weights.sum(1,keepdims=True)
    ensure(np.max(abs(weights.sum(1)-1))<1.e-12,"权重和")
    ensure(np.max(abs((a.r[idx]*weights).sum(1)-b.r))<1.e-10,"半径")
    return idx,weights


def stencil(a,b,family="linear"):
    n=len(b.r)
    idx,w=polar(a,b)
    H=csr_matrix((w.ravel(),idx.ravel(),np.arange(n+1)*3),shape=(n,len(a.r)))
    H.eliminate_zeros()
    if family!="linear":raise ValueError("插值方法")
    return H


class Driver:
    def __init__(self,donor,receiver,family="linear"):
        self.donor=donor
        self.receiver=receiver
        a=source(donor)
        b=Pattern(1,receiver)
        self.p=b
        self.H=stencil(a,b,family)
        for k in ("flat","core","target","finish"):
            setattr(b,k,self.move(getattr(a,k)).copy())
        b.heights=self.move(a.heights.T).T.copy()
        x,y,z=b.flat[b.T].transpose(1,0,2)
        ensure(np.min(np.cross(y-x,z-x)[:,2])>1.e-9,"交叉采样后的裁片翻面")
        b.sheet=Sheet(b.flat,b.T)
        self.a=a

    def move(self,x):
        return x if self.donor==self.receiver else self.H@x

    def __call__(self,p,t,route):
        z,w,n,ctrl=original_schedule(self.a,t,route)
        if self.donor==self.receiver:
            return z,w,n,ctrl
        # 轨迹和轴向直接传递。施力强度在目标节点上用相同的解析式。
        import dynamics
        w=(dynamics.max_force+dynamics.edge_force*smoothstep(.915,1.,p.r))*ctrl[-1]
        axis=self.move(n)
        ensure(np.min(norm(axis))>1.e-4,"轴向消失")
        return self.move(z),w,normalize(axis),ctrl
