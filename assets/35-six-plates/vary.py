"""同时扰动两处行高、板质量差和阻尼。用和 energy 相同的逐段能量包围。"""
from energy import z,plate,orders,main,report

def bounds(order):
    # y=1.41+u/1000。高低行等量反向改变，面积、留缝后的质量都不变。
    # 同一列的两块活动板增减相反。因此质量矩的分母是常量。
    # 每个质量矩关于 u 至多三次，关于轻重差至多一次。对两个端点分别包围。
    rows=[]
    for eps in (".245",".255"):
        A,B,C,D=[plate(order,y,eps) for y in ("1.409","1.410","1.411","1.412")]
        u=z([-1,1])
        line=[]
        for a,b,c,d in zip(A,B,C,D):
            p2=(a+c)/2-b
            p3=(d-3*c+3*b-a)/6
            p1=(c-a)/2-p3
            line.append(p1+u*(2*p2+u*3*p3))
        rows.append(line)
    return tuple(z([min(a.a,b.a),max(a.b,b.b)]) for a,b in zip(*rows))

if __name__=='__main__':
    box=[bounds(q) for q in orders]
    bracket=[]
    for i,q in enumerate(orders):
        v,w=('.255','.245') if i<2 else ('.245','.255')
        bracket.append((plate(q,'1.409',v),plate(q,'1.411',w),box[i]))
    report('质量矩导数',['组','矩序号','下界取近似','上界取近似'],
        [[i,j,float(t.a),float(t.b)] for i,row in enumerate(box) for j,t in enumerate(row)])
    main(box,z(".09139"),z(".09140"),"扰动",bracket)
