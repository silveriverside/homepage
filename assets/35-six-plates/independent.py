# coding: utf-8
"""用实体高斯点的位移系数和解析速度，独立积分到第一个折返或止挡。"""
from pathlib import Path
from math import sin,cos,sqrt,atan2,pi,radians,degrees,atan
from itertools import product
import csv,sys
import numpy as np
from scipy.integrate import solve_ivp
from scipy.optimize import brentq

here=Path(__file__).resolve().parent
def read(name):
    with (here/(name+'.csv')).open(encoding='utf-8') as f:
        return list(csv.reader(f))[1:]

def save(name,head,rows):
    f=here/(name+'.csv')
    if '--write' in sys.argv:
        with f.open('w',encoding='utf-8',newline='') as fp:
            csv.writer(fp,lineterminator='\n').writerows([head,*rows])
    else:
        r=read(name)
        assert len(rows)==len(r)
        for a,b in zip(rows,r):
            assert len(a)==len(b)
            for u,v in zip(a,b):
                assert str(u)==v or abs(float(u)-float(v))<3e-8

a=(1.1,2.,1.9,2*pi-5.)
A,B,C,D=map(sin,a)
a1,a2,a3,a4=map(cos,a)
p=A*D
v=B*C
d0=cos(a[0]+a[3])
k0=(.3,.1,1.,.6)
rest=(2.7,-2.1,-2.4,1.4)

def field(x):
    T=sin(.5*x)
    Z=p*T*T
    d=d0+2*Z
    y=sqrt(v-Z)
    R=2*sqrt(p)*T*y
    L=p*sin(x)
    Hp=sqrt(p)*cos(.5*x)*(v-2*Z)/y
    Lp=p*cos(x)
    def aux(b,j,db,dj):
        q=atan2(b*L+R*j,b*j-R*L)
        if q>pi/2:q-=2*pi
        g=(b*Hp+R*L*db)/(b*b+R*R)+(j*Lp-L*L*dj)/(j*j+L*L)
        return q,g
    y2,e=aux(a3-d*a2,a1*d-a4,a2,a1)
    y4,f=aux(a2-d*a3,a4*d-a1,a3,a4)
    y3=-2*atan2(sqrt(p)*T,y)
    q=(x,y2,y3,y4)
    z=a1*a2-A*B*cos(y2)
    u=e*(a2*a3-d)/C
    b=(a4*a3-z)/C
    terms=(e*e*B*B,D*D,e*(d*z-a1*a3),e*e,1.,(u*u+b*b-2*a3*u*b)/(C*C))
    g=(1.,e,-sqrt(p)*cos(.5*x)/y,f)
    return q,g,terms

def weights(cols,rows,fixed,h,g,rule,relative=None):
    # 以各板未切边时的内角和边长建立 2×2×2 积分点，按法向厚度积分。
    def coords(w,anchor):
        return [sum(w[1:j:2])-sum(w[1:anchor:2]) for j in range(len(w))]
    px,py=coords(cols,fixed[0]),coords(rows,fixed[1])
    m=len(cols)
    gauss=[-1/sqrt(3),1/sqrt(3)]
    coeff=np.zeros(6)
    mm=area=0.
    if rule==0:h=g=0.
    for j,l in enumerate(rows):
        for i,w in enumerate(cols):
            ix,iy=i%2,j%2
            k=ix+2*iy
            s=(A,B,D,C)[k]
            area+=w*l*s
            pad=g/25./s
            x=pad*(i>0)
            y=pad*(j>0)
            W=w-x-pad*(i<m-1)
            H=l-y-pad*(j<len(rows)-1)
            assert min(W,H)>0
            dm=W*H*s*(relative[j*m+i] if relative is not None else 1.)
            mm+=dm
            for z1,z2,z3 in product(gauss,repeat=3):
                u=px[i]+ix*(x+.5*(1+z1)*W)
                v=py[j]+iy*(y+.5*(1+z2)*H)
                t=z3*h/50.
                coeff[:3]+=dm*np.array([u*u,v*v,2*u*v])/8
                if k>0: coeff[k+2]+=dm*t*t/8
    if rule==2:coeff*=area/mm
    return tuple(coeff),area,mm

def solve(m,ks,c,h,g,tmax=1000.):
    cap=2*atan(2*g/h)
    right=brentq(lambda x:-field(x)[0][1]-cap,.0,2.29847,xtol=1e-14)
    def terms(x):
        q,z,V=field(x)
        F=sum(w*(a-b)*r for w,a,b,r in zip(ks,q,rest,z))
        G=sum(a*b for a,b in zip(m,V))
        return F,G
    def ode(t,u):
        x,w,energy=u
        F,M=terms(x)
        return [w/sqrt(M),-F/sqrt(M)-c*w,c*w*w]
    def limit(t,u):return right-u[0]
    def turning(t,u):return u[1]
    turning.direction=-1
    turning.terminal=limit.terminal=True
    def path(t,u,events):
        return solve_ivp(ode,(t,tmax),u,method='DOP853',events=events,
                         max_step=.75,atol=2e-13,rtol=2e-12)
    r=path(0.,[0.,0.,0.],[limit,turning])
    assert r.status==1
    crash=bool(len(r.t_events[0]))
    x,w,heat=r.y[:,-1]
    last=r.t[-1]
    stop=crash and terms(right)[0]<0
    impact=.5*w*w if crash else 0.
    if stop:
        end=right
    else:
        s=path(last,[x,0.,heat],None)
        assert s.success
        end,w,heat=s.y[:,-1]
        assert abs(w)<1e-7 and abs(terms(end)[0])<1e-7 and np.max(s.y[0])<right+1e-9
    label='止挡' if stop else '前谷' if end<1.18 else '中谷'
    return degrees(right),degrees(x),last,crash,impact,heat,label,degrees(end)

def sample(plan,num):
    import itertools
    ids=list(itertools.permutations((1,0,-1)))
    # 两个等价排列的组内次序与字典序无关，按第一行实际读数取值。
    x=[1.]*8 if plan!=2 else [.2,1.1,1.8,1.1,1.8,1.1,.2,.7]
    y=[[1.,1.41,1.,.59]*2,[1.]*8,[1.4,1.3,.2,1.3,1.4,.4]][plan]
    row=[1,5 if plan<2 else 3]
    rel=np.ones(len(x)*len(y))
    for i,t in enumerate(ids[num]):
        for r,j in zip(row,[1,-1]):
            rel[8*r+2*i+1]+=j*.25*t
    fixed=(4,6 if plan<2 else 4)
    m,area,mass=weights(x,y,fixed,.3,1.5,2,rel)
    k=[(28. if plan!=2 else 20.5)*w for w in k0]
    return m,k

def main():
    records=[]
    for row in read('六块板的松手'):
        if int(row[5])!=192:continue
        plan,num,c=int(row[0]),int(row[1]),float(row[3])
        m,k=sample(plan,num)
        ini=[r for r in read('六块板的惯量') if (int(r[0]),int(r[1]))==(plan,num)][0]
        assert np.max(np.abs(np.array(ini[4:7],float)-np.array(m[:3])))<1e-9
        right,x,last,crash,impact,heat,label,end=solve(m,k,c,.3,1.5)
        err=[abs(a-float(row[j])) for a,j in zip((right,x,last,impact,heat,end),(8,11,10,13,14,19))]
        assert int(row[12])==int(crash) and label==row[18]
        assert max(err[:5])<8e-6 and err[5]<1e-5,(num,err)
        records.append([plan,num,right,x,last,int(crash),impact,heat,label,end,*err])
    assert len(records)==18
    save('独立积分',['试片','排法','止挡度','首折返度','首折返时刻','撞到','撞击损失','阻尼损失','落点','末角度','止挡差','折返差','时刻差','撞击损失差','阻尼损失差','末角差'],records)
    print(len(records),'最大差',np.max(np.array([r[-6:] for r in records]),axis=0))

if __name__=='__main__':
    main()
