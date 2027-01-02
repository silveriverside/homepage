"""把中心多边形及外侧曲折做成一张有惯性、有弯曲和膜面刚度的自由薄片。"""
from pathlib import Path
import sys
base=Path(__file__).resolve().parent
if (base.parent/'37-同心计算').is_dir():
    sys.path[:0]=[str(base),str(base.parent/'37-同心计算'),str(base.parent/'36-圆环计算'),str(base.parents[2]/'assets'/'44-ruffled-rim')]
from viscosity import *
from review import measure
from linked import Linked
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import reverse_cuthill_mckee
from cone import Fan,Piece,outline


class Sheet(Ring):
    def __init__(self,piece,S=1.e5,D=1.,nu=.31,thick=2.,key='fold'):
        p=piece
        self.piece=p
        self.N=len(p.x)
        self.x=p.x.copy()
        self.target=p.y.copy()
        self.T=p.tri.copy()
        self.ref=make_ref(self.x,self.T)
        self.area=self.ref[:,0].copy()
        self.mass=np.bincount(self.T.ravel(),np.repeat(self.area/3.,3))
        need(min(self.mass)>0.)
        self.moment=self.mass[:,None]
        self.origin=self.mass@self.x/self.mass.sum()
        self.H,self.sides,self.boundary=hinges(self.T)
        need(np.array_equal(self.H,p.H[:,:4]))
        self.e=self.H[:,:2].copy()
        self.L=norm(self.x[self.e[:,0]]-self.x[self.e[:,1]])
        self.S=S
        self.D=D
        self.nu=nu
        self.mu=S/(2*(1+nu))
        self.lam=S*nu/(1-nu*nu)
        self.gap=None
        main=p.fold|p.core
        self.crease=np.flatnonzero(main)
        self.core=p.core[self.crease]
        self.Lc=self.L[self.crease]
        self.k0=np.ascontiguousarray(D*self.L**2/self.area[self.sides].sum(1))
        self.k0[self.crease]=thick*self.Lc
        self.r0=np.zeros(len(self.H))
        self.ridges=self.crease
        self.ranks()
        self.goal=p.angles()[self.crease]
        self.zero=self.drive(k=0.)
        sol=self.elastic(self.target,self.zero,False)
        need(abs(sol.q[self.crease]-self.goal).max()<1.e-8,'角度方向不合')
        need(max(abs(sol.J-1.))<3.e-8)
        self.sign=np.sign(self.goal)
        self.chain=np.linalg.norm(self.x[self.e[self.crease],:2].mean(axis=1),axis=1)

    def ranks(self):
        u=np.repeat(self.H,4,axis=1).ravel()
        v=np.tile(self.H,(1,4)).ravel()
        G=coo_matrix((np.ones_like(u),(u,v)),shape=(self.N,self.N)).tocsr()
        self.perm=reverse_cuthill_mckee(G,symmetric_mode=True)
        self.rank=np.argsort(self.perm).astype('i')
        self.band=int(3*np.ptp(self.rank[self.H],axis=1).max()+3)
        self.mass3=np.repeat(self.mass[self.perm],3)
        self.dp=(3*self.perm[:,None]+np.arange(3)).ravel()
        self.rev=np.argsort(self.dp)

    def report(self):
        a,b,c=self.x[self.T].transpose(1,0,2)
        ell=np.stack([norm(b-a),norm(c-b),norm(a-c)],axis=1)
        print('网格',self.N,len(self.T),len(self.crease),'带宽',self.band,'边长',ell.min(),ell.max(),
           '最差形状',np.min(self.area*4.*np.sqrt(3.)/(ell**2).sum(1)),'目标折角',np.rad2deg(abs(self.goal)).min(),np.rad2deg(abs(self.goal)).max(),flush=True)


def clamp(a):return np.clip(a,0.,1.)


def transit(a):
    z=clamp(a)
    return z*z*(3.-2.*z)


class Action:
    def __init__(self,p,step=.01,drag=7.,stiff=35.,peak=1.,keep=2.,limit=14.,tau=.0003,
              rise=1.2,hold=.45,out=.45,tail=1.5,seq='all',offset=.48):
        self.opts={k:v for k,v in locals().items() if k not in ('p','self')}
        self.__dict__.update(self.opts)
        self.p=p
        self.off=rise+hold
        self.free=self.off+out
        self.end=self.free+tail
        self.N=round(self.end/step)
        need(abs(self.N*step-self.end)<1.e-10)
        r=clamp((p.chain-p.chain.min())/np.ptp(p.chain))
        self.lag=np.zeros_like(r)
        if seq=='inner':self.lag=offset*r
        elif seq=='outer':self.lag=offset*(1.-r)
        elif seq=='core':self.lag=offset*(1.-p.core)
        elif seq!='all':raise ValueError(seq)
        self.ramp=self.rise-self.lag.max()
        need(self.ramp>0.)

    def apply(self,t):
        u=(t-self.lag)/self.ramp
        gain=transit(u*4.)*(1.-transit((t-self.off)/self.out))
        return self.p.drive(self.peak*self.p.goal*transit(u),self.stiff*gain)


def input_areas(p,last,now,q0,q1):
    I=p.crease
    k0,b0=last[0][I],last[1][I]
    k1,b1=now[0][I],now[1][I]
    d0=q0-b0
    d1=q1-b1
    dk=(k1-k0)*(d0*d0+d0*d1+d1*d1)
    db=(b1-b0)*((2*k0+k1)*d0+(k0+2*k1)*d1)
    return (dk-db)/6.


def runpiece(a,name=None,limit=None,verbose=100,solver=Viscous,compare=False):
    p=a.p
    integrator=solver(p,a.step,a.drag,a.keep,a.limit)
    integrator.compare=compare
    integrator.tau_s=a.tau
    integrator.tau_b=a.tau
    integrator.dtol=2.e-8
    x=p.x.copy()
    v=np.zeros_like(x)
    q=np.zeros_like(p.goal)
    y0=x
    E=K=first=0.
    last=a.apply(0.)
    X=[x];Q=[q];P=[q];W=[q]
    M=[[0.,0.,0.,1.,1.,0.,0,0.,0.,0.,0.,0.,0.,0.,0.,0.,0.]]
    start=time.perf_counter()
    fails=[]
    indices=[0]
    def advance(t,depth):
        nonlocal x,v,q,E,K,last,first
        step=integrator
        step.dt=dt=t-first
        step.previous_drive=last
        step.previous_f=0.
        now=a.apply(t)
        snapshot=step.mem[p.crease,1].copy()
        try:
            y,u,z,h=step.step(x,v,now,0.,None)
            phi=z.q[p.crease]
            need(max(abs(phi-q))<.15,'折角变化过大')
            need(z.J.min()>.5 and z.J.max()<1.5,'面积变化过大')
            U=z.U-z.E[3];T=.5*dot(u,p.moment*u)
            work=input_areas(p,last,now,q,phi)
            drag=a.drag*dot(y-x,p.moment*(y-x))/dt
            defect=work.sum()-(U-E)-(T-K)-z.E[3]-drag-h.sheet-h.bending
            need(abs(defect)<2.e-8,'功差过大')
        except (ArithmeticError,ValueError,np.linalg.LinAlgError) as ex:
            step.mem[p.crease,1]=snapshot
            if depth>=(10 if solver==Linked else 8):raise
            fails.append([t,depth,str(ex)[:80]])
            advance((first+t)*.5,depth+1)
            advance(t,depth+1)
            return
        x,v,q,E,K,first,last=y,u,phi,U,T,t,now
        X.append(x);Q.append(q);P.append(step.mem[p.crease,1]);W.append(work)
        M.append([t,E,K,z.J.min(),z.J.max(),h.res,h.iter,h.shift,depth,drag,defect,*z.E,h.sheet,h.bending])
    for j in range(1,min(a.N,limit or a.N)+1):
        advance(j*a.step,0)
        indices.append(len(X)-1)
        if verbose and j%verbose==0:
            print(name,round(first,4),len(X)-1,len(fails),'用时',round(time.perf_counter()-start,1),
                      '最大折角',np.rad2deg(abs(q)).max().round(2),'总能',round(E+K,6),flush=True)
    out=Bag(X=np.array(X),Q=np.array(Q),P=np.array(P),W=np.array(W),M=np.array(M),index=np.array(indices),V=v,opts=json.dumps(a.opts),
         failures=json.dumps(fails,ensure_ascii=False))
    print('用时',time.perf_counter()-start,'末动能',K,'绝对功差和',abs(out.M[:,10]).sum(),'总净功',out.W.sum(),flush=True)
    if name is not None:np.savez(name,**vars(out))
    return out


def match(p,X,Y):
    x=X-p.mass@X/p.mass.sum()
    y=Y-p.mass@Y/p.mass.sum()
    A,s,B=np.linalg.svd(x.T@(p.moment*y))
    A[:,-1]*=np.linalg.det(A@B)
    norms=norm(x@(A@B)-y)
    return np.sqrt((p.mass@norms**2)/p.mass.sum()),norms.max()


def examine(p,a,d):
    need(abs(d.M[:,10]).sum()<2.e-6)
    for t in [a.off,a.free,a.end]:
        j=np.argmin(abs(d.M[:,0]-t))
        err=d.Q[j]-p.goal
        print('对照',t,'角差',np.rad2deg(np.abs(err).max()).round(2),'加权平均差',np.rad2deg(abs(err)@p.Lc/p.Lc.sum()).round(2),
              '中心',np.rad2deg(np.max(abs(d.Q[j,p.core]))).round(2),'最坏边',np.rad2deg(np.max(abs(d.Q[j]))).round(2),
              '点位',*np.round(match(p,d.X[j],p.target),6),flush=True)
    print('面积',d.M[:,3].min(),d.M[:,4].max(),'变形',np.rad2deg(abs(d.P).max()),flush=True)
    print('间隙',measure(p,d.X,need_gap=.0005,stop=True),flush=True)
