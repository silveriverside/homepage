"""独立核算接触对、接触势增量、外功、局部动量、塑性状态。"""
import numpy as np
from pathlib import Path
from transfer import Driver
from support import Contact
from bounds import convex
from dynamics import dt0,rho,drag,schedule
from audit import state_history
from sheet import norm,dot,ensure
from scipy.optimize import minimize


def recover(stencil,x):
    split=stencil[0]+1
    Q=x[stencil[1:]]
    d,u,v=convex(Q[:split],Q[split:])
    def weights(A,pt):
        w=np.linalg.lstsq(np.vstack([A.T,np.ones(len(A))]),np.r_[pt,1.],rcond=None)[0]
        ensure(w.min()>-1.e-8 and np.max(abs(w@A-pt))<1.e-10,"重心坐标")
        return w
    w=np.r_[weights(Q[:split],u),-weights(Q[split:],v)]
    return d,w,(u-v)/d


def check(path):
    d=np.load(path)
    R,X=d["R"],d["X"]
    F,H=d["F"],d["H"]
    h,delta,K=d["model"]
    s=int(d["steps"])
    ids=d["pairs"]
    c=Contact(ids,h,delta,K)
    r=int(d["route"])
    p=Driver(26,26).p
    T,q=p.T,p.sheet
    ensure(np.array_equal(p.flat,X[0]),"须用未修改的 26 圈片材")
    q.cell[:,3]=3.45
    dt=dt0/s
    mass=q.mass
    prev=np.zeros_like(X[0])
    cur=0.
    errors=[]
    logs=[]
    for j,(P,values) in enumerate(state_history(q,X)):
        if not j:continue
        k=j-1
        y=X[k];x=X[j]
        ensure(c.safe(y,x),"有未通过的活动接触")
        st,info,g=c.inspect(x)
        # 在全部接触对上独立以轴对齐的包围盒排除远点，再对近点枚举最近点支撑。
        Q=x[ids[:,1:]]
        free=np.ones(len(Q),bool)
        for typ in (0,1):
            m=ids[:,0]==typ
            a=Q[m,:1+typ]
            b=Q[m,1+typ:]
            dd=np.maximum(a.min(1)-b.max(1),b.min(1)-a.max(1))
            free[m]=np.any(dd>h+delta,axis=1)
        G=np.zeros_like(x)
        U=0.
        rf=0.
        active=0
        for i in np.flatnonzero(~free):
            dist,w,n=recover(ids[i],x)
            ensure(abs(dist-info[i,0])<3.e-10,"最近点偏差")
            v=(dist-h)/delta
            ensure(v>0,"间隙不足")
            if v>=1.:continue
            active+=1
            U+=K*delta**2*(-np.log(v))*(1.-v)**2
            f=K*delta*(1.-v)*((1.-v)/v-2.*np.log(v))
            rf+=f
            np.add.at(G,ids[i,1:],f*w[:,None]*n)
        ensure(int(H[k,7])==active,"接触对计数")
        dx=x-y
        vel=dx/dt
        z,w,n,ctrl=schedule(p,j/s,r)
        m=(.092+.28*np.clip((p.r-.84)/.16,0.,1.)**2*
                    (3.-2.*np.clip((p.r-.84)/.16,0.,1.))+.17*ctrl[5])
        tool=(m[:,None]*(z-x)+(1.-m)[:,None]*dot(n,z-x)[:,None]*n)*(mass*w)[:,None]
        q.evaluate(x,python=True)
        internal=-q.grad
        residual=(mass*rho)[:,None]*(vel-prev)/dt+(mass*drag)[:,None]*vel-internal-tool-G
        u=U+q.terms[0]+q.terms[2]+.5*rho*dot(mass,dot(vel,vel))
        damping=dt*drag*dot(mass,dot(vel,vel))
        numerical=.5*rho*dot(mass,dot(vel-prev,vel-prev))
        work=dot(tool,dx).sum()
        balance=work-(u-cur+q.terms[1]+q.terms[3]+damping+numerical)
        errors.append([abs(U-H[k,4]),abs(rf-H[k,5]),norm(G-F[k]).max(),np.max(abs(P-q.state[:,:2])),
                       abs(norm(residual).max()-R[k,2]),abs(work-R[k,3]),abs(balance-R[k,11]),
                       abs(dot(G,dx).sum()-H[k,-1])])
        logs.append([j/s,U,rf,active,st[2],work,balance,norm(residual).max()])
        cur=u
        prev=vel
        q.old[:]=P
    err=np.max(errors,axis=0)
    ensure(np.max(err)<5.e-9,"交叉核验"+str(err))
    print(path,'最大绝对偏差',np.round(err,16),'最小距离',H[:,6].min(),flush=True)
    return np.array(logs),err


if __name__=="__main__":
    import sys
    for pattern in sys.argv[1:]:
        for p in sorted(Path(".").glob(pattern)):
            logs,err=check(p)
            np.savez(p.with_name("audit-"+p.name),logs=logs,err=err)
