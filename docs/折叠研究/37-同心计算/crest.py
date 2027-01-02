"""四向记忆的起伏方向。用同一初速度场，在另一套网格上独立找平衡和演化。"""
from impulse import *
from adapt import transfer
from events import rim


@lru_cache(maxsize=1)
def initial_phase():
    y0,y1,w,speed=start_at('A',.8)
    # 从未投影的垂直速度还原相位。它的刚体分量极小，仍从原模态读取。
    _,modes,_,_=w.eigen(y0,w.eval(y0))
    b=np.fft.rfft(modes[:,6].reshape(y0.shape)[w.p.indices[:,-1],2])[2]
    return float(np.angle(b if b.imag>=0. else -b))


def vertical(p,x,phase):
    v=np.zeros_like(x)
    v[:,2]=np.repeat(np.cos(2*p.a+phase),p.m)
    t=pose(x)
    g=t.T*np.repeat(p.mass,3)[None,:]
    u=v.ravel()-t@np.linalg.solve(g@t,g@v.ravel())
    need(np.max(abs(g@u))<2.e-11)
    u=u.reshape(x.shape)
    return u/np.sqrt(dot(u,p.moment*u)/p.mass.sum())


@lru_cache(maxsize=3)
def prepare(n,h,method='box',split='check',t=.8):
    y0,y1,w0,_=start_at('A',t)
    s=baseplan()
    plan=Plan(**dict(s.args,n=n,h=h,split=split))
    p=plan.P
    src,mem=transfer(s.P,p,y0,fields('A',t),method)
    need(n%8==0)
    need(abs(mem-np.roll(mem,n//4,axis=1)).max()<5.e-12)
    w=Well(mem,plan)
    x,e,it=w.newton(src)
    other=rename(p,x,n//4)
    for y in [x,other]:
        a=w.eval(np.ascontiguousarray(y))
        need(abs(a.g).max()<1.e-8)
        cholesky_banded(restrict(p,a,pins(y)),lower=True,check_finite=False)
    gap=np.rad2deg(np.max(abs(e.q[p.crease]-mem.ravel())))
    print('网格',n,h,method,split,t,'余力',np.max(abs(e.g)),'超前角',gap,'相距',align(p,x,other)[0],flush=True)
    return w,x,other,mem,gap


def ok_name(n,h,mag,step,method,split,t,length,phase):
    return 'crest-'+str(n)+'-'+str(h)+'-'+method+'-'+split+('-%.0f-%.0f-%.0f-%.0f-'%(round(100*t),round(1.e6*mag),round(1.e7*step),round(1000*length)))+('p' if phase is None else str(round(phase*1000)))


def experiment(n,h,mag,step=.0075,method='box',split='check',t=.8,length=5.4,phase=None):
    name=ok_name(n,h,mag,step,method,split,t,length,phase)
    w,x,other,m,gap=prepare(n,h,method,split,t)
    p=w.p
    f=initial_phase() if phase is None else phase
    v=vertical(p,x,f)*mag
    need(gap<14.-1.e-6,'初始状态已触发屈服')
    plan=Plan(**dict(w.plan.args,method='free',seq='all',peak=0.,hold=0.,rest=length-3.3,
        amp=0.,source=['fourway',mag,method,t,phase],step=step))
    if Path(name+'.npz').is_file():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        d=run(plan,name,initial=(x.copy(),v.copy(),m.ravel().copy()),verbose=720)
    check_one(name,plan,d)
    need(np.max(abs(d.X[0]-x))<1.e-8 and abs(d.V0-v).max()<1.e-8)
    need(abs(d.W).max()==0. and abs(d.P[0]-m).max()<1.e-10)
    need(abs(d.M[0,2]-.5*p.mass.sum()*mag**2)<1.e-10)
    r0,r1=[align(p,d.X[-1],y)[0] for y in [x,other]]
    dz=np.rad2deg(abs(d.P-d.P[0]).max())
    z=np.rad2deg(abs(d.C-d.P).max())
    _,b=rim(d,p)
    phi=-.5*np.rad2deg(np.unwrap(np.angle(b[:,2]/b[0,2])))
    print('判别',name,'峰 %.3f° 至 %.3f° 峰值 %.4f 动能 %.3g 起 %.6f 转 %.6f 角差 %.4f 记忆变化 %.5g'%(
       min(phi),max(phi),phi[-1],d.M[-1,2],r0,r1,z,dz),flush=True)
    return name,d,phi


def series(choice):
    if choice=='refine':
        for n,h in [(96,2),(144,3),(144,4),(192,4)]:
            for v in [.7,.4]:yield (n,h,v)
    if choice=='size':
        for v in [.2,.35,.45,.5,.55,.6,.65,-.7]:yield (72,2,v)
    if choice=='time':
        for step in [.00375,.001875]:
            for v in [.7,.4]:yield (72,2,v,step)
    if choice=='test':
        for n,h in [(72,2),(96,2),(96,3),(144,3),(144,4),(192,4),(216,6)]:
            prepare(n,h)
    if choice=='clean':
        for v in [.7,.4]:yield (72,2,v)


if __name__=='__main__':
    for key in sys.argv[1:] or ['test']:
        for job in series(key):experiment(*job)
