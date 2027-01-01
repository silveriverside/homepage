"""d 组支路 I 的比较检验。用 mpmath.iv 包住几何、能量和耗散。
不调用网页里的三维求解器。区间内部另用两个复数乘积求折角。
"""
from mpmath import iv
from pathlib import Path
import csv
import sys

iv.dps = 25
z = iv.mpf
root, sin, cos, ang = iv.sqrt, iv.sin, iv.cos, iv.atan2
a1, a2, a3 = [z(u) for u in ["1.1", "2.0", "1.9"]]
a4 = 2*iv.pi-5
aa = (a1, a2, a3, a4)
c1, c2, c3, c4 = map(cos, aa)
s1, s2, s3, s4 = map(sin, aa)
p = s1*s4
v = s2*s3
assert p.b < v.a
P = root(p)
w0 = cos(a1+a4)
w = [z(i)/10 for i in (3, 1, 10, 6)]
rest = [z(j)/10 for j in (27, -21, -24, 14)]
A = [(2*u-sin(2*u))/(4*sin(u)**2) for u in aa]
H3 = (s3-a3*c3)/(2*s3*s3)
m = (A[1]+A[2])*s2**2/4
n = (A[2]+A[3])*s4**2/4
damping = z(27)/100


def model(x, energy=False):
    # x 就是折痕 1 转角。t 是 sin(x/2)。负的第三折角对应支路 I。
    t, h = sin(x/2), cos(x/2)
    f = p*t*t
    y = root(v-f)
    d = w0+2*f
    B = p*sin(x)
    R = 2*P*t*y
    q3 = -2*ang(P*t, y)
    beta = 1-d*d
    if not energy:
        bd = p*cos(x)
        rd = P*h*(v-2*f)/y

    def aux(b, a, cb, ca):
        X, Y = b*a-R*B, b*B+R*a
        # 合缝处按连续一侧的角度延伸。另校验不会从零穿过。
        if x.a > 1:
            assert Y.b < 0 or X.b < 0
            q = ang(-Y, -X) - iv.pi
        else:
            assert Y.b < 0 or X.a > 0
            q = ang(Y, X)
        slope = None if energy else ((b*rd+R*B*cb)/(b*b+R*R)
                                      + (a*bd-B*B*ca)/(a*a+B*B))
        return q, slope, X

    q2, g2, X2 = aux(c3-d*c2, c1*d-c4, c2, c1)
    q4, g4, X4 = aux(c2-d*c3, c4*d-c1, c3, c4)
    # 在 2.298 与 2.299 之间折 2 首次合拢。略超出的部分只延伸角度。
    if x.b <= (z(2298)/1000).b:
        assert q2.a > -iv.pi and q4.a > -iv.pi
    if x.a >= (z(2299)/1000).a:
        assert q2.b < -iv.pi and q4.a > -iv.pi
    u = [a-b for a,b in zip((x,q2,q3,q4), rest)]
    U = sum(r*l**2 for r,l in zip(w,u))/2
    if energy:
        return U
    slope = sum(r*l*b for r,l,b in zip(w,u,(1,g2,-P*h/y,g4)))
    fx = c1*c2-X2/beta
    M = m*g2**2+n+H3*g2*(d*fx-c1*c3)/2
    return U, M, slope


def check_force(lo, hi, scale, sign):
    # 仅需这些开区间的坡向。对包不住符号的位置自适应平分。
    margin = None
    count = 0
    def check(a,b,n,depth=0):
        nonlocal margin, count
        U, M, F = model(z([a,b])/n)
        if (sign*F).a <= 0 or M.a <= 0:
            if depth >= 18:
                raise ValueError((a, b, n, M, F))
            check(a*2,a+b,n*2,depth+1)
            check(a+b,b*2,n*2,depth+1)
        else:
            margin = (sign*F).a if margin is None else min(margin,(sign*F).a)
            count += 1
    for a in range(lo,hi):
        check(a,a+1,scale)
    return count, float(margin)


def propagate(lower, scale):
    first, end = (125*scale, 202*scale) if lower else (0,115*scale)
    den = 100*scale
    h = z(1)/den
    K = z(0)
    u = model(z(first)/den, True)
    least, slope, total = iv.inf, iv.inf, 0
    rows = []
    for i in range(first,end):
        a, b = z(i)/den, z(i+1)/den
        U, M, F = model(z([i,i+1])/den)
        q = model(b, True)
        assert M.a > 0
        # 用同一起点的比较解，以 0.27 为参照。先界定子区间上的动能上限。
        du = abs(F).b*h
        loss_hi = damping*h*root(2*M.b*(K+du))
        floor = K-du-loss_hi
        if lower:
            if i < 175*scale:
                assert F.b < 0
                slope = min(slope, -F.b)
            else:
                assert floor.a > 0
                least = min(least, floor.a)
            K = (K+u-q-loss_hi).a
            assert K > 0
        else:
            loss_lo = damping*h*root(2*M.a*max(floor.a,z(0)))
            K = (K+u-q-loss_lo).b
        total += 1
        if i==first or (i+1) % max(1,scale*5) == 0 or i+1==end or K <= 0:
            rows.append([den, '穿过浅谷的下界' if lower else '平片出发的上界',
                         (i+1)/den, float(K), float(M.a), float(M.b), float(F.a), float(F.b)])
        u=q
        if K<=0:
            break
    if lower:
        assert i+1 == end and least>0
        print("到达 2.02 的下界",den,total,float(K),"从 1.75 起步内最小下界",float(least),
              "之前负坡度最小量",float(slope))
    else:
        assert K<0 and b < z(115)/100
        print("无法到达",den,total,(i+1)/den,"动能上界",float(K))
    return rows


def main():
    # 前峰前若已折返，之后不会恢复足以到达 1.15 的能量。
    # 2.299 略超出右止挡，使用连续角延伸判定整个右侧的坡向。
    for low,high,sign in [(0,350,-1),(400,1150,1),(2020,2299,-1)]:
        print("坡向",low/1000,high/1000,sign,check_force(low,high,1000,sign))
    for i in range(1150,1250):
        model(z([i,i+1])/1000)
    model(z(2299)/1000)
    ceiling=max(model(z([i,i+1])/1000)[0].b for i in range(350,400))
    gate=model(z(115)/100,True).a
    assert ceiling < gate
    print("折返区势能上界",float(ceiling),"通过平片侧的必经点势能下界",float(gate))
    results=[]
    for q in (10,20):
        results.extend(propagate(False,q))
        results.extend(propagate(True,q))
    f=Path(__file__).with_name("动能界限.csv")
    head = ["每弧度区间数","比较路径","区间终点弧度","动能单侧界的显示近似","末区间惯量下界","末区间惯量上界","末区间势能导数下界","末区间势能导数上界"]
    if "--write" in sys.argv:
        with f.open("w",encoding="utf-8",newline="") as g:
            csv.writer(g,lineterminator="\n").writerows([head,*results])
    else:
        with f.open(encoding="utf-8",newline="") as g:
            rows=list(csv.reader(g))
        assert rows[0]==head and len(rows)==len(results)+1
        for a,b in zip(rows[1:],results):
            assert a[1]==b[1] and len(a)==len(b)
            assert all(abs(float(x)-y)<1e-11 for j,(x,y) in enumerate(zip(a,b)) if j!=1)
    print("核对",len(results),"个显示节点。判定直接用区间端点，不从导出表回读。")


if __name__ == "__main__":
    main()
