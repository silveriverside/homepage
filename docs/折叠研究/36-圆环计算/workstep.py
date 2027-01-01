"""随时间改变曲线铰链的角度与刚度，用惯性、阻尼和储存的折角求下一步。"""
from paper import *
from scipy.linalg import cholesky_banded,cho_solve_banded
import time
import json


def smooth(z):
    u=min(1.,max(0.,z))
    return u*u*(3.-2.*u)


def dot(x,y):
    return (x.ravel()@y.ravel()).item()


class Stepper:
    def __init__(self,p,dt,drag=3.,keep=2.,limit=14.,contact=None):
        self.p=p
        self.dt=dt
        self.drag=drag
        self.mem=np.zeros((len(p.H),3))
        self.mem[p.crease,0]=p.Lc*keep
        self.mem[p.crease,2]=np.deg2rad(limit)
        self.contact=contact
        self.diag=p.mass3*(1+dt*drag)/dt**2
        self.w=p.moment*(1+dt*drag)/dt**2
        self.dtol=2.e-8

    def value(self,x,d2=True):
        a=self.p.elastic(x,self.drive,d2,self.mem)
        if a.J.min()<.36:
            raise FloatingPointError('单元面积过小')
        a.touch=0.
        if self.contact is not None:self.contact.update(a,x)
        u=x-self.y
        a.g+=self.w*u
        a.V=a.U+a.touch+.5*dot(u,self.w*u)
        if d2:a.h[:,0]+=self.diag
        return a

    def solve(self,a,b):
        h=a.h.T
        zz=0.
        if self.contact is not None and a.active:
            return self.contact.solve(h,b,self.diag,a)
        for j in range(16):
            try:
                R=cholesky_banded(h,lower=True,check_finite=False)
                return cho_solve_banded((R,True),b,check_finite=False),zz
            except np.linalg.LinAlgError:
                z=.125 if zz==0 else 4*zz
                h[0]+=(z-zz)*self.diag
                zz=z
        raise ArithmeticError('修正后矩阵仍然不正定')

    def step(self,start,v,drive,force,prev=None):
        p=self.p
        self.drive=drive
        dt=self.dt
        if prev is not None:
            dt=self.dt*(2./3.)
            u=start+(start-prev[0])/3.
            v=v+(v-prev[1])/3.
            self.diag=p.mass3*(1+dt*self.drag)/dt**2
            self.w=p.moment*(1+dt*self.drag)/dt**2
        else:
            u=start
        self.y=u+(v*dt+force*(dt*dt)/p.moment)/(1.+self.drag*dt)
        # 从已经接受的形状出发，不能把速度预测直接当成了下一帧。
        x=start
        work=0
        damp=0.
        before=None
        largest=0
        if self.contact is not None:self.contact.begin(start)
        for i in range(64):
            a=self.value(x)
            if i==0:before=a
            res=np.max(np.abs(a.g))
            if res<self.dtol:break
            g=a.g[p.perm].ravel()
            d,amount=self.solve(a,-g)
            damp=max(damp,amount)
            predicted=g@d
            step=d.reshape(-1,3)[p.rank]
            for j in range(23):
                alpha=2.**-j
                x1=x+alpha*step
                work+=1
                try:
                    trial=self.value(x1,False)
                    if trial.V>a.V+1.e-4*alpha*predicted+2.5e-14*(1.+abs(a.V)):continue
                    if np.max(abs(trial.q-a.q))>.6:continue
                    if self.contact is not None and not self.contact.path(x,x1):continue
                except FloatingPointError:
                    continue
                x=x1
                largest=max(j,largest)
                break
            else:raise ArithmeticError('直线搜索失败：'+str((i,res,damp)))
        else:raise ArithmeticError('迭代未收敛：'+str((i,res,damp)))
        x=np.ascontiguousarray(x)
        vel=(x-u)/dt
        # 塑性变量只在力平衡、路径检查都通过后更新。
        if self.contact is not None:self.contact.accept(start,x)
        mem=self.mem[p.crease]
        q=a.q[p.crease]
        self.mem[p.crease,1]=np.where(mem[:,0]>0.,
            q-np.clip(q-mem[:,1],-mem[:,2],mem[:,2]),0.)
        stat=Bag(iter=i,tries=work,shift=damp,back=largest,res=res,before=before)
        return x,vel,a,stat

class WorkStepper(Stepper):
    """中点平均速度，面内应变与每道铰链的功单独平衡。只用于未接触的纸片。"""
    def step(self,start,v,drive,force,prev=None):
        assert self.contact is None
        p=self.p
        dt=self.dt
        before=p.elastic(start,drive,False,self.mem)
        before.touch=0.
        k=2./dt**2+self.drag/dt
        self.diag=p.mass3*k
        rhs=(2./dt)*v*p.moment+.5*(self.previous_f+force)
        # 初值用上一时刻的速度。如果振动很小，修正也很小。
        x=start+dt*v
        work=0
        damp=0.
        largest=0
        resmax=0.
        for i in range(45):
            dx=x-start
            a=p.elastic(start+.5*dx,drive,True,self.mem,
                        (dx,x,before.q,self.previous_drive[0],self.previous_drive[1]))
            need(a.J.min()>.36,'面积过小')
            a.g+=p.moment*k*dx-rhs
            res=abs(a.g).max()
            if res<self.dtol:break
            a.h*=.5
            a.h[:,0]+=self.diag
            d,amount=self.solve(a,-a.g[p.perm].ravel())
            damp=max(damp,amount)
            change=d.reshape(-1,3)[p.rank]
            x+=change
            work+=1
            resmax=max(resmax,res)
        else:raise ArithmeticError('离散功方程残差 '+str((res,resmax)))
        a=p.elastic(x,drive,False,self.mem)
        a.touch=0.
        mem=self.mem[p.crease]
        q=a.q[p.crease]
        self.mem[p.crease,1]=np.where(mem[:,0]>0.,
            q-np.clip(q-mem[:,1],-mem[:,2],mem[:,2]),0.)
        info=Bag(iter=i,tries=work,shift=damp,back=largest,res=res,before=before)
        return x,2*(x-start)/dt-v,a,info

def guess_velocity(p,pattern='noise',amp=.02,phase=0.,seed=765):
    """只给初速度。去掉整体平移和转动，不预设形状。"""
    m=p.mass
    X=p.x-p.origin
    v=np.zeros_like(X)
    a=p.a
    rng=np.random.default_rng(seed)
    if pattern=='noise':z=rng.normal(size=len(a))
    elif pattern=='family':
        z=sum(np.cos(k*a+rng.uniform(0,TAU)) for k in range(2,10))
    elif pattern=='edge':
        z=np.exp(-(a/.33)**2)-np.exp(-((a-TAU)/.33)**2)
    elif pattern=='even':
        z=np.cos(2*a+phase)+np.cos(3*a+phase)
    elif pattern=='rest':return v
    else:z=np.cos(int(pattern)*a+phase)
    v[:,2]=np.repeat(z,p.m)
    v-=m@v/m.sum()
    inertia=np.eye(3)*(m@inner(X,X))-X.T@(p.moment*X)
    omega=np.linalg.solve(inertia,m@np.cross(X,v))
    v-=np.cross(omega,X)
    return amp*v/np.sqrt(m@inner(v,v)/m.sum())


def sheet_stats(p,x):
    C=x[p.center[:,0]]
    c=C-C.mean(0)
    s=np.linalg.svd(c,full_matrices=False)
    plane=s.Vh[-1]
    if plane[2]<0:plane=-plane
    z=c@plane
    return np.sqrt(np.mean(z*z)),np.ptp(z),z


def crossing_angles(p,x,info):
    b=info.q[p.crease]
    a=p.crease
    return np.rad2deg([b.mean(),b.min(),b.max()])


def solve(p,name,*,dt=.0125,drag=3.,peak=61.,stiff=8.,keep=2.,limit=14.,
          ramp=2.,hold=1.,release=.5,rest=2.,pattern='family',amp=.02,
          phase=0.,seed=765,init=None,contact=None,control=None,order=1,print_every=0):
    def default(t):
        d=peak*smooth(t/ramp)
        g=1.-smooth((t-ramp-hold)/release) if release>0 else 1.
        return p.drive(np.deg2rad(d),stiff*g),0.
    control=control or default
    x=p.x.copy()
    v=guess_velocity(p,pattern,amp,phase,seed)
    cls=WorkStepper if order==3 else Stepper
    stepper=cls(p,dt,drag,keep,limit,contact)
    if init is not None:x,v,stepper.mem[p.crease,1]=init
    data={'n':p.n,'nr':p.m-1,'radii':p.r.tolist(),'folds':p.fold.tolist(),
          'w':p.w,'gap':p.gap,'split':p.split,'S':p.S,'D':p.D,'nu':p.nu,'dt':dt,
          'drag':drag,'peak':peak,'stiff':stiff,'keep':keep,'limit':limit,
          'ramp':ramp,'hold':hold,'release':release,'rest':rest,
          'pattern':pattern,'amp':amp,'phase':phase,'seed':seed}
    data['order']=order
    need(order in (1,2,3),'未知离散方式')
    prev=None
    total=round((ramp+hold+release+rest)/dt)
    positions=[]
    states=[]
    metrics=[]
    history=[]
    moments=[]
    actions=[]
    integrals=[]
    elapsed=time.perf_counter()
    for j in range(total+1):
        t=j*dt
        drive,f=control(t)
        if j==0:
            stepper.drive=drive
            stepper.y=x
            if contact is not None:contact.begin(x)
            a=stepper.value(x,False)
            old=Bag(iter=0,tries=0,shift=0.,back=0,res=0.)
            W=loss=damping=bdf=balance=0.
            work_line=drag_line=loss_num=drag_trap=0.
        else:
            x0=x
            v0=v
            stepper.previous_drive=last
            stepper.previous_f=lastf
            x,v,a,old=stepper.step(x0,v0,drive,f,prev)
            if order==2:prev=(x0,v0)
            W=old.before.U+old.before.touch-Eprev+np.sum(f*(x-x0))
            damping=drag*dt*dot(v,p.moment*v)
            bdf=.5*dot(v-v0,p.moment*(v-v0))
            loss=a.E[3]
        E=a.U+a.touch-a.E[3]
        K=.5*dot(v,p.moment*v)
        if j:
            balance=W-(E-Eprev)-(K-Kprev)-loss-damping-bdf
            # 工具刚度、工具角度与折角在每一小段上线性变化，精确积分其参数做功。
            I=p.crease
            k0,b0=last[0][I],last[1][I]
            k1,b1=drive[0][I],drive[1][I]
            d0=history[-1]-b0
            d1=a.q[I]-b1
            dk=(k1-k0)*(d0*d0+d0*d1+d1*d1)
            db=(b1-b0)*((2*k0+k1)*d0+(k0+2*k1)*d1)
            work_line=(dk-db).sum()/6+np.sum(.5*(lastf+f)*(x-x0))
            drag_line=drag*dot(x-x0,p.moment*(x-x0))/dt
            drag_trap=drag*dt*(Kprev+K)
            loss_num=work_line-(E-Eprev)-(K-Kprev)-loss-drag_line
        last=drive
        lastf=f
        integrals.append([work_line,drag_line,loss_num,drag_trap])
        Eprev=E
        Kprev=K
        rms,dz,z=sheet_stats(p,x)
        theta=crossing_angles(p,x,a)
        modes=2*abs(np.fft.rfft(z))/len(z)
        positions.append(x)
        states.append(stepper.mem[p.crease,1].copy())
        moments.append(modes[:min(29,len(modes))])
        actions.append([float(np.rad2deg(drive[1][p.crease[0]])),float(drive[0][p.crease[0]]/p.Lc[0])])
        history.append(a.q[p.crease])
        metrics.append([t,*theta,rms,dz,E,K,W,loss,damping,bdf,balance,a.J.min(),a.J.max(),
                        old.res,old.iter,old.tries,old.shift,old.back,*a.E,a.touch])
        if j==total or print_every and j%print_every==0:
            print(name,round(t,4),np.round(theta,2),round(rms,5),round(dz,5),
                  modes.argmax(),np.round([a.J.min(),a.J.max(),E,K],6),old.iter,
                  round(time.perf_counter()-elapsed,2),'秒',flush=True)
    z=dict(X=np.array(positions),P=np.array(states),M=np.array(metrics),C=np.array(history),F=np.array(moments),
           I=np.array(integrals),A=np.array(actions),V0=guess_velocity(p,pattern,amp,phase,seed) if init is None else init[1],meta=json.dumps(data))
    if contact is not None:z.update(contact.finish())
    if name:np.savez(name,**z)
    return Bag(**z)


def rebuild(meta):
    cfg=json.loads(str(meta))
    return Ring(**{k:cfg[k] for k in ('n','nr','w','gap','split','S','D','nu','radii','folds')})
