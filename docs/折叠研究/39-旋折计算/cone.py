"""用同一块平面材料裁出中心多边形、锥面扇片和反射折痕，逐面检查等距与接缝。"""
import sys
from pathlib import Path
import numpy as np
from scipy.optimize import brentq
from types import SimpleNamespace as Bag


def need(cond,msg='复核未通过'):
    if not cond:raise ArithmeticError(msg)


def norm(v):
    return np.linalg.norm(v,axis=-1)


def unit(v):
    return v/norm(v)[...,None]


def cross2(a,b):
    return a[...,0]*b[...,1]-a[...,1]*b[...,0]


def area(x):
    return .5*np.sum(cross2(x,np.roll(x,-1,axis=0)))


def rot(a,side=1):
    c,s=np.cos(a),np.sin(a)
    return np.array([[c,-s,0.],[s,c,0.],[0.,0.,float(side)]])


def reflection(n):
    return np.eye(3)-2.*np.outer(n,n)


E=np.array([1.,0.,0.])


class Fan:
    def __init__(self,arms=6,half=50.,count=36,hand=1,gamma=None):
        need(arms>=4 and arms%2==0 and 0.<half<90. and count>=3 and abs(hand)==1)
        self.m=m=arms
        self.a=a=2.*np.pi/m
        self.O=np.array([-.5,.5/np.tan(a/2),0.])
        self.Q=rot(a,-1)
        self.corners=np.array([self.frame(j)@self.O for j in range(m)])
        self.count=count
        self.half=half
        self.r=np.linalg.norm(self.O)
        self.dt=a/count
        angle=np.deg2rad(half)
        # 平纸相邻两条母线夹角 dt。空间小圆弧用弦长相等求参数步长。
        self.dphi=2.*np.arcsin(np.sin(.5*self.dt)/np.sin(angle))
        need(self.dphi*count<np.pi,'此条件下的母线会折返')
        self.directions=np.column_stack((np.cos(np.linspace(0.,a,count+1)),np.sin(np.linspace(0.,a,count+1))))
        if gamma is None:
            candidates=self.roots()
            choices=[u for u in candidates if u*hand>0]
            need(len(choices)>0,'找不到相接的锥面')
            gamma=min(choices,key=abs)
        self.gamma=float(gamma)
        z=self.fan(self.gamma)
        self.g=z.g
        self.normal=z.normal
        self.R=self.Q@reflection(self.normal)
        self.seam=z.slope
        self.deviation=z.err
        need(norm(self.R@E-self.g[-1])<5.e-13,'末条母线没有接起')
        need(np.max(abs(norm(np.diff(self.g,axis=0))-2*np.sin(self.dt/2)))<1.e-12)

    def frame(self,i):
        return rot(i*self.a,(-1)**i)

    def fan(self,gamma):
        b=np.deg2rad(self.half)
        q=np.deg2rad(gamma)
        t=self.dphi*np.arange(self.count+1)
        B=np.sin(b)
        A=np.cos(b)
        V=np.array([0.,np.cos(q),np.sin(q)])
        W=np.cross(E,V)
        G=np.outer(A*A+B*B*np.cos(t),E)+np.outer(B*np.sin(t),V)+np.outer(A*B*(1.-np.cos(t)),W)
        normal=unit(self.Q.T@G[-1]-E)
        N0=unit(np.cross(G[0],G[1]))
        N1=unit(np.cross(G[-2],G[-1]))
        a=self.Q@reflection(normal)@N0
        mismatch=norm(a-N1)
        slope=np.arctan2(np.dot(G[-1],np.cross(N1,a)),np.dot(N1,a))
        return Bag(g=G,normal=normal,err=mismatch,slope=slope)

    def roots(self):
        f=lambda x:self.fan(x).slope
        t=np.linspace(-88.,88.,89)
        y=list(map(f,t))
        out=[]
        for j in range(len(t)-1):
            if y[j]*y[j+1]>0:continue
            z=brentq(f,t[j],t[j+1],xtol=1.e-12)
            if self.fan(z).err<1.e-9 and not any(abs(z-a)<1.e-7 for a in out):out.append(z)
        return out


def cut(P,z):
    # 返回 z ≥ 0 半平面。传入的值在这个多边形内仿射。
    if not len(P):return P
    z=z.copy()
    z[abs(z)<5.e-12]=0.
    use=z>=0.
    if use.all():return P
    if not np.any(z>0.):return P[:0]
    Q=[]
    for j in range(len(P)):
        if z[j]*z[j-1]<0.:
            t=z[j-1]/(z[j-1]-z[j])
            Q.append(P[j-1]+t*(P[j]-P[j-1]))
        if use[j]:Q.append(P[j])
    return np.asarray(Q)


def outline(radius=2.,ratio=1.,dx=0.,dy=0.,power=2.,turn=0.,edges=144):
    a=np.linspace(0.,2*np.pi,edges,endpoint=False)
    x=np.stack((np.cos(a),np.sin(a)),axis=1)
    x/=np.sum(abs(x)**power,axis=1)[:,None]**(1./power)
    x=x*np.array([radius,radius*ratio])@rot(np.deg2rad(turn))[:2,:2].T
    return x+np.array([dx,dy])


class Piece:
    def __init__(self,c,P):
        self.c=c
        self.P=P
        R=np.roll(P,-1,axis=0)-P
        need(np.min(cross2(R,np.roll(R,-1,axis=0)))>=-1.e-10,'试片需凸边界')
        for O in c.corners:
            need(np.min(cross2(R,O[:2]-P))>1.e-10,'中心多边形落到裁边上')
        self.points=[]
        self.lookup={}
        self.Y=[]
        self.faces=[]
        self.tags=[]
        self.gap=0.
        self.adjust=0.
        self.build(c,P)

    def add(self,x,y):
        key=tuple(np.rint(x*1.e9).astype(int))
        idx=self.lookup.get(key)
        if idx is None:
            idx=len(self.points)
            self.lookup[key]=idx
            self.points.append(x)
            self.Y.append(y)
        else:self.gap=max(self.gap,norm(self.Y[idx]-y))
        return idx

    def patch(self,flat,space,tag):
        if len(flat)<3 or area(flat)<1.e-14:return
        ix=[self.add(a,b) for a,b in zip(flat,space)]
        if len(flat)>3:
            best=max(range(len(flat)),key=lambda i:min(cross2(flat[(i+j)%len(flat)]-flat[i],
                          flat[(i+j+1)%len(flat)]-flat[i]) for j in range(1,len(flat)-1)))
            ix=ix[best:]+ix[:best]
        for j in range(1,len(ix)-1):
            face=(ix[0],ix[j],ix[j+1])
            if len(set(face))==3:
                self.faces.append(face)
                self.tags.append(tag)

    def build(self,c,P):
        self.patch(c.corners[:,:2],c.corners,(-1,-1,0))
        for i in range(c.m):
            O=c.corners[i,:2]
            U=c.frame(i)[:2,:2]
            for j in range(c.count):
                mat=c.directions[j:j+2]@U.T
                bot,top=mat
                block=cut(P,cross2(bot,P-O))
                block=cut(block,cross2(block-O,top))
                need(len(block)>=3)
                B=c.g[j:j+2].T@np.linalg.inv(mat.T)
                off=np.zeros(3)
                for k in range(20):
                    space=(block-O)@B.T+off
                    z=(space-E)@c.normal
                    A=cut(block,z)
                    if len(A)>2:
                        Y=((A-O)@B.T+off+c.O)@c.frame(i-k).T
                        self.patch(A,Y,(i,j,k))
                    block=cut(block,-z)
                    if len(block)<3:break
                    # 在前一个扇片的坐标系中继续。相邻锥面共用的直线段必须逐点吻合。
                    off=c.R@(off-E)
                    B=c.R@B
                else:raise ArithmeticError('反射次数过多')
        self.x=np.column_stack((np.array(self.points),np.zeros(len(self.points))))
        self.y=np.array(self.Y)
        self.tri=np.array(self.faces,dtype='i')
        self.group=np.array(self.tags,dtype='i')
        self.validate()

    def validate(self):
        x,y,t=self.x,self.y,self.tri
        V=x[t]
        a,b,c=V.transpose(1,0,2)
        A=.5*cross2(b-a,c-a)
        self.area=A
        need(min(A)>0.,'有方向错误的面片')
        self.miss=np.sum(A)-area(self.P)
        need(abs(self.miss)<1.e-8,'裁片面积误差过大')
        side={}
        inside=[]
        for j,(a,b,c) in enumerate(t):
            for v,w,k in ((a,b,c),(b,c,a),(c,a,b)):
                need((v,w) not in side)
                if (w,v) in side:
                    u,i=side.pop((w,v))
                    inside.append((v,w,k,u,j,i))
                else:side[v,w]=(k,j)
        self.H=np.array(inside)
        self.edge=np.array(list(side))
        E=1+len(t)-(len(self.H)+len(side))
        self.euler=len(x)+E-1
        a,b=np.concatenate((self.H[:,:2],self.edge)).T
        self.stretch=np.max(abs(norm(x[a]-x[b])-norm(y[a]-y[b])))
        need(self.euler==1 and len(set(self.edge[:,0]))==len(self.edge),'展开图存在内缝')
        need(self.gap<1.e-7 and self.stretch<1.e-7,'接缝不合')
        pairs=self.group[self.H[:,4:]]
        self.core=np.any(pairs[:,:,0]<0,axis=1)&np.any(pairs[:,:,0]>=0,axis=1)
        self.fold=(pairs[:,0,0]==pairs[:,1,0])&(pairs[:,0,2]!=pairs[:,1,2])
        self.seams=(pairs[:,0,0]!=pairs[:,1,0])&~self.core

    def angles(self,Y=None):
        y=self.y if Y is None else Y
        x,v,a,b=y[self.H[:,:4]].transpose(1,0,2)
        u=unit(v-x)
        n1=unit(np.cross(u,a-x))
        n2=unit(np.cross(b-x,u))
        return np.arctan2(inner(u,np.cross(n2,n1)),inner(n1,n2))


def inner(x,y):return (x*y).sum(axis=-1)
