"""从平展的方片到四片共顶点的可展曲面。长度单位取边长的一半。
给定沿轧向与横向的伸长之比 k。展开段的坐标除以轧后的纵向长度。
将每个扇片的母线方向表示为单位球面上的单位速曲线。
"""
import numpy as np
from numpy import sin,cos,sqrt,arccos,arctan,pi
from types import SimpleNamespace as Bag


def check(a,why='复核失败'):
    if not a:raise ValueError(why)


def dot(a,b):
    return np.sum(a*b,axis=-1)


def unit(x):
    return x/np.linalg.norm(x,axis=-1,keepdims=True)


def cross(a,b):
    return np.array([a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]])


def sector(k):
    return 2*arctan(1/k)


def sweep(k):
    # 圆锥上，每片占 π/2 的方位，球面弧长仍然等于轧好的扇片角。
    return sqrt(max(0.,(.5*pi)**2-sector(k)**2))


def codes(name,u):
    k=u[0]
    if name=='cone':return k,0.,sweep(k)*np.array([.125,.75,.125])
    if name=='pyramid':return k,u[1],np.zeros(3)
    if name in ('arc','round'):return k,u[1],np.array([.125,.75,.125])*u[2]
    if name in ('lip','edge','slant','arch'):return k,u[1],np.array(u[2:5])
    if name=='even':return k,u[1],np.array([u[2],u[3],u[2]])
    raise ValueError(name)


def transport(alpha,bend,n=32,fracs=(.125,.75,.125)):
    # 每带的球面弧长与法曲率一起固定。对角速度作完整的旋转指数映射。
    # 列向量依次是母线方向、沿球面切线和二者叉乘。
    Q=np.eye(3)
    arc=np.arange(n+1)/n
    pos=0.
    D=np.empty((n+1,3))
    for h,b in zip(fracs,bend):
        l=alpha*h
        c=np.hypot(l,b)
        u,w=b/c,l/c
        A=np.array([[0.,-w,0.],[w,0.,-u],[0.,u,0.]])
        B=A@A
        chunk=(arc>=pos-1.e-13)&(arc<=pos+h+1.e-13)
        t=((arc[chunk]-pos)/h*c)[:,None]
        D[chunk]=Q[:,0]+sin(t)*Q[:,1]*w+(1.-cos(t))*(u*w*Q[:,2]-w*w*Q[:,0])
        Q=Q@(np.eye(3)+sin(c)*A+(1.-cos(c))*B)
        pos+=h
    return D,Q


def profile(k,squash,bend,n=32,fracs=(.125,.75,.125),detail=False):
    alpha=sector(k)
    D,F=transport(alpha,bend,n,fracs)
    ab=F[0,0]
    check(ab>0. and ab<1. and abs(squash)<=1.,'端点夹角越界')
    a=ab**((1+squash)*.5)
    b=ab/a
    X=np.array([sqrt(max(0.,1.-a*a)),0.,a])
    Y=np.array([0.,sqrt(max(0.,1.-b*b)),b])
    E=(Y-ab*X)/sqrt(1.-ab*ab)
    # 原来的 X 轴为母线起点，终点位于 X 与 V 张成的平面中。
    V=F[:,0].copy()
    V[0]=0.
    V=unit(V)
    Q=np.stack([X,E,cross(X,E)],axis=1)@np.array([[1.,0.,0.],V,[0.,-V[2],V[1]]])
    s=D@Q.T
    sign=np.array([[1.,1.,1.],[-1.,1.,1.],[-1.,-1.,1.],[1.,-1.,1.]])
    U=np.asarray([s,s[::-1],s,s[::-1]])*sign[:,None,:]
    phi=(np.arange(n+1)/n-.5)*alpha
    r=1./np.cos(phi)
    wall=U*r[None,:,None]
    if not detail:return wall
    # 两组折痕处的有向转角。以相邻面法向量绕母线的旋转为准。
    N0=Q[:,2];N1=Q@F[:,2]
    P0=N0*np.array([1.,-1.,1.])
    P1=N1*np.array([-1.,1.,1.])
    t0=np.arctan2(dot(X,cross(P0,N0)),dot(P0,N0))
    t1=np.arctan2(dot(Y,cross(N1,P1)),dot(N1,P1))
    return Bag(wall=wall,U=U,phi=phi,r=r,alpha=alpha,delta=arccos(ab),
               a=arccos(a),b=arccos(min(1.,b)),folds=np.array([t0,t1]),f0=Q,f1=Q@F)


def terms(name,u):
    if name=='round':return u[3],u[4]
    if name=='edge':return u[5],u[6]
    if name=='arch':return u[5],0.
    if name=='slant':return 0.,u[5]
    return 0.,0.


def form(name,u,n=32,detail=False,fracs=(.125,.75,.125)):
    h,s=terms(name,u)
    p=profile(*codes(name,u),n,fracs,True)
    # 四层在轧制时对齐。相邻片材料坐标的正负号沿折缝镜像。
    v=np.tan(p.phi)*u[0]
    t=np.array([v,-v,v,-v])
    q=1+h*(1-t*t)+s*t
    p.scale=q
    p.wall*=q[:,:,None]
    if detail:return p
    return p.wall


def camera(y,v):
    # 视角三项用弧度，尺度为像素。可选第七项为透视系数。
    yaw,el,roll,mag,cx,cy=v[:6]
    k=v[6] if len(v)>6 else 0.
    X,Y,Z=np.moveaxis(y,-1,0)
    dx,dy=cos(yaw),sin(yaw)
    D=X*dx+Y*dy
    right=Y*dx-X*dy
    top=Z*cos(el)-D*sin(el)
    depth=Z*sin(el)+D*cos(el)
    px=mag/(1-k*depth)
    return np.stack([cx+px*(cos(roll)*right+sin(roll)*top),cy+px*(sin(roll)*right-cos(roll)*top)],-1)


if __name__=='__main__':
    for k in [1.2,2.,3.,4.]:
        for label,u in [('cone',[k]),('pyramid',[k,.10]),('arc',[k,0.,.80]),('lip',[k,.11,.4,.9,-.35])]:
            P=profile(*codes(label,u),detail=True)
            print(label,k,np.round(np.rad2deg([P.alpha,P.a,P.b,*P.folds]),1),P.wall[:,0,2].round(3))
            check(np.max(abs(P.wall[:,-1]-np.roll(P.wall[:,0],-1,axis=0)))<2.e-13)
            check(np.max(abs(np.linalg.norm(P.U,axis=2)-1))<1.e-12)
            if label=='pyramid':check(abs(P.delta-P.alpha)<2.e-14)
            if label=='cone':
                check(abs(np.sin(P.a)-2*P.alpha/pi)<1.e-13)
                check(abs(P.folds).max()<1.e-11)
