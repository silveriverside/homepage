"""时间、积分点及工具手法对照。每一组各自从闭合的两道脊开始。"""
from driver import *
import csv


def experiments():
    for dt in (.005,.010,.0025,.00125):
        for name in ('first','second','together','pull'):
            yield name+'-'+str(round(dt*1.e6)),dict(task=name,step=dt)
        for name in ('first','pull'):
            yield name+'-nowall-'+str(round(dt*1.e6)),dict(task=name,step=dt,wall=False)
    for n in (9,36):
        for name in ('first','second'):
            yield name+'-n'+str(n),dict(task=name,n=n)
    for name in ('first','second','together','pull'):
        yield name+'-nocontact',dict(task=name,contact=False)


def solve(key,kw):
    d=Device(**kw)
    path=Path('d-'+key+'.npz')
    if path.is_file():
        with np.load(path) as f:
            check(str(f['meta'])==json.dumps(d.meta,sort_keys=True),'参数发生变化')
            H=Bag(**{k:f[k] for k in f.files if k!='meta'})
    else:
        H=d.trial()
        np.savez_compressed(path,meta=json.dumps(d.meta,sort_keys=True),**vars(H))
    check(abs(H.t[-1]-d.duration)<1.e-10 and len(H.t)==d.steps+1)
    check(abs(H.error).sum()<1.e-7)
    check(abs(H.residual).max()<2.1e-9)
    check(np.max(abs(H.impact+np.r_[0.,(H.impulse[1:]*np.diff(H.q[:,0])+H.wall[1:]*np.diff(H.q[:,1]+d.lam*H.q[:,0]))/d.step]))<1.e-10)
    check(min(np.min(H.impulse),np.min(H.wall))>-1.e-10)
    check(abs(H.wall*(d.lam*H.q[:,0]+H.q[:,1])).max()<1.e-10)
    check(abs(H.impulse*H.q[:,0]).max()<1.e-10)
    if d.contact:check(H.q[:,0].min()>=-1.e-14)
    if d.branch=='plate':check((abs(H.e-H.p)-d.Y).max()<2.e-11)
    return d,H


def filecheck(k,kw,log=True):
    t=perf_counter()
    d,H=solve(k,kw)
    if log:
        print(k, '用时', round(perf_counter()-t,2),flush=True)
        describe(d,H)
    return d,H


if __name__=='__main__':
    start=int(sys.argv[1]) if len(sys.argv)>1 else 0
    stride=int(sys.argv[2]) if len(sys.argv)>2 else 1
    for name,params in list(experiments())[start::stride]:filecheck(name,params)
