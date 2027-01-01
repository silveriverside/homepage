"""等距 d 组 8×8，第二、六行和第二、四、六列的所有互补排法。"""
from energy import z,iv,zero,one,plate,terms,step,report,product

def main():
    # 在质量仍非负的极端取界。ε=1 只作为不等式的端点。
    low=plate((1,0,-1),"1","1")
    high=plate((-1,0,1),"1","1")
    assert low[2].a>high[2].b
    kmax=zero
    kmin=zero
    turn=None
    # 比较方程共用的阻尼常数。
    c=z(".099")
    ridge=terms(z("1.1724"))[0].a
    left,F,V0,_=terms(zero)
    den=1000000
    records=[]
    peak=-iv.inf
    least=iv.inf
    for begin,end,n in [(0,1200000,500),(1200000,1950000,500),
                        (1950000,2000000,100),(2000000,2049000,250)]:
        for a in range(begin,end,n):
            b=a+n
            x=z([a,b])/den
            h=z(n)/den
            U,F,V,W=terms(x)
            u,_,V1,_=terms(z(b)/den)
            assert V[2].b<0
            peak=max(peak,V[2].b)
            if turn is None:
                assert a<1172400
                M,Mp,M0=[product(low,Y) for Y in (V,W,V0)]
                assert M.a>0
                kmax,_=step(kmax,c,M,Mp,M0,h,F,left-u,False)
                budget=(ridge-u-kmax).a
                if budget>0:
                    assert b<=1172400 and kmax>0
                    turn=[b,budget]
                    records.append(['第一峰之前',b,float(kmax),float(budget)])
                else:
                    assert kmax>0
                    if b%10000==0:records.append(['第一峰之前',b,float(kmax),float(budget)])
            if 1200000<=a<2000000:
                M,Mp,M0=[product(high,Y) for Y in (V,W,V0)]
                assert M.a>0
                kmin,inside=step(kmin,c,M,Mp,M0,h,F,left-u,True)
                if F.b>=0:
                    assert inside>0,(a,inside,kmin)
                    least=min(least,inside)
                assert kmin>0
                if b%10000==0:
                    records.append(['从1.20弧度起',b,float(kmin),float(inside)])
            left=u
            V0=V1
    assert turn is not None
    print('第一阶段',turn,'第二阶段',kmin,'非下坡步内最小',least,'交叉项上界',peak)
    report('等距不能停中谷',['阶段','第一折角微弧度','第一段动能上界或第二段动能下界','第一段势垒余量或第二段步内界'],records)

if __name__=='__main__':
    main()
