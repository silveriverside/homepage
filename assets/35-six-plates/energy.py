"""以独立的区间计算验证 8×8 试片的三个落点。只使用标准库与 mpmath。"""
from envelope import Geometry, z, iv, sin, cos, root
from pathlib import Path
import sys, csv
iv.dps=26
G=Geometry(3,0)
c1,c2,c3,c4=G.c
s1,s2,s3,s4=G.s
one=z(1)
zero=z(0)
cm=z(".09137")
cp=z(".09141")

def plate(order,length="1.41",epsilon=".25"):
    # 六格按行换位。在未归一化的厚板上逐格做积分。
    h=z(".012")
    g=z(".06")
    u=[one]*8
    v=[one,z(length),one,2-z(length)]*2
    x,y=[-sum(u[1:4:2])],[-sum(v[1:6:2])]
    for i in range(8):
        x.append(x[-1]+(i%2)*u[i])
        y.append(y[-1]+(i%2)*v[i])
    I=J=K=area=mass=zero
    T=[zero]*4
    for j in range(8):
        for i in range(8):
            a,b=i%2,j%2
            sector=a+2*b
            s=(s1,s2,s4,s3)[sector]
            def trim(k,w):
                left=g/s if k else zero
                right=g/s if k!=7 else zero
                l=w-left-right
                assert l.a>0
                return l,left+l/2
            l,p=trim(i,u[i])
            w,q=trim(j,v[j])
            f=one
            if j in (1,5) and i in (1,3,5):
                f+=z(order[i//2]*(1 if j==1 else -1))*z(epsilon)
            area+=s*u[i]*v[j]
            d=f*l*w*s
            mass+=d
            r=x[i]+p*a
            t=y[j]+q*b
            I+=d*(r**2+a*l*l/12)
            J+=d*(t**2+b*w*w/12)
            K+=2*d*r*t
            T[sector]+=d*h*h/12
    return tuple(b*area/mass for b in (I,J,K,*T[1:]))

def terms(x):
    # Z = e1·e3，D = e2·e4。最后三项是三类会转动的侧面法向速度平方。
    q,d,e=G.eval(x)
    k=[a-b for a,b in zip(q,G.r)]
    U=14*sum(w*t*t for t,w in zip(k,G.k))
    F=28*sum(w*t*g for t,g,w in zip(k,d,G.k))
    D=G.d0+G.p*(1-cos(x))
    Dp=G.p*sin(x)
    Z=c1*c2-s1*s2*cos(q[1])
    Zp=s1*s2*sin(q[1])*d[1]
    b,r=d[1],e[1]
    A=b*(c2*c3-D)/s3
    B=(c4*c3-Z)/s3
    Ap=(r*(c2*c3-D)-b*Dp)/s3
    Bp=-Zp/s3
    V=(b*b*s2*s2,s4*s4,b*(D*Z-c1*c3),b*b,one,(A*A+B*B-2*c3*A*B)/s3**2)
    Vp=(2*b*r*s2*s2,zero,r*(D*Z-c1*c3)+b*(Dp*Z+D*Zp),2*b*r,zero,
        2*(A*Ap+B*Bp-c3*(A*Bp+Ap*B))/s3**2)
    return U,F,V,Vp

orders=((1,0,-1),(1,-1,0),(0,-1,1),(-1,0,1))
def product(a,b):
    return sum(k*l for k,l in zip(a,b))


def step(k,c,M,Mp,M0,h,F,du,lower):
    # 单个初值的能量收支。对两条包络单独更新，避免上下界过早互相放宽。
    top=(k+h*abs(F).b).b
    speed=root(2*M.b*top).b
    bot=(k-h*(abs(F).b+c*speed)).a
    lo=max(zero,bot)
    J=z([lo,top])
    v=root(2*M*J)
    box=h*v
    if lo>0:
        # v=√(2MK)，v′=(M′K+M(-F−γv))/v。用 v(a) 和整步导数包住积分。
        slope=(Mp*J-M*(F+c*v))/v
        area=h*root(2*M0*k)+h*h*slope/2
        left=max(box.a,area.a)
        right=min(box.b,area.b)
        assert left<=right
        box=z([left,right])
        # 另从起点的最大降幅复核步内没有触零。
        bot=max(bot,(k-h*(F.b+c*v.b)).a)
    y=k+du-c*box
    return (y.a if lower else y.b),bot

def critical(a,b,q,d,e):
    # 只在极小值、极大值邻域用曲率断言，其他位置用力的符号。
    for i,(lo,hi) in enumerate(((370,400),(1150,1190),(1830,1870),(1970,2000))):
        if a>=lo and b<=hi:
            second=28*sum(w*(l*l+(v-r)*m) for v,l,m,w,r in zip(q,d,e,G.k,G.r))
            assert ((1 if i%2==0 else -1)*second).a>0,(a,second)
            return
        if b<=lo:
            s=(-1 if i%2==0 else 1)
            break
    else:
        s=-1
    F=28*sum(w*(v-r)*l for v,l,w,r in zip(q,d,G.k,G.r))
    assert (s*F).a>0,(a,F)

def main(weight=None,cm=cm,cp=cp,prefix="",bracket=None):
    if weight is None:
        weight=[plate(a) for a in orders]
    gate=[terms(z(t))[0].a for t in ("1.1724","1.9852")]
    k=[[zero,zero] for _ in orders]
    found=[False]*4
    rows=[]
    last,F,V0,_=terms(zero)
    assert F.b<0
    den=1000000
    # 单位为百万分之一弧度，起步和两峰附近加密。曲率复核用整齐的区间端点。
    stops=[(2000,20),(20000,100),(100000,250),(1100000,500),(1210000,100),
           (1800000,500),(1950000,250),(1970000,100),(1990000,20),(2000000,100),(2049000,250)]
    lo=0
    count=0
    L=[iv.inf]*4
    out=[]
    for cap,dl in stops:
        if bracket is not None:
            dl={20:4,100:20,250:50,500:100}[dl]
        assert (cap-lo)%dl==0
        for a in range(lo,cap,dl):
            b=a+dl
            h=z(dl)/den
            x=z([a,b])/den
            U,F,V,W=terms(x)
            critical(a/1000,b/1000,*G.eval(x))
            assert V[2].b<0,x
            u,_,nextV,_=terms(z(b)/den)
            for i,m in enumerate(weight):
                if bracket is not None:
                    # 导数在整个区间为正，且对配重差的偏导号由交叉项的位置给定。
                    assert product(bracket[i][2],V).a>0
                if found[i]:
                    continue
                loM,hiM=(m,m) if bracket is None else bracket[i][:2]
                Ml=[product(loM,Y) for Y in (V,W,V0)]
                Mh=Ml if bracket is None else [product(hiM,Y) for Y in (V,W,V0)]
                assert Ml[0].a>0
                if bracket is not None:
                    assert product(tuple(y-x for x,y in zip(loM,hiM)),V).a>0
                l,floor=step(k[i][0],cp,*Mh,h,F,last-u,True)
                r,_=step(k[i][1],cm,*Ml,h,F,last-u,False)
                limit0=gate[0] if i==3 else min(gate)
                safe_turn=(i==3 and 400000<=a and b<=1172400 or i==2 and 1870000<=a and b<=1985200)
                if safe_turn and floor<=0:
                    # 只继续跟踪尚未折返的路径。此前若已在上坡触零，能量也已不足以越峰。
                    # 中谷的左峰更高。这个比较在右峰前整段都成立。
                    assert F.a>0 and u.b<limit0
                    l=zero
                elif F.b>=0:
                    assert floor>0,(i,a,floor)
                    L[i]=min(L[i],floor)
                assert zero<=l<=r,(i,b,l,r)
                k[i]=[l,r]
                limit=limit0
                room=(limit-r-u).a
                locked=(i==3 and b<=1172400 or i==2 and 1200000<=a and b<=1985200) and room>0
                passed=i<2 and b==2000000
                if b%10000==0 or locked or passed:
                    rows.append([i,b,float(l),float(r),float(room)])
                if locked or passed:
                    out.append([i,b,float(L[i]),float(l),float(r),float(room),'越过两峰' if passed else '已困在谷内'])
                    found[i]=True
            last=u
            V0=nextV
            count+=1
        print('已核查',count,'步，末角',cap,'微弧度',flush=True)
        lo=cap
    assert all(found)
    # 折角2先合到截面上限，最后一段势能一直递减。
    for n,s in ((2048,-1),(2049,1)):
        q=G.eval(z(n)/1000)[0]
        assert (s*(-q[1]-2*iv.atan2(z(10),one))).a>0
    print(out)
    report(prefix+'越峰能量界',['组','第一折角微弧度','动能下界','动能上界','到指定峰的剩余能量余量下界'],rows)
    report(prefix+'越峰判别',['组','第一折角微弧度','非下坡步内动能最小保证','动能下界','动能上界','到指定峰的剩余能量余量下界','结果'],out)

def report(key,head,rows):
    f=Path(__file__).parent/(key+'.csv')
    if '--write' in sys.argv:
        with f.open('w',encoding='utf-8',newline='') as fp:
            csv.writer(fp,lineterminator='\n').writerows([head,*rows])
    else:
        with f.open(encoding='utf-8') as fp:
            raw=list(csv.reader(fp))
        assert len(rows)+1==len(raw) and raw[0]==head
        for a,b in zip(rows,raw[1:]):
            assert len(a)==len(b)
            for p,q in zip(a,b):
                assert str(p)==q or abs(float(p)-float(q))<1e-12

if __name__=='__main__':
    main()
