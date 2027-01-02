"""仍在相同薄片上求离散功方程。压缩列直接装配，局部角增量按奇偶相位计算。"""
from linked import *
import os,ctypes
from pathlib import Path
from functools import lru_cache


@lru_cache(maxsize=1)
def core():
    c=ctypes.CDLL(os.environ.get('FOLD_JOINT',str(Path('joint.dll').resolve())))
    I,D,P=ctypes.c_int,ctypes.c_double,ctypes.c_void_p
    c.joint.argtypes=[I]*3+[P]*7+[D,D]+[P]*12
    c.joint.restype=I
    c.extra.argtypes=[I,P,P,I]+[P]*5+[D]*3+[P]
    c.extra.restype=D
    c.test_span.argtypes=[P,P]
    c.test_span.restype=D
    return c


def pointers(*values):
    for a in values:
        if not a.flags.c_contiguous or a.dtype not in (np.float64,np.int32):
            raise TypeError('非连续或不支持的数组类型')
        yield a.ctypes.data


class Joint(Linked):
    def prepare(self):
        p=self.p
        if hasattr(self,'maps'):return
        N=p.N
        need(0<N<15000)
        idx,col,row,ptr=self.entries()
        self.rc=row,ptr
        self.D=np.flatnonzero(row==col)
        self.up=np.flatnonzero(row<col)
        n=3*N
        keys=col*n+row
        self.lo=np.searchsorted(keys,row[self.up].astype(np.int64)*n+col[self.up])
        need(np.array_equal(row[self.lo],col[self.up]) and np.array_equal(col[self.lo],row[self.up]))
        take=(row%3==0)&(col%3==0)
        need(take.sum()*9==len(row) and len(self.D)==n)
        self.maps=np.full((N+1,N),-1,dtype='i')
        self.maps[col[take]//3,row[take]//3]=np.flatnonzero(take)
        self.maps[N]=np.diff(ptr)[::3]
        need(np.all(self.maps[N]>0))
        loc=self.maps[col//3,row//3]+self.maps[N,col//3]*(col%3)+row%3
        need(np.array_equal(loc,np.arange(len(row))))
        need(len(row)<2**30)
        # 要写入的每个面和铰的稠密子块，均需落在预留的图上。
        for block in (p.H,p.T):
            v=p.rank[block]
            need(np.all(self.maps[v[:,:,None],v[:,None,:]]>=0))
        need(all(v.dtype==np.int32 for v in [p.T,p.H,p.rank]))
        self.storage=len(row)

    def build(self,mid,dx,x,before,last,live,diag):
        self.prepare()
        p=self.p
        g=np.empty_like(mid)
        h=np.zeros(self.storage)
        E,J,q=np.empty(4),np.empty(len(p.T)),np.empty(len(p.H))
        args=pointers(mid,p.T,p.ref,p.H,*live,p.rank)
        out=pointers(g,h,self.maps,E,J,q,self.mem,dx,x,before.q,*last)
        ok=core().joint(p.N,len(p.T),len(p.H),*args,p.mu,p.lam,*out)
        if ok==4:raise FloatingPointError('步内折角差过大')
        if ok:raise FloatingPointError('局部退化')
        need(J.min()>.36,'面积过小')
        h*=.5
        h[self.D]+=p.mass3*diag
        h[self.up]=h[self.lo]
        loss=core().extra(p.N,*pointers(self.maps,h),len(p.T),*pointers(p.T,p.ref,p.rank,mid,dx),
                          p.mu,p.lam,self.tau_s/self.dt,g.ctypes.data)
        return Bag(g=g,h=h,J=J,q=q),loss

    def solve(self,h,rhs,diagnose=False):
        n=3*self.p.N
        mat=csc_matrix((h,*self.rc),shape=(n,n))
        try:d=splu(mat,permc_spec='MMD_AT_PLUS_A').solve(rhs)
        except RuntimeError as e:raise ArithmeticError('稀疏分解失败') from e
        need(np.isfinite(d).all())
        need(abs(mat@d-rhs).max()<1.e-7,'线性残差')
        return d

    def step(self,start,v,drive,force,prev=None):
        assert self.contact is None
        p=self.p
        dt=self.dt
        before=p.elastic(start,drive,False,self.mem)
        before.touch=0.
        diag=2./dt**2+self.drag/dt
        rhs=(2./dt)*v*p.moment+.5*(self.previous_f+force)
        k=p.band-1
        damp=p.k0*(self.tau_b/dt)
        last,live=viscous(self.previous_drive,drive,before.q,2.*damp)
        x=start+dt*v
        resmax=0.
        for i in range(60):
            dx=x-start
            mid=start+.5*dx
            a,loss=self.build(mid,dx,x,before,last,live,diag)
            a.g+=p.moment*diag*dx-rhs
            res=abs(a.g).max()
            if res<self.dtol:break
            d=self.solve(a.h,-a.g[p.perm].ravel(),bool(getattr(self,"compare",False)))
            x+=d.reshape(-1,3)[p.rank]
            resmax=max(resmax,res)
        else:raise ArithmeticError('离散功方程残差 '+str((res,resmax)))
        a=p.elastic(x,drive,False,self.mem)
        a.touch=0.
        mem=self.mem[p.crease]
        q=a.q[p.crease]
        self.mem[p.crease,1]=np.where(mem[:,0]>0.,
            q-np.clip(q-mem[:,1],-mem[:,2],mem[:,2]),0.)
        diss=damp*(a.q-before.q)**2
        info=Bag(iter=i,tries=i,shift=0.,back=0,res=res,before=before,sheet=loss,
                 bending=diss.sum(),crease=diss[p.crease].sum())
        return x,2.*(x-start)/dt-v,a,info
