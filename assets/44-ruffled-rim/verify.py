"""独立检查梯度与刚体不变性。需要先编译并指定两个本地库。"""
import numpy as np
from sheet import Sheet, kernel, ensure, plastic, elastic, normalize
from adjust import strip


def check():
    ensure(kernel is not None,"请先指定 FOLD_SHELL_LIB")
    rng=np.random.default_rng(8472)
    r,t,T=strip(4)
    n=len(t)
    x=np.column_stack([r*np.cos(t),r*np.sin(t),r*0.])
    q=Sheet(x,T)
    results=[]
    for j in range(24):
        q.param[:]=elastic if j%3==0 else plastic
        q.coef[:]=rng.uniform(0.,1.,q.coef.shape)
        q.load[:]=rng.normal(size=q.load.shape)*.16
        q.old[:]=rng.uniform(-.11,.11,q.old.shape)
        q.old[q.ids[:,3]<0,1]=0.
        q.cell[:,3]=3.45 if j%4 else 0.
        q.tool[:,:3]=normalize(rng.normal(size=x.shape))
        q.tool[:,3]=rng.uniform(0.,1.,n)
        y=x+rng.normal(size=x.shape)*(.021+.012*(j%4))
        y[:,1]*=1.17
        y[:8,0]*=.81
        E,g=q.evaluate(y)
        state=q.state.copy()
        terms=q.terms.copy()
        W,d=q.evaluate(y,python=True)
        a=abs(E-W)
        b=abs(g-d).max()
        c=abs(q.state-state).max()
        z=abs(q.terms-terms).max()
        ensure(np.all(terms>=0.), "出现负耗散或储能")
        v=rng.normal(size=x.shape)
        v/=np.linalg.norm(v)
        h=1.e-6
        fd=(q.evaluate(y+v*h)[0]-q.evaluate(y-v*h)[0])/(2.*h)
        f=abs(fd-g@v.ravel())
        q.coef.fill(0.)
        q.tool.fill(0.)
        A,grad=q.evaluate(y)
        R,_=np.linalg.qr(rng.normal(size=(3,3)))
        if np.linalg.det(R)<0:
            R[:,0]*=-1
        B,rot=q.evaluate(y@R+rng.normal(size=3))
        u=abs(A-B)+abs(rot.reshape(-1,3)-grad.reshape(-1,3)@R).max()
        results.append([a,b,c,z,f,u])
    err=np.max(results,axis=0)
    print("能量、梯度、记忆、分项、方向差分、刚体变换的最大绝对差")
    print(err)
    ensure(np.all(err < np.array([1.e-9]*4+[5.e-7,1.e-8])),"梯度核验失败")


if __name__=="__main__":
    check()
