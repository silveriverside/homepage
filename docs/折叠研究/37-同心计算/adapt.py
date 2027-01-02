"""把同一份角场和初始形状移到另一套网格上。换节点，重新算静平衡。"""
from stationary import *
from scipy.interpolate import CubicSpline


def transfer(p,q,Y,m,mem='box'):
    # 周向以材料角做周期三次插值，径向只在两条相邻折痕之间作分段线性。
    n0=p.n
    src=Y[p.indices]
    c=CubicSpline(np.linspace(0.,1.,n0+1),np.concatenate((src,src[:1]),axis=0),
                  bc_type='periodic',axis=0)
    y=c(np.arange(q.n)/q.n)
    r=np.interp(q.r,p.r,np.arange(len(p.r)))
    lo=np.minimum(np.floor(r).astype(int),len(p.r)-2)
    frac=r-lo
    X=(y[:,lo]*(1.-frac[None,:,None])+y[:,lo+1]*frac[None,:,None]).reshape((-1,3))
    if mem=='box':
        # 以新折边覆盖的材料角为权重，对老折边的分片常数记忆求平均。
        a=np.linspace(0.,1.,p.n+1)[None,:]
        b=np.linspace(0.,1.,q.n+1)[:,None]
        c=np.maximum(0.,np.minimum(b[1:],a[:,1:])-np.maximum(b[:-1],a[:,:-1]))
        M=m@(c*q.n).T
    elif mem=='linear':
        M=np.array([np.interp((np.arange(q.n)+.5)/q.n,(np.arange(p.n)+.5)/p.n,row,period=1.) for row in m])
        M+=m.mean(axis=1,keepdims=True)-M.mean(axis=1,keepdims=True)
    else:raise ValueError(mem)
    need(abs(m.mean(axis=1)-M.mean(axis=1)).max()<1.e-12)
    return np.ascontiguousarray(X),M


def source(a,x):
    if a=='mix':
        m=copy_angle('C','detail')
        y=np.load(f'well-{x}.npz')['Y']
    else:
        m=target(a).m
        y=np.load(f'rotate-{a}-{x}.npz')['Y']
    return y,m


def refine(a,x,n,h,s='check',kind='box',log=False):
    key=f'trans-{a}-{x}-{n}-{h}-{s}-{kind}'
    ref=baseplan()
    plan=Plan(**dict(ref.args,split=s,n=n,h=h))
    y,m=source(a,x)
    start,M=transfer(ref.P,plan.P,y,m,kind)
    w=Well(M,plan)
    if Path(key+'.npz').is_file():
        d=np.load(key+'.npz')
        need(np.array_equal(d['M'],M) and np.array_equal(d['start'],start))
        Y,it=d['Y'],int(d['it'])
        e=w.eval(Y)
        need(abs(e.g).max()<5.e-9)
    else:
        Y,e,it=w.newton(start,log)
        np.savez(key,start=start,M=M,Y=Y,it=it)
    small=w.angles(e)
    d=align(plan.P,Y,start)
    R=cholesky_banded(restrict(plan.P,e,pins(Y)),lower=True,check_finite=False)
    print(key,it,'能量 %.9f 折角 %.7f 位移 %.6f'%(e.U,small[-1],d[0]),flush=True)
    return Y,e,it,w,d


def seek(a):
    return {'D':[0,6,18],'A':[0,18],'mix':['C','D']}[a]


def print_set(a,n,h,s='check',kind='box'):
    archive=[]
    for x in seek(a):
        try:
            y,e,it,w,d=refine(a,x,n,h,s,kind)
            k=[round(align(w.p,y,z)[0],8) for z in archive]
            if k:print('各终态距离',k,flush=True)
            archive.append(y)
        except (AssertionError,ArithmeticError,ValueError,RuntimeError,np.linalg.LinAlgError) as exc:
            print(a,x,n,h,s,kind,'未收敛',exc,flush=True)


if __name__=='__main__':
    for n,h in [(72,2),(96,2),(72,3),(144,2),(144,3),(144,4)]:
        for a in ['D','mix','A']:print_set(a,n,h)
