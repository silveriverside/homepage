"""用区间包住单位向量对角度的二阶导数，供逐段碰撞检查。"""
from mpmath import iv, mp
import csv
import math
from pathlib import Path
import sys

iv.dps=28
mp.dps=44
z=iv.mpf
root,sin,cos,ang=iv.sqrt,iv.sin,iv.cos,iv.atan2
here=Path(__file__).resolve().parent
angles=[[14,16,19],[11,20,19]]
rests=[[-12,18,23,5],[-1,-15,22,28],[-26,-29,31,24],[27,-21,-24,14]]


class Geometry:
    def __init__(self,group,route):
        d=group==3
        a=[z(q)/10 for q in angles[d]]
        a.append(2*iv.pi-sum(a))
        self.group=group
        self.route=route
        self.sigma=2*route-1
        self.c=list(map(cos,a))
        self.s=list(map(sin,a))
        self.p=self.s[0]*self.s[3]
        self.v=self.s[1]*self.s[2]
        self.j=self.p if d else self.v
        assert (self.p<self.v if d else self.v<self.p)
        self.d0=cos(a[0]+a[3])
        self.k=[z(q)/10 for q in ([3,1,10,6] if d else [10]*4)]
        self.r=[z(t)/10 for t in rests[group]]
        if route==1:
            self.limit=iv.pi
        else:
            lo,hi=((229847067609623,229847067609625) if d else
                   (197744075370657,197744075370659))
            n=10**14
            self.limit=z([lo,hi])/n
            assert self.eval(z(lo)/n,True)<0<self.eval(z(hi)/n,True)

    def eval(self,x,cut=False):
        p,v,j=self.p,self.v,self.j
        c1,c2,c3,c4=self.c
        S=self.sigma
        t,h=sin(x/2),cos(x/2)
        Z=root(j)*t
        d=self.d0+2*Z**2
        dd=j*sin(x)
        ddd=j*cos(x)

        def direct(k,sign):
            if k is j:
                return sign*x,z(sign),z(0)
            y=root(k-Z**2)
            a=sign*2*ang(Z,y)
            g=sign*root(j)*h/y
            h2=sign*root(j)*t*(j-k)/(2*y**3)
            return a,g,h2
        a1,g1,h1=direct(p,1)
        a3,g3,h3=direct(v,S)
        B=p*sin(a1)
        Bp=p*cos(a1)*g1
        Bpp=p*(cos(a1)*h1-sin(a1)*g1*g1)
        R=-v*sin(a3)
        Rp=-v*cos(a3)*g3
        Rpp=v*(sin(a3)*g3*g3-cos(a3)*h3)

        def pair(b,a,cb,ca,sign):
            X=b*a-R*B
            Y=b*B+R*a
            if cut:
                return Y
            if X.b<0:
                u=ang(-Y,-X)+sign*iv.pi
            else:
                u=ang(Y,X)
            L=b*b+R*R
            T=a*a+B*B
            G=(b*Rp+R*dd*cb)/L
            F=(a*Bp-B*dd*ca)/T
            H=(b*Rpp+R*ddd*cb-2*G*(R*Rp-b*dd*cb))/L
            J=(a*Bpp-B*ddd*ca-2*F*(B*Bp+a*dd*ca))/T
            return u,G+F,H+J
        b=pair(c3-d*c2,c1*d-c4,c2,c1,-1)
        f=pair(c2-d*c3,c4*d-c1,c3,c4,S)
        if cut:
            return b if self.group==3 else f
        a2,g2,h2=b
        a4,g4,h4=f
        return ((a1,a2,a3,a4),(g1,g2,g3,g4),(h1,h2,h3,h4))


def bound(group,route):
    geom=Geometry(group,route)
    s1,s2,s3,s4=geom.s
    # 第 2、4 折角的半角正弦成比例，只需确认较大那个严格递增。
    deeper=1 if group==3 else 3
    assert (s1*s2<s3*s4 if group==3 else s3*s4<s1*s2)
    sign=-1 if group==3 else geom.sigma
    grid=[]
    lowest=1e6
    leaves=0
    for i in range(16):
        high=[0.]*4
        def block(k,n):
            nonlocal lowest,leaves
            x=geom.limit*z([k,k+1])/n
            try:
                q,d,f=geom.eval(x)
            except (ValueError,ZeroDivisionError):
                assert n<2**24
                return block(k*2,n*2),block(k*2+1,n*2)
            if (sign*d[deeper]).a<=0 or any(abs(v).b>150 for v in f):
                assert n<2**24,(group,route,k,n,d[deeper],f)
                block(k*2,n*2)
                block(k*2+1,n*2)
                return
            leaves+=1
            lowest=min(lowest,float((sign*d[deeper]).a))
            values=[s2*abs(d[1]),s4*abs(d[0]),
                    s2*(abs(f[1])+d[1]**2),s4*(abs(f[0])+d[0]**2)]
            for j,v in enumerate(values):
                # 量化到 1/64 向上，独立检查严格包含。
                big=math.floor(64*float(v.b))+1
                assert v.b<z(big)/64
                high[j]=max(high[j],big)
        for k in range(32*i,32*(i+1)):
            block(k,512)
        grid.append(high)
    print('几何',group,route,'末段',leaves,'较大偶数折角的导数绝对值下界',round(lowest,7),'最大界',*[max(row[k] for row in grid)/64 for k in range(4)])
    return grid


def main():
    import json
    values=[[bound(g,b) for b in range(2)] for g in (2,3)]
    dst=here/'弦偏差上界.json'
    if '--write' in sys.argv:
        dst.write_text(json.dumps(values,indent=1)+'\n',encoding='utf-8')
    else:
        assert json.loads(dst.read_text(encoding='utf-8'))==values


if __name__=='__main__':
    main()
