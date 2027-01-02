"""把逐圈均值、周向变化、最后一圈对单个结果的影响分开。与 after 的初速清零对齐。"""
from after import *
from reconcile import target,align
from functools import lru_cache

# 供体的第六道、前五道、六圈均值、六圈去均值余量、全部角度取环向平均。
OPS=['last','first','offset','detail','flat','turn','shiftlast']
OTHER=dict(A='B',B='A',C='D',D='C')

def names():
    for op in OPS:
        for x in OTHER:yield x,op


@lru_cache(maxsize=1)
def baseplan():
    d=load(SOURCES['A'])
    return rebuild_plan(d)


def copy_angle(x,op):
    y=OTHER[x]
    m=target(x).m.copy()
    b=target(y).m
    if op=='last':m[5]=b[5]
    elif op=='first':m[:5]=b[:5]
    elif op=='offset':m+=b.mean(axis=1,keepdims=True)-m.mean(axis=1,keepdims=True)
    elif op=='detail':m=b-b.mean(axis=1,keepdims=True)+m.mean(axis=1,keepdims=True)
    elif op=='flat':m[:]=m.mean(axis=1,keepdims=True)
    elif op=='turn':m=np.roll(m,18,axis=1)
    elif op=='shiftlast':m[5]=np.roll(m[5],18)
    else:raise ValueError(op)
    need(abs(m.mean(axis=1)-(b if op=='offset' else target(x).m).mean(axis=1)).max()<1.e-10 or op in ('last','first'))
    return m


def go(x,op):
    name='anglefield-'+x+'-'+op
    plan=baseplan()
    kw=dict(plan.args,method='free',limit=720.,amp=0.,peak=0.,
            source=[x,op],hold=0.,rest=2.10,seq='all')
    p=Plan(**kw)
    X=target(x).x0
    V=np.zeros_like(X)
    P=copy_angle(x,op)
    if Path(name+'.npz').exists():
        d=load(name)
        need(p.args==json.loads(str(d.meta)))
    else:d=run(p,name,initial=(X.copy(),V,P.reshape(-1).copy()),verbose=360)
    check_one(name,p,d)
    need(np.array_equal(d.X[0],X) and np.array_equal(d.V0,V))
    need(abs(d.P-P[None]).max()<2.e-11 and abs(d.W).max()==0.)
    print(name,inspect(d),flush=True)


if __name__=='__main__':
    part=int(sys.argv[1]) if len(sys.argv)>1 else 0
    stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
    for x,op in list(names())[part::stride]:go(x,op)
