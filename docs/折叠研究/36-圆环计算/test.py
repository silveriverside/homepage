"""检验角和长度、梯度、离散功、刚体对称、全矩阵模态与接触方程。"""
from workstep import *
from seam import Seam
from modes import Orbit


def test_fold():
    err=np.zeros(3)
    for split in ['forward','back','radial','check']:
        for n in [24,40,88]:
            p=Ring(n,6,w=.08,gap=75.,split=split)
            e=p.T[:,[0,1,2,0]]
            lengths=lambda x:norm(np.diff(x[e],axis=1))
            init=lengths(p.x)
            for q in np.deg2rad([0.,27.,54.,-68.]):
                x=p.cone(q)
                z=p.elastic(x,p.drive(q),False)
                diff=np.abs(lengths(x)/init-1.)
                err=np.maximum(err,[diff.max(),abs(z.J-1.).max(),np.max(abs(z.q[p.crease]-q))])
    need(max(err)<2.e-12,'圆锥解析对照')
    print('开口圆锥 48 组，边、面积比与弧度最大差',err)


def test_derivatives():
    rng=np.random.default_rng(579)
    peak=np.zeros(4)
    for j in range(96):
        p=Ring(n=24,nr=4,S=2.5e5 if j%3 else 0.,gap=None if j%2 else 10.,
               split=['forward','back','radial','check'][j%4])
        d=p.drive(.54)
        x=p.x+rng.normal(size=p.x.shape)*.003
        old=np.zeros((len(p.H),3))
        old[p.crease,0]=4*p.Lc
        old[p.crease,1]=.32
        old[p.crease,2]=.22
        a=p.elastic(x,d,memory=old)
        v=rng.normal(size=x.shape)
        eps=1.e-7
        lo=p.elastic(x-v*eps,d,False,old)
        hi=p.elastic(x+v*eps,d,False,old)
        h=p.full(a.h)@v.ravel()
        test=(hi.g-lo.g).ravel()/(2*eps)
        err=abs(dot(a.g,v)-(hi.U-lo.U)/(2*eps))/(norm(a.g.ravel())+1.e-30)
        fscale=norm(a.g.ravel())+1.e-30
        row=[err,norm(test-h)/norm(h),norm(a.g.sum(0))/fscale,norm(np.cross(x,a.g).sum(0))/fscale]
        peak=np.maximum(peak,row)
    need(max(peak)<2.e-7,'导数')
    print('96 组梯度、切线、内力与力矩最大相对差',peak)


def test_work():
    rng=np.random.default_rng(1005)
    peak=np.zeros(4)
    for j in range(64):
        p=Ring(n=32,nr=4,S=2.e5 if j%2 else 0.,gap=None if j%3 else 41.,split='check')
        a=p.x+rng.normal(size=p.x.shape)*.002
        b=a+rng.normal(size=p.x.shape)*.003
        f0=p.drive(.5,8.)
        f1=p.drive(.65,4.)
        mem=np.zeros((len(p.H),3))
        mem[p.crease,0]=p.Lc*5.
        mem[p.crease,2]=.069
        old=p.elastic(a,f0,False)
        mem[p.crease,1]=old.q[p.crease]+rng.uniform(-.068,.068,len(p.crease))
        z0=p.elastic(a,f0,False,mem)
        z1=p.elastic(b,f1,False,mem)
        x=.5*(a+b)
        s=p.elastic(x,f1,False,mem,(b-a,b,z0.q,f0[0],f0[1]))
        # Simpson 三点积分，角度和刚度分段线性。对三次以下多项式精确。
        W=0.
        for t,m in [(0.,1.),(.5,4.),(1.,1.)]:
            k=f0[0]+t*(f1[0]-f0[0])
            q=z0.q-f0[1]+t*(z1.q-z0.q-f1[1]+f0[1])
            W+=m/6*np.sum(.5*(f1[0]-f0[0])*q*q-k*q*(f1[1]-f0[1]))
        err=abs(dot(s.g,b-a)+W+z0.U-z1.U)/(z1.U+z0.U)
        scale=norm(s.g.ravel())
        peak=np.maximum(peak,[err,norm(s.g.sum(0))/scale,norm(np.cross(x,s.g).sum(0))/scale,
                              max(abs(z1.q-s.q))])
    print('64 组离散功、内力与力矩相对差及弧度差',peak)
    need(max(peak)<2.e-10,'离散功')

def test_modes():
    peak=0.
    n=0
    for split in ['forward','back','radial','check']:
        p=Ring(48,4,S=3.e5,split=split)
        r=Orbit(p)
        y=None
        for w in (0.,.09,.22,.36):
            a=r.equilibrium(w,y)
            y=a.y
            H=p.full(a.shell.h)
            m=r.spectrum(a)
            for k in m.k:
                V=max([r.lift(m,k,t) for t in (0.,np.pi/2)],key=lambda x:norm(x.ravel()))
                residual=(H@V.ravel()).reshape(-1,3)-m.first[k]*p.moment*V
                peak=max(peak,abs(residual).max())
                n+=1
    print('分块与全矩阵',n,'组，最大分量残差',peak)
    need(peak<3.e-6,'模态校验')


def test_contact():
    rng=np.random.default_rng(442)
    p=Ring(44,4,gap=6.,split='check')
    c=Seam(p)
    def pose(gap):
        s=np.sin(p.step/2.)/np.sin((TAU-gap)/p.n*.5)
        return p.cone(2*np.arcsin(np.sqrt(1.-s*s)/np.cos(.5*p.step)))
    x=pose(.0029)
    c.begin(x)
    need(not c.continuous(x,pose(-.0029)),'未拦截穿越')
    need(c.continuous(x,pose(.003)),'误拦截分离')
    a=p.elastic(x,p.drive())
    c.update(a,x)
    need(a.active>0,'接触窗口未激活')
    H=p.full(a.h).toarray()[p.dp][:,p.dp]
    diag=1.e8*p.mass3
    a.h[:,0]+=diag
    for i,j in enumerate(a.pairs):
        d=(3*p.rank[j[1:]][:,None]+np.arange(3)).ravel()
        H[np.ix_(d,d)]+=a.by[i,1]*np.outer(a.by[i,2:],a.by[i,2:])
    b=rng.normal(size=len(diag))
    y,extra=c.solve(a.h.T,b,diag,a)
    err=max(abs((H@y)+(1.+extra)*diag*y-b))
    print('接触',a.active,'组，分块消元与完整残差',err)
    need(err<2.e-8,'线性方程')


if __name__=='__main__':
    test_fold()
    test_derivatives()
    test_work()
    test_modes()
    test_contact()
