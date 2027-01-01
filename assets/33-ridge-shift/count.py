"""按区间导数重新计数。无需调用 JavaScript 的折角或驻点搜索。
用单位射线夹角对应的两个复数求辐角以及一二阶导数。
"""
from mpmath import iv, mp
import csv
import math
from pathlib import Path
from functools import lru_cache
import sys
import numpy as np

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

    def terms(self,x):
        q,g,h=self.eval(x)
        A=[]
        for direction in (1,-1):
            F=[w*(direction*u-r)*b for w,u,r,b in zip(self.k,q,self.r,g)]
            G=[w*(b*b+(u-direction*r)*f) for w,u,r,b,f in zip(self.k,q,self.r,g,h)]
            A.extend((F,G))
        return A

def count(group,route,matrix):
    geom=Geometry(group,route)
    A=np.array(matrix,dtype=np.int64)
    # 每个系数先用区间端点向外取整。总系数不超过 1984，绝对和须小于 2**63。
    scale=10**10
    stats=[0,0,0]
    def bounds(arr):
        left=[]
        right=[]
        for row in arr:
            l,r=[],[]
            for q in row:
                a=q*scale
                x=int(a.a)-1
                y=int(a.b)+1
                assert x<=a and a<=y
                if max(abs(x),abs(y))>2**51:
                    raise OverflowError
                l.append(x)
                r.append(y)
            left.append(l)
            right.append(r)
        return np.array(left,dtype=np.int64).T,np.array(right,dtype=np.int64).T

    @lru_cache(maxsize=512)
    def endpoint(num,den):
        stats[2]+=1
        r=geom.terms(geom.limit*num/den)
        L,H=bounds([r[0],r[2]])
        a,b=A@L,A@H
        assert ((a>0)|(b<0)).all(),("端点符号不定",group,route,num,den)
        return (a>0)
    end=endpoint(1,1)
    counts=end[:,1].astype(int)+(~end[:,0]).astype(int)
    roots=np.zeros((len(A),2),dtype=np.int64)

    def step(k,N,sel,depth):
        stats[0]+=1
        stats[1]=max(stats[1],depth)
        assert depth<22,(group,route,k,N,sel[:4])
        sub=A[sel,:]
        try:
            lo,hi=bounds(geom.terms(geom.limit*z([k,k+1])/N))
            p,q=sub@lo,sub@hi
            pending=np.zeros(len(sel),dtype=bool)
            for j in (0,1):
                F,G=j*2,j*2+1
                unknown=(p[:,F]<=0)&(q[:,F]>=0)
                pending|=unknown&(p[:,G]<=0)&(q[:,G]>=0)
            resolved=sel[~pending]
            if len(resolved):
                L=endpoint(k,N)[resolved]
                H=endpoint(k+1,N)[resolved]
                # x 为负的一支按从左到右的顺序记低点。
                roots[resolved,0]+=(~L[:,0])&H[:,0]
                roots[resolved,1]+=(~H[:,1])&L[:,1]
            if pending.any():
                sel=sel[pending]
            else:
                return
        except (OverflowError,ValueError,ZeroDivisionError):
            pass
        step(k*2,2*N,sel,depth+1)
        step(k*2+1,2*N,sel,depth+1)

    assert np.max(A.sum(axis=1))<=1984
    for k in range(64):
        step(k,64,np.arange(len(A)),0)
    # 正负两面在 x=0 处相接，另查平片导数非零。
    assert np.array_equal(endpoint(0,1)[:,0],endpoint(0,1)[:,1])
    counts+=roots.sum(axis=1)
    print("区间",group,route,"段数、附加层数、端点数",stats,"最小与最大",counts.min(),counts.max(),flush=True)
    return counts,stats


def main():
    with (here/"裁边枚举.csv").open(encoding="utf-8") as h:
        rows=list(csv.reader(h))[1:]
    assert len(rows)==15376
    proof=[]
    for group in range(4):
        part=[r for r in rows if r[0]=="abcd"[group]]
        assert len(part)==3844
        matrix=[]
        for i,row in enumerate(part):
            m,n,a,b=map(int,row[1:5])
            assert (m,n,a,b)==(i//124+2,i//4%31+2,i//2%2,i%2)
            L=[0]*4
            for j in range(m):
                L[2*((j+a)%2)]+=n-1
            for j in range(n):
                L[2*((j+b)%2)+1]+=m-1
            assert list(map(int,row[5:9]))==L
            matrix.append(L)
        for side in (0,1):
            result,stats=count(group,side,matrix)
            for i,q in enumerate(result):
                assert int(part[i][9+side])==q,(group,side,part[i],q)
            proof.append(["abcd"[group],side+1,len(part),*stats,int(result.min()),int(result.max())])
    header=["图组","支路","配置数","区间节点数","最深附加二分层","核对端点数","最少停点","最多停点"]
    f=here/"计数复核.csv"
    if "--write" in sys.argv:
        with f.open("w",encoding="utf-8",newline="") as h:
            csv.writer(h,lineterminator="\n").writerows([header,*proof])
    else:
        with f.open(encoding="utf-8") as h:
            checked=list(csv.reader(h))
        assert checked==[header,*[list(map(str,row)) for row in proof]]
    print("两种方法的 15,376 份整片记录逐支一致。")


if __name__=="__main__":
    main()
