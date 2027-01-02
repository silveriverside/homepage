"""将面内离散力对段末坐标的微分和中心差分逐列比较。"""
from viscosity import *

def verify():
    rng=np.random.default_rng(612)
    for n,h,rate in ((8,1,0.),(8,1,.2),(16,2,.042),(48,1,.1),(72,2,1.)):
        p=Plan(n=n,h=h).P
        a=np.ascontiguousarray(p.x+rng.standard_normal(p.x.shape)*.0008)
        b=np.ascontiguousarray(p.x+rng.standard_normal(p.x.shape)*.0008)
        spec=p.drive()
        spec[0][:]=0.
        q=p.elastic(a,spec,False).q
        def g(t,d2=False):
            dx=t-a
            return p.elastic(a+.5*dx,spec,d2,None,(dx,t,q,*spec))
        k=p.band-1
        hess=g(b,True).h*.5
        vals=g(b)
        band,loss=full_band(p,hess,.5*(a+b),b-a,rate,vals.g)
        xtra=vals.g-g(b).g
        assert abs(dot(b-a,xtra)-loss)<2.e-9*max(loss,1.e-10) and loss>=0.
        from scipy.sparse import diags
        size=p.N*3
        m=diags([band[k*2+j,max(0,-j):size-max(j,0)] for j in range(-k,k+1)],-np.arange(-k,k+1),shape=(size,size),format='csr')
        def raw(t):
            v=g(t)
            full_band(p,hess,.5*(a+t),t-a,rate,v.g)
            return v.g[p.perm].ravel()
        err=[]
        st=2.e-7
        for j in range(size if n==8 else 12):
            v=(np.eye(size)[j].reshape(p.x.shape) if n==8 else rng.normal(size=p.x.shape))
            grad=(raw(b+st*v)-raw(b-st*v))/(2*st)
            assert np.isfinite(grad).all()
            diff=m@v[p.perm].ravel()-grad
            err.append(np.max(abs(diff))/np.max(abs(grad)))
        print(n,h,max(err),'非对称项上界',abs(m-m.T).max())
        assert max(err)<3.e-7
def hinge():
    rng=np.random.default_rng(207)
    for w in [0.,.1,2.,9.]:
        k0,k1,b0,b1,a,b=rng.normal(size=(6,500))
        k0=np.maximum(k0,0.)
        k1=np.maximum(k1,0.)
        weight=w*rng.random(500)
        first,last=viscous((k0,b0),(k1,b1),a,weight)
        def moment(u,v):
            r,beta=u
            s,phi=v
            return ((2*r+s)*(a-beta)+(r+2*s)*(b-phi))/6.
        diff=moment(first,last)-moment((k0,b0),(k1,b1))-.5*weight*(b-a)
        print('转角速率项',w,abs(diff).max())
        need(abs(diff).max()<1.e-13)
    plan=Plan(n=32,h=1,seq='inner',tau_s=.0003,tau_b=.0003)
    plan.N=32
    r=run(plan)
    print('开头32步的绝对功差',abs(r.M[:,10]).sum(),'回退',r.failures[:70])
    need(abs(r.M[:,10]).sum()<5.e-9)
if __name__=='__main__':
    verify()
    hinge()
