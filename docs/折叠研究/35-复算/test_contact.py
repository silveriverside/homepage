"""独立验证接触核。逐项检查非负势、方向导数、平衡、刚体变换、局部穿越。"""
from support import Contact
from sheet import ensure,norm
from bounds import convex
from scipy.spatial.transform import Rotation
import numpy as np

def test(seed=714):
    rng=np.random.default_rng(seed)
    error=np.zeros(6)
    count=0
    for ty in [0,1]:
        c=Contact([[ty,0,1,2,3]],h=0.,width=1.8,K=.074)
        for k in range(256):
            x=rng.normal(size=(4,3))*.64
            if k==0 and ty:x=np.array([[0.,0.,0.],[1.,0.,0.],[-.1,0.,.25],[.9,0.,.25]])
            st,info,g=c.inspect(x)
            d=info[0,0]
            n=1+ty
            d1,_,_=convex(x[:n],x[n:])
            ensure(d>0.,"零距离")
            err=[abs(d-d1),abs(info[0,2:2+n].sum()-1.),abs(info[0,2+n:].sum()+1.),0.,0.,0.]
            ensure(st[0]>=0 and st[1]>=0,"非负")
            ensure(np.max(abs(g.sum(0)))<1.e-11 and np.max(abs(np.cross(x,g).sum(0)))<1.e-11,"线动量或角动量")
            y=np.zeros_like(x)
            f=c.add(x,y)
            ensure(abs(f-st[0])<1.e-12 and np.max(abs(y-g))<1.e-12,"剔除错误")
            R=Rotation.from_rotvec(rng.normal(size=3)).as_matrix()
            s2,_,g2=c.inspect(x@R+np.array([.4,-.25,.1]))
            err[3]=abs(st[0]-s2[0])
            if k>0:
                err[4]=np.max(abs(g2-g@R))/max(1.,np.max(abs(g)))
                r=rng.normal(size=x.shape)
                eps=min(d*.00001,1.e-6)
                q=(c.inspect(x+eps*r)[0][0]-c.inspect(x-eps*r)[0][0])/(2.*eps)
                err[5]=abs(q-(r*g).sum())/max(1.,abs(q),np.max(abs(g)))
            error=np.maximum(error,err)
            count+=1
    ensure(np.max(error[:4])<1.e-9 and error[4]<1.e-9 and error[5]<2.e-6,"接触力梯度或刚体变换")
    print(count,error)
    for ty in [0,1]:
        c=Contact([[ty,0,1,2,3]],h=.04,width=.04,K=.1)
        x=np.array([[0.,0.,.4],[-1.,-1.,0.],[1.,-1.,0.],[0.,1.,0.]]) if not ty else np.array([[-1.,0.,.4],[1.,0.,.4],[0.,-1.,0.],[0.,1.,0.]])
        y=x.copy()
        for z in [-.4,0.,.038,.0405,.05,.6]:
            y[:1+ty,2]=z
            ensure(c.safe(x,y)==(z>.04),"穿越边缘")
        y*=1.5
        for _ in range(100):
            y[:1+ty,2]=np.random.default_rng(_).uniform(-.1,.1)
            ensure(c.safe(x,y)==(y[0,2]>.04),"穿越")
    print("穿过与保持间隙的对照全部通过")


if __name__=="__main__":test()
