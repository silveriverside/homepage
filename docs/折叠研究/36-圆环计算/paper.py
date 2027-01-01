"""一圈或多圈折痕。三角网格、薄壳能量、梯度和对称带状矩阵。"""
from pathlib import Path
from ctypes import CDLL,c_void_p,c_double,c_int
from functools import lru_cache
from types import SimpleNamespace as Bag
import os
import numpy as np
from scipy.sparse import diags

TAU=2*np.pi


def need(ok,msg='校验失败'):
    if not ok:
        raise ArithmeticError(msg)


def norm(x):
    return np.sqrt(np.einsum('...j,...j->...',x,x))


def inner(x,y):
    return np.sum(x*y,axis=-1)


def unit(x):
    return x/norm(x)[...,None]


def triangles(n,m,join,split):
    faces=[]
    for j in range(n):
        p=j*m
        q=(j+1)*m if j<n-1 or not join else 0
        for i in range(m-1):
            a,b,c,d=p+i,p+i+1,q+i+1,q+i
            flip=split=='back' or (split=='check' and (i+j)%2) or (split=='radial' and i%2)
            faces.extend([(a,b,d),(b,c,d)] if flip else [(a,b,c),(a,c,d)])
    return np.array(faces,dtype='i')


def make_ref(x,tri):
    a,b,c=x[tri,:2].transpose(1,0,2)
    M=np.stack((b-a,c-a),axis=2)
    area=np.linalg.det(M)*.5
    need(area.min()>0.,'初始面反转')
    grad=np.linalg.inv(M)
    return np.ascontiguousarray(np.column_stack((area,-grad.sum(axis=1),grad.reshape(len(a),4))))


def hinges(tri):
    sides={}
    four=[]
    faces=[]
    for i,(a,b,c) in enumerate(tri):
        for p,q,r in ((a,b,c),(b,c,a),(c,a,b)):
            if (q,p) in sides:
                s,t=sides.pop((q,p))
                four.append((p,q,r,s))
                faces.append((i,t))
            else:
                sides[p,q]=(r,i)
    return tuple(np.array(z,dtype='i') for z in (four,faces,list(sides)))


class Ring:
    def __init__(self,n=96,nr=4,w=.10,gap=None,split='forward',
                 S=2.e5,D=1.,nu=.31,k=10.,radii=None,folds=None):
        """n 是扇区数，nr 是径向条数，gap 以度数计。None 合环，0 切开但没有去纸。"""
        assert n>=8 and nr%2==0 and split in ('forward','back','check','radial')
        self.n=n
        self.gap=gap
        self.closed=gap is None
        self.split=split
        start=np.deg2rad(gap or 0.)*.5
        self.span=TAU-2*start
        self.step=self.span/n
        self.a=np.arange(n+int(not self.closed))*self.step+start
        self.r=np.linspace(1.-w,1.+w,nr+1) if radii is None else np.asarray(radii,dtype=float)
        self.w=w
        self.m=m=len(self.r)
        self.l=cnt=len(self.a)
        self.N=cnt*m
        self.fold=np.array([m//2] if folds is None else folds,dtype='i')
        assert 0<min(self.fold)<=max(self.fold)<m-1 and len(set(self.fold))==len(self.fold)
        angular=self.a[:,None]
        self.indices=np.arange(self.N).reshape(cnt,m)
        self.center=self.indices[:,self.fold]
        x=np.zeros((cnt,m,3))
        x[:,:,0]=np.cos(angular)*self.r
        x[:,:,1]=np.sin(angular)*self.r
        self.x=x.reshape(-1,3)
        self.T=triangles(n,m,self.closed,split)
        self.ref=make_ref(self.x,self.T)
        self.area=self.ref[:,0].copy()
        self.mass=np.bincount(self.T.ravel(),np.repeat(self.area/3.,3))
        self.moment=self.mass[:,None]
        self.origin=self.mass@self.x/self.mass.sum()
        self.H,self.sides,self.boundary=hinges(self.T)
        self.e=self.H[:,:2].copy()
        self.L=norm(self.x[self.e[:,0]]-self.x[self.e[:,1]])
        self.S=S
        self.D=D
        self.nu=nu
        self.k=k
        self.mu=S/(2*(1+nu))
        self.lam=S*nu/(1-nu*nu)
        same=self.e%m
        self.ridges=np.array([np.where((same==v).all(axis=1))[0] for v in self.fold])
        need(self.ridges.shape==(len(self.fold),n),'折线数不对')
        # 折边按角位置排列。首尾跨缝的那条排在最后。
        for rr in self.ridges:
            phase=np.angle((self.x[self.e[rr],0]+1.j*self.x[self.e[rr],1]).sum(1))%TAU
            rr[:]=rr[np.argsort(phase)]
        self.crease=self.ridges.ravel()
        self.Lc=self.L[self.crease]
        self.k0=np.ascontiguousarray(D*self.L**2/self.area[self.sides].sum(1))
        self.k0[self.crease]=k*self.Lc
        self.r0=np.zeros(len(self.H))
        self.ranks()

    def ranks(self,seam=False):
        ordering=np.arange(self.l)
        if self.closed or seam:
            ordering=np.argsort(np.abs(ordering-.5*(self.l-1)),kind='stable')
        self.perm=self.indices[ordering].ravel()
        self.rank=np.argsort(self.perm).astype('i')
        self.band=int(3*np.ptp(self.rank[self.H],axis=1).max()+3)
        self.mass3=np.repeat(self.mass[self.perm],3)
        self.dp=(3*self.perm[:,None]+np.arange(3)).ravel()
        self.rev=np.argsort(self.dp)

    def drive(self,beta=0.,k=None):
        s=self.k0.copy()
        if k is not None:s[self.crease]=self.Lc*np.broadcast_to(k,self.ridges.shape).ravel()
        q=self.r0.copy()
        q[self.crease]=np.broadcast_to(beta,self.ridges.shape).ravel()
        return s,q

    def cone(self,beta):
        """零拉伸折叠，用于开口单折痕。允许几何覆盖，不用于自接触计算。"""
        assert not self.closed and len(self.fold)==1
        c2=1.-(np.sin(beta*.5)*np.cos(.5*self.step))**2
        c=np.sqrt(c2)
        angle=2*np.arcsin(np.sin(.5*self.step)/c)
        t=(np.arange(self.l)-.5*self.n)*angle+np.pi
        z=np.abs(self.r-self.r[self.fold[0]])*np.sin(beta*.5)*np.cos(self.step*.5)
        X=np.empty((self.l,self.m,3))
        X[:,:,0]=c*np.cos(t[:,None])*self.r
        X[:,:,1]=c*np.sin(t[:,None])*self.r
        X[:,:,2]=z
        return X.reshape((-1,3))

    def elastic(self,x,drive,d2=True,memory=None,segment=None):
        """segment 给离散功方程提供端点及位移。该分支只读 g、h、J、q，能量按端点另算。"""
        if segment is not None:
            assert len(segment)==5
            for q,v in enumerate(segment):
                assert v.dtype==np.float64 and v.flags.c_contiguous
                assert v.shape==(self.x.shape if q<2 else self.L.shape)
        assert x.dtype==np.float64 and x.shape==self.x.shape and x.flags.c_contiguous
        stiff,rest=drive
        for v in drive:
            assert v.flags.c_contiguous and v.shape==self.L.shape and v.dtype==np.float64
        if memory is not None:
            assert memory.dtype==np.float64 and memory.shape==(len(self.H),3) and memory.flags.c_contiguous
        g=np.empty_like(x)
        h=np.zeros((3*self.N,self.band)) if d2 else None
        E=np.empty(4)
        J=np.empty(len(self.T))
        q=np.empty(len(self.H))
        handle=library().balance if segment else library().elastic
        extras=[a.ctypes.data for a in segment] if segment else []
        ok=handle(self.N,len(self.T),len(self.H),x.ctypes.data,self.T.ctypes.data,
                           self.ref.ctypes.data,self.H.ctypes.data,stiff.ctypes.data,
                           rest.ctypes.data,self.rank.ctypes.data,self.mu,self.lam,
                           g.ctypes.data,h.ctypes.data if d2 else None,self.band,
                           E.ctypes.data,J.ctypes.data,q.ctypes.data,memory.ctypes.data if memory is not None else None,*extras)
        if ok==4:raise FloatingPointError('试探步的折角差超过 0.7 弧度')
        if ok:raise FloatingPointError('三角形退化或能量不可用')
        return Bag(g=g,h=h,E=E,J=J,q=q,U=E.sum())

    def full(self,h):
        """带矩阵还原为原来角向顺序的对称稀疏矩阵。"""
        n,b=h.shape
        back=diags(h.T,-np.arange(b),(n,n),format='csr')
        back=back+back.T-diags(h[:,0])
        return back[self.rev][:,self.rev].tocsr()


@lru_cache(maxsize=1)
def library():
    dll=CDLL(str(Path(os.environ.get('ANNULUS_LIB','paper.dll')).resolve()))
    dll.elastic.argtypes=[c_int]*3+[c_void_p]*7+[c_double]*2+[c_void_p]*2+[c_int]+[c_void_p]*4
    dll.elastic.restype=c_int
    dll.balance.argtypes=dll.elastic.argtypes+[c_void_p]*5
    dll.balance.restype=c_int
    return dll
