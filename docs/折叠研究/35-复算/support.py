"""限定在左上口沿内的接触对。再用整片独立的分离测试检查最终轨迹。"""
from ctypes import CDLL,c_double,c_int,c_void_p
from pathlib import Path
from functools import lru_cache
import os
import numpy as np
from sheet import norm,ensure
from itertools import combinations


@lru_cache(maxsize=1)
def library():
    handle=CDLL(str(Path(os.environ.get("FOLD_CONTACT_LIB","contact.dll")).resolve()))
    handle.response.argtypes=[c_int]+[c_void_p]*3+[c_double]*3+[c_void_p]*2
    handle.response.restype=c_int
    handle.continuous.argtypes=[c_int]+[c_void_p]*3+[c_double,c_int]
    handle.continuous.restype=c_int
    return handle


def window(p,low=.839,span=14.,center=133.):
    active=(np.abs((np.degrees(p.t)-center+180.)%360.-180.)<span)&(p.r>=low)
    mask=active[p.T].all(1)
    return np.where(mask)[0]


def features(T):
    """有一对互不共点的窗口内面作支撑，标签按顶点号去重。"""
    choices=set()
    records=[]
    for tri in T.tolist():
        records.append((tri,tuple(tuple(sorted(q)) for q in combinations(tri,2))))
    for (a,ea),(b,eb) in combinations(records,2):
        if not set(a).isdisjoint(b):continue
        for i in a:choices.add((0,i,*b))
        for j in b:choices.add((0,j,*a))
        for x in ea:
            for y in eb:
                choices.add((1,*min(x,y),*max(x,y)))
    return np.array(sorted(choices),np.int32).reshape(-1,5)


class Contact:
    def __init__(self,features,h=.003,width=.006,K=.1):
        ensure(h>=0 and width>0 and K>=0,"接触参数")
        self.pairs=np.ascontiguousarray(features,np.int32)
        self.h,self.limit,self.K=h,h+width,K
        self.lib=library()
        self.count=len(self.pairs)
        self.stat=np.zeros(5)
        self.addr=self.pairs.ctypes.data
        self.stats=self.stat.ctypes.data
        self.first=-1
        self.details=np.zeros((self.count,6))
        self.checks=0
        self.reject=0

    @classmethod
    def at(cls,p,h=.003,width=.006,K=.1,**kw):
        faces=window(p,**kw)
        return cls(features(p.T[faces]),h,width,K)

    def safe(self,x,y,depth=10):
        self.checks+=1
        ensure(x.dtype==float and x.flags.c_contiguous and y.dtype==float and y.flags.c_contiguous,"路径存储")
        self.first=self.lib.continuous(self.count,self.addr,x.ctypes.data,y.ctypes.data,self.h+1.e-10,depth)
        if self.first>=0:self.reject+=1
        return self.first<0

    def add(self,x,grad):
        self.first=self.lib.response(self.count,self.addr,x.ctypes.data,grad.ctypes.data,self.h,self.limit,self.K,self.stats,None)
        return self.stat[0] if self.first<0 else np.inf

    def inspect(self,x,geo=False):
        x=np.ascontiguousarray(x,float)
        ensure(x.ndim==2 and x.shape[1]==3 and np.max(self.pairs[:,1:])<len(x),"顶点")
        g=np.zeros_like(x)
        k=self.lib.response(self.count,self.addr,x.ctypes.data,g.ctypes.data,
                            -1. if geo else self.h,self.limit,0. if geo else self.K,self.stats,self.details.ctypes.data)
        ensure(k<0,"已经进入不允许的范围")
        return self.stat.copy(),self.details,g
