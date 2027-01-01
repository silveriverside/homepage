"""对称纸样单段匀弯的极小值位置。可选复查用 python-flint 0.9.0。"""
from flint import arb as R, ctx
ctx.prec=110
pi=R.pi()
zero,one=R(0),R(1)
quarter=pi/4
target=quarter.cos()


def require(b,s):
    if not b:
        raise ArithmeticError(s)


def chord(L):
    # 0 < L ≤ π/2，求 T。
    def f(t):
        return L.cos()*t.cos()+L*L.sin()*t.sin()/t-target
    lo,hi=L,pi
    for _ in range(59):
        t=(lo+hi)/2
        z=f(t)
        if z < zero:
            hi=t
        else:
            require(z > zero,'升精度后再比较')
            lo=t
    require(f(hi) < zero and f(lo) > zero, '弦长')
    return lo.union(hi)


# tan x 的非负系数 a_n ≤ 2^(−n)，来自 y′=1+y²。
a=[one]
for n in range(1,26):
    a.append(sum(x*y for x,y in zip(a,reversed(a)))/(2*n+1))


def small(x):
    z=x*x
    u=zero
    for n in range(len(a)-1,-1,-1):
        u=u*z+a[n]/((2*n+2)*(2*n+3))
    # 区间取整时 x 的上端可能略大于 π/4，用略大的常数统一界定尾项。
    require(abs(x) < R('.81'), '级数区间过大')
    q=R('.81')**2/2
    tail=R('.81')**3*q**len(a)/(1-q)
    return u*x*z+zero.union(tail)


def integral(L,right):
    return 2*small(quarter)-small(pi/2-L) if right else small(L)


def curve(p,T,base,right):
    L=p*pi/2
    C,S=L.cos(),L.sin()
    D,U=T.cos(),T.sin()
    H=L*base+integral(L,right)
    K=(T/L)**2-1
    dL=-S*D+(S+L*C)*U/T
    dT=-C*U+L*S*(T*D-U)/(T*T)
    dK=2*T/(L*L)*(-dL/dT-T/L)
    at=base-(S if right else C).log()
    return 2*K*H,pi*(K*at+dK*H)


def certify(denominator,lo,hi):
    base=(R(denominator)/2).log()
    lo,hi=R(lo),R(hi)
    mid=(lo+hi)/2
    E,_=curve(mid,chord(mid*pi/2),base,True)
    # p ≤ 1/4 时，T ≥ π/4。E ≥ π log(1/2r) (1/(4p)-p)。
    require(E < 3*pi*base/4,'左端下界')
    count=0

    def split(p,q,A,B,sign,right,depth=0):
        nonlocal count
        if q-p < R('.007'):
            energy, slope = curve(p.union(q), A.union(B),base,right)
            if slope*sign > zero:
                count+=1
                return
        require(depth<48,'导数符号未定')
        m=(p+q)/2
        M=chord(m*pi/2)
        split(p,m,A,M,sign,right,depth+1)
        split(m,q,M,B,sign,right,depth+1)

    for x,y,s,r in [(one/4,one/2,-1,False),(one/2,lo,-1,True),(hi,one,1,True)]:
        split(x,y,chord(x*pi/2),chord(y*pi/2),s,r)
    energy,_=curve(lo.union(hi),chord(lo*pi/2).union(chord(hi*pi/2)),base,True)
    print('半径 1/'+str(denominator),'占比',float(lo),float(hi),'面能',energy,'分区数',count)



def alternatives():
    import runpy
    from pathlib import Path
    src=runpy.run_path(str(Path(__file__).with_name('区间复查.py')))
    # 只比较这两张确定的纸样，不声称已找出最优分布。
    for d in src['DESIGNS'][15:17]:
        require(d['beta']==90 and d['phi']==0 and len(d['bands'])==1,'纸样条件')
        P=src['as_profile'](d['bands'][0])
        k=src['solve'](P,2*quarter)
        widths=d['bands'][0]
        n=len(P)
        require(n%4==0 and all(w[0]==R(i+1)/n for i,w in enumerate(widths)),'等宽扇区')
        energy=zero
        base=R(80).log()
        inc=pi/n
        for i in range(n):
            j=min(i%(n//2), (n-1-i)%(n//2))
            F=small((j+1)*inc)-small(j*inc)
            energy+=(inc*base+F)*(P[i][1]*k)**2
        require(energy < R('7.8640'),'未确认代价下降')
        print(d['name'],'面能',energy)

if __name__=='__main__':
    certify(320,'.7306186','.7306187')
    certify(160,'.7311004','.7311005')
    certify(80,'.7317661','.7317662')

    alternatives()
