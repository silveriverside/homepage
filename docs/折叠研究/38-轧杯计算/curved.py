"""四个扇面可各有自己的球面曲率。先在球面上接好四边，再逐条放回弧线。
这里只给成形几何，不推断实际工具力。
"""
from shell import *


def positions(k,split,G,h,s,n=32,detail=False):
    alpha=sector(k)
    G=np.asarray(G,float)
    w=np.hypot(alpha,G)
    R=alpha/w
    v=R*sin(w*.5)
    half=sqrt(1-v*v)
    cc=1-2*v*v
    a=split*alpha
    x,y=sin(a),cos(a)
    P=np.array([[x,0.,y],[0.,0.,0.],[-x,0.,y],[0.,0.,0.]])
    for i,j,sign in [(0,1,1.),(3,2,-1.)]:
        u=(cc[i]-cc[j])/(2*x)
        z=(cc[i]+cc[j])/(2*y)
        d=1.-u*u-z*z
        check(d>=-1.e-12,'球面四边形无法闭合')
        P[1 if i==0 else 3]=[u,sign*sqrt(max(0.,d)),z]
    Q=np.roll(P,-1,axis=0)
    C=(Q+P)/(2*half[:,None])
    T=(Q-P)/(2*v[:,None])
    B=np.cross(C,T)
    u=(np.arange(n+1)/n-.5)[None,:]
    t=w[:,None]*u
    f=R[:,None]*(cos(t)-cos(.5*w[:,None]))/half[:,None]
    x=half[:,None]+(R*cos(w*.5))[:,None]*f
    y=R[:,None]*sin(t)
    z=(-G/w)[:,None]*f
    D=C[:,None,:]*x[:,:,None]+T[:,None,:]*y[:,:,None]+B[:,None,:]*z[:,:,None]
    phi=alpha*u
    U=np.tan(phi)*k*np.array([[1.],[-1.],[1.],[-1.]])
    scale=1+h*(1-U*U)+s*U
    wall=D*(scale/cos(phi))[:,:,None]
    if not detail:return wall
    tangent=(R*cos(w*.5)/half)[:,None]*C-(G/(w*half))[:,None]*B
    start=T*cos(.5*w)[:,None]+tangent*sin(.5*w)[:,None]
    end=T*cos(.5*w)[:,None]-tangent*sin(.5*w)[:,None]
    prev=np.roll(end,1,axis=0)
    angles=np.arctan2(dot(P,np.cross(prev,start)),dot(prev,start))
    return Bag(alpha=alpha,delta=arccos(cc),P=P,a=a,width=np.arccos(np.clip(P[1]@P[3],-1.,1.)),
               wall=wall,U=D,scale=scale,phi=phi[0],folds=angles,T0=start,T1=end)


def from_round(x):
    k,s,g,h,r=x
    geom=form('round',x,detail=True)
    return np.array([k,geom.a/geom.alpha,g,g,g,g,h,r])


def surface(v,n=32,detail=False):
    return positions(v[0],v[1],v[2:6],v[6],v[7],n,detail)


def tests():
    for k in [1.2,2.,2.8,4.2]:
        for g in [-.6,0.,1.,sweep(k)]:
            v=[k,.1,g,.04,-.02]
            z=from_round(v)
            a=surface(z,detail=True)
            q=form('round',v,detail=True)
            check(np.max(abs(q.wall-a.wall))<2.e-13)
            check(np.max(abs(q.folds-a.folds.reshape(2,2)))<2.e-13)
    print('圆弧与球面输运一致')

if __name__=='__main__':tests()
