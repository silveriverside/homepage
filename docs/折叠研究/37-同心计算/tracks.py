"""每条轨迹保留受力密集时刻和动作边界。用变步长时间戳检查呈现误差。"""
from layers import *
from events import rim,peaks
from review import measure
from pack import SCALE,pack,unpack,angles
import zlib,base64,csv

ORIGINAL={
  'petal':'fine-1200000-36',
  'inner':'mid-72-2-inner',
  'outer':'mid-72-2-outer',
  'sync':'mid-72-2-all',
  'later':'net-96-2-check-inner',
  'freein':'tools-pass-inner',
  'freeout':'tools-pass-outer',
  'held':'tools-park-inner',
  'returning':'tools-pulse-inner',
  'matched':'balance-outer-7115634',
  'before':'net-96-2-check-outer',
  'narrow':'net-96-3-check-inner',
  'across':'net-96-3-check-outer',
}


def anchors(plan,z,F):
    t=z.M[:,0]
    markers=set(range(0,len(t),max(1,round(.05/plan.step))))|{len(t)-1}
    for x in np.r_[plan.start,plan.stop,plan.off,plan.free,plan.end]:
        markers.add(abs(t-x).argmin())
    # 起伏换位的前后保留每个求解节点。全程峰值纳入。
    if plan.seq=='inner' and plan.method=='add':
        markers.update(np.flatnonzero((t>=4.305)&(t<=4.95)))
    where=np.where(abs(F[:,2])>=abs(F[:,3]),2,3)
    for j in np.where(np.diff(where)!=0)[0]:
        markers.add(j)
        markers.add(j+1)
    for k in range(2,7):markers.add(abs(F[:,k]).argmax())
    for k in range(6):
        markers.add(z.A[:,k].argmax())
        markers.add(z.A[:,k].argmin())
    markers.add(z.M[:,2].argmax())
    return markers


def thin(X,t,idx,bound):
    idx=sorted(idx)
    choices=set(idx)
    jobs=list(zip(idx,idx[1:]))
    while jobs:
        a,b=jobs.pop()
        if a+1>=b:continue
        tau=((t[a+1:b]-t[a])/(t[b]-t[a]))[:,None,None]
        diff=X[a+1:b]-((1.-tau)*X[a]+tau*X[b])
        err=norm(diff).max(axis=1)
        u=err.argmax()
        if err[u]<=bound:continue
        s=a+1+u
        choices.add(s)
        jobs.append((a,s))
        jobs.append((s,b))
    return np.array(sorted(choices))


def curve(t,stamps,Y):
    k=np.clip(np.searchsorted(stamps,t),1,len(stamps)-1)
    u=((t-stamps[k-1])/(stamps[k]-stamps[k-1]))[:,None,None]
    return ((1.-u)*Y[k-1]+u*Y[k]).astype(np.float32).astype(float)


def verify(p,z,t,stamps,Y):
    error=0.
    local=0.
    mean=0.
    for u in range(0,len(t),64):
        v=slice(u,u+64)
        q=curve(t[v],stamps,Y)
        err=norm(q-z.X[v]).max()
        diff=np.rad2deg(angles(p,q).reshape(-1,6,p.n)-z.C[v])
        error=max(error,err)
        local=max(local,abs(diff).max())
        mean=max(mean,abs(diff.mean(axis=2)).max())
    return error,local,mean


def table(z,p,u,F):
    W=z.W.cumsum(axis=0)
    positive=np.maximum(z.W,0.).sum(axis=1).cumsum()
    # t、实际角 1..6、记忆角 7..12、每圈净功 13..18、外边二/三波
    # 19..20、外边高差 21、动能 22、势能 23、正功分量和 24。
    q=np.column_stack((z.M[:,0],z.A,z.B,W,abs(F[:,2:4]),np.ptp(u,axis=1),z.M[:,2],z.M[:,1],positive))
    return q


def retain_angles(p,z,t,idx,bound,accuracy):
    """显示局部角时再细分一次。仅把未达标区间内误差最大的一帧加入，左右再查。"""
    for _ in range(40):
        stamps=t[idx]
        Y=np.rint(z.X[idx]*SCALE)/SCALE
        score=[]
        for k in range(0,len(t),64):
            r=slice(k,k+64)
            q=curve(t[r],stamps,Y)
            err=norm(q-z.X[r]).max(axis=1)
            err_a=np.rad2deg(abs(angles(p,q).reshape(-1,6,p.n)-z.C[r])).max(axis=(1,2))
            score.extend(np.maximum(err/(bound+3.5e-6),err_a/accuracy))
        score=np.array(score)
        need(max(score[idx])<1.,'量化精度不足')
        bad=np.flatnonzero(score>1.)
        if len(bad)==0:return idx
        group=np.searchsorted(idx,bad)
        choice=[i[np.argmax(score[i])] for i in np.split(bad,np.flatnonzero(np.diff(group))+1)]
        idx=np.sort(np.r_[idx,choice])
    raise ArithmeticError('未达到插值要求')


def make(key,src,folder='viewer',check=True,bound=.00014,accuracy=None):
    z=load(src)
    plan=rebuild_plan(z)
    p=plan.P
    need(len(p.fold)==6 and p.closed)
    u,F=rim(z,p)
    t=z.M[:,0]
    idx=thin(z.X,t,anchors(plan,z,F),bound)
    if accuracy is not None:idx=retain_angles(p,z,t,idx,bound,accuracy)
    stamps=t[idx]
    X=z.X[idx]
    data=pack(X)
    Y=unpack(data,p.N)
    error,local,mean=verify(p,z,t,stamps,Y)
    need(error<bound+3.6e-6 and np.max(norm(Y-X))<3.4e-6)
    if accuracy is not None:need(local<accuracy+1.e-10)
    need(local<1.2 and mean<.15,'铰链误差过大')
    # 保留每步的统计量，便于精确暂停。
    diag=table(z,p,u,F)
    ticks=np.round(t*1.e9).astype(np.int64)
    need(np.max(abs(t-ticks/1.e9))<5.01e-10)
    stats=np.rint(diag[:,1:]*1.e6).astype('<i4')
    need(np.max(abs(stats*1.e-6-diag[:,1:]))<5.01e-7)
    buf=np.diff(stats,axis=0,prepend=np.zeros_like(stats[:1])).astype('<i4').T.tobytes()
    block=base64.b64encode(zlib.compress(buf,9)).decode('ascii')
    meta=dict(plan.args,radii=p.r.tolist(),folds=p.fold.tolist(),nr=p.m-1,off=plan.off,free=plan.free,end=plan.end)
    spec=dict(n=p.N,meta=meta,scale=SCALE,indices=idx.tolist(),ticks=ticks.tolist(),stats=block,x=data)
    target=Path(folder)
    target.mkdir(exist_ok=True)
    js='globalThis.pleat_'+key+'='+json.dumps(spec,separators=(',',':'))+';\n'
    (target/(key+'.js')).write_bytes(js.encode('utf-8'))
    print(key,len(z.X),len(idx),len(js),'误差',error,local,mean,flush=True)
    if check:
        results=[measure(p,X0,need_gap=.002) for X0 in (z.X,Y)]
        for a in results:
            print('面积和最小间距检查',key,a,flush=True)
            need(a[4]==0 and a[-2]>.6)
        return [key,src,len(z.X),len(idx),len(js.encode('utf-8')),error,local,mean,results[0][0],
                *[b for r in results for b in (r[3],r[4],r[-2],r[-1])]]


def build(names):
    out=[]
    for key in names:out.append(make(key,ORIGINAL[key]))
    if len(names)==len(ORIGINAL):
        with open('逐段检查.csv','w',encoding='utf-8-sig',newline='') as f:
            w=csv.writer(f)
            w.writerow('名称 来源 求解点数 保留帧数 字节 最大位置偏差 最大局部角差 最大每圈平均角差 面间间隙 原轨迹待核段数 原轨迹待核对数 原面积下界 原面积上界 呈现待核段数 呈现待核对数 呈现面积下界 呈现面积上界'.split())
            for v in out:w.writerow([format(a,'.12g') if type(a)!=str else a for a in v])


if __name__=='__main__':build(sys.argv[1:] or list(ORIGINAL))
