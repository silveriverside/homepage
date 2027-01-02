"""同心折痕。用第 36 轮的薄壳与离散功方程，允许每圈有独立工具和不同加载时间。"""
import sys
from pathlib import Path
# 复算脚本与素材运行目录分开。网页只读本素材的路径文件。
base=Path(__file__).resolve().parent
if (base.parent/'36-圆环计算').is_dir():
    # pack 在第 36 轮和第 34 轮都存在。使用第 36 轮的量化格式，只从后者借用面间检测。
    sys.path[:0]=[str(base),str(base.parent/'36-圆环计算'),str(base.parents[2]/'assets'/'44-ruffled-rim')]
from workstep import *


class Plan:
    def __init__(self,method='add',seq='inner',n=72,h=2,nf=6,S=3.e5,D=1.,w=1/3,
                 split='check',peak=64.,run=.45,hold=1.2,release=.60,rest=2.40,
                 step=.0075,drag=3.,stiff=8.,keep=2.,limit=14.,
                 seed=765,amp=.02,pattern='family',down=1,order=3,phase=0.,
                 source=None,peaks=None,spacing=None,gap=None,tau_s=0.,tau_b=0.,tangent=False):
        self.args=locals().copy()
        del self.args['self']
        self.__dict__.update(self.args)
        need(method in ('add','park','pass','pulse','free'),'未知动作')
        need(h>=1 and nf>=1)
        need(step>0 and run>0 and release>0)
        need(order in (1,2,3))
        need(hold>=0 and rest>=0 and abs(down)==1)
        self.nr=(nf+1)*h
        self.fold=np.arange(1,nf+1,dtype=int)*h
        knots=np.linspace(1.-w,1.+w,nf+2) if spacing is None else np.array(spacing,float)
        need(len(knots)==nf+2 and np.all(np.diff(knots)>0.) and knots[0]>0.)
        self.r=np.interp(np.arange(self.nr+1)/h,np.arange(len(knots)),knots)
        self.sgn=down*(-1.)**np.arange(nf)
        self.goal=np.deg2rad(np.array(peaks if peaks is not None else [peak]*nf))*self.sgn
        self.ramp=nf*run
        self.off=self.ramp+hold
        self.free=self.off+release
        self.end=self.free+rest
        if seq=='inner':rank=np.arange(nf)
        elif seq=='outer':rank=np.arange(nf)[::-1]
        elif seq in ('all','late','early'):rank=np.zeros(nf)
        else:
            rank=np.array([int(t)-1 for t in seq])
            need(sorted(rank)==list(range(nf)))
            rank=np.argsort(rank)
        self.start=rank*run
        if seq=='late':self.start+=(nf-1)*run
        self.duration=self.ramp if seq=='all' else run
        self.stop=self.start+self.duration
        if method=='pass':
            # 各圈脱开与下一圈的接入重叠，末圈的脱开在 ramp + release。
            self.off=self.ramp
            self.free=self.off+release
            self.end=self.free+rest+hold
        self.N=round(self.end/step)
        need(abs(self.N*step-self.end)<1.e-8,'末端须落在时间网格上')
        self.P=Ring(n,2*nf,w,gap,split,S=S,D=D,radii=self.r,folds=self.fold)
        self.id=np.repeat(np.arange(nf),n)

    def actuator(self,t):
        def f(v):
            x=np.clip(v,0.,1.)
            return x*x*(3.-2.*x)
        u=(t-self.start)/self.duration
        gain=f(4.*u)
        b=f(u)*self.goal
        if self.method=='park':gain=np.ones(self.nf)
        if self.method=='pass':
            gain*=1.-f((t-self.stop)/self.release)
        elif self.method=='pulse':
            gain=1.-f((t-self.stop)/self.release)
            gain=1.-(1.-gain*f(4.*u))*(1.-f((t-self.ramp)/(.5*self.hold)))
            gain*=1.-f((t-self.off)/self.release)
        elif self.method=='free':
            gain*=0.
        else:
            gain*=1.-f((t-self.off)/self.release)
        return b,self.stiff*gain

    def drive(self,t):
        b,k=self.actuator(t)
        return self.P.drive(b[:,None],k[:,None]),0.

    def nearest(self,t):
        return round(t/self.step)


def relative_work(p,last,now,q0,q1):
    """折角、外加工具的目标和刚度在每个子步内线性变化，分别积工具对六圈做的功。"""
    I=p.crease
    k0,b0=last[0][I],last[1][I]
    k1,b1=now[0][I],now[1][I]
    d0=q0-b0
    d1=q1-b1
    dk=(k1-k0)*(d0*d0+d0*d1+d1*d1)
    db=(b1-b0)*((2*k0+k1)*d0+(k0+2*k1)*d1)
    return ((dk-db)/6.).reshape(-1,p.n).sum(1)


def init_state(setup):
    p=setup.P
    return p.x.copy(),guess_velocity(p,setup.pattern,setup.amp,setup.phase,setup.seed),np.zeros(len(p.crease))


def energy(p,a,v):
    return a.U-a.E[3],.5*dot(v,p.moment*v)


def modes(p,X):
    """每道折痕各自去掉平移和最佳拟合平面，保留二至八阶复系数。"""
    v=X[:,p.center.T,:]
    v=v-v.mean(axis=2,keepdims=True)
    m=np.swapaxes(v,2,3)@v
    n=np.linalg.eigh(m)[1][:,:,:,0]
    n*=np.where(n[:,:,2:]<0.,-1.,1.)
    z=inner(v,n[:,:,None,:])
    return np.ptp(z,axis=2),np.fft.rfft(z,axis=2)[:,:,2:9]*(2./p.n)

def run(plan,name=None,initial=None,verbose=0,method=None,subdiv=6,clip=.16):
    p=plan.P
    dg=plan.order==3
    if plan.tau_s or plan.tau_b or plan.tangent:
        from viscosity import Viscous
        need(dg and plan.tau_s>=0 and plan.tau_b>=0,'黏性只用于离散功方程')
        method=Viscous
    step=((method or WorkStepper) if dg else Stepper)(p,plan.step,plan.drag,plan.keep,plan.limit)
    step.tau_s=plan.tau_s
    step.tau_b=plan.tau_b
    x,v,plast=init_state(plan) if initial is None else initial
    x,v,plast=(np.ascontiguousarray(a) for a in (x,v,plast))
    v0=v
    step.mem[p.crease,1]=plast
    start=time.perf_counter()
    last,drag0=plan.drive(0.)
    obs=p.elastic(x,last,False,step.mem)
    q=obs.q[p.crease]
    E,K=energy(p,obs,v)
    xp=[x]
    cp=[q]
    pp=[plast]
    records=[[0.,E,K,obs.J.min(),obs.J.max(),0.,0,0,0.,0.,0.,0,0.,*obs.E,0.,0.,0.]]
    W=[np.zeros(plan.nf)]
    first=0.
    rejected=[]
    prev=None
    # 时间不均匀。map 记录落在原始等距时标上的下标。
    ix=[0]
    def trial(t,depth):
        nonlocal x,v,E,K,last,first,q,prev
        dt=t-first
        target,force=plan.drive(t)
        step.dt=dt
        step.previous_drive=last
        step.previous_f=drag0
        can_divide=dg and depth<subdiv
        if dg:snapshot=step.mem[p.crease,1].copy()
        try:
            y,u,a,h=step.step(x,v,target,force,prev)
            rad=np.max(abs(a.q[p.crease]-q))
            if dg:
                need(rad<=clip,'铰链变化过快')
                need(a.J.min()>.5 and a.J.max()<1.5,'面积变化过大')
            H,T=energy(p,a,u)
            work=relative_work(p,last,target,q,a.q[p.crease])
            drag=plan.drag*dot(y-x,p.moment*(y-x))/dt
            vs,vb,vc=(getattr(h,k,0.) for k in ('sheet','bending','crease'))
            error=work.sum()-(H-E)-(T-K)-a.E[3]-drag-vs-vb
            need(np.isfinite(error),'能量异常')
            if dg:need(abs(error)<2.e-8,'子步能量超出容限')
        except (ArithmeticError,ValueError,np.linalg.LinAlgError) as exc:
            if not can_divide:raise
            step.mem[p.crease,1]=snapshot
            rejected.append([round(first,10),depth,str(exc)[:85]])
            trial(.5*(t+first),depth+1)
            trial(t,depth+1)
            return
        if plan.order==2:prev=(x,v)
        x,v=y,u
        q=a.q[p.crease]
        first=t
        E,K=H,T
        last=target
        xp.append(x)
        cp.append(q)
        pp.append(step.mem[p.crease,1])
        records.append([t,E,K,a.J.min(),a.J.max(),h.res,h.iter,h.tries,h.shift,drag,error,depth,rad,*a.E,vs,vb,vc])
        W.append(work)
    for j in range(1,plan.N+1):
        trial(j*plan.step,0)
        ix.append(len(xp)-1)
        if verbose and j%verbose==0:
            print(name,round(first,5),'步数',ix[-1],'回退',len(rejected),'角',np.rad2deg(q.reshape(-1,p.n)).mean(1).round(1),
                '时长',round(time.perf_counter()-start,1),flush=True)
    X=np.array(xp)
    C=np.array(cp).reshape(-1,plan.nf,p.n)
    P=np.array(pp).reshape(C.shape)
    M=np.array(records)
    R,F=modes(p,X)
    angles=np.rad2deg(C.mean(axis=2))*plan.sgn
    W=np.array(W)
    rest=np.rad2deg(P.mean(axis=2))*plan.sgn
    labels=['t','U','K','Jmin','Jmax','res','iter','tries','shift','drag','defect','level','delta','stretch','bend','memory','loss','sheet_rate','bend_rate','crease_rate']
    out=Bag(X=X,C=C,P=P,A=angles,B=rest,M=M,W=W,R=R,F=F,index=np.array(ix),
            V0=v0,V=v,failures=json.dumps(rejected,ensure_ascii=False),labels=json.dumps(labels),meta=json.dumps(plan.args))
    if name:np.savez(name,**vars(out))
    print(name or '试算',ix[-1],len(rejected),round(time.perf_counter()-start,2),
          '秒。末态',2+abs(F[-1]).argmax(axis=1),R[-1,[0,-1]].round(4),
          angles[-1].round(1),'功与差',round(W.sum(),5),float(abs(M[:,10]).sum()),flush=True)
    return out


def load(name,need_X=True):
    with np.load(Path(name).with_suffix('.npz') if not str(name).endswith('.npz') else name) as z:
        return Bag(**{k:z[k] for k in z.files if need_X or k not in ('X','C','P','V','V0')})


def rebuild_plan(d):
    return Plan(**json.loads(str(d.meta)))
