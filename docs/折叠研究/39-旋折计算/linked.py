"""大带宽薄片仍用相同的耗散率与离散功。只取有拓扑连接的带状矩阵项做稀疏分解。"""
from viscosity import *
from scipy.sparse import csc_matrix
from scipy.sparse.linalg import splu


class Linked(Viscous):
    def entries(self):
        if hasattr(self,'active'):return self.active
        p=self.p
        m=p.N*3
        H=p.rank[p.H].astype(np.int64)
        codes=(H[:,:,None]*p.N+H[:,None,:]).ravel()
        v,w=np.divmod(np.unique(codes),p.N)
        pairs=(v[:,None]*3+np.tile(np.arange(3),3))*m+(w[:,None]*3+np.repeat(np.arange(3),3))
        col,row=np.divmod(np.sort(pairs.ravel()),m)
        need(max(abs(col-row))<p.band)
        ptr=np.r_[0,np.bincount(col,minlength=m).cumsum()].astype('i')
        k=p.band-1
        self.active=(2*k+row-col,col,row.astype('i'),ptr)
        return self.active

    def solve(self,ab,rhs,diagnose):
        p=self.p
        i,col,row,ptr=self.entries()
        mat=csc_matrix((ab[i,col],row,ptr),shape=(3*p.N,3*p.N))
        if diagnose:
            # 小片另用原来的带状矩阵分解复算一次。
            k=p.band-1
            _,_,db,info=dgbsv(k,k,ab.copy(order='F'),rhs.copy().reshape(-1,1),overwrite_ab=True,overwrite_b=True)
            need(info==0)
            need(abs(mat@db.ravel()-rhs).max()<1.e-7)
        try:d=splu(mat,permc_spec='MMD_AT_PLUS_A').solve(rhs)
        except RuntimeError as err:raise ArithmeticError('稀疏分解失败') from err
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
            a=p.elastic(mid,live,True,self.mem,(dx,x,before.q,*last))
            need(a.J.min()>.36,'面积过小')
            a.h*=.5
            a.h[:,0]+=p.mass3*diag
            ab,loss=full_band(p,a.h,mid,dx,self.tau_s/dt,a.g)
            a.g+=p.moment*diag*dx-rhs
            res=abs(a.g).max()
            if res<self.dtol:break
            d=self.solve(ab,-a.g[p.perm].ravel(),bool(getattr(self,"compare",False)))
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
