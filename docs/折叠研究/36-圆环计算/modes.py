"""不规定波形。先求轴对称平衡，再把完整切线矩阵分解为周向波数。"""
from paper import *

class Orbit:
    def __init__(self,p):
        self.p=p
        period=2 if p.split=='check' else 1
        assert p.closed and p.n%period==0 and p.n>=10*period
        self.n=p.n//period
        self.phase=p.a[::period]
        self.m=m=p.m*period
        self.d=d=3*m
        self.rot=mat=np.zeros((self.n,3,3))
        mat[:,0,0]=mat[:,1,1]=np.cos(self.phase)
        mat[:,1,0]=np.sin(self.phase)
        mat[:,0,1]=-np.sin(self.phase)
        mat[:,2,2]=1.
        self.z=np.repeat(p.mass[:m],3)
        self.idx=np.delete(np.arange(d),[3*(p.m//2)+1,3*(p.m//2)+2])
        self.neigh=np.arange(-2,3)%self.n
        self.col=(self.neigh[:,None]*d+np.arange(d)).ravel()
        self.R=np.array([np.kron(np.eye(m),G) for G in mat[self.neigh]])
        i=p.rank[:m]
        ii=(3*i[:,None]+np.arange(3)).ravel()
        jj=p.rev[self.col]
        self.diag=dd=np.abs(ii[:,None]-jj)
        self.cols=np.minimum(ii[:,None],jj)
        self.valid=dd<p.band
        self.diag[~self.valid]=0

    def tile(self,y):
        return np.ascontiguousarray((self.rot@y.reshape(-1,3).T).transpose(0,2,1).reshape(-1,3))

    def blocks(self,h):
        row=np.where(self.valid,h[self.cols,self.diag],0.)
        block=row.reshape(self.d,5,self.d).transpose(1,0,2)
        return block@self.R

    def equilibrium(self,angle,init=None,stiffness=None):
        p=self.p
        drive=p.drive(angle,stiffness)
        y=p.x[:self.m].ravel().copy() if init is None else init.copy()
        idx=self.idx
        for i in range(70):
            X=self.tile(y)
            a=p.elastic(X,drive)
            G=a.g[:self.m].ravel()[idx]
            blocks=self.blocks(a.h)
            H=blocks.sum(axis=0)[np.ix_(idx,idx)]
            if max(abs(G))<max(1.e-8,2.e-14*p.S):break
            shift=0.
            for j in range(10):
                try:
                    np.linalg.cholesky(H+shift*np.eye(len(H)))
                    break
                except np.linalg.LinAlgError:
                    shift=max(1.,-np.linalg.eigvalsh(H)[0]+8.)
            dy=np.linalg.solve(H+shift*np.eye(len(H)),-G)
            g=G@dy*p.n
            for ls in range(25):
                alpha=2.**(-ls)
                trial=y.copy()
                trial[idx]+=dy*alpha
                b=p.elastic(self.tile(trial),drive,False)
                if b.U<=a.U+1.e-4*alpha*g+5.e-14:
                    y=trial
                    break
            else:raise ArithmeticError('轴对称直线搜索失败')
        else:raise ArithmeticError('轴对称未收敛 '+str(angle)+' '+str(np.max(abs(G))))
        need(abs(a.g).max()<max(8.e-8,7.e-14*p.S),'轴对称空间外有力')
        return Bag(X=X,y=y,drive=drive,shell=a,blocks=blocks,it=i)

    def spectrum(self,e,count=None):
        if count is None:count=self.n//2+1
        m=np.arange(count)
        phase=np.exp(1.j*(TAU/self.n)*m[:,None]*np.arange(-2,3))
        S=(phase@e.blocks.reshape(5,-1)).reshape(count,self.d,self.d)
        r=np.sqrt(1/self.z)
        err=abs(S-S.conj().transpose(0,2,1)).max()
        need(err<4.e-11*max(1.,abs(S).max()),'模态矩阵不是厄米阵')
        S=.5*(S+S.conj().transpose(0,2,1))
        scaled=S*r[None,None,:]*r[None,:,None]
        vals,vectors=np.linalg.eigh(scaled)
        first=vals[:,0].copy()
        vec=vectors[:,:,0].copy()
        # 周向 0 波去掉竖直平移、绕竖轴的转动。1 波去掉水平的刚体模态。
        y=e.y.reshape(-1,3)
        for j,axis in enumerate((np.array([0.,0.,1.]),np.array([1.,1.j,0.]))):
            par=np.broadcast_to(axis,y.shape)
            W=np.column_stack((par.ravel(),np.cross(par,y).ravel()))/r[:,None]
            basis=np.linalg.qr(W,mode='complete').Q[:,2:]
            d,V=np.linalg.eigh(basis.conj().T@scaled[j]@basis)
            first[j]=d[0]
            vec[j]=basis@V[:,0]
        return Bag(k=m,w=vals,first=first,v=vec*r[None,:],mats=S,err=err)

    def lift(self,s,k,phase=0.):
        V=(np.exp(1.j*(self.phase*k+phase))[:,None]*s.v[k]).reshape(self.n,self.m,3)
        return np.ascontiguousarray((V.real@self.rot.transpose(0,2,1)).reshape(-1,3))
