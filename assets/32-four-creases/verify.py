"""独立角度解。按论文图 2 重新录入参数，用 45 位数复核折角、惯量、驻点和计数。"""
from mpmath import mp
from pathlib import Path
import csv
import sys

mp.dps = 45
N, pi, sin, cos, root, angle = mp.mpf, mp.pi, mp.sin, mp.cos, mp.sqrt, mp.atan2
D = 180/pi
here = Path(__file__).resolve().parent


def inputs(i):
    p = i//4 if i < 16 else 3
    a = [14, 16, 19] if p < 3 else [11, 20, 19]
    k = [10]*4 if p < 3 else [3, 1, 10, 6]
    r = [[-12,18,23,5], [-1,-15,22,28], [-26,-29,31,24], [27,-21,-24,14]][p]
    a, k, r = ([N(x)/10 for x in v] for v in (a,k,r))
    if i < 16:
        if i%4 in (1,3):
            a = [mp.nint(x*D)/D for x in a]
        if i%4 in (2,3):
            r = [mp.nint(x*D)/D for x in r]
    else:
        j = (i-16)//4
        v = N([-5,-1,1,5][i%4])/10/D
        if j<3:
            a[j] += v
        else:
            r[j-3] += v
    a.append(2*pi-sum(a))
    return a,k,r


def independent(i, sigma):
    a,k,r = inputs(i)
    c1,c2,c3,c4 = map(cos,a)
    s1,s2,s3,s4 = map(sin,a)
    p,v = s1*s4,s2*s3
    j = min(p,v)
    rj = root(j)
    d0 = cos(a[0]+a[3])
    A = [(2*h-sin(2*h))/(4*sin(h)**2) for h in a]
    H = (s3-a[2]*c3)/(2*s3*s3)
    m,n = (A[1]+A[2])*s2*s2/4,(A[2]+A[3])*s4*s4/4

    def alt(x, limit=False, show=False):
        t,h = sin(x/2),cos(x/2)
        z = rj*t
        u = root(p-z*z) if p!=j else rj*h
        y = root(v-z*z) if v!=j else rj*h
        d = d0+2*z*z
        B,R = 2*z*u,-sigma*2*z*y
        bd,rd = j*sin(x),rj*h
        a1,g1 = (x,1) if p==j else (2*angle(z,u),rd/u)
        a3,g3 = (sigma*x,sigma) if v==j else (sigma*2*angle(z,y),sigma*rd/y)
        bp = p*cos(a1)*g1
        rp = -v*cos(a3)*g3

        def arg(b,a,cb,ca,side):
            X = b*a-R*B
            Y = b*B+R*a
            Q = angle(Y,X)
            if limit and abs(Q)>pi/2:
                Q = side*mp.sign(x)*abs(Q)
            g = ((b*rp+R*bd*cb)/(b*b+R*R)+(a*bp-B*bd*ca)/(a*a+B*B))
            return Q,g,X,Y

        a2,g2,X2,Y2 = arg(c3-d*c2,c1*d-c4,c2,c1,-1)
        a4,g4,X4,Y4 = arg(c2-d*c3,c4*d-c1,c3,c4,sigma)
        q = [a1,a2,a3,a4]
        if show:
            return Y2,Y4
        h = [u-w for u,w in zip(q,r)]
        E = sum(t*y*y for t,y in zip(k,h))/2
        F = sum(t*y*g for t,y,g in zip(k,h,(g1,g2,g3,g4)))
        M = m*g2*g2+n*g1*g1+H*g2*g1*(d*(c1*c2-X2/(1-d*d))-c1*c3)/2
        return E,F,M,q
    return alt


def search(alt,sigma,div=208):
    def signs(x):
        Y,Z = alt(x,show=True)
        return -Y,sigma*Z
    stop = pi
    for k in range(1,65):
        x=k*pi/64
        for i,side in enumerate(signs(x)):
            if side<0:
                z=mp.findroot(lambda q: signs(q)[i],(x-pi/64,x),solver="anderson")
                stop=min(stop,z)
        if stop < pi:
            break
    out=[]
    old=-stop
    force=lambda x: alt(x,limit=True)[1]
    val=force(old)
    out.append((old,"稳定止挡" if val>0 else "向内松开"))
    for k in range(1,div+1):
        x=stop*(2*k-div)/div
        y=force(x)
        if val*y<=0:
            q=mp.findroot(force,(old,x),solver="anderson")
            assert old<=q<=x
            assert abs(mp.diff(lambda v: alt(v)[0],q))<N("1e-34")
            out.append((q,"内谷" if val<0 else "内峰"))
        old,val=x,y
    out.append((stop,"稳定止挡" if val<0 else "向内松开"))
    return out


def compare():
    with (here/"平衡点.csv").open(encoding="utf-8") as f:
        lines=list(csv.reader(f))[1:]
    count=0
    err=[0,0,0,0]
    for i in range(44):
        for path,sigma in [("I",-1),("II",1)]:
            alt=independent(i,sigma)
            rows=search(alt,sigma)
            goals=[x for x in lines if int(x[0])==i and x[5]==path]
            assert len(rows)==len(goals),(i,path,len(rows),len(goals))
            for (x,name),r in zip(rows,goals):
                E,F,M,q=alt(x,limit=True)
                assert name==r[9]
                v=[abs(x-N(r[8])),abs(E-N(r[14])),abs(M-N(r[15])),max(abs(y*D-N(w)) for y,w in zip(q,r[10:14]))]
                assert max(v)<N("1e-9"),(i,path,r,v)
                err=list(map(max,err,v))
                count+=1
    print("复核支路 88，共",count,"项。几何角、势能、质量、四折角度数最大差",*[float(k) for k in err])


def threshold(write=False):
    # 当第一自然折角增加 delta 弧度，这条支路的势能导数整体减 0.3 delta。
    a=independent(12,-1)
    stiffness=N(3)/10
    F=lambda x:a(x)[1]
    G=lambda x:mp.diff(F,x)
    xc=mp.findroot(G,(N("1.91"),N("1.93")))
    dc=F(xc)/stiffness*D
    assert mp.diff(G,xc)<0
    print("浅谷与相邻峰的合并角度与自然角增量",mp.nstr(xc*D,22),mp.nstr(dc,22))
    res=[]
    for delta in [0,N("0.1"),N("0.3"),N("0.4"),N("0.43")]+[dc-N(10)**(-k) for k in range(3,13)]:
        t=delta/D
        slope=lambda x:F(x)-stiffness*t
        gap=root(2*stiffness*(dc-delta)/D/(-mp.diff(G,xc)))
        q=mp.findroot(slope,(xc-gap*2,xc-gap/2))
        p=mp.findroot(slope,(xc+gap/2,xc+gap*2))
        height=a(p)[0]-a(q)[0]-stiffness*t*(p-q)
        assert q<xc<p and height>0
        e=dc-delta
        res.append([delta,e,q*D,p*D,(p-q)*D,height,(p-q)*D/root(e),height/e**N('1.5')])
    title=["第一自然折角增量度","距离合并增量度","谷位度","峰位度","间距度","峰谷能差","间距除以距离平方根","能差除以距离的1.5次方"]
    f=here/"浅谷消失.csv"
    body=[[mp.nstr(v,24) for v in line] for line in res]
    if write:
        with f.open("w",encoding="utf-8",newline="") as h:
            csv.writer(h,lineterminator="\n").writerows([title,*body])
    else:
        with f.open(encoding="utf-8",newline="") as h:
            check=list(csv.reader(h))
        assert check[0]==title and len(check)==len(body)+1
        for r,s in zip(check[1:],body):
            assert len(r)==len(s)
            assert all(abs(N(a)-N(b))<=N("1e-17")*abs(N(b)) for a,b in zip(r,s))
    print("趋势行数",len(body),"初值",body[0][2:6],"末端系数",body[-1][-2:])

if __name__=="__main__":
    threshold("--write" in sys.argv)
    if "--quick" not in sys.argv:
        compare()
