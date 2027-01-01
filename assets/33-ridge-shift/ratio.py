"""把 d 组的列数和行数都取偶数，求横向与纵向折痕权重之比的分界。"""
from pathlib import Path
import csv
import sys
from mpmath import mp,iv
from count import Geometry
mp.dps=46
N=mp.mpf
D=180/mp.pi
here=Path(__file__).resolve().parent


def split(x):
    # 本样本支路 I 的分量势能。分别按每类折痕一个单位权重计算。
    a1,a2,a3,a4=N("1.1"),N(2),N("1.9"),2*mp.pi-5
    c1,c2,c3,c4=map(mp.cos,(a1,a2,a3,a4))
    s1,s2,s3,s4=map(mp.sin,(a1,a2,a3,a4))
    p=s1*s4
    v=s2*s3
    q3=-2*mp.asin(mp.sqrt(p/v)*mp.sin(x/2))
    X=c1*c4-s1*s4*mp.cos(x)
    F=p*mp.sin(x)
    R=-v*mp.sin(q3)
    def signed(a,b):
        return mp.arg(mp.mpc(a,F)*mp.mpc(b,R))
    q2=signed(c1*X-c4,c3-c2*X)
    q4=signed(c4*X-c1,c2-c3*X)
    return ((3*(x-N("2.7"))**2+10*(q3+N("2.4"))**2)/20,
            ((q2+N("2.1"))**2+6*(q4-N("1.4"))**2)/20)


def critical():
    f=lambda x:split(x)[0]
    g=lambda x:split(x)[1]
    def ratio(x):
        return -mp.diff(g,x)/mp.diff(f,x)
    res=[]
    for lo,hi in [(36,38),(84,86),(110,111)]:
        x=mp.findroot(lambda t:mp.diff(ratio,t),(lo/D,hi/D))
        u=ratio(x)
        H=lambda t:u*f(t)+g(t)
        assert abs(mp.diff(H,x))+abs(mp.diff(H,x,2))<N("1e-35")
        third=mp.diff(H,x,3)
        assert abs(third)>N(".01")
        print("合并位置",float(x*D),"横纵比",mp.nstr(u,22),"三阶导数",float(third))
        res.append([x,x*D,u,third])
    return res


def exclude(targets):
    # 只在权重比 1/2 到 2 内查重根。若 F 和 F' 同时为零，
    # 两族折痕的贡献向量必线性相关。把无法排除的窄段与高精度根逐一对照。
    z=iv.mpf
    r=z(["0.5","2"])
    bins=[]
    check=0
    for side in (0,1):
        G=Geometry(3,side)
        def pair(t):
            return t[0]+t[2],t[1]+t[3]
        def near(k,n,i):
            nonlocal check
            check+=1
            interval=G.limit*z([k,k+1])/n
            terms=G.terms(interval)
            unresolved=[]
            for h in i:
                a,b=pair(terms[h])
                c,d=pair(terms[h+1])
                if 0 not in a*r+b or 0 not in c*r+d or 0 not in a*d-b*c:
                    continue
                if n>=2**27:
                    assert h==0 and side==0
                    x=float(interval.a)
                    t=-b/a
                    assert min(abs(x-float(q[0])) for q in targets)<.00001
                    assert min(abs(float(t.a)-float(q[2])) for q in targets)<.00001
                    bins.append((interval,t))
                else:
                    unresolved.append(h)
            if unresolved:
                near(k*2,n*2,unresolved)
                near(k*2+1,n*2,unresolved)
        for k in range(64):
            near(k,64,(0,2))
        for force in G.terms(G.limit)[::2]:
            a,b=pair(force)
            assert 0 not in a*r+b
    print("临界搜索",check,"个区间，无法直接排除的窄段",len(bins))
    for x,_,t,_ in targets:
        near=[s for s in bins if abs(float(s[0].a)-float(x))<.00001]
        assert len(near)>0
        assert any(z(mp.nstr(x,31)) in k and z(mp.nstr(t,31)) in v for k,v in near)
        print(len(near),"段",min(float(q[1].a) for q in near),max(float(q[1].b) for q in near))


def main():
    z=critical()
    exclude(z)
    header=["支路I合并位置弧度","折角1度","横纵权重比","合并处三阶势能导数"]
    rows=[[mp.nstr(q,25) for q in row] for row in z]
    dst=here/"偶数边临界.csv"
    if "--write" in sys.argv:
        with dst.open("w",encoding="utf-8",newline="") as f:
            csv.writer(f,lineterminator="\n").writerows([header,*rows])
    else:
        with dst.open(encoding="utf-8") as f:
            assert list(csv.reader(f))==[header,*rows]


if __name__=="__main__":
    main()
