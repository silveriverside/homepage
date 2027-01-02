"""固定 432 个记忆角，求无工具时的驻点。海森矩阵取自零速度势能。"""
from same import *
from scipy.linalg import qr
from scipy.sparse import diags
from scipy.sparse.linalg import eigsh


def pose(x):
    """返回三列平动和三列绕节点几何中心转动的无穷小位移。"""
    r=x-x.mean(axis=0)
    return np.column_stack([np.broadcast_to(v,x.shape).ravel() for v in np.eye(3)]
                          +[np.cross(v,r).ravel() for v in np.eye(3)])


def pins(x):
    tang=pose(x)
    ids=qr(tang.T,mode='economic',pivoting=True)[2][:6]
    need(np.linalg.cond(tang[ids])<100.)
    return ids


def restrict(p,a,ids,shift=0.):
    """仅固定消除刚体所需的六个坐标，约化后补单位对角，保持带状存储。"""
    h=a.h.copy()
    h[:,0]+=shift*p.mass3
    for j in p.rev[ids]:
        i=np.arange(min(j+1,p.band))
        h[j-i,i]=0.
        h[j,:]=0.
        h[j,0]=1.
    return h.T


class Well:
    def __init__(self,m,plan=None):
        if plan is None:plan=baseplan()
        p=plan.P
        self.p=p
        self.plan=plan
        self.drive=p.drive(k=0.)
        self.mem=Stepper(p,plan.step,plan.drag,plan.keep,720.).mem
        self.mem[p.crease,1]=m.ravel()

    def eval(self,x,d2=True):
        a=self.p.elastic(x,self.drive,d2,self.mem)
        need(a.E[3]==0.)
        need(a.J.min()>.5)
        return a

    def newton(self,X,log=False):
        p=self.p
        x=X.copy(order='C')
        ids=pins(x)
        for it in range(520):
            a=self.eval(x)
            r=abs(a.g).max()
            if log:print(it,'能量',a.U,'残差',r,flush=True)
            if r<5.e-9:return x,a,it
            f=-a.g.ravel()[p.dp]
            f[p.rev[ids]]=0.
            shift=0.
            for j in range(24):
                h=restrict(p,a,ids,shift)
                try:
                    R=cholesky_banded(h,lower=True,check_finite=False)
                    u=cho_solve_banded((R,True),f,check_finite=False)
                    v=u[p.rev].reshape(x.shape)
                    break
                except np.linalg.LinAlgError:
                    shift=.01 if not shift else shift*5.
            else:raise ArithmeticError('找不到下降方向')
            need(abs(v.ravel()[ids]).max()<1.e-12)
            change=dot(a.g,v)
            need(change<0.)
            alpha=min(1.,.035/np.max(np.abs(v)))
            for _ in range(30):
                y=x+alpha*v
                q=self.eval(y,False)
                if q.U<=a.U+alpha*.0001*change or (
                    q.U-a.U<1.e-12 and abs(q.g).max()<.8*r):
                    x=y
                    break
                alpha*=.5
            else:raise ArithmeticError('线搜索失败')
        raise ArithmeticError('没有达到平衡')

    def angles(self,a):
        f=self.plan
        q=a.q[self.p.crease].reshape(f.nf,f.n)
        return np.rad2deg(np.mean(q,axis=1))*f.sgn

    def eigen(self,x,a,seed=7249):
        """六刚体附近的低阶广义特征值，原序，自由边。另查固定规范的正定性。"""
        p=self.p
        H=p.full(a.h)
        mass=diags(np.repeat(p.mass,3))
        v0=np.random.default_rng(seed).normal(size=x.size)
        w,v=eigsh(H,M=mass,sigma=-.125,which='LM',k=12,v0=v0,tol=2.e-11)
        r=H@v-(mass@v)*w
        # 先消除六个刚体自由度，再对无附加对角项的原二阶导直接作正定分解。
        ok=1
        try:
            cholesky_banded(restrict(p,a,pins(x)),lower=True,check_finite=False)
        except np.linalg.LinAlgError:ok=0
        return w,v,float(abs(r).max()),ok


def sample(x):
    w=Well(copy_angle('C','detail'))
    d=load('anglefield-'+x+'-'+('detail' if x=='C' else 'offset'))
    a=w.eval(d.X[-1])
    print(x,'初值',w.angles(a),'能量差',a.U-d.M[-1,1])
    Y,b,it=w.newton(d.X[-1],True)
    print('末值',w.angles(b),align(w.p,Y,d.X[-1]))
    spectrum,modes,r,ok=w.eigen(Y,b)
    print('谱',spectrum,'余量',r,'正定',ok)
    np.savez('well-'+x,Y=Y,e=spectrum,v=modes)


if __name__=='__main__':
    for x in 'CD':sample(x)
