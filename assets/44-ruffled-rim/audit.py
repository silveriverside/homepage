"""用存档从头恢复塑性、应变、外力与分离轴。输出供网页取数的测量结果。"""
from __future__ import annotations
import math
import numpy as np
from sheet import Sheet, norm, ensure, principal, plastic, dot
from separate import scan
from dynamics import period, schedule, dt0, rho, drag
from adjust import Pattern, area
from inspect_form import compare, fit, weighted, project, line_error, rim
from outline import cameras
from ribs import creases


def read(name, work, route):
    d=np.load(name)
    if "ctrl" in d:
        j,r,m,sub=map(int,d['ctrl'])
    else:
        j,r,m,sub=work,route,34,1
    ensure((j,r)==(work,route), "作品或工序顺序不同")
    p=Pattern(j,m)
    p.flat,p.target,p.finish,p.heights=d['flat'],d['rest'],d['press'],d['h']
    p.sheet=Sheet(p.flat,p.T)
    ensure(np.array_equal(p.T,d['T']), "面发生了变化")
    ensure(np.array_equal(p.flat,d['X'][0]), "初始点不在原片上")
    ensure(len(d['X'])==sub*period+1, "时间步数")
    return p,d,sub


def state_history(sheet, X):
    """从有向边重新构成两个单位法向。用非增量的区间投影算塑性变量。"""
    i,j,k,l=sheet.ids.T
    mid=l>=0
    unit=lambda n:n/np.maximum(norm(n)[:,None],1.e-18)
    Y=sheet.param[1::3]
    H=sheet.param[2::3]
    length,w,h=sheet.base.T
    P=np.zeros((len(i),2))
    for x in X:
        e=x[j]-x[i]
        na=unit(np.cross(e,x[k]-x[i]))
        nb=unit(np.cross(x[l]-x[i],e))
        rot=np.arctan2(dot(unit(e),np.cross(na,nb)),dot(na,nb))
        rot[~mid]=0.
        v=np.column_stack([np.log(norm(e)/length),rot/h])
        P=np.clip(P,(v-Y)/(1.+H),(v+Y)/(1.+H))
        yield P,v


def area_bound(T, x, y, A):
    """投影到各自初始法向，二次 Bernstein 系数的最小值给出面积比下界。"""
    def e(a):
        u,v,w=a[T].transpose(1,0,2)
        return v-u,w-u
    a,b=e(x)
    c,d=e(y)
    n0=np.cross(a,b)
    n2=np.cross(c,d)
    n1=(np.cross(c,b)+np.cross(a,d))*.5
    q=np.minimum(dot(n0,n0),np.minimum(dot(n0,n1),dot(n0,n2)))
    return (q/(2.*norm(n0)*A)).min()


def audit(p,d,route,sub,full=True):
    X,R=d['X'],d['R']
    q=p.sheet
    q.param[:]=plastic
    q.cell[:,3]=3.45
    q.old.fill(0.)
    prev=np.zeros_like(p.flat)
    dt=dt0/sub
    q.coef[:,0]=q.mass*(rho+drag*dt)/dt**2
    attrs=[]
    errors=[]
    amin=np.inf
    near=0
    mid=50*sub
    T=p.T
    M=R[:,3].sum()
    ensure(np.isfinite(X).all() and np.isfinite(R).all(),"非有限量")
    for k,(P,v) in enumerate(state_history(q,X)):
        x=X[k]
        L=principal(x,T,p.flat)
        A=L.prod(axis=1)
        attrs.append([L.min(),np.quantile(L[:,0],.01),np.quantile(L[:,1],.99),L.max(),
                      np.sqrt(np.mean(np.log(L)**2)),A.min(),A.max(),dot(q.refA,A)/q.refA.sum(),
                      np.average(abs(P[:,0]),weights=q.base[:,1]),np.average(abs(P[:,1]),weights=q.base[:,1])])
        if k==0:
            ensure(np.max(abs(P))<1.e-12, "非零初始记忆")
            continue
        if k == mid and "H" in d:
            ensure(np.max(abs(P-d["H"]))<1.e-10,"合模记忆")
        h=X[k-1]
        disp=x-h
        vel=disp/dt
        tool,w,axis,ctrl=schedule(p,k/sub,route)
        guided=.092+.28*np.clip((p.r-.84)/.16,0.,1.)**2*(3.-2.*np.clip((p.r-.84)/.16,0.,1.))+.17*ctrl[5]
        q.coef[:,1]=q.mass*w*guided
        q.tool[:,:3]=axis
        q.tool[:,3]=q.mass*w*(1.-guided)
        q.load[:,0]=h+dt*prev*(rho/(rho+drag*dt))
        q.load[:,1]=tool
        q.evaluate(x,python=full or k%sub==0)
        f=q.coef[:,1,None]*(tool-x)+q.tool[:,3,None]*dot(axis,tool-x)[:,None]*axis
        work=dot(f,disp).sum()
        energy=.5*rho*dot(q.mass,dot(vel,vel))
        dvel=vel-prev
        damp=dt*drag*dot(q.mass,dot(vel,vel))
        numer=.5*rho*dot(q.mass,dot(dvel,dvel))
        expected=np.r_[k/sub,norm(q.grad).max(),work,q.terms[:4],damp,numer,energy,
                       dot(q.grad,disp).sum(),norm(f).sum(),np.max(abs(v[:,1])*q.base[:,2]),np.max(abs(P[:,0]))]
        errors.append([np.max(abs(expected-R[k-1,[0,2,3,4,5,6,7,8,9,10,12,13,14,15]])),np.max(abs(P-q.state[:,:2]))])
        amin=min(amin,area_bound(T,h,x,q.refA))
        if full:
            count=len(scan(T,h,x,gap=.005))
            near+=count
            if count:
                ensure(not len(scan(T,h,x)),"未排除相交")
        q.old[:]=P
        prev=vel
    ensure(np.max(errors)<3.e-9 and abs(P-d["P"]).max()<1.e-9,"独立计算偏差")
    ensure(amin>0 and R[:,[5,7,8,9]].min()>=0.,"面积或耗散")
    err= M-R[-1,[4,6,10]].sum()-R[:,[5,7,8,9]].sum()
    ensure(abs(err-R[:,11].sum())<1.e-10, "总账与分账不符")
    return np.array(attrs),np.r_[np.max(errors,0),amin,near,err/M]


def audit_pose(p, X, Y):
    return np.array([compare(p.j,a,b,p) for a,b in zip(X,Y)])


def stats(p, X, R, sub):
    """每一步的读数。第零步速度与塑性储能为零。"""
    j=p.j
    line=np.array(rim[j],float)[:,:2]
    data=[]
    acc=np.zeros(16)
    for k,x in enumerate(X):
        v=x[p.rim]
        if k:
            acc+=R[k-1]
        q=R[k-1] if k else np.zeros(16)
        delta=X[k]-X[50*sub]
        z=np.r_[k/sub,x[:,2].max()-x[:,2].min(),line_error(line,project(j,v))[0],q[13],
                acc[5],acc[7],q[4]+q[6],q[10],acc[3],acc[8],acc[9],acc[11],
                norm(delta[p.rim]).mean(),weighted(delta,p.sheet.mass)]
        data.append(z)
    return np.array(data)
