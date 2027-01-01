"""6 × 6，d 组支路 I，固定编号从零算的 (4,4) 面。用 mpmath.iv 包住几何、能量和耗散。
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
w = [15*z(i)/10 for i in (3, 1, 10, 6)]
rest = [z(j)/10 for j in (27, -21, -24, 14)]
damping = z(141)/1000

def moments(a,b,c,d):
    # 两种列上的面积一阶、二阶矩。后一种列从 -2 到 1 积分，故值与宽度分配无关。
    def pair(a,b):
        return -2*(1+a)-(1-b)*(1-a), 4*(1+a)+(1-b)**2*(1-a)
    x,xx=pair(a,b)
    y,yy=pair(c,d)
    p=-z(3)/2
    return (3*(s1+s4)*xx+9*(s2+s3),
            3*(s1+s2)*yy+9*(s3+s4),
            2*(s1*x*y+s2*p*y+s3*p*p+s4*x*p))


def design(t):
    return moments(-z(4)/5,z(4)/5,z(t),z(0))


def inertia(m,terms):
    return sum(x*y for x,y in zip(m,terms))


samples=[design(t) for t in ("0","0.70","0.85")]
# 各变量逐一固定时，广义质量对剩下的一个变量为凸二次或一次，故上界查四维盒的角点。
corners=[moments(*[z(1 if (i>>j)&1 else -1) for j in range(4)]) for i in range(16)]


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
    return U, (s2*s2*g2**2,s4*s4,g2*(d*fx-c1*c3)), slope


def advance(L,H,du,diff,m,h,c):
    ceil=c*h*root(2*m.b*(L+du))
    low=(L+diff-ceil).a
    floor=(L-du-ceil).a
    if H is not None:
        least=max(z(0),(H-du-c*h*root(2*m.b*(H+du))).a)
        loss=c*h*root(2*m.a*least)
        high=(H+diff-loss).b
        assert low<=high
    else:
        high=None
    return low,high,floor


def run(scale):
    den=100*scale
    h=z(1)/den
    k=[z(0)]*4
    high=[z(0),z(0),z(0),None]
    cap=z(12)/100
    gate1=model(z("1.1724"),True)
    gate2=model(z("1.9852"),True)
    minimum=[iv.inf]*4
    at=[None]*4
    rows=[]
    U0=model(z(0),True)
    ms=(samples[0],samples[1],samples[2])
    rate=tuple((x-y)/z(".7") for x,y in zip(ms[1],ms[0]))
    mleft=iv.inf
    for i in range(202*scale):
        x=z([i,i+1])/den
        q,V,F=model(x)
        U=model(z(i+1)/den,True)
        du=h*abs(F).b
        # 额外核对，改变两行的共用参数后，每个位置的广义质量均增加。
        mleft=min(mleft,inertia(rate,V).a)
        if i<35*scale or 120*scale<=i<175*scale:
            assert F.b<0, (i,den,F)
        for j in range(4):
            if at[j] is not None:
                continue
            if j==3:
                if i<120*scale:
                    continue
                # 0.12，过了 1.20 后才开始，动能从零起算，只取下界。
                m=max(inertia(c,V).b for c in corners)
                c=cap
            else:
                c=damping
                m=inertia(ms[j],V)
            assert m.a>0
            k[j],high[j],floor=advance(k[j],high[j],du,U0-U,m,h,c)
            assert k[j]>0,(j,i,den,'节点下界',k[j])
            test=(35*scale<=i<120*scale or i>=175*scale)
            if test:
                minimum[j]=min(minimum[j],floor)
                assert floor>0,(j,i,den,'步内下界',floor)
            # 在可能折返以前，已保证进入某一峰以下。位置仍在相应的谷区。
            H=high[j]
            first=j==2 and i+1<=117*scale and H+U<gate1
            second=j==1 and 120*scale<=i and i+1<=198*scale and H+U<gate2 and H+U<gate1
            past=j in (0,3) and i+1==202*scale
            if first or second or past:
                detail=(gate1 if first else gate2) - (H+U) if not past else k[j]
                result='前谷' if first else '中谷' if second else '已越过后峰'
                at[j]=(i+1,result)
                rows.append([den,j, ["0","0.70","0.85","全部"][j],float(c.a),(i+1)/den,result,float(k[j]),'' if H is None else float(H),float(minimum[j]),float(detail.a)])
            if j==0 and (i+1)%(50*scale)==0:
                print("步进",den,(i+1)/den,flush=True)
        U0=U
    assert all(at) and mleft>0
    print("每弧度",den,"质量增长率下界",float(mleft))
    for line in rows:
        print(line)
    return rows


def main():
    # 再过 2.02 后，一直到右止挡都是下坡，沿连续角延伸。
    for i in range(2020,2299):
        U,V,F=model(z([i,i+1])/1000)
        if F.b>=0:
            for k in range(20):
                assert model(z([i*20+k,i*20+k+1])/20000)[2].b<0
    model(z(2299)/1000)
    result=[]
    for n in (50,100):
        result.extend(run(n))
    dst=Path(__file__).with_name("整片动能界限.csv")
    header=["每弧度段数","条件","两行调节量","速度阻尼","终止判断位置弧度","判定","此处动能下界","此处动能上界","需查正性的区间内最小下界","低于峰的余量或过峰动能下界"]
    if "--write" in sys.argv:
        with dst.open("w",encoding="utf-8",newline="") as f:
            csv.writer(f,lineterminator="\n").writerows([header,*result])
    else:
        with dst.open(encoding="utf-8") as f:
            old=list(csv.reader(f))
        assert len(old)==1+len(result) and old[0]==header
        for a,b in zip(old[1:],result):
            for x,y in zip(a,b):
                assert str(y)==x or abs(float(x)-float(y))<1e-10


if __name__=="__main__":
    main()
