"""独立复算两片方纸。只读十进制纸样。从每半张中央反向积分，不读浏览器的惯量、力或轨迹。
依赖 NumPy / SciPy。"""
import math, json, csv
from pathlib import Path
import numpy as np
from scipy.integrate import quad, solve_ivp
from scipy.optimize import brentq
from scipy.interpolate import CubicSpline

root = Path(__file__).parent
spec = json.loads((root/'paper.cjs').read_text(encoding='utf-8').split('const designs=',1)[1].split(';',1)[0])
pi = np.pi
rho = .00625


def sheet(idx,count,res):
    d = spec[idx]
    P = d['bands'][0]
    assert d['phi'] == 0 and d['beta']==90 and 'origin' not in d and 'h' not in d
    if len(P)==2:
        assert abs(sum(P)-1)<1e-12
        parts = [(0,P[0]*pi,0.),(P[0]*pi,.5*pi,1.)]
    else:
        assert len(P)==16 and [a for a,b in P]==[(i+1)/16 for i in range(16)]
        assert [b for a,b in P] == [b for a,b in P][::-1]
        parts=[(i*pi/16,(i+1)*pi/16,P[i][1]) for i in range(8)]

    # 以 s=π/2 为起点。沿负角方向由各段拼接转动标架。
    def quadrant(amps,collect=False):
        n=len(amps)
        u = np.repeat(np.array([[0.,1.,0.]]),n,axis=0)
        t = np.repeat(np.array([[-1.,0.,0.]]),n,axis=0)
        m = np.repeat(np.array([[0.,0.,1.]]),n,axis=0)
        data=[]
        for l,r,w in parts[::-1]:
            k=amps[:,None]*w
            a=np.hypot(1,k)
            h=(m+k*u)/a
            b=(u-k*m)/a
            if collect:
                for left,right in zip([l]+([pi/4] if l<pi/4<r else []),([pi/4] if l<pi/4<r else [])+[r]):
                    q,L=np.polynomial.legendre.leggauss(res)
                    z=left+(right-left)*.5*(1+q)
                    qwt=.5*(right-left)*L
                    S=np.sin((z[None,:]-r)*a)
                    C=np.cos((z[None,:]-r)*a)
                    pos=((k[:,None]*h[:,None]+C[...,None]*b[:,None]+S[...,None]*t[:,None])/a[:,None])
                    radius=.5/np.maximum(np.cos(z),np.sin(z))
                    data.append((pos,qwt*radius**4))
            beta=(l-r)*a
            u=(k*h+np.cos(beta)*b+np.sin(beta)*t)/a
            t=np.cos(beta)*t-np.sin(beta)*b
            m=np.cross(u,t)
        return u,t,data

    def root_fn(x):
        return quadrant(np.array([x]))[0][0,0] - math.cos(pi/4)
    end=brentq(root_fn,0,1.15,xtol=5e-15)
    E=2*sum(w*w*quad(lambda s:math.log(.5/rho/max(math.cos(s),math.sin(s))),l,r,points=[pi/4],epsabs=1e-13)[0] for l,r,w in parts)
    a=np.linspace(-end,end,2*count+1)
    u,t,data=quadrant(a,True)
    # 绕 x 轴旋转至端点 y 坐标为零，通过 a 的正负选择支座哪一侧。
    V=np.sign(a)*np.hypot(u[:,1],u[:,2])
    V[count]=1.
    c,s=u[:,2]/V,u[:,1]/V
    c[count],s[count],V[count]=1.,0.,0.
    alpha=2*np.arctan2(V*t[:,0]-u[:,0]*(s*t[:,1]+c*t[:,2]), c*t[:,1]-s*t[:,2])
    beta=2*np.arctan2(V,u[:,0])
    U=.01*E*a**2+.12*(.5-rho)*(alpha-np.deg2rad(33.46))**2
    M=np.zeros(len(a))
    for q,w in data:
        q[:,:,1],q[:,:,2]=c[:,None]*q[:,:,1]-s[:,None]*q[:,:,2],s[:,None]*q[:,:,1]+c[:,None]*q[:,:,2]
        v=CubicSpline(a,q,axis=0)(a,1)
        # 4 个象限与径向积分的 1/4 相消。
        M+=np.sum(v*v*w[None,:,None],axis=(1,2))
    assert min(M)>0 and np.all(np.diff(beta)>0)
    m,f,b=[CubicSpline(a,x) for x in (M,U,beta)]
    m1,f1=m.derivative(),f.derivative()

    def solve(drag=1.85,stop=False):
        def rhs(t,z):
            p,v=z
            return [v,-(f1(p)+.5*m1(p)*v*v)/m(p)-drag*v]
        def rev(t,z):
            return z[1]
        rev.direction=1
        rev.terminal=stop
        r=solve_ivp(rhs,[0,6],[end,0],method='DOP853',events=rev,dense_output=True,rtol=3e-11,atol=2e-13,max_step=.035)
        assert r.success and len(r.t_events[0])
        return r,np.rad2deg(b(r.y_events[0][0][0]))
    sol,angle=solve()
    second=brentq(lambda c:solve(c,True)[1],1.45,2.18,xtol=1e-10)
    x=sol.sol(np.arange(481)/80)[0]
    print(d['name'],count,res,'回转角和时刻',round(angle,7),round(sol.t_events[0][0],8),'阻尼边界',round(second,8),'起始能量',round(float(f(end)),9))
    assert (angle<0)==(idx in (14,17))
    return np.rad2deg(b(x))


if __name__=='__main__':
    sheets={}
    for index in (14,16,17):
        first=sheet(index,120,10)
        final=sheet(index,320,20)
        print('加密前后最大角差',np.max(np.abs(first-final)))
        assert np.max(np.abs(first-final))<3e-5
        sheets[index]=final
    name=root/'同角松手.csv'
    if name.exists():
        with name.open(encoding='utf-8') as f:
            rows=list(csv.reader(f))[1:]
        for i in [14,16,17]:
            y=np.array([float(a[2]) for a in rows if a[0]==spec[i]['name']])
            err=np.max(np.abs(sheets[i]-y))
            print(spec[i]['name'],'与页面方程的最大角差',err)
            assert err<.002
