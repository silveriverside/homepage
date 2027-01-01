"""可选的独立区间复查。使用 python-flint 0.9.0。只读本目录 paper.cjs 里的十进制纸样。
几何约定、误差界推导和不覆盖的情形见 NOTES.md。程序要求每次比较都确定真值。
"""
from pathlib import Path
import json
from flint import arb as R, ctx

ctx.prec = 130
ZERO, ONE = R(0), R(1)
PI = R.pi()
DEG = PI / 180
EX, EY, EZ = (ONE,ZERO,ZERO), (ZERO,ONE,ZERO), (ZERO,ZERO,ONE)
DATA = (Path(__file__).parent / 'paper.cjs').read_text(encoding='utf-8')
DESIGNS = json.loads(DATA.split('const designs=', 1)[1].split(';', 1)[0], parse_float=R)


def require(condition, label):
    if not condition:
        raise ArithmeticError(label)


def lower(*a):
    return min(x.lower() for x in a)


def upper(*a):
    return max(x.upper() for x in a)


def plus(a, b):
    return tuple(x+y for x, y in zip(a, b))


def minus(a, b):
    return tuple(x-y for x, y in zip(a, b))


def times(x, a):
    return tuple(x*t for t in a)


def dot(a, b):
    return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]


def length(a):
    return dot(a, a).sqrt()


def mul(q, p):
    a,b,c,d = q
    x,y,z,t = p
    return (a*x-b*y-c*z-d*t, a*y+b*x+c*t-d*z,
            a*z-b*t+c*x+d*y, a*t+b*z-c*y+d*x)


def basis(q):
    a,b,c,d = q
    return (
        (ONE-2*(c*c+d*d), 2*(b*c+a*d), 2*(b*d-a*c)),
        (2*(b*c-a*d), ONE-2*(b*b+d*d), 2*(c*d+a*b)),
        (2*(b*d+a*c), 2*(c*d-a*b), ONE-2*(b*b+c*c))
    )


def turn(profile, amp, keep=None):
    # 每段绕本地坐标中的 (k,0,1) 旋转，用四元数连乘。
    q = (ONE, ZERO, ZERO, ZERO)
    for width, value in profile:
        k = value*amp
        l = (ONE+k*k).sqrt()
        a = width*l
        c = (a/2).cos()
        s = (a/2).sin()/l
        if keep is not None:
            keep.append((basis(q), k, l, a))
        q = mul(q, (c, k*s, ZERO, s))
    return basis(q)[0]


def as_profile(r):
    if isinstance(r[0], list):
        z = [(R(x), R(y)) for x,y in r]
    else:
        u, v = map(R,r)
        z = []
        if u > ZERO:
            z.append((u,ZERO))
        z.append((v,ONE))
        if v < ONE:
            z.append((ONE,ZERO))
    p, last = [], ZERO
    for x,y in z:
        require(x > last, '扇区宽度')
        p.append(((x-last)*PI, y))
        last = x
    require(last == ONE, '每半圈都要走到 π')
    return p


def solve(p, angle):
    target = 2*(angle/2).sin()
    lo, hi = ZERO, ONE
    def residual(a):
        return length(plus(EX,turn(p,a))) - target
    for _ in range(60):
        if residual(hi) > ZERO:
            break
        require(residual(hi) < ZERO, '端点落入区间')
        lo,hi = hi,hi*R(17)/16
    require(residual(hi) > ZERO, '需要重选解支')
    for _ in range(74):
        a = (lo+hi)/2
        f = residual(a)
        if f > ZERO:
            hi = a
        else:
            require(f < ZERO, '提高求根精度')
            lo = a
    require(residual(lo) < ZERO and residual(hi) > ZERO, '校准根未夹住')
    return lo.union(hi)


def n_floor(pieces, v):
    low = ONE
    for (u,t,n),k,l,arc in pieces:
        # n 在局部标架上的点积写成 A + B cos s + C sin s。
        A = (k*dot(u,v) + dot(n,v))/(l*l)
        B = dot(n,v) - A
        C = -k*dot(t,v)/l
        low = lower(low, A+B, A+B*arc.cos()+C*arc.sin())
        radius = (B*B+C*C).abs_upper().sqrt()
        if radius < R('1e-14'):
            low = lower(low, A-radius)
        else:
            a = R.atan2(-C,-B)
            # 若极小点的角度无法排除，保守采用整圆最小值。
            if any(not (a+m*PI < ZERO or a+m*PI > arc) for m in (0,2)):
                low = lower(low,A-radius)
    return low


def frame_check(p, amp, sa, ca):
    arcs=[]
    U = turn(p,amp,arcs)
    X, Z = minus(EX,U), plus(EX,U)
    xn, zn = length(X), length(Z)
    require(xn > ZERO and zn > ZERO, '端点标架退化')
    z = times(ONE/zn,Z)
    v = plus(times(sa/xn,X),times(ca,z))
    return n_floor(arcs,v), z, xn, zn

def mass(p):
    return sum(w*abs(v) for w,v in p)


def check(d, j):
    p = as_profile(d['bands'][j % len(d['bands'])])
    flat = [(PI,ONE)]
    beta = R(d['beta'])*DEG
    early = min(16*DEG, beta*R('.24'))
    top = min(42*DEG, beta*R('.65'))
    final_k = solve(p,beta)
    k1 = solve(p,top)
    k0 = solve(flat,top)
    c = solve(flat,early)
    angle = R(d['axis'][j])*DEG
    sa,ca = angle.sin(),angle.cos()
    h = R(1)/2**30
    guard = R('0.00001')
    stats = [0,ONE,ONE,ONE,0]

    def take(depth,f,g=ONE,top_ok=ONE):
        stats[0] += 1
        stats[1] = lower(stats[1],f)
        stats[2] = lower(stats[2],g)
        stats[3] = lower(stats[3],top_ok)
        stats[4] = max(stats[4],depth)

    def verify_rectangle(blending):
        def profile(t):
            return [(w,k0+t*(k1*k-k0) if blending else final_k*k) for w,k in p]

        V = mass([(w,k1*k-k0) for w,k in p]).upper() if blending else ZERO
        high = R(27)/25 if blending else ONE
        target = (top/2).sin()

        def visit(a,b,t0,t1,depth,at_end):
            r,t = (a+b)/2,(t0+t1)/2
            ar,tr = (r-a).upper(),(t-t0).upper()
            W = upper(mass(profile(t0)), mass(profile(t1)))
            P = profile(t)
            f,z,xn,zn = frame_check(P,r,sa,ca)
            dp = times(ONE/(2*h),minus(turn(P,r+h), turn(P,r-h)))
            err_u = ar*W+b*tr*V
            err_g = W*W*ar/2+V*tr*(1+b*W/2)
            err_z, err_x = 2*err_g*r/zn,2*err_u/xn
            err_d = W*W*(ar+h/2)+tr*V*(1+b*W)
            slope = (dot(dp,z)-err_d-W*err_z)/2
            normal = f-err_u-err_z*ca-err_x*abs(sa)
            reached = ONE
            if at_end and blending:
                reached = (length(plus(EX,turn(P,high)))-high*tr*V)/2-target
            if lower(slope,normal,reached,xn-err_u,zn/r-err_g) > guard:
                take(depth,normal,slope,reached)
                return
            require(depth < 40, '过渡段需再分割')
            if W*ar > (R('.7')+b)*tr*V:
                visit(a,r,t0,t1,depth+1,False)
                visit(r,b,t0,t1,depth+1,at_end)
            else:
                visit(a,b,t0,t,depth+1,at_end)
                visit(a,b,t,t1,depth+1,at_end)

        visit(ZERO,high,ZERO,ONE if blending else ZERO,0,True)

    verify_rectangle(True)
    verify_rectangle(False)
    # 直折至折弯的初段。比例 q 接近零时用解析的二阶主项。
    h0 = 15*DEG
    P = (4*c*h0.tan()/(4-PI)).sqrt()
    w1,w2 = PI*(2*c+P),PI*(2*c+2*P)
    L = w1*w1+w2
    tail=R('0.001')
    rem = (w1**3+3*w1*w2)*tail/6
    require(rem < 2*c and L*tail*tail/2 < ONE, '小量展开')
    start = ca*h0.cos()-w1*tail-abs(sa)*L*tail*tail/2-ca*rem/c
    require(start > guard, '初段法向')
    take(0,start)

    def onset(a,b,depth):
        q = (a+b)/2
        v,x = P*q*(1-q), c*q*q
        seg = [(PI/2,x+v),(PI/2,x-v)]
        floor,_,xn,zn = frame_check(seg,ONE,sa,ca)
        D = min(w1.upper(),(L*b).upper())*(q-a)
        normal = floor-w1*(q-a)-2*D*(ca/zn+abs(sa)/xn)
        if lower(normal,xn-D,zn-D) > ZERO and normal > guard:
            take(depth,normal)
            return
        require(depth < 35, '初段需再分割')
        onset(a,q,depth+1)
        onset(q,b,depth+1)
    onset(tail,ONE,0)
    return stats



def check_sheet(d):
    if not d.get('cut'):
        ox,oy = d.get('origin',(0,0))
        require(2*abs(ox) < R(d.get('w',1)) and 2*abs(oy) < R(d.get('h',1)), '尖点在纸外')
        return
    require(d.get('phi',0) == 0 and 'origin' not in d, '裁样坐标')
    p = [(R(x),R(y)) for x,y in d['cut']]
    total=ZERO
    for (x,y),(u,v) in zip(p,p[1:]+p[:1]):
        det = x*v-u*y
        require(det < ZERO, '裁样边界需依次环绕尖点')
        total += R.atan2(-det,x*u+y*v)
    # 每步角增量在 (0,π) 内。闭合序列的总角增量是整圈倍数。
    require(PI < total and total < 3*PI,'纸边绕数')

def both_angles():
    # 在初始局部标架中，旋转后 A 端切向量的竖直分量是 Z·ey。
    # 从 B 看方向取反。两半镜像，折角是有符号倾角的两倍。
    angles=[]
    for i in (16,17):
        d=DESIGNS[i]
        P=as_profile(d['bands'][0])
        k=solve(P,90*DEG)
        q=(ONE,ZERO,ZERO,ZERO)
        for width,v in P:
            t=v*k
            l=(ONE+t*t).sqrt()
            b=width*l/2
            s=b.sin()/l
            q=mul(q,(b.cos(),t*s,ZERO,s))
        U,T,_=basis(q)
        H=plus(EX,U)
        Z=times(ONE/length(H),H)
        dx=length(minus(EX,U))/2
        A=-2*(dot(EY,Z)/dx).asin()/DEG
        B=2*(dot(T,Z)/dx).asin()/DEG
        require(A>44 and A<45 and B>44 and B<45,'折角分支')
        angles.append((A,B))
        print(d['name'],'A',A,'B',B)
    for j in (0,1):
        diff=abs(angles[1][j]-angles[0][j])
        require(diff < R('1e-9'),'折角匹配')
        print('两片折角差',diff)

if __name__ == '__main__':
    rows=[]
    for i,d in enumerate(DESIGNS):
        check_sheet(d)
        for side in (0,1):
            a=check(d,side)
            rows.append(a)
            print(d['name'],side,a[0],*[format(float(x),'.8g') for x in a[1:]],flush=True)
    print('总分区数',sum(a[0] for a in rows))
    print('各下界',*[float(min(a[j] for a in rows)) for j in [1,2,3]])
    both_angles()
