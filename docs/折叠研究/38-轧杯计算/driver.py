"""撑开轧片。四个可展扇面同步弯曲，两个广义坐标为对脊半开角 b 和球面测地曲率积分 G。
只计算撑口和松手。载荷、屈服、阻力、能量与时间均为归一化量。
"""
from shell import *
from time import perf_counter
from pathlib import Path
import sys,json


def smooth(z):
    z=min(max(z,0.),1.)
    return z*z*(3-2*z)


class Device:
    def __init__(self,k=2.865,h=.051,s=-.037,thickness=1.,yield_ratio=1.,n=18,damp=1.,
                 scale=1.,rate=1.,task='together',step=.005,hold=.45,ends=.45,rest=1.6,
                 tool=(135.,88.),goal=(.438,.858),rebend=0.,branch='plate',delay=.68,tip=.08,contact=True,probe=None,wall=True,gGuard=.1):
        self.meta=dict(locals())
        del self.meta['self']
        for key,value in self.meta.items():setattr(self,key,value)
        check(1.35<=k<=5.)
        self.alpha=sector(k)
        cap=np.hypot(self.alpha,gGuard)
        self.lam=cap/(sin(self.alpha)*np.tan(.5*cap))
        self.pressing=1.90*rate
        self.off=self.pressing+hold
        self.free=self.off+ends
        self.duration=self.free+rest
        self.steps=round(self.duration/step)
        check(abs(self.steps*step-self.duration)<1.e-8)
        w,weight=np.polynomial.legendre.leggauss(n)
        self.phi=np.arctan(w/k)
        radial=sqrt(1+(w/k)**2)*(1+h*(1-w**2)+s*w)
        self.r=radial
        # 方片总质量为 1，四片速度模相同。每点位置与从尖端出发的距离成正比。
        self.weight=.25*weight
        # 距尖端 tip 以内只计质量，不积分弯曲能。避免理想锥尖奇点。
        self.logint=np.sum(weight*np.log(radial/tip)*k/(k*k+w*w))
        kg=4*self.logint/self.alpha**2
        length=sqrt(1.+1./k**2)*np.array([1-s,1+s])
        self.K=np.r_[2.*3.*length,kg]*thickness**3
        self.Y=np.deg2rad([13.,13.,9.])*yield_ratio/thickness
        self.dampers=damp*np.array([4.,.66])
        self.tool=np.array(tool,float)*scale
        self.target=np.asarray(goal,float)
        self.ref=np.array([pi,0.,0.])
        self.cstep=1.e-16
        self.offset=1j*self.cstep*np.eye(2)[None,:,:]

    def drive(self,t):
        u=t/self.pressing
        drop=smooth((self.free-t)/self.ends)
        if self.probe is not None:
            begin=np.asarray(self.probe)
            return self.tool*drop*smooth(4*u), begin+(self.target-begin)*smooth(u)
        if self.task=='together':a=b=smooth(u)
        elif self.task=='pull':a,b=smooth(u),0.
        elif self.task=='first':a,b=smooth(u/self.delay),smooth((u-1.+self.delay)/self.delay)
        elif self.task=='second':a,b=smooth((u-1.+self.delay)/self.delay),smooth(u/self.delay)
        elif self.task=='reverse':
            a=smooth(u/.68)
            b=(1.+self.rebend)*smooth(u/.62)-self.rebend*smooth((u-.62)/.38)
        elif self.task=='off':a=b=drop=0.
        else:raise ValueError(self.task)
        return self.tool*drop,self.target*np.array([a,b])

    def sector_frame(self,z):
        # 可批量传入实数与复数，方便用复步法求质量矩阵。此处叉积没有复共轭。
        b,g=z.T
        c=sqrt(self.alpha*self.alpha+g*g)
        R=self.alpha/c
        v=R*sin(c*.5)
        la=(1.-2.*v*v)/cos(b)
        if np.max(np.abs(la.real))>=.999999999:
            raise ArithmeticError('开口超过当前几何分支的上界')
        sx=sqrt(1.-la*la)
        zeros=b*0.
        P=np.column_stack([sx,zeros,la])
        Q=np.column_stack([zeros,sin(b),cos(b)])
        half=sqrt(1.-v*v)
        mid=(Q+P)/(2*half[:,None])
        tan=(Q-P)/(2*v[:,None])
        perp=np.cross(mid,tan)
        T=(R*cos(c*.5)/half)[:,None]*mid-(g/(c*half))[:,None]*perp
        return P,Q,tan,T,R,c

    def position(self,z):
        P,Q,T,B,R,c=self.sector_frame(z)
        a=c[:,None]*(self.phi/self.alpha)[None,:]
        f=R[:,None]*(cos(a)-cos(.5*c[:,None]))
        y=R[:,None]*sin(a)
        return ((P+Q)[:,None,:]*.5+B[:,None,:]*f[:,:,None]+T[:,None,:]*y[:,:,None])*self.r[None,:,None]

    def angles(self,z):
        P,Q,T,B,R,c=self.sector_frame(z)
        ts=T*cos(.5*c[:,None])+B*sin(.5*c[:,None])
        te=T*cos(.5*c[:,None])-B*sin(.5*c[:,None])
        a=(P[:,2]*ts[:,0]-P[:,0]*ts[:,2])
        b=(Q[:,1]*te[:,2]-Q[:,2]*te[:,1])
        u=np.arctan2(-a,ts[:,1])*2
        v=np.arctan2(-b,-te[:,0])*2
        return np.column_stack([u,v,z[:,1]])

    def inverse(self,q):
        ab=q[:,None,:]+self.offset
        vel=self.position(ab.reshape(-1,2)).imag.reshape(len(q),2,self.n,3)/self.cstep
        M=np.einsum('nbwe,ncwe,w->nbc',vel,vel,self.weight)
        return np.linalg.inv(M)

    def derivatives(self,z,step=8.e-6):
        probe=np.array([[step,0.],[0.,step],[-step,0.],[0.,-step]])+z[None,:]
        e=self.angles(probe)
        h=self.inverse(probe)
        return (e[:2]-e[2:])/(2*step),(h[:2]-h[2:])/(2*step)

    def resolve(self,z):
        p=z[None,:]
        return self.angles(p)[0],self.inverse(p)[0]

    def material(self,e,E,p):
        f=np.clip(p,E-self.Y,E+self.Y)
        mid=.5*(e+E-p-f)
        # 沿一小步线性改变应变。先弹性，后在屈服边界耗散。
        a=E-e
        active=(f!=p)&(abs(a)>1.e-14)
        delta=np.where(active,(f-p)/np.where(active,a,1.),0.)
        lim=np.sign(f-p)*self.Y
        avg=self.K*(mid+delta*(lim-mid))
        if self.branch=='elastic':
            f=p.copy()
            avg=self.K*(.5*(e+E)-p)
        else:check(self.branch=='plate')
        return avg,f

    def energy(self,e,p,P,H):
        return .5*np.sum(self.K*(e-p)**2),.5*(P@H@P)

    def next(self,A,t,dt):
        q,mom,e,H,plastic=A.q,A.mom,A.e,A.H,A.p
        k0,b0=self.drive(t)
        k1,b1=self.drive(t+dt)
        # 把在步首用速度外推半步得到的切线修正到满足割线条件。
        tangent,Ht=self.derivatives(q+.5*dt*(H@mom))
        approx=dt*(H@mom)
        cnt=0
        def evaluate(d,final=False,active=False):
            nonlocal cnt
            cnt+=1
            x=q+d
            velocity=d/dt
            E,G=self.resolve(x)
            # 动量部分的离散梯度，速度等于两端逆质量均值乘动量均值。
            P=np.linalg.solve(H+G,4*velocity)-mom
            J=tangent
            F=Ht
            n=d@d
            if n>1.e-16:
                J=J+np.outer(d,(E-e-d@J)/n)
                F=F+d[:,None,None]*((G-H-d[0]*F[0]-d[1]*F[1])/n)
            kinetic=.25*((F@P)@P+(F@mom)@mom)
            avg,r=self.material(e,E,plastic)
            # K 和目标在段内各自作线性插值，对一次与一次的乘积精确积分。
            tool=((2*k0+k1)*(b0-q)+(k0+2*k1)*(b1-x))/6.
            force=tool-J@avg-kinetic-self.dampers*velocity
            defect=P-mom-dt*force
            if not final:return defect
            wall=defect[1] if active>=2 else 0.
            impulse=defect[0]-self.lam*wall if active&1 else 0.
            defect-=np.array([impulse+self.lam*wall,wall])
            impact=-impulse*velocity[0]-wall*(self.lam*velocity[0]+velocity[1])
            U,T=self.energy(E,r,P,G)
            W=tool*d
            drag=dt*sum(self.dampers*velocity**2)
            loss=self.Y*self.K*abs(r-plastic)
            err=sum(W)-drag-impact-sum(loss)-(T+U-A.U-A.T)
            return Bag(q=x,mom=P,H=G,e=E,p=r,U=U,T=T,tool=tool,W=W,drag=drag,loss=loss,impulse=impulse,wall=wall,impact=impact,
                       residual=abs(defect).max(),error=err,evals=cnt,t=t+dt)
        def solve(d,closed):
            shift1=np.array([1.e-7,0.])
            shift2=np.array([0.,1.e-7])
            if closed:d[0]=-q[0]
            for attempt in range(12):
                R=evaluate(d)
                use=abs(R[1]) if closed else abs(R).max()
                if use<=2.e-11:break
                if closed:
                    f=evaluate(d+shift2)[1]
                    d[1]-=R[1]*1.e-7/(f-R[1])
                else:
                    F=evaluate(d+shift1)
                    G=evaluate(d+shift2)
                    d-=np.linalg.solve(np.column_stack((F-R,G-R)),R*1.e-7)
            return d
        trial=solve(approx,False)
        active=0
        if self.contact and q[0]+trial[0]<0.:
            active=1
            trial=solve(trial,True)
        if self.contact and self.wall:
            normal=np.array([self.lam,1.])
            if (q+trial)@normal<0.:
                # 接触时在可行边界的一维切线上解动量。若两道约束都激活，则回到原点。
                active=2
                direction=np.array([1.,-self.lam])
                for _ in range(12):
                    trial[1]=-q[1]-self.lam*(q[0]+trial[0])
                    r=direction@evaluate(trial)
                    if abs(r)<=2.e-11:break
                    u=direction@evaluate(trial+1.e-7*direction)
                    trial[0]-=1.e-7*r/(u-r)
                if q[0]+trial[0]<0.:
                    active=3
                    trial=-q.copy()
            check(q[1]+trial[1]>=-self.gGuard,'超出壁弯内界适用范围')
        out=evaluate(trial,True,active)
        if out.residual>2.e-9 or abs(out.error)>1.e-9 or not np.all(np.isfinite(out.q)) or min(out.impulse,out.wall)< -1.e-10:
            raise ArithmeticError(f'时间 {t} 未收敛，动量残差 {out.residual}，功差 {out.error}，反力冲量 {out.impulse}')
        return out

    def trial(self,initial=None):
        t=0.
        if initial is None:
            q=np.zeros(2)
            P=np.zeros(2)
            r=self.ref.copy()
        else:q,P,r=initial
        e,H=self.resolve(q)
        U,T=self.energy(e,r,P,H)
        a=Bag(q=q,mom=P,p=r,e=e,H=H,U=U,T=T,t=0.,tool=P*0.,W=P*0.,drag=0.,impulse=0.,wall=0.,impact=0.,loss=r*0.,residual=0.,error=0.,evals=0)
        history=[a]
        for i in range(self.steps):
            a=self.next(a,i*self.step,self.step)
            history.append(a)
        return Bag(**{k:np.array([getattr(st,k) for st in history]) for k in vars(a)})


def geometry(d,z):
    b,g=z
    delta=arccos(1.-2*(d.alpha/np.hypot(d.alpha,g)*sin(np.hypot(d.alpha,g)*.5))**2)
    squash=1.-2*np.log(cos(b))/np.log(cos(delta))
    return np.r_[d.k,squash,g,d.h,d.s]


def describe(d,h):
    stop=round(d.off/d.step)
    f=round(d.free/d.step)
    select=[stop,f,-1]
    print(d.task,'坐标',h.q[select].round(3).ravel(),'折脊角',np.rad2deg(h.e[select,:2]).round(1).ravel(),
        '贴合',np.count_nonzero(h.impulse),'最大反力',round(h.impulse.max()/d.step,6),'最小',h.q.min(0).round(7),'末动能',round(h.T[-1],6),'步均求值',round(h.evals.mean(),2),
        '累计绝对功差',format(sum(abs(h.error)),'.3g'),flush=True)


def test(d):
    for q in np.array([[.2,.02],[.4,1.26],[.34,-.15],[.02,1.35],[.512,.95]]):
        e,H=d.resolve(q)
        f=form('round',geometry(d,q),n=96,detail=True)
        diff=abs(f.folds-e[:2]).max()
        check(diff<2.e-12, str(diff))
        check(np.all(np.linalg.eigvalsh(H)>0))
    print('双实现折角与逆质量检查通过',flush=True)


if __name__=='__main__':
    test(Device())
    for task in sys.argv[1:] or ['together','first','second','pull']:
        t0=perf_counter()
        d=Device(task=task)
        h=d.trial()
        describe(d,h)
        print('耗时',round(perf_counter()-t0,2),'工具功',h.W.sum(0).round(4),'塑性耗散',h.loss.sum(0).round(4),'阻力耗散',round(h.drag.sum(),4),flush=True)
