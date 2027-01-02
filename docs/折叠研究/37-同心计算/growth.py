"""独立预测起步的指数增长率。使用鞍点的切线、质量及三种速度阻尼，不取动画拟合参数。"""
from fork import *
from viscosity import full_band
from scipy.sparse import bmat,diags,csr_matrix


def rates():
    w,*_=prepare(72,2)
    p=w.p
    with np.load(base()+'.npz') as dat:
        x=dat['X'].copy(order='C')
        v=dat['V'].copy().ravel()
    z=w.eval(x)
    K=p.full(z.h)
    m=np.repeat(p.mass,3)
    M=diags(m,format='csr')
    cfg=rebuild_plan(load(branch_name(.001)))
    def raw(k):return p.elastic(x,(k,z.q.copy()),True).h
    b=raw(p.k0)-raw(np.zeros_like(p.k0))
    # 相同角度、相同位置消去面内与铰链预应力。只留下角雅可比的加权乘积。
    H=p.full(b)*cfg.tau_b
    Y=np.zeros_like(x)
    S,_=full_band(p,np.zeros_like(b),x,Y,cfg.tau_s,Y.copy())
    D=p.full(S[2*(p.band-1):].T.copy())
    rng=np.random.default_rng(1990)
    for direction in [v,rng.normal(size=v.shape)]:
        u=direction/abs(direction).max()
        U=u.reshape(x.shape).copy(order='C')
        d=np.zeros_like(U)
        _,loss=full_band(p,np.zeros_like(b),x,U,cfg.tau_s,d)
        need(abs(loss-(u@(D@u)))<1e-7)
        need(abs(d.ravel()-D@u).max()<1e-9)
        h=1.e-8
        dq=(w.eval(x+h*U,False).q-w.eval(x-h*U,False).q)/(2*h)
        err=abs(dq@(p.k0*dq)*cfg.tau_b-u@(H@u))
        need(err<2.e-7*max(1.,u@(H@u)))
    C=H+D+M*cfg.drag
    lam=v@(K@v)
    s0=.5*(np.sqrt(cfg.drag**2-4.*lam)-cfg.drag)
    s=s0
    u=v.copy()
    for j in range(8):
        T=K+C*s+M*s**2
        g=T@u
        r=abs(g).max()
        if r<1.e-9:break
        mat=bmat([[T,csr_matrix(((C+M*(2.*s))@u)[:,None])],[csr_matrix((m*u)[None,:]),None]],format='csr')
        a=spsolve(mat,np.r_[-g,.5*(1.-u@(M@u))])
        s+=a[-1]
        u+=a[:-1]
    need(s>0. and r<1.e-9 and abs(u@(M@u)-1.)<1.e-9 and abs(v@(M@u))>.999)
    sigma=2.*np.arctanh(.5*cfg.step*s)/cfg.step
    delay=np.log(10.)/sigma
    row=[lam,s0,s,sigma,delay,r,v@(M@u),u@(H@u),u@(D@u),cfg.drag,j]
    print('线性化',np.round(row,9),flush=True)
    write('鞍点增长','势能负特征值 只含外阻尼的增长率 连续增长率 离散等效增长率 十倍提前预测 最大余量 质量内积 弯曲阻尼投影 面内阻尼投影 环境阻尼 牛顿迭代', [row])
    return delay


def compare():
    delay=rates()
    limits=[.5,1.,2.,5.,10.,20.,30.,35.,40.,45.]
    rows=[]
    for side in [-1.,1.]:
        times=[]
        for speed in [.001,.01]:
            d=load(branch_name(speed*side))
            plan=rebuild_plan(d)
            ang=fields_of(d,plan.P)[1]*side
            it=np.argmax(ang)
            need(np.all(np.diff(ang[:it+1])>0.))
            times.append(np.interp(limits,ang[:it+1],d.M[:it+1,0]))
        a,b=times
        for target,t0,t1 in zip(limits,a,b):
            rows.append([side,target,t0,t1,t0-t1,delay,t0-t1-delay])
        print('十倍提前',side,(a-b).round(7),flush=True)
    write('十倍提前','方向 距起点转角 千分之一时刻 百分之一时刻 两者时差 线性预测 实际减预测',rows)


if __name__=='__main__':compare()
