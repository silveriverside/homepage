"""C 与 D 交换去均值余量后使用逐位相同的记忆，先清零速度，再跟踪长时间松弛。"""
from matchfield import *
from sectorcheck import review


def pairs():
    for half in [False,True]:
        for x in 'CD':yield x,half


def key(x,half):
    return f'same-{x}-'+('half' if half else 'full')


def settle(x,half,reuse=True):
    name=key(x,half)
    ref=baseplan()
    M=copy_angle('C','detail')
    need(abs(copy_angle('D','offset')-M).max()<1.e-12)
    X=target(x).x0.copy()
    V=np.zeros_like(X)
    step=ref.step*(.5 if half else 1.)
    kw=dict(ref.args,method='free',limit=720.,amp=0.,peak=0.,
            source=[x,'C-mean-D-detail'],hold=0.,rest=29.1,seq='all',step=step)
    plan=Plan(**kw)
    if Path(name+'.npz').exists():
        d=load(name)
        need(plan.args==json.loads(str(d.meta)))
    else:
        need(reuse)
        d=run(plan,name,initial=(X.copy(),V,M.reshape(-1).copy()),verbose=720)
    check_one(name,plan,d)
    need(np.array_equal(d.X[0],X) and abs(d.W).max()==0.)
    need(abs(d.P-M[None]).max()<2.e-11 and abs(d.V0).max()==0.)
    s=d.M[:,1]+d.M[:,2]
    need(np.diff(s).max()<2.e-8)
    print(name,'动能',d.M[-1,2],'角',d.A[-1],'能量',s[-1],flush=True)
    return d


if __name__=='__main__':
    for i in sys.argv[1] if len(sys.argv)>1 else '0123':
        x,h=list(pairs())[int(i)]
        settle(x,h)
        review(key(x,h),True)
