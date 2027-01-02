"""面内与铰链两种速率阻力的离散功。只用于无接触路径。"""
from layers import *
from scipy.linalg.lapack import dgbsv


@lru_cache(maxsize=1)
def correct():
    h=CDLL(str(Path(os.environ.get('FOLD_TANGENT','relax.dll')).resolve()))
    h.fill.argtypes=[c_int,c_int,c_void_p,c_void_p,c_int]+[c_void_p]*5+[c_double]*3+[c_void_p]
    h.fill.restype=c_double
    return h


def full_band(p,h,x,dx,rate,g):
    k=p.band-1
    for b in (h,x,dx,g):
        assert b.flags.c_contiguous and b.dtype==np.float64
    ab=np.empty((p.N*3,3*k+1),dtype=np.float64)
    loss=correct().fill(3*p.N,p.band,h.ctypes.data,ab.ctypes.data,len(p.T),p.T.ctypes.data,
                   p.ref.ctypes.data,p.rank.ctypes.data,x.ctypes.data,dx.ctypes.data,p.mu,p.lam,rate,g.ctypes.data)
    return ab.T,loss


def viscous(start,end,q,weight):
    # 两端目标平移同一个量。刚度变化时仍保持分段线性插值的平均矩，
    # 使增加的力矩精确等于 weight*(q1-q0)/2。
    k0,b0=start
    k1,b1=end
    den=.5*(k0+k1)+weight
    shift=np.divide(weight*(q-.5*(b1+b0)),den,out=np.zeros_like(q),where=den>0.)
    return (k0+weight,b0+shift),(k1+weight,b1+shift)


class Viscous(WorkStepper):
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
        for i in range(18):
            dx=x-start
            mid=start+.5*dx
            a=p.elastic(mid,live,True,self.mem,(dx,x,before.q,*last))
            need(a.J.min()>.36,'面积过小')
            a.h*=.5
            a.h[:,0]+=p.mass3*diag
            ab,loss=full_band(p,a.h,mid,dx,self.tau_s/dt,a.g)
            a.g+=p.moment*diag*dx-rhs
            res=abs(a.g).max()
            if res<self.dtol:break
            lu,piv,d,info=dgbsv(k,k,ab,-a.g[p.perm].reshape(-1,1),overwrite_ab=True,overwrite_b=True)
            need(info==0 and np.isfinite(d).all(),'带状矩阵分解失败')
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
