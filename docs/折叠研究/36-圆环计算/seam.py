"""给纸缝两侧配对。只增加局部力，整张纸的运动交给独立的逐段复查。"""
from paper import *
from scipy.linalg import cholesky_banded,cho_solve_banded,cho_solve,cho_factor,solve_triangular


@lru_cache(maxsize=1)
def barrier_lib():
    handle=CDLL(str(Path(os.environ.get('ANNULUS_CONTACT','barrier.dll')).resolve()))
    handle.shortlist.argtypes=[c_int,c_void_p,c_void_p,c_double,c_void_p]
    handle.shortlist.restype=c_int
    handle.barrier.argtypes=[c_int]+[c_void_p]*3+[c_double]*3+[c_void_p]*2+[c_int]
    handle.barrier.restype=c_int
    handle.continuous.argtypes=[c_int,c_void_p,c_void_p,c_void_p,c_double,c_int]
    handle.continuous.restype=c_int
    return handle


def pairs(p,span):
    n=min(p.n//2-1,int(np.ceil(p.n*span)))
    arms=[p.T[:2*(p.m-1)*n],p.T[-2*(p.m-1)*n:]]
    def build(t,a,b):
        x=np.repeat(a,len(b),axis=0)
        y=np.tile(b,(len(a),1))
        return np.column_stack((np.full(len(x),t,dtype='i'),x,y))
    def edges(f):
        e=np.vstack([f[:,[0,1]],f[:,[1,2]],f[:,[2,0]]])
        return np.unique(np.sort(e,axis=1),axis=0)
    V=[np.unique(a)[:,None] for a in arms]
    need(np.intersect1d(*V).size==0,'窗口有重合')
    return np.ascontiguousarray(np.vstack([
        build(0,V[0],arms[1]),build(0,V[1],arms[0]),build(1,*map(edges,arms))
    ]),dtype='i')


class Seam:
    def __init__(self,p,h=.001,delta=.0025,k=1200.,span=.23,skin=.019):
        assert p.gap is not None and p.gap>0.
        self.p=p
        p.ranks(True)
        self.h=h
        self.delta=delta
        self.k=k
        self.span=span
        self.skin=skin
        self.data=pairs(p,span)
        self.buf=np.empty_like(self.data)
        self.origin=None
        self.lib=barrier_lib()
        self.tmp=np.empty((8192,15))
        self.rows=[]
        self.steps=0
        self.pivots=[]

    def begin(self,x):
        self.start=x
        if not self.rows:
            self.rows.append([0.,0.,0.,np.nan,-1.,0.])

    def select(self,x,y=None):
        if self.origin is None or abs(self.origin-x).max()>self.skin:
            range_=self.h+self.delta+2*self.skin+1.e-10
            npair=self.lib.shortlist(len(self.data),self.data.ctypes.data,x.ctypes.data,range_,self.buf.ctypes.data)
            self.active=self.buf[:npair]
            self.origin=x.copy()
            self.steps+=1
        if y is not None and abs(y-self.origin).max()>self.skin:
            return self.data
        return self.active

    def continuous(self,x,y):
        data=self.select(x,y)
        if not len(data):return True
        z=self.lib.continuous(len(data),data.ctypes.data,x.ctypes.data,y.ctypes.data,self.h+1.e-10,13)
        return z<0

    def update(self,a,x):
        data=self.select(x)
        stats=np.zeros(3)
        count=0
        if len(data):
            count=self.lib.barrier(len(data),data.ctypes.data,x.ctypes.data,a.g.ctypes.data,
                       self.h,self.delta,self.k,stats.ctypes.data,self.tmp.ctypes.data,len(self.tmp))
            if count==-1:raise FloatingPointError('缝端间隙不足')
            need(count>=0,'接触对数量超出容量')
        a.touch=stats[0]
        a.active=count
        a.contact=stats
        if a.h is not None:
            q=self.tmp[:count]
            a.pairs=data[q[:,0].astype(int)]
            a.by=q[:,1:].copy()
            self.recent=a

    def path(self,x,y):
        return self.continuous(x,y) and (x is self.start or self.continuous(self.start,y))

    def accept(self,x,y):
        a=self.recent
        need(self.continuous(x,y),'运动中碰撞')
        d=a.contact[2] if a.active else np.nan
        f=a.by[:,0].max() if a.active else 0.
        self.rows.append([a.touch,a.contact[1],a.active,d,self.steps,f])
        if not a.active:return
        for i,id in enumerate(a.pairs):
            self.pivots.append([len(self.rows)-1,*id,*a.by[i,:2]])

    def finish(self):
        return dict(Z=np.array(self.rows),Zpairs=np.array(self.pivots).reshape(-1,8),
                    contact=np.array([self.h,self.delta,self.k,self.span]))

    def solve(self,h,f,diag,a):
        """分块消元，接触留在尾部。局部只保留势沿距离的二阶导乘距离梯度外积。"""
        p=self.p
        ids=3*p.rank[a.pairs[:,1:]]
        rows=(ids[:,:,None]+np.arange(3)).reshape(-1,12)
        split=rows.min()
        width,n=h.shape
        b=min(split,n-split,width-1)
        # A 是带阵。B 只在交界处两侧都有非零元。C 很小，改成稠密。
        C=np.zeros((n-split,n-split),order='F')
        I,J=np.tril_indices(n-split)
        use=I-J<width
        C[I[use],J[use]]=h[(I-J)[use],J[use]+split]
        # B 的非零列最多 width-1 列，行数由余下规模限制。
        cols=min(split,width-1)
        ii,jj=np.ogrid[:b,:cols]
        offset=cols+ii-jj
        B=np.where(offset<width,h[np.minimum(offset,width-1),split-cols+jj],0.)
        val=a.by[:,2:]
        ix=rows-split
        outer=val[:,:,None]*val[:,None,:]*a.by[:,1,None,None]
        np.add.at(C,(ix[:,:,None],ix[:,None,:]),outer)
        for attempt in range(16):
            lam=.125*4.**(attempt-1) if attempt else 0.
            A=h[:,:split].copy(order='F')
            if lam:A[0]+=lam*diag[:split]
            D=C.copy(order='F')
            if lam:D.flat[::len(D)+1]+=lam*diag[split:]
            try:
                rhs=f[split:].copy()
                if split:
                    R=cholesky_banded(A,lower=True,overwrite_ab=True,check_finite=False)
                    # W = L 的逆乘 B 的转置，起始零行无需处理。
                    i,j=np.ogrid[:cols,:cols]
                    T=R[np.maximum(i-j,0),split-cols+j]
                    W=solve_triangular(T,B.T,lower=True,check_finite=False)
                    D[:b,:b]-=W.T@W
                    z=cho_solve_banded((R,True),f[:split],check_finite=False)
                    rhs[:b]-=B@z[-cols:]
                y=cho_solve(cho_factor(D,lower=True,overwrite_a=True,check_finite=False),rhs,check_finite=False)
                if not split:return y,lam
                rem=f[:split].copy()
                rem[-cols:]-=B.T@y[:b]
                left=cho_solve_banded((R,True),rem,check_finite=False)
                return np.r_[left,y],lam
            except np.linalg.LinAlgError:
                continue
        raise ArithmeticError('接触修正后的矩阵仍不正定')
