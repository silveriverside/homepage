"""连续检查三项幅度组成的立方体。读取本目录 fold.cjs，使用 python-flint 的 Arb 球。
几何约定、符号与分离论证见 NOTES.md。所有决定是否通过的分支都要求严格不等式。
"""
import csv
import json
import sys
from math import factorial
from decimal import Decimal
from fractions import Fraction
from pathlib import Path
from flint import arb as R, ctx

ctx.prec=120
ROOT=Path(__file__).resolve().parent
TEXT=(ROOT/'fold.cjs').read_text('utf8')
DATA=json.loads(TEXT.split('const designs=',1)[1].split(';',1)[0],parse_float=Decimal)
ZERO,ONE=R(0),R(1)
PI=R.pi()
DEG=PI/180
A=R('.29')
B=R('.37')
EX=(ONE,ZERO,ZERO)
EY=(ZERO,ONE,ZERO)
EZ=(ZERO,ZERO,ONE)


def require(v,why):
    if not v:
        raise ArithmeticError(why)


def real(v):
    if isinstance(v,Fraction):
        return R(v.numerator)/v.denominator
    return R(str(v)) if isinstance(v,Decimal) else R(v)


def plus(x,y):
    return tuple(a+b for a,b in zip(x,y))


def minus(x,y):
    return tuple(a-b for a,b in zip(x,y))


def scale(x,a):
    return tuple(a*k for k in x)


def dot(x,y):
    return sum(a*b for a,b in zip(x,y))


def cross(x,y):
    a,b,c=x
    p,q,r=y
    return b*r-c*q,c*p-a*r,a*q-b*p


def norm(x):
    return dot(x,x).sqrt()


def unit(x):
    return scale(x,1/norm(x))


def cp(x,y):
    return x[0]*y[1]-x[1]*y[0]


def linear(x,a,y,b,z=EZ,c=ZERO):
    return tuple(i*a+j*b+k*c for i,j,k in zip(x,y,z))


def angle(q):
    return (q.cos(),q.sin(),ZERO),(-q.sin(),q.cos(),ZERO)


def square(x):
    return x**2 if x>0 or x<0 else ZERO.union(x.abs_upper()**2)


def box(a,b):
    return R(a).union(R(b))


def low(*args):
    return min(x.lower() for x in args)


def high(*args):
    return max(x.upper() for x in args)


def bound_differences(a,g):
    """cos、sinc、cosc 的差除以 g²。a²+g² < 2，跳过 n≥19 项。"""
    y=a*a
    x=y+square(g)
    require(x<2,'差商尾项范围')
    tail=R(0,'1e-35')
    C,S,U=tail,tail,tail
    f,v=ONE,ONE
    for j in range(1,19):
        p=(-1)**j*f/factorial(2*j)
        C+=p
        S+=p/(2*j+1)
        U+=p/((2*j+1)*(2*j+2))
        v*=y
        f=f*x+v
    return C,S,U


def gap(g,k):
    h=k*g
    a,b=A,B
    sa,ca=a.sin_cos()
    sb,cb=b.sin_cos()
    _,ds,du=bound_differences(a,g)
    x=1+a*square(g)*(sa*ds-a*ca*du)
    y=-a*(ca*ds+a*sa*du)
    z=a*square(((a*a+square(g)).sqrt()/2).sinc())/2
    dc,ds,_=bound_differences(b,h)
    return x*square(k)*(b*cb*ds-sb*dc)-y*(1+square(h)*(b*sb*ds+cb*dc))+z*k*(b*b+square(h)).sqrt().sinc()


def middle(g,h):
    # 独立从扇区平面推到 A 和 B。无需页面求出的角度或矩阵。
    Ua,Ta=angle(A)
    Ub,Tb=angle(PI-B)
    r=(A*A+square(g)).sqrt()
    w=(B*B+square(h)).sqrt()
    q=square((r/2).sinc())/2
    z=square((w/2).sinc())/2
    L=linear(Ua,1-A*A*q,Ta,-A*r.sinc(),EZ,A*g*q)
    Rb=linear(Ub,1-B*B*z,Tb,B*w.sinc(),EZ,B*h*z)
    T=linear(Ub,-B*w.sinc(),Tb,w.cos(),EZ,h*w.sinc())
    return L,Rb,T


def patch(which,t,g,h):
    # t=0 在与平面相切的起点，t=1 为 A 或 B 的方向
    c,k,e=(A,g,-1) if which==0 else (B,h,1)
    L,M=angle(A if which==0 else PI-B)
    r=t*(c*c+square(k)).sqrt()
    q=square(t*(r/2).sinc())/2
    z=t*r.sinc()
    u=linear(L,1-c*c*q,M,e*c*z,EZ,c*k*q)
    n=linear(L,k*c*q,M,-e*k*z,EZ,1-square(k)*q)
    return u,n


def certified_ratio(g):
    # 两端异号。正根在此段唯一，见笔记中对 w cot(w) 的单调性证明。
    l,r=R('.268'),R('.272')
    require(gap(g,l)<0 and gap(g,r)>0,('根区间',g,gap(g,l),gap(g,r)))
    return box(l,r)


def exact_h(g):
    l,r=R('.268'),R('.272')
    for _ in range(60):
        z=(l+r)/2
        f=gap(g,z)
        if f>0:
            r=z
        else:
            require(f<0,'细分根')
            l=z
    return g*box(l,r)


def ccw(P):
    return all(cp(a,b)>0 for a,b in zip(P,P[1:]+P[:1])) and sum(a[1]<=0<b[1] for a,b in zip(P,P[1:]+P[:1]))==1


def proper(P):
    # 用有理数查一圈非邻边。也拒绝接触、重边和零长度。
    for i,a in enumerate(P):
        b=P[(i+1)%len(P)]
        require(a!=b,'纸边长为零')
        c=P[i-1]
        require(cp(minus(a,c),minus(b,a))!=0 or dot(minus(a,c),minus(b,a))>0,'原路折返')
        for j in range(i+2,len(P)):
            if i==0 and j==len(P)-1:
                continue
            x,y=P[j],P[(j+1)%len(P)]
            if any(max(a[k],b[k])<min(x[k],y[k]) or max(x[k],y[k])<min(a[k],b[k]) for k in (0,1)):
                continue
            sided=lambda a,b,x,y: cp(minus(b,a),minus(x,a))*cp(minus(b,a),minus(y,a))>0
            require(sided(a,b,x,y) or sided(x,y,a,b),('边相交',i,j))


def geometry(d):
    P=[tuple(Fraction(x) for x in p) for p in d['points']]
    proper(P)
    require(P[0][1]==0 and P[0][0]>0,'OA')
    C=[q for i,q in enumerate(P) if not any(s['join']<i<s['end'] for s in d['arms'])]
    require(ccw(C),'中央纸边没有逐角绕一周')
    require(d['a']==Decimal('.29') and d['b']==Decimal('.37'),'扇区')
    require(0<d['g']<=Decimal('1.24'),'中央幅度')
    central=[tuple(real(x) for x in p)+(ZERO,) for p in C]
    # 每半张取 y≥0 的坐标记录。补上穿过 x 轴的端点。
    halves=[]
    wings=[]
    for i in [0,1]:
        w=1-2*i
        pts=[]
        for p,q in zip(C,C[1:]+C[:1]):
            if w*p[1]>=0:
                pts.append((real(p[0]),real(w*p[1]),ZERO))
            if p[1]*q[1]<0:
                x=p[0]+(q[0]-p[0])*p[1]/(p[1]-q[1])
                pts.append((real(x),ZERO,ZERO))
        halves.append(pts)
        arm=d['arms'][i]
        start,end=arm['join'],arm['end']
        band=P[start:end+1]
        proper(band)
        F=[(x,y*w) for x,y in band]
        a,b=(F[-1],F[0]) if i==0 else (F[0],F[-1])
        along=minus(b,a)
        m=(-along[1],along[0])
        k=dot(m,a)
        require(k>0 and all(dot(p,m)>k for p in F[1:-1]),'卷边要在起线外侧')
        require(all(dot((x,y*w),m)<k or (x,y) in [band[0],band[-1]] for x,y in C),'中央应在起线内侧')
        for x,y in [a,b]:
            require(real(y)> A.tan()*real(x) and real(y)> -B.tan()*real(x),'起线碰扇区')
        M=unit((real(m[0]),real(m[1]),ZERO))
        T=(M[1],-M[0],ZERO)
        gap=real(k)/(real(dot(m,m)).sqrt())
        coords=[(dot(T,(real(x),real(y))),real(dot((x,y),m)-k)/real(dot(m,m)).sqrt()) for x,y in F]
        sig=arm['direction']
        require(sig in (1,-1),'转向')
        radius=real(arm['radius'])
        ell=real(arm['stop'])
        require(radius>0 and ell>0,'卷弧尺寸')
        alpha=real(d['sep'][i])*DEG
        require(alpha>0 and alpha<PI/2,'分离面倾角')
        wings.append(dict(M=M,T=T,d=gap,coords=coords,R=radius,L=ell,sg=sig,
                          S=linear(M,alpha.cos(),EZ,sig*alpha.sin()),k=gap*alpha.cos(),alpha=alpha,
                          start=start,end=end))
    require(d['arms'][0]['end']<d['arms'][1]['join'],'两起线应依次出现')
    return ccw(P),central,halves,wings


def bounds(P):
    # 经过扇区的径向长度。一个界用 x 坐标，另一个界用与该扇区相交的原纸边的端点。
    limits=[]
    for i in [0,1]:
        w=1-2*i
        z=A if i==0 else B
        t=z.tan()
        lim=high(*(w*p[0] for p in P))/z.cos()
        reach=ZERO
        for p,q in zip(P,P[1:]+P[:1]):
            if p[1]>w*p[0]*t and q[1]>w*q[0]*t:
                continue
            reach=high(reach,norm(p),norm(q))
        limits.append(lim.upper().min(reach.upper()).upper())
    return limits


def own_strip(w):
    # X-M 平面内的法向固定，只向分离面法向量投影。截线投影始终离开起线。
    v=high(*(p[1] for p in w['coords']))
    L=w['L']
    c=L.min(v)
    t=c/w['R']
    r=w['alpha']
    require(t<PI,'卷曲超过半周')
    lo=low(r.cos(),(c/v)*(t/2).sinc()*(t/2-r).cos()+(1-c/v)*(t-r).cos())
    require(lo>0,('越过分离面',lo))
    return t/DEG,lo


def reflect(x,T):
    return minus(x,scale(T,2*dot(x,T)))


def check_middle():
    ceiling=R(124)/100
    N=80
    entries=[]
    mincos=ONE
    for j in range(N):
        g=box(j,j+1)*ceiling/N
        lo=R(j)*ceiling/N
        h=certified_ratio(g)*g
        U,V,T=middle(g,h)
        require(dot(U,V)<0,'投影端点方向')
        Z=cross(T,U)
        mincos=low(mincos,Z[2])
        for i in [0,1]:
            for s in range(18):
                p,n=patch(i,box(s,s+1)/18,g,h)
                mincos=low(mincos,dot(Z,n))
        entries.append((lo,g,h,T))
    require(mincos>0,('中央法向',mincos))
    return entries,mincos


def independent_wing(a,b,S):
    """第二侧在第一侧分离面后的最大支撑。沿轴方向不变，先取轴向的两端。"""
    left=dot(S,b['T'])
    out=dot(S,b['M'])
    vals=[p[0] for p in b['coords']]
    upper=left*box(low(*vals),high(*vals))+out*b['d']
    maxv=high(*(p[1] for p in b['coords']))
    def visit(v0,v1,q0,q1,n):
        v=box(v0,v1)
        q=box(q0,q1)
        t=v.min(b['L'])
        phi=b['sg']*q*t/b['R']
        straight=(v-b['L']).max(ZERO)
        x=t*phi.sinc()+straight*phi.cos()
        y=t*phi*square((phi/2).sinc())/2+straight*phi.sin()
        delta=a['k']-upper-out*x-S[2]*y
        if not delta>2 and n>=4:
            # 只有与 [v0,v1] 相交的纸边才能给出轴向极值。
            # 对斜边沿着区间求交；与起线近乎平行时直接包住整条边。
            partial=[]
            coords=b['coords']
            for p,r in zip(coords,coords[1:]+coords[:1]):
                if high(p[1],r[1])<v0 or low(p[1],r[1])>v1:
                    continue
                u=box(p[0],r[0])
                m=r[1]-p[1]
                if abs(m)>R('0.0001'):
                    z=p[0]+(v-p[1])*(r[0]-p[0])/m
                    if not u.overlaps(z):
                        continue
                    u=u.intersection(z)
                partial.append(u)
            require(partial,'没有包住轴向区间')
            delta=a['k']-left*box(low(*partial),high(*partial))-out*(x+b['d'])-S[2]*y
        if delta>2 or n>=14:
            return delta.lower()
        if n%2==0:
            vc=(v0+v1)/2
            return low(visit(v0,vc,q0,q1,n+1),visit(vc,v1,q0,q1,n+1))
        qc=(q0+q1)/2
        return low(visit(v0,v1,q0,qc,n+1),visit(v0,v1,qc,q1,n+1))
    return visit(ZERO,maxv,ZERO,ONE,0)


def cleared(w,R0,R1,F,i,j,g,h,T):
    D=w['S']
    if j!=i:
        D=reflect(D,T)
    r=R0 if j==0 else R1
    lim=w['k']
    if i!=j:
        gap=low(*(lim-dot(D,p) for p in F[j]))
    else:
        gap=lim
    a_min=lim
    for s in range(2):
        count=12
        def test(t0,t1,n):
            u,_=patch(s,box(t0,t1),g,h)
            d=lim-r[s]*dot(D,u)
            if d>1 or n>=6:
                return d.lower()
            tm=(t0+t1)/2
            return low(test(t0,tm,n+1),test(tm,t1,n+1))
        for k in range(count):
            a_min=low(a_min,test(R(k)/count,R(k+1)/count,0))
    return gap,a_min


def report(entries,d):
    star,_,P,w=geometry(d)
    H=[bounds(p) for p in P]
    clearance=R(1e6)
    rec=[]
    for i in (0,1):
        degree,p_min=own_strip(w[i])
        cone=flat=R(1e6)
        for lo,g,h,T in entries:
            if lo>real(d['g']):
                break
            for j in (0,1):
                a,b=cleared(w[i],H[0],H[1],P,i,j,g,h,T)
                flat=low(flat,a)
                cone=low(cone,b)
            if i==0:
                clearance=low(clearance,independent_wing(w[0],w[1],reflect(w[0]['S'],T)))
        require(flat>0 and cone>0,(d['name'],i,flat,cone))
        rec.extend([str(d['sep'][i]),f'{float(degree):.3f}',floor_at(p_min),floor_at(cone),floor_at(flat)])
    require(clearance>0,(d['name'],'两片卷边的分隔',clearance))
    return [d['name'],'是' if star else '否',*rec,floor_at(clearance)]


def floor_at(x):
    # 向下截位后再作严格比较。
    n=int(float(x)*10000)
    while not x>R(n)/10000:
        n-=1
    require(n>0,'未得到正下界')
    return f'{n//10000}.{n%10000:04d}'


def emit(name,rows):
    import io
    out=io.StringIO()
    csv.writer(out,lineterminator='\n').writerows(rows)
    p=ROOT/name
    if '--write' in sys.argv:
        p.write_bytes(out.getvalue().encode('utf-8-sig'))
    else:
        require(p.read_text('utf-8-sig')==out.getvalue(),name+' 复算不一致')


if __name__=='__main__':
    entries,z=check_middle()
    print('半片法向投影大于',floor_at(z),'主驱动区间数',len(entries))
    names=['分离面倾角_度','转量绝对值_度','起线外投影除以弧长_下界','与锥角区分隔_下界','与对面平区分隔_下界']
    rows=[['试件','原纸相对O星形']+[prefix+k for prefix in ('左卷_','右卷_') for k in names]+['左分离面到右卷_下界']]
    for d in DATA:
        row=report(entries,d)
        print(row[0],'通过','两卷分隔下界',row[-1])
        rows.append(row)
    emit('连续分隔.csv',rows)
