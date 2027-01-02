"""核对功、塑性角、动量、高度读数与自适应重试。"""
from viscosity import *
from events import rim,peaks


def energy_columns(d):
    m=d.M
    work=d.W.sum(axis=1)
    loss=m[:,9]+m[:,16]
    if m.shape[1]>=19:loss=loss+m[:,17]+m[:,18]
    energy=m[:,1]+m[:,2]
    delta=np.r_[0.,np.diff(energy)]
    need(abs(work-loss-delta-m[:,10]).max()<2.e-10,'功差列不一致')
    return np.sum(abs(work-loss-delta))


def inspect(d):
    plan=rebuild_plan(d)
    p=plan.P
    t=d.M[:,0]
    # 用保存的节点位移重新递推出所有速度。与文件尾速度和记录的动能比较。
    V=d.V0
    kerr=0.
    drive=plan.drive(0.)[0]
    mass=d.X[0].T@p.mass
    tr=0.
    werr=0.
    v0=np.linalg.norm(p.mass@d.V0)
    for j in range(1,len(t)):
        dt=t[j]-t[j-1]
        V=(2./dt)*(d.X[j]-d.X[j-1])-V
        kerr=max(kerr,abs(.5*dot(V,p.moment*V)-d.M[j,2]))
        mass1=d.X[j].T@p.mass
        tr=max(tr,norm(mass1-mass))
        nxt=plan.drive(t[j])[0]
        # 两点高斯积分。在两个点分别读工具刚度、工具角和实际折角。
        inc=np.zeros_like(d.C[0])
        def take(spec):
            return (z[p.ridges] for z in spec)
        c0,b0=take(drive)
        c1,b1=take(nxt)
        for u in (.5-.5/np.sqrt(3.),.5+.5/np.sqrt(3.)):
            c=c0+u*(c1-c0)
            beta=b0+u*(b1-b0)
            angle=(1.-u)*d.C[j-1]+u*d.C[j]
            inc+=.25*(c1-c0)*(angle-beta)**2-.5*c*(angle-beta)*(b1-b0)
        werr=max(werr,abs(inc.sum(axis=1)-d.W[j]).max())
        drive=nxt
    perr=np.max(abs(d.P[1:]-(d.C[1:]-np.clip(d.C[1:]-d.P[:-1],-np.deg2rad(plan.limit),np.deg2rad(plan.limit)))))
    diss=plan.keep*np.deg2rad(plan.limit)*(np.abs(np.diff(d.P,axis=0))@np.ones(p.n))
    loss=diss@p.Lc.reshape(plan.nf,p.n)[:,0]
    err=abs(loss-d.M[1:,16]).max()
    assert p.gap is None and plan.order==3 and plan.keep>0.
    need(np.max(abs(d.V-V))<2.e-8 and kerr<2.e-8)
    need(perr<2.e-13 and err<3.e-12 and werr<1.e-12)
    need(tr<1.e-6 and v0<1.e-10,'平移动量异常')
    return [kerr,perr,werr,err,float(tr),energy_columns(d)]


def label():
    for method in ('add','park','pass','pulse'):
        p=Plan(method=method)
        b,k=p.actuator(0.)
        need(not b.any())
        b,k=p.actuator(p.end)
        need(not k.any())
        if method in ('add','park','pulse'):
            b,k=p.actuator(p.off)
            need(np.allclose(b,p.goal) and np.allclose(k,p.stiff))
    # 无初速度与载荷时应保持平面。
    a=Plan(n=16,h=1,tau_s=.0003,tau_b=.0003,amp=0.,method='free')
    a.N=5
    z=run(a)
    need(abs(z.X-a.P.x).max()<1.e-12)
    # 改变每道角的正负，初速一起反号，相同平纸应关于初始平面镜像。
    a=Plan(n=32,h=1,tau_s=.0003,tau_b=.0003,seq='inner')
    a.N=85
    b=Plan(**dict(a.args,down=-1,amp=-a.amp))
    b.N=a.N
    left,right=run(a),run(b)
    err=abs(left.X*np.array([1.,1.,-1.])-right.X).max()
    print('镜面对称',err)
    need(err<1.e-9)
    print('镜像左侧',inspect(left))
    # 强制细分的结果必须与从头走同一批小步一致。
    class Split(Viscous):
        def step(self,*args,**kwargs):
            result=super().step(*args,**kwargs)
            if self.dt>.005:raise ArithmeticError('试验中丢弃这个候选')
            return result
    q=Plan(n=24,h=1,seq='inner',step=.0075)
    q.N=36
    a=run(q,method=Split)
    q=Plan(n=24,h=1,seq='inner',step=.00375,tangent=True)
    q.N=72
    b=run(q)
    e1=abs(a.X-b.X).max()
    e2=abs(a.P-b.P).max()
    print('回退重试',e1,e2)
    need(max(e1,e2)<1.e-9)


if __name__=='__main__':
    if len(sys.argv)==1:label()
    for src in sys.argv[1:]:
        print(src,inspect(load(src)))
